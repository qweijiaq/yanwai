import AppKit
import Foundation
extension PotetoApp {
    @MainActor func enter(_ id:String,_ text:String)async throws{
        let s=try jsonText(text)
        try await act("setText('"+id+"',"+s+",true);$('"+id+"').dispatchEvent(new InputEvent('input',{bubbles:true}))")
    }
    @MainActor func injectExample(_ raw:String,_ title:String,_ body:String,_ topic:String,_ star:Bool=false,_ note:String="")async throws{
        guard let store=library else{throw AppIssue("db missing")}
        guard let key=try await run("Poteto.normalizeKey("+jsonText(raw)+")") as? String else{throw AppIssue("key missing")}
        let row=try store.insert(["raw":raw,"key":key,"refs":["raise","root"],"topic":topic,"title":title,"body":body,"note":note,"mode":"model"])
        if star{try store.star(row["id"] as! String,true)}
        let data=try jsonText(store.read())
        try await act("ui.records="+data)
    }
    @MainActor func featureAudit()async throws{
        try await check("ui.methods.length===1&&ui.methods[0].example&&ui.methods[0].enabled","built-in polish example seeded once")
        try await act("$('example-bug').click()")
        try await check("draft()==='帮我优化一下闪退'&&$('way').innerText==='防止复发'","original phrase chooses prevention automatically")
        try await screenshot("40-detected")
        try await act("$('technique').click()")
        try await check("$('method-list').children.length===6&&document.activeElement===$('method-list')","handmade mode picker focuses list")
        try await screenshot("41-methods")
        try await act("$('method-diagnose').click()")
        try await check("$('way').innerText==='只排查'&&document.activeElement===$('draft')","choose diagnostic and restore caret")
        try await act("$('technique').click();$('method-auto').click()")
        try await setDraft("帮我优化一下闪退，只分析，不改代码")
        try await act("$('technique').click()")
        try await check("$('way').innerText==='只排查'&&$('method-prevent').disabled","explicit read-only cannot be expanded")
        try await screenshot("42-disabled")
        try await act("escape()")
        try await injectExample("帮我优化一下闪退","请定位并修复闪退的根因，补上回归验证。","先沿原操作复现，对照正常运行记录。补一条旧版会失败、新版能通过的回归测试。","crash")
        try await setDraft("帮我优化一下闪退")
        try await check("ui.matched&&!$('matches').hidden&&$('send-label').textContent==='防复发改写'","earlier cached output offers intentional upgrade")
        try await screenshot("43-upgrade")
        try await act("$('draft').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))")
        try await waitFor("!ui.working")
        try await check("ui.records.length===2&&ui.current?.mode==='model'&&ui.current.title==='让这类闪退以后都不再发生。'&&Object.values(Poteto.coverage(ui.current.body)).every(Boolean)","real original rewrite, goal and all proof dimensions")
        try await checkedCopy()
        try await act("$('compare').click()")
        try await check("ui.comparing&&$('previous-copy').textContent.includes('补上回归验证')","compare with pre-upgrade version")
        try await screenshot("44-compare")
        try await act("$('against-raw').click()")
        try await check("$('previous-copy').textContent===ui.current.raw","compare with original")
        try await act("$('refine').click()")
        try await check("ui.adjusting&&document.activeElement===$('direction')&&$('adjust-run').disabled","refine has focus and empty disabled state")
        try await enter("direction","重点关注冷启动时的情况。")
        try await screenshot("45-direction")
        try await act("$('adjust-run').click()");try await waitFor("!ui.working")
        try await check("ui.records.length===3&&ui.records[0].parent===ui.records[1].id&&ui.current.raw===ui.records[1].raw&&/冷启动/.test(full(ui.current))","directed rewrite makes a child version with the requested change")
        try await act("$('compare').click()");try await screenshot("46-compare-revision")
        try await act("$('new').click();$('phrases').click()")
        try await check("ui.page==='clips'&&ui.clips.length===4","open common phrases")
        try await act("$('clip-add').click()")
        try await check("document.activeElement===$('clip-field')&&$('clip-save').disabled","blank phrase disabled and focused")
        try await enter("clip-field","这份报告只需列出事实与依据。")
        try await act("$('clip-save').click()",160)
        try await check("ui.clips.length===5&&$('clip-list').firstChild.innerText.includes('报告')","phrase persisted")
        try await screenshot("47-clips")
        try await act("$('clip-list').firstChild.querySelector('.take-clip').click()")
        try await check("draft()===ui.clips[0]","common phrase goes into editor without generation")
        try await act("$('new').click();$('methods').click()")
        try await check("V.area==='mine'&&$('vault-list').children.length===1","personal library")
        try await act("$('inspire').click()")
        try await check("$('vault-list').children.length===Object.keys(Poteto.library).length&&$('vault-list').children.length>=20","browse original method notes")
        try await screenshot("48-public")
        try await act("$('add-method').click()")
        try await check("document.activeElement===$('method-name')&&$('method-save').disabled","new method name focused and missing fields blocked")
        try await enter("method-name","我的文章润色")
        try await enter("method-cues","润色文章，去 AI 味，润色稿子")
        try await enter("method-text","保留作者的停顿和说话方式，不编造采访原话。")
        try await check("!$('method-save').disabled&&methodData().category==='polish'","input categorized and savable")
        try await screenshot("49-editor")
        try await act("$('method-save').click()",140)
        try await check("ui.methods.length===2&&ui.methods[0].edition===1&&!ui.methods[0].example","personal rule saved")
        try await act("backVault()")
        try await setDraft("能不能帮我润色这篇文章")
        try await check("ui.ruleMatch?.method.name==='我的文章润色'&&$('rule-inspect').innerText==='我的文章润色'","newly saved user method outranks sample")
        try await screenshot("50-method-trigger")
        try await act("$('rule-skip').click()")
        try await check("!ui.ruleMatch&&!$('rule-resume').hidden","per-draft opt out")
        try await act("$('rule-resume').click()")
        try await check("!!ui.ruleMatch","per-draft opt in restored")
        try await setDraft("请润色这篇文章")
        try await act("$('send').click()");try await waitFor("!ui.working")
        try await check("ui.current?.applied?.edition===1&&/采访|引语|原话/.test(full(ui.current))","local generation reflects custom method")
        try await screenshot("51-personal-result")
        try await injectExample("润色这篇游记，保留我的语气，不要编造故事。","保留作者的语气，整理叙事顺序。","删掉空话，不要编造原文没有的故事。","voice",true,"写完不要刻意升华。")
        try await injectExample("把这篇文章写得像人说话，保留我的口吻，别给我编经历。","保留我的口吻润色文章。","用原稿中的细节，不虚构经历，省去口号。","voice",true,"不需要结尾的总结。")
        try await injectExample("优化一下稿子，写得自然些，不许编故事。","让文字自然。","保留原文里的真实经历和判断，最后一句停在发生的动作上。","voice",true,"别加总结。")
        try await act("$('methods').click();$('organize').click()")
        try await check("$('vault-list').children.length===2&&$('vault-list').innerText.includes('文章润色')&&$('vault-list').innerText.includes('故障修复')","group by task and deduplicate retries")
        try await screenshot("52-auto-group")
        try await act("$('vault-list').querySelector('.open-row').click()")
        try await check("V.mode==='samples'&&V.target?.name==='我的文章润色'&&V.selected.size===3&&V.items.length===4","prefer three approved examples for updating")
        try await screenshot("53-select")
        try await act("$('learn').click()")
        try await check("V.mode==='thinking'","local-only synthesis started")
        try await waitFor("V.mode!=='thinking'",80)
        try await check("V.mode==='editor'&&V.draft.id===ui.methods[0].id&&ui.methods[0].edition===1&&V.draft.sources.length===3","suggested edits pending explicit approval")
        try await check("/口吻|停顿|说话方式/.test(V.draft.text)&&/自然收尾|升华|总结/.test(V.draft.text)&&!V.draft.text.includes('作者本人的口吻')&&/编造/.test(V.draft.text)&&/采访/.test(V.draft.text)&&!/游记/.test(V.draft.text)","summary preserves prior rules and recurring preferences, omits one-time story")
        try await screenshot("54-review")
        try await act("$('editor-guidance').click()")
        try await check("V.mode==='support'&&$('evidence').querySelectorAll('.record-proof').length===3","trace suggested rules to the three selected originals")
        try await screenshot("55-evidence")
        try await act("escape();$('method-save').click()",180)
        try await check("ui.methods.length===2&&ui.methods[0].edition===2&&ui.methods[0].sources.length===3","adopt into same method, new revision")
        try await act("backVault();shortcut('new')")
        try await setDraft("请润色这篇文章")
        try await check("ui.matched&&ui.ruleMatch.method.edition===2&&$('send-label').textContent==='按新方式改写'","old response is never reused across rule revisions")
        try await screenshot("56-renew")
        try await act("$('send').click()");try await waitFor("!ui.working")
        try await check("ui.current.applied.edition===2&&ui.current.mode==='model'&&/口吻|语气|说话方式|停顿/.test(full(ui.current))&&/总结|升华|收尾|结尾|说完|套话/.test(full(ui.current))&&!/游记/.test(full(ui.current))","new generation reflects distilled method without one-off subject")
        try await screenshot("57-learned-result")
        try await checkedCopy()
        try await act("$('compare').click()")
        try await check("$('previous-copy').textContent.includes('采访')||$('previous-copy').textContent.includes('引语')||$('previous-copy').textContent.includes('原话')","compare to result before learning")
        try await screenshot("58-before-after")
        try await act("$('methods').click()");try await screenshot("59-methods")
        try await act("$('vault-list').querySelector('.open-row').click();$('method-skill').click()")
        try await check("V.mode==='export'&&$('skill-preview').innerText.includes('name: yanwai-polish-')&&!$('skill-preview').innerText.includes('游记')","skill preview omits sources")
        try await screenshot("60-skill")
        try await enter("skill-slug","../escape");try await check("$('skill-export').disabled","invalid export name disabled")
        try await enter("skill-slug","polish-my-prose")
        try await act("$('skill-export').click()",180)
        let directory=Paths.home.appendingPathComponent("Exports")
        let files=FileManager.default.enumerator(at:directory,includingPropertiesForKeys:nil)?.allObjects as? [URL] ?? []
        guard let file=files.first(where:{$0.lastPathComponent=="SKILL.md"}),file.deletingLastPathComponent().lastPathComponent=="polish-my-prose",
              let preview=try await run("$('skill-preview').textContent") as? String,try String(contentsOf:file,encoding:.utf8)==preview else{throw AppIssue("FAIL export differs from preview")}
        print("PASS exported SKILL.md matches preview, no install")
        try await act("escape();escape();escape();$('prefs').click()")
        try await act("$('dark-theme').click();",175)
        try await check("ui.theme==='dark'&&document.documentElement.dataset.theme==='dark'","dark appearance")
        try await act("$('pref-back').click()");try await screenshot("61-dark")
        print("FEATURES_OK")
    }
    @MainActor func featuresReopen()async throws{
        try await check("ui.theme==='dark'&&ui.clips.length===5&&ui.methods.length===2&&ui.methods[0].edition===2","reopen saved clips, theme, learned and starter methods")
        try await setDraft("请润色这篇文章")
        try await check("ui.matched?.applied?.edition===2&&$('send-label').textContent==='复用上版'","learned prompt cache valid after restart")
        try await act("$('send').click()")
        try await check("!ui.working&&ui.current?.applied?.edition===2","reopen saved learned result without inference")
        try await act("$('methods').click();$('vault-list').querySelector('.open-row').click();$('method-history').click()",180)
        try await check("V.mode==='versions'&&$('vault-list').children.length===2","version browser")
        try await screenshot("62-versions-dark")
        try await act("$('vault-list').children[1].querySelector('.open-row').click()")
        try await check("V.mode==='editor'&&V.draft.edition===2&&!$('method-save').disabled&&!methodData().text.includes('升华')","load previous method as editable draft")
        try await act("$('method-save').click()",180)
        try await check("ui.methods[0].edition===3&&!ui.methods[0].text.includes('升华')","rollback retains complete edition history")
        try await act("$('vault-list').querySelector('.toggle').click()",180)
        try await check("!ui.methods[0].enabled","disable auto match")
        try await act("$('vault-list').querySelector('.open-row').click();$('method-delete').click()")
        try await check("document.activeElement===$('method-no')&&!!V.locked","removal dialog defaults to cancel")
        try await act("escape();$('method-delete').click();$('method-yes').click()",160)
        try await check("ui.methods.length===1&&ui.records.some(d=>d.applied?.edition===2)","removing the method leaves prior prompts")
        try await act("$('vault-list').querySelector('.open-row').click();$('method-delete').click();$('method-yes').click()",160)
        try await check("ui.methods.length===0","starter can be deleted")
        print("FEATURES_REOPEN_OK")
    }
}

