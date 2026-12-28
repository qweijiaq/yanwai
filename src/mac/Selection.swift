import AppKit
import ApplicationServices
import Carbon

/// No event tap / typing log. Read only an explicit, nonempty selection on shortcut.
final class SelectionTarget {
    let owner:NSRunningApplication
    let field:AXUIElement
    let selected:String
    let range:CFRange
    var appName:String {owner.localizedName ?? "原应用"}
    private init(_ application:NSRunningApplication,_ field:AXUIElement,_ selected:String,_ range:CFRange) {
        owner=application; self.field=field; self.selected=selected; self.range=range
    }
    private static func attr(_ el:AXUIElement,_ name:String) -> CFTypeRef? {
        var v:CFTypeRef?
        guard AXUIElementCopyAttributeValue(el,name as CFString,&v) == .success else{return nil}
        return v
    }
    private static func focused(_ owner:NSRunningApplication) -> AXUIElement? {
        let app=AXUIElementCreateApplication(owner.processIdentifier)
        AXUIElementSetMessagingTimeout(app,0.36)
        guard let v=attr(app,kAXFocusedUIElementAttribute),CFGetTypeID(v)==AXUIElementGetTypeID() else{return nil}
        let f=v as! AXUIElement
        AXUIElementSetMessagingTimeout(f,0.36)
        let sub=attr(f,kAXSubroleAttribute) as? String ?? ""
        guard sub != kAXSecureTextFieldSubrole && !sub.lowercased().contains("secure") else{return nil}
        return f
    }
    static func capture(_ owner:NSRunningApplication?) -> SelectionTarget? {
        guard AXIsProcessTrusted(),let owner=owner,!owner.isTerminated, owner.processIdentifier != getpid(),
              let element=focused(owner),
              let v=attr(element,kAXSelectedTextRangeAttribute),CFGetTypeID(v)==AXValueGetTypeID() else{return nil}
        var range=CFRange()
        guard AXValueGetValue(v as! AXValue,.cfRange,&range),range.length>0,range.length<=5000,
              let text=attr(element,kAXSelectedTextAttribute) as? String,!text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,
              text.utf16.count<=5000 else {return nil}
        return SelectionTarget(owner,element,text,range)
    }
    private var isCurrent: Bool {
        guard let other = Self.capture(owner) else {return false}
        return CFEqual(other.field,field) && other.range.location==range.location && other.range.length==range.length && selected==other.selected
    }
    /// Only replace the previously selected text. Never press Enter or submit a form.
    func replace(_ text:String, complete:@escaping(Bool)->Void) {
        guard !owner.isTerminated,AXIsProcessTrusted() else{complete(false);return}
        owner.activate(options:[])
        DispatchQueue.main.asyncAfter(deadline:.now()+0.22){[weak self] in
            guard let self=self, self.owner.isActive, self.isCurrent else{complete(false);return}
            var writable:DarwinBoolean=false
            if AXUIElementIsAttributeSettable(self.field,kAXSelectedTextAttribute as CFString,&writable) == .success && writable.boolValue {
                let err=AXUIElementSetAttributeValue(self.field,kAXSelectedTextAttribute as CFString,text as CFString)
                if err == .success {complete(true);return}
            }
            let role=Self.attr(self.field,kAXRoleAttribute) as? String ?? ""
            guard [kAXTextAreaRole,kAXTextFieldRole,kAXComboBoxRole].contains(role), self.owner.isActive,self.isCurrent,
                  let src=CGEventSource(stateID:.combinedSessionState),
                  let down=CGEvent(keyboardEventSource:src,virtualKey:CGKeyCode(kVK_ANSI_V),keyDown:true),
                  let up=CGEvent(keyboardEventSource:src,virtualKey:CGKeyCode(kVK_ANSI_V),keyDown:false) else {complete(false);return}
            let pb=NSPasteboard.general
            pb.clearContents()
            guard pb.setString(text,forType:.string),self.owner.isActive else {complete(false);return}
            down.flags = .maskCommand; up.flags = .maskCommand
            down.postToPid(self.owner.processIdentifier);up.postToPid(self.owner.processIdentifier)
            DispatchQueue.main.asyncAfter(deadline:.now()+0.27){
                // A host can refuse paste. Never retry automatically or overwrite a new selection.
                complete(self.owner.isActive && !self.isCurrent)
            }
        }
    }
}

final class Shortcut {
    private var hotKey:EventHotKeyRef?
    private var handler:EventHandlerRef?
    var invoked:(()->Void)?
    static let keys:[(String,Int,Int)] = [
        ("⌃⌥P",kVK_ANSI_P,controlKey | optionKey),
        ("⌥⇧空格",kVK_Space,optionKey | shiftKey),
        ("⌘⇧J",kVK_ANSI_J,cmdKey | shiftKey),
        ("⌃⌥空格",kVK_Space,controlKey | optionKey)
    ]
    init(){
        var kind=EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _,event,userData in
            guard let ptr=userData,let event=event else{return OSStatus(eventNotHandledErr)}
            var id=EventHotKeyID()
            guard GetEventParameter(event,EventParamName(kEventParamDirectObject),EventParamType(typeEventHotKeyID),nil,MemoryLayout<EventHotKeyID>.size,nil,&id)==noErr, id.signature==0x5054544f else {return OSStatus(eventNotHandledErr)}
            let shortcut=Unmanaged<Shortcut>.fromOpaque(ptr).takeUnretainedValue()
            DispatchQueue.main.async{shortcut.invoked?()}
            return noErr
        },1,&kind,Unmanaged.passUnretained(self).toOpaque(),&handler)
    }
    func set(_ index:Int)->Bool {
        guard Self.keys.indices.contains(index) else{return false}
        let (_,key,modifiers)=Self.keys[index]
        var next:EventHotKeyRef?
        let result=RegisterEventHotKey(UInt32(key),UInt32(modifiers),EventHotKeyID(signature:0x5054544f,id:UInt32(index+1)),GetApplicationEventTarget(),0,&next)
        guard result==noErr else{return false}
        if let old=hotKey{UnregisterEventHotKey(old)}
        hotKey=next
        return true
    }
    deinit{if let old=hotKey{UnregisterEventHotKey(old)}; if let h=handler{RemoveEventHandler(h)}}
}
