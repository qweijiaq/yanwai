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
        print("STORE_CHECKED",n)
    }
}