extension PotetoApp {
    @MainActor func restoreStudy()async throws{
        try await check("ui.methods.length===2&&ui.methods[0].sources.length===3&&ui.records.length===4&&ui.records[0].mode==='service'","reload three chosen examples and their live result")
        try await setDraft("帮我把这篇文章润一润")
        try await check("ui.ruleMatch?.method?.id===ui.methods[0].id&&$('send-label').textContent==='复用上版'","learned rule and reusable version survive a restart")
        try await screenshot("77-reuse")
        try await act("$('rule-inspect').click()")
        try await check("V.mode==='editor'&&V.evidence.length===3&&/保留作者/.test(V.draft.text)&&/自然收尾/.test(V.draft.text)","original method and evidence retained")
        try await screenshot("78-method")
        try await check("getComputedStyle($('method-form')).opacity==='1'","method editor remains legible when motion is suspended")
        try await act("$('editor-guidance').click()")
        try await check("V.mode==='support'&&$('evidence').querySelectorAll('.record-proof').length===3","lookup evidence after restart")
        try await screenshot("79-support")
        try await act("escape();$('method-skill').click()")
        try await check("V.mode==='export'&&/自然收尾/.test($('skill-preview').innerText)&&!/游记|书评/.test($('skill-preview').innerText)","export uses the confirmed method and excludes source prompts")
        try await screenshot("82-skill")
        try await act("escape();escape();$('reuse').click()")
        try await check("!ui.working&&ui.current?.mode==='service'&&ui.current?.engine==='deepseek-v4.1-flash'&&ui.records.length===4&&ui.current.id===ui.records[0].id","reuse exact live version with no additional generation")
        try await screenshot("83-reopened")
        try await check("getComputedStyle($('reading')).opacity==='1'","saved text fully visible")
        try await checkedCopy()
        print("STUDY_REOPEN_OK")
    }
    @MainActor func checkConflictingEvidence()async throws{
        try await check("activeEngine().provider==='bundled'&&ui.records.length===0","isolated local conflict database")
        try await injectExample("请润色，保持我的语气。不要写总结。","以作者的语气改稿。","别加多余的总结。","voice",true)
        try await injectExample("润色这篇文章，保留口吻。不要加结尾总结。","润色文章。","保留口吻，写完就停。","voice",true)
        try await injectExample("改一下稿子，结尾必须写总结。","改写这篇稿件。","保留已有信息，按要求写一段总结。","voice",true)
        try await act("updateDraft();$('open-suggestion').click()")
        try await check("V.selected.size===3&&V.mode==='samples'","three distinct conflicting samples selected")
        try await act("$('learn').click()")
        try await waitFor("V.mode!=='thinking'",80)
        try await check("V.mode==='editor'&&$('method-banner').innerText.includes('结尾是否总结')&&/口吻/.test(V.draft.text)&&!/总结|收尾|升华/.test(V.draft.text)&&ui.methods.length===1","conflicting closing excluded and shared preference kept")
        try await screenshot("80-conflict")
        try await act("$('editor-guidance').click()")
        try await check("V.mode==='support'&&$('evidence').innerText.includes('有分歧')&&$('evidence').querySelectorAll('.record-proof').length===3","conflict and original evidence available together")
        try await screenshot("81-conflict-review")
        try await act("escape();escape();$('method-yes').click()",180)
        try await check("V.mode==='samples'&&ui.methods.length===1&&ui.records.length===3","cancel review does not teach the app")
        print("CONFLICT_OK")
    }
    @MainActor func learnWithService(fresh:Bool=false)async throws{
        if fresh{
            try await check("activeEngine().provider==='bundled'&&ui.records.length===0","single-request study starts clean")
            try await act("$('prefs').click();$('manage').click()")
            try await act("$('use-api').click()")
            try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&textIn($('model'))==='deepseek-v4.1-flash'","authorized provider only")
            try await act("$('save-service').click()",220)
            try await act("$('pref-back').click()")
        }
        try await check("activeEngine().auth==='opencode'&&activeEngine().provider==='opencode-go'&&ui.methods.length===1","live study uses isolated data with authorized OpenCode")
        try await act("shortcut('new')")
        try await screenshot("70-home")
        try await injectExample("帮我润色这篇游记，保留我的口吻，不要编故事。","按作者的语气润色文章。","忠于原文，不添加见闻，写完自然收尾。","voice",true,"不要总结和升华。")
        try await injectExample("把书评改得自然，保留我的语气，别加没发生的事。","让用词更接近日常表达。","保留书中的事实，去掉空泛结尾。","voice",true,"别在结尾写总结。")
        try await injectExample("润色这篇文章，让它说人话，不许编造新细节。","让句子读起来顺口。","保留作者写下的细节，删掉空话。","voice",true,"结尾不要刻意升华。")
        try await act("updateDraft()")
        try await check("!$('suggest-learning').hidden&&ui.suggestion?.group?.category==='polish'","local proactive hint after accumulating approved examples")
        try await screenshot("71-proactive")
        try await act("$('open-suggestion').click()")
        try await check("V.selected.size===3&&V.mode==='samples'&&!V.target","the hint opens the three intended originals")
        try await screenshot("72-selected")
        try await act("$('learn').click()")
        try await waitFor("V.mode!=='thinking'",80)
        try await check("V.mode==='editor'&&V.draft.sources.length===3&&V.draft.text.includes('口吻')&&!/游记|书评/.test(V.draft.text)","offline extraction omits source-specific subjects")
        try await enter("method-name","我的文章润色")
        try await screenshot("73-local-summary")
        try await act("$('method-save').click()",175)
        try await check("V.mode==='list'&&ui.methods[0].sources.length===3","explicitly saved local distillation")
        try await act("backVault();shortcut('new')")
        try await setDraft("帮我把这篇文章润一润")
        try await check("ui.ruleMatch?.method?.id===ui.methods[0].id&&$('rule-why').innerText.includes('发给模型')","the user's saved preference is visible before sending")
        try await screenshot("74-live-input")
        try await act("$('send').click()")
        try await waitFor("!ui.working")
        try await check("ui.current?.mode==='service'&&ui.current?.applied?.name==='我的文章润色'&&/口吻|声音|语气|用词|语言习惯|说话/.test(full(ui.current))&&/升华|总结|收尾|结尾|结论|拔高/.test(full(ui.current))&&!/游记|书评/.test(full(ui.current))","live generation uses adopted rules without one-off subjects")
        try await screenshot("75-live-learned")
        try await checkedCopy()
        try await act("$('reference').click()");try await screenshot("76-reason")
        if fresh{print("FRESH_STUDY_OK");return}
        try await act("escape();$('new').click();$('example-bug').click()")
        try await check("ui.matched&&ui.matched.mode!=='service'&&$('way').innerText==='防止复发'","old offline version is available without charge")
        try await act("$('reuse').click();$('older').click()")
        try await check("ui.current?.mode==='service'&&ui.current.title==='让这类闪退以后都不再发生。'","cloud prevention result survives method changes")
        try await screenshot("77-live-bug")
        print("CLOUD_STUDY_OK")
    }
}

