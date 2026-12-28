const assert=require('node:assert/strict'),L=require('../web/learning.js'),P=require('../web/core.js')
let n=0
function test(ok,key){assert.ok(ok,key);n++}
const rule={...L.example(),id:'sample',edition:1}
for(const s of ['这篇文章AI味太重，去掉','重写这篇文章，保留我的口吻','帮我优化一下这篇稿子的表达','你帮我给文章降一下AI味','润色下文，别把我那些口头禅都删了','下面这段读起来太机器了，改自然点','麻烦把这篇文章的机器味去掉','麻烦帮我把文章润一润','文章读起来好僵硬，帮我改顺一些']){
 test(L.choose(s,[rule]),s+' should match writing')
}
for(const s of ['这篇文章 AI 味太重吗？只做评价','我的文章润色功能有 bug','给我推荐一个改写文章的软件','对比这三个去 AI 味的工具','我要开发一个润色文章的工具','禁止改写文章，需要错别字建议','做一个用来润色文章的 AI agent','写一个润色文章的提示词','写一份润色文章培训课程','如何知道润色文章的效果好不好','调整这张图片，看起来自然点','这段动效有点机械，让它再自然点','帮我优化注册页文案的间距，保留布局']){
 test(!L.choose(s,[rule]),s+' must skip')
}
for(const s of ['我希望这个 Bug 未来永远无法复现','以后永远不要再有这种 bug','这类 bug 修好之后就不能再复现了','彻底处理这个问题，别让它再发生','闪退了，修掉它并防止复发','请确保这个bug以后都不再出现','希望问题以后不会再发生，查清楚再修复','修复异常并保证以后再也复现不了','登录按钮点了没反应，帮忙解决一下']){
 test(P.plan(s).strategy==='prevent',s+' goal')
}
for(const s of ['我现在无法复现这个bug','我想查清这个问题为什么复现不了','这个bug找不到稳定复现步骤','这个 Bug 为啥现在又复现不了了','这个 Bug 怎么复现？','这个闪退别动代码，只列原因']){
 test(P.plan(s).strategy==='diagnose',s+' observation')
}
for(const s of ['我想做个帮我修复 bug 的工具','写一个帮我修复 bug 的提示词','做个可以检测登录闪退的脚本','修复这张照片，去除白屏的反光','帮我审核这份防止闪退的 PR','这个人说话我要崩溃了，帮我回一封邮件','代码里面提到崩溃，帮我翻译这段文字','规划一个闪退追踪工具','写个小红书教程介绍如何解决闪退问题']){
 test(P.plan(s).strategy!=='prevent',s+' different job')
}
const foo=P.fromService(P.plan('修复错别字检查器这个 bug，保留原来的快捷键'),'让这类 Bug 以后都不再发生。\n在错别字检查器中复现快捷键失效路径，定位导致检查逻辑与快捷键绑定冲突的共同根因并修复，最后用同一组回归测试验证所有相关路径均能正常完成且快捷键保留原样。','unit')
test(!/快捷键失效|绑定冲突/.test(foo.body)&&/快捷键/.test(foo.body),'constraint is not a symptom')
const old=P.fromService(P.plan('帮我优化一下闪退'),'修好这次闪退。\n先沿原操作复现，检查所有入口并修正共同根因。补一条旧版会失败、新版能通过的回归测试。','unit')
test(old.body.match(/回归测试/g).length===1,'no redundant test instruction')
const inspect=P.plan('修复支付崩溃',[],0,{strategy:'diagnose'})
const d=P.fromService(inspect,'修复这个崩溃问题。\n请修复支付流程的崩溃，检查操作记录。','unit')
test(!/修复这个|请修复|修好这|马上修|直接改|动手改/.test(d.title+d.body),'diagnose no imperative')
test(!/修复支付崩溃/.test(P.finish(inspect,'').body),'offline does not repeat imperative in read-only')
const repeated=[
 {id:'1',raw:'把这篇文章改顺，保留所有引用和脚注，每段最多两句。',title:'改写',body:'成稿',topic:'voice'},
 {id:'2',raw:'请润色第二篇，保留所有引用和脚注，每段最多两句。',title:'润色',body:'文章',topic:'voice'},
 {id:'3',raw:'请改另外一篇的文风，去掉套话。',title:'改稿',body:'文风',topic:'voice'}
]
const proposal=L.proposal(repeated,'改掉生硬的用词。')
test(proposal.text.includes('保留所有引用和脚注')&&proposal.text.includes('每段最多两句'),'recurring uncommon constraints kept')
const m={...rule,example:false,text:'保留作者的停顿和说话方式，不编造采访原话。'}
const fixed=L.merge(m,{...proposal,text:'保留作者本人的口吻、判断和用词习惯。\n保留所有引用和脚注。\n在内容说完时自然收尾，省去额外的总结和升华。'})
test(fixed.text.includes('采访原话')&&fixed.text.includes('脚注')&&!fixed.text.includes('作者本人的口吻'),'avoid redundant author preferences')
const exact={...rule,style:'exact',text:'ALWAYS_LOCAL_ONLY_123'}
const row=P.finish(P.plan('润色文章',[],0,{personal:exact}),'保留作者的语气和具体表达。\n修改过分夸张的语句，按自然的语气改写。')
test(row.body.endsWith(exact.text),'literal exact')
const more=P.plan('润色文章',[],1,{personal:exact,base:P.revisionBase(row),note:'精简'})
test(!P.forService(more).user.includes('ALWAYS_LOCAL_ONLY_123')&&!more.prompt.includes('ALWAYS_LOCAL_ONLY_123'),'exact appendix remains private on refinement')
test(!L.validSlug('true')&&!L.validSlug('123')&&!L.validSlug('no')&&!L.validSlug('a\n'),'YAML reserved keywords')
test(L.category({topic:'bug',raw:'只排查错误，不能动代码'})==='inspect','history classification protects restrictions')
test(!L.choose('给我提炼文章要点',[{...rule,cues:'',category:'notes'}]),'manually triggered method only')
test(L.category({raw:'参考这几本书帮我分析市场',topic:'research'})==='research','other domains')
const sized={...rule,text:'保留原文事实。标题不超过 16 字。'}
const limited=P.plan('请润色这篇文章',[],0,{personal:sized})
test(P.fromService(limited,'保留原文事实，为文章润色。\\n标题不超过 16 字。沿用原有的表达方式，不增加原文之外的内容。','x').mode==='service','approved user limit')
assert.throws(()=>P.fromService(limited,'保留原文事实，为文章润色。\\n标题改为 26 字。沿用原有的表达方式。','x'),/数值/)
test(L.suggestCues('润色文章','polish').includes('润色文章'),'suggest triggers')
test(L.suggestCues('我的季度报告方法','other')==='季度报告','unknown domain suggestion')
console.log('EDGES_OK',n)
