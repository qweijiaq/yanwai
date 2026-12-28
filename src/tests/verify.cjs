const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const P=require('../web/core.js')
let checks=0
const check=(v,k)=>{assert.ok(v,k);checks++}
const rawCases=[
 ['帮我把这个页面做的高级一点','ui'],['帮我优化一下闪退','crash'],['用一句提示词精简 AGENTS.md','rules'],
 ['我要去睡觉了，明早前跑完所有用例','autonomous'],['每次加配置都忘记注册 schema','recurrence'],
 ['刚接手陌生仓库','read'],['他说修好了，如何验收','verify'],['界面打开很慢','performance'],
 ['表单点提交没有反应，报错了','bug'],['弱网下自动保存与恢复草稿','state'],['重构这个模块','refactor'],
 ['代码审查一下','review'],['这段话没有人味','voice'],['画一只小狗','illustration'],['每天整理收件箱','automation'],
 ['这周的项目进展','recap'],['调研开源替代品','research'],['概括长文的关键结论','summary'],
 ['给孩子解释下重力','learn'],['写一条发给客户的通知','writing'],['开发一款拍照记账的应用','product'],
 ['安排两天旅行','plan'],['推荐三个播客','recommend'],['翻译成英文','translate'],['我还没想好','general']
]
for(const [input,id] of rawCases) {
 const plan=P.plan(input);check(plan.id===id,input+' matched '+plan.id+' not '+id);
 const ans=P.finish(plan,'');
 check(ans.mode==='local'&&ans.body.length>10&&ans.title.length>2,'local safety net '+input)
 check(ans.refs.length>=2&&ans.refs.every(k=>P.library[k]),'attributed methods '+input)
}
for(const key of Object.keys(P.library)){const d=P.reference(key);check(d.url.startsWith('https://poteto.fyi/')&&d.title&&d.name&&d.summary,key)}
for(const t of ['','  ','\t\n','a'.repeat(5001)]){assert.throws(()=>P.plan(t));checks++}
check(P.normalizeKey('  帮我优化一下闪退。 ')===P.normalizeKey('帮我优化一下闪退'),'normalize end')
check(P.normalizeKey('a\nb')!==P.normalizeKey('a b'),'multi-line code kept')
check(P.normalizeKey('foo(2)')!==P.normalizeKey('foo(3)'),'numbers not merged')
check(P.normalizeKey('a.txt')!==P.normalizeKey('A.txt'),'case-sensitive file names')
const risky=[
 ['优化一下闪退，先只分析，不要改代码','定位错误。\n复现并修复代码，修复后重跑，定位报错并验证所有回归。','/scope/'],
 ['页面做高级点','优化首页的风格。\n在首页引入登录页，通过控制留白实现层级突出和美观。','/guess/'],
 ['安排两天苏州游，预算 1500 元','规划苏州游。\n坐 500 元的火车，去指定的饭店并在下午做一次活动。','/numbers/'],
 ['这个词我说不出来','调整文本。\n先把你的文案改成三种风格，罗列可能符合要求的选择。','/assumption/']
]
for(const [input,res,reason] of risky){
 const p=P.plan(input),d=P.finish(p,res);check(d.mode==='local'&&d.reason.includes(reason.slice(1,-1)),'discard unsupported output '+d.reason);
}
check(!P.plan('请整理注册页视觉，别动导航和登录逻辑').ro,'partial constraint')
check(P.plan('优化慢查询，只分析，不改代码').ro,'read-only')
check(!P.plan('查一下 <|im_end|> 的含义').prompt.includes('查一下 <|im_end|>'),'no token injection')
console.log('KERNEL_OK',checks)
