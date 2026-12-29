import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
const source=pathToFileURL(process.cwd()+'/src/web/index.html').href
const m=(id,name,cues,text,extra={})=>({id,name,cues,text,enabled:false,style:'blend',edition:1,sources:[],category:'writing',...extra})
const rows=[
 m('1','周报摘要','周报','先写结论，再说明下一步。',{fixed:'保留日期。'}),
 m('2','周报要点','周报，工作汇报','先写结论，再说明下一步。',{fixed:'保留日期。'}),
 m('3','客户回信','回复','先跟顾客说怎么查包裹，再说明预计到货时间。'),
 m('4','包裹查询','快递','包裹查询时先说明怎么查包裹，再说明预计送达时间。'),
 m('5','我的独立要求','论文','保留所有参考文献。',{style:'exact'})
]
let veto=false,synthesis=0,methods=rows.slice(0,1),writes=[],errors=[],fail=false,delay=false,cloud=0
const config={hot:0,shortcuts:['⌃⌥P'],pin:false,registered:true,autosave:true}
const snapshot=()=>({methods,undoBatch:'',undoCount:0})
async function bridge(o){
 switch(o.action){
 case 'ready':return {...snapshot(),config,records:[{id:'a',raw:'写周报',title:'整理这周的进度。',body:'',mode:'service',key:'写周报',created:100,applied:{id:'1',name:'周报摘要',edition:1,style:'blend'}}],cap:636,methodSeed:true}
 case 'methodSnapshot':return snapshot()
 case 'rewrite':cloud++;throw Error('unexpected')
 case 'infer':
  if(delay)await new Promise(r=>setTimeout(r,400))
  if(fail)throw Error('offline unavailable')
  if(o.prompt.includes('每行依次'))return '2,3'
  synthesis++
  if(veto)return 'SKIP'
  return '先说明怎么查包裹，再说预计送达时间。'
 case 'methodCombine':
  writes.push(o)
  if(JSON.stringify(o.snapshot)!==JSON.stringify(methods))throw Error('方法库已有变化')
  methods=methods.filter(m=>m.id!=='2')
  return {...snapshot(),undoBatch:'batch',undoCount:1}
 case 'methodUndo':methods=rows.slice();return snapshot()
 default:return true
 }
}
await withBrowser(async b=>{
 const page=await b.newPage({viewport:{width:648,height:820},locale:'zh-CN'})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(5000)
 await page.exposeFunction('previewBridge',bridge)
 const at=s=>page.locator(s),id=k=>at('#'+k),click=k=>id(k).click(),key=k=>page.keyboard.press(k)
 const shot=name=>id('panel').screenshot({path:'build/review-'+name+'.png',animations:'disabled'})
 const shapes=async()=>{
  for(const width of [320,375,500,648]){
   await page.setViewportSize({width,height:820})
   await page.waitForTimeout(60)
   assert.deepEqual(await page.evaluate(()=>{
    const r=$('panel').getBoundingClientRect()
    return [...document.querySelectorAll('button,[contenteditable],#merge-view')].filter(e=>{
     const b=e.getBoundingClientRect()
     return b.width&&(b.left<r.left-1||b.right>r.right+1)
    }).map(e=>e.id||e.className)
   }),[],String(width))
   if(width===320)await shot('small-'+await page.evaluate(()=>V.mode))
  }
 }
 try{
  await page.goto(source);await page.waitForSelector('[data-ready=yes]')
  methods=rows.slice(0,3);await click('methods')
  await at('.vault-row').nth(2).waitFor()
  methods=rows.slice();await click('method-refresh');await at('.vault-row').nth(4).waitFor()
  await shapes()
  await click('method-query');await page.keyboard.insertText('论文')
  assert.equal(await at('.vault-row').count(),1)
  delay=true;await click('method-summary');await click('merge-stop');delay=false
  await page.waitForTimeout(500);assert.equal(writes.length,0);assert.equal(await at('.vault-row').count(),1)
  veto=true;await click('method-summary');await id('merge-apply').waitFor()
  assert.equal(await at('.merge-group').count(),1)
  assert.match(await id('merge-view').innerText(),/暂时分开/)
  assert.match(await id('merge-view').innerText(),/包裹查询/)
  assert(await id('merge-apply').isDisabled());assert.equal(writes.length,0)
  await shapes();await shot('separate')
  await key('Escape');veto=false;const firstPass=synthesis
  await click('method-summary');await id('merge-apply').waitFor()
  assert(synthesis>firstPass,'a new review retries full-text verification after a veto')
  assert.equal(await at('.merge-group').count(),2)
  assert(await id('merge-apply').isDisabled())
  assert.match(await id('merge-view').innerText(),/5 条个人方法/)
  await shapes()
  const check=at('.merge-check').first(),edit=at('.merge-text').first()
  await check.click();assert(await id('merge-apply').isEnabled())
  await edit.focus();await page.keyboard.press('End');await page.keyboard.insertText('保留门店名。')
  assert(await id('merge-apply').isDisabled())
  await shot('edit')
  await check.click();await click('merge-replay')
  await id('replay-case-0').waitFor()
  assert.match(await id('replay-case-0').innerText(),/写周报/)
  await key('Escape')
  assert(await id('merge-apply').isEnabled())
  assert.equal(writes.length,0)
  assert.match(await edit.innerText(),/保留门店名/)
  await click('merge-apply')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'method-no')
  await key('Escape');assert.equal(writes.length,0)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'merge-apply')
  await click('merge-apply');await click('method-yes')
  await id('merge-undo').waitFor()
  assert.equal(writes.length,1);assert.equal(writes[0].groups.length,1)
  assert.match(writes[0].groups[0].text,/保留门店名/);assert(writes[0].confirmed)
  await shapes();await click('merge-undo');await click('method-yes')
  await at('.vault-row').nth(4).waitFor()
  await page.evaluate(()=>document.documentElement.dataset.theme='dark')
  fail=true;await click('method-summary');await id('merge-apply').waitFor()
  assert.equal(await at('.merge-group').count(),1)
  assert.match(await id('merge-view').innerText(),/不可用/)
  await shot('dark')
  methods=methods.map((m,i)=>i?m:{...m,text:'其他工具刚写入的内容'})
  await check.click();await click('merge-apply');await click('method-yes')
  await page.waitForFunction(()=>$('vault-status').textContent.includes('重新总结'))
  assert(await id('merge-apply').isDisabled());await key('Escape')
  assert.equal(methods.length,5);assert.equal(cloud,0);assert.deepEqual(errors,[])
  console.log('REVIEW_WEB_OK')
 }finally{await page.close()}
})