extension PotetoApp {
    @MainActor func feedbackAudit(_ live:Bool)async throws{
        let raw="帮我把这篇文章润一润", correction="保留每一条脚注和引文，编号不能改动。"
        try await check("ui.records.length===0&&ui.methods.length===1&&activeEngine().provider==='bundled'","clean feedback workspace")
        if live{
            try await act("$('prefs').click();$('manage').click()")
            try await act("$('use-api').click()")
            try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&textIn($('model'))==='deepseek-v4.1-flash'","explicit authorized provider and model")
            try await act("$('save-service').click()",220)
            try await act("$('pref-back').click()")
            try await check("activeEngine().auth==='opencode'&&activeEngine().provider==='opencode-go'","provider ready")
        }
        try await setDraft(raw)
        try await check("!!ui.ruleMatch&&ui.ruleMatch.method.example&&ui.ruleMatch.method.edition===1","starter is active for ordinary prose")
        try await act("$('send').click()")
        try await waitFor("!ui.working",90)
        try await check("ui.current?.applied?.edition===1&&ui.records.length===1&&!ui.current.feedback&&ui.current.mode==='"+(live ? "service":"model")+"'","real first draft from selected model")
        try await screenshot("81-result")
        try await checkedCopy()
        try await act("$('fav').click()")
        try await check("ui.current.star&&!ui.current.feedback","neither copying nor starring is an endorsement")
        try await act("$('mark-fix').click()")
        try await check("ui.adjusting&&document.activeElement===$('direction')&&$('for-future').disabled&&$('save-fix').disabled","empty feedback is disabled and focused")
        try await screenshot("82-disabled")
        try await enter("direction",correction)
        try await check("!$('for-future').disabled&&!$('save-fix').disabled","correction can be filed locally")
        try await screenshot("83-correct")
        try await act("$('save-fix').click()")
        try await check("ui.current?.feedback?.rating==='fix'&&ui.current.star&&ui.methods[0].edition===1","mark for later without changing method")
        try await act("$('history').click()");try await act("$('followup').click()")
        try await check("listRows().length===1&&$('list').innerText.includes('脚注')","follow-up list shows the correction")
        try await enter("search","编号")
        try await check("listRows().length===1","feedback searchable")
        try await screenshot("84-queue")
        try await act("$('list').querySelector('.summary').click();$('mark-fix').click()")
        try await check("textIn($('direction')).includes('脚注')","resume correction from history")
        try await act("$('for-future').click()")
        try await check("V.mode==='editor'&&!$('method-test').disabled&&$('method-save').hidden&&methodData().fixed==='保留每一条脚注和引文，编号不能改动。'&&!methodData().text.includes('脚注')&&!methodData().text.includes(ui.current.raw)","rule only, no raw sentence or previous answers appended")
        try await screenshot("85-draft")
        try await act("$('method-test').click()")
        try await check("V.mode==='trial'&&V.trial.phase==='preview'&&!$('trial-go').disabled&&$('trial-raw').textContent===ui.current.raw&&ui.methods[0].edition===1","preview with the original text, no side effects")
        try await screenshot("86-preview")
        try await check("V.trial.localOnly&&!JSON.stringify(Poteto.forService(V.trial.plan)).includes('脚注')","local requirement excluded from provider request")
        try await act("$('trial-go').click()")
        try await check("V.trial.phase==='ready'&&full(V.trial.result)===full(ui.current)+'\\n\\n保留每一条脚注和引文，编号不能改动。'","local-only trial is original plus exact feedback")
        guard testRewrites+testInferences==1 else{throw AppIssue("local change fired inference")}
        print("PASS mandatory-only trial starts no generation")
        try await screenshot("86-local")
        try await act("$('trial-back').click()")
        try await act("setText('method-text',methodData().text+' 优先删掉重复的铺垫，让开头直接说事。');$('method-text').dispatchEvent(new InputEvent('input',{bubbles:true}));$('method-test').click()")
        try await check("!V.trial.localOnly&&!JSON.stringify(Poteto.forService(V.trial.plan)).includes('脚注')&&Poteto.forService(V.trial.plan).user.includes('开头直接说事')","only prose rule and raw go to model")
        if !live{
            try await act("$('trial-go').click()",100)
            try await check("V.trial.phase==='running'&&$('trial-accept').hidden","cannot adopt until the model returns")
            try await act("$('trial-stop').click()",200)
            try await check("V.trial.phase==='preview'&&ui.records.length===1&&ui.methods[0].edition===1","real inference cancelled safely")
        }
        try await act("$('trial-go').click()")
        try await waitFor("V.trial.phase!=='running'",90)
        try await check("V.trial.phase==='ready'&&V.trial.result.mode==='"+(live ? "service":"model")+"'&&full(V.trial.result).endsWith('保留每一条脚注和引文，编号不能改动。')&&$('trial-after').textContent===full(V.trial.result)","real same-input trial retains specific feedback")
        try await screenshot("87-trial")
        let pb=NSPasteboard(name:.init("local.poteto.test"));pb.clearContents()
        try await act("$('trial-copy').click()")
        let copied=try await run("full(V.trial.result)") as? String
        guard copied==pb.string(forType:.string), copied != nil else{throw AppIssue("copy failed")}
        pb.clearContents()
        try await check("ui.methods[0].edition===1&&ui.records.length===1&&ui.current.feedback.rating==='fix'","trial copy preserves original method and history")
        try await act("$('trial-accept').click();$('trial-accept').click()",300)
        try await check("ui.page==='composer'&&ui.records.length===2&&ui.current.trial&&!ui.current.feedback&&ui.methods[0].edition===2&&ui.records[1].feedback.successor===ui.current.id&&ui.current.parent===ui.records[1].id&&ui.current.applied.id===ui.methods[0].id","one adoption saves one linked child without endorsing")
        try await screenshot("88-adopt")
        try await act("$('new').click()")
        try await check("ui.suggestion?.follow?.id===ui.records[0].id&&!$('suggest-learning').hidden","prompt to verify the accepted method")
        try await screenshot("89-reminder")
        try await act("$('open-suggestion').click();$('mark-good').click()")
        try await check("ui.current.feedback.rating==='good'&&!ui.current.star&&!nextOutcome()","explicit good closes pending task independently of favorite")
        try await screenshot("90-good")
        try await act("$('edit').click()")
        try await enter("rewrite","保留我的口吻，整理措辞。\n这是后来手动保存的备选稿，尚未用过，不能抢占好用版。")
        try await act("$('save-edit').click()")
        try await check("ui.records.length===3&&!ui.current.feedback&&!ui.current.trial&&ui.current.mode==='manual'","manual edit is a new unrated option")
        try await act("$('new').click()")
        try await setDraft(raw)
        try await check("$('send-label').innerText==='复用好用版'&&ui.matched.id===ui.records[1].id","older approved version beats later neutral draft")
        try await screenshot("91-reuse")
        try await act("$('send').click()")
        try await check("!ui.working&&ui.current.id===ui.records[1].id&&ui.records.length===3","same input uses approved result without inference")
        try await act("$('new').click()")
        try await setDraft("帮我优化一下闪退")
        try await check("!ui.ruleMatch&&$('way').innerText==='防止复发'","feedback does not affect unrelated bug fixes")
        try await setDraft("润色这篇文章，删除所有脚注")
        try await check("!ui.ruleMatch","new explicit restriction beats method")
        try await setDraft("帮我润色一下这篇稿子")
        try await check("ui.ruleMatch?.method.edition===2&&!ui.matched","different wording matches only the new method")
        try await act("$('send').click()")
        try await waitFor("!ui.working",90)
        try await check("ui.current?.applied?.edition===2&&full(ui.current).endsWith('保留每一条脚注和引文，编号不能改动。')&&!Poteto.revisionBase(ui.current).includes('编号不能改动')&&ui.current.mode==='"+(live ? "service":"model")+"'","real new request carries feedback into the next generation")
        try await screenshot("92-fresh")
        try await checkedCopy()
        try await act("$('history').click()");try await act("$('endorsed').click()")
        try await check("listRows().length===1&&listRows()[0].trial","only reviewed version in good filter")
        try await screenshot("93-endorsed")
        guard live ? (testRewrites==3 && testInferences==0):(testRewrites==0 && testInferences==4) else{throw AppIssue("model request count mismatch")}
        print("GENERATION_COUNT",testRewrites,testInferences)
        print(live ? "LIVE_FEEDBACK_OK":"FEEDBACK_OK")
    }
    @MainActor func feedbackReopen()async throws{
        try await check("ui.records.length===4&&ui.methods.length===1&&ui.methods[0].edition===2&&ui.methods[0].fixed==='保留每一条脚注和引文，编号不能改动。'&&!nextOutcome()","reopen retained method revision and closed queue")
        try await setDraft("帮我把这篇文章润一润")
        try await check("ui.matched?.feedback?.rating==='good'&&ui.matched.id===ui.records[2].id","reopen prefers the approved version")
        try await act("$('send').click()")
        try await check("!ui.working&&ui.current.id===ui.records[2].id&&ui.records.length===4&&ui.current.trial","reopen instantly reuses same approved result")
        try await act("$('mark-good').click()")
        try await check("!ui.current.feedback&&nextOutcome().id===ui.current.id","undo rating reopens trial")
        try await act("$('mark-good').click()")
        try await check("!nextOutcome()&&ui.current.feedback.rating==='good'","reconfirm closes the loop")
        try await act("$('methods').click()")
        try await check("$('vault-list').innerText.includes('本版好用 1 次')","feedback count linked to current edition only")
        try await screenshot("94-edition")
        try await act("$('vault-list').querySelector('.open-row').click();$('method-history').click()")
        try await check("V.mode==='versions'","original edition still accessible")
        try await screenshot("95-history")
        guard testInferences==0&&testRewrites==0 else{throw AppIssue("unnecessary inference after reopening")}
        print("REOPEN_GENERATIONS",testRewrites,testInferences)
        print("FEEDBACK_REOPEN_OK")
    }
}

