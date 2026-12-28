import Foundation
import SQLite3

typealias Obj = [String: Any]
struct AppIssue: LocalizedError {
    let detail: String
    init(_ message: String) { detail = message }
    var errorDescription: String? { detail }
}
func jsonData(_ value: Any) throws -> Data {
    try JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .withoutEscapingSlashes])
}
func jsonText(_ value: Any) throws -> String {
    guard let s = String(data: try jsonData(value), encoding: .utf8) else { throw AppIssue("内容无法编码") }
    return s
}
func dictionary(_ data: Data) throws -> Obj {
    guard let x = try JSONSerialization.jsonObject(with:data) as? Obj else { throw AppIssue("内容格式有误") }
    return x
}
enum Paths {
    static let executable = URL(fileURLWithPath:CommandLine.arguments[0]).resolvingSymlinksInPath()
    static let bin = executable.deletingLastPathComponent()
    static let resources = bin.deletingLastPathComponent().appendingPathComponent("Resources")
    static var home: URL {
        let env = ProcessInfo.processInfo.environment
        if let path = env["POTETO_DATA_DIR"], path.hasPrefix("/") { return URL(fileURLWithPath:path,isDirectory:true) }
        return FileManager.default.urls(for: .applicationSupportDirectory, in:.userDomainMask)[0].appendingPathComponent("PotetoPrompt", isDirectory:true)
    }
}
/// One connection per process. AppKit calls this only from the main queue.
/// A single table keeps version identity, search keys and the original text independent.
final class Library {
    private var db: OpaquePointer?
    private let snapshotID=UUID().uuidString
    private var changes=0
    private let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
    init() throws {
        let fm = FileManager.default
        try fm.createDirectory(at: Paths.home, withIntermediateDirectories: true, attributes:[.posixPermissions:0o700])
        let file = Paths.home.appendingPathComponent("prompts.sqlite3")
        guard sqlite3_open_v2(file.path,&db,SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX,nil)==SQLITE_OK else {
            sqlite3_close(db);db=nil; throw AppIssue("无法打开本机历史库")
        }
        _ = try? fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:file.path)
        sqlite3_busy_timeout(db,3000)
        try run("PRAGMA foreign_keys=ON")
        try run("PRAGMA secure_delete=ON")
        try run("CREATE TABLE IF NOT EXISTS versions (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, lookup TEXT NOT NULL, saved REAL NOT NULL, star INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL)")
        try run("CREATE INDEX IF NOT EXISTS lookup_latest ON versions(lookup, seq DESC)")
        try run("CREATE TABLE IF NOT EXISTS preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)")
        try run("CREATE TABLE IF NOT EXISTS methods(uid TEXT PRIMARY KEY, edition INTEGER NOT NULL, enabled INTEGER NOT NULL)")
        try run("CREATE TABLE IF NOT EXISTS method_edits(serial INTEGER PRIMARY KEY AUTOINCREMENT,uid TEXT NOT NULL REFERENCES methods(uid) ON DELETE CASCADE,edition INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE(uid,edition))")
        try run("CREATE TABLE IF NOT EXISTS version_feedback(vid TEXT PRIMARY KEY REFERENCES versions(id) ON DELETE CASCADE,rating TEXT NOT NULL CHECK(rating IN('good','fix')),note TEXT NOT NULL,updated INTEGER NOT NULL,successor TEXT REFERENCES versions(id) ON DELETE SET NULL)")
        try run("CREATE INDEX IF NOT EXISTS feedback_successor ON version_feedback(successor)")
    }
    deinit { sqlite3_close(db) }
    private func error() -> AppIssue {
        let code = sqlite3_errcode(db)
        if code==SQLITE_FULL { return AppIssue("空间不足，未能保存。请先复制这条提示词。") }
        if code==SQLITE_BUSY { return AppIssue("历史库正在使用，请重试") }
        return AppIssue("本机历史库读写失败（\(code)）")
    }
    private func query(_ sql:String,_ args:[String],_ each:(OpaquePointer) throws -> Void) throws {
        var ptr: OpaquePointer?
        guard sqlite3_prepare_v2(db,sql,-1,&ptr,nil)==SQLITE_OK,let stmt=ptr else{throw error()}
        defer { sqlite3_finalize(stmt) }
        for (i,a) in args.enumerated(){
            guard sqlite3_bind_text(stmt,Int32(i+1),a,-1,transient)==SQLITE_OK else {throw error()}
        }
        while true {
            switch sqlite3_step(stmt){
            case SQLITE_ROW: try each(stmt)
            case SQLITE_DONE: return
            default: throw error()
            }
        }
    }
    private func run(_ sql:String,_ args:[String]=[]) throws {try query(sql,args){ _ in }}
    private func string(_ stmt:OpaquePointer,_ field:Int32) -> String {
        guard let ptr=sqlite3_column_text(stmt,field) else {return ""}
        return String(cString:ptr)
    }
    func read(_ key:String?=nil,limit:Int?=nil) throws -> [Obj] {
        var result:[Obj]=[]
        var sql="SELECT v.data,v.star,f.rating,f.note,f.updated,f.successor FROM versions v LEFT JOIN version_feedback f ON f.vid=v.id"
        if key != nil {sql+=" WHERE lookup=?"}
        sql+=" ORDER BY seq DESC"
        if let n=limit {sql+=" LIMIT \(max(1,min(200,n)))"}
        try query(sql,key.map{[$0]} ?? []){ stmt in
            let encoded=string(stmt,0)
            var d=try dictionary(Data(encoded.utf8))
            d["star"] = sqlite3_column_int(stmt,1)==1
            if sqlite3_column_type(stmt,2) != SQLITE_NULL{
                var feedback:Obj=["rating":string(stmt,2),"note":string(stmt,3),"updated":sqlite3_column_int64(stmt,4)]
                if sqlite3_column_type(stmt,5) != SQLITE_NULL{feedback["successor"]=string(stmt,5)}
                d["feedback"]=feedback
            }
            result.append(d)
        }
        return result
    }
    // Local writes change the counter. SQLite's data_version catches writes
    // made by another connection. Always get the token before reading rows.
    private func diskVersion()throws->Int64{
        var outside:Int64=0
        try query("PRAGMA data_version",[]){outside=sqlite3_column_int64($0,0)}
        return outside
    }
    private func version(_ external:Int64)->String{"\(snapshotID).\(external).\(changes)"}
    func snapshot(_ previous:String?=nil)throws->Obj{
        let token=version(try diskVersion())
        if previous==token{return ["revision":token]}
        return ["records":try read(),"revision":token]
    }
    // Only acknowledge an incremental UI update if the caller saw the entire
    // previous revision. An intervening write forces a fresh snapshot instead.
    func mutate(_ previous:String?,_ work:() throws -> Any)throws->Any{
        guard let previous=previous,let before=try? diskVersion(),version(before)==previous else{return try work()}
        let change=try work()
        guard (try? diskVersion())==before else{return change}
        return ["revision":version(before),"change":change] as Obj
    }
    func insert(_ result:Obj,trial:Bool=false) throws -> Obj {
        var d = result
        guard let key=d["key"] as? String,!key.isEmpty,let title=d["title"] as? String,!title.isEmpty,
              let body=d["body"] as? String,!body.isEmpty,let raw=d["raw"] as? String,!raw.isEmpty,
              raw.utf16.count <= 5000, body.utf16.count < 48000 else { throw AppIssue("提示词缺少内容，未能保存") }
        let id = UUID().uuidString, now=Int64(Date().timeIntervalSince1970*1000)
        d["id"]=id;d["created"]=now;d["star"]=false;d.removeValue(forKey:"reason")
        d.removeValue(forKey:"feedback"); d.removeValue(forKey:"trial")
        if trial{d["trial"]=true}
        let data=try jsonText(d)
        try run("INSERT INTO versions(id,lookup,saved,star,data) VALUES(?,?,?,0,?)",[id,key,String(now),data])
        changes+=1
        return d
    }
    func star(_ id:String,_ value:Bool)throws{
        try run("UPDATE versions SET star=? WHERE id=?",[value ? "1":"0",id])
        guard sqlite3_changes(db)==1 else {throw AppIssue("这版提示词已被移除")}
        changes+=1
    }
    func remove(_ id:String)throws { try run("DELETE FROM versions WHERE id=?",[id]);changes+=1 }
    func setting(_ name:String,default d:String="") throws -> String {
        var result=d
        try query("SELECT value FROM preferences WHERE name=?",[name]){stmt in result=string(stmt,0)}
        return result
    }
    func set(_ name:String,_ value:String)throws{
        try run("INSERT INTO preferences(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value",[name,value])
    }
}

