const assert=require('node:assert/strict'),L=require('../web/learning'),P=require('../web/core')
const rule=(id,cues,changes={})=>({id,name:id,cues,category:'other',enabled:true,style:'blend',edition:1,text:'针对'+id+'保留内容原意。',...changes})
const methods=[rule('translate','翻译，译成',{category:'translate'}),rule('recap','复盘'),rule('outline','列提纲'),rule('mini','改短'),rule('compare','比较方案'),rule('mail','改邮件')]
const ids=(raw,r=methods,choice='auto',project='')=>{
 const personal=L.choose(raw,r,choice,m=>P.canApply(raw,'auto',m),project)?.method
 const match=P.plan(raw,[],0,{personal}).personal
 return match?[match.id,...(match.also||[]).map(m=>m.id)]:[]
}
for(const [raw,id] of [
 ['这段话用德语怎么说？','translate'],['换成法文，保留网址。','translate'],['把下面那段报错译成英文','translate'],
 ['把这堆灵感整理成大纲','outline'],['请用一半的字数说完这段介绍','mini'],['两条路线各有什么代价，怎么选？','compare'],
 ['这封邮件写得有点生硬，换个委婉的语气。','mail'],['给孩子讲清楚上次比赛哪里没做好，下次怎么改。','recap'],
 ['对比一下这两种翻译工具的优缺点','compare'],['翻译一下「保存失败」的弹窗文案。','translate']
])assert.deepEqual(ids(raw),[id],raw)
for(const raw of ['修好翻译菜单','怎样开发一款翻译软件？','给“翻译”两个字加上下划线','本次不需要帮我译成德语','编辑器里的列提纲按钮不起作用','复盘功能怎么用？','打开改邮件页面就崩溃','把裤脚改短','先不做比较方案，只看数据质量','只排查翻译插件卡死的原因','帮我解释这句话\n\n帮我翻译一段英文','别翻译，只列出外文人名。'])assert.deepEqual(ids(raw),[],raw)
for(const raw of ['把下面的故障复盘翻译成英文。','翻译这份复盘','请将项目复盘译成日语。'])assert.deepEqual(ids(raw),['translate'],raw)
assert.deepEqual(ids('复盘后再翻译成法语').sort(),['recap','translate'])
assert.deepEqual(ids('把转写稿整理成流程',[rule('audio','转写稿')]),['audio'])
assert.deepEqual(ids('请别翻译成英语，先列提纲'),['outline'])
assert.deepEqual(ids('请先列提纲，再翻译成法语。').sort(),['outline','translate'])
assert.deepEqual(ids('这句话用俄语怎么说？',[rule('narrow','翻译技术文档')]),[])
assert.deepEqual(ids('这句话用俄语怎么说？',[rule('exact','翻译',{style:'exact'})]),[])
for(const [request,want] of [
  ['能不能翻译这份记录？',['translate']],
  ['请分别翻译这两个段落。',['translate']],
  ['把邮件转发给翻译团队',[]],
  ['给改邮件签名的界面换个背景',[]],
  ['把周报页里的复盘定在周三',[]],
  ['修复点击列提纲之后出现的白屏',[]],
  ['把等待动画改短到 500 毫秒',[]],
  ['把通知删到三行字左右',['mini']],
  ['要不要换车，新旧两款分别有什么得失？',['compare']]
])assert.deepEqual(ids(request),want,request)
const sampleDocs=[rule('week','周报'),rule('record','会议录音'),rule('learn','学习路线'),rule('write','改短')]
for(const raw of ['把周报摘要挪到上方','请统计会议录音的文件大小','学习路线是这个项目的名称','从周报里提取这些人名','帮我把这个镜头改短','将周报发给研发组'])assert.deepEqual(ids(raw,sampleDocs),[],raw)
assert.deepEqual(ids('帮我写一份周报发给同事',sampleDocs),['week'])
assert.deepEqual(ids('请设计一份入门路线',sampleDocs),['learn'])
assert.deepEqual(ids('先不要修改文案，只检查事实。',[rule('wording','修改文案，改文案')]),[])
assert.deepEqual(ids('这次别讲大白话',[rule('explain','大白话')]),[])
assert.deepEqual(ids('给翻译功能换成新的按钮'),[])
assert.deepEqual(ids('我在做一个翻译编辑器'),[])
assert.deepEqual(ids('最后几段太长了，请删减一下。'),['mini'])
assert.deepEqual(ids('检查学习路线里失效链接',sampleDocs),[])
const plus=rule('one','写日记',{include:'记下今天的收获',exclude:'写日记，先只列素材'})
const scoped=rule('two','写日记',{project:'学习'})
assert.deepEqual(ids('记下今天的收获。\n这次去了博物馆。',[plus]),['one'])
assert.deepEqual(ids('写日记，先只列素材。\n到了车站。',[plus]),[])
assert.deepEqual(ids('记下今天的收获。',[plus]),['one'])
assert.deepEqual(ids('写日记，先只列素材',[plus]),[])
assert.deepEqual(ids('写日记',[plus,scoped]),['one'])
assert.deepEqual(ids('写日记',[plus,scoped],'auto','学习'),['two','one'])
assert.deepEqual(ids('写日记',[plus,scoped],['two'],'生活'),[])
assert.deepEqual(ids('随便记点',[plus,scoped],['one','two'],'学习'),['one','two'])
assert.deepEqual(ids('随便记点',[plus,{...scoped,style:'exact'}],['one','two'],'学习'),['one'])
assert.deepEqual(ids('讲讲这件事',[rule('a','常用',{text:'只给正文。'}),rule('b','讲讲',{text:'请附修改说明。'})],['a','b']),['a'])
for(const s of ['快递还没到，买家来问了，帮我回买家一句，写清接下来谁跟进。','帮小店写一则打烊通知，24 字以内，别写原因。','对方追问进度，帮我拟一句能直接回复的话。','润色这段自我介绍，保留个人的语气。'])assert(P.fromService(P.plan(s),'[[trim]]\n'+s,'test').title)
assert.throws(()=>P.fromService(P.plan('写个小店通知。'),'[[trim]]\n本店今日提前打烊。','test'))
for(const q of ['点保存偶尔会存出两份，帮我修好，别再发生。','按了一次提交按钮却新增了两条记录，修一下。'])assert.equal(P.plan(q).strategy,'prevent')
assert.notEqual(P.plan('帮我把这份文件另存两份，内容保持一致。').strategy,'prevent')
const diagnostic=P.plan('保存时闪退，现在复现不了了，只查原因，别改代码。')
const readOnly=P.fromService(diagnostic,'请帮我排查这个保存时闪退的原因。现在复现不了，只做排查，别改代码。','qa')
assert(!P.promptText(readOnly).includes('保持原内容不变'))
const weekly=P.plan('把这周的进展发给组里。')
assert.throws(()=>P.fromService(weekly,'请写一段发给组里的开发进展。具体进展和日期我还没发给你，缺什么先问我。','qa'),/假定/)
assert(P.fromService(weekly,'请写一段发给组里的开发进展。如果我还没发给你具体进度，请先确认。','qa').title)
assert.throws(()=>P.fromService(weekly,'请帮我写周报。用我提供的本周进展和排期来写。','qa'),/假定/)
const notSent=P.plan('这周的进展我还没发给你。帮我准备一个周报。')
assert(P.fromService(notSent,'请写一份本周的工作周报。进展我还没发给你，缺少的细节先向我确认。','qa').title)
const customer=[rule('logistics','物流查询'),rule('service','回复买家'),rule('weekly','项目周报')]
assert.deepEqual(ids('买家又催快递还没到，怎么回？',customer).sort(),['logistics','service'])
assert.deepEqual(ids('把本周进展整理好给同事看',customer),['weekly'])
assert.deepEqual(ids('替我检查这周进度页面的加载状态',customer),[])
assert.deepEqual(ids('进展结构，补上排期说明。',[rule('second','排期说明',{modified:500}),rule('first','进展结构',{modified:1})]),['first','second'])
assert.equal(P.fromService(P.plan('给小店写通知，不要写原因。'),'帮我写一条小店通知，不用写原因。','qa').body,'')
console.log('routing • local intent, overrides, scope and prompt checks passed')
// Synthetic requests, reviewed after testing. Regression coverage only.
const examples={
  比较方案:{
    use:["帮我比较方案，看清各自的取舍。", "这两种做法哪个更划算，各自会牺牲什么？", "租服务器和买一台放办公室，长期看哪种划算，有哪些利弊？", "租房还是买一辆房车住，帮我权衡一下两个选项的利弊。", "我纠结要不要换电脑，继续用旧款和买新款分别有什么得失？"],
    skip:["把「比较方案」按钮移到右上角。", "把比较方案那张表里的价格改成灰色。", "把老板发来的比较方案转成 PDF。", "把“哪种更合适”加到问卷题干里。"]
  },
  改短:{
    use:["把这段介绍改短。", "这段介绍太啰嗦了，帮我砍掉一半。", "这份通知字数太多，压到原来的一半。", "第一次发群里的自我介绍有点长，能不能再短一点？", "这篇推文快两千字了，帮我删到八百字左右。"],
    skip:["这段介绍不用改短，只检查事实。", "请把外套袖口改短两厘米。", "把按钮的按压动画改短到 0.2 秒。", "我没有要求改短，标一下哪句重复就好。"]
  },
  翻译:{
    use:["把这句话翻译成英文。", "这句话用英语怎么说？", "这句开场白用日语怎么说？", "把这份商品介绍译成法文。", "这段话要讲给外国同事听，换成英语怎么说？", "翻译这段错误日志，不要给我修复建议。", "用英语怎么说「这次登录失败」？", "把下面的故障复盘翻译成英文。", "会议开场这句话，换成自然的西班牙语。", "会议邀请麻烦出个英文版，地名别动。", "这句俚语放在中文里应该怎么说？"],
    skip:["修复翻译按钮点击没反应的问题。", "翻译界面点击复制就闪退，帮我修复。", "翻译插件为什么打不开？先查原因。", "给翻译弹窗加一个复制选区的开关。", "我在做翻译工具，帮忙诊断一下闪退。", "对比一下这两款翻译软件的价格。", "先别翻译，帮我拆解任务。", "帮我把「翻译」改成「转换语言」。", "不需要翻译成英文，标出原文错别字就行。", "统计一下翻译团队上个月的工时。", "把输入法切换成英文，我要接着写文档。"]
  },
  大白话:{
    use:["这份文件写得太绕了，用大白话讲给我听。", "我看不懂这份文件，帮我用外行也能懂的话讲一遍。", "不用行话，给刚入门的人解释什么是索引。", "这段保险条款太绕，能不能讲得简单点，让我爸妈也听懂？", "请用不懂技术的人也能听懂的方式说说 Docker。"],
    skip:["把「大白话」三个字加上引号。", "帮我设计一个把术语转成大白话的小程序。", "看看文章里的大白话用得多不多。", "为“外行也能听懂”这个栏目想个副标题。"]
  },
  列提纲:{
    use:["读完这份资料帮我列提纲。", "把这堆资料理成一份有层次的大纲。", "帮我列提纲，介绍这次线上事故是怎么处理的。", "先给我搭个文章骨架，分清一级和二级标题。", "先把这篇演讲分成几节，列一份提纲给我。", "我想写一篇讲园艺的文章，正文先放放，先搭好整体框架。"],
    skip:["修复列提纲功能保存失败的问题。", "列提纲入口突然白屏，只排查原因。", "我想做一门教人列提纲的课。", "用户点列提纲后等了半天，查下接口耗时。", "只看现有提纲有没有跑题，先别重写。"]
  },
  复盘:{
    use:["帮我复盘昨天的上线。", "昨天上线没达到预期，帮我捋捋哪一步出了问题，下回怎么避免。", "这次活动没做好，帮我回头看看哪里失误了，下次可以怎么做。", "这次内测效果不好，帮我回顾一下经验教训。", "我们刚做完线下分享，想总结下做得好的和踩过的坑，下回能改什么？"],
    skip:["删掉菜单里的复盘入口。", "项目复盘页有几条数据错位，帮我排查。", "复盘定在明天三点，写条消息提醒大家。", "请把这个项目复盘翻译成日语。"]
  },
  拆解任务:{
    use:["帮我拆解任务，把这个项目拆成可以执行的小步骤。", "这个项目太大，不知道从哪下手，帮我拆成几步。", "把下季度的目标拆成一项项可以打勾的待办。", "把改版这个需求分成几个能单独验收的任务。", "准备搬家太复杂了，帮我列个一步步能执行的待办清单。"],
    skip:["别拆解任务，告诉我这句话有没有歧义。", "解释一下拆解任务是什么意思。", "不必拆解任务，先说目标是否清晰。", "给拆解任务的那个智能体换个图标。"]
  },
  转写稿:{
    use:["把转写稿整理成操作流程。", "把这段语音转出来的文字变成别人可以照做的操作步骤。", "把转写稿整理成步骤，讲清楚怎么解决打印机卡纸。", "根据这段录音的文字版还原一套操作流程。", "录音转出来的逐字稿很乱，帮我整理成培训步骤。", "从这段采访的文字记录里梳理一份新手操作手册。"],
    skip:["给转写稿页面做个搜索框。", "修复转写稿列表保存后不显示的问题。", "转写稿导出功能在升级后崩溃了。", "语音转写稿里的专有名词识别错了，帮我优化识别准确率。", "请只给转写稿文件改名，别动里面的内容。"]
  },
  核查来源:{
    use:["帮我核查来源，看看这些数据可靠吗。", "这些数据出处靠谱吗，能帮我查证一下吗？", "这几个数字有根据吗？帮我找原始出处。", "新闻里说今年翻倍了，能核实下这个说法吗？", "这段引用最早出自谁的哪篇文章，能帮我考证下吗？"],
    skip:["给核查来源这个功能加个快捷键。", "把核查来源这四个字加粗。", "在文章末尾加一句“请自行核查来源”。", "帮我写个用于批量核查来源的浏览器扩展。"]
  },
  改邮件:{
    use:["帮我改邮件，语气委婉些。", "这封信要发给客户，帮我把邮件语气放软一点。", "我写的这封邮件语气有点冲，能写得客气一些吗？", "给老师的这封邮件读起来有点生硬，想请你把措辞改一下。", "帮我调整一下这封回信，跟客户说话别显得在催。"],
    skip:["给改邮件界面加一个返回按钮。", "改邮件地址时一直提示网络错误。", "帮我改邮件签名里的电话号码。", "不需要改邮件，看看收件人地址对不对就行。"]
  },
  学习路线:{
    use:["帮我规划一条学习路线，从零开始学摄影。", "我想从零学摄影，先学什么，接下来练什么？", "给我一套学习路线，想学会排查线上故障。", "我完全没基础，想学陶艺，帮我按先后顺序排一排该学什么。", "自学水彩，从哪里开始练比较合适？", "我想学前端，能按难度从低到高安排一个月的学习计划吗？"],
    skip:["把学习路线页面的滚动卡顿修好。", "学习路线标签页无法保存，排查原因。", "给学习路线配一张插画。", "把这份学习路线转发到读书群。", "检查学习路线里的三处拼写错误。"]
  },
  润色文章:{
    use:["帮我润色文章。", "润色这篇文章", "这篇稿子一读就像是机器写的，能帮我顺一顺吗？", "帮我把这段介绍润一润，别把我的口头禅删掉。", "这篇公众号稿读起来太像 AI 了，改得像我自己说的话。"],
    skip:["帮我设计一个润色文章的插件。", "这篇文章不要润色，列出需要查证的地方就够。", "想做个文章去 AI 味的插件，先给我规划功能。", "先帮我判断这段话有没有 AI 味，别动原文。"]
  },
}
const generic=Object.keys(examples).map(id=>rule(id,id,{category:id==='润色文章'?'polish':'other'}))
let cases=0
for(const [id,{use,skip}] of Object.entries(examples)){
 for(const raw of [...use,...skip]){
  assert.equal(ids(raw,generic).includes(id),use.includes(raw),id+' / '+raw)
  cases++
 }
}
assert.equal(cases,127)
console.log('routing • '+cases+' action and subject cases passed')
const varied=[...methods,rule('plain','大白话'),rule('audio','转写稿'),rule('learn','学习路线'),rule('verify','核查来源'),{...L.example(),id:'polish'}]
for(const [raw,id] of [
  ['在坐公交和骑车之间选一个，帮我权衡通勤成本。','compare'],
  ['通俗一点地讲讲什么叫平行宇宙。','plain'],
  ['把采访内容排成一份主持人能用的提纲。','outline'],
  ['把录屏识别出来的文字整理成操作指引。','audio'],
  ['从入门开始，给我做一个学习计划。','learn'],
  ['核对一下这笔支出的原始数据和出处。','verify'],
  ['我得写一篇关于倒计时的文案，帮我改短。','mini']
])assert(ids(raw,varied).includes(id),raw)
for(const phrase of ['把倒计时改短五秒','修改一下润色文章的快捷键','先检查学习路线中的图片为何打不开','排查一下导出的转写稿为什么乱码','看看转写稿文件损坏是怎么回事'])assert.deepEqual(ids(phrase,varied),[],phrase)
console.log('routing • varied instructions and file operations passed')
const retryPlan=P.plan('润色这篇文章')
for(const [answer,kind,reminder] of [
  ['帮我润色我附上的这篇文章，保留口吻。','source','原样指代'],
  ['帮我润色这篇文章。','thin','有用的编辑要求']
]){
  let issue
  try{P.fromService(retryPlan,answer,'model')}catch(e){issue=e.rejected}
  assert.equal(issue,kind)
  const plain=P.forService(retryPlan),retry=P.forService(retryPlan,false,issue)
  assert.equal(retry.user,plain.user)
  assert(retry.system.includes(reminder)&&!plain.system.includes(reminder))
  assert(!retry.user.includes(answer))
}
console.log('routing • manual retries address unsupported assumptions without resending the bad reply')
