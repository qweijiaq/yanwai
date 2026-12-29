// Poteto's portable rewrite kernel. It runs in JavaScriptCore, a browser, or Node.
(function(root) {
  'use strict';
  const site = 'https://poteto.fyi/';
  const post = slug => site + 'prompts/' + slug + '/';
  const article = slug => site + 'articles/' + slug + '/';
  const ps = site + 'pstack/';
  // Chinese descriptions and examples are original applications of the linked methods.
  const library = {
    raise: ['把目标放大到一类问题','Delusional Prompts','Lauren Tan',post('prompts-should-feel-a-little-delusional'),
      '把修一次故障的要求，推进到下一次同类故障也能被发现。把触发条件留下，做成能反复跑的检查。'],
    root: ['追到出错的第一步','Fix Root Causes','pstack',ps,
      '从看得见的症状倒推，找出系统第一次偏离预期的位置。多个入口可能通向同一个错误状态。'],
    reframe: ['换成能动手调整的词','Reframe','Lauren Tan',post('reframe-when-you-know-what-you-want-but-cant-say-it'),
      '把“高级”“顺手”“像人写的”拆成具体可调的因素，让对方知道该改哪里。'],
    experience: ['从使用者的动作出发','Experience First','pstack',ps,
      '先想清楚使用者看见什么、会做什么，再倒推界面或流程需要怎样变化。'],
    prove: ['拿实际结果验证','Prove It Works','pstack',ps,
      '让验收落到可观察的结果。给出复现过程和实际产物，说明还有哪些情况没验证。'],
    empirical: ['让改进有可比的证据','Empirical verification','Lauren Tan',post('sprinkle-empirical-into-your-prompts'),
      '变更前后使用同一批样本和同一种测量方式，保留原始结果，并检查改善有没有别的代价。'],
    sharpen: ['沿着瓶颈重新想办法','Redesign from First Principles','pstack',ps,
      '先找出哪些工作根本不必做。保留真正的行为约束，再决定是局部调整还是重做关键路径。'],
    align: ['说清真正要解决的问题','In Your Own Words','Lauren Tan',post('have-the-agent-restate-your-goal-in-its-own-words'),
      '把模糊的请求变成一句可确认的目标。区别已知条件和推测，只追问会改变做法的信息。'],
    guard: ['把纠偏变成约束','Correct','Lauren Tan',post('correct-stop-micromanaging-fix-the-environment'),
      '让常见错误在第一次产生时就暴露，优先考虑接口、类型和自动检查，减少反复口头提醒。'],
    rules: ['精简长期生效的说明','Context audit','Lauren Tan',post('audit-all-unstructured-agent-facing-text-four-step-prompt'),
      '分清哪些要求已有代码保证、哪些可以自动检查、哪些仍需要人来判断。保留有实际效果的部分。'],
    autonomous: ['约定什么时候可以停','Autonomous work','pstack',ps,
      '把完成条件、可自行决定的范围和不能越过的权限讲明白。受阻时保留证据，继续做其余独立工作。'],
    trace: ['读懂现状再判断','How / Why','pstack',ps,
      '沿一个真实例子看输入、变化与输出，再查关键决定的来由。把观察到的事实与推断分开。'],
    behavior: ['检查可见行为','Test Behavior, Not Implementation','Lauren Tan',post('two-core-principles-attack-the-premise-test-behavior-not-implementation'),
      '从外部能观察到的输入和结果写验收条件，允许内部实现改变。'],
    state: ['把状态和例外列清楚','Statechart','Lauren Tan',post('state-machine-modeling-plus-flow-chart-prompt'),
      '沿着事件列出状态如何改变，特别看中断、重试和返回时会不会留下不一致的结果。'],
    demo: ['用一个可操作的样例判断','Working demo','Lauren Tan',post('dont-ask-whether-to-do-it-come-back-with-a-demo'),
      '先把最能检验假设的一条路径跑通，拿实际体验判断下一步值得做什么。'],
    scope: ['拆成能分别验收的步骤','Sequence Work into Verifiable Units','pstack',ps,
      '把大目标分成各自有产物和检查方式的步骤，前一步的结果要能支撑下一步。'],
    edit: ['保留作者自己的判断','Writing Is Thinking','Lauren Tan',post('writing-is-thinking-so-never-let-agents-write-for-you'),
      '保留原有事实、态度和说话习惯，用具体例子理清思路，避免把缺少的经历编成事实。'],
    trim: ['先减轻阅读负担','Minimize Reader Load','pstack',ps,
      '先让读者看到影响判断的内容，删去重复解释，在需要时才补背景。'],
    contrast: ['检查前提和反例','Attack the Premise','Lauren Tan',post('two-core-principles-attack-the-premise-test-behavior-not-implementation'),
      '找出结论依赖的关键假设，用可能推翻它的证据或反例检验，再说适用范围。'],
    repeat: ['从一次执行想到重复执行','Make Operations Idempotent','pstack',ps,
      '考虑一个动作重复发生时会留下什么结果，避免重试导致重复写入或重复处理。'],
    input: ['先补关键上下文','Deepcoding','Lauren Tan',article('deepcoding'),
      '找出最影响结果的背景、范例和限制，把这些信息放在开始动手之前。'],
    automate: ['用事件带动后续动作','Event-driven routines','Lauren Tan',post('convert-routines-to-event-based-ones'),
      '明确由什么事件触发、哪些步骤可以自动做，以及在哪个结果上检查是否跑对了。'],
    recap: ['从结果恢复进度','Project catch-up','Lauren Tan',post('the-catch-up-prompt-after-running-16-projects-in-parallel'),
      '用已完成、仍存疑和下一步三类事实恢复上下文，让接手者能接着做。'],
    check: ['给每一步留一次核对','Verification loop','Lauren Tan',article('the-complete-guide-to-pstack-pt-1'),
      '先定义能暴露问题的检查，再围绕结果修正下一步。'],
    vocabulary: ['补上描述细节的词','Vocabulary','Lauren Tan',post('vocabulary-is-capability-you-can-only-ask-for-what-you-can-imagine'),
      '用这个领域的具体词描述想要的感受。把词和能看见、听见或感受到的效果对应起来。']
  };
  // Short, composable questions keyed to the public library. These are not
  // example answers. No stored prompt, user record or method name is fetched.
  const lenses={
    align:'最终要交付什么？素材、手段和目标别弄反',
    experience:'站在实际看、听或使用的人那边，哪一刻会误解？',
    input:'参考材料里哪一点值得借用，哪些要换成自己的内容？',
    edit:'哪些真实细节、态度和说话习惯一改就失真？',
    vocabulary:'把感受落在看得见或听得出的具体变化上',
    reframe:'把模糊评价变成能动手调整的选择',
    trim:'读者最先需要知道什么？哪些话可以省掉？',
    demo:'用哪个真实场景就能让人明白价值？',
    scope:'不同部分怎样接起来才是要交的成品？',
    contrast:'什么反例会改变判断？',
    trace:'从现有线索能确定什么，哪些还只是猜测？',
    root:'哪一步最早出现偏差，背后是否有共同原因？',
    raise:'怎样让同一原因引发的其他故障也不再发生？',
    state:'有哪些容易混淆的状态，切换时可能出什么错？',
    behavior:'使用者能观察到的结果有什么区别？',
    prove:'什么证据能区分真的完成和看起来完成？',
    empirical:'怎么公平对照，是否牺牲了别的效果？',
    sharpen:'瓶颈在哪里？哪些工作可以省去？',
    guard:'在哪个环节就能拦住重复犯的错？',
    rules:'哪条长期要求真的会改变行为？',
    autonomous:'哪些事不该做，什么时候必须停下？',
    repeat:'同一动作多做一次会怎样？',
    automate:'什么会触发下一步？',
    recap:'下一位接手的人缺哪段背景？',
    check:'什么检查会暴露最容易漏掉的问题？'
  };
  const catalog=Object.entries(lenses).map(([key,q])=>key+' '+q).join('\n');
  const topics = [
    // id, input clues, methods, primary direction, alternative direction, acceptance direction
    ['crash',/闪退|崩溃|crash(?:es|ing)?\b|意外退出|秒退|segfault|突然退出/i,['raise','root'],
      '用最短步骤复现闪退，沿触发操作和异常记录找到最早的错误状态。检查还会从哪些入口走到这里，修共同原因，留下能让旧版本失败而新版本通过的回归用例。',
      '从最后一个正常步骤往后缩小范围，检查哪些不同入口也能触发它。修复后重走这些入口，并确认正常流程仍可用。',
      '固定能触发闪退的最短操作，记录预期和实际结果。先让测试暴露旧问题，再修共同原因，最后用同一组操作验证。'],
    ['rules',/AGENTS\.md|CLAUDE\.md|cursor rules|规则(太|越|文档)|指令.*(冗长|太多)|精简.*(规则|skill|提示词)|上下文(太长|污染)/i,['rules','guard'],
      '按具体条款列出重复、可自动约束和需人工判断的内容。保留项目例外，用相同任务比对精简前后的遗漏。',
      '从现有代码和检查反查每一条规则，只有自动检查能抓住原错误，才移除对应文字。保留必要的取舍依据。',
      '先固定代表任务和验收标准，再分组移除冗余说明并重跑。列出节省的上下文和退步的行为。'],
    ['autonomous',/通宵|睡觉|我去睡|我不在|无人值守|我离开|明早|明天早上|我去开会|自主完成|不要等我|别等我|自动干完|半夜|overnight/i,['autonomous','scope'],
      '约定能独立完成的范围和最终检查，分段做并留下决定与结果。遇到权限、费用或不可逆动作先停下那一步，继续其余工作。',
      '先确定当前状态和可复验的终点。每完成一步就保存恢复位置，受阻时记录原因和已试办法，交接时给出剩余决策。',
      '把目标拆成有结果可检查的阶段，用实际产物证明完成。列清未验证项和需要我决定的问题，保持已有授权边界。'],
    ['recurrence',/老是(犯|忘|改|出)|总是(犯|忘|改错|不听)|一再|反复犯|反复(出现|报错)|又犯|重复犯|屡教不改|下次别|每次.{0,12}都(忘|错)|防止.*再(犯|出)/i,['guard','root'],
      '找出最近一次错误是在哪一步被允许发生的。优先调整约束或加自动检查，用旧样本验证能拦住错误，并保留正常用法。',
      '把重复出错的案例和正确例子放在一起，提取共同条件。在最靠近输入的位置约束它，失败时提示如何修正。',
      '先写能稳定复现的反例，再看能否让错误状态无法产生。验证原问题与相邻正常行为，说明还有哪些环节靠人工判断。'],
    ['read',/接手|陌生(仓库|项目|代码)|读懂|看懂|代码(怎么|是如何)(跑|工作|运行|实现)|熟悉(项目|代码)|理解.*(仓库|模块|项目)|梳理.*(代码|架构)|项目结构|代码库.*(如何|怎么)|onboard/i,['trace','input'],
      '先只读。从一个真实入口跟到最终结果，点出关键文件、状态变化和依赖，把设计取舍与待确认的猜测分开。',
      '挑一条典型操作，解释它依次触发什么，在哪些位置改变数据。指出可以验证判断的现有例子，暂时不改代码。',
      '给出最小可复验路径，按输入、处理、输出解释关键调用。标明能证实结论的代码位置和仍缺的信息。'],
    ['verify',/验收|验真|证明.*(修|快|有用|有效)|验证.*(真的|是否|修|有效|效果)|说.*(修好|修复|完成|通过)|build pass|假提速|只给.*日志|没有证据|实测|自证/i,['prove','behavior'],
      '从用户实际入口重走原操作，固定样本和预期，记录真实输出。区分通过、失败和无法验证，附最短复核步骤。',
      '先说明原问题还存在时哪一步会失败。用已知失败和正常样本校准这项检查，再对最终产物复测。',
      '列出影响判断的观察值和样本总数，再对照预期逐项说明。明确区分模拟结果、真实运行和未测范围。'],
    ['performance',/太慢|很慢|有点慢|很卡|老卡|打字卡|卡住|卡顿|加载慢|响应慢|卡死|延迟|掉帧|性能|变快|更快|提速|慢死|加快|快一点|再快|跑得快|秒开|内存.*(占|高)|耗时|速度.*(快|慢)|latency|\bslow\b|faster|performance/i,['empirical','sharpen'],
      '在相同输入和环境下测基线，分段计时找最大瓶颈，优先消除重复工作。改后多次复测并核对结果质量。',
      '还原最让用户等待的那条路径，区分等待与实际计算。只动证据指向的瓶颈，给出同条件下前后的耗时与结果对照。',
      '固定代表性样本、计时起止点和必须保持的输出。找出最耗时的步骤，优化后报告多次测量、波动和质量差异。'],
    ['bug',/\bbug[s]?\b|出错|报错|修复|异常|坏了|失效|不生效|不起作用|没反应|白屏|登录不了|丢[了失]|错乱|点不了|打不开|失败|不见了|无法|不工作|不对劲|不显示|偶现|重复(扣|提交|导入)|\berror\b|fix this/i,['root','prove'],
      '先找能稳定触发问题的最短步骤，对照正常路径定位第一处差异。修正原因后重跑原操作，并检查相邻流程。',
      '把现象、预期与已知条件分开，逐个排除可能原因。修复后留下能在旧行为上失败的回归用例，给出实际结果。',
      '用一个失败样本和一个正常样本对照，定位共同路径上首次不一致的地方。只改相关逻辑，再用两组输入验证。'],
    ['state',/状态机|状态流转|自动保存|断点续传|重试|回退|撤销|恢复草稿|并发|竞态|离线同步|断网|多端同步|重复保存|重复执行/i,['state','repeat'],
      '列清起始状态、触发动作和可见结果，覆盖中断、重试与恢复。用同一份数据重复操作，检查有没有丢失或重复。',
      '按一次完整操作画出关键状态和转换条件，再从中途退出、重开和重复提交三条路径检查结果是否一致。',
      '明确哪些结果只能发生一次，哪些允许重来。用成功、失败后重试和并发样例验证，说明最后留下了什么状态。'],
    ['refactor',/重构|代码.*(乱|精简|冗余|简化|臃肿|耦合)|精简.*代码|整理.*代码|删.*代码|\brefactor\b|技术债|减(少|半).*代码/i,['sharpen','behavior'],
      '先固定对外行为和调用方式，找出重复逻辑和不必要的依赖，再按职责重组。用相同输入对照改前改后的输出。',
      '从实际调用方反推必需接口，消除重复分支和多余层次。每次改动后检验原有行为，并解释保留了哪些边界。',
      '为关键路径和边界输入留下行为样本，逐段简化代码。给出前后差异和实测结果，避免顺手引入新需求。'],
    ['review',/code review|审查|评审|检视|审计|帮我看看.*(问题|漏洞)|找(出)?问题|review.*(pr|代码)|帮我检查|检查.*(风险|代码)/i,['contrast','prove'],
      '按影响排序，只列有依据的问题。每项给出触发条件、可定位的位置、后果和最小复核办法，区分事实和风险猜测。',
      '从用户最可能受影响的路径逆向检查。对每个疑点尝试找反例，保留经得起复核的结论，并写出检查范围。',
      '沿一次实际使用过程核对预期与结果。说明哪些问题已复现、哪些只来自静态判断，列出仍未覆盖的情况。'],
    ['voice',/AI\s*(味|感|腔)|像(人|真人|机器)|去.*机器味|口语|人味|说人话|自然一点|润色|改写|改(一改|一下).*文[案章]|文风|语气|太官方|太生硬|太机械|更地道/i,['edit','reframe'],
      '保留原意、事实和说话人的立场，把抽象套话换成真实动作和自然表达。读一遍，删掉重复和刻意拔高的句子，给出可直接使用的版本。',
      '按真实交流的顺序重排，先说对方最关心的事。用具体动词替代空泛评价，保留原有细节和语气，别补造经历。',
      '先抓住原文最想表达的一件事，再用符合对象和场合的句子重写。核对人名、数字和承诺，读起来要顺口。'],
    ['illustration',/画一|画个|生图|生成.*(图像|插画|照片|海报)|插画|壁纸|摄影|视觉海报|图标设计|logo|分镜|电影感|镜头|视频|动画|拍摄|剪辑|海报|配色方案|渲染图|midjourney/i,['vocabulary','experience'],
      '说清主体、场景和第一眼要看到什么。用构图、动作、光线与色彩描述气氛，保留指定比例和风格，检查画面主次。',
      '围绕一个视觉中心安排前后景、观察角度和明暗关系。把抽象风格落实到材质与细节，减少抢走注意力的元素。',
      '先确定观看场景和叙事重点，再安排视线顺序、取景和节奏。按最终尺寸检查主体辨识度和细节一致性。'],
    ['ui',/界面|页面|注册页|登录页|详情页|网页|首页|首屏|着陆页|落地页|排版|布局|好看|高级[感点一]|美观|视觉|美化|留白|设计感|质感|不够精致|\bUI\b|\bUX\b|website|landing page|样式|配色|表单|按钮|侧边栏|组件库|弹窗/i,['reframe','experience'],
      '先确定用户第一眼该看见什么、接下来要做什么。用字重、间距、留白和对比拉开主次，保留已有功能，按实际尺寸检查阅读和操作。',
      '沿着用户完成主要任务的顺序检查页面，找出视线被拉走或操作犹豫的位置。调整信息分组和视觉重心，在真实内容下复核。',
      '用真实长短内容和常用窗口尺寸对照，检查标题、正文与主操作的先后顺序。优先通过对齐和间距降噪，核对交互反馈。'],
    ['automation',/自动化|定时|每[天周月晚]|自动.*(整理|汇总|整理|执行|提醒|发给|发送|收集)|工作流|批量处理|批处理|workflow/i,['automate','repeat'],
      '明确触发时机、输入与期望结果，区分首次处理和重复运行。用一条样本检查正常执行和失败重试，外部发送保留确认。',
      '先走一遍人工流程，找出可以确定判断的环节，再连接触发和输出。给出失败后从哪一步恢复的办法。',
      '以实际收到的结果为准，核对时间、范围和重复项。对空输入和中断重跑各做一次检查，说明例外如何处理。'],
    ['recap',/会议纪要|周报|日报|进展|进度|交接|复盘|我错过了|最近.*做了什么|总结.*(项目|会议)|上次.*哪/i,['recap','trim'],
      '先说影响判断的变化，再区分做完的事、没解决的问题和下一步。保留原记录里的依据、负责人和日期，缺失信息标成待确认。',
      '按结论、证据和后续行动整理，合并重复讨论。把已经决定的事与建议分开，给每个待办写清完成标志。',
      '让接手的人能直接继续。提取上次停在哪里、现有成果放在哪和仍需谁决定什么，逐项对回原始材料。'],
    ['research',/调研|查资料|研究|可信|对比|比较|选型|竞品|评估|可行|怎么选|哪个好|是否值得|值不值|利弊|优缺点|调查|真的假|事实核查|文献|论文|数据分析|分析.*(数据|原因)|趋势|可视化|图表|报表|表格|excel|csv/i,['contrast','empirical'],
      '先明确要做的判断和比较口径。用可核对的资料或数据支持核心结论，主动找反例，交代样本、时点和不确定性。',
      '把问题拆成几个会改变结论的因素，沿用同一标准比较证据。说明哪些是事实、哪些是推断、还缺什么信息。',
      '从最重要的决策倒推需要哪些证据，标明来源和适用范围。检查遗漏与相反证据，再给出有条件的建议。'],
    ['summary',/总结|概括|摘要|长文|精读|提炼|压缩|整理.*(笔记|材料|资料|文档|重点)|读书笔记|太啰嗦|太长了|纪要/i,['trim','input'],
      '先提取作者要回答的问题和主要结论，再保留支撑它的关键证据、例外与限制。合并重复表述，区分原文和你的判断。',
      '按读者最关心的问题重新组织材料，给出结论和对应出处。核对数字与限定条件，去掉不影响理解的重复。',
      '让没读过原文的人也能说清核心观点、理由和适用边界。用原文逐项核对，标明材料没有回答的部分。'],
    ['learn',/学会|教我|零基础|入门|解释|讲清楚|讲明白|看不懂|学习|怎么理解|什么意思|面试|练习|备考|听得懂|通俗|举例|说清楚|小白|初学|学英语|teach me/i,['input','check'],
      '按我现有的基础，从一个具体例子引出概念和原理，解释容易混淆之处。最后给一个换了情境的小问题，检查能否独立使用。',
      '把最难跨过的那一步拆开，用一个正例和一个容易误判的反例说明。安排短练习，并给出如何判断掌握的标准。',
      '先明确学完要能做什么，再从最少的前置知识讲起。每一步配一个能马上尝试的动作，最后用新例子检验。'],
    ['writing',/写(一|个|封|篇|份|段|条|点|文|作)|文案|小红书|公众号|邮件|简历|演讲|脚本|标题|故事|剧本|小说|广告|通知|信件|短信|翻译|英译|中译|台词|发言稿|回复|朋友圈|推文|发给|推销|营销|播客|ppt|演示|演示稿|演示文稿|做.*幻灯片/i,['edit','trim'],
      '按指定体裁和读者写成能直接使用的稿子。贴合原意和口吻，从一件具体的事讲起。只用提供的事实，不编造经历、对话或承诺。',
      '让读者很快知道这件事和自己有什么关系。保留原有信息与口吻，调整顺序和措辞，删掉套话并核对关键事实。',
      '先确定希望读者看完记住什么或采取什么行动，再安排开头、重点和结尾。给出成稿，检查约束和读起来的节奏。'],
    ['product',/做(个|一[个套款]|出|成)|开发|加(个|一个)|新增|实现|搭建|小程序|小工具|原型|应用|app\b|插件|功能|产品|\bweb\b|\bapi\b|接口|代码|脚本|软件|网站|接入|集成/i,['demo','behavior'],
      '从用户要完成的一件事出发，先把最短的核心操作做通，写清楚能看到的结果。用正常和中断两种情况验收，不增加无关功能。',
      '明确第一次使用时需要提供什么、每一步有什么反馈、结束后拿到什么。先实现最短完整路径，再检查失败时能否恢复。',
      '写出可以直接验证的完成条件，围绕它实现核心流程。用实际输入跑到最终结果，说明边界、保留行为和未覆盖范围。'],
    ['plan',/计划|规划|安排|攻略|旅行|旅游|行程|方案|日程|清单|路线|健身|运动|食谱|菜单|预算|整理|分配|目标|准备|设计|推荐|建议|策略|怎么办/i,['align','scope'],
      '要求对方按实际条件定出能落地的步骤和优先级，说明取舍和检查方法。只交代需要的计划和限制，不代替用户指定时间、金额或具体方案。',
      '从最终结果倒推必须做的事，标清依赖和取舍。把可行的步骤放进已有时间和资源限制内，留出调整余地。',
      '先说明成功时能观察到什么，再列关键节点和每一步的产物。指出最可能受阻的地方和可行替代。'],
    ['recommend',/推荐|给我挑|值得买|帮我选|找几(首|个|本|家|部|条)|有哪些.{0,15}(适合|好用|实用)/i,['align','contrast'],
      '让对方按场景和偏好筛选真实可查的候选，逐个说明为什么合适、有什么局限，给一个方便决定先后顺序的依据。',
      '把筛选条件说清楚。让每个候选有区别，写明适合的使用情境和一个具体亮点，核对名称和可获得性。',
      '按照最重要的需求排序。逐项给出推荐理由、可能不适合的情况及核实信息的途径，不虚构名称或出处。'],
    ['translate',/翻译成|译成|中译英|英译中|翻成|中英双语|translate (?:this|into)/i,['edit','input'],
      '按目标语言和场合自然表达，保留原文的事实、数字、专名与段落。术语翻译保持一致，核对有没有漏译或加戏。',
      '先处理语境、称呼和专业词，再用符合目标语言习惯的句式完整翻译。逐段对照原意，保留歧义，不添加解释。',
      '保留原文语气和格式，给出能直接使用的译文。回看关键条件、否定词和数字，确保意思没有被改变。'],
    ['general',/./s,['align','check'],
      '明确我希望得到的具体结果，保留给出的条件。选最贴合场景的做法，给出可以直接用的产物和判断它是否合适的办法。',
      '从最终要用到的地方倒推，写清对象、最关键的动作和交付形式。缺少的信息只有在改变结果时再问。',
      '先说明做好这件事的标准，再按标准完成。用一个贴近场景的例子检查，标出仍需确认的假设。']
  ];
  const normalized = raw => String(raw || '').trim().normalize('NFC').replace(/[ \t]+/g,' ').replace(/[。！!？?]+$/u,'').trim();
  const normalizeKey = raw => normalized(raw) || String(raw || '').trim();
  const clean = s => String(s || '').replace(/<\|/g,'＜|').replace(/\|>/g,'|＞').replace(/<\/?think>/gi,'').replace(/\u0000/g,'');
  const intentTools=typeof module!=='undefined'?require('./intent.js'):root.YanwaiIntent;
  const readonly = /只(?:出|交|给|需要)(?:一份)?(?:审查|检查|评估)?报告|只(读|看|排查|分析|要分析|解释|评[估审]|检查|提建议|要方案|需要.*?方案|给.*?方案|做.*?设计)|(?:别|不许|不要|不能|禁止|无需|暂时不|先不|不准|不得|不)(?:去|直接|实际|现在|再|动手)?(?:改(?:任何|动)?(?:代码|项目|文件|仓库|源码|程序|实现|原文)?(?=[，,。？！；\s]|$)|动(?:代码|文件|项目|仓库|源码|手)|修复|写代码|实现|执行|落地|做改动)|read[ -]?only|do not (?:edit|modify|change)/i;
  const restricted = /(?:别|只[能许读说看改做写给需]|不要|不得|别[再把给加改删写发动用提做上说设让]|不能|禁止|保留|不允许|不[要能可许动改加删用得]|必须|仅[限需]|不超过|不影响|保持|原[样封]|先不|避免|限于|不准|至[少多]|最多|不[超高低多小]于|不提供|无需|[Dd]on't|[Dd]o not|[Ww]ithout|[Oo]nly)/;
  function pick(raw) {
    const choose = id => topics.find(r=>r[0]===id);
    if(/(?:用|换成|换作)(?:英文|英语|日语|日文|法语|德语|韩语)(?:怎么说|表达|写|说)/.test(raw))return choose('translate');
    if(/(?:做|拍|制作|剪|生成|创作|录|出).{0,32}(?:视频|短片|片子|宣传片)|(?:笔记|文章|资料).{0,18}(?:播客|口播|开场白|演讲稿)/.test(raw)&&!/(?:视频|短片).{0,20}(?:工具|编辑器|生成器|插件|播放器|网站|软件开发)|(?:视频|短片).{0,10}(?:类似|一样|那样).{0,10}(?:应用|工具|产品|插件)/.test(raw))return choose('writing');
    // Prefer the deliverable to the kind of reference material supplied with it.
    if(/(?:重开|重启|再打开|保存后|重载|刷新后).{0,18}(?:没了|没保存|丢失|不见|丢了|还原了|消失)/.test(raw))return choose('bug');
    if(/(?:错误日志|异常日志|日志报错|报错记录|错误堆栈|崩溃日志)/.test(raw)&&!/闪退|崩溃/.test(raw))return choose('bug');
    if(/脚本/i.test(raw)&&/(?:文件|命令行|批量|目录|扫描|数据|运行|执行|部署|转成|转换|定时|改名|备份|python|node\.?js|shell|bash|\.sh|powershell)/i.test(raw)&&!/口播|拍摄|短视频|广告|分镜|报错|失败/.test(raw))return choose('automation');
    if(/(?:长文|文章|文案|文稿|句子|段落|这段话).{0,15}(?:口语|自然|简短|短[一了点]|通俗|润色|人味)/.test(raw)&&!/教我|解释|怎么理解/.test(raw))return choose('voice');
    if(/(?:短视频|口播|解说|分镜|拍摄|广告).{0,8}脚本/.test(raw))return choose('writing');
    if (/(?:做|写|开发|实现|搭建|造|打造|复刻|搭).{0,50}(?:工具|插件|软件|客户端|应用|程序|助手|app\b|网站|小组件)/i.test(raw) && !/(?:文案|文章|教程|说明书|评测|脚本|介绍|广告|宣传片).{0,8}$/.test(raw) && !/优化|改进|修复|评审|审查|重构|报错|查一下|对比|翻译成/.test(raw))return choose('product');
    if (/(?:动效|过渡动画|交互动画|转场|动画曲线|弹簧动画)/.test(raw)&&!/拍|插画|特效片|短片|分镜/.test(raw))return choose('ui');
    if (/(?:配图|组图|内页|封面|杂志排版|图文海报)/.test(raw)&&!/文案.*不.*图片|代码|程序|脚本/.test(raw))return choose('illustration');
    if (/留存|流失|次日|转化|复购|注册.*(?:回来|回访|不用)|第二天.*(?:不来|没来|不回|没回|不用|没用|不再)/.test(raw)&&/分析|为什么|原因|排查|数据|怎么|为啥/.test(raw))return choose('research');
    if (/(?:项目|代码库|仓库|模块|程序|改动|工程|代码|提交).{0,9}(?:检查|审查|复查|体检|过一遍|审计)/.test(raw)&&!/测试|报错|错[误了]|故障/.test(raw))return choose('review');
    if (/提示词|prompt/i.test(raw)&&/生成|空泛|太空|太泛|不准|质量|没用|不够具体/.test(raw)&&!/插画|画一|绘画|图片生成|图像生成/.test(raw))return choose('verify');
    if (/翻译成|译成|英译中|中译英|翻成|中英双语/.test(raw))return choose('translate');
    if (/(?:代码|合并请求|这次提交|这个 PR).{0,4}(?:检查|审查|评审)|检查一下.{0,8}(?:代码|改动|提交)/i.test(raw))return choose('review');
    if (/(?:^|[^审排检调复探核])查一下|调研|对比.*(款|家|方案|软件|区别|优缺点)|找出.*(哪|数据)|调查|梳理.*(市场|竞品|行业)/.test(raw))return choose('research');
    if (/推荐|给我挑|值得买|找几(首|个|本|家|部|条)|有哪些.{0,15}(适合|好用|实用)/.test(raw)&&!/推荐(系统|功能|算法|模块)|写.{0,12}推荐/.test(raw))return choose('recommend');
    if (/怎么.*描述|不知道.*怎么(说|问)|专业词|专业术语|帮我.*词汇|换个说法/.test(raw)) return choose('general');
    if (/(写|发|起草|改|回复|编).{0,18}(邮件|道歉信|总结信|宣传文案|通知|回复|说明信|工作汇报|脚本|文章|小红书|分享文案|解说词|演讲稿|说明文档|周报|故事|标题|公众号|口播|朋友圈|短信)/.test(raw) && !/脚本.*(报错|运行|处理|执行|代码|导出|数据)|python|shell/i.test(raw)) return choose(/口语|人味|AI\s*味|润色|改写/i.test(raw)?'voice':'writing');
    if (/(讲讲|讲解|解释|教我|通俗|学会|入门|初学|教会)/.test(raw) && !/代码(库|路径)|闪退/.test(raw)) return choose('learn');
    if (/核实|实测|验收|说.*(修好|修复|通过)|真假|真的修/.test(raw)) return choose('verify');
    if (/(做|写|搭|加|开发).{0,12}(工具|应用|脚本|小程序|插件|软件|程序|app|网站|功能|系统|助手|机器人|服务|小组件)/i.test(raw) && !/脚本.*报错/.test(raw)) return choose('product');
    if (/\b(review|code review)\b|评审|审查|只检查|只找问题|只做审计/i.test(raw)) return choose('review');
    if (/演讲|周报|会议|纪要/.test(raw)&&/整理|总结|汇总/.test(raw)) return choose('recap');
    if (/计划|行程|攻略|安排|规划/.test(raw) && !/项目|代码|页面|通宵|睡觉|明早|重构/.test(raw)) return choose('plan');
    return topics.find(r=>r[1].test(raw)) || choose('general');
  }
  function reference(id) {
    const r = library[id] || library.align;
    return {id,title:r[0],name:r[1],source:r[2],url:r[3],summary:r[4],point:lenses[id]};
  }
  function constraints(raw) {
    return raw.split(/[。！？\n；;]+/).map(s=>s.trim()).filter(s=>s&&restricted.test(s));
  }
  function protect(raw) {
    const people=raw.match(/(?:程序员|家人|妈妈|父母|小朋友|爸爸|老人|工程师|老年人|老爸|老妈|学生|产品经理|客户|家长|老板|同事|同学|新手|初学者|实习生|零基础|[一二三四五六七八九十]+年级|[一二三四五六七八九十两]+[条天页岁小时分个版次本篇首组段])/g)||[];
    return people.concat(raw.match(/(?:[A-Za-z_@][\w.\-/:]*\d[\w.\-/:]*|[\d]+(?:[.：:\/-]\d+)*(?:[%％倍秒张个篇次天小时分钟元条行人岁页步字万块周年月日MBGkK]+)?|[A-Z][A-Z_]{1,}(?:\.[A-Za-z]+)?|[A-Za-z][\w-]*\.[A-Za-z]{1,8}|“[^”\n]{1,120}”|「[^」\n]{1,120}」|《[^》\n]{1,120}》|`[^`\n]{1,100}`)/gu)||[]).map(x=>x.trim());
  }
  function refsFor(topic,raw,ro) {
    let ids=topic[2].slice();
    if (topic[0]==='verify'&&/提示词|prompt/i.test(raw)) ids=['empirical','reframe'];
    if (topic[0]==='product'&&/保存|复制|缓存|重用|复用|存储|重新生成|版本/.test(raw)) ids=['state','behavior'];
    if (topic[0]==='research'&&/注册|留存|流失|转化|复购/.test(raw)) ids=['empirical','contrast'];
    if (ro && ['crash','bug','performance','refactor','state','product'].includes(topic[0])) ids=['trace','prove'];
    if (topic[0]==='general' && /描述|专业|术语|怎么说/.test(raw)) ids=['reframe','vocabulary'];
    if (topic[0]==='ui' && /动效|弹|顿挫|滚动/.test(raw)) ids=['experience','vocabulary'];
    if (topic[0]==='autonomous' && /验证|实测|测试|跑通/.test(raw)) ids.push('prove');
    if (topic[0]==='bug' && /保存|重开|重启|数据|丢失/.test(raw)) ids.push('state');
    if (topic[0]==='product' && /自动化|定时|自动|批量/.test(raw)) ids[1]='repeat';
    return ids;
  }
  // Specific lenses give both engines useful diagnostic moves. They never see past drafts.
  function focusGuide({id,raw,k,ro,guide}) {
    const one=(...xs)=>xs[k%xs.length];
    if(id==='automation'&&/脚本/.test(raw)&&/目录|文件|批量|改名|备份|转换|转成/.test(raw))return one(
      '说明输入范围与输出位置，先用小样本预览哪些文件会受影响。处理同名、格式不支持和执行中断的情况。用副本试跑并再次执行，核对结果、失败清单与原件是否按要求保留。',
      '用正常文件、同名文件和无法处理的文件各走一次流程，说明命令和预期输出。保证重试不会破坏已有结果，给出可直接使用的脚本和运行示例。');
    if(id==='voice'&&/改短|精短|精简|短一点|短点|字以内/.test(raw))return '确定读者看完必须知道的那件事，把它提到前面。优先删套话、重复解释和同义修饰，保留原稿的事实、数字、措辞限制和语气。交付可直接替换的短稿。';
    if(id==='review')return one(
      '从高频操作和容易损失数据的路径查起。每个问题标明文件位置、触发步骤和影响，用反例排除误报。报告按严重度排序，分开写已复现和待查项。',
      '从外部入口追到数据落盘和返回给用户的结果，检查错误与重试路径。只报告能定位到代码和可观察后果的问题，说明未覆盖的范围。',
      '从最严重的后果倒推它需要的触发条件，对照源码找出成立或不成立的证据。按影响给出复查路径，明确证据不足的地方。'
    )+(ro?'只读检查，不改动项目。':'');
    if(ro)return guide;
    if(id==='ui'&&/动效|过渡|转场|弹簧|动画/.test(raw))return one(
      '慢放找出起步、转折和停下时最突兀的一帧。按手势和运动距离调节加速与收尾，让下一段从上一段停下的位置接着走。原速下中途打断并反向操作，检查有没有跳变或等动画结束才能点的情况。',
      '先让主要动作在触发时立即回应，次要元素跟随它的方向和节奏。连续触发和中途撤销时，保持位置与速度连贯，别让用户等画面追上操作。');
    if(id==='ui'&&/高级|精致|漂亮|好看|质感|美观|设计感|更耐看|丑|太乱|杂乱/.test(raw))return one(
      '对照用户最常做的事和页面当前最抢眼的元素，找出抢走注意力的次要信息，降低它的对比度。用对齐、字重和组间留白理顺视线。保留现有操作，用同一份真实内容对比改前改后，检查长标题会不会把重点挤走。',
      '从用户进入页面到完成主要操作走一遍，找出视线犹豫或来回跳的位置。让相关内容共用对齐基准，收掉抢眼的次要装饰，用间距区分组内和组间。保留功能并检查窄窗口和真实长文案。',
      '先把原页面和改稿放在相同尺寸下，快速扫一眼能否说出页面用途与下一步。围绕这一点统一文字层级、间距与对齐，减弱干扰主操作的元素。逐一检查原有操作还能找到。');
    if(id==='crash')return one(
      '沿原操作复现闪退，对照正常运行的记录，从崩溃堆栈回溯到状态第一次出错的位置。只改可疑条件确认因果。修正共同原因，检查其他入口，补一条旧版会失败、新版能通过的回归测试。无法复现就说明缺什么证据。',
      '先找到在同样条件下不闪退的相邻操作，比较两条路径的第一处分歧。验证假设后修掉根因，用相同异常状态测其他入口，确认原操作能完成且数据正确，留下回归用例。',
      '写一条能触发原闪退的最小回归用例，先在旧版确认失败。沿现场记录定位异常状态的来源，从源头修复。再走一遍正常路径和共用逻辑的其他入口，核对结果和数据，避免只吞掉异常。');
    if(id==='performance'&&/搜索|检索|联想|查找|筛选/.test(raw))return one(
      '把按键到输入框显示文字、输入到正确结果出现分开计时，定位阻塞发生在哪一段再优化。用同一批数据连续输入、删除和清空，给出改前改后的耗时对照，确认迟到的旧结果不会覆盖新关键词。',
      '录下快速修改关键词的全过程，区分主线程被占用和等待结果。只处理测到的瓶颈，用同一串输入复测前后时延，核对最终列表的内容和顺序。');
    if(id==='performance'&&/导出|报表|Excel|CSV/i.test(raw))return '按读取、转换和写出分别计时，先减掉最耗时阶段里的重复工作。用同一份数据和环境测改前改后耗时，再核对行数、顺序、单元格内容和文件格式。';
    if(id==='voice')return one(
      '从原文找出最像作者自己说的一句，沿用它的语气和节奏。把空泛评价换成原稿里已有的动作或细节，删去重复解释和刻意升华的结尾。不编经历，不改变立场。读出声，改掉日常聊天里不会说的话。',
      '设想作者正在当面把这件事告诉原来的听众。保留作者的偏好、犹豫和用词，把像宣传稿的句子换成直接表达。只用已有事实，删掉任何换个话题也能照用的句子。',
      '先留下作者最有辨识度的判断和原话，围绕它重排句子。用具体动词代替抽象标签，删掉整齐的排比和总结腔。保持原意和真实语气，给出可直接替换的全文。');
    if(id==='research'&&/留存|流失|注册|次日|第二天|复购|转化/.test(raw))return one(
      '先说清统计对象和回访口径，排除观察时间不足与漏记。按注册时间和来源分组，对照回来与没回来的用户首次操作，找出差距最大的环节。把相关性与原因分开，给出能推翻首要猜测的验证办法，数据不足就列明缺口。',
      '把首次进入到下次回访画成一条行为路径。比较同一批用户在各环节的流失，先排除渠道构成和统计错误。对主要分歧给出可用数据区分的解释和最小实验。');
    if(id==='product'&&/英语|词汇|阅读|读书|背单词/.test(raw))return one(
      '先做通一次从选到合适的内容、遇到生词继续读，到下次接着看的过程。按读者已有基础选材，解释只在需要时出现。拿一段没读过的短文试用，观察哪里最容易放弃，再根据卡住的位置调整难度。',
      '从读者今天只想读一小段的情境出发。让他不用先做设置就能看到合适的内容，看不懂时获得最少但够用的提示。中途退出再回来，检查能否从上次停下的位置继续。');
    if(id==='product'&&/参考|视频|照着|一样|复刻|参照/.test(raw)) {
      let steps='先按参考材料还原从输入、触发到拿到结果的每个可见状态，区分演示里已有的交互和我额外要求的功能。';
      if(/复制|存储|保存|能存|重用|复用|重新生成/.test(raw)) steps+=/重新生成|重用|复用/.test(raw)?'用同一句话验证能直接取回旧结果，主动重做才生成新版，旧版仍可用。':'用一条真实输入跑完保存或复制，逐字核对取出的内容。';
      else steps+='用同一组输入从头跑一遍，逐步对照参考材料说明差异。';
      if(/复制/.test(raw))steps+='把复制的内容粘贴到空白处核对。';
      return steps;
    }
    if((id==='recommend'||id==='research')&&/开源|自托管|部署/.test(raw))return one(
      '逐个核对项目仓库、许可证、近期维护和官方安装文档。按相同环境比较安装依赖、资源需求、外部服务和数据迁移难度，指出最值得先试的项目，给出跑通一条典型流程的最短路线。',
      '从实际使用必须完成的任务倒推筛选条件。查仓库与部署说明，区分本地版本能用和依赖云服务的能力。说明淘汰理由、试用顺序及试错成本，附原始链接。');
    if(id==='writing'&&/邮件|回信|回复/.test(raw))return one(
      '按收件人最关心的事重排材料。开头说清已确认的结论，再写需要对方决定什么、下一步由谁做。逐条回查原文，删掉不宜外发的信息，没定的时间或承诺不要写死。交付主题和可直接发送的正文。',
      '按收件人需要了解、需要确认和无需知道的内容筛选材料。把最重要的请求提前，区分确定事项和待讨论事项，逐项核对事实与保密要求，给出完整邮件。');
    if(id==='writing'&&/小红书|朋友圈|社交媒体|公众号/.test(raw))return one(
      '从读者能认出的一个日常动作切入，写出想法和实际行为之间的落差。沿着具体场景追问为什么，给一个能让人尝试的微小改变。标题要点中矛盾，正文像说给朋友听，不虚构亲历和统计。',
      '用一句贴近日常的疑问开篇。选一个会让人改变看法的细节，把原因写进过程，删掉正确却没用的劝告。结尾让读者能说出自己的经历，交付标题和正文。');
    if(id==='illustration'&&/配图|组图|封面|杂志|内页/.test(raw))return one(
      '先把原稿拆成一页一个观点，封面提取最有张力的内容做视觉焦点。内页沿用同一网格、字体层级和色调，根据论据切换大图、细节和留白。拼在一起检查节奏，逐页按发布尺寸核对文字与图意。',
      '先做封面和内容最密的一页，找出两者都适用的版心与图文比例。其余页面随叙事调整疏密，避免只替换同一模板里的文字。排成整组后核对信息顺序、可读性与原稿。');
    if(id==='verify'&&/提示词|prompt/i.test(raw))return one(
      '挑出几条改写前后几乎没差别的原话，沿任务识别、方法选择和最终措辞定位空话从哪一步出现。改完用同一组原话盲比，标出每版新增了什么可执行的判断，剔除擅自添加的条件。再拿没参与调整的新例子复验。',
      '挑一条生成失败的原话，删掉结果里放到其他任务也能用的句子。根据剩下的信息改写生成规则。用相同模型分别执行新旧提示词，核对产物在哪些细节上真的有改善。');
    return guide;
  }

  const readOnlyRequest=s=>readonly.test(intentTools.constraints(s))||intentTools.defersRepair(s);
  function plan(raw, previous=[], version=0) {
    raw=String(raw||'').trim();
    if (!raw || raw.length>5000) throw Error('请输入 1 至 5000 个字符');
    const topic = pick(raw), id = topic[0], ro = readOnlyRequest(raw);
    const k=Math.max(0,Number(version)||0);
    const direction = k % 3;
    const refs=refsFor(topic,raw,ro);
    let guide = ro && ['crash','bug','performance','refactor','state','read','product','review','ui','verify'].includes(id)
        ? ['沿原操作还原问题，列出触发条件和可验证的原因假设。区分已有证据和待验证项，只给分析结论与排查步骤，不修改代码。','只读比较现状和预期，列出可能推翻推测的证据和最小验证步骤，给出判断依据。','在限定范围内找最关键的现象和反例。区分已经核实的事实和需要更多信息的推测，保持原内容不变。'][direction]
        : topic[3+direction];
    if (ro && ['crash','bug'].includes(id)) guide=['只分析。沿触发操作和已有日志定位首次偏差，给出最小复现步骤、原因假设和验证办法，不作修改。','对照出错和正常操作，逐步排除假设。给出最可能的原因、证据和仍缺什么信息，只读不修。','找出能证伪各个推测的信号，列明已知事实和还需采集的记录，不做改动。'][direction];

    if(id==='illustration'&&/胶片|复古|相机|摄影|照片/.test(raw)) guide='用取景、光源方向、明暗和画面颗粒来表达想要的气氛。点出能让人看懂主体动作的一个细节，保留给定的场景与风格，避免加无关元素。';
    if(!ro&&id==='performance'&&k===0)guide='用相同输入测现状，沿完整流程分段计时找最大瓶颈，优先减少重复工作。最后要给改前和改后的实际耗时对照，确认内容和格式都没变。';
    if(id==='general'&& /说不|说不清|描述|说不出来|不知道怎么|专业词/.test(raw)) guide='帮我用准确的专业词描述想要的效果。结合上下文给出几种可能的意思和前后差别，先让我选接近的一个，再据此改写，不臆测所指。';
    if (id==='general' && /^(请|你|帮我|帮忙|你帮我|麻烦你|帮我把|可以|能不能)*(优化|改|整理|处理|看看|改进|弄)(下|好|一下)?(这[个里些]|它)?(吧|下|一下)?[？。！]?$/u.test(raw)) guide='先看上下文能否判断需要优化的对象、现状和想要的效果。如果不足，问我一个能确定方向的问题，不要假定对象是代码、界面或文案。';
    if(id==='product'&&/新增|加个|加一|支持|添加/.test(raw)) guide+=' 保持已有功能。';
    if(!ro&&id==='bug'&&/关.*打开|重开|重启/.test(raw)) guide='用一条已知内容复现保存、关闭和重开，对比写入和读取的实际结果，定位信息最先丢失的环节。修复后彻底退出重开，逐项核对，再编辑一次验证。';
    if (ro&&id==='ui') guide='在用户给定的范围内审视页面，指出最影响阅读和操作的问题，各给出依据、调整建议和验证办法。只交付意见，不动项目。';
    if (ro&&id==='performance') guide='只分析耗时。固定输入与计时口径，分阶段测量，按实测值定位瓶颈。给出建议、依据和验证步骤，不修改现有实现。';
    if (ro&&id==='product') guide='给出方案，说明谁来用、最重要的一条流程、结果和风险。明确边界与检查办法，暂不动手开发。';
    if (id==='general'&&/怎么|如何|怎样|改善|处理|^为啥|^为什么/.test(raw)&&!/说不|描述|怎么说/.test(raw)) guide='先确认影响判断的条件，列出最有可能的原因，给几个能逐步尝试的办法。每个办法都要说明操作、预期变化和如何决定下一步。';
    if(id==='learn'&&/孩子|小朋友|年级/.test(raw)) guide='让讲解者从孩子能观察到的生活现象讲起，使用符合年龄的词，解释关键概念和因果关系。如果使用类比，指出类比不成立的地方。最后用另一个日常现象检查理解。';
    if(id==='learn'&&/面试/.test(raw)) guide='用一次真实面试里可能遇到的问题开始，按我的语言基础给简短示范。再提问让我自己回答，根据我的回答指出最值得修正的地方，继续下一轮练习。';
    if(id==='plan'&&/行程|旅行|旅游|路线|游[，。 ]|去哪玩|游玩/.test(raw))guide='按照出行对象和总预算规划路线。逐天安排顺路的地点、交通、预计步行量、休息和花费，最后核对总数，写清必要假设和备选安排。';
    guide=focusGuide({id,raw,k,ro,guide});
    // Category suggestions are for fallback and reference browsing only.
    return {raw,id,k,refs,ro,guide,prior:previous.slice(0,32),key:normalizeKey(raw),temperature:k===0?0.21:0.57};
  }
  function parse(generated) {
    const rows=String(generated||'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/[*#`]/g,'').split(/\n+/).map(row=>row.trim()
      .replace(/^(?:(?:第一行|第二行|标题|目标|正文|做法|要求|提示词|具体要求|说明|改写|操作|内容|具体步骤|执行步骤|任务|验收标准|优化目标|任务目标)\s*[：:]\s*|\d+[.、]\s*|[-•]\s*)+/,'')
      .replace(/；\s*\d+[.、]\s*/g,'。').replace(/；/g,'。').trim()).filter(Boolean);
    if(rows.length===1){
      const parts=rows[0].match(/^(.{4,86}?[。！？])(.+)$/u);
      if(parts) return [parts[1],parts[2]];
    }
    const goal=rows.shift()||'';
    let body=rows.map((s,i)=>i===rows.length-1?s:end(s)).join('\n');
    return [goal,body];
  }
  const end = s => /[。？！.!?][”’」]?$/u.test(s)?s:s+'。';
  const slim = s => s.toLowerCase().replace(/[\s，、,。.!！?？；;：:“”「」《》『』‘’"']/gu,'');
  function fallback(plan) {
    let {raw,id,guide,k,ro}=plan;
    let core=raw.replace(/^(?:麻烦你|请你|能不能|我想让你|请|可以|帮忙|帮我|给我|麻烦|你能)(?:帮我|帮忙|把)?/u,'').trim();
    if (!core) core=raw;
    let title=core.length<=35 ? end(core) : '按下面的要求完成这件事。';
    let body=core.length<=35?guide:raw+'\n'+guide;
    if(id==='general'&&/上下文能否/.test(guide)){title='先弄清楚我想改进的是什么。';body='从前面的对话和材料里找出对象、现状和预期。如果还不能判断，先问我一个会改变做法的问题。明确方向后，给出最有帮助的改进和可以核对的前后差别。';}
    if(id==='general'&&/说不|描述不|怎么描述/.test(raw)){
      title='帮我把这个感觉说清楚。';body='我现在只能形容成“'+normalized(raw)+'”。先从上下文判断我在说什么，给出几种可能的理解，用具体例子说明差别。等我选出最贴近的一种，再把它写成明确的要求。';
    }
    if (!ro && id==='crash' && /^(?:帮我|给我|请|能不能|麻烦你|我想)?(?:修复|修一下|解决|处理|优化|修好|解决掉)?(?:一下|这个|下)?(?:闪退|崩溃)(?:问题|的情况|了|吧)?[。？！!？]?$/u.test(raw)) {
      title=['修好这次闪退，并防止同类问题复发。','找出闪退的共同诱因，修好所有受影响的入口。','让这次闪退成为一条能拦住回归的用例。'][k%3];
    }
    if (!ro && id==='ui' && /^(帮我|请|想)?把?这?个?页面(做的|做得|做|改的|改得|改)?(更|再)?(高级|好看|美观)(一?点|一些)?[。！!]?$/u.test(raw))
      title=['让这个页面的重点一眼可见，细节更精致。','让用户看得清重点，也知道下一步点哪里。','理顺这个页面的阅读顺序和操作层级。'][k%3];
    if(ro&&id==='crash'){title=raw.length<=44?end(raw):'只排查闪退的原因，保持代码不变。';body=(raw.length>44?raw+'\n':'')+guide;}
    else if (ro) {title=raw.length<=44?end(raw):'按要求分析现状，保持原内容不变。';body=(raw.length>44?raw+'\n':'')+guide;}
    return {title,body};
  }
  const methodFacts=p=>p.personal?.style==='blend'?[p.personal,...(p.personal.also||[])].map(m=>m.principles?.trim()?m.principles+"\n"+(m.tips||""):m.text).join('\n'):'';
  const amounts=s=>s.replace(/\s/g,'').replace(/(?<=\d)[,，](?=\d{3}(?:\D|$))/g,'').match(/\d+(?:\.\d+)?(?:%|％|秒|天|元|字|行|倍|页|分钟|小时|毫秒|微秒|千克|公斤|帧|万|毫升|条|篇|人|次|个|℃|年|月|日|公里|米|[Mm][Ss]|[Pp][Xx])/g)||[];
  // The source request, not the nearest library card, determines the result.
  function forService(p,offline=false,focus='') {
    const request=focus?[focus]:[
      '你替用户向另一个 AI 交代任务。成稿只写改好的请求，不执行任务，不给出答案、示范成品、开场白或思考过程。让人可以直接复制去用。',
      offline?'先判断用户最终想拿到什么，哪些只是素材、例子、症状或限制。抓住原话中会改变做法的那个细节。想一想另一种看似合理但会让用户失望的结果，用具体措辞排除它，不要写出这段分析。':'想清楚实际要交付什么，分清素材、例子、症状与硬要求。找到哪个细节会改变做法，想一想用户在哪个具体场景下才会觉得问题解决了。用这点完善原话。不要展示分析。',
      '用熟人之间说话的语气，句子顺口，意思紧凑。不要重复问题、反复说“请”、加对方没提过的禁令，或写“结合上下文、信息不足再问我”等通用尾巴。优先写一个对这个任务有用的判断，别指定方案。',
      '沿用原话的口吻和立场，保留名称、原文引语、数值、对象、受众、明确限制和执行范围。不要把猜想当成事实，不替用户指定工具、功能、原因、负责人、数量或指标。原话没有交代由谁处理、哪天完成、材料是否到手，就不补写这些事实。用户没要求追问，就别在末尾追加索要材料、确认细节或等候回复的话。',
      p.polish?'篇幅服从编辑需要。把核心要求连成自然的一小段，只保留会影响润色结果的内容。':'内容够清楚就少改。简单要求一句话说完就停，不要再解释这句话。复杂任务可分段，关键动作或取舍要紧贴此事。如果把对象换掉还通用，就删掉那句。不要套通用流程、检查清单或总结。'
    ];
    if(!focus)request.push('以下是可组合的方法库。按这次真正要交付的东西，挑出最相关的两三个互补角度，简单任务只用必要的。用它们发现原话没点透的具体取舍，融在同一段自然的话里。不要复述方法、罗列步骤或把猜测写成事实。不要把创作任务改成产品开发或验收。',catalog);
    if(p.stop)request.push('用户在叫停。只用一句话表达停止当前工作，不影响以后其他对话。不追加盘点、解释、追问、删除或任何善后工作。');
    if(!p.polish&&(p.id==='writing'||p.id==='voice'||p.id==='translate')){
      request.push('认清素材、成品、对象和媒介。让助手直接创作成品。参考作品只提取合适的表达手法，考虑读者或观众从哪里被吸引、该看懂什么。不要强行加例子或故事，不给字幕、脚本等加项目验收。');
    }
    if(p.id==='ui')request.push('考虑这个页面上谁在找什么，用能具体描述的排版、对比、层级或交互细节表达。不要无故要求更换配色或布局。');
    if(p.id==='translate')request.push('请用中文告诉译者要翻译哪句原文、给谁看、想传达的分寸感。保留待译的原话，不要直接译出答案。');
    if(p.id==='writing'&&/(?:视频|短片|剪辑|宣传片|分镜|拍摄)/.test(p.raw))request.push('先分清是拍片、介绍已有作品还是开发工具。需要成片时，从观众为什么愿意看下去出发，想清楚参考片值得学的是哪个表现手法、自己的内容用什么画面来讲。不要虚构素材里的细节。');
    if(p.ro&&!p.stop)request.push('只做分析或建议，不实施变更，清楚说出边界。');
    if(p.k&&!p.stop)request.push(['重新组织，直接写出最容易误解的地方。','这次重写，换一种真正不同的切入点，抓住原话中被忽略的细节。','这次重写，从用户无法接受的结果倒推关键要求，省略通用步骤。','这次重写，保留有用的具体信息，尽量用更短的话表达。'][p.k%4]);
    request.push('输出格式：首行仅写所选方法代号，用英文逗号隔开并包在双中括号内，比如 [[代号,代号]]。从下一行开始写用户能直接发给助手的请求。开头用“请”或“帮我”等自然的请求语气。先读一遍，去掉官话、重复、与此事无关的验收和多余追问。不能把请求本身做完。');
    return {system:request.join('\n'),user:clean(p.raw)};
  }
  function compactRequest(title,body){
    return !body && title.length>=6 && title.length<=150 &&
      (/^(?:润色|改成|起草|精简|帮.{1,14}?(?:写|拟|起草|回|整理|改)|请|帮我|给我|替我|麻烦|想请|把|为|用|将|写|拟|整理|找出|分析|梳理|列出|比较|调整|修改|检查|提供|解释|设计|改写|提炼|翻译|保留|做|生成|根据|从|让|先|围绕|按|基于|推荐|给.{1,14}(?:写|起|拟|做))/.test(title)||/^(?:我)?想(?:用|给|向|让|为)[^。！？!?]{1,40}(?:解释|讲清|讲明|介绍|说明|讲解|举例|说清)/.test(title)||/^[^。！？!?]{2,80}[，,：:]\s*(?:请你?|帮我|麻烦|替我|给我)(?:先|再)?(?:回|写|拟|起|想|取|改|查|整理|回复|分析|比较|解释|把|看|处理|解决|设计|翻译|润色|将|做|找|判断|评估|优化|调整|核对|总结|列出)/.test(title));
  }
  const canonicalLimit = s=>slim(s)
    .replace(/(?:不要|别|不必|无需|不用|不)(?:直接|先)?(?:给我|给出|下|给)(?:最终|明确)?结论/g,'不给结论')
    .replace(/(?:不要|不许|不得|不能|别|禁止|不)承诺(?:任何)?(日期|时间|排期|期限)/g,'不承诺$1')
    .replace(/(本地草稿|草稿|原始文件|原文件|本地数据|历史记录)不被删除/g,'不删$1')
    .replace(/(?:不要|不得|别|不)删(?:除)?(?:任何|已有的?|原有的?)?/g,'不删')
    .replace(/(?:不必|无需|不用|不需要|不要|不得|别|不)(?:提|写|解释|说明|交代)(?:及|明)?(?:任何|具体)?(?:事由|原因|理由)/g,'不写原因')
    .replace(/(?:请勿|不要|不得|不许|不准|禁止|别)(?=写|说|加|改|提|编|删|动|用|讲|透露|展示|增加|改变|泄露|暴露|解释|剧透|使用)/g,'不');
  function fromService(p,answer,engine){
    const result=String(answer||'').replace(/<think>[\s\S]*?<\/think>/gi,'').replace(/^\s*```[^\n]*\n|\n```\s*$/g,'').trim();
    if(!result||/<think>|^\s*(我(?:已经|无法)|好的[，！]|作为一名|当然可以|以下是[为你])/i.test(result))throw Error('模型没有返回可直接使用的提示词，请重试');
    const unwrap=s=>s.trim().replace(/^#{1,4}\s+/,'').replace(/^\*\*(.+?)\*\*$/,'$1').replace(/^(?:目标|提示词|做法|具体要求|要求|任务|标题|正文|改写后)[：:]\s*/,'').trim();
    const lines=result.split(/\n+/).map(unwrap).filter(Boolean);
    let title=lines.shift()||'', body=lines.join('\n');
    if((!body||title.length>90)&&result.length>24){
      const split=title.match(/^(.{4,84}?[。！？!?])\s*(.*)$/u);
      if(split){title=split[1];body=[split[2],body].filter(Boolean).join('\n')}
    }
    if(!title||title.length>160||(!body&&!compactRequest(title,body))||result.length>12000||/([\s\S]{15,120})\1/u.test(body))throw Error('模型返回的内容不完整，请再生成一次');
    body=body.replace(/；/g,"。");
    // Discard editorial directions, never let them become part of the copied instruction.
    if(!/示例内容|新任务里|两行纯文本|改写方法|编辑要求|编辑选择/.test(p.raw)){
      body=body.split(/(?<=[。！？])|(?=\n)/).filter(s=>!/(?:示例内容|示例里|示例中).{0,18}(?:新任务|带入|照搬|带到)|(?:不要|别|禁止)(?:把)?(?:示例|例子).{0,10}(?:任务里|带到|照搬)|只(?:输出|返回)(?:两行|成稿)|(?:下列|上述)(?:方法|要求)是可选|供编辑选择|不写出方法名|可选的切入点/.test(s)).join('').trim();
      if((!body&&!compactRequest(title,body))||/只返回能复制走的成稿|^供编辑|示例内容.{0,12}新任务|系统指令要求/.test(title+body))throw Error('结果中混入了编辑说明，请重新生成');
    }
    if(p.id==='crash'&&!p.ro&&!intentTools.repairChoice(p.raw)&&/优化|修|解决|处理/.test(p.raw)){
      if(!/偶尔|间歇|偶发|频繁|每次|必现|偶现|有时|随机/.test(p.raw)){
        title=title.replace(/间歇性|偶发性?|频繁|随机性?/g,'');
        body=body.replace(/(?:这次|这起|这个|当前的)?(?:间歇性|偶发性?|频繁|随机性?)(?=闪退|崩溃)/g,'');
      }
      title=title.replace(/^(?:请)?让我(?:来)?/,'请');
      if(!/(?:修好|修复|修正|解决|消除|排除).{0,20}(?:根因|出错|问题|崩溃|异常|故障|闪退|触发|原因)|(?:修复|修正|修好|修掉|消除)(?:后|前)/.test(title+body)){
        if(!/修好|修复|修正|解决|消除/.test(title)){
          if(/^(?:请你|帮我|请|给我|麻烦你)?(?:处理|优化|修复|解决|修好)(?:一下|下)?(?:这个|这次)?(?:闪退|崩溃)(?:问题)?[。！]?$/u.test(p.raw))title='定位并修复'+(/崩溃/.test(p.raw)?'崩溃':'闪退')+'的根因。';
          else body=end(body)+'确认触发条件后修复共同原因。';
        }
      }
      if(!/回归|旧版.{0,15}新版|修复前.{0,15}修复后/.test(body))body=end(body)+'补一条修复前会失败、修复后能通过的回归测试。';
    }
    if(!/手机|安卓|移动端|iOS|Android|iPhone|iPad|平板/i.test(p.raw)&&p.id==='crash'){
      body=body.replace(/手机型号[和、，与]系统版本|手机型号|手机系统版本|手机系统|手机设备信息/g,'运行环境');
      if(/手机|安卓|iOS|Android|iPhone/i.test(title+body))throw Error('模型假定了未指定的平台，原话已保留。请重试');
    }
    if(p.id==='product'&&/视频|参照|参考/.test(p.raw)&&/能存|复用|重用|还要|需要|支持|加[个一上]|复制/.test(p.raw)){
      body=body.replace(/(?:别|不要|不得)[^。]{0,5}(?:把)?(?:视频|演示|参考)[^。]{0,20}(?:没|未|以外)[^。]{0,20}(?:功能|要求|交互)[^。]{0,7}。/g,'视频里没演示但我明确提出的功能也要实现。');
    }
    const all=title+body;
    if(p.ro&&/修复后|实现后|修好后|调整后|重构后|并修复|(?:然后|并|再|直接)(?:修改|实现|修复|部署|提交)/.test(all.replace(/(?:不|别|禁止|无需|不用|不准|不得|不要)(?:直接|去|立即|再)?(?:修改|实现|修复|改动|部署|提交)/g,'')))throw Error('结果越过了只读要求，请重新生成');
    const known=new Set(amounts(p.raw+'\n'+methodFacts(p)));
    if(amounts(all).some(n=>!known.has(n)))throw Error('结果添加了未指定的数值，已拦下。请重新生成');
    // Preserve hard limits and literals verbatim without overwriting a good model-written goal.
    const lost=p.stop?[]:requiredClauses(p.raw,all,p.ro);
    if(lost.length)body+=(body?'\n':'')+end(lost.join('。'));
    return {raw:p.raw,key:p.key,topic:p.id,title:end(title),body:body?end(body):'',mode:'service',engine,refs:p.refs,retained:!!lost.length};
  }
  function requiredClauses(raw,all,ro){
    const clauses=raw.split(/[。！？\n；;]+/).flatMap(s=>s.split(/[,，](?=[^,，]{2,})/)).map(x=>x.trim()).filter(Boolean);
    const norm=slim(all),keep=[];
    for(const s of clauses){
      if(norm.includes(slim(s)))continue;
      const lostTerm=protect(s).some(t=>!['一个','一段','一篇','一封','一组','一次','一版','一条'].includes(t)&&!norm.includes(slim(t)));
      const names=(s.match(/\b(?:[a-zA-Z]+[-._\/][a-zA-Z0-9_\/.-]+|Mac|iOS|iPad|Windows|macOS|Codex|Android|Linux|Claude|React|Vue|Antigravity|Figma|Excel|Word|PDF|Python|Swift)\b/g)||[]);
      const lostName=names.some(x=>!norm.includes(slim(x)));
      // Questions such as 要不要 / 能不能 / 改不改 are not prohibitions.
      const limit=intentTools.constraints(s).match(/(?:(?<![分别识鉴区类个])别|不许|不要|不准|不得|不能|禁止|仅限|不超过|不影响|须保留|只出|只写|只做|只给|最多|不改|不动|无需|不覆盖|不删|别动|do not\b|don't\b).+/i);
      if(/^(?:只出|只给|仅交付)报告$/.test(s)&&/(?:只|仅)(?:给|出|提交|交付|写|交|提供|输出)(?:一份)?(?:检查|审查)?报告/.test(all))continue;
      if(/^(?:不|不要|别)(?:改|动|更改|修改)代码$/.test(s)&&/(?:不|别|禁止|无需)(?:改动|修改|动|改|写)(?:任何|现有)?代码/.test(all))continue;
      if(/^(?:别|不要)像\s*AI\s*写的$/i.test(s)&&/套话|口头|口语|说话|原话|总结腔/.test(all))continue;
      if(/^(?:别再|不要再|避免再次|防止再次|不再)(?:发生|出现|复发|重现)$/.test(s)&&/(?:不[会能要]?再|避免再次|防止再次|不复)(?:发生|出现|复发|重现|触发)/.test(all))continue;
      if(lostTerm||lostName)keep.push(s);
      else if(limit&&!canonicalLimit(all).includes(canonicalLimit(limit[0])))keep.push(limit[0]);
    }
    if(ro&&!intentTools.defersRepair(all)&&!/只读|不[改动写做]|(?:别|禁止)(?:直接)?(?:改|修|动)|(?:仅|只)(?:做)?(?:排查|分析|查看|诊断|定位)|只[分查给出报]|不(?:要|得)?(?:修|改|实施|动)|保持.*不变|无需修改|不做.*改/.test(all)&&!keep.length)keep.push('只分析，保持原内容不变');
    return [...new Set(keep)];
  }

  function finish(p,result) {
    let [title,body]=parse(result);
    let mode='model', reason='';
    const all=title+body;
    const positive=all.replace(/(严禁|禁止|不得|不要|无需|不允许|请勿|不能|避开|不应|不要求|不)(直接)?(修改|动手|修复|改动|提交|实施|操作|执行)[^。，]{0,4}/g,'');
    const failures=[];
    if (!title||!compactRequest(title,body)&&(title.length>150||!body||body.length>3500||slim(body).startsWith(slim(title)))) failures.push('format');
    if (/(?:我是|好的[，！]|以下是|第一行|第二行|改写方向|可借鉴|输出两行|<\||<think>|^作为一名|我已经|已为你|本次改写)/.test(all)) failures.push('response');
    if (/(.{7,80})\1/u.test(body)) failures.push('repeat');
    if (/明确我希望得到的具体结果|选最贴合场景的做法|能直接用的产物|要求对方按实际条件|其他人员给予|明确目标及范围/.test(all))failures.push('generic');
    if (p.id==='general' && /第一步.{0,80}第二步|每天.{0,3}次|每周.{0,3}次/.test(all)&&!/第一步|分步|每天|每周/.test(p.raw))failures.push('premature');
    if (p.id==='learn' && /孩子|小朋友|年级/.test(p.raw) && /答案是|机制是|原理是/.test(all))failures.push('premature');
    if(p.ro && /(?:修复|实现|重构|改动|优化|调整|删除|提交|部署|修改)(?:后|完成后)|直接(?:修改|修复|改动|重写)|使其生效|并修复|修好该/.test(positive))failures.push('scope');
    if (p.id==='crash' && !/闪退|崩溃|异常退出|意外退出/.test(all)) failures.push('crash');
    if(!p.raw.includes('默认')&&/(?:默认设置为|默认开启|强制清空|强制删除)/.test(all))failures.push('guess');

    if (p.ro && /(?:立即|直接|然后|并|再|完成|请|需要|最终)(?:修改代码|动手修复|改动代码|执行修复|实施改动|提交改动|修复代码)|修复后|改完后|修好后|修正后|修复并/.test(positive)) failures.push('scope');
    if (/修复前无法复现|修前通过|修复后失败|改后失败|修复前通过|修复后仍然闪退|修复后无法通过|修改前无法复现|请用户自己|要求用户自行|明确告知用户|上述方法|当前无法|交付标准[：:]|根据以上|提供的示例|错误位置的材料|第三方测试人员/.test(all)) failures.push('logic');
    if(p.id==='general' && /说不|不知.*描述/.test(p.raw) && /文本|文字|文案|改写示例|页面|程序|产品界面/.test(all) && !/文本|文字|文案|页面|程序|产品界面/.test(p.raw)) failures.push('assumption');
    if(p.id==='general' && /每天只|连续一周|一日[一二三]|次日|第一周|第二周|每[周天月]至少|每次只|一周后/.test(all) && !/每天|每周|周后|次日|每次/.test(p.raw))failures.push('schedule');
    if(p.id==='ui'&&/手机屏幕|移动端优先|在手机上|桌面优先/.test(all)&&!/移动|手机|桌面|小屏/.test(p.raw))failures.push('device');
    if (p.id==='general'&&/说不|描述不|怎么描述/.test(p.raw)&&!/方向|理解|意思|含义|术语|说法|选择|描述|选项|可能|澄清/.test(all)) failures.push('guess');
    if (p.id==='general'&&/上下文能否/.test(p.guide)&&!/上下文|对象|现状|先问/.test(all)) failures.push('vague');
    if (p.id==='product' && /代码片段|测试用例生成|现有的手动|现有的登录|保留.*已有的|保留所有.*功能/.test(all) && !/现有|保留|已有|代码片段|测试/.test(p.raw)) failures.push('extra');
    if ((p.id==='voice'||p.id==='writing')&&/正文：|开头：|结尾：|大家好|亲爱的|尊敬的|家人们/.test(all)) failures.push('execution');
    if (p.id==='crash'&&p.ro&&!/定位|现象|原因|条件|复现|排查/.test(body)) failures.push('vague');
    const invented = ['首屏','登录页','购物车','首页','支付页','注册页','数据库','React','Vue','Flutter','iOS','Android','API 接口','Python','小红书','微信','数据库连接池','空指针','内存泄漏','堆栈溢出','首次启动','低端设备','用户画像','Z 世代','年轻女性','小学生','抖音','公众号','企业级','转化率','电商','电池电量'];
    if(invented.some(t=>all.toLowerCase().includes(t.toLowerCase())&&!(p.raw+' '+methodFacts(p)).toLowerCase().includes(t.toLowerCase()))) failures.push('guess');

    const known=new Set(amounts(p.raw+'\n'+methodFacts(p)));
    if (amounts(all).some(n=>!known.has(n))) failures.push('numbers');
    if (p.id==='product' && /通知|打卡|每日提醒|订阅|推送|用户注册|自动登录|社交分享|积分|奖励|排行榜|休息提醒/.test(all) && !/通知|提醒|打卡|推送|注册|登录|订阅|分享|积分|奖励|排行/.test(p.raw))failures.push('scope');
    if(p.id==='ui'){
      body=body.replace(/把截图中最显眼的元素设为视觉焦点/g,'对照用户的主要任务，检查最显眼的元素是否抢错了焦点');
      title=title.replace(/让页面第一眼就突出核心(信息|内容)，并清晰指引下一步操作/,'让用户一眼看清页面重点，知道下一步怎么做').replace(/拉开主次关系/g,'分清主次');
      body=body.replace(/调整字重、间距和留白来拉开主次关系/g,'用字重、间距和留白分清主次').replace(/所有现有功能并/g,'现有功能，');
    }
    if(p.id==='crash'){
      body=body.replace(/按触发操作顺序执行最短步骤，沿异常记录找到初始崩溃点/g,'用最短的步骤复现闪退，从异常记录里找到最早出错的地方').replace(/检查所有能走到该点的入口/g,'查清还有哪些操作会触发同一问题').replace(/保留一组能区分新旧版本的回归用例/g,'补一条改前失败、改后通过的回归测试');
    }
    title=end(title);body=body?end(body):'';
    if(p.id==='crash'&&!p.ro&&/^(?:帮我|请|能不能|麻烦你|我想)?(?:修复|修一下|解决|处理|优化|修好|解决掉)?(?:一下|这个|下)?(?:闪退|崩溃)(?:问题|的情况|了|吧)?[。？！!？]?$/.test(p.raw)){
      if(p.k===0) title='修好这次闪退，防止同类问题复发。';
      if(!/复现|重现|重放|重演|还原|最短操作/.test(body.replace(/(?:无法|不能|难以|未能|不可)复现/g,''))) body="先用最短操作复现闪退，沿崩溃记录找到第一处异常。"+body;

    }


    if (failures.length) {
      const safe=fallback(p);
      title=safe.title;body=safe.body;mode='local';reason=failures.join(',');
    }
    const current=slim(title+body);
    const parts=constraints(p.raw);
    const lostLimits=parts.filter(s=>!current.includes(slim(s)));
    const lostTokens=protect(p.raw).filter(t=>!current.includes(slim(t)));
    if(mode==='model'){
      const lost=p.stop?[]:requiredClauses(p.raw,title+body,p.ro);
      if(lost.length)body+=(body?'\n':'')+end(lost.join('。'));
    }else if (lostLimits.length||lostTokens.length||p.raw.length>280||p.ro&&!/只读|不改|不要改|不修改|不动|不直接|先不|仅分析|只分析|只做|只给|无需修改|保持原|不做.*改/.test(title+body)) {
      const keep=([...new Set(lostLimits)]).join('。');
      if(!current.includes(slim(p.raw))) {
        const required=(keep && lostTokens.every(token=>slim(keep).includes(slim(token)))&&p.raw.length<=280)?keep:p.raw;
        // Put explicit requirements first so an abbreviated model paraphrase cannot override them.
        if (p.raw.length<=64 && !p.raw.includes('\n')) {
          if (mode==='model' && title.length<=42 && !slim(body).includes(slim(title)) && /基线|瓶颈|复现|根因|优先|定位|分段|读者|首次|入口|顺序/.test(title)) body=title+body;
          title=end(p.raw).replace(/^(?:麻烦你帮我|帮我|拜托你|能不能请你)(?=.{5,})/u,'');
          if (p.id==='performance' && /太慢了/.test(title))title=title.replace(/(.+)太慢了/,'加快$1的速度');
          if (p.id==='crash' && p.ro && /优化一下闪退/.test(title)) title=title.replace('优化一下闪退','排查闪退原因');
          if (p.id==='ui' && /有点乱/.test(title)) title=title.replace(/^(.*?)有点乱/,'理清$1的信息层级');
          if (p.id==='recurrence' && /别让它再犯了/.test(title))title=title.replace('，别让它再犯了','，请让这种遗漏能被自动拦住');
          if (p.id==='writing'||p.id==='voice')title=title.replace(/^给我写/,'写');
          if(p.id==='learn'&&/面试/.test(title)&&/从该场景|在该场景/.test(body))body='先选一个常见面试问题。'+body;
        } else if(!current.includes(slim(required))) body=end(required)+'\n'+body;
      }
    }
    if (mode==='local' && p.id==='performance' && !p.ro && !/改前|前后|对比|对照|基线|原始耗时|优化前/.test(title+body) && !/只分析|别改/.test(p.raw)){
      body+='给出同一组输入在改动前后的结果对照。';
    }
    if (mode==='local'&&p.prior.some(s=>slim(s)===slim(title+body))) {
      const options=[1,2,0].map(delta=>fallback(plan(p.raw,[],p.k+delta)));
      const fresh=options.find(x=>!p.prior.some(s=>slim(s)===slim(x.title+x.body)));
      if(fresh){title=fresh.title;body=fresh.body;mode='local';reason='same';}
      else if(!result) throw Error('已保存相同版本，请换一句话再试');
    }
    return {raw:p.raw,key:p.key,topic:p.id,title,body,mode,reason,refs:p.refs};
  }
  function matchQuote(id, out, used=[]) {
    const fragments=(out.body+'\n'+out.title).split(/[。！？\n]+/).map(s=>s.trim()).filter(Boolean);
    const keys={
      raise:/复发|回归|同类|预防|防止|防范|用例|再发生|旧版本|覆盖/,root:/最早|首次|首个|根因|定位|原因|触发|异常|诱因|追溯|复现/,
      reframe:/层级|间距|字号|字重|留白|对比|用词|套话|具体|动作|语气|细节/,experience:/视线|优先|第一眼|看到|看见|主要|用户|下一步|浏览|顺序|任务|主操作/,
      prove:/检查|测试|验证|复测|证据|结果|实际|对照|记录|核对/,empirical:/同一|对比|耗时|数据|条件|实测|比较|基线|多次|样本/,
      behavior:/行为|输入|结果|保持|输出|验收|复测|确认|原有/,sharpen:/瓶颈|耗时|简化|消除|重复|冗余|合并|移除|优化/,
      scope:/步骤|阶段|第一步|检查|交付|分解|节点/,guard:/约束|检查|拦截|类型|错误|反例|避免/,state:/状态|重试|中断|恢复|重复/,
      trim:/重点|结论|核心|删|保留|简|精炼/,edit:/语气|真实|保留|事实|原意|经历|举例|风格/,trace:/只读|路径|入口|问题|原因|位置|分析|如何|事实/,
      align:/目标|明确|条件|核心|说明|问题/,check:/检查|判断|自测|练习|例子|验|核对/,input:/背景|原文|已有|基础|场景|知识|例子|材料/
    };
    const specific={root:/堆栈|复现|第一处|第一次|记录|原因|首次|定位|对照/,raise:/回归|其他入口|同类|再次|旧版|预防/,experience:/视线|用户|操作|第一眼|注意力|顺序/,reframe:/层级|间距|字号|字重|对齐|留白|对比|具体/,empirical:/耗时|多次|口径|基线|同一|时间|对照|对比/};
    const available=fragments.filter(s=>!used.some(t=>t===s||t===s.slice(0,96)+'…'));
    const text=available.find(s=>specific[id]?.test(s))||available.find(s=>keys[id]?.test(s));
    return text ? text.slice(0,96)+(text.length>96?'…':'') : '';
  }
  const api={scope:readOnlyRequest,normalizeKey,reference,plan,finish,forService,fromService,matchQuote,library,topics:topics.map(t=>t[0])};
  const engine=(typeof module!=='undefined'?require('./modes.js'):root.YanwaiModes)(api);
  root.Poteto=engine;
  if(typeof module!=='undefined')module.exports=engine;
})(globalThis);
