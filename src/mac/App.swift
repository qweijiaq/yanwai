import Foundation
import AppKit
import WebKit
import ApplicationServices
import Carbon

final class PotetoApp:NSObject,NSApplicationDelegate,NSWindowDelegate,WKNavigationDelegate,WKScriptMessageHandlerWithReply{
    var panel:FloatingPanel!
    var web:WriterWebView!
    var shell:Surface!
    var status:NSStatusItem?
    var library:Library?
    #if LEGACY_INFERENCE
    let inference=Inference()
    #endif
    func cancelGeneration(){
        #if LEGACY_INFERENCE
        inference.cancel()
        #endif
        engines.cancel()
    }
    let engines=ModelCenter()
    let speech=Dictation()
    let shortcut=Shortcut()
    var registered=false
    var shortcutIndex=0
    var pin=false
    var autosave=true
    var selection=false
    var ready=false
    var hasShown=false
    var lastFocus:NSRunningApplication?
    var selectionTarget:SelectionTarget?
    var extra:CGFloat=0
    var top:CGFloat=0
    var panelHeight:CGFloat=242
    var dragging=false
    var ignoreResign=false
    var inDictation=false
    var observers=[Any]()
    var initialIssue:String?
    var selfTesting=false
    #if AUDIT
    var testQuick=false
    var testRewrites=0
    var testInferences=0
    #endif
    let defaultWidth:CGFloat=648
    var currentScreen:NSScreen{panel?.screen ?? screenAtCursor()}
    func screenAtCursor()->NSScreen {
        NSScreen.screens.first(where:{$0.frame.contains(NSEvent.mouseLocation)}) ?? NSScreen.main ?? NSScreen.screens[0]
    }
    func cap(_ screen:NSScreen)->CGFloat { min(660, max(300,screen.visibleFrame.height-34)) }
    func startStore() {
        do{
            let store=try Library()
            self.library=store
            autosave=try store.setting("autosave",default:"yes")=="yes"
            pin=try store.setting("pin")=="yes"
            selection=try store.setting("selection")=="yes"
            let desired=Int(try store.setting("hot",default:"0")) ?? 0
            if Shortcut.keys.indices.contains(desired){shortcutIndex=desired}
        }catch { initialIssue="历史库不可用，仍可生成和复制";autosave=false }
    }
    func applicationDidFinishLaunching(_ note:Notification){
        signal(SIGPIPE,SIG_IGN)
        #if AUDIT
        selfTesting=ProcessInfo.processInfo.environment["POTETO_AUDIT"] != nil
        #endif
        lastFocus=NSWorkspace.shared.frontmostApplication
        startStore()
        if !selfTesting {
            let others=NSRunningApplication.runningApplications(withBundleIdentifier:Bundle.main.bundleIdentifier ?? "")
            if let other=others.first(where:{$0.processIdentifier != getpid() && !$0.isTerminated}){
                DistributedNotificationCenter.default().postNotificationName(Notification.Name("local.poteto.prompt.present"),object:nil,userInfo:nil,deliverImmediately:true)
                other.activate(options:[]);NSApp.terminate(nil);return
            }
            DistributedNotificationCenter.default().addObserver(self,selector:#selector(reveal),name:Notification.Name("local.poteto.prompt.present"),object:nil)
            let s=NSStatusBar.system.statusItem(withLength:28)
            if let b=s.button{
                b.image=statusIcon()
                b.setAccessibilityLabel("言外提示词编辑器")
                b.target=self;b.action = #selector(statusClick(_:))
                b.sendAction(on:[.leftMouseUp,.rightMouseUp])
            }
            status=s
            shortcut.invoked={ [weak self] in self?.toggle(viaKey:true)}
            registered=shortcut.set(shortcutIndex)
        } else {registered=true}
        speech.update={ [weak self] state,text in
            self?.inDictation = !["done","error"].contains(state)
            self?.event(["type":"speak","state":state,"text":text])
        }
        createWindow()
        observeEvents()
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{
        if ready{present()};return true
    }
    @objc func reveal(){if ready{present()}}
    func createWindow(){
        let screen=screenAtCursor(),rect=screen.visibleFrame
        let w=min(defaultWidth,rect.width-24)
        top=rect.minY+rect.height*0.73
        let frame=NSRect(x:floor(rect.midX-w/2),y:floor(top-panelHeight),width:w,height:panelHeight)
        panel=FloatingPanel(contentRect:frame,styleMask:[.borderless],backing:.buffered,defer:false)
        panel.delegate=self;panel.title="言外 · 提示词编辑器";panel.titleVisibility = .hidden
        panel.isOpaque=false;panel.backgroundColor = .clear
        panel.level = .floating;panel.isFloatingPanel=true;panel.hasShadow=true;panel.hidesOnDeactivate=false
        panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle]
        panel.isReleasedWhenClosed=false;panel.animationBehavior = .none
        panel.isMovableByWindowBackground=false
        shell=Surface(frame:NSRect(origin:.zero,size:frame.size));panel.contentView=shell
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        if selfTesting { config.preferences.inactiveSchedulingPolicy = .none }
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"poteto")
        web=WriterWebView(frame:shell.bounds,configuration:config)
        web.setValue(false,forKey:"drawsBackground");web.underPageBackgroundColor = .clear
        web.navigationDelegate=self;web.autoresizingMask=[.width,.height]
        web.allowsMagnification=false;web.allowsBackForwardNavigationGestures=false
        web.allowsLinkPreview=false
        shell.addSubview(web)
        let dir=Paths.resources.appendingPathComponent("Web",isDirectory:true)
        web.loadFileURL(dir.appendingPathComponent("index.html"),allowingReadAccessTo:dir)
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let u=action.request.url, u.isFileURL, u.standardizedFileURL==Paths.resources.appendingPathComponent("Web/index.html").standardizedFileURL else{decisionHandler(.cancel);return}
        decisionHandler(.allow)
    }
    func webViewWebContentProcessDidTerminate(_ view:WKWebView){
        cancelGeneration();ready=false;web.reload()
    }
    func observeEvents(){
        if let monitor=NSEvent.addLocalMonitorForEvents(matching:[.leftMouseDown,.keyDown],handler:{[weak self] e in
            guard let self=self,e.window === self.panel else{return e}
            if e.type == .leftMouseDown {
                let p=e.locationInWindow
                if self.extra==0 && (p.y>self.panelHeight-10 || (p.x>56 && p.x<90 && p.y>self.panelHeight-52 && p.y<self.panelHeight-12) || p.y<7 || p.x<7 || p.x>self.panel.frame.width-7){
                    self.dragging=true
                    self.panel.performDrag(with:e)
                    self.top=self.panel.frame.maxY-self.extra;self.dragging=false
                    return nil
                }
            }else {
                let cmd=e.modifierFlags.contains(.command)
                if cmd && e.charactersIgnoringModifiers=="q" {NSApp.terminate(nil);return nil}
                if cmd && e.charactersIgnoringModifiers=="w" {self.dismiss();return nil}
            }
            return e
        }) {observers.append(monitor)}
        NotificationCenter.default.addObserver(self,selector:#selector(screenChanged),name:NSApplication.didChangeScreenParametersNotification,object:nil)
    }
    func applicationWillTerminate(_ note:Notification){
        cancelGeneration();speech.finish()
        observers.forEach{NSEvent.removeMonitor($0)}
        web?.configuration.userContentController.removeScriptMessageHandler(forName:"poteto",contentWorld:.page)
        if let s=status{NSStatusBar.system.removeStatusItem(s)}
    }
    func windowDidResignKey(_ note:Notification){
        guard !pin,!ignoreResign,!inDictation,!selfTesting else{return}
        DispatchQueue.main.asyncAfter(deadline:.now()+0.14){ [weak self] in
            guard let self=self,!self.panel.isKeyWindow,self.panel.isVisible,!self.pin,!self.ignoreResign,!self.inDictation else{return}
            self.dismiss(reactivate:false)
        }
    }
    func windowDidBecomeKey(_ note:Notification){
        event(["type":"permission","value":AXIsProcessTrusted()])
    }
    func windowDidMove(_ note:Notification){if dragging{top=panel.frame.maxY-extra}}
    @objc func screenChanged(){
        guard ready else{return}
        event(["type":"cap","value":cap(currentScreen)])
        resize(height:panelHeight,extra:extra)
    }
    @objc func statusClick(_ sender:Any){
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control)==true{
            present(prefs:true)
        }else{toggle(viaKey:false)}
    }
    func toggle(viaKey:Bool){
        guard ready else{return}
        if panel.isKeyWindow && panel.isVisible{dismiss();return}
        present(viaKey:viaKey)
    }
    var offer:Obj? {
        guard let target=selectionTarget else{return nil}
        return ["text":target.selected,"app":target.appName]
    }
    func present(viaKey:Bool=false,prefs:Bool=false){
        guard ready else{return}
        if let current=NSWorkspace.shared.frontmostApplication,current.processIdentifier != getpid(){
            lastFocus=current
        }
        selectionTarget=(selection && viaKey) ? SelectionTarget.capture(lastFocus):nil
        let screen=screenAtCursor()
        if !hasShown || (viaKey && panel.screen != screen){
            let rect=screen.visibleFrame
            top=rect.minY+rect.height*0.73
            panel.setFrameOrigin(NSPoint(x:round(rect.midX-panel.frame.width/2),y:round(top-panelHeight)))
        }
        hasShown=true
        event(["type":"cap","value":cap(screen)])
        resize(height:panelHeight,extra:extra)
        if !selfTesting {
            NSApp.activate(ignoringOtherApps:true)
            panel.makeKeyAndOrderFront(nil)
            panel.makeFirstResponder(web)
        }
        event(["type":"activated","offer":(offer as Any?) ?? NSNull(),"prefs":prefs])
    }
    func dismiss(reactivate:Bool=true){
        let wasKey=panel.isKeyWindow
        event(["type":"deactivate"]);speech.finish()
        selectionTarget=nil
        panel.orderOut(nil)
        if !selfTesting && wasKey && reactivate,let previous=lastFocus,!previous.isTerminated,previous.processIdentifier != getpid() { previous.activate(options:[]) }
    }
    func resize(height:CGFloat,extra extraHeight:CGFloat){
        let screen=currentScreen, rect=screen.visibleFrame.insetBy(dx:9,dy:9)
        panelHeight=ceil(max(68,min(height,rect.height)));extra=ceil(max(0,min(extraHeight,rect.height-panelHeight)))
        let w=min(defaultWidth,rect.width-4)
        let anchor=min(rect.maxY-extra,max(rect.minY+panelHeight,top))
        let frame=NSRect(x:round(max(rect.minX,min(rect.maxX-w,panel.frame.minX))),y:round(anchor-panelHeight),width:w,height:panelHeight+extra)
        if !NSEqualRects(panel.frame,frame) {panel.setFrame(frame,display:true,animate:false)}
        shell.frost.frame=NSRect(x:0,y:0,width:frame.width,height:panelHeight)
        panel.invalidateShadow()
    }
    func event(_ value:Obj){
        guard ready,let s=try? jsonText(value) else{return}
        web.evaluateJavaScript("window.PotetoWindow.wake("+s+")")
    }
}
