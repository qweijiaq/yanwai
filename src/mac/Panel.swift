import AppKit
import WebKit

final class FloatingPanel:NSPanel {
    override var canBecomeKey:Bool {true}
    override var canBecomeMain:Bool {true}
}
final class WriterWebView:WKWebView {
    override func willOpenMenu(_ menu:NSMenu,with event:NSEvent) {menu.removeAllItems()}
    override func performKeyEquivalent(with event:NSEvent)->Bool {
        let flags=event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        guard flags.contains(.command),!flags.contains(.control),!flags.contains(.option),let key=event.charactersIgnoringModifiers?.lowercased() else {
            return super.performKeyEquivalent(with:event)
        }
        // AppKit's edit actions keep input methods and the platform clipboard working in a borderless panel.
        if flags.contains(.shift) && key=="c" {return super.performKeyEquivalent(with:event)}
        let actions:[String:String]=["a":"selectAll:","x":"cut:","c":"copy:","v":"paste:","z":flags.contains(.shift) ? "redo:":"undo:"]
        if let action=actions[key]{
            let sel=NSSelectorFromString(action)
            if NSApp.sendAction(sel,to:window?.firstResponder,from:self){return true}
        }
        return super.performKeyEquivalent(with:event)
    }
}
final class Surface:NSView {
    let frost=NSVisualEffectView()
    override init(frame:NSRect){
        super.init(frame:frame)
        wantsLayer=true
        layer?.backgroundColor=NSColor.clear.cgColor
        frost.material = .underWindowBackground
        frost.blendingMode = .behindWindow
        frost.state = .active;frost.wantsLayer=true
        frost.layer?.cornerRadius=17
        frost.layer?.masksToBounds=true
        frost.frame=bounds
        addSubview(frost)
    }
    required init?(coder:NSCoder){fatalError()}
}
func statusIcon() -> NSImage{
    let image=NSImage(size:NSSize(width:21,height:21),flipped:true){_ in
        NSColor.labelColor.setFill()
        let mark=NSBezierPath()
        mark.move(to:.init(x:2,y:6.5))
        mark.curve(to:.init(x:5.5,y:3),controlPoint1:.init(x:2,y:4.57), controlPoint2:.init(x:3.57,y:3))
        for (x,y) in [(10.4,3.0),(6.5,12.9),(2,15.8)]{mark.line(to:.init(x:x,y:y))}
        mark.close()
        mark.move(to:.init(x:13.1,y:3))
        mark.line(to:.init(x:19,y:3))
        mark.line(to:.init(x:19,y:11.15))
        mark.curve(to:.init(x:16.6,y:15.1),controlPoint1:.init(x:19,y:12.85),controlPoint2:.init(x:18.1,y:14.25))
        for (x,y) in [(10.3,18.5),(12.95,12.65),(9.15,12.65)]{mark.line(to:.init(x:x,y:y))}
        mark.close();mark.fill()
        return true
    }
    image.isTemplate=true
    return image
}