extension PotetoApp {
    @MainActor func feedbackStudy()async throws{
        let correction="保留每一条脚注和引文，编号不能改动。"
        try await check("ui.records.length===0&&activeEngine().provider==='bundled'","collection is isolated and offline")
        let originals=["帮我润色这篇游记，保留我的语气。","润色文章，保留作者的语气。","把这段话改得自然些，保留我的语气。"]
        for raw in originals {
            try await injectExample(raw,"整理文章，调整语气。","仅供这一次试验的旧回答，不能把它当作方法。","voice",true)
            try await act("view(ui.records[0]);$('mark-fix').click()")
            try await enter("direction",correction)
            try await act("$('save-fix').click()")
            try await check("ui.current.feedback.rating==='fix'&&ui.current.star","independent explicit correction")
            try await act("$('new').click()")
        }
        try await check("ui.suggestion?.group?.items.length===3&&$('suggest-title').innerText.includes('相同反馈')","three corrections become one suggestion")
        try await screenshot("101-repeat")
        try await act("$('open-suggestion').click()")
        try await check("V.mode==='samples'&&V.selected.size===3&&!L.distillPrompt(selectedRows()).includes('旧回答')","rejected answers excluded even when starred")
        try await screenshot("102-selection")
        let began=Date()
        try await act("$('learn').click()")
        try await waitFor("V.mode!=='thinking'",90)
        let first=Date().timeIntervalSince(began)
        try await check("V.mode==='editor'&&!!bookIndex().study?.answer&&methodData().fixed==='保留每一条脚注和引文，编号不能改动。'&&(methodData().text.match(/语气|口吻/g)||[]).length===1&&!/旧回答|游记|脚注|引文|编号/.test(methodData().text)&&!/脚注|引文|编号/.test(bookIndex().study.prompt.split('<|im_start|>user').at(-1))","real local study keeps required lines separate, deduplicates style and omits rejected answers and one-off subjects")
        try await screenshot("103-combined")
        try await act("backVault();$('method-yes').click()")
        try await check("V.mode==='samples'&&V.selected.size===3&&!V.loading","discarded proposal returns to selected evidence")
        try await act("window.initialCache=bookIndex().study")
        let retry=Date()
        try await act("$('learn').click()",5)
        try await waitFor("V.mode==='editor'",10)
        let second=Date().timeIntervalSince(retry)
        try await check("bookIndex().study===window.initialCache&&methodData().fixed.includes('每一条脚注')","identical selection reuses local result within the same history revision")
        guard testInferences==1 && testRewrites==0 else{throw AppIssue("repeated study must not infer again")}
        print("STUDY_MS",Int(first*1000),Int(second*1000))
        try await act("$('method-test').click()")
        try await check("V.mode==='trial'&&V.trial.items.length===3&&!$('trial-switch').hidden&&$('test-prev').disabled&&!$('trial-go').disabled","select a specific example before trying a proposal")
        try await act("$('test-next').click()")
        try await check("V.trial.index===1&&$('trial-raw').innerText===ui.records[1].raw","trial preview uses only selected sample")
        try await check("!/脚注|引文|编号/.test(Poteto.forService(V.trial.plan).user)","local mandatory feedback never re-enters remote service body through distillation")
        try await screenshot("104-choice")
        try await act("$('trial-go').click()");try await waitFor("V.trial.phase!=='running'",90)
        try await check("V.trial.phase==='ready'&&V.trial.result.mode==='model'&&full(V.trial.result).endsWith('保留每一条脚注和引文，编号不能改动。')","real local trial for selected history sample")
        try await act("$('trial-accept').click()",260)
        try await check("ui.methods.length===2&&ui.methods[0].edition===1&&ui.methods[0].sources.length===3&&ui.records.filter(pendingOutcome).length===3&&ui.records[2].feedback.successor===ui.current.id&&!bookIndex().study","only tested feedback is replaced by one pending trial and cache invalidates")
        try await act("$('mark-good').click()")
        try await check("ui.records.filter(pendingOutcome).length===2","review closes one item, not all unrelated tasks")
        try await act("$('new').click();$('open-suggestion').click();$('mark-fix').click();$('for-future').click()")
        try await check("V.mode==='editor'&&V.replay&&!$('method-test').disabled&&$('method-save').hidden","use the learned method for another unresolved correction")
        try await act("$('method-test').click();$('trial-go').click()")
        try await waitFor("V.trial.phase!=='running'",90)
        try await check("V.trial.phase==='ready'&&V.trial.replay&&V.trial.result.applied.edition===1","another input tested against the saved edition")
        try await act("$('trial-accept').click()",280)
        try await check("ui.current.trial&&ui.methods[0].edition===1&&ui.methods.length===2&&ui.records.length===5","replay saves no duplicate method")
        try await act("$('mark-good').click()")
        try await check("ui.records.filter(pendingOutcome).length===1&&ui.records.filter(d=>d.feedback?.rating==='good').length===2","last unchecked issue still visible")
        try await act("$('methods').click();$('vault-list').querySelector('.open-row').click();$('method-skill').click()")
        try await check("V.mode==='export'&&$('skill-preview').innerText.includes('必留要求')&&$('skill-preview').innerText.includes('每一条脚注和引文')&&!$('skill-preview').innerText.includes('游记')&&!$('skill-preview').innerText.includes('旧回答')","portable skill includes rules and excludes samples")
        try await screenshot("105-portable")
        print("FEEDBACK_STUDY_OK")
    }
    @MainActor func reviewStudy()async throws{
        try await check("ui.records.length===5&&ui.methods.length===2&&ui.methods[0].edition===1&&ui.records.filter(pendingOutcome).length===1","reopening preserves independent progress")
        try await setDraft("请润色这篇文章，保留原意")
        try await check("ui.ruleMatch.method.id===ui.methods[0].id&&ui.ruleMatch.method.fixed.includes('每一条脚注')&&!ui.matched","new phrase selects the locally learned rule over the example")
        try await act("$('send').click()")
        try await waitFor("!ui.working",90)
        try await check("ui.current?.mode==='model'&&ui.current.applied.id===ui.methods[0].id&&full(ui.current).endsWith('保留每一条脚注和引文，编号不能改动。')&&!full(ui.current).includes('旧回答')","independent prompt carries the learned constraint after restart")
        try await checkedCopy()
        try await screenshot("106-new-input")
        print("STUDY_FEEDBACK_REOPEN_OK")
    }
}

