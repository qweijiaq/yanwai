import Foundation
import AppKit

// Runs only in ServiceAudit.app. The fixture owns its database and a private
// pasteboard. It never opens a file picker or sends events to a real window.
extension PotetoApp {
    @MainActor func studioAudit(_ mode:String)async throws{
        let env=ProcessInfo.processInfo.environment,live=mode=="studio-live"
        guard selfTesting,!panel.isVisible,!NSApp.isActive,Paths.home.lastPathComponent.hasPrefix("studio."),
              env["SYNTHETIC_ONLY"]=="1",let port=Int(env["TEST_PORT"] ?? ""),port>1024,port<65536
        else{throw AppIssue("isolated studio test only")}
        let peer=try Library()
        var extraCalls=live ? 0:1
        try await check("serviceOnly()","service build")
        if mode=="studio-reopen"{
            try await check("ui.project==='研发'&&ui.records.length===2&&!bookIndex().rows.length","separate project after relaunch")
            try await setDraft("把本周的工作进展列清楚，带上下阶段时间安排。")
            try await check("ui.personalChoice==='auto'&&ui.ruleMatch?.method.also?.length===1&&L.applied(ui.ruleMatch.method).every(m=>m.include===draft())","remembered pair after relaunch")
            guard testRewrites==0 else{throw AppIssue("model called on relaunch")}
            try await check("ui.methods.some(m=>m.exclude==='把这句翻译好')&&ui.methods.some(m=>m.principles&&m.fixed==='LOCAL_ONLY')","correction and analysis persist")
            try await act("$('pick-methods').click();$('project-open').click();$('project-option-0').click()",260)
            try await check("ui.project===''&&bookIndex().rows.length===2&&ui.records[0].applied.also.length===1","switching restores both versions")
            try await setDraft("把这句翻译好")
            try await check("!ui.ruleMatch","negative example persists")
            print("STUDIO_REOPEN_OK");return
        }
        try await check("needsConnection()&&ui.methods.length===1&&ui.methods[0].example&&!ui.records.length","fresh profile")
        if mode=="studio-restore"{
            let backup=try Data(contentsOf:Paths.home.appendingPathComponent("methods.json"))
            let file=try dictionary(backup)
            let rows=file["methods"] as! [Obj]
            try await act("$('methods').click();$('method-studio').click();$('library-import').click()")
            try await enter("import-text",String(decoding:backup,as:UTF8.self))
            try await act("$('import-preview').click()")
            try await check("$('import-item-'+(ui.methods.length+3)).disabled&&ui.methods.length===1","skip duplicate starter before restoration")
            try await act("$('import-save').click()",270)
            try await check("ui.methods.length===5&&ui.methods.every(m=>m.edition===1&&!m.sources.length)&&!ui.records.length","restore without identity or history")
            let restored=try peer.portableMethods(peer.methods())
            guard (rows as NSArray).isEqual(to:restored) else{throw AppIssue("restored fields differ")}
            print("STUDIO_RESTORE_OK");return
        }
        try await act("$('send').click()")
        if live{
            try await check("form.provider.id==='opencode-go'&&formData().auth==='opencode'&&formData().model==='deepseek-v4.1-flash'","approved provider")
        }else{
            try await act("$('service').click();chooser.idx=chooser.items.findIndex(p=>p.id==='custom');acceptChoice(chooser.idx)")
            try await enter("base-url","http://127.0.0.1:"+String(port)+"/v1")
            try await enter("model","test-service")
        }
        try await act("$('save-service').click()",340)
        try await check("!needsConnection()&&ui.page==='composer'","profile connected")
        try await act("$('methods').click();$('method-studio').click();$('library-import').click()")
        let batch=try jsonText([
            ["name":"进展结构","cues":"同步进度","text":"已完成和受阻的事分开写，写明需要谁配合。"],
            ["name":"排期说明","cues":"排期说明，排期","text":"区分已经确定和待确认的时间。"],
            ["name":"翻译","cues":"翻译","text":"不要改变产品名称。"],
            ["name":"翻译","cues":"翻译","text":"不要改变产品名称。"]
        ] as [[String:String]])
        try await enter("import-text",batch)
        try await act("$('import-preview').click()")
        try await check("$('import-item-3').disabled&&ui.methods.length===1&&!$('import-save').disabled","confirm before import, exact duplicate excluded")
        try await screenshot("import")
        try await act("$('import-save').click()",300)
        try await check("ui.page==='vault'&&ui.methods.length===4","three additions")
        try await act("backVault()")
        let sentence="把这周的开发情况发给组里同步进度，带上排期。"
        try await setDraft(sentence)
        try await check("ui.ruleMatch?.method?.name==='进展结构'&&ui.ruleMatch.method.also[0].name==='排期说明'","both methods selected")
        try await screenshot("matching")
        try await act("$('pick-methods').click()")
        try await check("document.activeElement.id==='studio-back'&&$('pick-one-0').getAttribute('aria-checked')==='true'","method picker focus")
        try await screenshot("picker")
        try await act("$('pick-one-1').click();$('pick-one-1').click();$('pick-apply').click()")
        try await check("ui.personalChoice.length===2&&ui.ruleMatch.method.also.length===1","manually combined")
        guard testRewrites==0 else{throw AppIssue("unexpected request before generate")}
        try await act("$('send').click()")
        try await waitFor("!ui.working",95)
        if !live{
            try await check("!!ui.issue&&draft()===ui.issue&&ui.retry.personal.also.length===1&&!ui.records.length&&$('try-offline').hidden","failure preserves input and pairing")
            guard testRewrites==1 else{throw AppIssue("unrequested retry")}
            try await act("$('try-again').click()")
            try await waitFor("!ui.working",30)
        }
        try await check("ui.current?.applied.also.length===1&&ui.records.length===1","combined rewrite saved")
        try await screenshot("combined")
        print("STUDIO_COMBINED",try await run("full(ui.current)") as Any)
        try await checkedCopy()
        try await act("$('mark-good').click()",220)
        try await act("$('methods').click()",230)
        try await check("$all('.vault-row').filter(e=>e.innerText.includes('组合好用')).length===2","combined helpful rating credits both")
        try await act("backVault();$('review-result').click()")
        try await check("ui.page==='studio'&&$('studio-body').innerText.includes('本次结果')","local review")
        try await act("studioBack();$('mark-fix').click()")
        try await enter("direction","预计日期请明确标为暂定。")
        try await act("$('for-future').click()")
        try await check("$('target-1')?.innerText.includes('排期说明')","specific method selectable")
        try await screenshot("feedback-target")
        try await act("$('target-1').click()")
        try await check("V.mode==='editor'&&methodData().name==='排期说明'&&methodData().text.includes('暂定')","secondary rule draft")
        try await act("$('method-replay').click()")
        try await waitFor("!!$('replay-case-0')",4)
        try await check("$('studio-body').innerText.includes('重点核对')","good version impact")
        try await screenshot("impact")
        try await act("studioBack();$('method-test').click()")
        try await check("!$('trial-go').disabled&&$('trial-after').innerText.includes('进展结构')","complete trial disclosure")
        guard testRewrites==1+extraCalls,try peer.methods().allSatisfy({$0["edition"] as? Int==1}) else{throw AppIssue("premature write or model request")}
        try await act("$('trial-go').click()")
        try await waitFor("V.trial.phase==='ready'||V.trial.phase==='error'",100)
        let blocked=(try await run("V.trial.phase==='error'&&V.trial.rejected==='source'") as? Bool)==true
        if !live || blocked{
            try await check("V.trial.phase==='error'&&V.trial.rejected==='source'&&!V.trial.result&&$('trial-accept').hidden&&$('trial-tip').innerText.includes('已拦下')&&ui.records.length===1","assumed attachment rejected without writing")
            guard testRewrites==2+extraCalls,try peer.methods().allSatisfy({$0["edition"] as? Int==1}) else{throw AppIssue("unexpected retry or write")}
            try await screenshot("trial-blocked")
            try await act("$('trial-go').click()")
            extraCalls+=1
            try await waitFor("V.trial.phase==='ready'||V.trial.phase==='error'",100)
        }
        try await check("V.trial.phase==='ready'&&$('trial-after').innerText.includes('暂定')","trial includes correction")
        try await screenshot("trial")
        print("STUDIO_TRIAL",try await run("full(V.trial.result)") as Any)
        try await act("$('trial-accept').click()",420)
        try await check("ui.page==='composer'&&ui.records.length===2&&ui.current.trial&&ui.current.applied.also[0].edition===2&&ui.current.applied.edition===1","secondary only updated")
        try await check("ui.records[1].feedback.successor===ui.records[0].id","adoption links history")
        try await act("shortcut('new')")
        try await setDraft("把这句翻译好")
        try await act("$('pick-methods').click();$('pick-correct-0').click()")
        try await check("$('correction-1').getAttribute('aria-pressed')==='true'","skip proposed")
        try await screenshot("correction")
        try await act("$('correct-save').click()",330)
        try await check("ui.page==='composer'&&!ui.ruleMatch","local negative example")
        try await act("$('methods').click();$('method-studio').click();$('library-replay').click()")
        try await waitFor("!!$('replay-case-0')",5)
        try await act("$('replay-case-0').click();$('replay-correct').click();$('replay-change-0').click();$('correct-save').click()",340)
        try await check("!!$('replay-undo')&&ui.methods[0].exclude.includes('同步进度')","direct replay exclusion")
        try await screenshot("undo")
        try await act("$('replay-undo').click()",300)
        try await check("!!$('replay-case-0')&&!$('replay-undo')&&!ui.methods[0].exclude","undo replay exclusion")
        try await act("studioBack();studioBack();$('add-method').click()")
        try await enter("method-name","通知润色")
        try await enter("method-text","润色通知时把具体动作说清楚，原因没写就不要编。只给正文。")
        try await act("$('must-add').click()")
        try await enter("method-must","LOCAL_ONLY")
        try await act("$('method-analyze').click()")
        try await check("!$('studio-body').innerText.includes('LOCAL_ONLY')","local fields never shown as sent")
        guard testRewrites==2+extraCalls else{throw AppIssue("model request before explicit analysis")}
        try await act("$('analyze-start').click()")
        try await waitFor("!!$('profile-save')||!$('message').hidden",95)
        try await check("textIn($('profile-principles')).length>5&&textIn($('profile-cues')).length>1","AI breaks down method")
        try await screenshot("analysis")
        print("STUDIO_OUTLINE",try await run("textIn($('profile-principles'))") as Any)
        try await act("$('profile-save').click()")
        try await check("methodData().principles&&methodData().fixed==='LOCAL_ONLY'&&ui.methods.length===4","apply to draft only")
        try await act("$('method-save').click()",320)
        try await check("ui.methods.length===5&&!!ui.methods[0].principles","reviewed outline saved")
        try await act("$('method-studio').click();$('library-backup').click();$('backup-yes').click()",350)
        try await check("!!$('backup-done')","local backup created")
        try await act("$('backup-done').click();backVault();$('pick-methods').click();$('project-open').click()")
        try await enter("project-name","研发")
        try await act("$('project-switch').click()",320)
        try await check("ui.project==='研发'&&ui.page==='composer'&&ui.records.length===2&&!bookIndex().rows.length","isolated history immediate")
        try await setDraft(sentence)
        try await check("!ui.matched&&ui.ruleMatch.method.also.length===1","no cross-project automatic reuse")
        // Only the reviewed task and labels go to the recommender. The
        // second line remains available to the user in the original draft.
        try await setDraft("把本周的工作进展列清楚，带上下阶段时间安排。\nLOCAL_ONLY")
        try await act("$('pick-methods').click();$('pick-ai').click()")
        try await check("ui.page==='studio'&&!$('ai-send').disabled&&!$('studio-body').innerText.includes('LOCAL_ONLY')","opt-in shortlist excludes local material")
        guard testRewrites==3+extraCalls else{throw AppIssue("sent without approval")}
        try await screenshot("ai-review")
        try await act("$('ai-send').click()")
        try await waitFor("!studioView.cancel",70)
        try await check("!!$('pick-apply')&&ui.personalChoice==='auto'&&$all('.pick-line [aria-checked=true]').length===2","AI pair ready for human review")
        try await screenshot("ai-suggested")
        try await act("$('pick-apply').click()")
        try await check("L.applied(ui.ruleMatch.method).map(m=>m.name).sort().join(',')===['排期说明','进展结构'].sort().join(',')&&draft().includes('LOCAL_ONLY')&&ui.records.length===2","confirmed pair keeps original and creates no history")
        try await act("$('pick-methods').click();$('pick-remember').click()")
        try await check("!!$('remember-save')&&!$('studio-body').innerText.includes('LOCAL_ONLY')","remember review excludes the attached material")
        try await screenshot("remember")
        try await act("$('remember-save').click()",270)
        try await check("ui.page==='composer'&&ui.personalChoice==='auto'&&L.applied(ui.ruleMatch.method).length===2&&ui.methods.filter(m=>m.include==='把本周的工作进展列清楚，带上下阶段时间安排。').length===2","selected pair now matches locally")
        guard !panel.isVisible && !NSApp.isActive && testRewrites==4+extraCalls && testInferences==0 else{throw AppIssue("unexpected activation or requests")}
        print("STUDIO_NATIVE_OK",live ? "Go":"loopback",testRewrites)
    }
}
