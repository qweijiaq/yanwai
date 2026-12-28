const assert = require('node:assert/strict')
const P = require(process.env.YANWAI_CORE || '../web/core')
const checks = []
function check(name, fn) { checks.push([name, fn]) }
const raw='给小店写一句门口贴的通知，今天提前一小时关门，别写原因。'
const p=P.plan(raw)
const short='请写一句店门口贴的通知，说明今天提前一小时关门，不写原因。'
const sample='把我的读书笔记变成给没读过这本书的人也能听懂的播客开场，别剧透结局。'
for(const input of [raw,sample,'我想给猫起个名字，它只在下雨时来敲窗。']){
 const a=P.plan(input)
 for (const [name,context] of Object.entries({online:P.forService(a).system, offline:a.prompt})){
  check(name+' no canned format '+input,()=>assert.doesNotMatch(context,/恰好两行|只返回两行|两行格式|80 到 130|总有人收到两封/))
  check(name+' no canned answer '+input,()=>assert(!context.includes(a.guide)))
 }
}
check('short service instruction',()=>assert.equal(P.fromService(p,short,'demo').title,short))
check('short offline instruction',()=>assert.equal(P.finish(p,short).mode,'model'))
check('no duplicated prohibition',()=>{
 const a=P.fromService(p,short+'\n让顾客路过时能看清。','demo')
 assert.doesNotMatch(a.body,/别写原因/)
})
check('do not weaken prohibition',()=>assert.match(P.fromService(p,'请写店门通知说明今天提前一小时关门。\n不要写过多解释。','demo').body,/别写原因/))
check('paragraphs retain newlines',()=>assert.match(P.fromService(P.plan('整理读书笔记'),'把笔记改成讲稿。\n第一段讲疑问。\n下一段再解释。','demo').body,/疑问。\n下一段/))
check('tail on a short prompt remains private',()=>{
 const m={id:'private',name:'通知',enabled:true,category:'other',edition:1,style:'exact',text:'保留门店编号。'}
 const q=P.plan(raw,[],0,{personal:m}),r=P.fromService(q,short,'demo')
 assert(r.applied&&r.body.endsWith(m.text))
 assert.equal(P.revisionBase(r),short)
 assert(!P.forService(q).user.includes(m.text))
})
check('ignore empty model replies',()=>assert.throws(()=>P.fromService(p,'','demo')))
check('do not accept a direct answer',()=>assert.throws(()=>P.fromService(p,'本店今日提前一小时打烊，敬请谅解。','demo')))
check('keep an existing endorsement',()=>assert.equal(P.shouldUpgrade(raw,{mode:'service',revision:2,feedback:{rating:'good'}}),false))
check('refresh unreviewed old auto drafts',()=>assert.equal(P.shouldUpgrade(raw,{mode:'service',revision:2,strategy:'auto'}),true))
check('preserve hand edits',()=>assert.equal(P.shouldUpgrade(raw,{mode:'manual',revision:2}),false))
check('no generic second answer on duplicate',()=>{
 const a=P.plan(raw,[short],1)
 const r=P.finish(a,short)
 assert.notEqual(r.mode,'local')
})
const L=require('../web/learning')
const task='请帮我写一封给顾客的回信'
const method=(id,cues,text,other={})=>({...L.example(),example:false,name:id,id,category:'other',modified:1,edition:1,cues,text,...other})
const combo=[
 method('first','给顾客','先说能怎么处理。'),
 method('second','回信','不要生硬的称呼。'),
 method('third','顾客','写得像日常对话。'),
 method('ignored','视频','不能发送无关方法。'),
 method('fixed','顾客','不能发送附加方法。',{fixed:'使用本地尾句。'}),
 method('disabled','顾客','不能发送关闭的方法。',{enabled:false}),
 method('exact','回信','不能发送逐字附加。',{style:'exact'})
]
const personal=L.choose(task,combo).method
const selected=P.plan(task,[],0,{personal})
const reply='请给顾客写一封回信，开头就说能怎么处理，称呼自然些。'
const combined=P.fromService(selected,'[[trim,experience,trim,fake]]\n'+reply,'demo')
check('creative video is the deliverable',()=>assert.equal(P.plan('照着参考片做一个介绍陶艺店的短视频').id,'writing'))
check('stop does not expand scope',()=>assert.equal(P.finish(P.plan('不要再做了，先停'),'请停止当前尝试，列出所有未完成的工作。').reason,'stop'))
check('only real model selections become references',()=>assert.deepEqual(combined.refs,['trim','experience']))
check('no method codes in prompt or extra newline',()=>assert.equal(P.promptText(combined),reply))
check('no broken role',()=>assert.throws(()=>P.fromService(selected,'请先列出问题。\n我就能帮你写。','demo')))
check('no metadata in body',()=>assert.throws(()=>P.fromService(selected,reply+'\n[[trim]]','demo')))
check('do not speculate about cause',()=>assert.throws(()=>P.fromService(P.plan('修复闪退'),'请修复闪退。\n根因是网络问题。','demo')))
check('several personal methods',()=>assert.deepEqual(personal.also.map(m=>m.id),['second','third']))
check('matched text only',()=>{
 const packet=P.forService(selected)
 for(const m of combo.slice(0,3))assert(packet.user.includes(m.text))
 assert(!/不能发送|本地尾句/.test(packet.user+packet.system))
})
check('manual choice is exclusive',()=>assert.equal(L.choose(task,combo,'first').method.also,undefined))
check('skip personal methods',()=>assert.equal(L.choose(task,combo,'off'),null))
check('no change reuses combination',()=>assert.equal(P.shouldUpgrade(task,combined,'auto',personal),false))
check('new edition needs rewrite',()=>assert(P.shouldUpgrade(task,combined,'auto',{...personal,also:personal.also.map(m=>({...m,edition:2}))})))
check('skip invalidates combination',()=>assert(P.shouldUpgrade(task,combined,'auto',null)))
check('no method text stored with version',()=>assert(!JSON.stringify(combined.applied).includes('先说能怎么处理')))
check('do not lose the reference video',()=>{
 const v=P.plan('请参考视频做一条介绍店铺的视频')
 assert.throws(()=>P.fromService(v,'请帮我做一段店铺视频，介绍店里的日常。','demo'))
 assert.equal(P.finish(v,'请帮我做一段店铺视频，介绍店里的日常。').reason,'reference')
})
check('all library methods have a corresponding question',()=>{
 for(const id of Object.keys(P.library))assert(P.forService(p).system.includes('\n'+id+' '),id)
})
check('no second prohibition for equivalent passive voice',()=>{
 const r=P.fromService(P.plan('改一下草稿列表，别删本地草稿。'),'请调整草稿列表，确保本地草稿不被删除。','demo')
 assert.equal(r.body,'')
})
check('short first drafts can use fast Go generation',()=>{
 for(const x of [raw,'把这篇文章润一润','请把搜索中的状态展示得清楚一点'])assert(P.quickRewrite(P.plan(x)))
})
check('complex tasks, regeneration and multi-method edits retain reasoning',()=>{
 for(const a of [P.plan(raw,[],1),P.plan(raw,[],0,{note:'更短一点'}),P.plan('排查软件闪退'),P.plan('帮我仔细分析这份报告'),P.plan('内容'.repeat(60)),{...p,personal:{also:[{}]}}])assert(!P.quickRewrite(a))
})
let errors=0
for(const [key,fn] of checks){try{fn()}catch(e){errors++;console.error('FAIL',key,e.message.split('\n')[0])}}
if(errors){console.error(errors,'failures of',checks.length);process.exitCode=1}else console.log('REWRITE_OK',checks.length)
