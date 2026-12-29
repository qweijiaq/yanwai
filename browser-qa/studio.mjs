// UI-only double. The Swift integration tests exercise persistence and WKWebView.
import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url),P=require('../src/web/core')
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const errors=[],requests=[],writes=[]
const method=(id,name,cues,text,extra={})=>({id,name,cues,text,style:'blend',category:'writing',enabled:true,edition:1,modified:12,sources:[],...extra})
const history=(id,raw,title,extra={})=>({id,raw,title,body:'',key:P.normalizeKey(raw),topic:'writing',mode:'service',engine:'qa',requestMode:'auto',strategy:'auto',created:Date.now(),...extra})
const raw='把这周的开发情况发给组里同步进度，带上排期。'
let forced='',recAnswer='[]',project='',seq=0,delayed=false,emptyOnce=false
let methods=[
 method('weekly','进展结构','同步进度','分开写已完成的事和遇到的阻塞。'),
 method('when','排期说明','排期','说明日期是否已经确认。'),
 method('tr','译文','翻译','地道准确，保留术语。',{category:'translate'}),
 method('book','书稿','写书稿','别引入新例子。',{project:'读书笔记'}),
 method('fixed','逐字附加','正文附加','LOCAL_APPEND',{style:'exact'}),
 method('off','停用','停用试试','已停用。',{enabled:false})]
