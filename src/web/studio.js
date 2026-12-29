'use strict';
// Secondary screens keep their parent DOM intact, including a pending draft,
// text composition, scroll position and the trigger that restores focus.
let studioView=null;
function studioScreen(title){
  const parent=studioView;
  if(parent){
    parent.scroll=parent.body.scrollTop;
    parent.focus=document.activeElement;
    parent.message=$('studio-status').textContent;
  }
  const make=className=>textElement('div','',className);
  const screen={title,parent,origin:ui.page,trigger:document.activeElement,body:make('studio-content'),tools:make('studio-tools'),actions:make('studio-actions')};
  showStudio(screen);
  return screen;
}
function showStudio(screen){
  studioView=screen;
  if(ui.page!=='studio')page('studio');
  tell('');hideTip();
  put('studio-title',screen.title);put('studio-status',screen.message||'');
  for(const name of ['tools','body','actions'])$('studio-'+name).replaceChildren(screen[name]);
  $('studio-footer').hidden=!screen.actions.childElementCount&&!screen.message;
  screen.body.scrollTop=screen.scroll||0;
  const target=screen.focus?.isConnected&&!screen.focus.disabled?screen.focus:$('studio-back');
  target.focus({preventScroll:true});reflow();
}
function studioBack(){
  const s=studioView;if(!s||s.writing)return;
  if(s.cancel){s.cancel();return}
  if(s.guard&&s.guard())return;
  if(s.parent){showStudio(s.parent);return}
  studioClose();
}
function studioClose(){
  let s=studioView;if(!s)return;
  while(s.parent)s=s.parent;
  studioView=null;
  page(s.origin);
  for(const name of ['tools','body','actions'])$('studio-'+name).replaceChildren();
  $('studio-back').disabled=false;
  if(s.trigger?.isConnected&&!s.trigger.disabled)s.trigger.focus({preventScroll:true});
  if(s.origin==='composer'&&!ui.adjusting)updateDraft();
  if(s.origin==='vault'&&V.mode==='editor')refreshEditor();
  if(s.origin==='vault'&&s.libraryChanged&&V.mode==='list')drawBrowse(V.area,true);
}
on('studio-back',studioBack);
function studioStatus(s,message){
  s.message=message;if(studioView!==s)return;
  put('studio-status',message);
  $('studio-footer').hidden=!message&&!s.actions.childElementCount;
}
function studioButton(label,action,id='',cls='textbtn'){
  const b=textElement('button',label,cls);if(id)b.id=id;
  b.onclick=async()=>{
    const s=studioView;
    if(b.disabled||s?.writing||$('studio').querySelector('[data-composing]'))return;
    try{await action(b)}catch(e){if(studioView===s)tell(err(e),4000)}
  };
  return b;
}
function studioPrimary(s,label,id,action){
  const button=studioButton(label,action,id,'primary');
  s.actions.append(button);show('studio-footer');return button;
}
function studioTool(s,label,id,action){
  const button=studioButton(label,action,id);
  s.tools.append(button);return button;
}
function studioNote(s,text,cls='studio-note'){
  const line=textElement('p',text,cls);s.body.append(line);return line;
}
function studioHeading(s,label){s.body.append(textElement('h3',label,'studio-heading'))}
function studioRow(host,title,detail,fn,id='',icon='right'){
  const item=studioButton('',fn,id,'studio-row');
  const text=textElement('span','','studio-copy');
  text.append(textElement('strong',title));
  if(detail)text.append(textElement('small',detail));
  item.append(text);if(icon)item.append(svg(icon));
  host.append(item);return item;
}
function studioField(s,id,label,hint,limit,value='',one=false){
  const group=textElement('div','','studio-field');
  const top=textElement('div','','labelrow');
  top.append(textElement('span',label,'fieldtitle'));
  group.append(top);
  const field=textElement('div',value,'method-field editable'+(one?' one':''));
  field.id=id;field.dataset.empty=hint;field.tabIndex=0;field.spellcheck=false;
  for(const [k,v] of Object.entries({'aria-label':label,'aria-placeholder':hint,'aria-multiline':String(!one),role:'textbox',contenteditable:'plaintext-only'}))field.setAttribute(k,v);
  editable(field,limit,t=>{s.change?.(field,t)});
  group.append(field);s.body.append(group);
  return field;
}
async function studioWrite(s,task,done){
  if(studioView!==s||s.writing)return;
  s.writing=true;$('studio-back').disabled=true;
  for(const el of [s.body,s.tools,s.actions])el.inert=true;
  try{
    const result=await task();
    if(studioView===s)done(result);
  }catch(e){if(studioView===s)tell(err(e),4300)}
  finally{
    s.writing=false;$('studio-back').disabled=false;
    for(const el of [s.body,s.tools,s.actions])el.inert=false;
  }
}
async function studioRequest(s,button,task,done){
  if(studioView!==s||s.cancel||needsConnection()){
    if(needsConnection())tell('请先在偏好设置里连接模型');
    return;
  }
  const controls=Array.from(s.actions.childNodes),status=s.message||'';
  const reset=()=>{
    s.cancel=null;s.body.inert=s.tools.inert=false;
    s.actions.replaceChildren(...controls);studioStatus(s,status);
    button.focus({preventScroll:true});
  };
  const cancel=()=>{
    if(s.cancel!==cancel)return;
    call('cancel').catch(()=>{});reset();tell('已停止，未保存改动');
  };
  s.cancel=cancel;s.body.inert=s.tools.inert=true;
  const stop=studioButton('停止',cancel,'studio-stop');
  s.actions.replaceChildren(stop);studioStatus(s,'正在等待 '+shortName(activeEngine().model)+'…');stop.focus({preventScroll:true});
  try{
    const result=await task();
    if(studioView!==s||s.cancel!==cancel)return;
    reset();done(result);
  }catch(e){
    if(studioView!==s||s.cancel!==cancel)return;
    reset();tell(err(e),4400);
  }
}
function studioDiscard(s,read){
  const snapshot=JSON.stringify(read());
  s.guard=()=>{
    if(JSON.stringify(read())===snapshot)return false;
    const confirm=studioScreen('放弃更改？');
    studioNote(confirm,'本页还有尚未应用的内容。返回后，这些改动不会写入方法库。');
    confirm.actions.append(studioButton('继续编辑',studioBack,'studio-keep'));
    studioPrimary(confirm,'放弃更改','studio-discard',()=>{
      s.guard=null;showStudio(s);studioBack();
    });
    $('studio-keep').focus();return true;
  };
}
function knownProjects(){
  return [...new Set([ui.project,...ui.methods.map(m=>m.project),...ui.records.map(r=>r.project)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'));
}
function projectChooser(){
  const s=studioScreen('切换项目');
  studioNote(s,'通用方法在所有项目中可用。专属方法只跟随对应项目，历史、相似提问和整理建议按项目分开。');
  const apply=name=>{
    if(name===ui.project){studioBack();return}
    if(name.length>40||/[\n\r]/.test(name))return tell('项目名称只能有一行，最多 40 字');
    if(ui.current&&!ui.current.id)return tell('当前有未保存的结果，请先收藏或另存一版');
    studioWrite(s,()=>call('desk',{name:'project',value:name}),()=>{
      ui.project=name;ui.personalChoice='auto';ui.current=null;ui.retry=null;ui.retryPersonal=null;ui.issue='';ui.skipAdvice=false;
      ui.carry=null;ui.comparing=false;hide('generation-issue');invalidateArchive();
      studioClose();
      if(ui.page==='library'){renderList();focusText($('search'))}
      else if(ui.page==='vault'){drawBrowse('mine',true)}
      else{updateDraft();focusText($('draft'))}
      tell(name?'已切换到「'+name+'」':'已切换到通用');
    });
  };
  const options=['',...knownProjects()];
  for(const [i,name] of options.entries()){
    const count=ui.methods.filter(m=>(m.project||'')===name).length;
    const row=studioRow(s.body,name||'通用',count+(name?' 条专属方法':' 条通用方法')+' · '+ui.records.filter(d=>(d.project||'')===name).length+' 版历史',()=>apply(name),'project-option-'+i,name===ui.project?'check':null);
    row.setAttribute('aria-pressed',String(name===ui.project));
  }
  const field=studioField(s,'project-name','新项目','输入项目名，保存方法或历史后会保留',40,'',true);
  const save=studioPrimary(s,'切换项目','project-switch',()=>apply(textIn(field).trim()));
  s.change=()=>{save.disabled=!textIn(field).trim()||!!field.dataset.composing||textIn(field).trim().length>40};
  field.addEventListener('keydown',e=>{if(e.key==='Enter'&&!composed(e)){e.preventDefault();save.click()}});
  s.change();studioStatus(s,'手动切换，不读取其他应用');
}
on('history-project',projectChooser);
function chooseFeedbackTarget(d,note){
  const s=studioScreen('这条反馈改进哪个方法？');
  studioNote(s,note,'studio-quote');
  studioNote(s,'只更新你选的那条。先试写对照，采纳后才会保存。');
  const choose=m=>{studioClose();prepareRule(m)};
  for(const [i,ref] of L.applied(d.applied).entries()){
    const latest=ui.methods.find(m=>m.id===ref.id&&L.available(m,ui.project));
    const detail=!latest?'这条方法已移除':!latest.enabled?'已停用，请先在方法库启用':(latest.edition!==ref.edition?'基于新版 · ':'')+L.fullMethod(latest);
    const item=studioRow(s.body,ref.name,detail,()=>choose(latest),'target-'+i);
    item.disabled=!latest?.enabled;
  }
  studioRow(s.body,'另存为新方法','保留现有组合，单独整理这次反馈',()=>choose(null),'target-new','plus');
}
// AI assists a single manual selection. The candidate list is a preview, never
// a side effect of typing, switching projects, replaying history or generating.
function askForMethods(raw,rows,accept){
  // Hidden contenteditables drop div line breaks from innerText. Compare
  // the source nodes without re-reading the hidden editor as a string.
  const original=Array.from($('draft').childNodes,n=>n.cloneNode(true));
  const intact=()=>{
    const current=$('draft').childNodes;
    return current.length===original.length&&original.every((n,i)=>n.isEqualNode(current[i]));
  };
  const project=ui.project,mode=ui.method,engine=serviceKey();
  const pool=Tools.optionsForAI(rows,raw,project,mode);
  if(!pool.length)return tell('没有符合条件的候选。请检查搜索词和方法开关。');
  const s=studioScreen('AI 帮选');
  const selected=new Set(pool.slice(0,60)),buttons=[];
  const model=shortName(activeEngine().model);
  studioNote(s,'只把下面的任务描述和勾选的名称、触发说法、适用情形发给 '+model+'。方法正文、例句和历史留在本机。');
  const lead=L.instruction(raw).split('\n')[0];
  const question=studioField(s,'ai-task','这次想做什么','用一句话概括任务',420,lead.slice(0,420),true);
  studioNote(s,(lead.length>420?'已截取首行前 420 字。':'')+'这里的修改只用于选方法，输入框的原话会保留。');
  const all=studioTool(s,'','ai-toggle',()=>{
    if(selected.size)selected.clear();else pool.slice(0,60).forEach(m=>selected.add(m));
    refresh();
  });
  studioHeading(s,'候选方法 · '+pool.length+' 条');
  const list=textElement('div','','ai-options');s.body.append(list);
  for(const [i,m] of pool.entries()){
    const {name,cues,when}=Tools.methodLabel(m);
    const row=studioRow(list,name,[cues,when].filter(Boolean).join('\n'),()=>{
      if(selected.has(m))selected.delete(m);
      else if(selected.size<60)selected.add(m);
      else return tell('最多选 60 条，先取消一些或返回搜索');
      refresh();
    },'ai-option-'+i,'check');
    row.setAttribute('role','checkbox');buttons.push(row);
  }
  const start=studioPrimary(s,'发送并推荐','ai-send',button=>{
    const chosen=pool.filter(m=>selected.has(m));
    const packet=Tools.suggestMethods(textIn(question).trim(),chosen);
    const unchanged=()=>project===ui.project&&mode===ui.method&&engine===serviceKey()&&intact()&&
      chosen.every(m=>ui.methods.includes(m))&&Tools.optionsForAI(chosen,raw,project,mode).length===chosen.length;
    if(!unchanged())return tell('原话、方法或模型已变化，请重新选择');
    return studioRequest(s,button,async()=>Tools.readSuggestion(await analyze(packet),chosen),ids=>{
      if(!unchanged())return tell('原话、方法或模型已变化，建议未采用');
      if(!ids.length){studioStatus(s,'没有合适的方法，原选择已保留');return}
      const pick=personalMatch(raw,ids,mode);
      const approved=L.applied(pick?.method).map(m=>m.id);
      if(!approved.length){studioStatus(s,'推荐与原话冲突，原选择已保留');return}
      studioBack();accept(approved,approved.length<ids.length);
    });
  });
  function refresh(){
    buttons.forEach((b,i)=>b.setAttribute('aria-checked',String(selected.has(pool[i]))));
    all.textContent=selected.size?'取消全选':pool.length>60?'选前 60 条':'全部勾选';
    const task=textIn(question).trim();
    let status='已选 '+selected.size+' / '+pool.length+(pool.length>60?' · 每次最多 60 条':'');
    start.disabled=!selected.size||!task||!!question.dataset.composing;
    if(!start.disabled)try{
      if(/[\r\n]/.test(task))throw Error('请把描述写成一行');
      Tools.suggestMethods(task,pool.filter(m=>selected.has(m)));
    }catch(e){start.disabled=true;status=err(e)}
    studioStatus(s,status);
  }
  s.change=refresh;refresh();
}
function smartPermission(){
  if($('smart').disabled)return;
  const profile=smartTarget(),enabled=!ui.config.smart;
  const write=()=>call('setting',{name:'smart',value:enabled,confirmed:enabled,...profile});
  const done=config=>{ui.config=config;drawSettings();$('smart').focus({preventScroll:true})};
  if(!enabled){
    $('smart').disabled=true;
    write().then(done).catch(e=>{drawSettings();tell(err(e))});return;
  }
  const s=studioScreen('改写时让 AI 选方法');
  studioNote(s,'只为当前连接开启','studio-emphasis');
  studioNote(s,displayModel(profile.expectedProvider)+' · '+profile.expectedModel+'\n'+profile.expectedBase,'studio-quote');
  studioHeading(s,'按回车后发送什么');
  studioNote(s,'除原话和已选方法外，最多再发送 5 条已启用方法的名称和要点。模型在同一次改写中决定用哪几条，也可以都不用。');
  studioNote(s,'每条要点最多 320 字，较短的方法可能包含全文。候选不含历史、例句、项目名、必留和原文附加字段。点候选提示可预览或取消本次发送。');
  studioHeading(s,'什么时候不发送候选');
  studioNote(s,'手选方法、跳过、已记住的组合、继续改和可以直接使用的原话，都不会自动添加候选。可随时在偏好设置中关闭。');
  s.actions.append(studioButton('取消',studioBack,'smart-cancel'));
  studioPrimary(s,'为此连接开启','smart-allow',()=>studioWrite(s,write,config=>{studioClose();done(config)}));
}
function inspectCandidates(){
  const {candidates,personal}=ui.smartPreview||{};
  if(!candidates?.length||ui.working)return;
  const s=studioScreen('本次候选');
  studioNote(s,'下面是随原话发给 '+shortName(activeEngine().model)+' 的候选。模型只在改写时选择，最多一共用三条。');
  if(personal)studioNote(s,'本机已匹配　'+L.applied(personal).map(m=>m.name).join('、'),'studio-emphasis');
  for(const m of candidates){
    studioHeading(s,m.name);
    studioNote(s,YanwaiIntelligence.excerpt(m),'studio-quote');
  }
  s.actions.append(studioButton('本次不发候选',()=>{
    ui.personalChoice=personal?L.applied(personal).map(m=>m.id):'off';
    studioClose();updateDraft();focusText($('draft'));
  },'smart-local'));
  studioPrimary(s,'返回原话','smart-return',studioBack);
  studioStatus(s,'尚未发送');
}
on('smart-preview',inspectCandidates);
function scopeRow(s,id,onChange){
  let enabled=true,scope='';
  const row=textElement('div','','scope-row');
  const group=textElement('div',''),name=textElement('strong','同类任务也适用');
  const detail=textElement('p','','studio-note');detail.id=id+'-detail';
  group.append(name,detail);
  const btn=studioButton('',()=>{enabled=!enabled;onChange()},id,'toggle');
  btn.setAttribute('aria-label','同类任务也适用');btn.setAttribute('aria-describedby',detail.id);
  btn.setAttribute('role','switch');btn.append(document.createElement('i'));
  row.append(group,btn);s.body.append(row);
  return (methods,value)=>{
    scope=Tools.relatedScope(methods,value);
    btn.disabled=!scope;
    btn.setAttribute('aria-checked',String(!!scope&&enabled));
    detail.textContent=!scope?'只记住本机首行。范围不明确或需要逐字保留时，不扩展匹配。':
      enabled?'以后换个说法问「'+scope+'」也能匹配。原话的限制优先。':'只匹配相同首行，忽略空格和句末标点。';
    return !!scope&&enabled;
  };
}
function rememberPicker(raw,ids,mode=ui.method){
  const snapshot=ui.methods,group=snapshot.filter(m=>ids.includes(m.id));
  const line=L.instruction(raw).split('\n')[0].trim();
  const s=studioScreen('记住选择');
  const describe=rows=>rows.map(m=>m.name).join('、')||'未用个人方法';
  studioNote(s,line,'studio-quote');
  const scope=scopeRow(s,'remember-similar',refresh);
  const preview=studioNote(s,'','studio-quote');
  const changes=textElement('div','','remember-list');s.body.append(changes);
  studioNote(s,'例句只存本机。下次匹配将发送正文或已确认的要点。通用方法跨项目生效，可恢复旧版。');
  let plan;
  const save=studioPrimary(s,'确认并记住','remember-save',()=>studioWrite(s,()=>call('methodRemember',{confirmed:true,snapshot,records:plan.changes}),rows=>{
    ui.methods=rows;ui.personalChoice='auto';ui.retry=null;ui.retryPersonal=null;ui.issue='';hide('generation-issue');
    studioClose();updateDraft();focusText($('draft'));tell(plan.similar?'同类问题会优先用这组方法':'已记住这句的选择');
  }));
  function refresh(){
    changes.replaceChildren();save.disabled=true;
    try{
      const similar=scope(group,line);
      plan=Tools.rememberSelection(snapshot,raw,ids,ui.project,mode,similar);
      plan.similar=similar;
      preview.textContent='原先　'+describe(plan.before)+'\n以后　'+describe(plan.after);
      if(plan.changes.length)changes.append(textElement('h3','将更新 '+plan.changes.length+' 条方法','studio-heading'));
      for(const change of plan.changes){
        const m=snapshot.find(r=>r.id===change.id);
        const suffix=similar&&!Tools.relatedScope([m],line)?' · 仅这句':'';
        changes.append(textElement('p',(change.use?'优先使用':'跳过此方法')+'　'+m.name+'　·　'+(m.project||'通用')+'　·　第 '+m.edition+' 版 → 第 '+(m.edition+1)+' 版'+suffix,'studio-note'));
      }
      save.disabled=!plan.changes.length;
      studioStatus(s,save.disabled?'这组选择已记住':'只在本机保存');
    }catch(e){preview.textContent=err(e);studioStatus(s,'尚未保存')}
  }
  refresh();
}
function picker(){
  const raw=draft(),s=studioScreen('本次方法');
  const current=raw?personalMatch(raw,'auto'):null;
  const auto=L.applied(current?.method);
  const available=ui.methods.filter(m=>L.available(m,ui.project));
  const manual=Array.isArray(ui.personalChoice)?ui.personalChoice:[ui.personalChoice];
  const ids=ui.personalChoice==='auto'?auto.map(m=>m.id):manual.filter(id=>available.some(m=>m.id===id));
  const picked=new Set(ids);
  const initial=ui.personalChoice;
  let selection=initial;
  const project=studioTool(s,ui.project||'通用项目','project-open',projectChooser);project.append(svg('down'));
  project.setAttribute('aria-label','切换项目，当前'+(ui.project||'通用'));
  const instructions=studioNote(s,raw?(auto.length?'自动匹配到 '+auto.length+' 条。可手选本次组合，或点「纠正」让下次记住。':'这句没有自动匹配。可以手选方法，或点「纠正」记住这句。'):'先选方法再输入，最多三条。每次改写后会回到自动匹配。');
  const remember=studioButton('记住选择',()=>rememberPicker(raw,[...picked]),'pick-remember');
  const summary=textElement('div','','pick-summary');summary.append(instructions,remember);s.body.append(summary);
  const search=studioField(s,'pick-query','个人方法','搜索名称、触发词、适用情形',160,'',true);
  const originalNote=instructions.textContent;
  let visible=available,suggestion=[];
  const help=studioButton('AI 帮选',()=>askForMethods(raw,visible,(ids,filtered)=>{
    suggestion=ids;
    picked.clear();ids.forEach(id=>picked.add(id));selection=ids;
    instructions.textContent='AI 推荐了 '+ids.length+' 条。'+(filtered?'冲突项已跳过。':'')+'可以调整后只用这次，也可以记住选择。';
    s.body.scrollTop=0;draw();ok.focus({preventScroll:true});
  }),'pick-ai');
  help.setAttribute('aria-label','AI 帮选，先预览候选和任务描述');
  const bar=textElement('div','','pick-search');bar.append(search.parentElement,help);s.body.append(bar);
  const list=textElement('div','','pick-list');s.body.append(list);
  const reset=()=>{suggestion=[];instructions.textContent=originalNote};
  const apply=()=>{
    if(selection!=='off'&&selection!=='auto'&&!picked.size){tell('请选择一条方法或使用自动匹配');return}
    ui.personalChoice=selection==='off'||selection==='auto'?selection:[...picked];
    ui.retry=null;ui.issue='';hide('generation-issue');
    studioClose();updateDraft();focusText($('draft'));
  };
  const autoButton=studioButton('自动匹配',()=>{reset();picked.clear();auto.forEach(m=>picked.add(m.id));selection='auto';draw()},'pick-auto');
  const clear=studioButton('这次不用',()=>{reset();selection='off';picked.clear();draw()},'pick-skip');
  s.actions.append(autoButton,clear);
  const ok=studioPrimary(s,'用这组','pick-apply',apply);
  function draw(){
    const query=textIn(search).toLowerCase().trim();
    const rows=available.filter(m=>!query||[m.name,m.cues,m.when,m.project].join(' ').toLowerCase().includes(query));
    const priority=m=>suggestion.includes(m.id)?5-suggestion.indexOf(m.id):Number(auto.some(hit=>hit.id===m.id));
    const sorted=rows.sort((a,b)=>priority(b)-priority(a));
    visible=sorted;
    remember.hidden=!raw||!picked.size||selection==='auto';
    help.disabled=!raw||!serviceOnly()||needsConnection()||!visible.some(m=>m.enabled&&m.style==='blend');
    const active=document.activeElement?.id;
    list.replaceChildren();
    for(const [i,m] of sorted.entries()){
      const pos=auto.findIndex(hit=>hit.id===m.id);
      const why=pos<0?'':current.reasons?.[pos]||current.why;
      const detail=[suggestion.includes(m.id)?'AI 推荐':'',why,m.project,m.enabled?'':'已停用自动匹配',m.style==='exact'?'本机附加':m.fixed?'含本机附加':'',m.when||(!why?L.effectiveCues(m):'')].filter(Boolean);
      const line=textElement('div','','pick-line');line.dataset.id=m.id;
      const toggle=()=>{
        const next=new Set(picked);
        if(next.has(m.id))next.delete(m.id);else next.add(m.id);
        if(next.size>3)return tell('一次最多三条，请先取消一条');
        const preview=L.choose(raw||'准备本次请求',available,[...next],item=>!raw||Poteto.canApply(raw,ui.method,item),ui.project);
        if(L.applied(preview?.method).length!==next.size&&next.size>picked.size)return tell('与原话或已有方法冲突。原文附加须单独用，带必留要求的方法须先选。',3700);
        picked.clear();next.forEach(id=>picked.add(id));selection=picked.size?[...picked]:'off';draw();
      };
      const checked=picked.has(m.id),btn=studioRow(line,m.name,detail.join(' · '),toggle,'pick-one-'+i,null);
      btn.setAttribute('role','checkbox');btn.setAttribute('aria-checked',String(checked));
      const badge=textElement('span',checked?String([...picked].indexOf(m.id)+1):'','pick-count');
      badge.setAttribute('aria-hidden','true');btn.prepend(badge);
      const fix=studioButton('纠正',()=>correctExample(m,raw), 'pick-correct-'+i);
      fix.disabled=!raw||!m.enabled;fix.setAttribute('aria-label','纠正「'+m.name+'」的匹配');
      if(raw)line.append(fix);
      list.append(line);
    }
    if(!sorted.length)list.append(info(available.length?'没有符合的个人方法。':'还没有可选方法，请先到方法库添加。'));
    for(const [button,value] of [[autoButton,'auto'],[clear,'off']])button.setAttribute('aria-pressed',String(selection===value));
    ok.textContent=selection==='off'?'确认跳过':selection==='auto'?'确认':'使用所选';
    studioStatus(s,selection==='off'?'仅本次跳过':'已选 '+picked.size+' / 3');
    if(active&&$(active)?.isConnected)$(active).focus({preventScroll:true});
  }
  s.change=()=>{if(!search.dataset.composing)draw()};draw();
}
on('pick-methods',picker);
function correctExample(m,raw,mode=ui.method,applied=null,autoPicked=false){
  const s=studioScreen('纠正匹配');
  studioNote(s,'「'+m.name+'」','studio-emphasis');
  const lead=L.instruction(raw).split('\n')[0];
  const field=studioField(s,'correction-text','记住这句话','一条简短的指令，不要附正文',420,lead,true);
  const scope=scopeRow(s,'correct-similar',refresh);
  if(!m.project&&ui.project)studioNote(s,'这是通用方法。记住的例句也会用于其他项目。');
  const used=autoPicked||L.applied(Tools.reference(ui.methods,raw,ui.project,mode)).some(r=>r.id===m.id);
  let use=!used;
  const group=textElement('div','','switcher');group.setAttribute('role','group');group.setAttribute('aria-label','以后如何处理');
  const buttons=[true,false].map((value,i)=>studioButton(value?'优先使用':'跳过此方法',()=>{use=value;refresh()},'correction-'+i));
  group.append(...buttons);s.body.append(group);
  const preview=studioNote(s,'','studio-quote');
  const impact=studioNote(s,'');
  let edited;
  const save=studioPrimary(s,'确认并保存新版','correct-save',()=>studioWrite(s,()=>call('methodSave',{record:edited,correcting:m}),rows=>{
    ui.methods=rows;
    if(applied){applied(m,rows.find(row=>row.id===m.id));return}
    ui.personalChoice='auto';studioClose();updateDraft();focusText($('draft'));tell('已保存，可在方法的历史版本中恢复');
  }));
  function refresh(){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(use===(i===0))));
    save.disabled=true;
    const value=textIn(field).trim();
    try{
      edited=Tools.example(m,value,use,scope([m],value));
      const issue=Tools.validate(edited);if(issue)throw Error(issue);
      const before=Tools.reference(ui.methods,value,ui.project,mode);
      const future=Tools.incoming(ui.methods,[edited]);
      future[0].example=!!m.example;
      const after=Tools.reference(future,value,ui.project,mode);
      const names=x=>L.applied(x).map(r=>r.name).join('、')||'未用个人方法';
      preview.textContent=autoPicked?
        '这次由 AI 选用「'+m.name+'」\n以后　'+(use?'本机优先使用':'本机和 AI 都跳过')+'「'+m.name+'」':
        '原先　'+names(before)+'\n以后　'+names(after);
      impact.textContent=use?'例句留在本机。匹配时会发送该方法的正文或已确认的要点。':autoPicked?'例句留在本机，不影响你手动选用。':'本机跳过这个方法，也不会把它加入候选。';
      if(use&&!L.applied(after).some(x=>x.id===m.id))throw Error('与原话限制、跳过词或其他方法冲突，请先调整方法');
      save.disabled=!!field.dataset.composing||L.profileKey(m)===L.profileKey(edited);
      studioStatus(s,'第 '+m.edition+' 版 → 第 '+(m.edition+1)+' 版');
    }catch(e){impact.textContent='';preview.textContent=err(e);studioStatus(s,'尚未保存')}
  }
  s.change=refresh;refresh();
}
function profileEditor(start,analysis=false){
  const s=studioScreen(analysis?'审核拆解结果':'适用范围');
  const fields={},input=(k,label,hint,one=false)=>{
    fields[k]=studioField(s,'profile-'+k,label,hint,Tools.limits[k],start[k]||'',one);
  };
  if(analysis){
    studioNote(s,'先核对原文，再决定采用哪些建议。应用后仍需在编辑器保存。');
    const source=studioButton('展开原文',b=>{
      prose.hidden=!prose.hidden;b.setAttribute('aria-expanded',String(!prose.hidden));b.textContent=prose.hidden?'展开原文':'收起原文';
    },'profile-source');
    source.setAttribute('aria-expanded','false');s.body.append(source);
    const prose=studioNote(s,start.text,'studio-quote');prose.hidden=true;
  }
  input('when','什么时候用','在选方法时显示，如给同事同步进度时');
  if(start.style==='blend'){
    studioNote(s,'填写核心要求后，改写时这条方法只使用下方两项。清空两项可恢复原提示词。');
    input('principles','核心要求','每行写一条真正影响结果的要求');
    input('tips','可选做法','可以按场景取舍的做法，每行一条');
  }
  const missing=textElement('div','','review-missing');
  missing.hidden=true;s.body.append(missing);
  studioHeading(s,'本机匹配设置');
  if(analysis){
    input('name','名称','给方法起个简短名字',true);
    input('cues','触发说法','几种日常说法，用逗号分隔');
    if(methodData().cues&&start.cues!==methodData().cues)studioNote(s,'原来的说法在前，新建议接在后面。可以删除不合适的说法。');
  }
  input('avoid','遇到这些词就跳过','用逗号分隔，如翻译按钮，翻译插件');
  input('project','所属项目','留空即可在所有项目中使用',true);
  const projects=knownProjects();
  if(projects.length){
    const row=textElement('div','','scope-presets');
    for(const p of ['',...projects]){
      row.append(studioButton(p||'通用',()=>{fields.project.textContent=p;validate()}));
    }
    s.body.append(row);
  }
  input('include','遇到这些例句优先使用','每行一条原话');
  input('exclude','遇到这些例句跳过','每行一条原话');
  const data=()=>Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,textIn(el).trim()]));
  // Removing an example also removes its permission to match related tasks.
  const related=new Set((start.related||'').split('\n').filter(Boolean));
  if(related.size){
    studioHeading(s,'同类任务');
    for(const line of [...related]){
      const button=studioRow(s.body,YanwaiIntent.kind(line)||'仅匹配原句',line,()=>{
        if(related.has(line))related.delete(line);else related.add(line);
        button.setAttribute('aria-checked',String(related.has(line)));validate();
      },'','check');
      button.setAttribute('role','checkbox');button.setAttribute('aria-checked','true');
    }
  }
  const render=()=>{
    const row={...start,...data()};
    const examples=new Set([row.include,row.exclude].join('\n').split('\n').map(v=>v.trim()));
    row.related=[...related].filter(line=>examples.has(line)).join('\n');return row;
  };
  const save=studioPrimary(s,'应用到草稿','profile-save',()=>{
    const m=render();
    V.profile=Object.fromEntries(L.profileFields.map(k=>[k,m[k]||'']));
    V.profileSource=m.text.trim();
    studioClose();
    if(analysis){setText('method-name',m.name);setText('method-cues',m.cues)}
    refreshEditor();tell('已应用到草稿。可先试跑历史，再保存方法。',2800);
  });
  function validate(){
    const m=render();
    const error=Tools.validate({...m,name:analysis?m.name:m.name||'待填写',text:m.text||'待填写'});
    if(!s.body.querySelector('[data-composing]')){
      const gaps=Tools.missingRequirements(m);
      const signature=JSON.stringify(gaps);
      if(signature!==missing.dataset.gaps){
        missing.dataset.gaps=signature;
        missing.hidden=!gaps.length;
        missing.replaceChildren();
        if(gaps.length){
          missing.append(textElement('p','有 '+gaps.length+' 处原文在核心要求中没找到相同写法。确认需要时，点一下补回。','studio-note'));
          for(const [i,row] of gaps.entries()){
            studioRow(missing,row.text,'加入核心要求',()=>{
              const next=[textIn(fields.principles).trim(),row.text].filter(Boolean).join('\n');
              if(next.length>Tools.limits.principles){tell('加上这项会超过字数限制，请先精简核心要求');return}
              fields.principles.textContent=next;validate();
              (missing.querySelector('button')||fields.principles).focus({preventScroll:true});
            },'restore-requirement-'+i,'plus');
          }
        }
      }
    }
    const conflicts=L.conflicts(L.fullMethod(m));
    save.disabled=!!(error||conflicts.length||s.body.querySelector('[data-composing]'));
    studioStatus(s,error||(conflicts.length?'需确认「'+conflicts.join('、')+'」':'暂不写入方法库'));
  }
  s.change=validate;validate();studioDiscard(s,data);
}
on('method-profile',()=>profileEditor(methodData()));
on('method-analyze',()=>{
  if(connectForVault())return;
  const m=methodData(),s=studioScreen('智能拆解');
  studioNote(s,'从这份提示词里找出适用场景、核心要求和可选做法。','studio-emphasis');
  studioNote(s,'只发送以下名称和正文给 '+shortName(activeEngine().model)+'。必留要求、例句、项目名和历史记录均留在本机。');
  studioNote(s,[m.name,m.text].filter(Boolean).join('\n\n'),'studio-quote');
  studioPrimary(s,'发送并拆解','analyze-start',b=>studioRequest(s,b,async()=>Tools.parseAnalysis(await analyze(Tools.dissect(m)),m),result=>profileEditor(result,true)));
  studioStatus(s,'保留原文，结果先交你审核');
});
function resultReview(){
  const d=ui.current;if(!d||ui.adjusting||ui.editing||ui.working)return;
  const s=studioScreen('核对原话和方法');
  const rows=Tools.checks(d,ui.methods),uncertain=rows.filter(r=>!r.ok);
  studioNote(s,uncertain.length?'有 '+uncertain.length+' 处值得再看一眼':rows.length?'找到 '+rows.length+' 处对应表达':'这句没有提取到可直接核对的限制','studio-emphasis');
  studioNote(s,'在本机检查原话与方法里的数字、原词和明确限制。换了说法也可能被标记，请对照原文判断。');
  const stale=L.applied(d.applied).filter(ref=>!ui.methods.some(m=>m.id===ref.id&&m.edition===ref.edition));
  if(stale.length)studioNote(s,'有 '+stale.length+' 条方法已变更或移除，未用新版核对旧稿。');
  const selected=new Set();
  const apply=studioPrimary(s,'带入继续改','checks-fix',()=>{
    const note=[...selected].map(r=>r.repair||(r.name==='方向冲突'?'核对「'+r.text+'」，以我的原话为准。':r.method?'请保留这条要求的原意「'+r.text+'」。':'请落实原话中的「'+r.text+'」。')).join('\n');
    if(note.length>500){tell('超过 500 字，请少选几条');return}
    studioClose();adjust(note);
  });
  function update(){apply.disabled=!selected.size||!!d.feedback?.successor;studioStatus(s,selected.size?'已选 '+selected.size+' 项':'可勾选要补充的要求')}
  for(const [i,item] of rows.entries()){
    const details=[item.ok?'找到对应表达':'请确认',item.name,item.method,item.evidence&&item.evidence!==item.text?'成稿　'+item.evidence:''].filter(Boolean).join(' · ');
    const row=studioRow(s.body,item.text,details,b=>{
      if(selected.has(item))selected.delete(item);else selected.add(item);
      b.setAttribute('aria-checked',String(selected.has(item)));update();
    },'check-line-'+i,'check');
    row.setAttribute('role','checkbox');row.setAttribute('aria-checked','false');
    row.disabled=item.name==='本机附加';
  }
  studioHeading(s,'你的原话');studioNote(s,[d.raw,d.note].filter(Boolean).join('\n'),'studio-quote');
  studioHeading(s,'本次结果');studioNote(s,full(d),'studio-quote');
  if(!rows.some(r=>r.name!=='本机附加')){
    apply.hidden=true;studioStatus(s,'请对照阅读');
    studioPrimary(s,'继续改','checks-edit',()=>{studioClose();adjust()});return;
  }
  update();
}
on('review-result',resultReview);
function manageLibrary(){
  const s=studioScreen('管理方法库');
  studioRow(s.body,'试跑历史','用现有方法重新匹配，看看哪些原话会改用其他方法',()=>replayScreen(null,null,{editable:true}),'library-replay');
  studioRow(s.body,'批量导入','粘贴提示词，或拖入 Markdown、TXT 和言外备份',importMethods,'library-import');
  const backup=studioRow(s.body,'备份方法','保存当前方法和匹配设置，便于迁移到另一台 Mac',backupMethods,'library-backup');
  backup.disabled=!ui.methods.length;
  studioRow(s.body,'切换项目','当前使用「'+(ui.project||'通用')+'」',projectChooser,'library-project');
  studioStatus(s,'共 '+ui.methods.length+' 条 · 已启用 '+ui.methods.filter(m=>m.enabled).length+' 条');
}
on('method-studio',manageLibrary);
function backupMethods(){
  const s=studioScreen('备份个人方法');
  const snapshot=ui.methods;
  studioNote(s,'备份当前的 '+snapshot.length+' 条方法','studio-emphasis');
  studioNote(s,'写入下载文件夹，包含已停用方法、正文、必留要求、项目名和匹配例句。文件为明文，请妥善保管。');
  studioNote(s,'不包含历史回答、方法旧版、已归档方法、模型连接和 API Key。恢复时会新增方法，重复项自动跳过。');
  studioPrimary(s,'确认备份','backup-yes',()=>studioWrite(s,()=>call('methodBackup',{snapshot,confirmed:true}),folder=>{
    s.actions.replaceChildren();
    studioNote(s,'已保存到下载文件夹\n'+folder,'studio-quote');
    studioStatus(s,'已备份 '+snapshot.length+' 条');
    studioPrimary(s,'完成','backup-done',studioClose).focus();
  }));
  studioStatus(s,'保存在这台 Mac 上');
}
function importMethods(){
  const s=studioScreen('批量导入方法');
  studioNote(s,'一条方法写一段，用单独一行的 --- 隔开。也可以用一级标题区分多条。');
  const input=studioField(s,'import-text','粘贴文本，或拖入一个 .md、.txt、.json 文件','# 回信\n先回答对方最关心的问题。\n---\n# 进展\n把完成的事和被卡住的事分开。',2000000);
  const fileName=studioNote(s,'','studio-note');
  const preview=studioPrimary(s,'预览导入','import-preview',()=>{
    const items=Tools.imports(textIn(input),ui.methods,ui.project);
    reviewImport(items);
  });
  studioStatus(s,'本机解析，最多 500 条');
  s.change=()=>{preview.disabled=!!input.dataset.composing||!textIn(input).trim()||textIn(input).length>2000000};
  s.change();focusText(input);
  s.body.ondragover=e=>{e.preventDefault();s.body.classList.add('drag-over')};
  s.body.ondragleave=()=>s.body.classList.remove('drag-over');
  s.body.ondrop=async e=>{
    e.preventDefault();s.body.classList.remove('drag-over');
    const files=e.dataTransfer?.files;
    if(files?.length!==1||!/\.(md|markdown|txt|json)$/i.test(files[0].name))return tell('一次只接收一个 Markdown、TXT 或 JSON 文件');
    if(files[0].size>6000000)return tell('文件过大，请分批导入');
    if(textIn(input).trim())return tell('请先清空现有内容，再拖入文件');
    try{
      const file=files[0],text=await file.text();
      if(studioView!==s||textIn(input).trim())return;
      if(!text.trim()||text.length>2000000||text.includes('\u0000'))throw Error('请使用非空的 UTF-8 文本文件，最多 200 万字');
      input.textContent=text;fileName.textContent=file.name;s.change();
    }catch(e){tell(err(e))}
  };
  studioDiscard(s,()=>textIn(input));
}
document.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault()});
function reviewImport(items){
  const s=studioScreen('审核导入');
  const snapshot=ui.methods;
  const blocked=items.filter(t=>t.match||t.issue).length;
  studioNote(s,'只新增勾选的条目。同名或正文相同的条目需要手动选择，重复内容不会再写入。');
  const selected=()=>items.filter(t=>t.selected).map(x=>x.row);
  const replay=studioTool(s,'试跑历史','import-replay',()=>replayScreen(Tools.incoming(snapshot,selected()),['',...knownProjects()]));
  const save=studioPrimary(s,'确认导入','import-save',()=>{
    const records=selected();if(!records.length)return;
    studioWrite(s,()=>call('methodImport',{records,snapshot,confirmed:true}),data=>{
      receiveMethods(data);studioClose();drawBrowse('mine',true);tell('已新增 '+records.length+' 条方法');
    });
  });
  function update(){
    const count=selected().length;
    replay.disabled=save.disabled=!count;
    studioStatus(s,'已选 '+count+' / '+items.length+(blocked?' · 跳过 '+blocked+' 条':''));
  }
  for(const item of items){
    const m=item.row,line=textElement('div','','pick-line');
    const issue=item.issue||(item.match?'重复，跳过':item.similar?'同名或正文相同，请确认':'');
    const detail=[issue,m.project||'通用',m.enabled?'自动匹配':'已停用',m.style==='exact'?'本机附加':'融入改写',m.cues].filter(Boolean).join(' · ');
    const row=studioRow(line,m.name||'未命名',detail,b=>{item.selected=!item.selected;b.setAttribute('aria-checked',String(item.selected));update()},'import-item-'+item.index,'check');
    row.setAttribute('role','checkbox');row.setAttribute('aria-checked',String(item.selected));row.disabled=!!(item.match||item.issue);
    const text=[m.text,m.fixed?'必留要求\n'+m.fixed:'',...L.profileFields.filter(k=>m[k]).map(k=>Tools.extras[k]+'\n'+m[k])].filter(Boolean).join('\n\n');
    const body=textElement('p',text,'studio-quote');body.hidden=true;
    const open=studioButton('查看',b=>{body.hidden=!body.hidden;b.textContent=body.hidden?'查看':'收起';b.setAttribute('aria-expanded',String(!body.hidden))});
    open.setAttribute('aria-expanded','false');line.append(open);s.body.append(line,body);
  }
  update();
}
function replayLabel(m){
  return L.applied(m).map(r=>r.name+' v'+(r.edition||1)).join('、')||'无个人方法';
}
function replayCorrection(sample,changed){
  const {d,next}=sample;
  const s=studioScreen('选择要纠正的方法');
  studioNote(s,L.instruction(d.raw).split('\n')[0],'studio-quote');
  const search=studioField(s,'replay-search','已启用的方法','搜索名称、触发说法或适用情形',160,'',true);
  const list=textElement('div','','replay-list');s.body.append(list);
  const enabled=ui.methods.filter(m=>m.enabled&&L.available(m,d.project||''));
  const ids=new Set(L.applied(next).map(m=>m.id));
  enabled.sort((a,b)=>Number(ids.has(b.id))-Number(ids.has(a.id)));
  s.change=()=>{
    if(search.dataset.composing)return;
    const query=textIn(search).trim().toLowerCase();
    const rows=enabled.filter(m=>!query||[m.name,m.cues,m.when].join(' ').toLowerCase().includes(query));
    list.replaceChildren();
    for(const [i,m] of rows.entries()){
      const text=ids.has(m.id)?'当前会用到 · 可设为跳过':'当前未选 · 可优先使用';
      studioRow(list,m.name,text,()=>correctExample(m,d.raw,d.requestMode||'auto',changed),'replay-change-'+i);
    }
    if(!rows.length)list.append(info(enabled.length?'没有匹配的方法':'还没有已启用的个人方法'));
  };
  s.change();studioStatus(s,'先看调整前后的匹配，再决定是否保存');
}
function reviewOne(sample,changed){
  const {d,next,prior}=sample;
  const s=studioScreen('对照这一句');
  if(changed)studioTool(s,'纠正匹配','replay-correct',()=>replayCorrection(sample,changed));
  studioNote(s,d.raw,'studio-quote');
  studioHeading(s,'上次保存 · '+replayLabel(d.applied));
  studioNote(s,full(d),'studio-quote');
  if(Tools.identity(prior)!==Tools.identity(d.applied))studioNote(s,'更改前的自动匹配　'+replayLabel(prior));
  studioHeading(s,'试跑匹配 · '+replayLabel(next));
  for(const method of L.applied(next)){
    if(next?.also?.length)studioNote(s,method.name,'studio-emphasis');
    if(method.style==='blend')studioNote(s,L.material(method),'studio-quote');
    if(L.localTail(method))studioNote(s,'仅本机附加\n'+L.localTail(method),'studio-quote');
  }
  const plan=Poteto.plan(d.raw,[],0,{strategy:d.requestMode||'auto',personal:next,project:d.project||'',serviceOnly:true});
  studioNote(s,needsConnection()?'连接模型后可单独试写。':'只将这句原话与上方可融入的要求发送给 '+shortName(activeEngine().model)+'。不会发送历史回答、例句或项目名。');
  const result=studioNote(s,'','studio-quote');result.hidden=true;
  const start=studioPrimary(s,'单句试写','replay-write',b=>studioRequest(s,b,async()=>{
    const engine=activeEngine();
    const response=await call('rewrite',{expectedProvider:engine.provider,expectedModel:engine.model,input:{...Poteto.forService(plan),quick:Poteto.quickRewrite(plan)}});
    return verifiedDraft(Poteto.fromService(plan,response.text,response.model||engine.model));
  },row=>{
    result.hidden=false;result.textContent=full(row);
    result.scrollIntoView({block:'nearest'});b.textContent='再试一次';
    studioStatus(s,'试写完成 · 未写入历史');
  }));
  start.disabled=needsConnection()||!!plan.stop||Tools.identity(next)!==Tools.identity(plan.personal);
  studioStatus(s,'不会保存或改变反馈');
}
async function replayScreen(after=null,projects=null,options={}){
  const s=studioScreen('试跑历史');
  // Only a standalone replay can write corrections. Imports, merge previews
  // and drafts keep their in-progress edits and snapshots entirely read-only.
  const restart=(undo=null)=>{
    const parent=s.parent;
    parent.libraryChanged=true;
    showStudio(parent);
    replayScreen(null,null,{editable:true,undo});
  };
  const changed=options.editable&&!after?(before,current)=>restart({before,current}):null;
  if(options.undo){
    const {before,current}=options.undo;
    studioRow(s.body,'撤回刚才对「'+before.name+'」的纠正','恢复之前的适用例句，保留版本记录',()=>{
      const edited={...current,include:before.include||'',exclude:before.exclude||'',related:before.related||''};
      return studioWrite(s,()=>call('methodSave',{record:edited,correcting:current}),rows=>{
        ui.methods=rows;restart();tell('已恢复原来的匹配例句');
      });
    },'replay-undo','undo');
  }
  const rows=Tools.samples(ui.records,projects||[ui.project||'']);
  studioNote(s,after?'比较保存前后会命中哪些方法。优先显示改动影响到的好用稿和收藏。':'比较当时用过的方法和现在的本机匹配。试跑不含模型临时选的方法，同句优先取好用版。');
  const counts=studioNote(s,'正在本机匹配…','studio-emphasis');
  if(!rows.length){
    counts.textContent='这个范围还没有历史记录';
    studioNote(s,'保存一版改写后，就能在这里比较新旧匹配。');return;
  }
  const samples=[];
  const list=textElement('div','','replay-list');s.body.append(list);
  const filter=studioTool(s,'只看变化','replay-filter',b=>{
    onlyChanged=!onlyChanged;
    b.setAttribute('aria-pressed',String(onlyChanged));b.textContent=onlyChanged?'查看全部':'只看变化';draw();
  });
  filter.disabled=true;
  let onlyChanged=false;
  const total=rows.length;
  let checkpoint=performance.now();
  studioStatus(s,'本机匹配，不调用模型');
  for(const [index,d] of rows.entries()){
    if(studioView!==s)return;
    samples.push(Tools.replay(d,after?ui.methods:null,after||ui.methods));
    if(performance.now()-checkpoint>12){
      counts.textContent='已检查 '+(index+1)+' / '+total+' 句';
      await new Promise(resolve=>setTimeout(resolve,0));
      checkpoint=performance.now();
    }
  }
  if(studioView!==s)return;
  const changes=samples.filter(x=>x.changed).length,risk=samples.filter(x=>x.risk).length;
  samples.sort((a,b)=>Number(!!b.risk)-Number(!!a.risk)||Number(b.changed)-Number(a.changed));
  counts.textContent=total+' 句中有 '+changes+' 句匹配变化'+(risk?'，其中 '+risk+' 句曾标记好用或收藏':'');
  filter.disabled=!changes;
  function draw(){
    const filtered=onlyChanged?samples.filter(x=>x.changed):samples;
    list.replaceChildren();s.body.scrollTop=0;
    let i=0;
    function more(){
      const start=i;
      for(const x of filtered.slice(start,start+40)){
        const {d,prior,next,state}=x;
        const detail=[d.project,state,x.risk?'重点核对':'',replayLabel(prior)+(x.changed?' → '+replayLabel(next):'')].filter(Boolean).join(' · ');
        studioRow(list,d.raw,detail,()=>reviewOne(x,changed),'replay-case-'+i);i++;
      }
      if(i<filtered.length)list.append(studioButton('继续显示',b=>{b.remove();more()}));
    }
    more();
    studioStatus(s,changed?'本机匹配 · 点开可纠正或单句试写':'只在本机匹配 · 点开任一句可单独试写');reflow();
  }
  draw();
}
on('method-replay',()=>{
  const d=methodData();
  if(d.enabled&&!d.cues)d.cues=L.suggestCues(d.name,d.category);
  const prior=ui.methods.find(m=>m.id===d.id),changed=!d.id||formChanged();
  const scopes=prior?[prior.project||'',d.project||'']:[d.project||''];
  const affectsGlobal=scopes.includes('');
  replayScreen(changed?Tools.incoming(ui.methods,[d]):null,affectsGlobal?['',...knownProjects()]:scopes);
});
on('merge-replay',()=>{
  const run=V.summary,groups=run?.groups.filter(g=>g.selected);
  if(!groups?.length||run.stale)return;
  const updates=groups.map(g=>({...g.items[0],text:g.text,fixed:g.fixed,cues:g.cues}));
  replayScreen(Tools.incoming(run.snapshot,updates,groups.flatMap(g=>g.ids)),['',...knownProjects()]);
});
