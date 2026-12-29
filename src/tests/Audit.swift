import Foundation
import WebKit
import AppKit
/// Compiled only in the test bundle. This drives the shipped web UI and real Swift bridge.
extension PotetoApp {
    @MainActor func run(_ script:String) async throws -> Any? {try await web.evaluateJavaScript(script)}
    @MainActor func check(_ expr:String,_ label:String) async throws {
        guard (try await run("Boolean("+expr+")") as? Bool)==true else{
            throw AppIssue("FAIL "+label+" ("+expr+")")
        }
        print("PASS",label);fflush(stdout)
    }
    @MainActor func act(_ script:String,_ wait:UInt64 = 90) async throws {
        _=try await run("(()=>{"+script+";return true})()")
        try await pause(wait)
    }
    @MainActor func pause(_ ms:UInt64=180)async throws{
        try await Task.sleep(nanoseconds:ms*1_000_000)
    }
    @MainActor func waitFor(_ predicate:String, _ seconds:Double=70)async throws {
        let finish=Date().addingTimeInterval(seconds)
        while Date()<finish {
            if (try await run("Boolean("+predicate+")") as? Bool)==true{return}
            try await pause(80)
        }
        throw AppIssue("TIMEOUT "+predicate)
    }
    @MainActor func screenshot(_ name:String)async throws{
        try await pause(560)
        let image=try await web.takeSnapshot(configuration:nil)
        let png=image.tiffRepresentation.flatMap({NSBitmapImageRep(data:$0)})?.representation(using:.png,properties:[:])
        guard let png=png else{throw AppIssue("snapshot")}
        try png.write(to:Paths.home.appendingPathComponent(name+".png"))
        let expected=(try await run("document.getElementById('host').getBoundingClientRect().height") as? Double) ?? -1
        print(name,"frame",panel.frame,"host",expected)
        if abs(expected-panel.frame.height)>1.5{throw AppIssue("FAIL: height mismatch "+name)}
        if !currentScreen.visibleFrame.insetBy(dx:-1,dy:-1).contains(panel.frame){throw AppIssue("FAIL: outside screen "+name)}
    }
    @MainActor func setDraft(_ value:String)async throws{
        try await act("setText('draft',"+jsonText(value)+",true);$('draft').dispatchEvent(new InputEvent('input',{bubbles:true}))")
    }
    @MainActor func checkedCopy(_ button:String="copy")async throws{
        let pb=NSPasteboard(name:.init("local.poteto.test"));pb.clearContents();pb.setString("before",forType:.string)
        guard let expected=try await run("$('goal').textContent+($('body').textContent?(ui.current.body.startsWith('\\n')?'\\n\\n':'\\n')+$('body').textContent:'')") as? String else{throw AppIssue("empty")}
        try await act("$('"+button+"').click()",200)
        guard expected.count>26,pb.string(forType:.string)==expected else{throw AppIssue("FAIL: clipboard differs")}
        print("PASS pasteboard matches visible text, no source text",expected.count)
        pb.clearContents()
    }
    @MainActor func auditFirst()async throws{
        try await check("ui.records.length===0&&!ui.current&&!ui.working&&$('send').getAttribute('aria-disabled')==='true'","clean first launch")
        try await screenshot("01-compact")
        try await act("$('history').click()");try await screenshot("02-empty")
        try await check("$('examples').childElementCount===2","two sample actions")
        try await act("$('examples').children[0].click()")
        try await check("draft()==='帮我把这个页面做得高级一点'","example goes to input")
        try await setDraft("帮我把这个页面做的高级一点")
        try await screenshot("03-draft")
        try await act("$('draft').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))")
        try await check("!ui.working&&draft().includes('高级')","IME Enter is not submit")
        try await act("$('draft').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))",120)
        try await check("ui.working&&$('history').disabled&&$('mic').disabled","busy and disabled controls")
        try await screenshot("04-busy");try await waitFor("!ui.working")
        try await check("ui.current?.mode==='model'&&/间距|留白|对比|层级/.test($('goal').textContent+$('body').textContent)&&!/我才能|请别只说|我就能/.test(full(ui.current))&&ui.records.length===1","visual redesign from bundled model")
        try await screenshot("05-design")
        try await checkedCopy()
        try await act("$('fav').click()");try await check("ui.current.star&&$('fav').getAttribute('aria-pressed')==='true'","favorite selected version")
        try await setDraft("帮我优化一下闪退")
        try await act("$('send').click()");try await waitFor("!ui.working")
        try await check("ui.current?.mode==='model'&&ui.current.title==='让这类闪退以后都不再发生。'&&Object.values(Poteto.coverage(ui.current.body)).every(Boolean)&&ui.records.length===2","crash translated from mascot")
        try await screenshot("06-crash")
        try await act("$('reference').click()",220);try await screenshot("07-refs")
        try await check("!$('sources').hidden&&$('source-list').childElementCount===2&&$('source-list').innerText.includes('Fix Root Causes')&&$('source-list').innerText.includes('Delusional Prompts')","two attributed methods")
        try await act("escape();$('again').click()");try await waitFor("!ui.working")
        try await check("ui.records.length===3&&ui.records[1].raw===ui.records[0].raw&&full(ui.records[1])!==full(ui.records[0])&&$('vtext').textContent==='2 / 2'","regenerate retains old version")
        try await act("$('older').click()")
        try await check("ui.current.id===ui.records[1].id&&$('older').disabled&&$('vtext').textContent==='1 / 2'","first version still present")
        try await screenshot("08-versions")
        try await act("$('history').click()")
        try await check("$('list').childElementCount===2&&$('total').textContent.includes('3 版')","history grouped by original")
        try await screenshot("09-history")
        try await act("$('stars').click()")
        try await check("$('list').childElementCount===1&&$('list').innerText.includes('高级')","favorite filter")
        try await screenshot("10-stars")
        try await act("$('all').click();setText('search','闪退',true);$('search').dispatchEvent(new InputEvent('input'))")
        try await check("$('list').childElementCount===2","search reaches both versions")
        try await act("$('list').querySelector('.delete').click()")
        try await check("!$('deletebox').hidden&&document.activeElement===$('no')","custom delete dialog focuses cancel")
        try await screenshot("11-confirm")
        try await act("escape();$('back').click();$('prefs').click()")
        try await check("ui.page==='options'&&$('autosave').getAttribute('aria-checked')==='true'","settings loaded")
        try await screenshot("12-options")
        try await act("$('hot').click()")
        try await check("$('hot').getAttribute('aria-expanded')==='true'&&$('choices').children.length===4","custom shortcut options")
        try await screenshot("13-listbox")
        try await act("escape();$('pin').click();$('autosave').click()",230)
        try await check("ui.config.pin&&!ui.config.autosave","independent preferences")
        try await act("$('pref-back').click()")
        try await setDraft("帮我优化一下闪退。")
        try await check("!$('matches').hidden&&ui.matched===ui.records[0]","repeat sentence matches immediately")
        try await screenshot("14-match")
        try await act("$('reuse').click()")
        try await check("ui.current.id===ui.records[0].id&&!ui.working","instant reuse without inference")
        try await checkedCopy()
        let first = try library!.read()
        guard first.count==3, first[2]["star"] as? Bool==true else{throw AppIssue("unexpected committed row count")}
        try jsonData(first).write(to:Paths.home.appendingPathComponent("expected.json"))
        print("FIRST_OK")
    }
    @MainActor func auditSecond()async throws{
        let expected=try JSONSerialization.jsonObject(with:Data(contentsOf:Paths.home.appendingPathComponent("expected.json"))) as! [Obj]
        let observed=try await run("ui.records") as? [Obj] ?? []
        guard (expected as NSArray).isEqual(to:observed),observed.count==3 else{throw AppIssue("FAIL reopen records")}
        try await check("ui.records[0].raw==='帮我优化一下闪退'&&ui.records[2].star&&!ui.config.autosave&&ui.config.pin","reopen all versions, star, settings")
        try await act("$('history').click();");try await act("$('stars').click();$('list').querySelector('.summary').click()")
        try await checkedCopy()
        try await act("$('edit').click()")
        try await check("$('save-edit').disabled","unchanged edit disabled")
        try await act("setText('rewrite','为读者理清页面重点。\\n保留我的原有功能，把阅读顺序和主操作放在第一位。',true);$('rewrite').dispatchEvent(new InputEvent('input'));$('save-edit').click()",220)
        try await check("ui.records.length===4&&ui.records[0].mode==='manual'&&ui.records[3].star&&ui.records[3].raw===ui.records[0].raw","manual edit as its own version")
        try await act("$('history').click()");try await act("$('list').querySelector('.delete').click();$('yes').click()")
        try await check("ui.records.length===3&&!ui.records.some(x=>x.mode==='manual')","deleting one version retains the others")
        try await act("$('back').click()")
        try await setDraft("写封欢迎新同事的邮件，别编造入职日期")
        try await act("$('send').click()",250)
        try await act("$('stop').click()")
        try await check("!ui.working&&draft().includes('入职日期')&&ui.records.length===3","cancel restores draft")
        try await act("$('send').click()")
        try await waitFor("!ui.working");try await check("ui.records.length===3&&!ui.current.id&&ui.current.raw.includes('入职日期')","auto-save off is respected")
        try await act("$('fav').click()",230)
        try await check("ui.records.length===4&&ui.records[0].star","explicit star saves a private result")
        try await act("$('prefs').click()");try await act("$('autosave').click()")
        print("SECOND_OK")
    }
    @MainActor func auditThird()async throws{
        try await check("ui.records.length===4&&ui.config.autosave&&ui.records[0].star&&ui.records[3].star&&!ui.records.some(x=>x.mode==='manual')","second reopen persists favorite, deletion and prefs")
        try await setDraft("帮我优化一下闪退");try await act("$('reuse').click()")
        try await check("$('vtext').textContent==='2 / 2'&&ui.current.raw==='帮我优化一下闪退'","reused latest after restarts")
        try await checkedCopy()
        print("REOPEN_OK")
    }
    @MainActor func cloudAudit(live:Bool) async throws {
        try await check("activeEngine().provider==='bundled'","clean install defaults to offline")
        try await act("$('prefs').click()");try await act("$('manage').click()")
        try await check("ui.page==='engines'&&$('api-view').hidden&&$('use-device').getAttribute('aria-pressed')==='true'","device mode is reachable")
        try await screenshot("20-offline")
        try await act("$('use-api').click()")
        try await check("!$('api-view').hidden&&$('service-title').textContent==='OpenCode Go'&&textIn($('model'))==='deepseek-v4.1-flash'","matching provider and model")
        try await screenshot("21-go")
        try await act("$('service').click()")
        try await check("chooser.items.length===13&&document.activeElement===$('pick-search')","custom provider list, search focus")
        try await screenshot("22-service-list")
        try await act("setText('pick-search','anthropic',true);$('pick-search').dispatchEvent(new InputEvent('input'));$('pick-search').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))")
        try await check("!chooser&&form.provider.id==='anthropic'&&$('save-service').disabled&&$('verify-service').disabled","key required for manual service")
        try await act("focusText($('secret'))")
        try await screenshot("23-manual")
        try await act("setText('secret','NOT-A-REAL-API-KEY',true);$('secret').dispatchEvent(new InputEvent('input'))")
        try await check("!$('save-service').disabled&&getComputedStyle($('secret')).webkitTextSecurity==='disc'","key is visually masked")
        try await act("$('service').click();acceptChoice(0)")
        try await check("form.provider.id==='opencode-go'&&!textIn($('secret'))","changing provider clears unsaved key")
        if live{
            try await check("formData().auth==='opencode'&&!$('save-service').disabled","uses the authorized OpenCode Go account")
            try await act("$('reload-models').click()")
            try await waitFor("!form.busy")
            try await check("chooser?.items.length>1&&form.list.includes('deepseek-v4.1-flash')","provider list contains selected model")
            try await act("setText('pick-search','deepseek',true);$('pick-search').dispatchEvent(new InputEvent('input'))")
            try await screenshot("24-live-models")
            try await act("escape();$('verify-service').click()")
            try await waitFor("!form.busy")
            try await check("$('service-feedback').dataset.state==='success'&&activeEngine().provider==='bundled'","test connection makes a real call without saving")
            try await screenshot("25-connected")
            try await act("$('save-service').click()",200)
            try await check("ui.page==='options'&&activeEngine().auth==='opencode'&&ui.records.length===0","activate online without creating history")
            try await act("$('pref-back').click()")
            try await setDraft("帮我把这个页面改得高级点")
            try await act("$('send').click()")
            try await waitFor("!ui.working")
            try await check("ui.current?.mode==='service'&&ui.current?.engine==='deepseek-v4.1-flash'&&ui.records.length===1&&!/示例内容|新任务里|编辑说明/.test(full(ui.current))","real cloud rewrite stored")
            try await screenshot("26-design-live")
            try await checkedCopy()
            try await act("$('again').click()")
            try await waitFor("!ui.working")
            try await check("ui.records.length===2&&ui.records[0].key===ui.records[1].key&&full(ui.records[0])!==full(ui.records[1])","cloud regeneration creates a distinct version")
            try await screenshot("27-live-new")
            try await act("$('older').click()")
            try await checkedCopy()
            try await setDraft("帮我优化一下闪退")
            try await act("$('send').click()");try await waitFor("!ui.working")
            try await check("ui.current?.mode==='service'&&ui.records.length===3&&ui.current.title==='让这类闪退以后都不再发生。'&&Object.values(Poteto.coverage(ui.current.body)).every(Boolean)&&/复现|重现/.test(full(ui.current))&&/回归|旧版/.test(full(ui.current))&&!/手机型号|iPhone|Android|让我把|间歇性/.test(full(ui.current))","real crash rewritten without an assumed platform")
            try await screenshot("28-live-crash")
            try await act("$('reference').click()");try await screenshot("29-live-refs");try await act("escape()")
            try await act("$('history').click()");try await screenshot("30-live-saved")
            try await check("$('list').innerText.includes('deepseek-v4.1-flash')&&$('list').children.length===2","history grouped with model provenance")
            try await act("$('back').click();$('origin').click()")
            try await check("ui.page==='engines'&&activeEngine().auth==='opencode'","switch directly from the result")
            try await act("$('use-device').click();$('save-service').click()",200)
            try await check("activeEngine().provider==='bundled'&&ui.page==='composer'&&ui.records.length===3","one click back to offline, preserving history")
            try await act("$('again').click()");try await waitFor("!ui.working")
            try await check("ui.current.mode!=='service'&&ui.records.length===4&&ui.records[1].mode==='service'","offline regeneration of the same sentence")
            try await act("$('origin').click();$('use-api').click();$('save-service').click()",220)
            try await check("activeEngine().auth==='opencode'&&ui.records.length===4","previous Go configuration retained")
            print("LIVE_GO_OK")
        } else {
            try await act("$('service').click();acceptChoice(12);setText('base-url','http://127.0.0.1:1/v1');setText('model','qa-only');changed();$('save-service').click()",220)
            try await check("activeEngine().provider==='custom'&&activeEngine().auth==='none'","localhost no key supported")
            try await act("$('pref-back').click()")
            try await setDraft("搜索时打字很卡，能不能顺畅点")
            try await act("$('send').click()");try await waitFor("!ui.working")
            try await check("!$('generation-issue').hidden&&draft().includes('打字')&&ui.records.length===0","unreachable service does not create a fake model result")
            try await screenshot("31-recover")
            try await act("$('try-offline').click()");try await waitFor("!ui.working")
            try await check("ui.records.length===1&&ui.current?.mode==='model'&&activeEngine().provider==='custom'","one-off fallback does not change provider")
            try await act("$('origin').click();$('forget-profile').click()")
            try await check("!$('forget-confirm').hidden&&document.activeElement===$('forget-cancel')","remove connection uses custom confirmation")
            try await act("$('forget-yes').click()",200)
            try await check("activeEngine().provider==='bundled'&&ui.records.length===1&&!generationConfig().profiles.custom","forget provider without deleting history")
            print("FAILURE_HANDLED_OK")
        }
    }
    @MainActor func cloudReopen() async throws{
        try await check("activeEngine().auth==='opencode'&&ui.records.length===4&&ui.records.filter(d=>d.engine==='deepseek-v4.1-flash').length===3","reopen mixed cloud and offline history")
        try await setDraft("帮我把这个页面改得高级点");try await act("$('reuse').click()")
        try await check("!ui.working&&ui.current.id===ui.records[2].id&&ui.records.length===4","reuse online version without making another request")
        try await checkedCopy()
        print("CLOUD_REOPEN_OK")
    }

