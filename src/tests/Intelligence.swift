import Foundation
import AppKit

// Only linked into ServiceAudit.app. All examples and profiles in the test
// database are synthetic. The live mode requires an explicit command line flag.
extension PotetoApp {
    @MainActor func intelligenceAudit(_ mode:String) async throws {
        let env=ProcessInfo.processInfo.environment,live=mode=="smart-live"
        guard selfTesting,!panel.isVisible,!NSApp.isActive,Paths.home.lastPathComponent.hasPrefix("smart."),
              env["SYNTHETIC_ONLY"]=="1",let port=Int(env["TEST_PORT"] ?? ""),port>1024,port<65536
        else{throw AppIssue("isolated intelligence test only")}
        let db=try Library()
        let raw="这个小工具还值得投入时间继续开发吗，还是就停在这里？"
        let variant="这个项目还有没有必要继续做下去？"
        let closed="把页面标题从「草稿」改成「我的草稿」，只改这处文字，别动其他内容。"
        if mode=="smart-reopen" {
            try await check("ui.config.smart&&ui.records.length===3&&ui.records.some(r=>r.kept==='clear'&&r.star)","same connection and original favorite survive relaunch")
            try await setDraft(variant)
            try await check("L.applied(ui.ruleMatch?.method).length===ui.records.find(r=>r.autoPicked).autoPicked.length&&$('smart-line').hidden","new wording reuses only confirmed choices")
            try await setDraft("我已经决定继续做这款软件了，帮我写一段更新公告")
            try await check("!ui.ruleMatch&&$('smart-line').hidden","a decided task is not a new decision")
            guard testRewrites==0 else{throw AppIssue("network call during typing or relaunch")}
            print("SMART_REOPEN_OK");return
        }
        try await check("serviceOnly()&&needsConnection()&&!ui.config.smart&&ui.methods.length===1&&!ui.records.length","connection and consent required")
        try await act("$('send').click()")
        if live {
            try await check("form.provider.id==='opencode-go'&&formData().auth==='opencode'&&formData().model==='deepseek-v4.1-flash'","approved synthetic Go run only")
        }else{
            try await act("$('service').click();chooser.idx=chooser.items.findIndex(p=>p.id==='custom');acceptChoice(chooser.idx)")
            try await enter("base-url","http://127.0.0.1:"+String(port)+"/v1")
            try await enter("model","test-service")
        }
        try await act("$('save-service').click()",350)
        try await check("!needsConnection()&&!ui.config.smart&&ui.page==='composer'","connection alone does not allow sharing")
        try await act("$('methods').click();$('method-studio').click();$('library-import').click()")
        let batch=try jsonText([
            ["name":"决策伙伴","cues":"决策伙伴","text":"说出哪些可核实的事实会改变判断。","include":"LOCAL_ONLY"],
            ["name":"比较选项的利弊","cues":"比较方案","text":"比较继续做的收益、所花的时间和放弃其他事情的代价。"],
            ["name":"决策前的复核","cues":"复核立项","text":"LOCAL_ONLY","fixed":"LOCAL_ONLY"],
            ["name":"专用决策方法","cues":"投入产出","text":"LOCAL_ONLY","project":"其他项目"]
        ] as [[String:String]])
        try await enter("import-text",batch)
        try await act("$('import-preview').click();$('import-save').click()",360)
        try await check("ui.methods.length===5&&ui.page==='vault'","four test methods imported in isolation")
        try await act("backVault()")
        try await setDraft(raw)
        try await check("!ui.ruleMatch&&$('smart-line').hidden","no implicit sharing")
        // Reproduce the upgrade path using a stored 3.0 paraphrase. Neither
        // the draft nor its saved metadata may be sent along with the task.
        try await act("const s=draft();saveResult({raw:s,key:Poteto.normalizeKey(s),mode:'service',engine:'LOCAL_ONLY',title:'帮我判断这个小工具还有没有必要继续投入时间开发，还是就停在这里。',body:'',strategy:'auto',requestMode:'auto',revision:3}).then(()=>updateDraft())")
        try await waitFor("!!ui.matched",4)
        try await check("$('send-label').textContent==='按新方式改写'&&ui.records.length===1","a shallow previous draft does not intercept the request")
        // Exercise the native checks separately from the enabled state of the UI.
        try await act("window.blocked=0;const o={smart:true,...smartTarget()};call('rewrite',{...o,input:{}}).catch(()=>window.blocked++);call('setting',{name:'smart',value:true,...o}).catch(()=>window.blocked++)")
        try await waitFor("window.blocked===2",3)
        try await act("$('prefs').click()")
        try await waitFor("ui.page==='options'&&!$('smart').disabled",3)
        try await act("$('smart').click()")
        try await check("$('smart-allow')&&!ui.config.smart","review before saving permission")
        try await screenshot("consent")
        try await act("$('smart-allow').click()",320)
        try await check("ui.config.smart&&ui.page==='options'&&document.activeElement.id==='smart'","grant saved with keyboard focus restored")
        try await act("escape()")
        try await check("ui.smartPreview?.candidates.length===2&&!$('smart-line').hidden","only two eligible methods previewed")
        try await screenshot("shortlist")
        try await act("$('smart-preview').click()")
        try await check("!$('studio-body').textContent.includes('LOCAL_ONLY')","preview contains no private example, fixed text or scoped method")
        try await screenshot("points")
        try await act("$('smart-return').click();call('rewrite',{smart:true,...smartTarget(),expectedModel:'different',input:{}}).catch(()=>window.blocked++)")
        try await waitFor("window.blocked===3",3)
        guard testRewrites==0 else{throw AppIssue("network call before submit")}
        try await act("$('send').click()")
        try await waitFor("!ui.working",98)
        print("DECISION",try await run("ui.issue?$('error-detail').textContent:full(ui.current)") ?? "")
        try await check("!ui.issue&&ui.current?.autoPicked?.length>0&&ui.records.length===2&&ui.current.autoPicked.length===L.applied(ui.current.applied).length","one saved rewrite with genuine candidate IDs")
        try await check("!/(LOCAL_ONLY|M[0-9]|\\[\\[|不要继续)/.test(full(ui.current))&&/(收益|占用|挤占|代价|成本|花|回报|证据|什么情况下|改变|反馈|使用频率|解决.{0,6}问题)/.test(full(ui.current))","decision retains both options and gives a criterion")
        guard testRewrites==1 else{throw AppIssue("not one request")}
        try await screenshot("decision")
        try await checkedCopy()
        try await setDraft(raw)
        try await check("$('send-label').textContent==='复用上版'","a useful auto selection can be reused")
        try await act("$('send').click();$('reference').click()")
        try await check("$('remember-result')&&$('source-list').textContent.includes('AI 选用')","trace selected methods")
        try await screenshot("sources")
        try await act("$('remember-result').click()")
        try await check("$('remember-similar').getAttribute('aria-checked')==='true'&&!$('remember-save').disabled&&ui.methods.every(m=>!m.related)","local preview does not change a rule")
        try await screenshot("remember")
        try await act("$('remember-save').click()",410)
        try await waitFor("ui.page==='composer'&&ui.methods.some(m=>m.related)",5)
        let related=try db.portableMethods(db.methods()).filter{!($0["related"] as? String ?? "").isEmpty}
        guard !related.isEmpty,related.allSatisfy({$0["related"] as? String==raw}) else{throw AppIssue("scope missing in method backup")}
        try await setDraft(variant)
        try await check("!!ui.ruleMatch&&$('smart-line').hidden","remembered choice applies to a variant locally")
        try await setDraft(closed)
        try await check("$('send-label').textContent==='用原话'","closed edit can use the original directly")
        try await act("$('send').click()")
        try await check("ui.current.kept==='clear'&&!ui.current.id&&ui.records.length===2&&!$('keep-label').hidden","direct use does not add a draft")
        try await screenshot("original")
        try await checkedCopy()
        try await act("$('fav').click()",260)
        try await check("ui.current.star&&ui.records.length===3","explicit favorite saves the original")
        guard testRewrites==1 else{throw AppIssue("unexpected extra requests")}
        if !live {
            try await setDraft("帮我整理这份清单")
            try await act("$('send').click()")
            try await waitFor("!ui.working",5)
            try await check("ui.current?.kept==='equivalent'&&ui.records.length===3&&!ui.current.id","no extra version for rephrasing")
            try await screenshot("equivalent")
            try await act("$('origin').click()")
            try await enter("model","other-service")
            try await act("$('save-service').click()",350)
            try await check("!ui.config.smart&&activeEngine().model==='other-service'","grant does not follow a model switch")
            try await act("openEngines('composer')")
            try await enter("model","test-service")
            try await act("$('save-service').click()",350)
            try await check("ui.config.smart&&activeEngine().model==='test-service'","return to approved model")
            try await act("openEngines('composer')")
            try await enter("base-url","http://127.0.0.1:"+String(port)+"/another/v1")
            try await act("$('save-service').click()",350)
            try await check("!ui.config.smart&&activeEngine().model==='test-service'","same model with different endpoint requires consent")
            try await act("openEngines('composer')")
            try await enter("base-url","http://127.0.0.1:"+String(port)+"/v1")
            try await act("$('save-service').click()",350)
            try await check("ui.config.smart","original endpoint still approved")
        }
        guard !panel.isVisible,!NSApp.isActive else{throw AppIssue("unexpected UI activation")}
        print("SMART_TEST_OK",mode,testRewrites)
    }
}
