const P=require(process.env.TEST_CORE||'../web/core')
const assert=require('node:assert/strict')
let checks=0
const test=(v,descr)=>{assert.ok(v,descr);checks++}
const fixes=[
 '帮我优化一下闪退','修复闪退','闪退','修一下 app 闪退的问题','打开相册就闪退，帮我修复',
 '修复一下这个bug','修这个 Bug','帮忙解决下这个 BUG','解决这个缺陷，别让它再出现',
 '修一下这个 bug，以后不要再复现了','再也不能复现bug','让这个 bug 再也复现不了','修好这类问题，以后不能再复现',
 '同一个 bug 修了又出现了','修好登录时反复报错的 Bug','这个问题反复出现，帮忙彻底解决','以后这类 Bug 都不再发生',
 '修好保存按钮没反应的问题','应用一启动就崩溃','表单提交的时候总是报错，帮忙修一下',
 '这个 bug 以后不许再出现，保留原来的导出格式','iOS 18 打开相册时闪退，不能压缩原图','彻底解决订单重复扣款的问题',
 '帮我把这个bug修了，别让同样的问题再出现','Fix this bug','修复这个崩溃，先复现，再修改'
]
const diagnostic=[
 '这个 bug 现在复现不了了，怎么查','这个闪退我怎么都复现不了','为什么这个 Bug 我怎么都复现不了','为什么点击保存就会闪退？',
 '这个bug再也复现不了了，帮我排查原因','帮忙复现这个 bug，先不要修','帮我优化一下闪退，只分析，不要改代码',
 '这个问题先只排查，不改代码','给出闪退复现步骤，先别改','先分析一下这个 Bug，只出报告','闪退的原因是什么',
 '帮我复现这个bug','我现在遇到一个偶发闪退，找不到稳定复现步骤','这个 bug 现在再也不能复现了','查一下报错原因，暂时不动代码'
]
const other=['把这段话翻译成英文，里面有一个 bug','写一条给客户的邮件，说明闪退已经修复','帮我优化一下这个页面','写一篇关于 bug 修复的博客','审查这个 PR 修复的 bug','这张照片需要修复','我一打开他推荐的应用就开始学习','给我做个收集崩溃日志的工具','这段文案太像人机了','写一份闪退问题的复盘','我想学怎么修 bug','帮我写个检测闪退的脚本','修复照片上的划痕','如何验证这个 Bug 是否已经修好','有人说闪退修好了，怎么验收']
const original='帮我优化一下闪退'
const oldText='请定位并修复闪退的根因，补上回归验证。\n先沿原操作复现，对照正常运行记录，从崩溃堆栈回溯到状态第一次出错的位置。只改可疑条件确认因果，再修正共同原因并检查其他入口。补一条旧版会失败、新版能通过的回归测试。无法复现就说明缺哪些证据，不要猜测频率或运行平台。'
const title='让这类闪退以后都不再发生。'
const first=P.fromService(P.plan(original),oldText,'deepseek-v4.1-flash')
test(first.title===title,'video headline expected, got '+first.title)
for(const s of fixes){
 const p=P.plan(s)
 test(p.strategy==='prevent',s+' got '+p.strategy)
 test(p.refs.includes('raise')&&p.refs.includes('root'),s+' linked methods')
 const txt=P.forService(p)
 test(txt.system.includes('同一异常状态')&&txt.system.includes(p.objective),s+' prompt')
 const cover=(a,k)=>{
   test(a.title.includes('以后都不再发生'),s+' '+k+' goal')
   test(/复现|重现|重演|重放/.test(a.body),s+' reproduction')
   test(/所有|每条|各条|全部|逐一|逐个|逐条/.test(a.body)&&/入口|路径/.test(a.body),s+' all paths')
   test(/共同|共用|源头|根因/.test(a.body),s+' shared cause')
   test(/回归/.test(a.body)&&/修复前|旧版|改前/.test(a.body)&&/修复后|新版|改后/.test(a.body),s+' before after')
 }
 cover(P.finish(p,''),'offline fallback')
 cover(P.fromService(p,'定位故障并处理。\n检查最容易出错的地方，再看日志是否还有异常。','cloud'),'online')
}
for(const s of diagnostic){
 const p=P.plan(s)
 test(p.strategy==='diagnose'&&p.ro,s+' got '+p.strategy+' ro '+p.ro)
 const d=P.finish(p,'定位并修复闪退。\n先复现并修复代码，修复后补回归验证。')
 test(!/修复后|修好后|不再发生|并修复代码/.test(d.title+d.body),s+' must not repair')
 test(P.plan(s,[],0,{strategy:'prevent'}).strategy==='diagnose',s+' scope protected')
}
for (const s of other){const p=P.plan(s);test(!['prevent','diagnose'].includes(p.strategy),s+' wrongly triggered '+p.strategy)}
const old={...first,raw:original,title:'请定位并修复闪退的根因，补上回归验证。',mode:'service',refs:['raise','root']};delete old.strategy;delete old.revision
test(P.shouldUpgrade(original,old,'auto'),'old result must not intercept')
test(!P.shouldUpgrade(original,first,'auto'),'new result reusable')
test(!P.shouldUpgrade(original,{...first,mode:'manual'},'auto'),'personal edit is preferred')
test(!P.shouldUpgrade('帮我优化一下这个页面',{...old,topic:'ui',raw:'帮我优化一下这个页面'},'auto'),'unrelated history untouched')
const variants=[]
for(let k=0;k<3;k++){
 const p=P.plan(original,variants,k),d=P.finish(p,'')
 test(d.title===title,'regenerated title '+k)
 test(!variants.includes(d.title+'\n'+d.body),'new angle '+k)
 variants.push(d.title+'\n'+d.body)
}
const single=P.plan('点开推送后 APP 卡死',[],0,{strategy:'prevent'})
test(single.strategy==='prevent','intent selectable without trigger')
const refined=P.plan('帮忙修一下 Bug',[],0,{strategy:'prevent',base:'保留原稿。\n处理保存时的故障。',note:'只分析，别改代码'})
test(refined.ro&&refined.strategy==='diagnose','revision narrows scope')
test(P.forService(refined).user.includes('只分析')&&P.forService(refined).user.includes('保留原稿'),'revision uses explicit base')
console.log('INTENT_OK',checks,fixes.length,diagnostic.length,other.length)