extension PotetoApp {
    // This scenario uses a private copy of the synthetic, offline study fixture.
    @MainActor func feedbackTransfer(_ reopen:Bool) async throws {
        let raw="把这篇随笔改得自然些，去掉 AI 味。"
        try await check("ui.methods.length===2&&ui.methods[0].edition===1&&ui.methods[0].fixed==='保留每一条脚注和引文，编号不能改动。'&&ui.methods[0].sources.length===3","reviewed synthetic method from local study")
        if !reopen {
            try await check("activeEngine().provider==='bundled'&&ui.records.length===6&&ui.records.every(r=>['帮我润色这篇游记，保留我的语气。','润色文章，保留作者的语气。','把这段话改得自然些，保留我的语气。','请润色这篇文章，保留原意'].includes(r.raw))","only the known synthetic records available")
            try await act("$('prefs').click();$('manage').click()")
            try await act("$('use-api').click()")
            try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&textIn($('model'))==='deepseek-v4.1-flash'","official Go provider only")
            try await act("$('save-service').click()",220)
            try await act("$('pref-back').click()")
        }
        try await check("activeEngine().provider==='opencode-go'&&activeEngine().model==='deepseek-v4.1-flash'","selected model survives switch")
        try await setDraft(raw)
        if reopen {
            try await check("ui.records.length===7&&ui.matched?.feedback?.rating==='good'&&ui.matched?.mode==='service'","approved transfer restored on restart")
            try await act("$('send').click()")
            try await check("!ui.working&&ui.current.feedback.rating==='good'&&ui.current.raw===ui.records[0].raw","transfer reused immediately")
            guard testRewrites==0 && testInferences==0 else{throw AppIssue("unexpected charge after restart")}
            try await screenshot("109-transfer-restore")
            print("TRANSFER_REOPEN_OK")
            return
        }
        try await check("!ui.matched&&ui.ruleMatch?.method.id===ui.methods[0].id","unseen input matches the learned method")
        try await check("!/脚注|引文|编号|游记|旧回答|采访|密钥/.test(Poteto.forService(Poteto.plan(draft(),[],0,{personal:ui.ruleMatch.method})).user)&&/语气|口吻/.test(ui.ruleMatch.method.text)","service receives only general style and the new input")
        try await screenshot("107-transfer")
        try await act("$('send').click()")
        try await waitFor("!ui.working",100)
        try await check("ui.current?.mode==='service'&&ui.current.applied.id===ui.methods[0].id&&full(ui.current).endsWith('保留每一条脚注和引文，编号不能改动。')&&/语气|口吻|声调|说话方式|语言习惯|说话习惯|声音|文风|行文习惯/.test(Poteto.revisionBase(ui.current))&&!/游记|旧回答/.test(full(ui.current))","DeepSeek uses learned style, then the app appends the complete local requirement")
        guard testRewrites==1 && testInferences==0 else{throw AppIssue("unexpected number of transfer requests")}
        try await checkedCopy()
        try await screenshot("108-transfer")
        try await act("$('mark-good').click()")
        print("FEEDBACK_TRANSFER_OK")
    }
}

