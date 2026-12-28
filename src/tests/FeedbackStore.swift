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
        print("STORE_CHECKED",n)
    }
}
