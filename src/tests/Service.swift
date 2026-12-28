import Foundation
import AppKit

extension PotetoApp {
    @MainActor func serviceAudit(_ reopen:Bool)async throws{
        guard Paths.home.lastPathComponent.hasPrefix("service."),
              let port=Int(ProcessInfo.processInfo.environment["TEST_PORT"] ?? ""),port>1024,port<65536,
              !FileManager.default.fileExists(atPath:Paths.resources.appendingPathComponent("Poteto.gguf").path),
              !FileManager.default.fileExists(atPath:Paths.bin.appendingPathComponent("PotetoInfer").path)
        else{throw AppIssue("isolated service test required")}
        try await check("serviceOnly()","no bundled engine")
        if reopen {
            try await check("activeEngine().provider==='custom'&&ui.records.length===3","connection and history retained")
            try await act("$('methods').click()")
            try await waitFor("!$('merge-undo').hidden",5)
            try await check("ui.methods.length===2","confirmed merge persisted")
            try await act("$('merge-undo').click();$('method-yes').click()")
            try await waitFor("ui.methods.length===3",5)
            try await act("backVault();$('model-short').click();$('forget-profile').click();$('forget-yes').click()")
            try await waitFor("needsConnection()",5)
            try await check("ui.records.length===3","forget profile preserves history")
            print("SERVICE_REOPEN_OK");return
        }
        try await check("needsConnection()&&!ui.records.length","empty profile")
        try await check("!$('send').disabled&&$('send-label').innerText==='连接模型'","setup accessible before typing")
        try await screenshot("startup")
        try await setDraft("给小店写一句门口贴的通知，今天提前一小时关门，别写原因。")
        try await act("$('send').click()")
        try await check("ui.page==='engines'&&!$('use-device').getClientRects().length&&!$('device-view').getClientRects().length","setup has no offline option")
        try await act("$('service').click()")
        try await check("document.activeElement.id==='pick-search'&&$('service').getAttribute('aria-expanded')==='true'","provider picker focused")
        try await screenshot("providers")
        try await act("chooser.idx=chooser.items.findIndex(x=>x.id==='custom');acceptChoice(chooser.idx)")
        try await check("$('save-service').disabled","incomplete service disabled")
        try await screenshot("disabled")
        try await enter("base-url","http://127.0.0.1:"+String(port)+"/v1")
        try await enter("model","test-service")
        try await act("$('save-service').click()",300)
        try await check("ui.page==='composer'&&draft().includes('关门')&&activeEngine().provider==='custom'","draft intact on setup")
        try await act("$('send').click()")
        try await waitFor("!ui.working",5)
        try await check("ui.current?.mode==='service'&&full(ui.current).includes('一小时')","service rewrite")
        try await act("shortcut('new')")
        try await injectExample("帮我润色文章，保持我的口吻。","保持口吻。","保持原文事实。","voice",true,"不要强行升华。")
        try await injectExample("请润色随笔，保留我的口吻。","保留我的口吻。","写得自然些。","voice",true,"结尾不要强行升华。")
        try await act("$('methods').click();$('organize').click();$('vault-list').querySelector('.open-row').click();$('learn').click()")
        try await check("!!V.locked&&document.activeElement.id==='method-no'&&$('method-confirm-detail').innerText.includes('test-service')","explicit consent before distilling")
        try await screenshot("consent")
        try await act("$('method-no').click()")
        guard testRewrites==1 else{throw AppIssue("sent before consent")}
        try await act("$('learn').click();$('method-yes').click()")
        try await waitFor("V.mode==='editor'",5)
        try await check("V.draft.text.includes('口吻')","distilled from selected inputs")
        try await act("backVault();$('method-yes').click()")
        try await check("V.mode==='samples'&&!V.locked","declining the draft keeps the selection")
        try await act("backVault();backVault()")
        try await check("ui.page==='composer'","back to composer")
        let peer=try Library()
        for name in ["写周报","每周报告"]{
            _=try peer.saveMethod(["name":name,"cues":"周报","style":"blend","enabled":true,"category":"writing","text":"先写结论，再说明下一步。","fixed":"不可外发测试标识","sources":[]])
        }
        try await act("$('methods').click()",320)
        try await waitFor("ui.methods.length===3",5)
        try await act("$('method-summary').click()")
        try await check("!!V.locked&&document.activeElement.id==='method-no'","summary asks before sending")
        try await act("$('method-no').click()")
        guard testRewrites==2 else{throw AppIssue("unexpected request")}
        try await act("$('method-summary').click();$('method-yes').click()")
        try await waitFor("!$('merge-apply').hidden",5)
        try await check("V.summary.failed===0&&V.summary.groups.length===1&&$('merge-apply').disabled","summary awaiting review")
        try await act("document.querySelector('.merge-check').click();$('merge-apply').click()")
        try await check("!!V.locked&&ui.methods.length===3","merge needs separate confirmation")
        try await act("$('method-yes').click()")
        try await waitFor("ui.methods.length===2",5)
        guard testInferences==0 && testRewrites==3 else{throw AppIssue("wrong provider count")}
        print("SERVICE_OK")
    }
}

