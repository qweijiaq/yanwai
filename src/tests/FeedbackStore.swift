import Foundation

@main struct FeedbackStore {
    static func main() throws {
        guard ProcessInfo.processInfo.environment["POTETO_DATA_DIR"]?.hasPrefix("/")==true, !FileManager.default.fileExists(atPath: Paths.home.appendingPathComponent("prompts.sqlite3").path) else{throw AppIssue("需要全新的独立测试目录")}
        var n=0
        func expect(_ value:@autoclosure () throws->Bool,_ why:String)throws{
            guard try value() else{throw AppIssue("FAIL "+why)}
            n+=1;print("PASS",why)
        }
        func reject(_ why:String,_ body:() throws->Void)throws{
            do{try body()}catch{n+=1;print("PASS",why);return}
            throw AppIssue("FAIL "+why)
        }
        let store=try Library()
        let raw:Obj=["raw":"帮我润色文章","title":"整理文章","key":"帮我润色文章","body":"删掉套话。","feedback":["rating":"good"],"trial":true]
        let value=try store.insert(raw),id=value["id"] as! String
        try expect(value["trial"]==nil && value["feedback"]==nil,"no inherited verdict on insert")
        let revision=(try store.snapshot())["revision"] as! String
        try expect(try store.snapshot(revision)["records"]==nil,"identical revision returns no records")
        let review=try store.rate(["id":id,"rating":"good"])
        try expect((review["feedback"] as? Obj)?["rating"] as? String=="good","explicit outcome")
        try expect(try store.snapshot(revision)["records"] != nil,"feedback invalidates revision")
        try store.star(id,true)
        let clear=try store.rate(["id":id,"rating":""])
        try expect(clear["feedback"]==nil && clear["star"] as? Bool==true,"undo preserves favorite")
        try reject("reject unknown rating"){_=try store.rate(["id":id,"rating":"unknown"])}
        try reject("reject removed source"){_=try store.rate(["id":"missing","rating":"good"])}
        try reject("invalid explicit feedback rolls back unsaved insert"){_=try store.rate(["sourceRecord":raw,"rating":"fix","note":String(repeating:"😅",count:251)])}
        try expect(try store.read().count==1,"no phantom autosave")
        let note="保留脚注和引文。"
        let marked=try store.rate(["id":id,"rating":"fix","note":note])
        try expect((marked["feedback"] as? Obj)?["note"] as? String==note,"correction saved locally")
        let m:Obj=["name":"润色方法","cues":"润色文章","text":note,"category":"polish","enabled":true,"style":"exact"]
        var trial=raw;trial["body"]="删掉套话。\n\n"+note
        var bundle:Obj=["method":m,"correction":note,"trial":trial,"id":id]
        var invalid=trial;invalid["body"]="截断"
        var broken=bundle;broken["trial"]=invalid
        let before=try store.snapshot()["revision"] as! String
        try reject("post-write validation triggers nested rollback"){_=try store.adopt(broken)}
        try expect(try store.methods().isEmpty && store.read().count==1,"no method on failed write")
        try expect(try store.snapshot(before)["records"]==nil,"rollback keeps cache token")
        let accepted=try store.adopt(bundle)
        let next=accepted["record"] as! Obj,child=next["id"] as! String,source=accepted["source"] as! Obj
        try expect(next["trial"] as? Bool==true && next["feedback"]==nil && next["parent"] as? String==id,"trial has parent but no implicit endorsement")
        try expect((source["feedback"] as? Obj)?["successor"] as? String==child,"original links to adoption")
        try expect((next["applied"] as? Obj)?["tailLength"] as? Int==note.utf16.count+2,"exact suffix is isolated")
        try reject("no double acceptance on same correction"){_=try store.adopt(bundle)}
        let other=try Library()
        let fromDisk=try other.read()
        try expect(fromDisk.count==2 && (fromDisk.last?["feedback"] as? Obj)?["successor"] as? String==child,"reopen keeps both ends")
        let v2=try store.snapshot()["revision"] as! String
        _=try other.rate(["id":child,"rating":"good"])
        try expect(try store.snapshot(v2)["records"] != nil,"other connection invalidates cache")
        try store.remove(child)
        let reverted=try store.read().first?["feedback"] as? Obj
        try expect(reverted?["successor"]==nil && reverted?["rating"] as? String=="fix","deleting child reopens correction")
        var later=try store.methods().first!;later["text"]="保留引语"
        bundle["method"]=later
        _=try other.saveMethod(later)
        try reject("stale edition cannot overwrite newer method"){_=try store.adopt(bundle)}
        try expect(try store.methods().first?["edition"] as? Int==2 && store.read().count==1,"existing edition survives stale trial")
        try store.remove(id)
        let unsaved=try store.rate(["sourceRecord":raw,"rating":"good"])
        try expect(try store.read().count==1 && unsaved["id"] != nil,"explicit save when autosave disabled")
        let valid=try store.snapshot()["revision"] as! String
        let update=try store.mutate(valid){try store.star(unsaved["id"] as! String,true);return true} as! Obj
        try expect(try store.snapshot(update["revision"] as? String)["records"]==nil,"acknowledge local change without a second full read")
        _=try other.insert(raw)
        let response=try store.mutate(update["revision"] as? String){try store.star(unsaved["id"] as! String,false);return true}
        try expect(response as? Bool==true,"never advance a stale revision across an external change")
        try expect(try (store.snapshot(update["revision"] as? String)["records"] as? [Obj])?.count==2,"stale client must refresh")
        let concurrent=try store.snapshot()["revision"] as! String
        let ignored=try store.mutate(concurrent){_=try other.insert(raw);return true}
        try expect(ignored as? Bool==true,"external write during update prevents cache promotion")
        var short=raw;short["title"]="请用一句话说明今天提前关门，别编理由。";short["body"]=""
        let compact=try store.insert(short)
        try expect(promptText(compact)==short["title"] as? String,"compact prompt round trip without padding")
        short["body"]="\n\n保留标点。"
        try expect(promptText(short)=="请用一句话说明今天提前关门，别编理由。\n\n保留标点。","local tail on a compact prompt")
        let otherDB=try Library()
        let baseCount=try store.methods().count
        func extra(_ name:String,_ cues:String,_ fixed:String)throws->Obj{
            _=try otherDB.saveMethod(["name":name,"cues":cues,"enabled":false,"style":"blend","category":"writing","text":"保留作者的口吻。","fixed":fixed,"sources":[name]])
            return try otherDB.methods()[0]
        }
        let m1=try extra("第一条","润色，改稿","保留编号。"),m2=try extra("第二条","改稿，写作","不得改动引文。")
        let mid=m1["id"] as! String,sid=m2["id"] as! String
        let pair:Obj=["ids":[mid,sid],"text":"保留作者的口吻。","cues":"润色，改稿，写作","fixed":"保留编号。\n不得改动引文。"]
        var req:Obj=["confirmed":false,"groups":[pair],"snapshot":try store.methods()]
        try expect(try store.methods().count==baseCount+2,"external inserts visible")
        try reject("requires explicit approval"){_=try store.combineMethods(req)}
        req["confirmed"]=true
        req["groups"]=[pair,pair]
        try reject("reject overlap after first write"){_=try store.combineMethods(req)}
        try expect(try otherDB.methods(mid).count==1 && otherDB.methods().count==baseCount+2,"whole merge rolled back")
        req["groups"]=[pair]
        _=try otherDB.changeMethod(sid,enabled:true)
        try reject("reject stale preview on changed toggle"){_=try store.combineMethods(req)}
        req["snapshot"]=try store.methods()
        try reject("do not enable disabled rules"){_=try store.combineMethods(req)}
        _=try otherDB.changeMethod(sid,enabled:false)
        req["snapshot"]=try store.methods()
        var missing=pair;missing["fixed"]="保留编号。";req["groups"]=[missing]
        try reject("refuse lost fixed requirement"){_=try store.combineMethods(req)}
        req["groups"]=[pair]
        let oldPrompts=try store.read().count
        let changed=try store.combineMethods(req)
        let after=try otherDB.methods(mid)[0]
        try expect(try otherDB.methods().count==baseCount+1 && otherDB.methods(sid).count==1 && otherDB.methods(mid).count==2,"archive source and retain both histories")
        try expect(after["cues"] as? String=="润色，改稿，写作" && after["fixed"] as? String==pair["fixed"] as? String && after["sources"] as? [String]==["第一条","第二条"] && after["enabled"] as? Bool==false,"preserve cues, fixed, evidence and manual setting")
        try reject("no replay"){_=try store.combineMethods(req)}
        try reject("cannot alter archived method"){_=try store.changeMethod(sid,enabled:true)}
        try reject("stale undo rejected"){_=try store.undoMerge("stale")}
        let fresh=try Library()
        _=try fresh.undoMerge(changed["undoBatch"] as! String)
        try expect(try store.methods().count==baseCount+2 && store.methods(mid)[0]["cues"] as? String=="润色，改稿" && store.methods(mid).count==3,"undo after reopening app")
        try expect(try store.read().count==oldPrompts,"prompt history intact")
        req["snapshot"]=try store.methods()
        let again=try store.combineMethods(req)
        _=try otherDB.changeMethod(mid,enabled:true)
        try reject("retain post-merge manual changes"){_=try store.undoMerge(again["undoBatch"] as! String)}
        let blank=try extra("周报","","保留编号。"),uid=blank["id"] as! String
        var targets=try store.methods()
        for i in targets.indices{targets[i]["suggestion"]="周报"}
        let original=try store.methods()
        var invalidBatch=targets
        // Reversed order makes the incorrect row fail after the first change.
        invalidBatch[0]["edition"]=0
        try reject("rollback stale batch"){_=try store.setMethodMatching(["enabled":true,"all":true,"targets":invalidBatch])}
        try expect((try otherDB.methods() as NSArray).isEqual(original),"no partial state or edition on failed batch")
        let result=try store.setMethodMatching(["enabled":true,"all":true,"targets":targets])
        let saved=try otherDB.methods(uid)
        try expect(saved.count==2 && saved[0]["cues"] as? String=="周报" && saved[1]["cues"] as? String=="" && saved[0]["fixed"] as? String=="保留编号。" && saved[0]["sources"] as? [String]==["周报"],"empty cues versioned, fixed and source fields preserved")
        try expect((result["methods"] as! [Obj]).allSatisfy{$0["enabled"] as? Bool==true} && (try otherDB.methods(sid)[0]["enabled"] as? Bool)==false,"all visible enabled, archived method untouched")
        let stale=try store.methods()
        _=try extra("新插入","复习","")
        try reject("do not disable across unexpected external additions"){_=try store.setMethodMatching(["enabled":false,"all":true,"targets":stale])}
        try expect(try otherDB.methods(uid)[0]["enabled"] as? Bool==true,"external changes did not invalidate existing switch")
        let live=try store.methods()
        let ruleA:Obj=["name":"进度说明","cues":"周进度","category":"writing","text":"请分开已完成、未完成。","style":"blend","enabled":true,
                       "when":"写进展时","project":"研发","include":"同步进度","related":"同步进度","exclude":"只改标题","principles":"把完成情况说清。","tips":"标出阻塞。","avoid":"按钮",
                       "id":"remote","edition":999,"sources":["external"],"accessToken":"SHOULD_NOT_ESCAPE"]
        var ruleB=ruleA;ruleB["name"]="排期说明";ruleB["text"]="标明排期变化。";ruleB["cues"]="排期"
        let incoming:Obj=["confirmed":true,"records":[ruleA,ruleB],"snapshot":live]
        try reject("review required"){_=try store.importMethods(["records":[ruleA],"snapshot":live])}
        try reject("external writes invalidate import preview"){_=try store.importMethods(["confirmed":true,"records":[ruleA],"snapshot":stale])}
        var oversize=ruleA;oversize["project"]=String(repeating:"x",count:41)
        try reject("partial import rolls back"){_=try store.importMethods(["confirmed":true,"records":[oversize,ruleB],"snapshot":live])}
        try expect((try otherDB.methods() as NSArray).isEqual(live),"no partial import")
        let restored=try store.importMethods(incoming)["methods"] as! [Obj]
        let one=restored[0],two=restored[1]
        try expect(restored.count==live.count+2 && one["name"] as? String=="进度说明" && two["name"] as? String=="排期说明","batch ordering retained")
        try expect(one["edition"] as? Int==1 && one["id"] as? String != "remote" && (one["sources"] as? [String])==[] && one["accessToken"]==nil,"ignore imported identities, source links and secrets")
        try expect(try otherDB.methods()[0]["include"] as? String=="同步进度" && one["exclude"] as? String=="只改标题" && one["project"] as? String=="研发" && two["tips"] as? String=="标出阻塞。","local corrections, project and outline survive reopening")
        try reject("reject duplicate restore"){_=try store.importMethods(["confirmed":true,"records":[ruleB],"snapshot":restored])}
        let portable=try store.portableMethods(restored)
        try expect(portable[0]["related"] as? String=="同步进度","approved scopes survive method backup")
        let exported=try jsonText(portable)
        try expect(!exported.contains("SHOULD_NOT_ESCAPE") && !exported.contains("\"sources\"") && !exported.contains("\"id\"") && !exported.contains("\"edition\""),"no database IDs or profile credentials")
        let destination=try MethodExport.backup(portable,isolated:true)
        let recovered=try dictionary(Data(contentsOf:destination.appendingPathComponent("methods-1.json")))
        try expect(recovered["version"] as? Int==1 && (recovered["methods"] as? NSArray)?.isEqual(to:portable)==true,"backup file round trip")
        try expect(try FileManager.default.attributesOfItem(atPath:destination.appendingPathComponent("methods-1.json").path)[.posixPermissions] as? Int==0o600,"private file access")
        var correction=two;correction["principles"]="标明预计完成的日期为暂定。"
        var entry=raw;entry["project"]="研发"
        let basePair=try store.insert(entry),pairID=basePair["id"] as! String
        var updated=entry;updated["body"]="区分完成、阻塞和暂定排期。"
        var adopt:Obj=["method":correction,"id":pairID,"trial":updated,"correction":"说明暂定。","participants":[["id":one["id"]!,"edition":99],["target":true,"edition":2]]]
        try reject("stale participant rejects changes"){_=try store.adopt(adopt)}
        try expect(try store.methods((two["id"] as! String)).count==1,"stale multi-method rolls back edition")
        adopt["participants"]=[["id":one["id"]!,"edition":1],["target":true,"edition":2]]
        let record=try store.adopt(adopt)["record"] as! Obj
        let provenance=record["applied"] as! Obj,second=(provenance["also"] as! [Obj])[0]
        try expect(provenance["id"] as? String==one["id"] as? String && second["id"] as? String==two["id"] as? String && second["edition"] as? Int==2 && record["project"] as? String=="研发","secondary attribution and independent project")
        try expect(try otherDB.methods((one["id"] as! String)).count==1 && otherDB.methods((two["id"] as! String)).count==2,"only the chosen secondary method receives a new version")
        try reject("stale backup is not written"){_=try store.portableMethods(restored)}
        var exampleEdit=one;exampleEdit["exclude"]="不写周报";exampleEdit["text"]="不能替换正文"
        exampleEdit["related"]="未审核的其他例句"
        try reject("scope must refer to a saved example"){_=try store.correctExamples(exampleEdit,expected:one)}
        exampleEdit["related"]="不写周报"
        let revised=try store.correctExamples(exampleEdit,expected:one)[0]
        try expect(revised["related"] as? String=="不写周报","negative example scope updated")
        try expect(revised["exclude"] as? String=="不写周报" && revised["text"] as? String==one["text"] as? String,"example correction does not change the prompt")
        try reject("stale correction cannot overwrite a newer edition"){_=try store.correctExamples(exampleEdit,expected:one)}
        _=try otherDB.changeMethod(one["id"] as! String,enabled:false)
        try reject("stale undo cannot enable a disabled method"){_=try store.correctExamples(one,expected:revised)}
        let a:Obj=["name":"观众","cues":"演示","text":"观众能照着操作。","style":"blend","category":"writing","enabled":true]
        var b=a;b["name"]="时间";b["text"]="交代时间。"
        let aID=try store.saveMethod(a)[0]["id"] as! String
        let baseline=try store.saveMethod(b),bID=baseline[0]["id"] as! String
        let requestRows:[[String:Any]]=[
            ["id":aID,"include":"我要录开箱视频","exclude":"","related":"我要录开箱视频","text":"不能替换正文"],
            ["id":bID,"include":"我要录开箱视频","exclude":"演示数学题"]
        ]
        var group:Obj=["snapshot":baseline,"records":requestRows]
        try reject("choice needs explicit approval"){_=try store.correctSet(group)}
        group["confirmed"]=true
        var bad=requestRows
        bad[0]["include"]=String(repeating:"字",count:5001)
        group["records"]=bad
        try reject("invalid later correction rolls back the entire group"){_=try store.correctSet(group)}
        try expect(try otherDB.methods(bID).count==1,"no partial preference written")
        bad=requestRows;bad[0]["related"]=String(repeating:"字",count:5001)
        group["records"]=bad
        try reject("oversize scope rejects entire group"){_=try store.correctSet(group)}
        group["records"]=[requestRows[1],requestRows[1]]
        try reject("duplicated selection rejected"){_=try store.correctSet(group)}
        group["records"]=requestRows
        let savedChoice=try store.correctSet(group)
        try expect(savedChoice[0]["id"] as? String==aID && savedChoice[1]["id"] as? String==bID && savedChoice[0]["text"] as? String==a["text"] as? String,"chosen order preserved, text immutable")
        let reloaded=try otherDB.methods()
        try expect(reloaded[0]["include"] as? String=="我要录开箱视频" && reloaded[1]["exclude"] as? String=="演示数学题","group visible to another database handle")
        try reject("outdated preview never overwrites corrections"){_=try store.correctSet(group)}
        try expect(reloaded[0]["related"] as? String=="我要录开箱视频" && reloaded[1]["related"]==nil,"older corrections stay literal")
        let long=String(repeating:"保留原文",count:70)
        var exact:Obj=["mode":"original","raw":long,"key":long,"title":long,"body":"","kept":"clear"]
        try expect(try store.insert(exact)["title"] as? String==long,"long original may be saved explicitly")
        exact["title"]=long+"不一样"
        try reject("do not allow a changed long title through the exception"){_=try store.insert(exact)}
        print("STORE_CHECKED",n)
    }
}
