import Foundation
import AppKit
import WebKit
import ApplicationServices

let app=NSApplication.shared
let manager=PotetoApp()
_ = app.setActivationPolicy(.accessory)
app.delegate=manager
app.run()