    func audit(){
        Task{ @MainActor in
            do{
                try await pause(420)
                guard !panel.isVisible && !panel.isKeyWindow && !NSApp.isActive else {throw AppIssue("Audit must run in background")}
                switch ProcessInfo.processInfo.environment["POTETO_AUDIT"]{
                #if !LEGACY_INFERENCE
                case "smart","smart-reopen","smart-live":try await intelligenceAudit(ProcessInfo.processInfo.environment["POTETO_AUDIT"] ?? "")
                case "studio","studio-reopen","studio-restore","studio-live":try await studioAudit(ProcessInfo.processInfo.environment["POTETO_AUDIT"] ?? "")
                case "service-live":try await serviceLiveAudit()
                case "service","service-reopen":try await serviceAudit(ProcessInfo.processInfo.environment["POTETO_AUDIT"]=="service-reopen")
                #endif
                case "cloud":try await cloudAudit(live:true)
                case "offline-failure":try await cloudAudit(live:false)
                case "cloud-study":try await learnWithService()
                case "single-study":try await learnWithService(fresh:true)
                case "restore-study":try await restoreStudy()
                case "conflicts":try await checkConflictingEvidence()
                case "cloud-again":try await cloudReopen()
                case "features":try await featureAudit()
                case "features-reopen":try await featuresReopen()
                case "features-clean":try await check("ui.methods.length===0&&ui.records.length===8","removed starter stays deleted");print("FEATURES_CLEAN_OK")
                case "review","review-reopen","review-restored":try await reviewAudit(ProcessInfo.processInfo.environment["POTETO_AUDIT"]!)
                case "bulk","bulk-reopen":try await bulkAudit(ProcessInfo.processInfo.environment["POTETO_AUDIT"]=="bulk-reopen")
                case "polish":try await polishAudit(false)
                case "polish-quick":try await polishAudit(true,quick:true)
                case "polish-live":try await polishAudit(true)
                case "combined":try await combinedRewrite(false)
                case "combined-reopen":try await combinedRewrite(true)
                case "feedback":try await feedbackAudit(false)
                case "feedback-live":try await feedbackAudit(true)
                case "feedback-reopen":try await feedbackReopen()
                case "feedback-study":try await feedbackStudy()
                case "study-reopen":try await reviewStudy()
                case "feedback-transfer":try await feedbackTransfer(false)
                case "transfer-reopen":try await feedbackTransfer(true)
                case "first":try await auditFirst()
                case "second":try await auditSecond()
                case "third":try await auditThird()
                default:try await screenshot("01-compact")
                }
                fflush(stdout);NSApp.terminate(nil)
            }catch{
                print("ERROR",error.localizedDescription,error)
                print("STATE",(try? await run("JSON.stringify({t:document.body.innerText.slice(0,630),count:ui.records.length})")) as Any)
                try? await screenshot("error")
                fflush(stdout);exit(1)
            }
        }
    }
}
