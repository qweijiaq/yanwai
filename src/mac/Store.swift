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
        try run("CREATE TABLE IF NOT EXISTS method_merges(serial INTEGER PRIMARY KEY AUTOINCREMENT, batch TEXT NOT NULL, uid TEXT NOT NULL UNIQUE REFERENCES methods(uid) ON DELETE CASCADE, payload TEXT NOT NULL)")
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
              let body=d["body"] as? String, (!body.isEmpty || (title.utf16.count<=160 && !title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty) ||
                (d["mode"] as? String=="original" && title==d["raw"] as? String)),let raw=d["raw"] as? String,!raw.isEmpty,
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

func promptText(_ d:Obj) -> String {
    let body=d["body"] as? String ?? ""
    return (d["title"] as? String ?? "")+(body.isEmpty || body.hasPrefix("\n") ? "" : "\n")+body
}

// Keep method versions independent from prompt versions. Switching a method off is reversible.
// Deleting the method removes its revisions. Originals in the prompt library remain independent.
extension Library {
    func methods(_ id:String?=nil)throws->[Obj]{
        var rows=[Obj]()
        let sql=id==nil ?
            "SELECT r.data, m.enabled FROM methods m JOIN method_edits r ON r.uid=m.uid AND r.edition=m.edition WHERE NOT EXISTS (SELECT 1 FROM method_merges a WHERE a.uid=m.uid) ORDER BY r.serial DESC" :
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
    // A correction may change only local examples and their approved scope. Compare the whole
    // row because another client can toggle matching without a new edition.
    func correctExamples(_ edited:Obj,expected:Obj)throws->[Obj]{
        try committed{
            guard let id=expected["id"] as? String,id==edited["id"] as? String,
                  let current=try methods(id).first,sameMethod(current,expected),
                  current["enabled"] as? Bool==true else{throw AppIssue("这条方法有变化，请刷新后再纠正")}
            var next=current
            for key in ["include","exclude","related"]{next[key]=edited[key] as? String ?? ""}
            _=try appendEdition(next,example:current["example"] as? Bool==true)
            return try methods()
        }
    }
    // The selection preview may change several positive/negative examples.
    // Keep local IDs, original bodies and provenance under database control.
    func correctSet(_ request:Obj)throws->[Obj]{
        guard request["confirmed"] as? Bool==true,let snapshot=request["snapshot"] as? [Obj],
              let edits=request["records"] as? [Obj],(1...6).contains(edits.count)
        else{throw AppIssue("请先确认要记住的选择")}
        return try committed{
            let live=try methods()
            guard (live as NSArray).isEqual(to:snapshot) else{throw AppIssue("预览后方法库有变化。请刷新后重新选择。")}
            var seen=Set<String>()
            for edit in edits.reversed(){
                guard let id=edit["id"] as? String,seen.insert(id).inserted,
                      var record=live.first(where:{$0["id"] as? String==id}),record["enabled"] as? Bool==true
                else{throw AppIssue("请检查所选方法是否已启用")}
                for key in ["include","exclude","related"]{
                    if key=="related" && edit[key]==nil {continue}
                    guard let lines=edit[key] as? String,lines.utf16.count<=5000,
                          lines.split(whereSeparator:{$0.isNewline}).allSatisfy({$0.utf16.count<=420})
                    else{throw AppIssue("请检查例句长度")}
                    record[key]=lines
                }
                _=try appendEdition(record,example:record["example"] as? Bool==true)
            }
            return try methods()
        }
    }
    func saveMethod(_ obj:Obj,first:Bool=false)throws->[Obj]{
        try committed{
            if first,try setting("methodSeed")=="1"{return}
            _=try appendEdition(obj,example:first)
            if first{try set("methodSeed","1")}
        }
        return try methods()
    }
    // Extra method fields live in the versioned payload, so an upgrade does
    // not need a schema change or a destructive backfill of older libraries.
    private static let profileLimits=["project":40,"include":5000,"exclude":5000,"related":5000,"avoid":450,"when":300,"principles":3000,"tips":2000]
    private static let portable=Set(["name","text","style","enabled","category","fixed","cues"]+Array(profileLimits.keys))
    private func sameProfile(_ a:Obj,_ b:Obj)->Bool{
        Self.profileLimits.keys.allSatisfy{(a[$0] as? String ?? "")==(b[$0] as? String ?? "")}
    }
    func portableMethods(_ snapshot:[Obj])throws->[Obj]{
        let live=try methods()
        guard (live as NSArray).isEqual(to:snapshot),!live.isEmpty else{throw AppIssue("方法库有变化，请刷新后再备份")}
        return live.map{$0.filter{Self.portable.contains($0.key)}}
    }
    func importMethods(_ request:Obj)throws->Obj{
        guard request["confirmed"] as? Bool==true,let records=request["records"] as? [Obj],
              (1...500).contains(records.count),let snapshot=request["snapshot"] as? [Obj] else{
            throw AppIssue("请先审核本次要导入的 1 到 500 条方法")
        }
        return try committed{
            let live=try methods()
            guard (live as NSArray).isEqual(to:snapshot) else{throw AppIssue("预览后方法库有变化，未导入。请刷新方法库再试。")}
            func fingerprint(_ m:Obj)->[String]{
                (["style","text","cues","fixed"]+Self.profileLimits.keys.sorted()).map{(m[$0] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)}
            }
            var seen=Set(live.map(fingerprint))
            for record in records.reversed(){
                guard seen.insert(fingerprint(record)).inserted else{throw AppIssue("发现重复内容，整批未导入。请重新核对。")}
                // Never accept a remote ID, edition, source link or verdict.
                let safe=record.filter{Self.portable.contains($0.key)}
                _=try appendEdition(safe)
            }
            return try methodSnapshot()
        }
    }
    private func appendEdition(_ obj:Obj,example:Bool=false)throws->Obj{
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
        var edition=0
        try query("SELECT edition FROM methods WHERE uid=? AND uid NOT IN(SELECT uid FROM method_merges)",[id]){stmt in edition=Int(sqlite3_column_int(stmt,0))}
        guard (old.isEmpty && edition==0) || (!old.isEmpty && edition>0 && edition==obj["edition"] as? Int)
        else {throw AppIssue("方法已更新，请重新打开再编辑")}
        let next=edition+1
        var d:Obj=["name":name,"cues":cues,"text":text,"fixed":fixed,"style":style,"category":category,"id":id,
                   "example":example,"edition":next,"modified":Int64(Date().timeIntervalSince1970*1000),"sources":ids]
        for (key,limit) in Self.profileLimits{
            let value=try field(key,max:limit,required:false)
            if !value.isEmpty{d[key]=value}
        }
        if d["related"] != nil {
            func lines(_ key:String)->[String]{
                (d[key] as? String ?? "").components(separatedBy:.newlines)
                    .map{$0.trimmingCharacters(in:.whitespaces)}.filter{!$0.isEmpty}
            }
            let examples=Set(lines("include")+lines("exclude"))
            guard lines("related").allSatisfy({$0.utf16.count<=420 && examples.contains($0)})
            else{throw AppIssue("同类任务范围必须对应已保存的例句")}
        }
        guard (d["project"] as? String ?? "").rangeOfCharacter(from:.newlines)==nil,
              d["tips"]==nil || d["principles"] != nil,style != "exact" || d["principles"]==nil
        else{throw AppIssue("请检查项目名称和方法的应用方式")}
        try run("INSERT INTO methods(uid,edition,enabled) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET edition=excluded.edition,enabled=excluded.enabled",[id,String(next),enabled ? "1":"0"])
        try run("INSERT INTO method_edits(uid,edition,data) VALUES(?,?,?)",[id,String(next),try jsonText(d)])
        return d
    }
    // Archived methods keep every original edition and stay out of automatic matching.
    private func lastMerge()throws->[Obj]{
        var rows=[Obj]()
        try query("SELECT payload FROM method_merges WHERE batch=(SELECT batch FROM method_merges ORDER BY serial DESC LIMIT 1) ORDER BY serial",[]){ stmt in
            rows.append(try dictionary(Data(string(stmt,0).utf8)))
        }
        return rows
    }
    func methodSnapshot()throws->Obj{
        let last=try lastMerge()
        return ["methods":try methods(),"undoBatch":last.first?["batch"] as? String ?? "","undoCount":last.count]
    }
    private func sameMethod(_ lhs:Obj,_ rhs:Obj)->Bool{
        (lhs as NSDictionary).isEqual(to:rhs)
    }
    func combineMethods(_ request:Obj)throws->Obj{
        guard request["confirmed"] as? Bool==true,let groups=request["groups"] as? [Obj],!groups.isEmpty,
              let seen=request["snapshot"] as? [Obj] else{throw AppIssue("请先审核并确认合并")}
        return try committed{
            let live=try methods()
            guard (live as NSArray).isEqual(to:seen) else{throw AppIssue("方法库已有变化，请重新总结并审核。没有写入任何改动。")}
            var byID=[String:Obj](),used=Set<String>()
            for m in live{
                guard let id=m["id"] as? String,byID[id]==nil else{throw AppIssue("方法编号异常，请刷新后重试")}
                byID[id]=m
            }
            let batch=UUID().uuidString
            for group in groups{
                guard let ids=group["ids"] as? [String],ids.count>1,let keep=byID[ids[0]],
                      let text=group["text"] as? String,let style=keep["style"] as? String,
                      let enabled=keep["enabled"] as? Bool else{throw AppIssue("合并范围不完整")}
                var cues=[String](),fixed=[String](),sources=[String]()
                for id in ids{
                    guard used.insert(id).inserted,let m=byID[id],m["style"] as? String==style,
                          m["enabled"] as? Bool==enabled,sameProfile(m,keep),
                          m["principles"]==nil || m["text"] as? String==text,
                          style != "exact" || (m["text"] as? String==text && (m["fixed"] as? String ?? "")==(keep["fixed"] as? String ?? ""))
                    else{throw AppIssue("同一方法不能重复合并，自动匹配和原文附加方式须一致")}
                    for part in (m["cues"] as? String ?? "").components(separatedBy:CharacterSet(charactersIn:",，、；;｜|\n")){
                        let phrase=part.trimmingCharacters(in:.whitespacesAndNewlines)
                        if !phrase.isEmpty && !cues.contains(phrase){cues.append(phrase)}
                    }
                    if let value=m["fixed"] as? String,!value.isEmpty,!fixed.contains(value){fixed.append(value)}
                    for source in m["sources"] as? [String] ?? [] where !sources.contains(source){sources.append(source)}
                }
                let joined=cues.joined(separator:"，"),must=fixed.joined(separator:"\n")
                guard group["cues"] as? String==joined,group["fixed"] as? String==must else{throw AppIssue("触发词或必留要求已变化，请重新审核")}
                var draft=keep
                draft["text"]=text;draft["fixed"]=must;draft["cues"]=joined;draft["sources"]=sources
                let saved=try appendEdition(draft)
                var current=saved;current["enabled"]=enabled
                for id in ids.dropFirst(){
                    let record:Obj=["batch":batch,"before":keep,"after":current,"removed":byID[id]!]
                    try run("INSERT INTO method_merges(batch,uid,payload) VALUES(?,?,?)",[batch,id,try jsonText(record)])
                }
            }
            return try methodSnapshot()
        }
    }
    func undoMerge(_ batch:String)throws->Obj{
        try committed{
            let logs=try lastMerge()
            guard !batch.isEmpty,logs.first?["batch"] as? String==batch else{throw AppIssue("合并记录已变化，请先刷新")}
            var restored=Set<String>()
            for log in logs{
                guard let before=log["before"] as? Obj,let after=log["after"] as? Obj,let removed=log["removed"] as? Obj,
                      let id=before["id"] as? String,let other=removed["id"] as? String,
                      let previous=try methods(other).first,sameMethod(removed,previous)
                else{throw AppIssue("归档方法已变化，未撤销")}
                if restored.insert(id).inserted{
                    guard let current=try methods(id).first,sameMethod(after,current) else{throw AppIssue("合并后方法已被修改，为保留新内容，未撤销")}
                    var copy=before
                    copy["edition"]=after["edition"]
                    _=try appendEdition(copy,example:before["example"] as? Bool ?? false)
                }
            }
            try run("DELETE FROM method_merges WHERE batch=?",[batch])
            return try methodSnapshot()
        }
    }
    // Only change the rows the user saw. A database import or edit between
    // refresh and click invalidates the batch, including newly added methods.
    func setMethodMatching(_ request:Obj)throws->Obj{
        guard let enabled=request["enabled"] as? Bool,let all=request["all"] as? Bool,
              let targets=request["targets"] as? [Obj],!targets.isEmpty,all || targets.count==1
        else{throw AppIssue("请指定要更新的方法")}
        return try committed{
            let live=try methods(),stale=AppIssue("方法库已有变化，请刷新后再试")
            guard !all || live.count==targets.count else{throw stale}
            var lookup=[String:Obj]()
            for m in live{if let id=m["id"] as? String{lookup[id]=m}}
            var added=0
            // Append new editions oldest first to preserve order within the batch.
            for t in targets.reversed(){
                guard let id=t["id"] as? String,var row=lookup.removeValue(forKey:id),
                      row["edition"] as? Int==t["edition"] as? Int,
                      row["enabled"] as? Bool==t["enabled"] as? Bool,
                      row["name"] as? String==t["name"] as? String,
                      row["category"] as? String==t["category"] as? String,
                      (row["cues"] as? String ?? "")==(t["cues"] as? String ?? "")
                else{throw stale}
                let cues=(row["cues"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                if enabled && cues.isEmpty{
                    let suggestion=(t["suggestion"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                    guard !suggestion.isEmpty else{throw AppIssue("未能推荐触发词，请先编辑方法")}
                    row["enabled"]=true;row["cues"]=suggestion
                    _=try appendEdition(row,example:row["example"] as? Bool ?? false)
                    added+=1
                }else if row["enabled"] as? Bool != enabled{
                    try run("UPDATE methods SET enabled=? WHERE uid=?",[enabled ? "1":"0",id])
                }
            }
            var snapshot=try methodSnapshot()
            snapshot["added"]=added
            return snapshot
        }
    }
    func changeMethod(_ id:String,enabled:Bool?)throws->[Obj]{
        guard !id.isEmpty else{throw AppIssue("未找到该方法")}
        if let value=enabled{
            try run("UPDATE methods SET enabled=? WHERE uid=? AND uid NOT IN(SELECT uid FROM method_merges)",[value ? "1":"0",id])
        }else{try run("DELETE FROM methods WHERE uid=? AND uid NOT IN(SELECT uid FROM method_merges)",[id])}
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
                guard m["enabled"] as? Bool==true,m["edition"] as? Int==method["edition"] as? Int,sameProfile(m,method),
                      ["name","style","text","fixed","cues"].allSatisfy({(m[$0] as? String ?? "")==(method[$0] as? String ?? "")})
                else{throw AppIssue("方法已更新，请重新试写")}
            }
            // A correction can belong to any participating method. Rebuild the
            // attribution from current rows and reject stale companions atomically.
            var primary=m,companions=[Obj]()
            let project=base["project"] as? String ?? ""
            if let participants=input["participants"] as? [Obj]{
                guard (1...3).contains(participants.count) else{throw AppIssue("试写方法数量无效")}
                var ids=Set<String>(),used=false
                for (index,ref) in participants.enumerated(){
                    let changed=ref["target"] as? Bool==true
                    let actual=changed ? m:list.first{($0["id"] as? String)==(ref["id"] as? String)}
                    guard let row=actual,let uid=row["id"] as? String,ids.insert(uid).inserted,
                          row["enabled"] as? Bool==true,row["edition"] as? Int==ref["edition"] as? Int,
                          (row["project"] as? String ?? "").isEmpty || row["project"] as? String==project,
                          participants.count==1 || row["style"] as? String=="blend",
                          index==0 || (row["fixed"] as? String ?? "").isEmpty
                    else{throw AppIssue("参与试写的方法有变化，请重新试写")}
                    if changed{used=true}
                    if index==0{primary=row}
                    else{companions.append(row.filter{["id","name","edition"].contains($0.key)})}
                }
                guard used else{throw AppIssue("试写未使用本次方法")}
            }
            if !project.isEmpty{trial["project"]=project}else{trial.removeValue(forKey:"project")}
            var applied=primary.filter{["id","name","category","style","edition"].contains($0.key)}
            if !companions.isEmpty{applied["also"]=companions}
            let fixed=primary["fixed"] as? String ?? ""
            let text=(primary["style"] as? String=="exact" ? primary["text"] as? String:nil) ?? ""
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
