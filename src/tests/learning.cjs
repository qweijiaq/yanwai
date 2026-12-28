const assert=require('node:assert/strict')
const P=require('../web/core.js')
const L=require('../web/learning.js')
let n=0
function test(ok,key){assert.ok(ok,key);n++}
const style={...L.example(),id:'style',edition:1,modified:1}
const custom={...style,example:false,name:'我的纪实文章',cues:'润色文章，去 AI 味，润色稿子',text:'保留作者自己的用词和停顿。不要捏造采访原话。',id:'mine',modified:5}
const unrelated={...style,category:"other",example:false,name:'投研简报',id:'equity',cues:'投研简报，基金月报',text:'A_PRIVATE_RULE_NOT_TO_SEND',modified:10}
const technical={...style,category:"repair",example:false,name:'查崩溃',id:'defect',cues:'修复闪退，修 Bug',text:'检查所有入口，修改后重新部署。',modified:12}
const pool=[unrelated,style,custom,technical]
for(const s of ['润色文章','请润色这篇文章','把下面这篇文章润色一下','给这篇稿子去掉 AI 味','把表达改得更像人写的','改一下这篇稿子，别那么像 AI 写的','帮我润色下这篇文章','能把这段文字写得自然点吗','帮我把这段文章再润色一下，别加新观点','麻烦帮我润色稿子。']){
 const m=L.choose(s,pool)
 test(m?.method.id==='mine','personal style '+s+' got '+m?.method.id)
 test(m.why.length>1,s+' reason')
}
for(const s of ['不要润色文章，只需要检查错别字','把「润色文章」翻译成英语','帮我做一个给文章去 AI 味的工具','讲解一下什么是 AI 味','文章润色工具挂了，修一下','修复这个闪退，先只分析，不改代码','解释润色文章的技巧','帮我写一篇关于如何给文章去 AI 味的论文','检查这段代码','给我找适合润色文章的提示词','我想学怎么润色文章','润色一下按钮样式','给我写一篇博文','只排查这个 bug, 暂时别修复']){
 test(!L.choose(s,pool),'wrong usage '+s)
}
test(L.choose('帮我解决 AI 味识别脚本的 bug',pool)?.method.category==='repair','fix the tool itself')
test(!L.choose('润色文章',[{...custom,enabled:false}]),'disabled')
test(L.choose('请准备本月基金月报',pool)?.method.id==='equity','new field literal')
test(L.choose('我想优化这份讲稿',pool,'mine')?.method.id==='mine','manual override')
test(!L.choose('润色文章',pool,'off'),'skip once')
test(L.choose('修复闪退',pool)?.method.id==='defect','tech allowed for repair')
const original='请润色这篇文章'
const past='PREVIOUS_PRIVATE_VERSION'
const plan=P.plan(original,[past],1,{personal:custom})
const req=P.forService(plan)
test(req.user.includes(original)&&req.user.includes(custom.text),'matched method is in request')
test(plan.prompt.includes(custom.text)&&plan.prompt.includes(original),'offline receives same method')
test(!/A_PRIVATE_RULE|PREVIOUS_PRIVATE_VERSION/.test(JSON.stringify(req)),'no unrelated data')
const answer=P.fromService(plan,'把文章改得像作者自己在说话。\n保留作者的用词和停顿，保留原意，不捏造采访原话。','model')
test(answer.applied?.id==='mine'&&answer.applied?.edition===1,'provenance')
test(!answer.applied?.text&&!answer.applied?.base,'do not duplicate method in history')
test(!P.shouldUpgrade(original,answer,'auto',custom),'reuse unchanged')
test(P.shouldUpgrade(original,answer,'auto',{...custom,edition:2}),'method update')
test(P.shouldUpgrade(original,answer,'auto',null),'method removed')
test(P.shouldUpgrade(original,{...answer,applied:null},'auto',custom),'fresh method')
const exact={...custom,style:'exact',text:'不要丢失这句原文。仅检查合同的名字。'}
const e=P.plan('分析合同',[],0,{personal:exact})
test(!P.forService(e).user.includes('这句原文')&&!e.prompt.includes('这句原文'),'exact mode does not need to send rules')
for(const d of [P.finish(e,''),P.fromService(e,'分析一下合同。\n找出合同的主要事项，按原文顺序整理对应条款。','m')]){
 test(d.body.endsWith(exact.text),'local exact instruction')
}
const mk=(id,raw,topic='voice',extra={})=>({id,raw,key:P.normalizeKey(raw),title:'按要求润色文章。',body:'让表达清楚。',created:+id,topic,mode:'model',...extra})
const records=[mk('8','请润色手机测评，保留我的口吻，不要编造细节。'),mk('7','请润色手机测评，保留我的口吻，不要编造细节。','voice',{star:true}),mk('5','把游记写得自然点，保留我的语气，不许编故事。'),mk('4','去掉 AI 味，不要用总结句。','voice',{note:'段落收尾自然一点'}),mk('3','修复登录时闪退','crash',{strategy:'prevent'}),mk('2','修复 bug','bug'),mk('1','闪退只排查，别改代码','crash',{strategy:'diagnose'})]
const groups=L.collect(records)
const pol=groups.find(g=>g.category==='polish')
test(pol.items.length===3&&pol.items[0].id==='7','prefer star and dedupe')
test(groups.find(g=>g.category==='repair').items.length===2,'unify repair')
test(groups.find(g=>g.category==='inspect').items.length===1,'distinct diagnostic')
const signals=L.signals(pol.items)
test(signals.some(x=>x.count>=2&&x.rule.includes('口吻')),'shared habit')
test(signals.some(x=>x.count>=2&&x.rule.includes('编造')),'no invention')
const rated=pol.items.map(d=>({...d,star:true}))
const unaccepted=mk('12','润色文章','voice',{body:'DO_NOT_LEARN_AUTOMATIC_OUTPUT',applied:{id:'mine'}})
const preferred=L.preselected([unaccepted,...rated],{...custom,modified:1})
test(preferred.length===3&&!preferred.includes(unaccepted),'unaccepted output is not evidence')
test(!L.distillPrompt([unaccepted]).includes('DO_NOT_LEARN_AUTOMATIC_OUTPUT'),'only confirmed outputs count')
const prompt=L.distillPrompt(pol.items)
test(prompt.includes('保留我的口吻')&&!prompt.includes('登录')&&!prompt.includes('bug'),'selected evidence only')
const candidate=L.proposal(pol.items,'保留原作者说话的节奏和判断。\n不添加没有事实依据的内容。\n自然结束，避免总结句。')
test(candidate.category==='polish'&&candidate.sources.length===3&&candidate.cues.includes('润色'),'editable result')
test(!/手机测评|游记|登录/.test(candidate.text),'no topics leaking')
const merged=L.merge(custom,candidate)
test(merged.id===custom.id&&merged.text.includes('采访原话')&&merged.sources.length===3,'update preserves adoption and prior rules')
test(L.merge(merged,candidate).text===merged.text,'duplicate merge')
const md=L.skill(merged,'my-voice')
test(md.startsWith('---\nname: my-voice\ndescription: ')&&md.includes('---\n\n# 我的纪实文章')&&md.includes(merged.text),'skill schema')
test(!md.includes('手机测评')&&!md.includes('登录')&&!md.includes('PREVIOUS_PRIVATE'),'no personal examples by default')
test(L.validSlug('clean-my-prose')&&!L.validSlug('../../skill')&&!L.validSlug('Has Spaces')&&!L.validSlug('a--b')&&!L.validSlug('foo-'),'safe slug')
console.log('LEARNING_OK',n)
