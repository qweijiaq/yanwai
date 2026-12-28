import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const L=require('../src/web/learning.js'),P=require('../src/web/core.js')
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const errors=[],calls=[],saves=[],requests=[]
let records=[],methods=[{...L.example(),id:'first',modified:1,edition:1}]
let n=0,seq=0,stored={},copied=''
const config={shortcuts:['⌃⌥P','⌥⇧空格','⌘⇧J','⌃⌥空格'],hot:0,registered:true,pin:false,selection:false,autosave:true,access:false,generation:{active:{provider:'mock',model:'qa-only'},catalog:[{id:'mock',name:'独立测试模型',base:'https://mock.invalid',models:['qa-only']}],profiles:{},recent:'mock',canConnect:false}}
const test=(v,label)=>{assert.ok(v,label);console.log('PASS',label);n++}
function bridge(o){
 calls.push(o.action)
 switch(o.action){
  case 'ready':return {config,records,cap:636,methods,methodSeed:true,...stored}
  case 'read':return records
  case 'settings':return config
  case 'setting':config[o.name]=o.value;return config
  case 'desk':stored[o.name]=o.value;return true
  case 'methodSave':{
   const d={...o.record,id:o.record.id||'new'+(++seq),edition:1+(o.record.edition||0),modified:Date.now(),example:false}
   methods=[d,...methods.filter(x=>x.id!==d.id)];saves.push(d);return methods
  }
  case 'methodToggle':{
   methods=methods.map(m=>{
    const target=o.targets.find(t=>t.id===m.id)
    return target?{...m,enabled:o.enabled,cues:m.cues||target.suggestion}:m
   })
   return {methods}
  }
  case 'methodEditions':return saves.filter(m=>m.id===o.id).reverse()
  case 'methodRemove':methods=methods.filter(x=>x.id!==o.id);return methods
  case 'save':{const d={...o.record,id:'record-'+(++seq),created:Date.now(),star:false};records=[d,...records];return d}
  case 'copy':copied=o.text;return true
  case 'rewrite': {
    requests.push(o.input)
    const text=requests.length===1?'保留原本口吻，润色文章。\n先检查信息有没有遗漏，再删掉空话和反复的总结。':'润色这篇文章，第一句直接说事。\n用已有细节保留说话语气，删去所有多余的词。'
    return {model:'qa-only',text}
  }
  case 'infer':return '保留作者语气和具体事实。\n删掉过分强调的词句，直接输出正文。'
  default:return true
 }
}
await withBrowser(async b=>{
 const p=await b.newPage({viewport:{width:1120,height:820},locale:'zh-CN',deviceScaleFactor:1})
 await p.exposeFunction('previewBridge',bridge)
 p.setDefaultTimeout(4200)
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,90))})
 const id=k=>p.locator('#'+k),click=k=>id(k).click(),focus=()=>p.evaluate(()=>document.activeElement.id)
 const key=k=>p.keyboard.press(k),visible=k=>id(k).isVisible(),type=async(k,s)=>{await click(k);await key('Meta+a');await p.keyboard.insertText(s)}
 const snap=async label=>id('panel').screenshot({path:'build/qa-'+label+'.png',animations:'disabled'})
 const shape=async(label,width)=>{
  await p.setViewportSize({width,height:810});await p.waitForTimeout(70)
  const result=await p.evaluate(()=>{
   const panel=document.getElementById('panel'),box=panel.getBoundingClientRect(),outside=[]
   for(const tag of document.querySelectorAll('button,[contenteditable],.topline,.bottom,#vault-list,#skill-preview')){
    const r=tag.getBoundingClientRect()
    if(r.width&&(r.right>box.right+1||r.left<box.left-1))outside.push((tag.id||tag.className)+' '+[r.left,r.right].join(','))
   }
   return {outside,overflow:panel.scrollWidth-panel.clientWidth,top:box.top,width:box.width}
  })
  test(!result.outside.length&&result.overflow<=1,label+' width '+width+' '+JSON.stringify(result))
 }
 try{
  await p.goto(source);await p.waitForSelector('[data-ready=yes]')
  test(await focus()==='draft','composer focused on opening')
  await key('Meta+k');await id('vault').waitFor()
  test(await visible('method-query')&&await visible('mine'),'Cmd K personal methods')
  test(await id('methods-enable').isDisabled()&&await id('methods-disable').isEnabled(),'all enabled state')
  await id('methods-disable').focus();await key('Space')
  await p.waitForFunction(()=>!V.loading&&!ui.methods[0].enabled)
  test(await focus()==='methods-enable'&&await id('methods-disable').isDisabled(),'keyboard toggle focuses next action')
  await snap('bulk-off')
  for(const w of [320,375,500,648])await shape('bulk',w)
  await key('Enter');await p.waitForFunction(()=>!V.loading&&ui.methods[0].enabled)
  test(await focus()==='methods-disable','all re-enabled')
  await click('inspire');test(!await visible('method-bulk'),'public methods excluded')
  await click('mine')
  await click('add-method');test(await focus()==='method-name'&&await id('method-save').isDisabled(),'editor focus and disabled')
  await p.keyboard.insertText('润色采访稿');await click('method-text');await p.keyboard.insertText('不要改采访原话。仅在本机附加这句。')
  await click('style-exact');test(await visible('cue-suggest')&&await id('style-exact').getAttribute('aria-pressed')==='true','cue suggestions and exact mode')
  await snap('focused-method')
  await key('Escape');test(await focus()==='method-no','draft confirmation focus')
  await key('Shift+Tab');test(await focus()==='method-yes','custom dialog traps focus')
  await key('Escape');test(await visible('method-form')&&!await visible('method-confirm'),'Escape keeps draft')
  for(const w of [320,375,508,648,976])await shape('editor',w)
  await key('Meta+s');await id('vault-tabs').waitFor()
  test(methods[0].cues.includes('润色文章')&&methods[0].style==='exact','auto fill missing cues on save')
  await key('Meta+f');await p.keyboard.insertText('采访');test(await p.locator('.vault-row').count()===1,'filter name or body')
  await key('ArrowDown');await key('Enter');await id('method-form').waitFor()
  await click('method-copy');test(copied===methods[0].text,'copy exact method')
  await click('method-skill');test(await id('skill-preview').innerText()===L.skill(methods[0]).trimEnd()||await id('skill-preview').textContent()===L.skill(methods[0]),'export preview exact')
  for(const w of [320,375,508,648,1000])await shape('skill',w)
  await type('skill-slug','../outside');test(await id('skill-export').isDisabled(),'export traversal is disabled')
  await type('skill-slug','polish-quotes');await click('skill-copy');test(copied.includes('name: polish-quotes')&&!copied.includes('secret-source'),'copy Skill markdown')
  await key('Escape');await key('Escape');await click('clear-method-query');await key('Escape')
  await type('draft','请润色这篇文章');test(await visible('applied-rule')&&(await id('rule-inspect').innerText())==='润色采访稿','automatic preference shown')
  await click('rule-skip');test(await visible('rule-resume')&&requests.length===0,'skip has no network cost')
  await click('rule-resume');await key('Enter');await id('goal').waitFor()
  test(requests.length===1&&!requests[0].user.includes('仅在本机')&&(await id('body').innerText()).endsWith('仅在本机附加这句。'),'verbatim rules assembled locally')
  await click('refine');test(await focus()==='direction'&&await id('adjust-run').isDisabled(),'cannot send empty edits')
  await p.keyboard.insertText('把开头写得更直接');await key('Enter');await id('goal').waitFor()
  test(requests.length===2&&!requests[1].user.includes('仅在本机')&&requests[1].user.includes('更直接')&&requests[1].user.includes('先检查信息'),'only requested version, exact rules still local')
  await click('edit')
  test(!(await id('rewrite').innerText()).includes('仅在本机')&&await id('save-edit').isDisabled(),'fixed rules separate from the editable draft')
  await type('rewrite','让句子自然，保留原来的措辞。\n在原来例子上调整节奏，再检查是否有遗漏。');await click('save-edit')
  test((await id('body').innerText()).endsWith('仅在本机附加这句。'),'manual revisions retain the exact local appendix')
  await click('refine');await p.keyboard.insertText('开头更直接');await key('Enter');await id('goal').waitFor()
  test(requests.length===3&&!requests[2].user.includes('仅在本机')&&requests[2].user.includes('原来例子'),'private appendix never forwarded by manual edit then refine')
  await click('compare');test(await visible('previous-copy'),'compare after refine')
  for(const w of [320,375,508,648,1000])await shape('comparison',w)
  await key('Escape');await key('Meta+n')
  await type('draft','帮我优化一下闪退，只分析，不要动代码');await click('technique')
  test(await focus()==='method-list'&&await id('method-prevent').isDisabled(),'blocked policy in keyboard picker')
  await key('Home');await key('ArrowDown');await key('Enter')
  test(await focus()==='draft'&&(await id('way').innerText())==='只排查','keyboard skipped disabled option')
  await key('Meta+n');await type('draft','只需要一个可行的方案');await click('technique');await key('End');await key('Enter')
  test((await id('way').innerText())==='自然表达','End key selects last item')
  await key('Meta+j');await click('clip-add');await p.keyboard.insertText('保留验证前后的截图。');await key('Enter')
  test(stored.clips?.length===5,'save phrase')
  await p.locator('.clip .icon').first().click();await type('clip-field','保留前后对照。');await key('Enter');await p.waitForTimeout(80)
  test(stored.clips[0]==='保留前后对照。','edit phrase')
  await p.locator('.take-clip').first().click();test((await id('draft').innerText()).includes('保留前后对照。'),'insert on next line')
  await key('Meta+j');await p.locator('.clip .delete').first().click();await p.locator('.clip .danger').click();await p.waitForTimeout(80)
  test(stored.clips?.length===4,'delete one phrase')
  await key('Escape');await key('Meta+n');await key('Meta+k')
  await click('inspire')
  test(await p.locator('.vault-row').count()===Object.keys(P.library).length,'all public guides')
  await p.locator('.open-row').first().click();test(await id('method-text').innerText()===P.reference('raise').summary,'public example is editable copy')
  await key('Escape')
  await click('organize');test(await visible('from-history'),'local history groups')
  await click('from-history');test(await id('learn').isDisabled(),'empty selection disabled')
  await click('toggle-all');test(await id('learn').isEnabled(),'select samples')
  for(const w of [320,375,508,648,1080])await shape('history learning',w)
  await click('learn');await id('method-form').waitFor()
  test(await id('method-text').innerText()&&methods.length===2,'derived draft awaits review')
  await key('Escape');await click('method-yes');await key('Escape');await key('Escape')
  await click('prefs');await click('dark-theme');await click('pref-back')
  test(await p.evaluate(()=>document.documentElement.dataset.theme==='dark'),'dark mode')
  await click('methods')
  for(const w of [320,375,508,648,1024])await shape('method library',w)
  await snap('library-dark')
  test(await p.evaluate(async()=>{
   const raf=window.requestAnimationFrame;
   try{
    window.requestAnimationFrame=()=>1;
    lastLayout='';reflow();await Promise.resolve();
    return lastLayout===Math.ceil(document.getElementById('panel').getBoundingClientRect().height)+'/0'&&resizeTicket===0;
   }finally{window.requestAnimationFrame=raf}
  }),'panel sizing survives a suspended animation clock')
  test(!errors.length,'no browser errors '+errors.join(' '))
  console.log('VAULT_WEB_OK',n)
 }catch(e){console.log('FAIL',errors,await p.locator('body').innerText());await snap('failure');throw e}
 finally{await p.close()}
})