extension PotetoApp {
    // Opt-in only. Use a new audit directory, a generic sentence and two synthetic methods.
    @MainActor func combinedRewrite(_ reopen:Bool) async throws {
        guard let folder=ProcessInfo.processInfo.environment["POTETO_DATA_DIR"],folder.hasPrefix("/"),URL(fileURLWithPath:folder).lastPathComponent.hasPrefix("combined.") else {throw AppIssue("isolated test directory required")}
        let raw="帮我写一封给顾客的回信，包裹还没到。"
        if !reopen {
            try await check("(needsConnection()||activeEngine().provider==='bundled')&&ui.records.length===0&&ui.methods.every(m=>m.example)","only the clean fixture")
            try await act("""
            (async()=>{
              for(const [name,cues,text] of [['承诺要有依据','回信','不要承诺没有把握的到货日期。'],['先说处理办法','给顾客','开头先说我们会怎么帮顾客查包裹。']]){
                ui.methods=await call('methodSave',{record:{name,cues,text,enabled:true,style:'blend',category:'other',sources:[]}})
              }
            })()
            """)
            try await waitFor("ui.methods.length===3")
            try await act("$('prefs').click();$('manage').click()")
            try await act("$('use-api').click()")
            try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&textIn($('model'))==='deepseek-v4.1-flash'","official Go only")
            try await act("$('save-service').click()",230)
            try await act("$('pref-back').click()")
        }
        try await check("activeEngine().provider==='opencode-go'&&activeEngine().model==='deepseek-v4.1-flash'","Go selected")
        try await setDraft(raw)
        if !reopen {
            try await check("ui.ruleMatch.method.also.length===1&&!$('rule-extra').hidden&&ui.ruleMatch.method.text==='开头先说我们会怎么帮顾客查包裹。'&&ui.ruleMatch.method.also[0].text==='不要承诺没有把握的到货日期。'","both and only the expected synthetic methods")
            try await screenshot("combined-match")
            try await act("$('send').click()")
            try await check("ui.working&&$('rule-extra').hidden","no stale buttons during request")
            try await waitFor("!ui.working",85)
        } else {
            try await check("ui.records.length===1&&ui.matched?.feedback?.rating==='good'","stored version restored")
            try await act("$('send').click()")
            try await check("!ui.working&&ui.current?.id===ui.records[0].id","reuse without delay")
        }
        try await check("ui.current?.mode==='service'&&ui.current.applied.also.length===1&&ui.current.chosen.length>0&&!full(ui.current).includes('[[')","public and private references remain separate from copy")
        print("SAMPLE",try await run("full(ui.current)") as? String ?? "")
        if !reopen {try await screenshot("combined-final")}
        try await check("/查|跟进|追踪|核实/.test(full(ui.current))&&/承诺|保证|日期|到货时间|送达时间/.test(full(ui.current))","both requirements are reflected")
        guard testRewrites==(reopen ? 0:1),testInferences==0 else {throw AppIssue("unexpected extra generation")}
        try await checkedCopy()
        if !reopen {
            try await act("$('reference').click()")
            try await check("!$('sources').hidden&&$('source-list').querySelectorAll('.personal-evidence').length===2","both versions in the method list")
            try await screenshot("combined-result")
            try await act("escape();$('mark-good').click()")
        }
        print(reopen ? "COMBINED_REOPEN_OK":"COMBINED_OK")
    }
}

