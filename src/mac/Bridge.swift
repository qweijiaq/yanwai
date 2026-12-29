import AppKit
import WebKit
import ApplicationServices

extension PotetoApp {
    // A grant is bound to the actual destination, model and auth mode.
    // It never follows a custom base URL or becomes part of a method backup.
    private func smartProfile(_ p:ModelProfile)throws->String{
        try jsonText([p.provider,p.base,p.model,p.auth])
    }
    private var smartEnabled:Bool{
        let p=engines.current
        guard let db=library,!["unconfigured","bundled"].contains(p.provider),
              let approved=try? db.setting("smartRewrite"),let key=try? smartProfile(p) else{return false}
        return approved==key
    }
    private func verifySmartTarget(_ item:Obj)throws{
        let p=engines.current
        guard !["unconfigured","bundled"].contains(p.provider),
              item["expectedProvider"] as? String==p.provider,item["expectedModel"] as? String==p.model,
              item["expectedBase"] as? String==p.base,item["expectedAuth"] as? String==p.auth
        else {throw AppIssue("模型连接已变化，请重新确认自动选方法的范围")}
    }
    var settings:Obj {
        ["generation":engines.settings,"smart":smartEnabled,"pin":pin,"autosave":autosave,"selection":selection,"registered":registered,"hot":shortcutIndex,"shortcuts":Shortcut.keys.map{$0.0},"access":AXIsProcessTrusted()]
    }
    func persist(_ item:Obj)throws{
        guard let db=library,let name=item["name"] as? String else {throw AppIssue("暂时无法保存偏好设置")}
        if name=="smart",let enabled=item["value"] as? Bool {
            try verifySmartTarget(item)
            guard !enabled || item["confirmed"] as? Bool==true else{throw AppIssue("请先确认可发送的方法范围")}
            try db.set("smartRewrite",enabled ? try smartProfile(engines.current) : "")
            return
        }
        if name=="hot"{
            guard let index=item["value"] as? Int,Shortcut.keys.indices.contains(index) else { throw AppIssue("无效的快捷键") }
            guard index != shortcutIndex || !registered else {return}
            if !selfTesting && !shortcut.set(index){throw AppIssue("这个快捷键已被占用，请换一个")}
            registered=true;shortcutIndex=index;try db.set(name,String(index));return
        }
        guard let flag=item["value"] as? Bool,["pin","selection","autosave"].contains(name) else{throw AppIssue("未知选项")}
        try db.set(name,flag ? "yes":"no")
        switch name {
        case "pin":pin=flag
        case "selection":selection=flag;if !flag{selectionTarget=nil}
        default:autosave=flag
        }
    }
    func clipboard(_ value:String)throws{
        guard !value.isEmpty else{throw AppIssue("没有可以复制的内容")}
        let pb:NSPasteboard
        #if AUDIT
        if selfTesting {pb=NSPasteboard(name:.init("local.poteto.test"))}else{pb = .general}
        #else
        pb = .general
        #endif
        pb.clearContents()
        guard pb.setString(value,forType:.string) else{throw AppIssue("无法写入剪贴板")}
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage,replyHandler:@escaping(Any?,String?)->Void){
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol=="file",
              let obj=message.body as? Obj,let cmd=obj["action"] as? String else{replyHandler(nil,"内容来源不受支持");return}
        func ok(_ value:Any=true){replyHandler(value,nil)}
        func db()throws->Library{guard let store=library else{throw AppIssue("历史库暂不可用")};return store}
        func write(_ body:(Library)throws->Any)throws{
            let store=try db()
            ok(try store.mutate(obj["historyRevision"] as? String){try body(store)})
        }
        do{
            switch cmd{
            case "ready":
                var initial:Obj=["config":settings,"records":[Obj](),"cap":cap(currentScreen)]
                if let store=library {
                    if let snap=try? store.snapshot(){
                        initial["records"]=snap["records"];initial["historyRevision"]=snap["revision"]
                    }
                    initial["methodSeed"]=(try? store.setting("methodSeed")) == "1"
                    initial["methods"]=(try? store.methods()) ?? []
                    initial["deferred"]=(try? store.setting("deferred")) ?? ""
                    initial["project"]=(try? store.setting("project")) ?? ""
                    initial["theme"]=(try? store.setting("theme",default:"auto")) ?? "auto"
                    if let value=try? store.setting("clips"),let clips=try? JSONDecoder().decode([String].self,from:Data(value.utf8)){initial["clips"]=clips}
                }
                if let issue=initialIssue ?? engines.notice{initial["error"]=issue}
                ok(initial)
            case "loaded":
                ready=true;ok()
                DispatchQueue.main.async{ [weak self] in
                    guard let self=self else{return}
                    if self.selfTesting || !CommandLine.arguments.contains("--background"){
                        self.present()
                    }
                    #if AUDIT
                    if self.selfTesting{self.audit()}
                    #endif
                }
            case "size":
                if let h=obj["height"] as? Double,let e=obj["extra"] as? Double,h.isFinite,e.isFinite {resize(height:h,extra:e)}
                ok()
            case "methodSnapshot":ok(try db().methodSnapshot())
            case "methodRemember":ok(try db().correctSet(obj))
            case "methodImport":ok(try db().importMethods(obj))
            case "methodBackup":
                guard let snapshot=obj["snapshot"] as? [Obj],obj["confirmed"] as? Bool==true else{throw AppIssue("请先确认要保存的内容")}
                let rows=try db().portableMethods(snapshot)
                let url=try MethodExport.backup(rows,isolated:selfTesting)
                ok(url.lastPathComponent)
            case "methodCombine":ok(try db().combineMethods(obj))
            case "methodUndo":
                guard obj["confirmed"] as? Bool==true else{throw AppIssue("请先确认撤销")}
                ok(try db().undoMerge(obj["batch"] as? String ?? ""))
            case "methodSave","methodStarter":
                guard let record=obj["record"] as? Obj else {throw AppIssue("方法内容为空")}
                if cmd=="methodSave",let expected=obj["correcting"] as? Obj{
                    ok(try db().correctExamples(record,expected:expected))
                }else{ok(try db().saveMethod(record,first:cmd=="methodStarter"))}
            case "methodToggle":ok(try db().setMethodMatching(obj))
            case "methodRemove":ok(try db().changeMethod(obj["id"] as? String ?? "",enabled:nil))
            case "methodEditions":ok(try db().methods(obj["id"] as? String ?? ""))
            case "exportMethod":
                guard let slug=obj["slug"] as? String,let body=obj["markdown"] as? String else {throw AppIssue("请检查导出内容")}
                let path=try MethodExport.write(slug,body,isolated:selfTesting)
                if !selfTesting{ NSWorkspace.shared.activateFileViewerSelecting([path]) }
                ok(true)
            case "desk":
                let store=try db()
                if obj["name"] as? String == "theme", let theme=obj["value"] as? String,["auto","dark","light"].contains(theme){
                    try store.set("theme",theme)
                } else if obj["name"] as? String == "project",let value=obj["value"] as? String,
                          value.utf16.count<=40,value.rangeOfCharacter(from:.newlines)==nil{
                    try store.set("project",value.trimmingCharacters(in:.whitespacesAndNewlines))
                } else if obj["name"] as? String == "deferred",let key=obj["value"] as? String,key.utf8.count<=120{
                    try store.set("deferred",key)
                } else if obj["name"] as? String == "clips", let clips=obj["value"] as? [String],clips.count<=150,clips.allSatisfy({!$0.isEmpty && $0.utf16.count<=1200}) {
                    try store.set("clips",try jsonText(clips))
                } else {throw AppIssue("没有保存，请检查内容")}
                ok()
            case "rate": try write{try $0.rate(obj)}
            case "adoptTrial": try write{try $0.adopt(obj)}
            case "read":
                if let rev=obj["revision"] as? String{ok(try db().snapshot(rev))}
                else{ok(try db().read())}
            case "save":
                guard let record=obj["record"] as? Obj else{throw AppIssue("没有要保存的记录")}
                try write{try $0.insert(record)}
            case "star":try write{try $0.star(obj["id"] as? String ?? "",obj["value"] as? Bool ?? false);return true}
            case "remove":try write{try $0.remove(obj["id"] as? String ?? "");return true}
            case "settings":ok(settings)
            case "setting":try persist(obj);ok(settings)
            case "saveProfile":
                guard let profile=obj["profile"] as? Obj else{throw AppIssue("请选择模型")}
                try engines.save(profile);ok(settings)
            case "forgetProfile":
                let forgotten=obj["provider"] as? String ?? ""
                if let store=library,let bytes=try store.setting("smartRewrite").data(using:.utf8),
                   let key=try? JSONDecoder().decode([String].self,from:bytes),key.first==forgotten {
                    try store.set("smartRewrite","")
                }
                try engines.forget(forgotten);ok(settings)
            case "rewrite","models","test":
                if cmd=="rewrite" && obj["smart"] as? Bool==true{
                    try verifySmartTarget(obj)
                    guard smartEnabled else {throw AppIssue("当前模型未获准自动选方法。原话已保留。")}
                }
                #if AUDIT
                if selfTesting && cmd=="rewrite"{
                    testRewrites+=1
                    testQuick=(obj["input"] as? Obj)?["quick"] as? Bool==true
                }
                #endif
                engines.request(cmd,info:obj,complete:replyHandler)
            #if LEGACY_INFERENCE
            case "infer":
                #if AUDIT
                if selfTesting{testInferences+=1}
                #endif
                guard let prompt=obj["prompt"] as? String else {throw AppIssue("请输入原话")}
                inference.start(prompt:prompt,variant:obj["variant"] as? Int ?? 0){result in
                    switch result {case .success(let s):replyHandler(s,nil); case .failure(let e):replyHandler(nil,e.localizedDescription)}
                }
            #endif
            case "cancel":cancelGeneration();ok()
            case "copy":
                let value=obj["text"] as? String ?? ""
                try clipboard(value);ok()
                if obj["dismiss"] as? Bool==true{dismiss()}
            case "replace":
                let value=obj["text"] as? String ?? ""
                guard selection,let target=selectionTarget,!value.isEmpty else{
                    try clipboard(value);ok(false);return
                }
                ignoreResign=true;panel.orderOut(nil)
                target.replace(value){[weak self] success in
                    guard let self=self else{replyHandler(nil,"应用已退出");return}
                    self.ignoreResign=false; self.selectionTarget=nil
                    if !success{
                        do{try self.clipboard(value)}catch{self.present();replyHandler(nil,"请手动复制");return}
                        self.present()
                    }
                    replyHandler(success,nil)
                }
            case "open":
                guard let s=obj["url"] as? String,let u=URL(string:s),u.scheme=="https",u.host=="poteto.fyi" else{throw AppIssue("链接无效")}
                if !selfTesting{NSWorkspace.shared.open(u)};ok()
            case "access":
                if !selfTesting {
                    let key=kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
                    _=AXIsProcessTrustedWithOptions([key:true] as CFDictionary)
                    if let u=URL(string:"x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"){NSWorkspace.shared.open(u)}
                }
                ok()
            case "voice":
                if !selfTesting{speech.toggle()};ok()
            case "voiceStop":speech.finish();ok()
            case "hide":ok();dismiss()
            case "quit":ok();DispatchQueue.main.async{NSApp.terminate(nil)}
            default:throw AppIssue("此功能暂不可用")
            }
        }catch{replyHandler(nil,error.localizedDescription)}
    }
}