const pickerFixture=structuredClone(methods)
const ref=({id,name,edition})=>({id,name,edition})
const initial=history('wk',raw,'把进展写清楚，写明排期。',{applied:{...ref(methods[0]),style:'blend',category:'writing',also:[ref(methods[1])]},feedback:{rating:'good',updated:10}})
let records=[initial,history('limit','请写招贴文案，24 字以内，不写原因。','请写一份招贴文案。'),history('tr','这句话用英语怎么说？','翻译这段话。'),history('else',raw,'仅在读书项目显示。',{project:'读书笔记'})]
const config={shortcuts:['⌃⌥P'],hot:0,registered:true,pin:false,selection:false,autosave:true,access:false,generation:{serviceOnly:true,active:{provider:'mock',model:'qa'},catalog:[{id:'mock',name:'独立测试模型',base:'https://mock.invalid',models:['qa']}],profiles:{},recent:'mock',canConnect:false}}
function save(m){
 const next={...m,id:m.id||'added'+(++seq),modified:Date.now(),edition:(m.edition||0)+1}
 methods=[next,...methods.filter(r=>r.id!==next.id)]
 return next
}
async function bridge(o){
 const snap=()=>({methods,undoBatch:'',undoCount:0})
 switch(o.action){
  case 'ready':return {config,records,project,cap:636,methods,methodSeed:true}
  case 'read':return records
  case 'methodSnapshot':return snap()
  case 'desk':if(o.name==='project')project=o.value;return true
  case 'methodSave':writes.push(o);save(o.record);return methods
  case 'methodRemember':{
    writes.push(o)
    for(const record of [...o.records].reverse())save({...methods.find(m=>m.id===record.id),include:record.include,exclude:record.exclude})
    return methods
  }
  case 'methodBackup':writes.push(o);return '言外方法-测试'
  case 'methodImport':writes.push(o);for(const m of [...o.records].reverse())save(m);return snap()
  case 'adoptTrial':{
    writes.push(o);save(o.method)
    const original=records.find(r=>r.id===o.id),record={...o.trial,id:'trial',parent:o.id,created:Date.now(),trial:true}
    records.unshift(record);original.feedback={rating:'fix',note:o.correction,successor:record.id,updated:Date.now()}
    return {methods,record,source:original}
  }
  case 'rewrite':{
    const {system,user}=o.input;requests.push(o.input)
    if(forced)return {text:forced,model:'qa'}
    if(emptyOnce){emptyOnce=false;throw Error('模型没有返回正文，原话已保留。')}
    if(delayed)await new Promise(r=>setTimeout(r,600))
    if(system.includes('挑选适合本次请求'))return {text:recAnswer}
    if(system.includes('拆成以后可复用'))return {text:JSON.stringify({name:'通知润色',cues:'招贴文案，通知文案',when:'需要把通知改得好懂时',principles:'不要出现无法证实的原因。',tips:'用简短的动词。',avoid:'公告栏设置'})}
    if(system.includes('每行依次'))return {text:'NONE'}
    return {text:user.includes('招贴')?'请把招贴写成一句话，24 字以内，不写原因。':'把本周的进展和排期发给组里。\n写清做完的事和阻塞，预计日期标为暂定。',model:'qa'}
  }
  case 'copy':case 'replace':throw Error('unexpected copy')
  default:return true
 }
}
await withBrowser(async browser=>{
 const ctx=await browser.newContext({viewport:{width:900,height:870},colorScheme:'light',locale:'zh-CN',offline:true})
 const p=await ctx.newPage()
 await p.exposeFunction('previewBridge',bridge);p.setDefaultTimeout(3200)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
 const id=k=>p.locator('#'+k),click=k=>id(k).click(),key=k=>p.keyboard.press(k)
 const fill=(k,value)=>id(k).fill(value)
 const focus=()=>p.evaluate(()=>document.activeElement.id)
 const shot=name=>id('panel').screenshot({path:'build/studio-'+name+'.png',animations:'disabled'})
 const ev=s=>p.evaluate(s)
 let checked=0
 function check(item,name){assert.ok(item,name);checked++;console.log('PASS',name)}
 async function shape(name){
   for(const width of [320,390,520,648,900]){
     await p.setViewportSize({width,height:870})
     const issues=await p.evaluate(()=>{
       const r=$('panel').getBoundingClientRect(),out=[]
       const nodes=$all('button,[contenteditable],.topline,.bottom,#studio-body,.foot').filter(e=>!e.closest('[hidden]'))
       for(const el of nodes){
        const b=el.getBoundingClientRect()
        if(!b.width||el.closest('.scope-presets'))continue
        if(b.left<r.left-1||b.right>r.right+1)out.push([el.id||el.className,b.left,b.right,r.left,r.right])
       }
       return out
     })
     check(!issues.length,name+' '+width+'px layout '+JSON.stringify(issues))
   }
 }
 try{
  await p.goto(source);await p.waitForSelector('[data-ready=yes]')
  await fill('draft',raw);await shape('composer');await shot('composer')
  await click('pick-methods')
  check((await id('studio-body').innerText()).includes('自动匹配到 2 条'),'two automatic members')
  await shape('picker');await shot('picker')
  await key('Shift+Tab');check((await focus())==='pick-apply','focus wraps to last')
  await key('Tab');check((await focus())==='studio-back','focus wraps to first')
  await click('pick-one-1');await click('pick-apply')
  check(await ev('ui.ruleMatch.method.id==="weekly"&&!ui.ruleMatch.method.also'),'manual removal')
  await click('pick-methods');await click('pick-one-1');await click('pick-apply')
  check(await ev('ui.ruleMatch.method.also[0].id==="when"'),'manual combination restored')
  await click('pick-methods');await click('pick-correct-1');await shot('correction')
  check(writes.length===0&&requests.length===0,'review before local correction')
  await id('correction-text').dispatchEvent('compositionstart')
  check(await id('correct-save').isDisabled(),'IME prevents premature correction')
  await id('correction-text').dispatchEvent('compositionend')
  await click('correct-save')
  check(await ev('!ui.ruleMatch.method.also')&&writes.at(-1).record.exclude===raw,'local exclusion takes effect')
  await click('pick-methods');await p.locator('.pick-line[data-id=when] .textbtn').click();await click('correct-save')
  check(await ev('ui.ruleMatch.method.id==="when"')&&writes.at(-1).record.include===raw,'positive example updates priority')
  await click('pick-methods');await click('project-open');await shape('projects');await shot('projects')
  await click('project-option-1')
  check(project==='读书笔记'&&await ev('draft()===ui.records[0].raw&&ui.matched.id==="else"'),'project-specific reuse')
  await click('history');check(await ev('listRows().length===1'),'project-scoped archive')
  await click('history-project');await click('project-option-0')
  check(await ev('listRows().length===3'),'global history restored')
  await p.locator('.row[data-id=limit] .summary').click()
  await click('review-result');await shape('checks');await shot('checks')
  check(await id('checks-fix').isDisabled(),'checks require a selection')
  await click('check-line-0');await click('checks-fix')
  check((await id('direction').innerText()).includes('24')&&!requests.length,'recheck is editable, no automatic send')
  await click('adjust-cancel');await click('history');await p.locator('.row[data-id=wk] .summary').click()
  await click('methods')
  check((await p.locator('.vault-row[data-id=weekly]').innerText()).includes('组合好用')&&(await p.locator('.vault-row[data-id=when]').innerText()).includes('用过 1 次'),'both participants counted, rating on whole version')
  await click('vault-back');await click('mark-fix');await fill('direction','预计日期请标为暂定。');await click('for-future')
  await shape('target');await shot('target')
  await click('target-1')
  check(await ev('V.draft.id==="when"&&methodData().text.includes("暂定")'),'target secondary only')
  await click('method-test');await shot('trial');await click('trial-go')
  await id('trial-accept').waitFor()
  check(requests.length===1&&requests[0].user.includes('阻塞')&&requests[0].user.includes('暂定'),'combined preview includes both methods')
  await click('trial-accept')
  check(writes.at(-1).method.id==='when'&&writes.at(-1).participants.length===2&&methods.find(m=>m.id==='weekly').edition===1,'only selected rule changed on adoption')
  await click('methods');await click('add-method')
  await fill('method-text','收到公告文案时，删掉空话，24 字以内，别替作者编造原因。')
  await fill('method-cues','发公告')
  await click('must-add');await fill('method-must','LOCAL_MUST');await click('method-analyze')
  check(requests.length===1,'no automatic analysis')
  delayed=true;await click('analyze-start');await click('studio-stop');delayed=false
  await p.waitForTimeout(680)
  check(await id('analyze-start').isVisible()&&!await id('profile-save').isVisible(),'discard late returns after cancel')
  await click('analyze-start');await id('profile-save').waitFor()
  check(!JSON.stringify(requests.at(-1)).includes('LOCAL_'),'private suffix excluded')
  check((await id('profile-cues').innerText()).includes('发公告，招贴文案，通知文案'),'keep old cues and suggest additional specific phrases')
  await click('restore-requirement-0')
  check((await id('profile-principles').innerText()).includes('24 字以内'),'restore a missing numeric requirement on demand')
  await shape('outline');await shot('outline')
  await click('profile-source');check(await id('profile-source').getAttribute('aria-expanded')==='true','expand source')
  await fill('profile-avoid','公告栏设置，招贴按钮');await key('Escape')
  check((await focus())==='studio-keep','discard dialog keyboard focus')
  await click('studio-keep');await click('profile-save')
  check(await ev('methodData().principles.includes("原因")&&methodData().text.includes("空话")'),'draft keeps original and instructions')
  await shape('editor');await shot('editor')
  const before=writes.length
  await click('method-replay');await id('replay-case-0').waitFor()
  await shape('replay');await shot('replay')
  check(writes.length===before&&requests.length===3,'local replay does not send history')
  await p.locator('.replay-list .studio-row').filter({hasText:'招贴'}).first().click()
  check(!await id('replay-correct').count(),'no library edits under an unsaved preview')
  await shot('sample');await click('replay-write');await p.getByText('再试一次',{exact:true}).waitFor()
  check(writes.length===before&&requests.length===4&&!requests.at(-1).user.includes('LOCAL_')&&!requests.at(-1).user.includes('删掉空话'),'trial sends selected sentence and approved core only')
  await key('Escape');await key('Escape');await click('method-save')
  check(writes.at(-1).record.principles.includes('原因')&&writes.at(-1).record.fixed==='LOCAL_MUST','reviewed draft saved')
  await click('method-studio');await shot('manage');await click('library-import')
  await fill('import-text','# 介绍\n先说读者会看到什么。\n---\n# 介绍\n先说读者会看到什么。\n---\n# 译文\n按原句顺序翻译。')
  await click('import-preview')
  check(await id('import-item-1').isDisabled()&&await id('import-item-2').getAttribute('aria-checked')==='false','exact duplicate skipped, same name waits')
  await click('import-item-2');await shape('import');await shot('import')
  await click('import-replay');await id('replay-case-0').waitFor();await key('Escape')
  check(await id('import-item-2').getAttribute('aria-checked')==='true','retain import selection after replay')
  await click('import-save')
  check(writes.at(-1).records.length===2&&writes.at(-1).confirmed,'only reviewed rows imported')
  await click('method-studio');await click('library-backup')
  check(writes.at(-1).action==='methodImport','backup requires confirmation')
  await click('backup-yes');await click('backup-done')
  check(writes.at(-1).action==='methodBackup'&&requests.length===4,'backup stays local')
  await click('method-studio');await click('library-import')
  await ev("const dt=new DataTransfer();dt.items.add(new File(['# 整理\\n合并同义句。'],'整理.md',{type:'text/markdown'}));$('import-text').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))")
  await p.waitForFunction(()=>textIn($('import-text')).includes('同义句'))
  check(await id('import-preview').isEnabled(),'file drop to custom field')
  await key('Escape');await click('studio-discard');await key('Escape')
  await p.locator('.vault-row[data-id=fixed] .open-row').click()
  check(await id('method-analyze').isDisabled(),'exact mode cannot be sent for analysis')
  await click('method-profile');await id('profile-when').focus()
  await ev("setTheme('dark')");await shot('profile-dark')
  await key('Escape')
  check((await focus())==='method-profile','restores focus to trigger')
  await click('vault-back');await click('method-studio');await click('library-replay');await shot('replay-dark')
  await p.locator('.replay-list .studio-row').filter({hasText:'这句话用英语怎么说'}).first().click()
  await click('replay-correct');await click('replay-change-0')
  check((await id('correction-1').getAttribute('aria-pressed'))==='true','exclude the current method from replay')
  await click('correct-save');await id('replay-undo').waitFor()
  check(writes.at(-1).correcting.id==='tr'&&writes.at(-1).record.exclude.includes('用英语怎么说'),'correct directly from replay')
  await shot('undo');await click('replay-undo');await id('replay-case-0').waitFor()
  check(requests.length===4&&!writes.at(-1).record.exclude&&!await id('replay-undo').count(),'undo correction, no extra requests')
  await key('Escape');await key('Escape')
  check(await id('method-studio').isVisible(),'return to refreshed library')
  await click('vault-back')
  await ev("shortcut('new');ui.config.autosave=false;ui.config.generation.active={provider:'opencode-go',model:'deepseek-v4.1-flash'}")
  await fill('draft','请按排期同步进度，暂定日期写清楚。')
  emptyOnce=true
  const previous=requests.length
  await click('send');await id('try-again').waitFor()
  check((await id('try-again').innerText())==='快速重试'&&requests.length===previous+1&&!requests.at(-1).quick,'one request only when Go has no public text')
  check(await ev("ui.retry.personal.also.length===1&&ui.issue===draft()&&$('try-offline').hidden"),'keep method set and draft')
  const prior=requests.at(-1)
  await click('try-again');await id('review-result').waitFor()
  assert.deepEqual(requests.at(-1),{...prior,quick:true})
  check(requests.length===previous+2&&await ev('ui.current.applied.also.length===1'),'one explicit fast retry, same input and combination')
  await ev("const m={id:'follow',edition:1,name:'跟进安排',style:'blend',enabled:true,cues:'回买家',category:'writing',text:'说清由谁跟进，即使没有新进展也会再给买家回音。'};ui.methods=[m];view({raw:'快递还没到，帮我回买家一句。',title:'帮我回买家，我这边会继续跟物流。',body:'等有消息再联系。',key:'快递还没到',topic:'writing',mode:'service',applied:{name:m.name,id:m.id,edition:m.edition,style:m.style,category:m.category},engine:'qa',created:Date.now(),refs:['align']})")
  check((await id('review-count').innerText())==='核对人选','stronger warning for an invented owner')
  await click('review-result');await shape('owner');await shot('owner')
  await p.locator('.studio-row').filter({hasText:'代填人选'}).first().click()
  await click('checks-fix')
  check((await id('direction').innerText()).includes('人选不明确')&&requests.length===previous+2,'only checked ownership guidance is in the unsent draft')
  await click('adjust-cancel')
  await p.evaluate(fixture=>{shortcut('new');ui.methods=fixture},pickerFixture)
  const noApply=writes.length,priorCalls=requests.length
  await click('pick-methods');check(await id('pick-ai').isDisabled(),'empty draft cannot recommend');await click('studio-back')
  await fill('draft','这周项目有什么动静，给同事捋一捋，时间说准点。\nSECRET_SOURCE')
  await click('pick-methods');await click('pick-ai')
  check((await id('ai-task').innerText()).endsWith('时间说准点。')&&requests.length===priorCalls,'preview first line before consent')
  check(!/LOCAL_APPEND|停用试试|书稿|SECRET_SOURCE/.test(await id('studio-body').innerText()),'local, disabled and out-of-scope methods excluded')
  await shape('AI review');await shot('ai-review')
  await click('ai-toggle');check(await id('ai-send').isDisabled(),'no candidates disabled')
  await id('ai-option-0').focus();await key('Space')
  check(await id('ai-send').isEnabled()&&await id('ai-option-0').getAttribute('aria-checked')==='true','candidate keyboard toggle')
  await click('ai-toggle');await click('ai-toggle')
  await fill('ai-task','请帮我整理组里的进展和后续时间。')
  await id('ai-task').dispatchEvent('compositionstart')
  check(await id('ai-send').isDisabled(),'composition locks recommendation')
  await id('ai-task').dispatchEvent('compositionend')
  delayed=true;await click('ai-send');await id('studio-stop').waitFor()
  await key('Escape');delayed=false;await p.waitForTimeout(670)
  check(await id('ai-send').isVisible()&&await focus()==='ai-send'&&noApply===writes.length,'cancel ignores late response')
  const input=requests.at(-1),out=JSON.parse(input.user)
  check(input.quick&&out.task==='请帮我整理组里的进展和后续时间。'&&!/SECRET_SOURCE|LOCAL_|阻塞|客户电话/.test(input.user),'outbound fields confined to preview')
  check(out.methods.every(m=>Object.keys(m).sort().join(',')==='cues,n,name,when'),'no database identifiers on the wire')
  recAnswer='[0,99]';await click('ai-send')
  await p.waitForFunction(()=>$('message').textContent.includes('编号无效'));check(await id('ai-send').isVisible(),'invalid numbers keep preview')
  recAnswer='[]';await click('ai-send')
  await p.waitForFunction(()=>$('studio-status').textContent.includes('没有合适'));check(await id('ai-send').isVisible(),'no match keeps original')
  const nums=['进展结构','排期说明'].map(n=>out.methods.find(m=>m.name===n).n)
  recAnswer=JSON.stringify(nums)
  await click('ai-send');await id('pick-apply').waitFor()
  check(await ev("ui.personalChoice==='auto'&&$all('.pick-line [aria-checked=true]').length===2"),'AI suggestion remains a draft')
  await shot('ai-result');await shape('AI result')
  await click('pick-remember');await shape('remember');await shot('remember')
  check(!(await id('studio-body').innerText()).includes('SECRET_SOURCE')&&writes.length===noApply,'remember previews only the first instruction')
  await key('Escape');check(await focus()==='pick-remember','cancel restores focus without writes')
  await click('pick-apply')
  check(await ev("ui.ruleMatch.method.id==='weekly'&&ui.ruleMatch.method.also[0].id==='when'&&draft().includes('SECRET_SOURCE')"),'approved pair and original draft preserved')
  check(writes.length===noApply&&requests.length===priorCalls+4,'no silent save or second request')
  await click('pick-methods');await click('pick-remember');await click('remember-save')
  await id('pick-methods').waitFor()
  check(writes.length===noApply+1&&writes.at(-1).action==='methodRemember'&&writes.at(-1).records.every(r=>!r.include.includes('SECRET_SOURCE')),'reviewed set committed together')
  check(await ev("ui.personalChoice==='auto'&&ui.ruleMatch.method.also[0].id==='when'"),'automatic pair for the same instruction')
  await fill('draft','这周项目有什么动静，给同事捋一捋，时间说准点。')
  check(await ev('ui.ruleMatch.method.also.length===1')&&requests.length===priorCalls+4,'matching again is fully local')
  await ev("shortcut('new')")
  await fill('draft','润色这篇文章')
  const beforeGuard=requests.length
  forced='帮我润色我附上的这篇文章，保留作者的口吻。'
  await click('send');await id('try-again').waitFor()
  check(await ev("ui.retry.rejected==='source'&&draft()==='润色这篇文章'")&&requests.length===beforeGuard+1,'unsupported attachment stopped without automatic retry')
  const original=requests.at(-1)
  forced='帮我润色这篇文章。保留作者的口吻和原文事实。把拗口的句子改顺，删掉重复和空话。'
  await click('try-again');await id('review-result').waitFor()
  check(requests.length===beforeGuard+2&&requests.at(-1).user===original.user&&requests.at(-1).system.includes('原样指代')&&!requests.at(-1).user.includes('附上的'),'manual retry adds only the guard and preserves input')
  check(await ev("!full(ui.current).includes('附上')&&full(ui.current).includes('作者')"),'clean recovery returned')
  check(!await p.locator('input,select,textarea,dialog,option').count(),'custom fields and overlays only')
  check(errors.length===0,'no JS/network errors '+errors.join(','))
  console.log('STUDIO_WEB_OK',checked)
 }catch(e){
  console.log('diagnostic',errors,await focus(),(await id('panel').innerText()).slice(0,450))
  await shot('failure');throw e
 }finally{await ctx.close()}
})
