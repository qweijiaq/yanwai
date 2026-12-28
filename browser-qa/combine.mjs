import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const methods=['给顾客的回信','先讲清楚怎么处理','用对方平常的说法'].map((name,i)=>({
  name,id:'test'+i,edition:1,modified:1,cues:['给顾客','回信','顾客'][i],category:'other',enabled:true,
  style:'blend',text:['不要承诺送达日期。','开头说怎么查包裹。','称呼自然。'][i]
}))
const raw='请帮我写一封给顾客的回信，包裹没到。'
const prompt='请给顾客写一封回信，开头就说怎么查包裹，称呼自然些，别承诺送达日期。'
const config={shortcuts:['⌃⌥P'],hot:0,registered:true,pin:false,selection:false,autosave:false,access:false,generation:{active:{provider:'mock',model:'fixture'},catalog:[{id:'mock',name:'测试',base:'https://mock.invalid',models:['fixture']}],profiles:{},recent:'mock',canConnect:false}}
let pending,requests=[],copied=[],errors=[]
async function bridge(o){
 if(o.action==='ready')return {config,records:[],cap:636,methods,methodSeed:true}
 if(o.action==='read')return []
 if(o.action==='copy')copied.push(o.text)
 if(o.action==='rewrite'){
  requests.push(o.input.user)
  await new Promise(resolve=>{pending=resolve})
  return {model:'fixture',text:'[[trim,experience]]\n'+prompt}
 }
 return true
}
await withBrowser(async browser=>{
 const page=await browser.newPage({viewport:{width:648,height:810},locale:'zh-CN'})
 page.setDefaultTimeout(4800)
 await page.exposeFunction('previewBridge',bridge)
 page.on('pageerror',e=>errors.push(e.message))
 const id=k=>page.locator('#'+k),click=k=>id(k).click(),key=k=>page.keyboard.press(k)
 const shot=name=>id('panel').screenshot({path:'build/qa-combine-'+name+'.png',animations:'disabled'})
 async function load(){
  await page.goto(source);await page.waitForSelector('[data-ready=yes]')
  await click('draft');await page.keyboard.insertText(raw);await id('rule-extra').waitFor()
 }
 try{
  await load()
  assert.equal(await page.locator('#rule-extra .secondary-rule').count(),2)
  for(const width of [320,375,648]){
   await page.setViewportSize({width,height:810})
   await page.waitForTimeout(100)
   assert(await page.evaluate(()=>{
    const r=$('panel').getBoundingClientRect()
    return [...document.querySelectorAll('#applied-rule button,#rule-extra button')].every(b=>!b.offsetWidth||b.getBoundingClientRect().left>=r.left&&b.getBoundingClientRect().right<=r.right)
   }))
  }
  await page.locator('#rule-extra button').last().focus();await shot('focus')
  await key('Enter')
  assert(await id('rule-extra').isHidden())
  assert.equal(await page.evaluate(()=>document.activeElement.id),'draft')
  await click('rule-skip');assert(await id('rule-resume').isVisible())
  await click('rule-resume');await id('rule-extra').waitFor()
  await click('send');await id('stop').waitFor()
  assert(await id('rule-extra').isHidden()&&await id('mic').isDisabled())
  await shot('busy')
  assert.equal(requests.length,1)
  for(const m of methods)assert(requests[0].includes(m.text))
  pending()
  await id('copy').waitFor()
  await click('reference');await id('sources').waitFor()
  assert.equal(await page.locator('#source-list .refitem').count(),5)
  await shot('sources')
  await key('Escape');await id('sources').waitFor({state:'hidden'})
  await click('copy');assert.deepEqual(copied,[prompt])
  assert.deepEqual(errors,[])
  console.log('COMBINE_WEB_OK')
 }finally{await page.close()}
})