extension PotetoApp {
    // Explicit opt-in. Only a clean, synthetic catalogue may reach the real provider.
    @MainActor func serviceLiveAudit()async throws{
        guard Paths.home.lastPathComponent.hasPrefix("service-live."),
              ProcessInfo.processInfo.environment["ALLOW_GO_FIXTURES"]=="yes" else{throw AppIssue("fresh live test profile required")}
        try await check("needsConnection()&&ui.records.length===0&&ui.methods.length===1&&ui.methods[0].example","isolated live test")
        try await act("$('send').click()")
        try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&formData().model==='deepseek-v4.1-flash'","Go preset")
        try await act("$('save-service').click()",300)
        try await check("activeEngine().provider==='opencode-go'&&!needsConnection()","connected")
        try await act("window.studyAnswers=[];const originalAnalyze=analyze;analyze=async input=>{const reply=await originalAnalyze(input);studyAnswers.push(reply);return reply}")
        try await injectExample("润色这篇游记，保留我的口吻，不要编造故事。","保留我的口吻。","不添原文没有的细节。","voice",true,"结尾不要升华。")
        try await injectExample("帮我润色书评，保留我的语气，别编经历。","保留原有语气。","结尾自然收住。","voice",true,"别写总结。")
        try await injectExample("润色这篇随笔，保留我的口吻，别编造新细节。","保留原有口吻。","在最后一个动作停下。","voice",true,"不要在结尾总结和升华。")
        try await act("$('methods').click();$('organize').click();$('vault-list').querySelector('.open-row').click();$('learn').click()")
        try await check("V.selected.size===3&&!!V.locked","only selected examples")
        try await act("$('method-yes').click()")
        try await waitFor("V.mode!=='thinking'",90)
        try await check("V.mode==='editor'&&V.draft.sources.length===3&&/口吻|语气/.test(V.draft.text)&&!/游记|书评|随笔/.test(V.draft.text)","live distillation")
        print("LIVE_DRAFT",try await run("V.draft.text") as Any)
        try await screenshot("learn")
        try await act("backVault();$('method-yes').click();backVault();backVault()")
        try await check("ui.page==='composer'&&ui.methods.length===1","discard did not save")
        let peer=try Library()
        for (name,text,cues) in [
          ("项目周报","先写本周进展，再列下周计划。","写周报"),
          ("每周工作总结","先写本周进展，再列下周计划。","每周总结"),
          ("客服回复","给顾客回复包裹查询时，先说明怎么帮他查包裹，不要承诺具体的送达日期。","回复顾客"),
          ("顾客回信","回复顾客的包裹查询，先解释查包裹的办法，不保证具体到货日期。","回信")]{
            _=try peer.saveMethod(["name":name,"cues":cues,"enabled":true,"category":"writing","style":"blend","sources":[],"text":text])
        }
        try await act("$('methods').click()",330)
        try await waitFor("ui.methods.length===5",5)
        try await act("$('method-summary').click()")
        guard testRewrites==1 else{throw AppIssue("unapproved call")}
        try await act("$('method-yes').click()")
        try await waitFor("!$('merge-apply').hidden",200)
        print("MODEL_RESPONSES",try await run("JSON.stringify(studyAnswers)") as Any)
        print("CANDIDATES",try await run("JSON.stringify(V.summary.groups.map(g=>[g.items.map(x=>x.name),g.ai,g.text]))") as Any)
        try await check("V.summary.failed===0&&V.summary.groups.length===2&&V.summary.groups.some(g=>g.literal)&&V.summary.groups.some(g=>g.ai&&/包裹|物流/.test(g.text)&&/不|避免/.test(g.text))&&$('merge-apply').disabled","live comparison, exact and semantic groups")
        try await screenshot("review")
        try await act("document.querySelector('.merge-check').click();$('merge-apply').click();$('method-no').click();backVault()")
        guard try peer.methods().count==5 && testInferences==0 else{throw AppIssue("cancel wrote changes")}
        print("LIVE_REVIEW_OK",testRewrites)
    }
}
