const assert=require('node:assert/strict')
const P=require('../web/core'),L=require('../web/learning')
const imported={...L.example(),id:'clean',name:'文章去 AI 味',cues:'',example:false,edition:1}
const second={...imported,id:'other',name:'时间安排',category:'other',text:'不相关的要求'}
const raw='润色这篇文章'
const old={key:P.normalizeKey(raw),raw,revision:3,mode:'service',strategy:'auto',title:'帮我润色我附上的这篇文章。',body:'',refs:['align']}
const methods=[second,imported],choose=(s,rows=methods)=>L.choose(s,rows,'auto',m=>P.canApply(s,'auto',m))?.method
let n=0
function check(v,label){assert(v,label);n++}
for(const s of [raw,'把这篇文章润一润','给稿子去掉 AI 味','帮我润色文章','把这段文字改自然点'])check(choose(s)?.id==='clean',s)
for(const s of ['不要润色文章，只改错字','写个给文章去 AI 味的工具','把“润色这篇文章”翻译成英文','解释怎么润色文章','润色文章是什么意思','帮我润色按钮样式','只修正错别字，不要去 AI 味','只查错字，别动文风','润色文章，别用去 AI 味的方法'])check(!choose(s),s)
check(!choose(raw,[{...imported,enabled:false}]),'disabled')
check(!choose(raw,[{...imported,cues:'小说改稿'}]),'custom triggers respected')
check(!L.choose(raw,methods,'off'),'skip')
check(L.choose('时间安排',methods)?.method.id==='other','title-based trigger')
const p=P.plan(raw,[],0,{personal:choose(raw)})
check(P.forService(p).user.includes(imported.text)&&p.prompt.includes(imported.text),'both engines')
check([P.forService(p).system,p.prompt].every(t=>t.includes('不追加修改说明')&&t.includes('不得虚构附件')),'scope on both engines')
check(!P.forService(p).user.includes(second.text),'no unrelated method')
check(P.shouldUpgrade(raw,old,'auto',choose(raw))&&P.shouldUpgrade(raw,old),'bad history bypassed')
for(const text of [old.title,'请润色文章，优化措辞，让语气自然流畅。','请润色我刚发过来的文章，删掉重复的句子。','请帮我润色这篇文章。','帮我润色这篇文章，让它读起来更自然。','润色附件里的文章，删掉重复的铺垫。','请润色我上传的这篇文章，删去重复句。','把我发来的文章润色一下，去掉空话。']){
 assert.throws(()=>P.fromService(p,text,'test'));n++
 check(P.finish(p,text).mode==='local',text)
}
for(const s of ['润色文章，只改错别字','润色文章，不用去 AI 味'])check(!P.plan(s).polish&&!choose(s),s)
const useful='请润色这篇文章，保留原来的语气，把意思重复的句子合并，删去没提供新信息的总结。'
check(P.fromService(p,'[[edit,trim]]\n'+useful,'test').applied.id==='clean','useful output accepted')
check(P.fromService(P.plan('润色我附上的文章'),'请润色我附上的文章，保留原意，删掉空话。','test').title.includes('附上'),'attachment actually specified')
check(P.fromService(P.plan('润色这篇文章，保留语气，不改引文'),useful,'test').body.includes('不改引文'),'constraints')
assert.throws(()=>P.fromService(P.plan('总结这份报告'),'请总结上传的报告，提炼主要发现。','test'));n++
console.log('POLISH_OK',n)