extension PotetoApp {
    @MainActor func reviewAudit(_ phase:String)async throws{
        guard Paths.home.lastPathComponent.hasPrefix("review.") else{throw AppIssue("isolated folder required")}
        let peer=try Library()
        func add(_ name:String,_ text:String,_ cue:String,_ fixed:String="")throws{
            _=try peer.saveMethod(["name":name,"cues":cue,"style":"blend","enabled":false,"category":"writing","text":text,"fixed":fixed,"sources":[name]])
        }
        if phase=="review"{
            try await check("ui.methods.length===1","clean seed")
            let t="先写结论，再用一句话说明最重要的依据。"
            try add("周报摘要",t,"周报","保留日期。")
            try add("项目周报",t,"每周报告","保留编号。")
            try await act("$('methods').click()")
            try await waitFor("ui.methods.length===3")
            try await check("$('vault-list').children.length===3","automatic sync on library entry")
            try add("来信语气","给顾客回信时，开头先说明怎么查包裹，不承诺到货日期。","回信")
            try add("包裹回信","答复顾客的包裹查询，先说查询进展，不保证具体送达时间。","包裹")
            try await act("$('method-refresh').click()")
            try await waitFor("ui.methods.length===5")
            try await check("$('vault-list').children.length===5&&ui.methods.filter(m=>!m.enabled).length===4","external inserts displayed without enabling")
            try await screenshot("refresh")
            try await act("$('method-summary').click()")
            try await waitFor("!$('merge-apply').hidden",150)
            try await check("V.summary.groups.some(g=>g.literal)&&$('merge-apply').disabled&&ui.methods.length===5","summary is read only")
            print("CANDIDATES",try await run("JSON.stringify(V.summary.groups.map(g=>[g.ids.length,g.ai,g.literal]))") as Any)
            try await check("V.summary.groups.some(g=>g.ai)&&V.summary.failed===0","local model proposes a merged version")
            try await screenshot("review")
            try await act("const i=V.summary.groups.findIndex(g=>g.literal);let box=$all('.merge-group')[i];if(box.querySelector('.merge-detail').hidden)box.querySelector('.merge-heading').click();box.querySelector('.merge-check').click();$('merge-apply').click()")
            try await check("!!V.locked&&document.activeElement.id==='method-no'","second confirmation defaults to cancel")
            try await screenshot("confirm")
            try await act("$('method-no').click()")
            guard try peer.methods().count==5 else{throw AppIssue("cancel wrote data")}
            try await act("$('merge-apply').click();$('method-yes').click()")
            try await waitFor("ui.methods.length===4&&!V.loading",5)
            guard try peer.methods().count==4 && testRewrites==0 else{throw AppIssue("unexpected changes")}
            try await check("ui.methods[0].edition===2&&ui.methods[0].fixed.includes('保留编号')&&ui.methods[0].fixed.includes('保留日期')&&ui.methods.filter(m=>m.name.includes('回信')||m.name.includes('来信')).length===2","only approved group written")
            print("REVIEW_OK")
        }else{
            try await act("$('methods').click()")
            if phase=="review-reopen"{
                try await waitFor("!$('merge-undo').hidden",4)
                try await check("ui.methods.length===4&&ui.methods[0].cues.includes('周报')&&!ui.methods[0].enabled","reopen retains merged rule")
                try await act("$('merge-undo').click();$('method-yes').click()")
                try await waitFor("ui.methods.length===5&&!V.loading",5)
                print("REVIEW_UNDO_OK")
            }else{
                try await check("ui.methods.length===5&&ui.methods.filter(m=>m.text.includes('先写结论')).length===2&&$('merge-undo').hidden","second reopen restored originals")
                print("REVIEW_REOPEN_OK")
            }
        }
    }
}

