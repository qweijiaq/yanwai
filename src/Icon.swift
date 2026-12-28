import AppKit
// Draw the app icon at every requested resolution. The two cuts follow the in-app wordmark.
let dir=URL(fileURLWithPath:"build/Yanwai.iconset",isDirectory:true)
try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let w=size*scale
        let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:w,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        rep.size=NSSize(width:w,height:w)
        NSGraphicsContext.saveGraphicsState()
        let gc=NSGraphicsContext(bitmapImageRep:rep)!
        NSGraphicsContext.current=gc
        let ctx=gc.cgContext
        ctx.translateBy(x:0,y:CGFloat(w));ctx.scaleBy(x:CGFloat(w)/1024,y:-CGFloat(w)/1024)
        let rect=CGRect(x:100,y:94,width:824,height:824)
        let back=NSBezierPath(roundedRect:rect,xRadius:192,yRadius:192)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-15),blur:CGFloat(w)*0.025,color:NSColor.black.withAlphaComponent(0.23).cgColor)
        NSColor(srgbRed:0.17,green:0.27,blue:0.84,alpha:1).setFill();back.fill();ctx.restoreGState()
        let top=NSColor(srgbRed:0.30,green:0.43,blue:1,alpha:1)
        let bottom=NSColor(srgbRed:0.115,green:0.195,blue:0.79,alpha:1)
        NSGradient(starting:top,ending:bottom)?.draw(in:back,angle:83)
        ctx.translateBy(x:512-16*19.6,y:501-16*19.6);ctx.scaleBy(x:19.6,y:19.6)
        ctx.move(to:CGPoint(x:3,y:9.5));ctx.addCurve(to:.init(x:8.5,y:4),control1:.init(x:3,y:6.46),control2:.init(x:5.46,y:4))
        for (x,y) in [(16.1,4.0),(10,19.5),(3,24)]{ctx.addLine(to:.init(x:x,y:y))}
        ctx.closePath();ctx.move(to:.init(x:20,y:4));ctx.addLine(to:.init(x:29,y:4));ctx.addLine(to:.init(x:29,y:16.8))
        ctx.addCurve(to:.init(x:25.4,y:22.85),control1:.init(x:29,y:19.33),control2:.init(x:27.62,y:21.65))
        for (x,y) in [(15.8,28.0),(19.75,19.0),(14,19)]{ctx.addLine(to:.init(x:x,y:y))}
        ctx.closePath();ctx.setFillColor(NSColor.white.cgColor);ctx.fillPath()
        NSGraphicsContext.restoreGraphicsState()
        let name="icon_\(size)x\(size)"+(scale==2 ? "@2x":"")+".png"
        try rep.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name))
    }
}