func promptText(_ d:Obj) -> String { (d["title"] as? String ?? "")+"\n"+(d["body"] as? String ?? "") }

// Keep method versions independent from prompt versions. Switching a method off is reversible.
// Deleting the method removes its revisions. Originals in the prompt library remain independent.
extension Library {
    func methods(_ id:String?=nil)throws->[Obj]{
        var rows=[Obj]()
        let sql=id==nil ?
            "SELECT r.data, m.enabled FROM methods m JOIN method_edits r ON r.uid=m.uid AND r.edition=m.edition ORDER BY r.serial DESC" :
            "SELECT r.data, m.enabled FROM methods m JOIN method_edits r ON r.uid=m.uid WHERE m.uid=? ORDER BY r.edition DESC"
        try query(sql,id.map{[$0]} ?? []){ stmt in
            var d=try dictionary(Data(string(stmt,0).utf8))
            d["enabled"]=sqlite3_column_int(stmt,1)==1
            rows.append(d)
        }
        return rows
    }
    private func committed<T>(_ write:() throws -> T)throws->T {
        // A trial can save a method, its example and both feedback links in one write.
        // SQLite releases the innermost savepoint with this name first.
        let before=changes
        try run("SAVEPOINT library_write")
        do {let result=try write();try run("RELEASE library_write");return result}
        catch {
            try? run("ROLLBACK TO library_write");try? run("RELEASE library_write")
            changes=before;throw error
        }
    }
    func saveMethod(_ obj:Obj,first:Bool=false)throws->[Obj]{
        func field(_ key:String,max:Int,required:Bool=true)throws->String{
            let value=(obj[key] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
            guard value.utf16.count<=max, !required || !value.isEmpty else { throw AppIssue("请检查方法的名称、触发说法和正文长度") }
            return value
        }
        let name=try field("name",max:60),cues=try field("cues",max:450,required:false)
        let text=try field("text",max:12000),style=try field("style",max:14)
        let fixed=try field("fixed",max:3000,required:false)
        let category=try field("category",max:42),old=try field("id",max:55,required:false)
        let ids=obj["sources"] as? [String] ?? []
        guard ["exact","blend"].contains(style),ids.count<=1000,ids.allSatisfy({$0.utf8.count<=128}),
              name.rangeOfCharacter(from:.newlines)==nil,let enabled=obj["enabled"] as? Bool
        else{ throw AppIssue("这条方法的格式不完整") }
        let id=old.isEmpty ? UUID().uuidString:old
        try committed{
            if first,try setting("methodSeed")=="1"{return}
            var edition=0
            try query("SELECT edition FROM methods WHERE uid=?",[id]){stmt in edition=Int(sqlite3_column_int(stmt,0))}
            guard (old.isEmpty && edition==0) || (!old.isEmpty && edition>0 && edition==obj["edition"] as? Int)
            else {throw AppIssue("方法已更新，请重新打开再编辑")}
            let next=edition+1
            let d:Obj=["name":name,"cues":cues,"text":text,"fixed":fixed,"style":style,"category":category,"id":id,
                       "example":first,"edition":next,"modified":Int64(Date().timeIntervalSince1970*1000),"sources":ids]
            try run("INSERT INTO methods(uid,edition,enabled) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET edition=excluded.edition,enabled=excluded.enabled",[id,String(next),enabled ? "1":"0"])
            try run("INSERT INTO method_edits(uid,edition,data) VALUES(?,?,?)",[id,String(next),try jsonText(d)])
            if first{try set("methodSeed","1")}
        }
        return try methods()
    }
    func changeMethod(_ id:String,enabled:Bool?)throws->[Obj]{
        guard !id.isEmpty else{throw AppIssue("未找到该方法")}
        if let value=enabled{
            try run("UPDATE methods SET enabled=? WHERE uid=?",[value ? "1":"0",id])
        }else{try run("DELETE FROM methods WHERE uid=?",[id])}
        guard sqlite3_changes(db)==1 else {throw AppIssue("方法已被移除")}
        return try methods()
    }

    private func source(_ input:Obj)throws->Obj{
        if let id=input["id"] as? String,!id.isEmpty{
            var row:Obj?
            try query("SELECT data,star FROM versions WHERE id=?",[id]){
                var d=try dictionary(Data(string($0,0).utf8))
                d["star"]=sqlite3_column_int($0,1)==1;row=d
            }
            guard let d=row else{throw AppIssue("原版已移除，请重新选择")}
            return d
        }
        guard let d=input["sourceRecord"] as? Obj,d["id"]==nil else{throw AppIssue("找不到原版")}
        return try insert(d)
    }
    private func writeFeedback(_ row:Obj,_ rating:String,_ text:String,successor:String?=nil)throws->Obj{
        let note=text.trimmingCharacters(in:.whitespacesAndNewlines)
        guard let id=row["id"] as? String,["","good","fix"].contains(rating),note.utf16.count<=500,
              rating=="fix" ? !note.isEmpty : note.isEmpty else {throw AppIssue("请写下希望改进的地方，最多 500 字")}
        let now=Int64(Date().timeIntervalSince1970*1000)
        var saved=row
        if rating.isEmpty{
            try run("DELETE FROM version_feedback WHERE vid=?",[id]);saved.removeValue(forKey:"feedback")
        }else{
            try run("INSERT INTO version_feedback(vid,rating,note,updated,successor) VALUES(?,?,?,?,NULLIF(?,'')) ON CONFLICT(vid) DO UPDATE SET rating=excluded.rating,note=excluded.note,updated=excluded.updated,successor=excluded.successor",[id,rating,note,String(now),successor ?? ""])
            var info:Obj=["rating":rating,"note":note,"updated":now]
            if let next=successor{info["successor"]=next}
            saved["feedback"]=info
        }
        changes+=1
        return saved
    }
    func rate(_ input:Obj)throws->Obj{
        guard let rating=input["rating"] as? String, !rating.isEmpty || input["id"] != nil else {throw AppIssue("缺少反馈")}
        return try committed{
            try writeFeedback(source(input),rating,input["note"] as? String ?? "")
        }
    }
    func adopt(_ input:Obj)throws->Obj{
        try committed{
            var base=try source(input)
            guard let id=base["id"] as? String,var method=input["method"] as? Obj,
                  method["enabled"] as? Bool==true, var trial=input["trial"] as? Obj,
                  trial["raw"] as? String==base["raw"] as? String,
                  trial["key"] as? String==base["key"] as? String,
                  promptText(trial) != promptText(base)
            else{throw AppIssue("试写内容有变化，请重新试写")}
            let note=input["correction"] as? String
            if note != nil {
                var linked=false
                try query("SELECT successor FROM version_feedback WHERE vid=? AND successor IS NOT NULL",[id]){ _ in linked=true }
                guard !linked else{throw AppIssue("这条反馈已有新版，请先查看新版")}
            }
            var sources=method["sources"] as? [String] ?? []
            if !sources.contains(id){sources.append(id)}
            method["sources"]=Array(sources.suffix(1000))
            let replay=input["replay"] as? Bool==true
            let list=try replay ? methods():saveMethod(method)
            let savedMethod=replay ? list.first{ ($0["id"] as? String)==(method["id"] as? String) }:list.first
            guard let m=savedMethod else{throw AppIssue("找不到这条方法")}
            if replay{
                guard m["enabled"] as? Bool==true,m["edition"] as? Int==method["edition"] as? Int,
                      ["name","style","text","fixed","cues"].allSatisfy({(m[$0] as? String ?? "")==(method[$0] as? String ?? "")})
                else{throw AppIssue("方法已更新，请重新试写")}
            }
            var applied=m.filter{["id","name","category","style","edition"].contains($0.key)}
            let fixed=m["fixed"] as? String ?? ""
            let text=(m["style"] as? String=="exact" ? m["text"] as? String:nil) ?? ""
            let local=[text,fixed].filter{!$0.isEmpty}.joined(separator:"\n\n")
            if !local.isEmpty{
                let suffix="\n\n"+local
                guard (trial["body"] as? String ?? "").hasSuffix(suffix) else{throw AppIssue("原样附加的内容不完整，请重新试写")}
                applied["tailLength"]=suffix.utf16.count
                if !fixed.isEmpty{applied["fixed"]=true}
            }
            trial["applied"]=applied;trial["parent"]=id
            let saved=try insert(trial,trial:true)
            if let text=note{base=try writeFeedback(base,"fix",text,successor:saved["id"] as? String)}
            var response:Obj=["methods":list,"record":saved]
            if note != nil || input["sourceRecord"] != nil{response["source"]=base}
            return response
        }
    }
}
