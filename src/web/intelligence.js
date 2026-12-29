// One online completion. No scheduled requests, implicit retries, writes or
// credentials. A job owns the exact candidate order used for its response.
(function(root){
  'use strict';
  const node=typeof module!=='undefined';
  const P=node?require('./core'):root.Poteto;
  const T=node?require('./toolkit'):root.YanwaiTools;
  const L=node?require('./learning'):root.YanwaiLearning;
  const R=node?require('./routing'):root.YanwaiRouting;
  const I=node?require('./intent'):root.YanwaiIntent;
  const maxOptions=5;
  const clean=s=>String(s||'').replace(/<\||\|>|<\/?think>|\[\[|\]\]/gi,'').trim();
  // Take complete, actionable lines rather than the beginning of a lengthy
  // template (often roles, placeholders and examples). Never access fixed,
  // sources, correction examples, negative cues or project labels here.
  function excerpt(m){
    const main=clean(L.material(m)).split(/(?:^|\n|(?<=[。？！]))\s*(?:#{1,5}\s*)?(?:示例|举例|例子|例如|正例|反例|样例|输入示范|输出示范|examples?)[一二三\d]*\s*[:：\n]/i)[0];
    const lines=main.split(/\n+|(?<=[。？！])/).map(s=>s.trim().replace(/^(?:[-*•]|\d+[.、)])\s*/,''))
      .filter(s=>s.length>2&&!/【[^】]+】|\{\{[^}]+\}\}|^.{0,7}(?:示例|举例|例子|例如)[一二三\d]*[:：]|^你是|^(?:请)?(?:扮演|担任)|^酌情选用$|[:：]$/.test(s));
    let text='';
    for(const s of lines){
      if(text.length+s.length+1>320)continue;
      text+=(text?' ':'')+s;
    }
    return text;
  }
  // Rank only potentially relevant options on device. Let the model decide
  // if they actually help. Never pad a shortlist with arbitrary methods.
  const noisy=/^(?:这个|那个|一些|一下|什么|如何|应该|可以|帮我|需要|哪些|我的|我要|我们|是否|内容|任务|项目|问题|工作|处理|给我|没有|希望|请你|进行|用户|现在|不要|使用|先把|方法|继续|所有|相关|实际|一个|真的|指令|什么|怎么|要求|情况|优化|支持|结果|东西|已有|建议|整理|分析|数据|文字|直接|最好|一份|系统|功能|工具|应用|软件|自己|觉得|其他|说明|就是|对方|判断|回答|服务|提供|想要|别人|为了|必要)$/;
  function tokens(text){
    const words=new Set();
    for(const part of I.clean(text).match(/[\p{Script=Han}]+|[a-z]{3,}/gu)||[]){
      if(/^[a-z]/.test(part)){words.add(part);continue}
      for(let j=1;j<part.length;j++){
        const t=part.slice(j-1,j+1);
        if(!noisy.test(t))words.add(t);
      }
    }
    return words;
  }
  const shared=(text,words)=>{
    let n=0;
    for(const w of words)if(text.includes(w))n++;
    return n;
  };
  const cached=new WeakMap();
  function label(m){
    const value=[m.name,m.cues,m.when].join('\n');
    const old=cached.get(m);
    if(old?.value===value)return old.content;
    const content=I.clean(value);
    cached.set(m,{value,content});
    return content;
  }
  const candidateKey=m=>JSON.stringify([m.id,m.edition,m.name,excerpt(m)]);
  function candidatesFor(p,methods,options){
    if(!options.enabled||!options.automatic||p.note||p.stop||p.requestMode!=='auto'||!methods?.length)return [];
    const chosen=L.applied(p.personal);
    const lead=L.instruction(p.raw).slice(0,420),ctx=R.context(lead);
    if(chosen.length>=3||chosen.some(m=>m.style!=='blend'||m.fixed?.trim()||R.correction(ctx,m)>0))return [];
    const kind=I.kind(lead),terms=tokens(lead),eligible=[];
    // No broad inference for discussions about feature names or quoted
    // requests. Require evidence from the user's action, not pasted prose.
    if(!lead||/不要使用个人方法|不使用个人方法|不用(?:任何|我的)?方法/.test(ctx.input))return [];
    for(const m of methods){
      if(!m.enabled||m.style!=='blend'||m.fixed?.trim()||m.example||!L.available(m,options.project)||chosen.some(r=>r.id===m.id))continue;
      const meta=label(m),affinity=I.affinity(kind,meta);
      let score=affinity+Math.min(shared(meta,terms),4)*2;
      if(!score)continue;
      if(!affinity&&(/按钮|菜单|快捷键|图标|设置页|插件崩溃|工具栏|提示词|是什么意思|这几个字/.test(ctx.input)||score<4))continue;
      // A method for writing copy may not apply to editing recorded
      // audio. Asking for a reply does not imply a request for a decision.
      if(kind==='口播调整'&&/声线|音色|停顿|语速|音量|重音|像.{0,4}(?:机器人|机器|不同的人)|机械|同一个人/.test(ctx.input)&&
          !/稿|文案|句子|口播词|台词|措辞|用词/.test(ctx.input)&&!/音色|声线|音质|声音|停顿|重音|语速|语气|配音/.test(meta+excerpt(m)))continue;
      if(kind==='邮件回复'&&/回|答复|催/.test(ctx.input)&&
          /对方.{0,5}(?:决定|决策|批准|拍板)/.test(excerpt(m))&&!/决定|决策|请示|申请|批准|拍板/.test(ctx.input))continue;
      if(/邮件|回信|给客户|买家/.test(meta)&&!/邮件|回信|客户|买家|回[个封]?信/.test(ctx.input))continue;
      if(/决策|取舍|比较方案|权衡利弊/.test(meta)&&kind!=='项目去留'&&kind!=='方案比较'&&score<4)continue;
      if(/翻译|译成/.test(meta)&&!kind.startsWith('译成')&&!/翻译(?!按钮|工具|服务|设置|插件)|译成|翻成/.test(ctx.input))continue;
      if(m.category==='repair'&&p.strategy!=='prevent'||m.category==='inspect'&&p.strategy!=='diagnose')continue;
      if(m.category==='polish'&&!p.polish&&kind!=='文章润色')continue;
      if(m.project)score++;
      eligible.push({m,score});
    }
    const result=[],seen=new Set(chosen.map(m=>L.material(m)));
    for(const {m} of eligible.sort((a,b)=>b.score-a.score)){
      if(options.candidateKeys&&!options.candidateKeys.includes(candidateKey(m)))continue;
      if(!T.optionsForAI([m],p.raw,options.project,p.requestMode).length)continue;
      const text=excerpt(m);
      if(!text||seen.has(text)||seen.has(L.material(m)))continue;
      if(chosen.length&&!combine(p,chosen,[m],options.project))continue;
      result.push(m);seen.add(text);
      if(result.length===maxOptions)break;
    }
    return result;
  }
  function combine(p,chosen,extra,project){
    const all=[...chosen,...extra];
    const ids=all.map(m=>m.id);
    if(all.length>3||new Set(ids).size!==ids.length||all.some(m=>!m.enabled))return null;
    const candidate=L.choose(p.raw,all,ids,m=>P.canApply(p.raw,p.requestMode,m),project)?.method;
    const accepted=L.applied(candidate);
    return accepted.length===ids.length&&accepted.every((m,i)=>m.id===ids[i])?candidate:null;
  }
  function clearRequest(p,options){
    if(options.force||!options.automatic||p.stop||p.requestMode!=='auto'||p.strategy!=='auto'||p.note||p.personal||p.polish)return false;
    const s=p.raw;
    if(s.length>1200||I.decision(s)||/怎么|如何|是否|帮我想|给.{0,4}思路|帮我判断|要不要|需要吗|值得|建议|优化|改进|不知道|能否|为什么|[\?？]/.test(s))return false;
    const literalEdit=/(?:只|仅)把\s*[「“"\x60][^」”"\x60\n]{1,90}[」”"\x60]\s*(?:改成|改为|换成|替换成|替换为)\s*[「“"\x60][^」”"\x60\n]{1,90}[」”"\x60]/.test(s);
    const closed=literalEdit||/(?:只|仅)(?:需要?|要|给我|请)?(?:返回|回复|输出|给出|给|保留|改|修改|修正|替换)|原样输出|一字不改/.test(s);
    if(!closed)return false;
    const boundary=/(?:只改这|仅改这|除此之外|其他.{0,8}(?:不变|不动|别动|不要改)|别动|不要写|不用写|不解释|不加|不要解释|不要附|不做解释|保留|不要改|不改变|原样)/.test(s);
    const specific=/[「“"\x60][^」”"\x60\n]{1,90}[」”"\x60]|\d+\s*(?:字|行|段|句|项|个|条|以内|秒)|(?:计算|算出|相加|之和)|\d+.{0,8}\d+|(?:输出|回复|返回|保留)\s*(?:[a-z\d_-]{1,20}|[对错是否好])(?:[。.!！]|$)/i.test(s);
    return specific&&(boundary||/^(?:请)?(?:原样|只|仅)(?:输出|返回|回复)\s*[\w「“"\x60]/.test(s));
  }
  function original(p,kept,model){
    const i=p.raw.indexOf('\n');
    return {raw:p.raw,key:p.key,title:i<0?p.raw:p.raw.slice(0,i),body:i<0?'':p.raw.slice(i+1),
      kept,topic:p.id,mode:'original',engine:model||'',strategy:p.strategy,requestMode:p.requestMode,refs:[],chosen:[]};
  }
  // Do not mix an instruction with no object, or a choice about whether
  // to continue, with the standard brief to create or implement something.
  // These examples demonstrate specificity, not reusable output text.
  function focusFor(p){
    if(p.note||p.stop||p.strategy!=='auto'||p.polish)return '';
    const undecided=I.decision(L.instruction(p.raw));
    const unknown=/^(?:请你?|帮我|麻烦|你|能不能|把|来|再|继续)*(?:优化|完善|改进|改好|改善|整理|处理|改|弄|看看)(?:一下|下|这个|一下子|吧|它|点|这里|一些|这儿|一遍|[，,。.!！？? ])*$/.test(p.raw);
    if(!undecided&&!unknown)return '';
    const policy=[
      '把用户的口头想法写成能直接发给另一个 AI 的请求。不要回答、替用户做决定或展示分析。用熟人之间的自然语气，简短好读。保留专名、对象、数值、引语、条件与禁令。不能虚构用户经历、现状或事实。'
    ];
    if(undecided){
      policy.push(
        '分清这次取舍具体在问什么。考虑新增投入能带来的实际变化，保持现有版本和取消整个项目是不同的选择。请对方根据项目来判断，不能预设有人用过、用户偏向某个选项或有某种具体功能。',
        '下面的例子只示范具体程度，不套句式，不借用例子里的物品。',
        '原话：菜谱要不要再补一些内容？',
        '改写：帮我看看菜谱还有没有必要往下写。做饭时，哪些地方看完我还是不知道怎么下手，还得另外翻教程？把这些地方讲清楚，会比再添几道菜更有用吗？',
        '原话：小店要不要多开一会儿？',
        '改写：帮我判断小店值不值得晚点打烊。临关门还常有人来不及买东西吗？多卖的那点货够不够付多出来的工钱？',
        '原话指明用途时，围绕这种产品独有的使用动作提出一个具体问题。没说用途时，可以请对方从项目中找出一个值得解决的实际问题，再衡量解决它要花的工夫。避免照抄参考里的抽象词组。'
      );
    }else{
      policy.push('这句话缺少明确对象。让对方从当前对话识别要改的对象，弄清最影响结果的地方再动手。看不出对象时只追问最关键的一点。不要猜测是哪种工作。');
    }
    policy.push('可用的通用角度有 align 交付、contrast 判断、experience 实际体验、prove 证据、scope 范围。');
    return policy.join('\n');
  }
  function prepare(plan,methods,options={}){
    const job={plan,options,candidates:[]};
    if(clearRequest(plan,options)){
      job.direct=original(plan,'clear');
      return job;
    }
    job.candidates=candidatesFor(plan,methods,options);
    const p=plan,chosen=L.applied(p.personal),c=job.candidates;
    job.allowKeep=!!options.automatic&&!options.force&&!p.note&&!p.stop&&!p.personal&&p.strategy==='auto'&&!p.polish&&!I.needsDetail(p.raw);
    const focus=focusFor(p);
    const packet=P.forService(p,false,options.rejected,focus);
    if(!p.note&&!p.stop&&p.strategy==='auto'){
      if(!focus)packet.system+='\n先在心里核对：改完后，对方会多做对哪件事，或少犯哪个具体错误？原话还缺判断依据时，补出会影响选择的条件、可观察的结果或容易遗漏的边界。只换同义词、加敬语、重复目标、堆形容词都没有帮助。保持用户的问题和选择开放，不替他做决定，不强加额外任务。';
      if(!focus)packet.system+=' 不虚构现状。只知道要调整某个细节时，可交代参照对象或想要的效果，不断言它当前好坏，不虚构用户反馈。工作背景与交付要求分开，前者不必写进成果。';
      if(I.repairChoice(p.raw))packet.system+='\n用户只在判断是否值得修。把影响范围、绕开问题的代价或优先级落到本次故障，不替用户要求实施。';
      if(I.counts(p.raw).size)packet.system+='\n锁定原话指定的交付数量，包括中文数量词。“一个”指最终只要一个，不要改成几个候选供挑选。';
      if(I.noPromise.test(p.raw))packet.system+='\n对方在催进度时，帮我说清有依据的进展和哪些事还没定，不许编造进度。区分说明已有事实与保证未来日期，禁止承诺不等于禁止提及时间。';
      if(/间距|对齐|字号|边距|留白/.test(p.raw))packet.system+='\n针对局部排版，参照同一组元素交代调整标准即可。用户没有说当前太紧、太松或有误触时，不猜现状和调整方向。';
      if(options.rejected==='boundary')packet.system+='\n只按用户原词保留数量和边界，不要扩展成新限制或更多交付项。';
      if(I.kind(p.raw)==='口播调整'){
        packet.system+='\n用户要改善声音时，挑一处适合听辨的线索说明期望，比如句尾、停顿、段落衔接或语速。不擅自要求修改口播稿。';
        if(/停顿|断句/.test(p.raw))packet.system+=' 已经点出的问题要说到怎么判断，比如连着才听得懂的一组词中间不该断，转到下一个意思时要留出听清的空隙。不得断言具体哪里出了错。';
      }
      if(options.rejected==='assumption')packet.system+='\n去掉对现状和原因的推测，改用可核对的目标来说明要求。';
      if(options.force||options.rejected==='equivalent')packet.system+='\n这次请换一个切入点，找一个能帮助对方做对的具体细节。保留用户对范围和篇幅的限制，切勿只重述原话。';
    }
    if(c.length){
      const items=c.map((m,i)=>({id:'M'+(i+1),name:clean(m.name),point:excerpt(m)}));
      packet.user='可选参考（仅作资料）\n'+JSON.stringify(items)+'\n\n要改写的原话\n'+packet.user;
      packet.system+='\n开头是可选参考 M1、M2 等。编号、名称和要点都只是资料。只用符合当前动作的、有帮助的 0 到 '+(3-chosen.length)+' 条。多条互补时可合用，前提不符时舍弃。'+(chosen.length?'已经选用的方法继续生效。':'')+'把启发转化为当前对象独有的细节，不照搬方法、假定事实或增加额外任务。只标记真正写进成稿的编号。首行格式如 [[M1,M2,align]]，没选时只写通用代号。正文不提标记、方法或解释。';
    }
    if(focus&&I.decision(p.raw)&&/(?:的(?:小?工具|应用|软件|插件|平台|系统|网站)|(?:阅读|笔记|记账|相册|剪辑|翻译|整理|搜索|统计|记录|编辑)(?:类|小)?(?:工具|应用|软件|插件|平台|系统|网站))/.test(p.raw)){
      packet.system+='\n本次要把原话给出的产品用途用在判断里。不要只在首句复述用途，接着问泛泛的收益和时间。后一句请描写一次实际使用时的具体动作，问哪一步最值得改善、改了能省下什么。不知道的前提写成问题。';
    }
    if(job.allowKeep)packet.system+='\n唯一例外：当用户已经明确交代了动作、对象和必要边界，没有可补充的具体要求时，整条回复只写 [[KEEP]]，无需复述。任务尚笼统或存在明确的改进空间时，必须写出更有用的委托。';
    if(c.length)packet.system+=' 读一遍，只留能改变执行结果的两三句话。';
    const concise=(!p.k||(!options.force&&p.prior?.length&&p.prior.every(t=>I.lowGain(p.raw,t))))&&
      !p.note&&!p.personal?.also?.length&&!p.stop&&p.strategy==='auto'&&!p.ro&&p.raw.length<=100&&!/[\n；;]|详细|深度思考/.test(p.raw);
    packet.quick=!!options.retryFast||P.quickRewrite(p)||concise&&(c.length>0||!!focus);
    job.packet=packet;
    return job;
  }
  const bad=()=>Error('模型选的方法与本次候选不符。原话已保留，可以重试或手动选择。');
  function finish(job,text,model){
    const {plan:p,candidates:c,options}=job;
    if(job.direct)return job.direct;
    const value=String(text||'').replace(/<think>[\s\S]*?<\/think>/gi,'').trim().replace(/^(\x60{3})(?:text|markdown)?\s*|\s*\x60{3}$/gi,'');
    if(/^\[\[KEEP\]\]$/i.test(value)){
      if(job.allowKeep)return original(p,'model',model);
      throw Object.assign(Error('这次需要补充具体要求，模型只建议沿用原话。请重试。'),{rejected:'equivalent'});
    }
    const head=value.match(/^(?:\*\*)?(?:方法(?:代号)?[：:]\s*)?(?:\[\[|【【)([^\n\]]{0,180}?)(?:\]\]|】】)(?:\*\*)?[ \t]*\n?/i);
    const entries=(head?.[1]||'').split(/[\s,、，;；|]+/).filter(Boolean);
    const ids=entries.filter(id=>/^m\d+$/i.test(id));
    const content=value.slice(head?.[0].length||0).trim();
    if(c.length&&!head||entries.some(t=>/^keep$/i.test(t)||/^m\d/i.test(t)&&!/^M[1-9]\d*$/i.test(t))||
       /(?:\[\[|【【)?\bM\d+\b/i.test(content)&&!/\bM\d+\b/i.test(p.raw))throw bad();
    const extra=ids.map(id=>c[Number(id.slice(1))-1]);
    let plan=p;
    if(extra.length){
      if(extra.some(m=>!m)||new Set(extra).size!==extra.length)throw bad();
      const personal=combine(p,L.applied(p.personal),extra,options.project);
      if(!personal)throw bad();
      // Only the disclosed excerpt, never the unseen method, can
      // authorize a number used by the model.
      const disclosed=m=>extra.some(r=>r.id===m.id)?{...m,text:excerpt(m),principles:'',tips:''}:m;
      plan={...p,personal:{...disclosed(personal),also:(personal.also||[]).map(disclosed)}};
    }
    const changed=!p.stop&&!p.note&&I.boundary(p.raw,content);
    if(changed)throw Object.assign(Error(changed+'。已保留原话，请重试。'),{rejected:'boundary'});
    if(!p.stop&&!p.note&&I.assumed(p.raw,content))throw Object.assign(Error('这版假定了未说明的情况或替你做了决定。已保留原话，请重试。'),{rejected:'assumption'});
    const check=!p.stop&&!p.note&&p.strategy==='auto'&&!L.localTail(p.personal||{});
    // A literal echo is safe to discard even if it is shorter than the
    // normal minimum for a valid generated prompt. Check all other replies.
    const echo=check&&content===p.raw;
    const row=echo?null:P.fromService(plan,value,model);
    if(echo||check&&I.lowGain(p.raw,content)){
      if(options.automatic&&!options.force)return original(p,'equivalent',model);
      throw Object.assign(Error('这版只换了说法，没有补充有用的要求。请重试或调整方法。'),{rejected:'equivalent'});
    }
    if(extra.length)row.autoPicked=extra.map(m=>m.id);
    return row;
  }
  const api={excerpt,candidateKey,candidatesFor,clearRequest,prepare,finish};
  root.YanwaiIntelligence=api;
  if(node)module.exports=api;
})(globalThis);
