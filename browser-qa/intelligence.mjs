// Entirely offline browser double. No clipboard, credential or external page access.
import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const raw='这个小工具还值得投入时间继续开发吗，还是就停在这里？'
const variant='这个项目还有没有必要继续做下去？'
const precise='把标题从「一月」换成「二月」，只改这处文字，其他地方不动。'
const extra='LOCAL_PRIVATE'
const method=(id,name,cues,text,other={})=>({id,name,cues,text,category:'other',style:'blend',enabled:true,edition:1,modified:2,sources:[],...other})
const start=[
 method('decision','判断值不值得做','决策伙伴','什么事实会改变原来的判断？',{include:extra}),
 method('cost','比较选项和方案的利弊','对比方案','同样的时间花在别的事情上有什么价值？'),
 method('hidden','决策建议','决策检查',extra,{fixed:extra}),
 method('blocked','判断项目去留','决策风险',extra,{enabled:false}),
 method('local','项目进度','进度约定',extra,{project:'另一个项目'}),
 method('exact','本机附加','决策依据',extra,{style:'exact'})
]
let methods=structuredClone(start),seq=0,records=[],copied='',slow=false,answer=''
const suggestions='[[M1,M2,contrast]]\n帮我判断这个小工具现在还值不值得继续开发。\n比较接着做能解决的问题和它会占用的时间。哪些使用反馈会让你建议先停下来？'
const requests=[],errors=[],settings=[],writes=[]
const config={smart:false,shortcuts:['⌃⌥P'],hot:0,registered:true,pin:false,selection:false,autosave:true,access:false,generation:{serviceOnly:true,active:{provider:'custom',base:'http://127.0.0.1:19001/v1',auth:'none',model:'测试模型'},catalog:[{id:'custom',name:'自定义',models:['测试模型']}],profiles:{},recent:'custom'}}
async function bridge(o){
 switch(o.action){
  case 'ready':return {config,cap:636,methods,records,methodSeed:true}
  case 'settings':return config
  case 'setting':settings.push(o);config[o.name]=o.value;return config
  case 'methodSnapshot':return {methods}
  case 'read':return records
  case 'rewrite':{
    requests.push(o)
    if(slow)await new Promise(r=>setTimeout(r,600))
    return {model:'测试模型',text:answer||suggestions}
  }
  case 'copy':copied=o.text;return true
  case 'save':{
    const row={...o.record,id:'v'+ ++seq,created:Date.now()}
    records.unshift(row);return row
  }
  case 'methodRemember':{
    writes.push(o)
    for(const c of o.records)Object.assign(methods.find(m=>m.id===c.id),c,{edition:2})
    return methods
  }
  case 'methodSave':writes.push(o);Object.assign(methods.find(m=>m.id===o.record.id),o.record,{edition:3});return methods
  default:return true
 }
}
await withBrowser(async browser=>{
 const ctx=await browser.newContext({viewport:{width:800,height:850},colorScheme:'light',offline:true,locale:'zh-CN'})
 const p=await ctx.newPage()
 await p.exposeFunction('previewBridge',bridge)
 p.setDefaultTimeout(3600)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
 const el=id=>p.locator('#'+id), click=id=>el(id).click(),key=x=>p.keyboard.press(x),ev=s=>p.evaluate(s)
 const wait=async f=>{try{await p.waitForFunction(f)}catch(e){console.error(String(f),errors,await ev('[ui.page,draft(),ui.issue,ui.working,ui.current?.title]'));throw e}}
 const fill=async text=>{await el('draft').fill(text);await wait(()=>!!draft())}
 const active=()=>ev('document.activeElement.id')
 const shot=name=>el('panel').screenshot({path:'build/ai-'+name+'.png',animations:'disabled'})
 const state=async(id,val)=>assert.equal(await el(id).getAttribute('aria-checked'),String(val),id)
 let count=0
 const shape=async name=>{
   for(const w of [320,390,525,648,800]){
     await p.setViewportSize({width:w,height:850})
     const overflow=await p.evaluate(()=>{
       const r=$('panel').getBoundingClientRect(),issues=[]
       for(const el of $all('button,[contenteditable],#review,#smart-line,.studio-note,.setting,.studio-heading,.scope-row,.studio-quote')){
          if(el.closest('[hidden]'))continue
          const b=el.getBoundingClientRect()
          if(b.width&&(b.left<r.left-1||b.right>r.right+1))issues.push([el.id||el.className,b.left,b.right,r.left,r.right])
       }
       return issues
     })
     assert.deepEqual(overflow,[],name+' '+w+' '+JSON.stringify(overflow));count++
   }
 }
 try{
   await p.goto(source);await p.waitForSelector('[data-ready=yes]')
   await click('prefs')
   await state('smart',false)
   await el('smart').focus();await key('Space')
   await el('smart-allow').waitFor();await shape('consent');await shot('consent')
   assert.equal(settings.length,0);assert.equal(requests.length,0)
   await key('Escape');assert.equal(await active(),'smart')
   await click('smart');await click('smart-allow')
   await wait(()=>ui.config.smart&&ui.page==='options')
   assert.equal(settings.length,1);assert.equal(settings[0].expectedBase,config.generation.active.base)
   await state('smart',true);await shot('enabled');await shape('settings')
   await key('Escape');await fill(raw)
   await el('smart-preview').waitFor();await el('smart-preview').focus();await shot('candidates');await shape('draft')
   await key('Enter');await el('smart-local').waitFor();await shape('preview');await shot('preview')
   assert.equal(requests.length,0);assert(!((await el('studio-body').innerText()).includes(extra)))
   await key('Escape');assert.equal(await active(),'smart-preview')
   await ev("$('draft').dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))")
   assert(await el('send').isDisabled());assert(await el('smart-line').isHidden())
   await ev("$('draft').dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))")
   await click('send');await wait(()=>!!ui.current?.autoPicked&&!ui.working)
   assert.equal(requests.length,1);assert.equal(records.length,1);assert.equal(records[0].applied.also.length,1)
   assert.equal(requests[0].smart,true);assert.equal(requests[0].expectedBase,config.generation.active.base)
   assert(!JSON.stringify(requests).includes(extra))
   assert.equal(records[0].autoPicked.length,2);await shape('result');await shot('result')
   await click('copy');assert.equal(copied,suggestions.split('\n').slice(1).join('\n'))
   await fill(raw);assert.equal(await el('send-label').innerText(),'复用上版')
   await click('send');assert.equal(requests.length,1)
   await click('reference');await el('remember-result').waitFor();await shot('references')
   await click('correct-auto-0')
   assert.equal(await el('correction-1').getAttribute('aria-pressed'),'true')
   await state('correct-similar',true)
   await shape('correction');await shot('correction')
   await key('Escape');assert.equal(writes.length,0)
   assert.equal(await active(),'reference')
   await click('reference');await click('remember-result');await el('remember-save').waitFor()
   await state('remember-similar',true)
   await click('remember-similar');await state('remember-similar',false)
   assert.equal(writes.length,0)
   await el('remember-similar').focus();await key('Space')
   await shape('remember');await shot('remember')
   await click('remember-save');await wait(()=>ui.page==='composer'&&ui.methods[0].related)
   assert.equal(writes.length,1);assert.equal(writes[0].records.length,2)
   await fill(variant);assert(await ev('ui.ruleMatch?.method.also?.length===1'))
   assert(await el('smart-line').isHidden());assert.equal(requests.length,1)
   await click('pick-methods');await click('pick-skip');await click('pick-apply')
   assert(await el('smart-line').isHidden())
   answer='[[contrast]]\n请根据实际价值评估这个项目，衡量继续做需要付出的时间和能解决的问题。'
   await click('send');await wait(()=>!ui.working&&ui.current?.raw.includes("项目"))
   assert.equal(requests.length,2);assert(!requests.at(-1).input.user.includes('M1'));assert(!records[0].applied)
   await fill(precise);assert.equal(await el('send-label').innerText(),'用原话')
   await click('send');await wait(()=>ui.current?.kept==='clear')
   assert.notEqual(await el('hint').innerText(),precise);assert.equal(await el('copy').innerText(),'复制原话')
   await shape('direct');await shot('direct');await click('copy')
   assert.equal(copied,precise);assert.equal(requests.length,2);assert.equal(records.length,2)
   answer='[[align]]\n请把标题从「一月」改成「二月」，只改标题文字。其余内容和排版都保持不动。'
   await click('again');await wait(()=>!ui.working);assert.equal(requests.length,3)
   answer='[[align]]\n请把这份清单整理一下。'
   await fill('帮我整理这份清单');await click('send');await wait(()=>ui.current?.kept==='equivalent')
   assert.equal(await el('again').innerText(),'再试一次')
   await shape('equivalent');await shot('equivalent');assert.equal(requests.length,4)
   await click('prefs');await click('smart');await wait(()=>!ui.config.smart)
   await key('Escape')
   await fill('这个平台值得继续投入吗？');await click('pick-methods');await click('pick-skip');await click('pick-apply')
   await click('prefs');await click('dark-theme');await key('Escape')
   slow=true;answer='[[contrast]]\n请判断这个平台的成本和收益有哪些。'
   await click('send');await click('stop');await p.waitForTimeout(770)
   assert.equal(requests.length,5);assert(!requests.at(-1).smart);assert.equal(await ev('draft()'),'这个平台值得继续投入吗？')
   await click('prefs');await click('smart');await shot('dark');await key('Escape');await key('Escape')
   config.generation.active={provider:'unconfigured',model:'连接模型',base:'',auth:'none'}
   await click('prefs');assert(await el('smart').isDisabled());await shot('disabled')
   assert.deepEqual(errors,[])
   console.log('INTELLIGENCE_UI_OK layouts',count,'rewrites',requests.length,'preference writes',settings.length,'method revisions',writes.length)
 }finally{await ctx.close()}
})
