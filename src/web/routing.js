// Local routing is intentionally explainable. A family expands a *generic*
// trigger, never an arbitrary method title or a category. Private examples are
// compared here only. A match never needs a model request.
(function(root){
  'use strict';
  const intent=typeof module!=='undefined'?require('./intent.js'):root.YanwaiIntent;
  const compact=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const key=t=>compact(t).replace(/[，,。.!！?？;；]+$/,'');
  const clean=t=>compact(t).replace(/[“「『‘"][^”」』’"\n]{0,480}[”」』’"]|《[^》]*》|\x60[^\x60]*\x60/g,'◊');
  const negative=/(?:并?没有(?:要求|叫|让|要)|不是要|并不打算|不用|(?<![分别识鉴类特个道告级性区])别|(?<!要)不要|无需|不必|不想|不做|不需要|(?<!能)不能|禁止|拒绝|取消|暂不|先不|跳过|不允许|不要再|并非要|不是让)(?:再|你|帮我|给我|做|进行|去|用|使用|一下|继续|尝试|直接|先|翻|修|更|讲|讲解|说|写|写成|写个|安排|整理|加入|添加|把.{0,10}){0,3}$/;
  const surface=/^(?:的|这个|那个|这项|这[张个块]|那[张个块]|这一|那一|的那个|操作|功能|工具|软件|导出|管理|设置|结果)?(?:页(?:面|签)?|插件|按钮|弹窗|工具|菜单|界面|图标|表格?|入口|列表|窗口|编辑器|转换器|生成器|查看器|播放器|处理器|校对器|团队|人员|部门|公司|行业|岗位|工作室|引擎|机器人|应用|程序|模块|软件|脚本|服务|平台|功能|助手|插件|开关|快捷键|智能体|agent|模型|教程|课程|提示词|工作流|接口|模式|选项|标签|组件|系统|小程序|这[一二三四五六七八九十两几\d]*个?字|这个词|是什么意思|的意思|的课|有什么用|怎么用)/;
  const clothing=/袖[口长子]?|裤(?:腿|子|脚|长)|头发|裙(?:子|摆)|衣服|外套|衣袖|衣长|发型/;
  const families=[
    ['语言转换',/^(?:帮我)?(?:翻译|译成|翻成|翻译成|外语翻译)$/, /(?:用|换成|转成|翻成|改用|改成|写成|译成|变成|翻到|翻译为|换为)(?:地道的?|口语化的?|流利的?|自然的?|标准的?|.{1,9}(?:看|听)[得不]懂的?)?(?:[英中法俄德日韩西葡意泰阿粤][语文]|(?:西班牙|意大利|葡萄牙|阿拉伯|普通|广东|荷兰|韩[国]?|日[本]?|越南|土耳其|印度尼西亚|瑞典)(?:语|文|话))|(?:英语|日语|英文|俄语|法语|德语|法文|中文|韩语)(?:里|中)?(?:该|要|应该)?怎么(?:说|写|讲|表达)|(?:出|要|做|来|给|改|转|换|写)(?:一|另|多|也|个|份|成|篇|版|发|下|套){0,3}(?:英|中|日|法|德|韩|俄)文版|译为/],
    ['对比取舍',/^(?:比较方案|对比方案|方案对比|分析利弊|权衡利弊|方案比较|比较利弊)$/,/(?:哪(?:种|个|条|项|一[种个条项])|哪个方案).{0,10}(?:划算|合适|值得|更好|靠谱|性价比|省钱)|(?:对比|比较|权衡|选择|选型|比较下|各自|分别|各有|取舍|两[款个种条]|选哪).{0,25}(?:优[缺劣]|利弊|代价|取舍|牺牲|得失|怎么选|划算|差别|差异)|(?:怎么选|二选一).{0,16}(?:优缺点|取舍|代价|利弊)|(?:之间|二选一|两种|两个|两条).{0,16}(?:权衡|怎么选|帮我选|选哪个)/],
    ['缩短篇幅',/^(?:改短|精简文字|缩短篇幅|精简文案|压缩篇幅|精简|缩写)$/,/(?:篇幅|字数|文字|文案|介绍|稿子|通知|段落|[前后末首尾第上下].{0,4}[段句行]|这段|这篇|原文|文章|内容|太长|啰嗦|冗长).{0,32}(?:缩[短减]|精简|砍[掉去]?|删[减到至]|减[到半少]|压[缩到成]|短一些|短一点|简短点)|(?:减半|一半|更少|更短)的?(?:字数|篇幅|文字)|(?:砍掉|删掉|压到|压缩至).{0,5}(?:一半|[0-9]+字)/],
    ['通俗讲解',/^(?:大白话|通俗解释|白话|通俗易懂|说人话|通俗地讲)$/,/(?:外行|新手|小白|没基础|孩子|小学生|刚入门|初学者|不懂行|不懂技术|零基础).{0,18}(?:听懂|看懂|能懂|明白|讲[明清]|解释|也懂)|(?:不用行话|别用术语|说简单点|(?:讲|说|解释)(?:得|的)?(?:简单|通俗|浅显|直白)(?:一?点|一?些)|通俗(?:一?点|一?些)|浅显|通俗易懂|讲人话)/],
    ['搭建提纲',/^(?:列提纲|整理提纲|列大纲|写大纲|文章大纲|提纲)$/,/(?:做|列|写|搭|拟|出|拉|整理|理成|排成|编成|形成|变成|给我|生成|规划|梳理).{0,16}(?:大纲|提纲|文章骨架|文章框架|章节结构|标题层级)|(?:演讲|文章|写作|发言|正文|汇报|书稿|小说).{0,22}(?:搭|列|拟|梳理).{0,8}(?:结构|框架|骨架)/],
    ['回顾得失',/^(?:复盘|回顾得失|事后复盘)$/,/(?:上次|这次|昨天|上回|过程|过去|结果|活动|上线|失败|回顾|回头).{0,48}(?:哪里|哪一步|哪[儿里]|哪一个环节|哪里出了|哪里做得|做错|得失|失误|教训).{0,22}(?:下次|下回|改进|更好|避免|吸取|以后)|(?:总结|回顾|梳理).{0,10}(?:经验教训|得失|成功与失败|做得好.{0,16}(?:失误|踩.{0,4}坑|不足|教训|做得不好))/],
    ['拆分工作',/^(?:拆解任务|拆分任务|分解任务|任务拆解|任务分解)$/,/(?:计划|目标|任务|项目|工作|需求|事情|这件事|行动|执行|从哪下手).{0,34}(?:拆|分解|分成|分为).{0,18}(?:步|任务|待办|事项|执行|行动|环节|阶段|清单|里程碑)|(?:列|做|给|整理|拆|排成|安排).{0,10}(?:逐步|一步步|逐项|可以执行|可执行|可操作).{0,10}(?:待办|清单|任务|行动|计划|步骤)/],
    ['整理口述材料',/^(?:口述整理|整理口述|整理录音|转写稿|录音转文字|录音整理)$/,/(?:录音|语音|访谈|采访|口述|音频|录屏|开会|会议).{0,16}(?:文字版|文字记录|转[写录]|(?:转[成出为]|识别|听写).{0,5}文字|文字稿|逐字稿|听写).{0,18}(?:整理|变成|写成|梳理|提取|还原|做成|归纳|转成|总结|提炼)|(?:整理|梳理|还原|归纳|提炼).{0,16}(?:录音|逐字稿|口述稿|听写稿)/],
    ['查证出处',/^(?:核查来源|核实信息|核实来源|事实核查|查证出处|核查事实|核对来源)$/,/(?:数据|报道|说法|消息|信息|出处|数字|论断|引文|谣言|观点|来源|新闻|资料|引用|原话|引语).{0,24}(?:考证|出自|查证|靠谱|可信吗|可靠吗|真假|属实|有根据|有依据|核对|核实|求证|属不属实)|(?:查证|核实|追溯|求证|核对|核查|找[到出]?|考证).{0,12}(?:出处|数据源|消息来源|原始(?:来源|数据|统计|文献)|最早(?:发[布表]|刊登|公[开布])|真伪|可信度|事实)/],
    ['修改邮件',/^(?:改邮件|润色邮件|修改邮件|邮件润色|邮件改写)$/,/(?:邮件|这封信|邮文|回信).{0,26}(?:润色|语气|口气|口吻|客气|委婉|礼貌|礼节|生硬|措辞|改写|改得|更正式|放软)|(?:润色|改写|调整|修改|语气|口吻).{0,8}(?:邮件|这封信|回信)(?!地址|配置)/],
    ['安排学习顺序',/^(?:学习路线|学习路径|制定学习计划|学习计划|入门路线)$/,/(?:从零|新手|自学|学会|入门|没基础|零基础|想学|开始学).{0,36}(?:先学|学习顺序|从哪里开始|从何学起|怎么入门|按.{0,6}顺序|安排.{0,12}学习计划|怎么学|先练|学什么|从哪儿?学起|分阶段|第一步)|先学.{0,12}(?:再学|再练|接下来|然后)|(?:需要|做|给|想要|制定|设计|拟|安排|排个|排一|出).{0,9}(?:学习计划|自学计划|入门路线|学习路径|进阶路线|入门计划)/],
    ['排查问题',/^(?:排查故障|定位原因|排查原因|分析原因|排查bug)$/,/(?:帮我查|查一下|看看|找找|查清|弄清|为什么).{0,18}(?:出错|挂掉|卡住|不响应|崩溃|白屏|闪退|报错|没反应|失效)/],
    ['回应物流问询',/^(?:查询物流|物流查询|查物流|物流回复|包裹查询|物流进度|快递咨询|查包裹|查快递)$/,/(?:物流|快递|包裹|货物|订单|发货).{0,16}(?:没到|还没收到|没收到|到哪|到货|到达|没动|停了|没更新|催|什么时候|查进度)|(?:买家|顾客|客户|客人|查查|查下|查一下).{0,12}(?:物流|快递|包裹|到货|发货)/],
    ['回复客户',/^(?:回复买家|回复客户|客户回信|回复顾客|客服回复|回客户|答复买家)$/,/(?:买家|顾客|客户|客人|用户).{0,25}(?:怎么回|回(?:复|应|一句|一下|信|他|她|人家|对方)|答复|答[他她]|解释一下|安抚|写个回复)|(?:给|向|回复|回|答复|安抚|回应).{0,7}(?:买家|顾客|客户|客人).{0,12}(?:回|答复|解释|说|发|写|发消息)/],
    ['周进展汇报',/^(?:周报|项目周报|写周报|每周报告|写项目周报|整理周报|周报总结|工作周报)$/,/(?:这周|本周|上周|一周|每周|这星期|这个星期).{0,22}(?:开发情况|团队|工作|项目|任务|进度|进展|进展情况|做了什么|完成了什么).{0,22}(?:同步|汇报|发给|写成|总结|整理|反馈|发群|告诉)|(?:总结|汇报|整理|同步|说说|复述).{0,12}(?:这周|本周|上周|一周|每周|这星期).{0,10}(?:进度|工作|开发|完成|项目|进展|做的事)/],
    ['校对文字',/^(?:校对|检查错别字|改错字)$/,/(?:找|挑|改|看看|纠正|查|标出).{0,15}(?:错字|错别字|错别的字|错用的标点|拼写错误)/]
  ];
  // learning.triggerPhrases reuses an array until its cue text changes.
  // Compile generic intent memberships once, outside the keystroke loop.
  const compiled=new WeakMap();
  function familyFor(keys){
    const prior=compiled.get(keys);if(prior)return prior;
    const value=families.filter(([,rx])=>keys.some(([,t])=>rx.test(t)));
    compiled.set(keys,value);return value;
  }
  // Only the action is relevant in "translate this postmortem". Preserve
  // coordinated actions such as "复盘后再翻译" and separate clauses.
  const sourceNoun='(?:故障|项目|事故|产品|运营|活动|会议|开发|团队|问题|工作|营销|上周|本周|年度|昨日|季度)?(?:复盘|周报|转写稿|学习路线|学习计划|提纲|会议纪要|总结|报告|对比方案|比较方案|翻译稿)(?:材料|文章|文档|内容|正文|记录|报告|原文|稿|表)?';
  const objectBefore=new RegExp('(?:把|将|用|这[份段篇封个张]|以下|下面|上面|这次)(?:[一二两三四五六七八九十0-9份段篇封个张的下]+|下面的?|以上的?)?'+sourceNoun+'(?=(?:翻译|译成|译为|翻成|改写成|缩短|润色|改短|转成|改成|换成|写成|用.{1,7}怎么说))','g');
  const objectAfter=new RegExp('((?:翻译|润色|改写|精简|改短|缩短|校对|检查错别字)(?:一下|下)?(?:这|那|一|以下的?|下面的?|上面的?)?[份段篇封个张]?)'+sourceNoun+'(?=[,，。;；!?！？]|$|里|中|的|并|为|成|到)','g');
  // Recognize when a phrase is the object of a UI action, file operation,
  // schedule or discussion. These guards also apply to user-defined triggers.
  const operator=/(?:点击|双击|点开|点了?|按下|选择|启用|停用|勾选|打开|关闭|切换到|单击|选中)(?:一下|这个|那个|页面的?)?$/;
  const fileAction=/^(?:(?:的|这份|那个|原|这|文档|文件|附件){0,3}(?:转发|另存|重命名|改名|改个名|下载|上传|拷贝|复制到|移动到|转成(?:pdf|word|excel|图片|文档|表格|markdown)|导出|发到|发给|归档|加密|备份|打印|设为|存到)|(?:定在|改到|改在|推迟到|延后到|安排在|提前到|取消了|安排到)|(?:用得|出现了?|这个词|的?含义|指的是))/;
  const materialPart=/^(?:里的?|中的?|上的?|内的?|的)?(?:第.{1,3}[章节段行页]|标题|小节|段落|栏位|文本框|小标题|章节|目录|配图|封面|插图|正文|附录|脚注|尾注|小结|摘要|报告|文档|表格|记录|这一段|这张表)?(?:移[动至到]|挪[动至到]|置顶|置底|删掉|删除|收起|折叠|隐藏|展开|转发|发[给至到]|寄给|传给|打印|上传|备份|重命名|下载|加粗|改名|设为|替换为|替换成|改成红色|排在|调到|改为第|提取.{0,12}(?:书名|人名|地名|网址|页码|链接|号码|日期))/;
  const metadata=/^(?:里的?|中的?|上的?|内的?|的)?(?:.{0,10})(?:字数|行数|页数|文件大小|修改时间|总数|出现次数|占比|个数|作者是谁|(?:死|失效|跳转|错误)?链接|网址|url|图片(?:大小|.{0,9}(?:不显示|打不开|无法加载|失效|丢失))|阅读量)/;
  const mention=(left,right,bare,phrase)=>{
    // "写周报发给同事" is two tasks, "把周报发给同事" just one.
    const making=/(?:制作|撰写|拟|写|编写|准备|完成|整理|生成|起草|总结|做|梳理)(?:成|个|一|封|段|份|篇|好|则|张|本|下|本周|上周|这周|这个|新的|今日|一下|的){0,5}$/.test(left);
    if(!making&&materialPart.test(right))return true;
    // In a failed file operation the named document is the object, even
    // when the failure is stated after its title.
    if(!making&&/(?:导出|打印|备份|导入|打开|编辑|文件|下载|保存|载入|上传|排查|定位|查看|看看).{0,12}$/.test(left)
      &&/^.{0,18}(?:乱码|损坏|打不开|无法打开|失败|闪退|不显示|报错|出错|卡住|丢失|没反应)/.test(right))return true;
    if(/^(?:改成|改为|换成|设置成|设为|变成|改一下|改下).{0,12}(?:按钮|图标|图片|字体|字号|链接|颜色|形状|大小|底色|背景|样式|位置|布局)/.test(right))return true;
    if(/(?:看|计算|检查|统计|估计|数|核对|测|分析|查|列出|找出|标出|提取|查询|看看|确认).{0,14}$/.test(left)&&metadata.test(right))return true;
    if(/^(?:是|叫|作为|用作|当作)(?:.{0,10})(?:名字|名称|书名|标题|栏目|人名|店名|项目名|方向键|按键|快捷键|文件名|按钮|命令|选项)/.test(right))return true;
    if(negative.test(left)||surface.test(right))return true;
    if(operator.test(left)&&/^(?:后|时|就|的|会|没|无|以后|之后|失败|出错|卡|提示|完成|成功|$)/.test(right))return true;
    if(!making&&fileAction.test(right))return true;
    if(/(?:备份|移动|存档|另存|导出|下载|上传|转发|拷贝|打印|重命名)(?:这份|该|这个|一下|那份|刚才的|昨天的|上次的|本次的)?$/.test(left)
      &&/^(?:文档|文件|附件|到|发给|至|一份|一遍|的(?:副本|附件)|$)/.test(right))return true;
    if(/^(?:的|中|里|上|内){1,3}(?:.{0,18})(?:识别错|用得|用法|拼写|改名|缺字|错字|错别字|标点|字体|颜色|字号|下划线|签名|地址|页码|编号|格式|价格|按钮|接口|改成灰色)/.test(right))return true;
    if(/(?:开发|设计|制作|测试|编写|写[个款]|做[个款]|优化|创建|教人|推荐|安装|调试|搭建).{0,20}$/.test(left)&&/^.{0,12}(?:脚本|工具|插件|功能|教程|课程|模板|模块|智能体|扩展|扩充程序|快捷指令|软件|工作流|程序|网页|应用|助手)/.test(right))return true;
    if(/^(?:改短|缩短)$/.test(bare)&&(clothing.test(phrase)||/(?:时长|动画|延迟|等待|倒计时|计时器|时间|速度|秒钟?|分钟|米|尺寸|宽度|长度|毫秒|距离|间隔|周期|视频|音频|剪辑|剪片|镜头|影片|片头|片尾|字幕时间|黑场|停留|过渡|进度条)/.test(phrase)&&!/(?:文章|文字|句子|稿子|篇幅|文案|简介|介绍|说明|字数)/.test(phrase)))return true;
    if(/^(?:改邮件|修改邮件|邮件)$/.test(bare)&&/^(?:地址|账号|密码|配置|签名|设置|服务器|字体|列表|提醒|通知|绑定|域名)/.test(right))return true;
    if(/(?:给|在|为|把|对|将|关于)$/.test(left)&&/^(?:那张|这张|的)?(?:配[一张个幅]|加[一个上两]|做[一张个幅]|换[一张个幅]|加粗|设为|画[一张幅]|换色|移到|上移|下移|挪到)/.test(right))return true;
    return /^(?:讲解|解释|介绍|学习)?(?:一下)?(?:什么是|什么叫|怎么用|如何使用)$/.test(left);
  };
  const context=raw=>{
    const input=clean(raw).replace(objectBefore,'◊').replace(objectAfter,'$1◊');
    const clauses=input.split(/[,，。;；!?！？\n]/);
    const safe=clauses.map(t=>t.replace(/(?<!要)(?:不用(?!行话)|(?<![分别识鉴类特个道告级性区])别(?!用术语)|不要|不必|禁止|不需要|跳过|无需|先不|暂不|没有要求)(?:再|给我|帮我|先|你|做|进行|继续|尝试)*[^,，。;；!?！？]{0,14}/g,' ')).join('，');
    const hits=new Set();
    for(const f of families){
      const match=f[2].exec(safe);
      if(!match||mention(safe.slice(0,match.index),safe.slice(match.index+match[0].length),match[0],safe))continue;
      if(/(?:设计|做|创建|写|开发|制作|教人|推荐|比较|对比).{0,18}$/.test(safe.slice(0,match.index))&&/^.{0,6}(?:插件|软件|工具|课程|教程|脚本|小程序)/.test(safe.slice(match.index+match[0].length)))continue;
      if(f[0]==='语言转换'&&/(?:系统|界面|默认|软件|工具|显示|按键|设置|选项|应用)语言|语言设置|语音包|输入法|键盘布局|切换(?:成|为|到)|切换语言/.test(safe))continue;
      if(f[0]==='修改邮件'&&/邮件(?:地址|服务器|配置|密码|账号|签名)/.test(safe))continue;
      hits.add(f);
    }
    return {input,identity:key(raw.split('\n')[0]),hits,parts:clauses.map(part=>[part,part.replace(/这篇|这份|这段|这次|下面的?|这部分|一下子?|一篇|这封|给我|帮我|下列|一下|这个|里面的/g,'')])};
  };
  function literal(ctx,token,bare=compact(token)){
    // Keep punctuation between clauses. Joining "别" to an unrelated clause
    // would disable a valid second intent. Remove polite filler only for retry.
    for(const [part,simple] of ctx.parts){
      for(let entry=0;entry<2;entry++){
        if(entry&&simple===part)break;
        const phrase=entry?simple:part;
        let pos=phrase.indexOf(bare);
        while(pos>=0){
          const left=phrase.slice(0,pos),right=phrase.slice(pos+bare.length);
          if(!mention(left,right,bare,phrase))return phrase===part?76:70;
          pos=phrase.indexOf(bare,pos+bare.length);
        }
      }
    }
    return 0;
  }
  const examples=new WeakMap();
  function correction(ctx,m){
    if(!m.exclude&&!m.include)return 0;
    let cache=examples.get(m);
    if(!cache||cache.exclude!==m.exclude||cache.include!==m.include||cache.related!==m.related){
      const index=value=>new Set((value||'').split('\n').map(key).filter(Boolean));
      const no=index(m.exclude),yes=index(m.include),families=new Map();
      for(const line of (m.related||'').split('\n').filter(Boolean)){
        const k=key(line),scope=intent.kind(line);
        if(scope&&(no.has(k)||yes.has(k)))families.set(scope,no.has(k)?-2:2);
      }
      cache={exclude:m.exclude,include:m.include,related:m.related,no,yes,families};
      examples.set(m,cache);
    }
    if(cache.no.has(ctx.identity))return -1;
    if(cache.yes.has(ctx.identity))return 1;
    if(!cache.families.size||m.style!=='blend'||m.fixed?.trim())return 0;
    ctx.kind??=intent.kind(ctx.identity);
    return cache.families.get(ctx.kind)||0;
  }
  function alias(ctx,keys){
    if(!ctx.hits.size)return '';
    return familyFor(keys).find(f=>ctx.hits.has(f))?.[0]||'';
  }
  // For model-assisted selection, an absent trigger is fine. A trigger
  // present only in a negation or a UI/file operation is negative evidence.
  function mentionedOnly(ctx,labels){
    const keys=labels.map(w=>[w,compact(w)]).filter(([,k])=>k.length>=2);
    if(!keys.some(([,word])=>ctx.input.includes(word)))return false;
    return !keys.some(([label,word])=>literal(ctx,label,word))&&!alias(ctx,keys);
  }
  const api={context,literal,alias,correction,key,compact,mentionedOnly,constraints:intent.constraints};
  root.YanwaiRouting=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
