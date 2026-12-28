import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const L=require('../src/web/learning.js'),P=require('../src/web/core.js')
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const errors=[],requests=[],copied=[],calls=[]
const raw='帮我润色这篇文章',note='保留原文的脚注和编号。'
const answers=['保留口吻，润色这篇文章。\n把不必要的空话删掉，保留原文的事实，不添加额外的细节。','修改措辞，让文章读起来自然。\n保留原文的脚注和编号，不编造文章里没有的信息。']
const config={shortcuts:['⌃⌥P'],hot:0,registered:true,pin:false,selection:false,autosave:false,access:false,generation:{active:{provider:'mock',model:'qa-only'},catalog:[{id:'mock',name:'独立测试模型',base:'https://mock.invalid',models:['qa-only']}],profiles:{},recent:'mock',canConnect:false}}
let methods=[{...L.example(),id:'first',modified:1,edition:1}],records=[],seq=0,n=0,behavior='ok',adoptFailed=false
const fixture=d=>({...d,id:'version'+(++seq),created:Date.now(),star:false})
const test=(v,label)=>{assert.ok(v,label);console.log('PASS',label);n++}
async function bridge(o){
 calls.push(o.action)
 switch(o.action){
  case 'ready':return {config,records,cap:636,methods,methodSeed:true}
  case 'read':return records
  case 'rate':{
   const d=o.id?records.find(r=>r.id===o.id):fixture(o.sourceRecord)
   if(!o.id)records.unshift(d)
   if(o.rating)d.feedback={rating:o.rating,note:o.note,updated:Date.now()};else delete d.feedback
   return d
  }
  case 'adoptTrial':{
   if(adoptFailed)throw Error('测试写入失败')
   const d=o.id?records.find(r=>r.id===o.id):fixture(o.sourceRecord)
   if(!o.id)records.unshift(d)
   const m={...o.method,edition:o.method.edition+1,modified:Date.now(),example:false}
   methods=[m]
   const r=fixture({...o.trial,parent:d.id,trial:true})
   records.unshift(r);d.feedback={rating:'fix',note:o.correction,successor:r.id,updated:Date.now()}
   return {record:r,source:d,methods}
  }
  case 'remove':{
   records=records.filter(r=>r.id!==o.id)
   for(const r of records)if(r.feedback?.successor===o.id)delete r.feedback.successor
   return true
  }
  case 'infer':return answers[1]
  case 'copy':copied.push(o.text);return true
  case 'rewrite':{
   requests.push(o.input)
   if(behavior==='error')throw Error('模拟网络断开')
   const slow=behavior==='slow'
   if(slow)await new Promise(resolve=>setTimeout(resolve,750))
   return {model:'qa-only',text:answers[requests.length===1||behavior==='same'?0:1]}
  }
  default:return true
 }
}
await withBrowser(async browser=>{
 const p=await browser.newPage({viewport:{width:1120,height:820},locale:'zh-CN',deviceScaleFactor:1})
 await p.exposeFunction('previewBridge',bridge)
 p.setDefaultTimeout(5000)
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,90))})
 const id=k=>p.locator('#'+k),click=k=>id(k).click(),focus=()=>p.evaluate(()=>document.activeElement.id)
 const key=k=>p.keyboard.press(k),visible=k=>id(k).isVisible(),type=async(k,s)=>{await click(k);await key('Meta+a');await p.keyboard.insertText(s)}
 const shot=async name=>id('panel').screenshot({path:'build/qa-feedback-'+name+'.png',animations:'disabled'})
 const ev=s=>p.evaluate(s)
 async function shape(view){
  for(const width of [320,375,502,648,1080]){
   await p.setViewportSize({width,height:810});await p.waitForTimeout(50)
   const result=await p.evaluate(()=>{
    const r=$('panel').getBoundingClientRect(),bad=[]
    for(const el of document.querySelectorAll('button,[contenteditable],.topline,.bottom,#trial-view,.foot')){
     const b=el.getBoundingClientRect()
     if(b.width&&(b.left<r.left-1||b.right>r.right+1))bad.push([el.id||el.className,b.left,b.right,r.left,r.right])
    }
    return bad
   })
   test(!result.length,view+' fits '+width+' '+JSON.stringify(result))
  }
 }
 try{
  await p.goto(source);await p.waitForSelector('[data-ready=yes]')
  await type('draft',raw);await click('send');await id('mark-fix').waitFor()
  test(!records.length&&await ev('!ui.current.id'),'autosave off means no records')
  await shape('feedback')
  await click('mark-fix')
  test(await focus()==='direction'&&await id('for-future').isDisabled(),'blank state')
  await shape('note')
  await p.keyboard.insertText(note)
  await ev("$('direction').dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))")
  test(await id('for-future').isDisabled()&&await id('adjust-run').isDisabled(),'composition locks feedback actions')
  await ev("$('direction').dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))")
  await click('for-future');await click('method-test')
  test(!records.length&&requests.length===1&&!await id('trial-go').isDisabled(),'preview is private and unsaved')
  await shape('preview')
  await key('Escape');await key('Escape')
  test(await visible('direction')&&await id('direction').innerText()===note&&!records.length&&requests.length===1,'escape twice returns to unchanged correction')
  await key('Enter');await id('mark-fix').waitFor()
  test(requests.length===1,'feedback Enter saves locally without generation')
  test(records.length===1&&records[0].feedback.rating==='fix','explicit save with autosave off')
  await click('new')
  test(await visible('open-suggestion'),'single pending note appears without minimum history')
  await type('draft',raw)
  test(await id('send-label').innerText()==='重新改写','rejected version not offered as automatic reuse')
  await click('new');await click('open-suggestion');await click('mark-fix')
  test(await id('direction').innerText()===note,'reopen correction')
  await click('for-future')
  const original=await id('method-text').innerText()
  await click('must-fold')
  test(!await visible('method-must')&&await ev('methodData().fixed')===note,'collapsed mandatory text remains active')
  await click('must-add')
  test(await focus()==='method-must'&&await id('method-must').innerText()===note,'mandatory text expands with focus')
  await type('method-text',original+'\n删除所有脚注。')
  test(await id('method-test').isDisabled()&&(await id('style-hint').innerText()).includes('冲突')||await id('method-test').isDisabled()&&(await id('style-hint').innerText()).includes('统一'),'conflicting proposal blocked')
  await type('method-text',original+' 先写最重要的事实。')
  await key('Meta+s')
  test(await visible('trial-view')&&requests.length===1&&methods[0].edition===1,'keyboard cannot bypass trial')
  behavior='error';await click('trial-go');await p.waitForFunction(()=>V.trial.phase==='error')
  test((await id('trial-tip').innerText()).includes('失败')||(await id('trial-tip').innerText()).includes('未保存'),'network error preserves proposal')
  test(!await visible('trial-accept')&&records.length===1&&methods[0].edition===1,'failed output cannot be accepted')
  test(!requests[1].user.includes(note)&&requests[1].user.includes('最重要的事实')&&!requests[1].user.includes('不必要的空话')&&requests[1].user.includes(raw),'only chosen rule and raw are sent')
  await click('trial-offline');await id('trial-copy').waitFor()
  test(await ev("V.trial.phase==='ready'&&activeEngine().provider==='mock'")&&requests.length===2&&calls.filter(k=>k==='infer').length===1,'one-off trial uses only the offline model without changing provider')
  await click('trial-back');await click('method-test')
  behavior='slow';await click('trial-go');await click('trial-stop')
  await p.waitForTimeout(850)
  test(await ev("V.trial.phase==='preview'&&!V.trial.result")&&records.length===1,'late response after cancellation is ignored')
  await click('trial-back');await click('method-must');await key('Meta+a');await key('Backspace');await click('method-test')
  behavior='same';await click('trial-go');await p.waitForFunction(()=>V.trial.phase==='error')
  test((await id('trial-tip').innerText()).includes('一致')&&!await visible('trial-accept'),'unchanged output rejected')
  await click('trial-back');await type('method-must',note);await click('method-test')
  behavior='ok';await click('trial-go');await id('trial-copy').waitFor();await click('trial-copy')
  test(copied.at(-1)===await id('trial-after').innerText()&&records.length===1,'copy exact trial without adopting')
  await ev("setTheme('dark');tell('')");await shot('dark')
  await shape('trial')
  const fit=await p.evaluate(()=>{
    const box=$('trial-after'),panel=$('panel'),keep=Array.from(box.childNodes)
    box.textContent='用原稿里已有的动作和细节代替抽象评价。'.repeat(7)+'\n\n保留每一条脚注和引文，编号不能改动。'
    const entire=box.scrollHeight<=box.clientHeight+1,normal=panel.offsetHeight
    box.textContent='保留我的语气。'.repeat(250)
    const bounded=box.scrollHeight>box.clientHeight&&box.clientHeight>65&&$('trial-accept').getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom
    box.replaceChildren(...keep)
    return {entire,bounded,normal,compact:panel.offsetHeight}
  })
  test(fit.entire&&fit.bounded&&fit.normal>fit.compact,'long trial grows to fit and then scrolls with actions visible '+JSON.stringify(fit))
  adoptFailed=true;await click('trial-accept');await p.waitForFunction(()=>$('trial-tip').innerText.includes('原方法未改动'))
  test(!await id('trial-accept').isDisabled()&&records.length===1,'adoption error leaves a retryable comparison')
  await click('trial-back');await click('style-exact');await click('method-test')
  const count=requests.length
  await click('trial-go');await id('trial-copy').waitFor()
  test(requests.length===count&&(await id('trial-after').innerText()).endsWith(note),'exact mode is entirely local')
  adoptFailed=false;await click('trial-accept');await id('mark-good').waitFor()
  test(records.length===2&&methods[0].edition===2&&!records[0].feedback,'adopted trial not yet reviewed')
  await ev("tell('')");await shot('adopt')
  await click('older');await click('follow-next')
  test(await ev('ui.current.trial'),'old version links to successor')
  await click('history');await click('followup');await shape('history')
  test(await p.locator('.row').count()===1,'follow-up filter excludes predecessor')
  await p.locator('.row button.delete').first().click();await click('yes')
  await p.waitForFunction(()=>listRows()[0]?.feedback?.rating==='fix')
  test(records.length===1&&!!(await ev('nextOutcome()')),'removing trial reopens original')
  await click('all');await p.locator('.summary').first().click();await click('mark-fix');await click('save-fix')
  test(!records[0].feedback,'undo rejection')
  test(!errors.length,'no UI errors '+errors.join(','))
  console.log('FEEDBACK_WEB_OK',n)
 }catch(e){
  console.error('UI',await p.evaluate(()=>document.body.innerText.slice(0,490)),errors)
  await shot('failure').catch(()=>{})
  throw e
 }finally{await p.close()}
})
