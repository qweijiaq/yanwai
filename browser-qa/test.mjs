import {withBrowser} from '../browser.mjs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import fs from 'node:fs'
const exec=promisify(execFile);
const fixture='./browser-qa/site'
fs.mkdirSync(fixture,{recursive:true});
for(const f of fs.readdirSync('src/web'))if(f.endsWith('.css')||f.endsWith('.js'))fs.copyFileSync('src/web/'+f,fixture+'/'+f)
fs.writeFileSync(fixture+'/index.html',fs.readFileSync('src/web/index.html','utf8'))
const source=pathToFileURL(process.cwd()+'/'+fixture+'/index.html').href
let n=0;const ok=(v,msg)=>{assert.ok(v,msg);n++;console.log('PASS',msg)}
const errors=[];
const snap=async (p,id)=>p.screenshot({path:'browser-qa/'+id+'.png',fullPage:true})
const checkView=async(p,id)=>{const m=await p.evaluate(()=>{let a=document.getElementById('panel'), r=a.getBoundingClientRect();return [a.scrollWidth-a.clientWidth,document.documentElement.scrollWidth-innerWidth,r.left,r.right,innerWidth]});ok(m[0]<=1&&m[1]<=1&&m[2]>=0&&m[3]<=m[4],id+' horizontal layout '+m.join(','))}
let rows=[],serial=0,copied='',config={shortcuts:['⌃⌥P','⌥⇧空格','⌘⇧J','⌃⌥空格'],hot:0,registered:true,pin:false,selection:false,autosave:true,access:false}
let inferCount=0
const legacy=process.env.TEST_LEGACY_INFERENCE==='1'
if(!legacy)config.generation={serviceOnly:true,active:{provider:'mock',model:'test-service'},profiles:{},catalog:[{id:'mock',name:'测试',models:['test-service'],base:'https://mock.invalid'}]}
async function bridge(obj){
 switch(obj.action){
 case 'read':return rows;
 case 'ready':return {config,records:rows,cap:640}
 case 'rewrite':{
   assert.equal(obj.expectedProvider,'mock')
   assert.ok(obj.input.user.includes('闪退'))
   inferCount++
   await new Promise(r=>setTimeout(r,450))
   const sentence=inferCount===1?'先复现闪退，排查并修复不同入口的共同根因，再执行回归测试。':'请复现闪退，修复所有入口的共同根因，逐一验证回归测试。'
   return {model:'test-service',text:'[[raise,root]]\n请修复这类闪退。\n'+sentence}
 }
 case 'infer':{
   assert.ok(legacy)
   inferCount++;const args=['third_party/q4/potato.gguf','34',obj.variant?'0.57':'0.21']
   const {stdout}=await new Promise((resolve,reject)=>{
       const child=execFile('./build/MacOS/PotetoInfer',args,{timeout:60000,encoding:'utf8'},(e,stdout)=>e?reject(e):resolve({stdout}))
       child.stdin.end(obj.prompt)
   })
   return stdout
 }
 case 'save': {let r={...obj.record,id:'v'+(++serial),star:false,created:Date.now()};rows.unshift(r);return r}
 case 'remove':rows=rows.filter(d=>d.id!==obj.id);return true;
 case 'star': rows.find(d=>d.id===obj.id).star=obj.value;return true;
 case 'copy':copied=obj.text;return true;
 case 'setting':config[obj.name]=obj.value;return config
 case 'settings':return config;
 case 'open':assert.ok(obj.url.startsWith('https://poteto.fyi/'));return true;
 default:return true;
 }
}
await withBrowser(async b=>{
const p=await b.newPage({viewport:{width:1440,height:920},locale:'zh-CN',deviceScaleFactor:1})
try{
p.setDefaultTimeout(2500)
await p.exposeFunction('previewBridge',bridge)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
await p.goto(source);await p.waitForSelector('[data-ready=yes]');
const $=id=>p.locator('#'+id)
const value=async id=>$(id).innerText()
const click=id=>$(id).click()
const focus=()=>p.evaluate(()=>document.activeElement.id)
const full=async()=>await value('goal')+'\n'+await value('body')
const loaded=async()=>{await $('result').waitFor({state:'visible',timeout:65000});await p.waitForTimeout(460)}
const type=async s=>{await click('draft');await p.keyboard.insertText(s)}
await checkView(p,'first');
ok(await focus()==='draft','cursor ready on open')
await p.keyboard.press('Enter');ok(inferCount===0,'blank input is inert')
await p.keyboard.insertText('帮我优化一下闪退')
await p.keyboard.press('Enter');await $('waiting').waitFor();ok(await $('history').isDisabled(),'history disabled in progress')
await loaded();const one=await full();ok(one.includes('闪退')&&one.includes('回归'),legacy?'legacy inference':'service rewrite fixture')
await $('reference').hover();await $('sources').waitFor({state:'visible'});ok(await p.locator('.refitem').count()===2,'hover references')
await $('sources').hover();await p.waitForTimeout(330);ok(await $('sources').isVisible(),'can move into references')
await p.keyboard.press('Escape');await $('sources').waitFor({state:'hidden'});ok(await focus()==='reference','reference returns focus')
await click('copy');ok(copied===one,'copy excludes linked methods')
await click('fav');await p.waitForTimeout(90);ok(rows[0].star,'star')
await click('again');await loaded();const two=await full();ok(one!==two&&rows.length===2,'regenerate keeps originals')
await click('older');ok(await full()===one&&await $('older').isDisabled(),'reverse version navigation')
await click('newer');ok(await full()===two,'forward version navigation')
await click('edit');ok(await $('save-edit').isDisabled(),'manual save disabled until changed')
await p.keyboard.press('Meta+a');await p.keyboard.insertText('保留我的登录流程。\n原来支持的快速登录仍可用，别变更现有接口。')
await click('save-edit');await p.waitForTimeout(150);ok(rows.length===3&&rows[0].mode==='manual'&&rows[0].title==='保留我的登录流程。'&&rows[0].body==='原来支持的快速登录仍可用，别变更现有接口。','manual edit stored independently')
await type('帮我优化一下闪退。');await $('matches').waitFor();await click('matchcopy')
ok(copied===rows[0].title+'\n'+rows[0].body&&inferCount===2,'instant copy of known original')
await click('reuse');ok(await full()===copied,'repeat opens most recent')
await click('history');await $('search').waitFor();ok(await p.locator('.row').count()===1,'same raw grouped')
await p.keyboard.insertText('回归');await p.waitForTimeout(90);ok(await p.locator('.row').count()>=1,'search in older prompt body')
await p.keyboard.press('ArrowDown');ok(await p.locator('.summary').first().evaluate(e=>e===document.activeElement),'keyboard list navigation')
await p.keyboard.press('Escape');await p.waitForTimeout(50);ok((await value('search'))==='','Esc clears search')
await click('stars');ok((await p.locator('.summary').innerText()).includes('闪退'),'starred version only')
await p.locator('.row .delete').first().click();ok(await focus()==='no','delete focus on cancel')
await p.keyboard.press('Shift+Tab');ok(await focus()==='yes','destructive dialog traps focus')
await p.keyboard.press('Escape');ok(rows.length===3&&!await $('deletebox').isVisible(),'dismiss keeps rows')
await click('lib-pref');await $('hot').focus();await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await p.waitForTimeout(150);ok(config.hot===1&&await value('hotname')==='⌥⇧空格','keyboard selects shortcut')
await click('selection');await p.waitForTimeout(80);ok(await $('authorize').isVisible(),'permission opt-in before AX')
await click('guide');ok(await $('about').isVisible(),'about view')
await click('about-back');await click('pref-back');await click('back')
await click('older');await p.waitForTimeout(120)
for(const w of [320,375,508,768,1024,1440]){
  await p.setViewportSize({width:w,height:880});await p.waitForTimeout(80)
  await checkView(p,w+' result')
  if(w===320||w===508)await snap(p,w+'-result')
  await click('reference');await p.waitForTimeout(270);await checkView(p,w+' ref')
  await p.keyboard.press('Escape')
  await click('history');await p.waitForTimeout(170);await checkView(p,w+' history');if(w===320)await snap(p,'narrow-history')
  await click('lib-pref');await p.waitForTimeout(160);await checkView(p,w+' options')
  await click('pref-back');await click('back')
}
await p.keyboard.press('Meta+n');await p.waitForTimeout(90);await type('临时草稿')
await p.keyboard.press('Shift+Enter');await p.keyboard.insertText('第二行')
ok((await value('draft')).includes('第二行')&&inferCount===2,'Shift Enter allowed')
await p.keyboard.press('Meta+a');await p.keyboard.press('Backspace');await p.waitForTimeout(120)
ok(await $('hint').isVisible(),'placeholder returns')
ok(!errors.length,'no browser errors '+JSON.stringify(errors))
console.log('WEB_OK',n)
} catch(e){await snap(p,'failed');console.log('ERRORS',errors,await p.locator('body').innerText());throw e}
finally{await p.close()}
})
