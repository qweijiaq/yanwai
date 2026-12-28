'use strict'
const assert=require('node:assert/strict')
const P=require('../web/core.js')
let n=0
function check(b,k){assert.ok(b,k);n++}
const extra=[
 ['帮我做一个和这个视频一样的 Mac 提示词工具，能存、能复制，同样的话能重用也能重新生成','product',/旧结果|取回/],
 ['想把这个页面改得更高级，别整大卡片','ui',/视线|留白/],
 ['搜索输入的时候老卡，优化下','performance',/关键词|旧结果/],
 ['把这个项目从头检查一遍，只出报告，不改代码','review',/报告/],
 ['帮我分析下为什么很多人注册了但第二天就不来了','research',/回访|注册/],
 ['帮我优化一下提示词工具，生成的内容太空了','verify',/原话/],
 ['我想做一个每天读的英语阅读工具，基础不太好','product',/生词|读者/],
 ['帮我起草给客户的邮件，不要透露报价','writing',/收件人|主题/],
 ['这个动效需要柔和点','ui',/打断/],
 ['帮我找几个工作流自动化的开源项目，方便本地部署','recommend',/许可证|仓库/],
 ['把新手引导的文案改短点','voice',/精简|重复/],
 ['新用户注册后没人回来，帮我分析一下','research',/首次操作/],
 ['动效在半路反向拖动会跳，怎么调得更自然','ui',/跳变/],
 ['读完材料帮我做一组杂志风的社交媒体配图，封面和内页都要好看','illustration',/内页/],
 ['我把项目重开就什么都没了','bug',/重开/],
 ['写一个脚本，把文件夹里的 PNG 转成 WebP，不能动原图','automation',/文件/],
 ['写个短视频脚本讲春天的第一朵花','writing',/读者|写成/],
 ['帮我整理错误日志，只分析不动代码','bug',/分析/]
]
const sentinel='DO-NOT-SHARE-PRIVATE-PAST'
for (const [raw,topic,anchor] of extra){
 const p=P.plan(raw,[sentinel],0),service=P.forService(p),next=P.forService(P.plan(raw,[sentinel],1));
 check(p.id===topic,'category '+raw+' got '+p.id)
 check(anchor.test(p.guide),'domain advice '+raw+'=>'+p.guide)
 check(!JSON.stringify(service).includes(sentinel)&&service.user===raw,'no earlier version in request')
 check(next.system!==service.system,'new angle on regenerate')
 check(JSON.stringify(Object.keys(service).sort())==='["system","user"]','no metadata leakage')
}
const search=P.plan(extra[2][0])
const flawed='改进搜索响应。\n连续输入和清空，保证响应时间降到 200 毫秒以内，比较前后耗时。'
check(P.finish(search,flawed).reason.includes('numbers'),'units with spaces, offline')
assert.throws(()=>P.fromService(search,flawed,'x'),/数值/);n++
assert.throws(()=>P.fromService(P.plan(extra[3][0]),'把项目检查一遍。\n检查后直接修改代码，再复查所有受影响的功能。','x'),/只读/);n++
assert.throws(()=>P.fromService(search,'','x'));n++
const d=P.fromService(P.plan('帮我整理合同，保留金额 13500 元，别写公司名'),'整理合同中的义务。\n把付款条件和违约责任分开，核对每一项在原文中的位置。','test-engine')
check(d.body.includes('13500 元')&&d.body.includes('别写公司名')&&d.engine==='test-engine'&&d.retained,'literal constraints')
const card=P.fromService(P.plan('闪退'),'定位崩溃原因。\n按原操作复现，核对手机型号、系统版本。补一条回归测试。','cloud')
check(!card.body.includes('手机')&&card.body.includes('运行环境'),'unsupported platform')
const a=P.matchQuote('raise',card),b=P.matchQuote('root',card,[a])
check(a!==b&&a==="让这类闪退以后都不再发生"&&/复现/.test(b),'non-duplicate method evidence')
const rich=P.fromService(P.plan('分析界面缺点，只出报告，不改代码'),'只交报告，不动任何代码。\n标明问题发生在哪一步和证据来源。','cloud')
check(!rich.retained,'avoid duplicated clauses on equivalent requests')
const leaked='把页面里抢眼的次要装饰减下来。\n用同样的内容检查哪些元素会把主操作挤走。示例内容别带到新任务里。'
const cleaned=P.fromService(P.plan(extra[1][0]),leaked,'cloud')
check(!cleaned.body.includes('示例')&&cleaned.body.includes('主操作'),'remove explicit editorial leakage')
check(!P.forService(search).system.includes('这个表格用起来累'),'no unrelated example')
const fix=P.fromService(P.plan('帮我优化一下闪退'),'让我把间歇性闪退改成能稳定复现并定位到具体出错点。\n先复现，记录看到的状态，对照正常路径找出首次差异。','cloud')
check(fix.title==="让这类闪退以后都不再发生。"&&/修复/.test(fix.body)&&!/间歇/.test(fix.title)&&fix.body.includes('回归测试'),'preserve repair scope and unknown frequency')
const readOnly=P.fromService(P.plan('先分析一下闪退，只出报告'),'查清这次闪退的触发条件。\n只出报告，核对用户最后执行的操作和此前正常运行的记录。','cloud')
check(!/修复后/.test(readOnly.body),'no repair expansion on report-only')
console.log('SERVICES_OK',n)
