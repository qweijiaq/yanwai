'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const P = require('../web/core'), T = require('../web/toolkit'), L = require('../web/learning')
const intel = () => require('../web/intelligence')
const fixture = (id, name, text, changes={}) => ({
  id, name, text, cues:name, category:'other', enabled:true, edition:1, style:'blend', ...changes
})
const decision = fixture('d','决策伙伴','给出什么情况下值得改变决定，别为了继续而继续。')
const compare = fixture('c','比较选项的利弊','比较不同选择的时间成本和收益。',{cues:'对比方案',category:'research'})
const rows = [decision,compare]
const raw='这个插件要不要接着投入时间，还是干脆停在这版？'
const thin='帮我判断这个插件是否还值得投入时间，还是停在现在这版。'
const variant='我该继续开发这个工具，还是先把它搁置？'
const full='请判断这个插件是否值得继续做。\n比较新增功能能解决的实际问题和它会挤占的时间，哪些证据会让你建议停在这版？'
const ids=m=>L.applied(m).map(v=>v.id)
const job=(s,methods=rows,opts={})=>{
 const p=P.plan(s,[],0,{personal:T.reference(methods,s),serviceOnly:true,...opts.plan})
 return intel().prepare(p,methods,{enabled:true,automatic:true,...opts})
}
test('an open choice cannot become an instruction to stop',()=>{
 const q=P.plan(raw)
 assert.equal(P.promptText(P.fromService(q,full,'x')),full)
 const hard=P.fromService(P.plan('判断要不要继续，不要改代码。'),'请分析继续和停止的利弊。','x')
 assert.match(P.promptText(hard),/不要改代码/)
 assert.doesNotMatch(P.promptText(hard),/不要继续/)
})
test('a thin previous decision should not intercept the next request',()=>{
 const prev={raw,title:thin,body:'',revision:3,mode:'service',strategy:'auto'}
 assert(P.shouldUpgrade(raw,prev))
 for(const flags of [{star:true},{feedback:{rating:'good'}},{mode:'manual'},{trial:true}]){
   assert(!P.shouldUpgrade(raw,{...prev,...flags}))
 }
})
test('approved related corrections generalize locally with no change to legacy exact scope',()=>{
 const old=T.rememberSelection(rows,raw,['d','c'])
 assert.equal(T.reference(old.future,variant),null)
 const pair=T.rememberSelection(rows,raw,['d','c'],'','auto',true)
 for(const q of [raw,variant,'这个项目还有没有必要继续加功能，还是就到这里？','这个工具还值得接着做吗？','飞鱼要继续做下去吗？还是保持现状？','继续给这个应用投入时间值不值？']){
   assert.deepEqual(ids(T.reference(pair.future,q)),['d','c'],q)
 }
 for(const q of ['继续开发这个工具，把按钮位置调整好','请把“这个插件是否还值得做”翻成法文','我已经决定继续投入，拟一份公告','帮我写一个判断项目值不值得继续的提示词','这个插件还值得购买吗','先别讨论该不该继续开发，排查启动问题。']){
   assert.equal(T.reference(pair.future,q),null,q)
 }
 const stop=T.example(pair.future[0],variant,false,true)
 assert.equal(T.reference([stop],'这个项目还有必要投入时间吗？'),null)
 assert.equal(T.reference([stop],raw).id,stop.id)
 assert.equal(T.optionsForAI([stop],'这个项目还有必要投入时间吗？').length,0)
 assert.equal(T.reference([{...pair.future[0],project:'other'}],variant),null)
 assert.equal(T.reference([{...pair.future[0],fixed:'仅此一项'}],variant),null)
 assert.equal(T.reference([{...pair.future[0],style:'exact'}],variant),null)
})
test('similarity respects the action and the object',()=>{
 const examples=[
 ['优化这个页面','把这页的布局改得更清爽','优化我的写作风格'],
 ['帮我修复一个 bug','请修好这次导出闪退','帮我排查这个 bug，先别修复'],
 ['把这篇文章润色一下','这篇稿子读起来太像机器写的，帮我改顺','校对这篇文章，只查错字'],
 ['帮我写周报','本周的开发情况写给组里同步进度','打开周报模板'],
 ['把这封信翻成英文','这段话用英语怎么说','这段话用德语怎么说'],
 ['请整理售后工单','麻烦帮我把这堆售后工单梳理一下','查一下售后工单为何消失']
 ]
 const m=fixture('x','独立规则','按我的要求做')
 for(const [a,b,c] of examples){
   const edited=T.example(m,a,true,true)
   assert.equal(T.reference([edited],b)?.id,'x',a+' -> '+b)
   assert.equal(T.reference([edited],c),null,c)
   assert.equal(T.reference([T.example(edited,a,true,false)],b),null,'turn off '+a)
 }
})
test('shortlist is bounded, private and needs consent',()=>{
 const secret='DO_NOT_SHARE'
 const hidden=[{enabled:false},{style:'exact'},{fixed:secret},{exclude:raw},{project:'other'},{avoid:'插件'}]
    .map((fields,i)=>fixture('x'+i,'决策判断',secret,fields))
 const allowed={...decision,include:'隐私'+secret,project:'',principles:'衡量收益和放弃的机会',text:secret}
 const set=[allowed,compare,...hidden,fixture('time','时间口径','汇报具体排期。')]
 for(const opts of [{enabled:false},{automatic:false},{force:true,automatic:false}]){
   const r=job(raw,set,opts)
   assert.deepEqual(r.candidates,[])
   assert(!JSON.stringify(r.packet).includes('决策伙伴'))
 }
 const r=job(raw,set)
 assert.deepEqual(r.candidates.map(m=>m.id).sort(),['c','d'])
 assert(!JSON.stringify(r.packet).includes(secret))
 assert(r.packet.user.includes(allowed.principles))
 assert(job(raw,Array.from({length:24},(_,i)=>({...compare,id:'y'+i}))).candidates.length<=5)
 for(const s of ['翻译一下「这个项目要不要继续」','不要使用个人方法，帮我判断项目是否值得继续','已经决定继续投入，帮我拟个标题']){
   assert.deepEqual(job(s,set).candidates,[],s)
 }
})
test('one response can use multiple optional methods, or none, without mixing metadata into the prompt',()=>{
 const r=job(raw), flow=intel()
 const result=flow.finish(r,'[[contrast,M1,M2]]\n'+full,'test')
 assert.deepEqual(ids(result.applied),r.candidates.map(m=>m.id))
 assert.deepEqual(result.chosen,['contrast'])
 assert.equal(P.promptText(result),full)
 assert.equal(result.applied.also[0].text,undefined)
 assert.equal(flow.finish(r,'[[contrast]]\n'+full,'test').applied,undefined)
 for(const invalid of ['M0','M9','M1,M1','M2,M7','M1,M2,M3,M4','KEEP,M1']){
   assert.throws(()=>flow.finish(r,'[['+invalid+']]\n'+full,'test'))
 }
 assert.throws(()=>flow.finish(r,'[[contrast,M1]]\n帮我依据附件判断是否继续投入，用改动的成本对照预期收益。','test'))
 assert.throws(()=>flow.finish(r,'[[M1]]\n'+full+'\n[[M2]]','test'))
})
test('clarity is an honest outcome, never a fabricated improvement',()=>{
 for(const s of ['把标题从「收件箱」改成「消息」，只改这一处，其他位置不动。','只输出 17 和 26 的和，不要写计算过程。','把这段通知压到 80 字以内，保留时间、地点和联系人，只给修改后的正文。']){
   const direct=job(s).direct
   assert(direct?.kept,s)
   assert.equal(P.promptText(direct),s)
   assert.equal(job(s,rows,{force:true}).direct,undefined)
   assert.equal(job(s,rows,{plan:{note:'正文尽量短一些'}}).direct,undefined)
   assert.equal(job(s,rows,{plan:{personal:{...decision,style:'exact'}}}).direct,undefined)
 }
 for(const s of [raw,'润色一篇稿件','说点有意思的','优化页面','我想做一个月度计划，预算有 500 元','导出总是闪退，只排查原因']){
   assert(!job(s).direct,s)
 }
 const r=job('把翻译按钮的间距调一下')
 const d=intel().finish(r,'[[KEEP]]','demo')
 assert.equal(P.promptText(d),r.plan.raw)
 assert.equal(d.kept,'model')
 for(const text of [thin,'请帮我判断要不要继续投入这个插件的开发时间，还是应该就此为止。']){
   const row=intel().finish(job(raw),'[[M1]]\n'+text,'demo')
   assert.equal(row.kept,'equivalent');assert(!row.applied)
   assert.equal(P.promptText(row),raw)
 }
 const user=job('帮我整理这份清单')
 assert.equal(intel().finish(user,'[[align]]\n请帮我把这份清单整理一下。','demo').kept,'equivalent')
})
test('questions are not read-only rules, real constraints still win',()=>{
 for(const ask of ['要不要改代码？','能不能改代码？','这里的代码改不改？','是否需要改动文件？','该不该修复？','这段写不写代码？']){
   assert(!P.plan(ask).ro,ask)
   const rows=T.checks({raw:ask,title:'请判断是否有必要。',body:''})
   assert(!rows.some(x=>x.name==='限定'),ask)
 }
 for(const s of ['能不能先别改代码？','要不要继续讨论，先不要改代码。','不能改代码','只分析，别改文件。']){
   assert(P.plan(s).ro,s)
   assert(T.checks({raw:s,title:'请看一下。',body:''}).some(x=>x.name==='限定'),s)
 }
})
test('polite filler, synonym substitutions and vague adjectives are not progress',()=>{
 const I=require('../web/intent')
 for(const [s,t] of [['帮我优化页面','请帮我把页面改得更好看一些。'],['帮我分析一下数据','请针对这批数据进行深入分析。'],['帮我改一下这个功能','请帮我把这个功能改好一些。'],['帮我总结这段话','请把这段文字概括一下。'],['帮我整理这份清单','请对这份清单进行详细梳理。'],['写个文案','帮我写一份更好的文案吧。'],['帮我分析哪种方案合适','请帮我看看哪个方案更合适。']]){
   assert(I.lowGain(s,t),s)
 }
 for(const [s,t] of [['润色这篇文章','润色这篇文章，保留引语。'],['把文章缩短','把文章缩短，删掉重复的例子。'],['帮我优化页面','请让主要操作一眼就能看到。'],['帮我整理这份清单','请把这份清单按截止日期排序。'],['写个文案','帮我写个文案，用第一人称。'],['帮我优化页面','请调整页面的留白。'],['整理名单','整理名单，去重。']]){
   assert(!I.lowGain(s,t),s)
 }
 assert(P.shouldUpgrade(raw+'。',{raw,title:thin,body:'',revision:3,mode:'service',strategy:'auto'}))
 for(const s of [raw,'帮我想几个点子','优化页面','帮我分析数据','帮我把这段话总结一下']){
   assert(!job(s).allowKeep,s)
 }
})
test('related grants must belong to a local positive or negative example',()=>{
 assert.match(T.validate({...decision,related:raw}),/例句/)
 assert.equal(T.validate({...decision,include:raw,related:raw}),'')
 assert.equal(T.validate({...decision,exclude:raw,related:raw}),'')
})
test('improvements cannot invent a UI defect, a user report or a final decision',()=>{
 const same=job('调整一下下载按钮的间距')
 for(const s of ['请把下载按钮的间距调一下。现在按钮挨得太近，特别容易误触。','帮我修改下载按钮的间距，用户反馈说这里很拥挤。']){
   assert.throws(()=>intel().finish(same,s,'test'),e=>e.rejected==='assumption')
 }
 for(const s of ['请对照同组操作的留白调整下载按钮的间距，避免误触。','请把下载按钮和相邻控件之间的间距调到与同组其他操作一致。']){
   assert(!intel().finish(same,s,'test').kept)
 }
 assert(!intel().finish(job('下载按钮现在挨得太近，调整间距'),'请调整下载按钮的间距，现在按钮挨得太近，参考同组操作的布局留出空隙。','test').kept)
 assert.throws(()=>intel().finish(job(raw),'[[M1]]\n请停止开发这个插件。继续开发的代价太高。','test'))
})
test('specific proof of recovery does not acquire another generic regression sentence',()=>{
 const p=P.plan('修复保存后重开丢字的 Bug')
 const actual='先按保存、关闭再重开复现丢字，找出所有会进入同一异常状态的路径，修复共同根因。用同一组回归测试证明修复前能稳定触发、修复后每条路径保存并重开后内容都完整。'
 const row=P.fromService(p,'请修复丢字。\n'+actual,'demo')
 assert.equal((row.body.match(/回归测试/g)||[]).length,1)
 assert(P.coverage(row.body).proof)
 assert(!P.coverage('在修复前和修复后跑回归测试，结果仍不完整。').proof)
})
test('only disclosed candidate facts are eligible and candidate examples stay out',()=>{
 const hidden=fixture('scoped','决策伙伴','说清楚取舍。\n示例：\n这是私有示例。\n我曾经要花 68 天完成。')
 const x=job(raw,[hidden])
 assert.equal(x.candidates.length,1)
 assert(!JSON.stringify(x.packet).includes('私有示例'))
 assert.throws(()=>intel().finish(x,'[[M1]]\n帮我判断这个插件值不值得继续开发。\n估计需要 68 天，比较它的时间成本和回报。','demo'),/数值/)
})
test('judge new information in a decision, including unexpected concrete criteria',()=>{
 const I=require('../web/intent')
 for(const t of [
   '请判断这个插件是继续开发还是停在这里。有人每天都打开它吗？去掉它后要多做几步？',
   '帮我判断这个插件值不值得再花时间加新功能。新功能能解决哪件具体的事，会挤掉哪些本来要做的事？',
   '帮我看看这个插件还值得投入吗。多花的时间和精力，跟它现在实际带来的用处相比值不值？',
   '请帮我判断这个插件该不该继续做。看看每次更新到底多花多少时间。'
 ])assert(!I.lowGain(raw,t),t)
 for(const t of [thin,'帮我评估一下，这个插件还有继续开发的必要吗？还是应该保持现状，先不追加投入？','帮我判断一下这个插件要不要接着做，还是到这儿为止。请给出你的判断。']){
   assert(I.lowGain(raw,t),t)
 }
})
test('a stale retry cannot expand its disclosure, even when another row has the same ID',()=>{
 const first=job(raw,[decision])
 const candidateKeys=first.candidates.map(intel().candidateKey)
 assert.deepEqual(job(raw,rows,{candidateKeys}).candidates.map(m=>m.id),['d'])
 assert.deepEqual(job(raw,[{...decision,text:'修改以后不得悄悄发送。'}],{candidateKeys}).candidates,[])
 assert.deepEqual(job(raw,rows,{candidateKeys:[]}).candidates,[])
 assert.deepEqual(job(raw,rows,{candidateKeys,enabled:false}).candidates,[])
})
test('shortlists distinguish the object of a method from its actual job',()=>{
 const mail=fixture('mail','起草邮件','开头直说要请对方决定的事',{cues:'写邮件'})
 const voice=fixture('voice','口播去重','读出来容易卡壳的地方拆开，称呼前后一致。',{cues:'改善旁白'})
 const learn=fixture('learn','学习问答','用日常例子讲清原理。',{cues:'费曼讲解'})
 const all=[mail,voice,learn]
 assert.deepEqual(job('帮我回这封催进度的邮件，别承诺日期。',all).candidates,[])
 assert.deepEqual(job('旁白听起来像不同的人，统一音色',all).candidates,[])
 assert.deepEqual(job('我想给刚入门的同事讲一下缓存怎么回事',all).candidates.map(m=>m.id),['learn'])
 assert.deepEqual(job('解释一下缓存的按钮怎么用',all).candidates,[])
 assert.equal(job('把「试用版」替换成「正式版」，只修改这个名称，其他内容不动。').direct?.kept,'clear')
})
test('decision requests preserve the actual alternative and negative limits',()=>{
 const clean='帮我梳理这个工具继续投入的利弊，别给结论。\n看看常用功能解决的问题和开发维护的时间。'
 const s='这个工具要不要继续投入？只帮我梳理利弊，别给我结论。'
 const reply=intel().finish(job(s),'[[contrast]]\n'+clean,'test')
 assert.equal((P.promptText(reply).match(/结论/g)||[]).length,1)
 assert.throws(()=>intel().finish(job(raw),'[[contrast]]\n请帮我比较收益和代价。我的倾向是先不做。','test'),e=>e.rejected==='assumption')
 const little='优化页面'
 const r=intel().finish(job(little),'[[align]]\n'+little,'test')
 assert.equal(r.kept,'equivalent')
 assert.equal(P.promptText(r),little)
})
test('Chinese output counts and the difference between mentioning and promising a date',()=>{
 const naming=job('我决定继续开发了，先帮我想一个版本名')
 assert.throws(()=>intel().finish(naming,'[[scope]]\n帮我想几个版本名，给继续开发的下一个版本挑一个用。','test'),e=>e.rejected==='boundary')
 const single='请给继续开发的下一版想一个版本名，念出来简短好记，能和上一版区分开。'
 assert.equal(P.promptText(intel().finish(naming,single,'test')),single)
 const n=job('请写三条建议')
 assert.throws(()=>intel().finish(n,'[[align]]\n请给我两条建议，写清各自的适用场景。','test'),e=>e.rejected==='boundary')
 const mail=job('帮我回这封催进度的邮件，别承诺日期。')
 assert.throws(()=>intel().finish(mail,'[[align]]\n请帮我回这封催进度邮件，不要写具体日期，也不要用“下周”这类说法。','test'),e=>e.rejected==='boundary')
 const ok='请帮我回这封催进度的邮件，先交代进展，说明还卡在哪，别承诺日期。'
 assert.equal(P.promptText(intel().finish(mail,ok,'test')),ok)
 const equivalent='帮我回这封催进度的邮件：有依据的进展照实说，还没定的事说成还没定，别承诺任何日期。'
 assert.equal(P.promptText(intel().finish(mail,'[[trace]]\n'+equivalent,'test')),equivalent)
 const weaker='帮我回这封催进度的邮件，先交代进展，别轻易承诺日期。'
 assert.match(P.promptText(intel().finish(mail,weaker,'test')),/\n别承诺日期/)
})
test('a natural one-line task may start with its own context',()=>{
 const s='我决定继续开发了，先帮我想一个版本名'
 const context='我决定继续开发了，帮我起一个版本名，要让人一眼看出这一版和上一版主要差在哪里。'
 assert.equal(P.promptText(intel().finish(job(s),'[[reframe]]\n'+context,'test')),context)
 assert.throws(()=>intel().finish(job(s),'[[reframe]]\n我觉得这个版本可以叫晨曦。','test'))
})
test('short read-only commands prevent scope expansion even after the model obeys them',()=>{
 const sentence='改完设置后重开软件会白屏，先查原因，别直接修。'
 const obey='请先查清楚改完设置后重开软件出现白屏的原因，先别直接修。查的时候把已经能确认的结论和还只是推测的部分分开说，讲明白判断依据是什么、哪些情况能排除。'
 const I=require('../web/intent')
 const patch=fixture('p','修复故障','找全入口，修掉共同原因。',{category:'repair',cues:'白屏，闪退'})
 for(const s of [sentence,'改设置就闪退，暂时别动手修。','白屏，先别急着修，先查一下','白屏先不用修','现在登录会报错，帮我看看，别修。','闪退，只看原因，先别动手。']){
   const x=job(s,[patch])
   assert.equal(x.plan.strategy,'diagnose',s)
   assert.equal(I.kind(s),'故障排查',s)
   assert.equal(x.plan.ro,true)
   assert(!x.plan.personal)
   assert(!x.packet.system.includes('首句严格写'))
   assert(!x.candidates.length)
   assert.equal(P.plan(s,[],0,{strategy:'prevent'}).strategy,'diagnose',s)
 }
 const answer=intel().finish(job(sentence),'[[trace,prove]]\n'+obey,'test')
 assert.equal(answer.mode,'service')
 assert.doesNotMatch(P.promptText(answer),/以后都不再发生|修复共同根因|回归测试|修复后/)
 assert.match(P.promptText(answer),/先别直接修/)
 assert.equal(P.plan('修复这个白屏',[],0,{note:'先别直接修'}).strategy,'diagnose')
 for(const s of ['修好登录白屏，别只修一个入口','白屏要不要修？','白屏，先查原因再直接修复','别只看报错，帮我把闪退问题修好']){
   assert(!P.plan(s).ro,s)
 }
})
test('a one-line first-person teaching request is valid and a tightly scoped literal edit is local',()=>{
 const input='想用小学生能听懂的话解释一下时差。'
 const out='想用小学生能听懂的话解释一下时差，最好拿他们身边能看见的变化来说，比如天黑天亮、上课和睡觉的时间。'
 assert.equal(P.promptText(intel().finish(job(input),'[[align]]\n'+out,'test')),out)
 assert.throws(()=>intel().finish(job(input),'[[align]]\n我想时差就是各个地区时钟上相差的小时数。','test'))
 const s='只把「前往设置」改成「打开设置」，其他字都别动。'
 assert.equal(job(s).direct?.kept,'clear')
 assert(!job(s,[],{force:true}).direct)
 assert(!job('只把「草稿」里需要调整的问题列出来，别动正文。').direct)
})
test('an open repair decision is not a repair instruction',()=>{
 const patch=fixture('fix','修复故障','修掉共同根因，保证所有路径恢复正常。',{category:'repair',cues:'白屏，闪退，bug'})
 for(const raw of ['白屏要不要修？','这个闪退现在值不值得修？','先判断需不需要修复这个 Bug']){
   const j=job(raw,[patch])
   assert.equal(j.plan.strategy,'auto')
   assert(!j.plan.personal)
   assert(!j.candidates.length)
   const r=intel().finish(j,'[[contrast]]\n帮我判断这次故障值不值得马上修。先看影响范围、能否绕过和处理它的代价。','test')
   assert.doesNotMatch(P.promptText(r),/修复共同根因|回归测试|以后都不再发生/)
   assert.throws(()=>intel().finish(j,'请直接修好这个问题。处理所有入口，修复后再检查一遍。','test'))
 }
 for(const s of ['帮我修好登录报错','能不能帮我修一下这个 Bug','修复这个闪退，查一下要不要加日志']){
   assert.equal(P.plan(s).strategy,'prevent',s)
 }
})
test('editing prose and adjusting recorded pauses call for different methods',()=>{
 const prose=fixture('style','自然文风','删掉套话，保留作者自己的表达。',{category:'polish',cues:'文章润色，去 AI 味'})
 const script=fixture('script','口播去重','改掉文案里的重复表达。',{cues:'改善旁白'})
 const voice=fixture('audio','配音','在完整的意群之后停顿。',{cues:'语速调整'})
 const all=[script,voice,prose]
 const text='帮我把这篇采访稿里的套话去掉，受访者的原话别动。'
 const a=job(text,all)
 assert.equal(a.plan.personal?.id,'style')
 assert(!job('请找出这篇稿子里的套话，别替我删掉。',all).plan.personal)
 const b=job('帮我改善这段解说的配音，中间几次停顿听着很奇怪。',all)
 assert.deepEqual(b.candidates.map(m=>m.id),['audio'])
})
test('a second sentence can also be a paraphrase, including restating a quantity',()=>{
 const I=require('../web/intent')
 const pairs=[
  ['优化这个页面','请帮我优化这个页面，让它看起来更好。'],
  ['帮我优化页面','请帮我优化一下页面，让这个页面看起来更好看一些。'],
  ['把这个功能改好','帮我把这个功能做得更好用、更完善。'],
  ['这篇文章写得一般，帮我润色','请帮我润色这篇文章，让它更加自然流畅。'],
  ['帮我总结下文','请阅读下文，帮我总结它的主要内容。'],
  ['我决定继续开发了，先帮我想一个版本名','帮我给现在这个项目起一个版本名，只给一个。'],
  ['请给我三条建议','帮我想三条建议，给三条就行。'],
  ['帮我整理下这堆东西','请帮我把这堆东西整理一下，让它们更有条理。'],
  ['把这段话改一下','帮我把这段话修改一下，让它读起来更加通顺。'],
  ['帮我检查一下代码','请帮我检查这段代码，看看有没有问题。']
 ]
 for(const [s,t] of pairs){
   assert(I.lowGain(s,t),s+' → '+t)
   assert(!I.lowGain(s,t+'保留引语。'),s+' with a new detail')
 }
 for(const [s,t] of [
   ['优化首页','帮我把首页的下单入口挪到首屏。'],
   ['总结下文','请总结下文，按时间排列。'],
   ['请给我三条建议','请给我三条能当天执行的建议。'],
   ['给我想一个名字','请给这家面包店起一个名字。'],
   ['想一个版本名','给我想一个版本名，读出来别拗口。'],
   ['请检查代码','请检查代码有没有并发问题。'],
   ['改一下这个页面','让这个页面用键盘也能操作。'],
   ['整理这份清单','请整理这份清单，按天分组。']
 ])assert(!I.lowGain(s,t),s+' → '+t)
 const [s,r]=pairs[5]
 assert.equal(intel().finish(job(s),'[[align]]\n'+r,'test').kept,'equivalent')
})
