// Local, deliberately conservative task classes for opt-in example matching.
// Only the instruction is examined. Quotations, actions on a feature with a
// matching name, and weak matches should not turn into user preferences.
(function(root){
  'use strict';
  const clean=s=>String(s||'').normalize('NFKC').toLowerCase()
    .replace(/“[^”]*”|「[^」]*」|《[^》]*》|"[^"]*"|\x60[^\x60]*\x60|https?:\/\/[^\s]+/gu,'◇')
    .replace(/\s+/g,'');
  // A-not-A questions contain the same characters as a prohibition.
  // Use only for scope checks. Never mutate the actual prompt or quote.
  const constraints=s=>String(s||'').replace(/(要|能|需|该|改|动|写|删|修|发|保留|修改|修复)不\1/g,'$1')
    .replace(/(?:别|不|不要|不能|不应)只(?=看|查|修|分析|找|排查|改|给)/g,'也');
  // Resolve the user's scope before selecting a method or adding repair
  // criteria. “别直接修” and “别只修一个入口” ask for opposite things.
  const defersRepair=s=>/(?:别|不要|不用|不必|不许|无需|禁止|暂时不|暂不|先不|不能|不得)(?:直接|立刻|马上|急着|着急|动手|实际|去){0,2}(?:修(?:复|好|掉|理|正|改)?(?!饰|图|辞|养|课)|动手|动(?:源)?代码)/.test(constraints(s));
  function repairChoice(raw){
    const s=clean(raw);
    return /(?:闪退|崩溃|白屏|卡死|bug|故障|报错|错误|问题|缺陷)/.test(s)&&
      /(?:要不要|该不该|需不需要|是否(?:值得|应该|需要|有必要)|有没有必要|值不值得|值得)(?:现在|先|优先|马上|花时间|去|立刻|尽快|再){0,3}修(?!改|饰|图|辞|养|课)/.test(s);
  }
  const choices=/要不要|该不该|该继续|该不该继续|值不值|值得|有必要|有没有必要|有没必要|有.{0,18}的必要吗|还有没有.{0,12}必要|需要继续|不值得|是否|还是|有意义吗|继续.{0,15}吗|还做不做|要继续|该停|要停|有前途吗/;
  const investment=/继续|接着|再.{0,5}加.{0,6}功能|增加功能|加新功能|投入|投时间|花时间|投精力|往下做|做下去|维护下去|砍掉|停掉|停下|现在这版|到此为止|搁置|再做|放弃|做不做|要停|做这个|上线|开发|做吗|值得做|做还是不做|迭代/;
  const meta=/(?:提示词|按钮|快捷键|菜单|开关|词语|这个词|这句话|这个选项|功能入口|输入框|是什么意思|怎么用)/;
  const quoteTask=/(?:翻译|译成|翻成|改成.{0,3}[英法德日]文|怎么说|改写(?:这句|这段)|润色|(?:拟|写|起草|想).{0,10}(?:公告|周报|名字|名称|版本名|标题|文案|邮件|新闻|推文|发言稿|提示词|教程|脚本|文章|台词|故事|小说|通知)|写个.{0,20}提示词)/;
  const noDecision=/(?:已(?:经)?|我(?:打算|决定)|既然).{0,4}(?:决定|继续|停下|停了|停掉|搁置)|(?:不必|不用|别|不需要|停止|无需|不要)(?:再|帮我|讨论|判断|分析|考虑|评估|决定|问|想|去|纠结){1,4}.{0,18}(?:值得|该不该|继续|要不要|项目|停掉)|(?:是否|要不要|值不值|值得).{0,8}(?:购买|买|续费|付费|下载|安装|选购|订阅|升级到|使用|继续用)|(?:开发|制作|实现|写).{0,15}(?:判断|评估|分析).{0,18}(?:工具|组件|代码|插件|程序|软件|网站)/;
  function decision(raw){
    const s=clean(raw).split(/(?:原文|资料|素材|文案内容|文章如下)[:：]/)[0];
    if(!choices.test(s)||!investment.test(s)||meta.test(s)||quoteTask.test(s)||noDecision.test(s))return false;
    const subject=/项目|产品|应用|软件|插件|工具|功能|平台|网站|小程序|系统|组件|仓库|模块|程序|版本|开发|迭代|app\b|项目组/;
    return subject.test(s)||/(?:投入|投时间|做下去|继续做|往下做|接着做|接着投入|再做).{0,24}(?:停|放弃|搁置|到此|到这|不做|保持现状)|(?:值不值|值得|必要).{0,10}(?:继续|接着).{0,6}(?:投入|做|维护)/.test(s);
  }
  const fault=/闪退|异常退出|崩溃|卡死|白屏|bug|故障|报错|出错|打不开|失效|丢失|没反应/;
  const diagnose=/排查|定位|只看|原因|分析|为(?:什么|啥)|找出|不改|先别修|别(?:动|改)|复现不|无法复现|不动代码|不要修|只查/;
  const translation=/(?:翻(?:译)?成|译(?:成|为)|翻译为|用|换成|改成|说|写成)(?:地道的?|口语化的?|自然的?)?(英语|英文|中文|日语|日文|法语|法文|德语|德文|西班牙语|韩语|韩文|俄文|俄语)/;
  const bare=s=>s.replace(/^(?:好的|好|请你|请|帮我|帮忙|麻烦你?|给我|我想要?|想请你|你帮我|帮我把|你|能不能|可以|把|将)+/,'').replace(/(?:这个|这篇|这一?[份封页段张批堆个篇些次]|下面的?|以下的?|一下|一点|一些|先|一遍|帮我|给我|请你|麻烦|[吧吗呀啊呢]|[,。.!?;:、])/g,'');
  const misc=[
    ['整理',/整理|梳理|归整|理一理|理清/],['起草',/起草|撰写|写一份|写一篇|拟一份|写/],
    ['总结',/总结|概括|归纳|提炼/],['比较',/对比|比较/],['核查',/核查|核对|检查/],
    ['优化',/优化|改进|改善/],['解释',/解释|讲解|讲清/]
  ];
  function kind(raw){
    const s=clean(String(raw||'').split('\n')[0]).slice(0,420);
    if(!s)return '';
    if(decision(s))return '项目去留';
    if(fault.test(s)&&!quoteTask.test(s)&&!/(?:写|设计|开发|做).{0,10}(?:修复|检测).{0,12}(?:脚本|插件|工具|提示词|系统)/.test(s)){
      if(defersRepair(s))return '故障排查';
      if(repairChoice(s))return '';
      if(diagnose.test(s))return '故障排查';
      if(/修复|修好|修一下|解决|根治|修掉|修正|优化/.test(s))return '故障修复';
      return '';
    }
    if(/(?:解释|学习|什么是|介绍|如何使用|怎么用|讲解|统计|打开|按下|点击|关闭|改名|开发|设计|实现|操作|添加).{0,22}(?:功能|按钮|菜单|软件|脚本|模板|插件|方法|提示词|工具|编辑器|如何|什么意思)|(?:打开|转发|打印|导出|删除|备份|复制|重命名|下载|保存|查看).{0,14}(?:稿件|文档|文件|报告|纪要|周报|文章)|(?:什么意思|是什么意思|几个字|的字数|按钮|快捷键|页面图标|菜单项|教程|的入口|提示词|插件|工具栏|设置页)/.test(s))return '';
    if(/(?:不要|别|先不|无需|不用|不需要|不必|不想|只查|只找|仅查|只改|只检查|仅改|禁止).{0,7}(?:润色|翻译|译成|对比|整理|改写|排版|改稿|去ai味|美化|优化|复盘|修复|调整|修改|写周报|解释|校对|检查|总结|复述|改动|错别字|错字)/.test(s))return '';
    const lang=translation.exec(s)?.[1];
    if(lang&&/翻译|翻成|译成|译为|怎么(?:说|写|表达)|英文版|英语版/.test(s)&&!/语言设置|输入法|切换语言|显示语言/.test(s)){
      return '译成'+lang.replace(/^([英日韩法德俄])文$/,'$1语');
    }
    if(/翻译|翻成|译成|译为/.test(s))return '';
    if(/(?:写|做|制作|创建|开发|改|设计).{0,24}(?:教程|模板|工具|脚本|平台|编辑器|系统|生成器)/.test(s))return '';
    if(/(?:界面|页面|这页|这屏|首页|布局|排版|ui|视觉|设计稿|网页)/.test(s)&&/优化|美化|精致|高级|廉价|丑|好看|清爽|改善|重新设计|重做|改好|改进|改得|改一下|调整|改版|杂乱|太乱|重新排/.test(s)&&!/翻译|正文|文案|文风|性能|启动|慢|加速|加载|打不开|渲染|卡顿|代码|速度|错字|数据|标题|间距|对齐|为什么|分析|评审|检查|先别|只看|不要改|不改/.test(s))return '界面优化';
    if(/卡顿|耗时|速度|性能|加载太慢|启动慢/.test(s)&&/加快|优化|提速|减少|改善|加速|快一点|缩短/.test(s)&&!/原因|只查|排查/.test(s))return '性能优化';
    if(/配音|旁白|音色|朗读/.test(s)&&/生硬|卡壳|机械|机器|僵硬|统一|不同|不一致|自然|顺口|改善|优化|问题/.test(s))return '口播调整';
    if(/(?:写|整理|生成|起草|出|做|拟|给我).{0,12}周报|(?:本周|这周|这一周|一周).{0,16}(?:工作|进展|开发|项目).{0,22}(?:同步|汇报|发给|列清|写给|写成|整理)|周报.{0,14}(?:帮我写|整理成|生成)/.test(s)&&!/润色|提取|回顾|检查|样式|统计|封面|校对/.test(s))return '周报撰写';
    if(/(?:整理|写成|梳理|生成|总结).{0,16}(?:会议纪要|会议记录|开会内容)|(?:会议纪要|会议记录|开会内容).{0,16}(?:整理|总结|梳理)/.test(s))return '会议纪要';
    if(/(?:核查|核实|查证|验证).{0,10}(?:报道|原话|数字|真伪|数据|真假|出处|来源|说法|结论|引用|事实)|(?:数字|说法|报道|数据|引用|统计|这句话).{0,18}(?:可靠吗|查证|是不是真的|靠不靠谱|有依据吗|属实|可信吗|可信度|是否真实)/.test(s))return '事实核查';
    if(/(?:润色|润一润|改顺|去掉?ai味|降ai味|太像ai|像机器写|重写|写得自然)/.test(s)&&/文章|口吻|稿|原文|文字|文案|这段|这篇|文风|表达|语气/.test(s)&&!/只(?:改|查|找)|仅(?:改|查)|不改原文|检查|评估|如何润色|怎么润色|为什么|是什么|讲解|标题|短视频/.test(s))return '文章润色';
    if(/(?:刚入门|刚开始学|没学过|没基础|初学者|零基础|小白|外行|新手|通俗|大白话|孩子|小学生)/.test(s)&&/讲|说清|说人话|解释|看懂|听懂|怎么回事|原理/.test(s)&&!/学习计划|课程表|课程大纲|路线|拟定|教学大纲|学习顺序/.test(s))return '入门讲解';
    if(/(?:给|发|回|回复|拟|写|起草).{0,16}(?:邮件|回信)|(?:回|回复|答复).{0,10}(?:客户|买家|顾客)/.test(s)&&!/邮件地址|收件箱|邮箱|签名|附件|格式/.test(s))return '邮件回复';
    if(/(?:对比|比较|权衡).{0,18}(?:方案|办法|选择|利弊|优缺点|代价)|(?:这两|几个|不同).{0,12}(?:哪[个种]|怎么选|各有.{0,6}利弊)/.test(s))return '方案比较';
    if(/(?:想|给|有|找|提供).{0,14}(?:创意|想法|点子|灵感|思路)|头脑风暴/.test(s))return '创意构思';
    // For other domains require both a known action and the same short
    // subject. Polite filler and word order ("整理工单"/"把工单梳理") can vary.
    if(/◇|不|别|先|只|,|。|[0-9]|[a-z]|为什么|哪|是|怎么|如何|还要|同时/.test(s))return '';
    const q=bare(s);
    for(const [verb,re] of misc){
      const action=q.match(re);
      if(!action||action.index!==0&&action.index+action[0].length!==q.length)continue;
      const subject=q.replace(re,'').replace(/^(?:一份|一篇|一个)/,'');
      if(/^[\p{Script=Han}]{2,14}$/u.test(subject)&&!/^(?:内容|东西|事情|任务|一下|这个|那个|问题|材料|文字|工作|项目)$/.test(subject))return verb+subject;
    }
    return '';
  }
  const points={
    '项目去留':/决策|选择|比较|利弊|对比方案|取舍|权衡|唱反调|质疑假设|事前验尸|机会成本|投入产出|可行性|评估价值|停止条件|复核立项|去留|不迎合/,
    '方案比较':/决策|比较|利弊|对比方案|选型|权衡|优缺点/,
    '界面优化':/ui|界面|页面|布局|易用|设计规范|视觉层级|交互|排版|留白/,
    '故障修复':/修复|修好|回归用例|复发|修bug|改bug/,'故障排查':/排查|故障追踪|定位原因|最早分歧|查找原因|复现不了|诊断/,
    '口播调整':/口播|配音|音色|朗读|旁白/,'文章润色':/润色|文风|改稿|去ai味|写作风格|自然表达|个人口吻|改文案/,
    '周报撰写':/周报|周进展|进展汇报|开发进度/,'会议纪要':/纪要|会议记录|会议结论/,
    '事实核查':/核查|核实|数字来源|查证|查出处|核验|可信度|验证事实/,'性能优化':/性能|加速|提速|速度|耗时|卡顿/,
    '入门讲解':/通俗|入门讲|大白话|费曼|讲解|学习问答|解释概念|浅显易懂/,
    '邮件回复':/回复客户|回信|邮件|客服回复/,'创意构思':/创意|头脑风暴|点子|灵感|想法/
  };
  function affinity(k,meta){
    if(!k)return 0;
    if(k==='项目去留'&&/决策|利弊|权衡|比较方案|对比方案|去留|取舍|投入产出/.test(meta))return 8;
    if(k.startsWith('译成')&&/翻译|译成|中译|英译/.test(meta))return 5;
    return points[k]?.test(meta)?5:0;
  }
  // A clear, narrow operation can be left as-is. An underspecified
  // creative or analytical task still needs a useful editing decision.
  function needsDetail(raw){
    const s=clean(String(raw).split('\n')[0]);
    if(decision(s))return true;
    if(s.length>48||/保留|不要|别动|不动|不能|原样|不变|仅|只(?:改|用|给|返回|输出)|\d|[“「◇]/.test(s))return false;
    return /优化|改进|改善|改好|好看|做得|更好|创意|想法|想.{0,5}点子|润色|分析|总结|整理|梳理|规划|策划|评价|比较|设计|文案|判断|检查|帮我看看|解释|给.{0,4}建议|(?:起草|写|回|答复|拟).{0,15}(?:邮件|信|通知|公告|客户|买家)/.test(s);
  }
  // Canonicalize common conversational wrappers without discarding short,
  // meaningful edits ("去重", "按天", "保密") or numerical requirements.
  function substance(text){
    return bare(clean(text)).replace(/(?:帮忙|针对|对这|给这|想要|我想|我希望|希望|先来|请|把|将|进行|作出|一[次种个份篇]|这[批个段篇]|一下|稍微|仔细|详细|认真|全面|深入|更为|更加|有效地|更好地|适当地|适当|务必|能否|给出|得|了|的)/g,'')
      .replace(/(?:改成|做成|改|变|变成|做)?(?:更|再)?(?:好看|好|美观|漂亮|优秀|合理|清晰|专业|出色)(?:点|些)?/g,'')
      .replace(/^(?:对|为|基于|就)/,'').replace(/(?:梳理|整理|归整)/g,'整理')
      .replace(/(?:改进|优化|完善|改善|提升|改)/g,'改')
      .replace(/(?:概括|总结|归纳)/g,'总结').replace(/文字|文本/g,'话')
      .replace(/(?:看看|分析|看下)/g,'分析').replace(/(?:哪种|哪个)/g,'哪')
      .replace(/(?:更|最)?合适/g,'合适').replace(/^(?:写个|写一)/,'写');
  }
  // A reply may repeat the task and add a whole sentence that only
  // repeats the desired quality or count. Require every substantive part
  // to be present in the source before discarding such a reply.
  function repeatsGoal(raw,text){
    if(raw.length>280||text.length>460)return false;
    const source=clean(raw);
    const again=/^(?:只|仅)?(?:给我?|要|需要|输出|返回|提供)([一二两三四五六七八九十0-9]+[条个份封组篇种套项段张])(?:就行|即可|就好|就够了)?$/;
    const simplify=value=>substance(value
      .replace(/(?:做得|改得)?(?:更|更加)?(?:好用|完善|自然流畅|通顺|顺畅|有条理)(?=些|一些|一点|[、,。!]|$)/g,'')
      .replace(/修改/g,'改'))
      .replace(/^(?:让|使)(?:它们?|其)?/,'')
      .replace(/(?:读起来|看起来|听起来)$/,'')
      .replace(/^(?:想|起|取|拟|给|写)(?=版本名|名字|名称|标题|建议|[一二三四五六七八九十两\d]+条)/,'')
      .replace(/^给(?:现在|当前)?(?:项目|版本|应用|软件)?(?:起|取|想|拟)(?=版本名|名字|名称|标题)/,'')
      .replace(/^整理下(?!文|面)/,'整理');
    const orig=simplify(source);
    const clauses=clean(text).split(/[,。!?;:\n]+/).filter(Boolean);
    if(!clauses.length)return false;
    let hasMatch=false;
    for(const clause of clauses){
      const count=clause.match(again)?.[1];
      if(count&&source.includes(count))continue;
      if(/检查|核查|审查|排查/.test(source)&&/^(?:看看?|检查|确认|查查|查一下)(?:是否有|有没有|有无)(?:什么)?问题$/.test(clause))continue;
      const q=simplify(clause);
      if(!q)continue;
      if(/总结|概括|归纳/.test(source)&&/^总结(?:它|其)?(?:主要内容|大意|要点)$/.test(q))continue;
      const verb=q.match(/^(整理|总结|检查|润色|改|分析|翻译|阅读)|(?:整理|总结|检查|润色|改|分析|翻译)$/)?.[0];
      const subject=verb?q.replace(verb,''):'';
      if(!orig.includes(q)&&!(subject&&orig.includes(subject)&&(orig.includes(verb)||verb==='阅读'&&orig.includes('总结'))))return false;
      hasMatch=true;
    }
    return hasMatch;
  }
  // Compare the parts left after removing the two alternatives and
  // conversational wrappers. Do not prescribe a list of acceptable criteria.
  function decisionDetail(raw,text){
    const strip=s=>bare(clean(s))
      .replace(/(?:有没有必要|有没必要|还有|有必要|是否|再不再|是要|要不要|还要|该不该|应不应该|继续不继续|值不值得|值不值|不值得|值得|维持原状|保持原状|保持现状|维持现状|追加投入|继续投入|投入时间|投入精力|时间和精力|时间|花时间|接着|继续|就这样|这个版本|当前版本|现有版本|现在这版|这个阶段|目前这版|现在|目前|下去|到此为止|到这儿为止|就此为止|停在这[里儿版]|停一下|停下来|先暂停|暂停|停止|停下|不再|搁置|放弃|还是|到底|发掘|往下|添加|增加|加新|加功能|做|开发|投入|迭代|需要|应该|选择|考虑|情况|决定|评估|分析|给出|判断|结论|请给|建议|意见|说明|观点|明确|你觉得|你认为|好好|你看|全面|认真|看看|告诉我|究竟|可以|合适|比较好|是|要|再|的|了|你|该|就|不|还|过|这|或|更|而|我|给|让|帮|先|请|将|把|为|？|，|：)/g,'');
    const a=strip(raw),b=strip(text);
    let fresh=0;
    for(let i=1;i<b.length;i++)if(!a.includes(b.slice(i-1,i+1)))fresh++;
    return fresh>=4||fresh>0&&/收益|取舍|风险|代价|成本|证据|回报|条件|频率|预算|工时|得失|用处|利弊/.test(b);
  }
  // A phrasing change alone is not an improvement. Check the actual model
  // text before the preservation layer can append a missing source clause.
  function lowGain(raw,text){
    if(!raw||!text||raw.length>1400)return false;
    const a=substance(raw),b=substance(text);
    if(a===b||a.replace(/改/g,'')===b.replace(/改/g,''))return true;
    const actionLast=s=>s.replace(/^(分析|总结|整理|判断|润色|改|处理|写|审查|检查|评估|翻译|解释|设计|调整|比较|核对)(.{1,26})$/,'$2$1');
    if(actionLast(a)===b||a===actionLast(b))return true;
    if(decision(raw)&&!decisionDetail(raw,text))return true;
    if(repeatsGoal(raw,text))return true;
    if(a.length<5||b.length>a.length+10)return false;
    // New words at the end can be an entire missing condition.
    if(b.includes(a)&&b.length>a.length+1)return false;
    const missing=(x,y)=>{
      let n=0;
      for(let i=1;i<x.length;i++)if(!y.includes(x.slice(i-1,i+1)))n++;
      return n;
    };
    return missing(b,a)<=2&&missing(a,b)<=Math.max(3,Math.floor(a.length*.22));
  }
  // A possible risk can be useful. A newly asserted state, report, or
  // choice made on behalf of the user is not evidence from the task.
  function assumed(raw,text){
    const s=clean(raw);
    const concrete=clean(text).split(/[。!?\n]/).filter(t=>!/(?:如果|假如|一旦|是否|可能|有无|有没有|若|要是|当.{1,9}时)/.test(t));
    if(!/(?:用户|我|客户|大家|读者).{0,4}(?:反馈|反映|发现|提到|抱怨|投诉|认为|验证过)/.test(s)&&
        concrete.some(t=>/(?:已有|有些|很多|有|收到)?(?:用户|客户|大家|读者)(?:已经|都|普遍|一直|常常|经常|曾经)?(?:反馈说|反馈称|反映|抱怨|投诉|提到|认为)/.test(t)))return true;
    if(/按钮|间距|布局|控件|标题|页面|字体|字号|留白/.test(s)){
      const state=/(?:挨得|靠得|挤得|间距|位置|离.{0,10}|留白|按钮|字号|字体|布局|页面)(?:显得|有点|看着|看起来|现在|目前|偏|太|过于|比较|很|不够|过){0,3}(?:小|大|窄|拥挤|近|挤|松散|紧密|密集|乱|远|杂乱|难看|模糊|不一致)|容易(?:点错|误触|误点)|看不清|找不到/;
      if(!state.test(s)&&concrete.some(t=>/(?:现在|目前|当前|原来|已经|导致|实际|原先|造成)/.test(t)&&state.test(t)))return true;
    }
    if(repairChoice(s)&&/^(?:请你?|帮我|请帮我|直接|马上|先|立刻|尽快)*(?:修好|修复|修掉|处理掉|解决)/.test(clean(text)))return true;
    if(decision(s)&&!/我.{0,4}(?:倾向|打算|决定|想继续|想停)/.test(s)&&
        /我(?:的)?(?:心里)?(?:更|已经|比较|现在|还是|暂时|有点)?(?:倾向|决定|打算|想继续|想停)/.test(clean(text)))return true;
    if(decision(s)&&/^(?:请|帮我|决定|建议|直接|我决定|我建议|我已经决定|我们|我准备|我打算|我想)*(?:停止|暂停|放弃|继续)(?:开发|投入|做|维护|这个项目)/.test(clean(text)))return true;
    return false;
  }
  // Qualify a count by the deliverable. “写一个标题，列三个例子”
  // must not let the three examples silently turn into three titles.
  function counts(value){
    const grouped=new Map(),input=clean(value);
    const re=/(一|两|二|三|四|五|六|七|八|九|十|几|多|若干|\d+)[个条份封组张段篇种款套版幅项首](?:[\p{Script=Han}]{1,6}的)?(版本名(?:称)?|名字|名称|标题|文案|方案|例子|示例|建议|要点|问题|选项|海报|插图|图片|文章|邮件|回复|清单|段落|结论|理由|故事|脚本|提示词)/gu;
    for(const m of input.matchAll(re)){
      if(/(?:别|禁|不要|不用|不许|不能|不超过|至少|至多|最多|不少于|不必|不需要)(?:写|给|给我|返回|输出|起|提供|列|列出)?$/.test(input.slice(Math.max(0,m.index-14),m.index)))continue;
      const key=m[2].replace(/^(?:版本名称?|名字)$/,'名称').replace(/^示例$/,'例子');
      const n='〇一二三四五六七八九十'.indexOf(m[1].replace('两','二'));
      if(!grouped.has(key))grouped.set(key,new Set());
      grouped.get(key).add(n>0?n:Number(m[1])||0);
    }
    return grouped;
  }
  const noPromise=/(?:别|不要|不许|不能|不|不必|不应|禁止|不用|不要再)(?:给出|随便|轻易|擅自)?承诺.{0,8}(?:日期|时间|排期|期限)/;
  const noDate=/(?:别|不要|不能|不许|不用|禁止|不)(?:再|写|写出|提|提及|给|给出|出现|包含|说|标注|填写){1,2}(?:任何|具体|明确|确切|相对|绝对|的){0,3}(?:日期|时间|排期|期限)/;
  function boundary(raw,text){
    const request=counts(raw);
    if(request.size)for(const [key,values] of counts(text)){
      const wanted=request.get(key);
      if(wanted?.size===1&&!wanted.has(0)&&[...values].some(n=>!wanted.has(n)))return '这版改动了原话指定的数量';
    }
    if(noPromise.test(raw)&&!noDate.test(raw)&&noDate.test(text))return '这版把不承诺日期扩大成了不提日期';
    return '';
  }
  const api={kind,affinity,decision,lowGain,clean,needsDetail,constraints,defersRepair,repairChoice,assumed,counts,noPromise,boundary};
  root.YanwaiIntent=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