extension PotetoApp {
    @MainActor func bulkAudit(_ reopen:Bool) async throws {
        guard Paths.home.lastPathComponent.hasPrefix("bulk.") else{throw AppIssue("isolated bulk workspace required")}
        let db=try Library()
        if !reopen{
            for (name,cues,cat) in [("润色随笔","","polish"),("季度简报","季度重点","writing"),("校对错别字","","writing"),("旅行计划","  ","planning")]{
                _=try db.saveMethod(["name":name,"cues":cues,"enabled":false,"category":cat,"style":"blend","sources":[],"text":"保留原文细节。","fixed":"保留日期。"])
            }
        }
        try await act("$('methods').click()")
        try await waitFor("ui.methods.length===5",5)
        if reopen{
            try await check("ui.methods.every(m=>m.enabled&&m.cues)&&ui.methods.filter(m=>m.edition===2).length===3&&ui.methods.find(m=>m.name==='季度简报').cues==='季度重点'","reopen persisted recommendations and custom cues")
            try await act("$('methods-disable').click()")
            try await waitFor("!V.loading",4)
            try await check("ui.methods.every(m=>!m.enabled&&m.cues)&&$('methods-disable').disabled","disable after reopening retains triggers")
            try await act("escape()")
            try await setDraft("润色这篇文章")
            try await check("!ui.ruleMatch","disabled library is never auto applied")
            print("BULK_REOPEN_OK");return
        }
        try await check("!$('methods-enable').disabled&&!$('methods-disable').disabled","mixed state both actions available")
        try await screenshot("bulk-mixed")
        try await act("$('vault-list').querySelector('.open-row').click();$('method-active').click()")
        try await check("textIn($('method-cues')).includes('制定计划')&&V.automatic","editor fills actual field")
        try await act("escape();$('method-yes').click()")
        try await waitFor("V.mode==='list'&&!V.locked",4)
        try await enter("method-query","润色随笔")
        try await act("$('vault-list').querySelector('.toggle').click()")
        try await waitFor("!V.loading",4)
        try await check("ui.methods.some(m=>m.name==='润色随笔'&&m.enabled&&m.cues.includes('润色文章')&&m.edition===2)&&ui.methods.filter(m=>m.enabled).length===2","single enable persists suggested cues")
        try await act("$('methods-enable').click()")
        try await waitFor("!V.loading",4)
        try await check("ui.methods.every(m=>m.enabled&&m.cues)&&$('methods-enable').disabled&&$('vault-list').children.length===1&&textIn($('method-query'))==='润色随笔'","enable all extends beyond query")
        try await check("ui.methods.filter(m=>m.edition===2).length===3&&ui.methods.find(m=>m.name==='季度简报').cues==='季度重点'&&ui.methods.find(m=>m.name==='校对错别字').cues.includes('校对')","preserve custom cues, only create editions for empty cues")
        try await act("$('clear-method-query').click()")
        try await screenshot("bulk-all")
        try await act("$('methods-disable').click()")
        try await waitFor("!V.loading",4)
        try await check("ui.methods.every(m=>!m.enabled&&m.cues)&&$('methods-disable').disabled&&!$('methods-enable').disabled","all off keeps cues")
        try await screenshot("bulk-off")
        try await act("$('methods-enable').click()")
        try await waitFor("!V.loading",4)
        try await check("ui.methods.every(m=>m.enabled)&&ui.methods.filter(m=>m.edition===2).length===3","repeat does not create revisions")
        try await act("escape()");try await setDraft("润色这篇文章")
        try await check("ui.ruleMatch?.method.name==='润色随笔'","updated methods active in composer")
        guard testRewrites==0 && testInferences==0 else{throw AppIssue("unexpected generation")}
        print("BULK_OK")
    }

    // Use a synthetic method and sentence only, including when testing Go.
    @MainActor func polishAudit(_ live:Bool,quick:Bool=false) async throws {
        guard Paths.home.lastPathComponent.hasPrefix("polish.") else { throw AppIssue("fresh audit directory required") }
        let raw="这段随笔帮我润一润"
        let rule="保留作者说话的习惯和原有的事实。删掉没带来新信息的开场白，不要在结尾强行升华。"
        try await check("(needsConnection()||activeEngine().provider==='bundled')&&ui.records.length===0&&ui.methods.length===1&&ui.methods[0].example","isolated fixture")
        let peer=try Library()
        _=try peer.saveMethod(["name":"去 AI 味，保留原声","cues":"","enabled":false,"category":"polish","style":"blend","sources":[],"text":rule])
        try await act("$('methods').click()")
        try await waitFor("ui.methods.length===2")
        try await act("$('vault-list').querySelector('.toggle').click()")
        try await waitFor("ui.methods[0].enabled&&!V.loading")
        try await check("ui.methods[0].cues.includes('润色文章')&&ui.methods[0].edition===2&&$('vault-status').textContent.includes('2 个自动匹配')&&$('vault-list').innerText.includes('润色文章')","enabled imported rule without cues is visible")
        try await act("escape()")
        if live{
            try await act("$('prefs').click();$('manage').click()")
            try await act("$('use-api').click()")
            try await check("formData().auth==='opencode'&&form.provider.id==='opencode-go'&&textIn($('model'))==='deepseek-v4.1-flash'","official model only")
            try await act("$('save-service').click()",240)
            try await act("$('pref-back').click()")
        }
        try await setDraft(raw)
        try await check("ui.ruleMatch?.method.text==="+jsonText(rule)+"&&!ui.ruleMatch.method.also&&!$('applied-rule').hidden","implicit polish trigger")
        try await screenshot("polish-input")
        let start=Date()
        if quick{
            try await act("$('send').click()")
        }else{
            try await act("view({raw:draft(),key:Poteto.normalizeKey(draft()),mode:'service',engine:'qa',revision:3,strategy:'auto',topic:'voice',title:'请润色附件里的随笔。',body:'',refs:['align']})")
            try await check("!!ui.retryPersonal&&$('rule-why').innerText.includes('重写时使用')","new method disclosed before retry")
            try await act("$('rule-skip').click()")
            try await check("!ui.retryPersonal&&!$('rule-resume').hidden","skip prevents new sharing")
            try await act("$('rule-resume').click()")
            try await check("ui.retryPersonal?.text==="+jsonText(rule)+"&&ui.current.raw==="+jsonText(raw)+"&&!ui.retryPersonal.also","only intended method restored")
            try await screenshot("polish-retry")
            try await act("$('again').click()")
        }
        try await waitFor("!ui.working",140)
        try await check("ui.current?.applied?.id===ui.methods[0].id&&ui.records.length===1&&ui.current.mode==='"+(live ? "service":"model")+"'","regenerated with intended method")
        if quick{print("FIRST_DRAFT_MS",Int(Date().timeIntervalSince(start)*1000))}
        guard testQuick==quick else{throw AppIssue("incorrect reasoning route")}
        print("POLISHED",try await run("full(ui.current)") as? String ?? "")
        try await check("!/附件|附上|上传|发来的|我提供|我贴/.test(full(ui.current))&&/语气|习惯|口吻|说话|原声|原有|文风|事实/.test(full(ui.current))&&/开[头场]|升华|拔高|总结|铺垫|套话|空话/.test(full(ui.current))","concrete editorial guidance and no invented attachment")
        guard testRewrites==(live ? 1:0) else {throw AppIssue("unexpected online generation")}
        try await checkedCopy()
        try await screenshot("polish-done")
        print("POLISH_APP_OK",live)
    }
}
