'use strict';
let refTimer,refOpenTimer;
const intelligence=window.YanwaiIntelligence;
function smartTarget(){
  const {provider,model,base,auth}=activeEngine();
  return {expectedProvider:provider,expectedModel:model,expectedBase:base,expectedAuth:auth};
}
function smartOptions(automatic,extra={}){
  return {enabled:!!ui.config.smart&&serviceOnly()&&!needsConnection(),project:ui.project,automatic,...extra};
}
function drawSmart(raw,personal,intent,visible){
  hide('smart-line');ui.smartPreview=null;
  if(!visible||!raw||!serviceOnly()||needsConnection()||raw.length>5000||ui.personalChoice!=='auto'||ui.method!=='auto')return false;
  const options=smartOptions(true);
  const plan={raw,personal,requestMode:ui.method,strategy:intent.id,stop:!!intent.stop,polish:L.polished(raw)};
  if(intelligence.clearRequest(plan,options))return true;
  const candidates=intelligence.candidatesFor(plan,ui.methods,options);
  if(candidates.length){
    ui.smartPreview={candidates,personal};
    put('smart-brief','AI 将从 '+candidates.length+' 条候选中选用合适的方法');
    $('smart-preview').dataset.tip='查看这次会发给模型的候选要点';
    show('smart-line');
  }
  return false;
}
function closeRefs(refocus=false){
  clearTimeout(refTimer);clearTimeout(refOpenTimer);
  hide('sources');ui.hoverLocked=false;
  $('reference').setAttribute('aria-expanded','false');
  if(refocus)$('reference').focus({preventScroll:true});
  reflow();
}
function openRefs(lock=false){
  clearTimeout(refTimer);clearTimeout(refOpenTimer);hideTip();
  const row=ui.current;if(!row||ui.working||ui.editing||ui.adjusting||!(row.refs?.length||row.applied)||ui.page!=='composer')return;
  if(lock)ui.hoverLocked=true;
  const items=$('source-list');items.replaceChildren();
  put('ref-heading',row.chosen?.length?'这次参考的方法':'改写依据');
  const used=L.applied(row.applied);
  const available=hit=>ui.methods.find(m=>m.enabled&&m.id===hit.id&&m.edition===hit.edition&&L.available(m,ui.project));
  for(const [index,applied] of used.entries()){
    const entry=textElement('div','','refitem personal-evidence');
    entry.append(textElement('h3',applied.name+' · 第 '+applied.edition+' 版'+(row.autoPicked?.includes(applied.id)?' · AI 选用':'')));
    const links=textElement('div','','method-actions');
    const link=textElement('button','查看我的方法','textbtn link');link.onclick=()=>openMethodID(applied.id);
    links.append(link);
    const current=available(applied);
    if(current&&row.autoPicked?.includes(applied.id)){
      const correct=textElement('button','纠正','textbtn link');
      correct.id='correct-auto-'+index;
      correct.setAttribute('aria-label','纠正 AI 选择的「'+applied.name+'」');
      correct.onclick=()=>{
        closeRefs(true);
        correctExample(current,row.raw,row.requestMode||'auto',null,true);
      };
      links.append(correct);
    }
    entry.append(links);items.append(entry);
  }
  if(row.autoPicked?.length&&used.length&&used.every(available)){
    const save=textElement('button','记住这组选择','textbtn link');
    save.id='remember-result';save.onclick=()=>{
      closeRefs(true);
      rememberPicker(row.raw,used.map(m=>m.id),row.requestMode||'auto');
    };
    items.append(save);
  }
  if(row.note)items.append(textElement('p','这次补充的要求  '+row.note,'applied-note'));
  const quoted=[];
  for(const id of row.refs||[]){
    const ref=Poteto.reference(id),quote=Poteto.matchQuote(id,row,quoted);
    if(quote)quoted.push(quote);
    const item=document.createElement('div');item.className='refitem';
    const title=document.createElement('h3');title.textContent=ref.title;
    const link=document.createElement('a');link.href=ref.url;link.rel='noreferrer noopener';link.textContent=ref.source+' · '+ref.name;link.append(svg('external'));
    link.onclick=e=>{e.preventDefault();call('open',{url:ref.url}).catch(e=>tell(err(e)))};
    const body=document.createElement('p');body.textContent=row.chosen?.includes(id)?ref.point:ref.summary;
    item.append(title,link,body);
    if(quote){const q=document.createElement('p');q.className='quote';q.textContent='「'+quote+'」';item.append(q)}
    items.append(item);
  }
  show('sources');items.scrollTop=0;$('reference').setAttribute('aria-expanded','true');
  reflow();
}
function leaveRefs(){
  clearTimeout(refOpenTimer);clearTimeout(refTimer);
  if(!ui.hoverLocked)refTimer=setTimeout(()=>closeRefs(),180);
}
$('reference').addEventListener('pointerenter',e=>{
  if(e.pointerType!=='mouse')return;
  clearTimeout(refTimer);if($('sources').hidden)refOpenTimer=setTimeout(()=>openRefs(),200);
});
$('reference').addEventListener('pointerleave',leaveRefs);
$('sources').addEventListener('pointerenter',()=>clearTimeout(refTimer));
$('sources').addEventListener('pointerleave',leaveRefs);
on('reference',e=>{
  if(ui.hoverLocked){closeRefs();return}
  openRefs(true);
  if(e.detail===0)$('source-close').focus({preventScroll:true});
});
on('source-close',()=>closeRefs(true));
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#sources,#reference'))closeRefs();
});
function setBusy(value){
  ui.working=value;document.body.classList.toggle('busy',value);
  $('composer').setAttribute('aria-busy',String(value));
  $('mic').disabled=value;updateNav();
  $('draft').setAttribute('contenteditable',value?'false':'plaintext-only');
  $('waiting').hidden=!value;
  if(value){closeMethods();hide('smart-line');hide('applied-rule');hide('rule-extra');hide('suggest-learning');$('commands').hidden=true;hide('ideas');hide('draft-note');hide('similar');hide('matches');hide('revise-raw');$('composer').classList.remove('has-result')}
}
function updateDraft(raw=textIn($('draft'))){
  const s=raw.trim();
  if(!ui.working&&ui.issue&&s!==ui.issue){ui.issue='';ui.retry=null;hide('generation-issue')}
  const composing=!!$('draft').dataset.composing;
  const result=!!ui.current&&!ui.working&&!s&&!composing&&!ui.recording;
  $('hint').hidden=!!raw||composing;
  put('hint',ui.recording?'正在听写…':result?(ui.current.kept?'按 ↑ 编辑原话，或输入新任务':ui.current.raw.replace(/\s+/g,' ')):needsConnection()?'先连接模型，即可把一句话改成提示词':'想让 AI 帮你做什么？');
  $('draft').setAttribute('aria-placeholder',result?ui.current.raw:needsConnection()?'先连接模型，即可把一句话改成提示词':'想让 AI 帮你做什么？');
  $('draft').setAttribute('aria-label',result?'输入新原话，或按上箭头修改上句':'输入原话');
  $('revise-raw').hidden=!result;
  const disabled=!ui.recording&&((!s&&!needsConnection())||s.length>5000||ui.working||composing);
  $('send').disabled=disabled;$('send').setAttribute('aria-disabled',String(disabled));
  const matched=(!composing&&s&&!ui.working&&!ui.recording)?versions(Poteto.normalizeKey(s)):[];
  // On legacy drafts which missed a personal method, disclose the new
  // match before regeneration. The reference menu describes the saved draft.
  const retry=result&&!ui.current.applied&&!ui.current.personalSkipped&&ui.current.strategy==='auto'&&
    Poteto.shouldUpgrade(ui.current.raw,ui.current);
  const personal=drawPersonal(retry?ui.current.raw:s,!ui.recording&&!ui.working&&(!result||retry)&&!composing,!!retry);
  ui.retryPersonal=retry?personal:null;
  ui.matched=preferredVersion(matched,s,ui.method,personal);
  const intent=drawMethod(s);
  $('matches').hidden=!ui.matched||!!ui.issue;
  if(personal&&s.length<=4400)hide('draft-note');
  const fresh=ui.matched&&shouldWrite(s,ui.matched,ui.method,personal);
  const endorsed=ui.matched?.feedback?.rating==='good'&&!fresh;
  if(ui.matched){
    put('match-title',ui.matched.title);
    put('match-versions',(outcomeLabel(ui.matched)?outcomeLabel(ui.matched)+' · ':'')+'已保存 '+matched.length+' 版 · '+ago(ui.matched.created));
    put('refresh',fresh?(intent.id==='prevent'?'防复发改写':'按新方式改写'):'生成新版');
    $('refresh').hidden=!!fresh;
  }
  const direct=drawSmart(s,personal,intent,!composing&&!ui.working&&!ui.recording&&!ui.issue&&(!ui.matched||fresh));
  const label=direct?'用原话':ui.recording?'结束听写':needsConnection()&&(!ui.matched||fresh)?'连接模型':ui.matched?fresh?(intent.id==='prevent'?'防复发改写':ui.matched.feedback?.rating==='fix'?'重新改写':'按新方式改写'):endorsed?'复用好用版':'复用上版':'改写';
  put('send-label',label);$('send').setAttribute('aria-label',label==='改写'?'改写提示词':label);
  $('send').dataset.tip=direct?'这句已很明确，不调用模型。⌘R 仍可重写':label+'  ↵';
  ui.similar=(!ui.matched&&!ui.working&&!ui.issue&&!composing&&!ui.recording&&s)?localNear(s):null;
  $('similar').hidden=!ui.similar;if(ui.similar)put('similar-see',ui.similar.raw);
  $('result').hidden=!result;$('composer').classList.toggle('has-result',result);
  $('commands').hidden=result||ui.working||!!ui.issue;
  $('ideas').hidden=!!raw||result||ui.working||ui.recording||composing||!!ui.issue;
  drawLearningSuggestion(!$('ideas').hidden);
  $('new').hidden=!result&&!s;
  $('pick-methods').disabled=ui.recording||composing;
  put('project-caption',ui.project||(Array.isArray(ui.personalChoice)?'已选 '+ui.personalChoice.length:'选方法'));
  $('pick-methods').dataset.tip=(ui.project?'当前项目「'+ui.project+'」 · ':'')+'选择方法、纠正匹配或切换项目';
  $('technique').disabled=ui.recording;$('model-short').disabled=ui.recording;
  updateNav();
  if(!result)closeRefs();
  reflow();
}
function renderResult(animate=false){
  const d=ui.current;if(!d){hide('result');return}
  put('goal',d.title);put('body',d.body.trimStart());
  $('fav').setAttribute('aria-pressed',String(!!d.star));
  $('fav').setAttribute('aria-label',d.star?'取消收藏':'收藏这一版');$('fav').dataset.tip=d.star?'取消收藏':'收藏这一版';
  const group=versions(d.key);
  if(!d.id)group.unshift(d);
  const idx=group.findIndex(x=>x===d||x.id===d.id);
  $('versions').hidden=group.length<2;
  put('vtext',(group.length-idx)+' / '+group.length);
  $('older').disabled=idx<0||idx>=group.length-1;$('newer').disabled=idx<=0;
  $('put').hidden=!ui.offer;
  if(ui.offer)$('put').dataset.tip='填回 '+ui.offer.app+'，不发送';
  $('reading').classList.toggle('show',animate);
  $('goal').classList.toggle('long',d.title.length>30);
  $('reading').scrollTop=0;
  const m=Poteto.method(d.strategy);
  const title=(d.applied?.also?.length?d.applied.name+' +'+d.applied.also.length:d.applied?.name)||(d.chosen?.length&&m.id==='auto'?d.chosen.length+' 个方法':'')||(m.id==='auto'?(titles[d.topic]||'改写依据'):m.name);
  put('used-method',title);$('used-icon').replaceChildren(svg(d.applied||m.id==='auto'?'book':m.icon));
  $('reference').setAttribute('aria-label',title+'，查看改写依据');
  $('keep-label').hidden=!d.kept;
  put('keep-label',d.kept==='equivalent'?'没有实质改动，已保留原话':d.kept==='model'?'原话可以直接用':'原话已清楚');
  const repeat=d.kept==='equivalent';
  $('again').lastElementChild.textContent=repeat?'再试一次':'重写';
  $('again').setAttribute('aria-label',repeat?'再试一次，补充具体要求':'重新生成');
  $('again').dataset.tip=repeat?'换个切入点，补充具体要求  ⌘R':'重新生成  ⌘R';
  if(!$('copy')._reset)resetCopy($('copy'));
  $('compare').hidden=!!d.kept&&group.length<2;
  const note=[d.project,shortName(labelEngine(d))].filter(Boolean);
  if(!d.id&&!d.kept)note.push('未保存');
  put('origin',note.join(' · '));show('origin');
  $('origin').dataset.tip=labelEngine(d)+(d.retained&&d.mode==='service'?' · 已保留原话限制':'')+' · 切换模型';
  $('reference').hidden=!(d.refs?.length||d.applied);
  paintOutcome();paintComparison();reflow();
}
function view(d,animate=false,focus=true,keepCompare=false){
  if(!d)return;
  if(ui.current!==d&&$('copy')._reset){clearTimeout($('copy')._reset);$('copy')._reset=null}
  closeRefs();closeMethods();ui.fixedTail='';ui.current=d;ui.editing=false;ui.issue='';ui.retry=null;hide('generation-issue');
  if(ui.adjusting)closeAdjust(false);
  if(!keepCompare)ui.comparing=false;
  ui.method='auto';ui.personalChoice='auto';
  document.querySelector('.entry').inert=false;document.body.classList.remove('editing');
  if(ui.page!=='composer')page('composer');
  hide('revision');show('reading');show('ops');show('review');show('spread');
  setText('draft','');updateDraft('');renderResult(animate);
  if(focus)focusText($('draft'));
}
function changeVersion(delta){
  const d=ui.current;if(!d)return;
  const group=versions(d.key);
  if(!d.id)group.unshift(d);
  const idx=group.findIndex(x=>x===d||x.id===d.id);
  const btn=$(delta>0?'older':'newer');
  if(group[idx+delta]){
    view(group[idx+delta],false,false,true);
    (btn.disabled?$(delta>0?'newer':'older'):btn).focus({preventScroll:true});
  }
}
async function saveResult(d){
  const saved=await changeHistory('save',{record:d});
  ui.records.unshift(saved);return saved;
}
let busyTextTimer;
function generationError(ticket,raw,message,local=false,rejected){
  if(ticket!==ui.ticket)return;
  clearTimeout(busyTextTimer);ui.query='';setBusy(false);
  ui.issue=raw;ui.retry=rejected?{...ui.pending,rejected}:ui.pending;setText('draft',raw,true);updateDraft();
  const engine=activeEngine();
  const retryFast=engine.provider==='opencode-go'&&engine.model==='deepseek-v4.1-flash'&&/没有返回正文|回复被截断/.test(message);
  if(retryFast)ui.retry={...ui.retry,retryFast:true};
  put('try-again',retryFast?'快速重试':'重试');
  $('try-again').dataset.tip=retryFast?'保留原话和方法，关闭本次深度思考后再试':'用保留的原话和要求再试';
  $('try-offline').hidden=serviceOnly()||local;
  put('error-detail',message);show('generation-issue');
  reflow();
}
on('try-again',()=>generate(draft(),true,!!ui.retry?.offline,ui.retry));
on('try-offline',()=>generate(draft(),true,true,ui.retry));
on('fix-service',()=>openEngines('composer'));
// A rejected local model draft gets one new inference. Never save the
// category fallback as an answer, or make a second paid request implicitly.
async function inferDraft(p,active){
  let reason='';
  for(let attempt=0;attempt<2;attempt++){
    const text=await call('infer',{prompt:attempt?Poteto.retryPrompt(p,reason):p.prompt,variant:attempt?0:p.k});
    if(!active())return null;
    if(!text?.trim())throw Error('本机模型未返回内容，原话已保留');
    const row=Poteto.finish(p,text);
    if(row.mode!=='local'||row.reason==='stop')return row;
    reason=row.reason||'scope';
  }
  throw Error('本机改写没有保留你的要求。原话已保留，请重试或换个模型');
}
function verifiedDraft(row){
  if(row.mode==='local'&&row.reason!=='stop')throw Error('模型的改写与要求冲突，请重试或调整方法');
  return row;
}
async function generate(text,force=false,onceOffline=false,params=null){
  const raw=String(text||'').trim();
  const engine=onceOffline&&!serviceOnly()?builtin:activeEngine(),online=engine.provider!=='bundled';
  if(!raw||ui.working||ui.recording){if(!raw)focusText($('draft'));return}
  if(raw.length>5000){tell('原话超过 5000 个字符，请精简后再试');return}
  if(ui.page!=='composer')page('composer');
  const staged=params||(ui.issue===raw&&ui.retry)||{strategy:ui.method};
  const options={...staged,project:ui.project};
  // Transport retries must not turn a first attempt into an explicit rewrite.
  if(!Object.hasOwn(options,'explicitRewrite'))options.explicitRewrite=!!force;
  if(!Object.hasOwn(options,'automatic'))options.automatic=ui.personalChoice==='auto'&&!options.note;
  if(!Object.hasOwn(options,'personal'))options.personal=personalMatch(raw,ui.personalChoice,options.strategy)?.method||null;
  if(ui.issue===raw)force=true;ui.issue='';hide('generation-issue');
  ui.pending={...options,offline:onceOffline};ui.carry=null;
  const key=Poteto.normalizeKey(raw),saved=versions(key);
  const choice=preferredVersion(saved,raw,options.strategy,options.personal);
  if(!force&&choice&&!shouldWrite(raw,choice,options.strategy,options.personal)){
    view(choice);tell(choice.feedback?.rating==='good'?'已复用你标记好用的版本':'已复用历史版本，点「重写」可生成新版',1800);return
  }
  if(needsConnection()){
    openEngines('composer');feedback('先保存模型连接，再按回车改写。原话已保留。');return;
  }
  const past=[...saved];if(ui.current?.key===key&&!ui.current.id)past.unshift(ui.current);
  const p=Poteto.plan(raw,past.map(full),past.length,{...options,serviceOnly:online});
  const smart=smartOptions(options.automatic,{force:options.explicitRewrite,rejected:options.rejected,retryFast:options.retryFast});
  // A retry can drop a revoked choice but never silently add a candidate
  // the user didn't see when submitting this draft.
  if(options.candidateKeys)smart.candidateKeys=options.candidateKeys;
  const job=online?intelligence.prepare(p,ui.methods,smart):null;
  if(job)ui.pending.candidateKeys=job.candidates.map(intelligence.candidateKey);
  if(job?.direct){
    if(ui.project)job.direct.project=ui.project;
    view(job.direct,true);return;
  }
  ui.query=raw;
  const ticket=++ui.ticket;
  closeRefs();hide('result');hide('hint');hide('matches');tell('');
  $('reading').classList.remove('show');setBusy(true);
  put('pending-text',(online?shortName(engine.model):'本机 Qwen')+(options.note?' 正在按补充要求改写…':job?.candidates.length?' 正在选方法并改写…':p.strategy==='prevent'?' 正在梳理修复和验证条件…':' 正在改写…'));
  setText('draft',raw);hide('hint');$('stop').focus({preventScroll:true});
  clearTimeout(busyTextTimer);busyTextTimer=setTimeout(()=>{
    if(ui.working&&ui.ticket===ticket)put('pending-text',online?'正在等待 '+engine.model+' 的回复…':'正在用本机模型生成，第一次会久一点…');
  },8500);

  let output;
  try{
    if(online){
      output=await call('rewrite',{...smartTarget(),smart:!!job.candidates.length,input:job.packet});
    }else output=await inferDraft(p,()=>ticket===ui.ticket);
  }catch(e){
    if(ticket!==ui.ticket)return;
    generationError(ticket,raw,err(e),!online,e?.rejected);return;
  }
  if(ticket!==ui.ticket)return;
  clearTimeout(busyTextTimer);
  let result,storageError;
  try{
    if(online){
      result=verifiedDraft(intelligence.finish(job,output.text,output.model||engine.model));
      result.provider=engine.provider;
    }else result=output;
    if(ui.project)result.project=ui.project;
    if(!result.applied&&ui.personalChoice==='off')result.personalSkipped=true;
    if(result.kept){
      setBusy(false);ui.query='';view(result,true);return;
    }
    if(past.some(d=>full(d)===full(result)&&d.feedback?.rating==='fix')){
      setBusy(false);view(past.find(d=>full(d)===full(result)&&d.feedback?.rating==='fix'));
      tell('结果与待改版相同，点「待改」可用反馈调整方法',3200);return;
    }
    if(past.some(d=>full(d)===full(result)&&YanwaiTools.identity(d.applied)===YanwaiTools.identity(result.applied))){
      setBusy(false);
      view(past.find(d=>full(d)===full(result)&&YanwaiTools.identity(d.applied)===YanwaiTools.identity(result.applied)));
      tell('这次与旧版相同，已为你打开旧版');return;
    }
  }catch(e){
    generationError(ticket,raw,err(e),!online,e?.rejected);return;
  }
  if(ui.config.autosave){
    ui.saving=true;$('stop').disabled=true;
    try{result=await saveResult(result)}catch(e){storageError=err(e)}finally{ui.saving=false;$('stop').disabled=false}
  }
  if(ticket!==ui.ticket)return;
  setBusy(false);
  view(result,true);ui.query='';
  if(storageError)tell('未保存，请先复制。'+storageError,4000);
}
function stop(){
  if(!ui.working||ui.saving)return;
  ui.ticket++;clearTimeout(busyTextTimer);call('cancel').catch(()=>{});
  const text=ui.query;ui.query='';setBusy(false);
  if(ui.pending?.note&&ui.current){view(ui.current);adjust(ui.pending.note);tell('已停止，补充要求已保留',1400);return}
  setText('draft',text,true);updateDraft();tell('已停止，原话已保留',1400);
}
function resetCopy(button){
  clearTimeout(button._reset);button._reset=null;
  const kept=!!ui.current?.kept;
  button.replaceChildren(svg('copy'),textElement('span',kept?'复制原话':'复制'));
  button.setAttribute('aria-label',kept?'复制原话':'复制提示词');
}
async function copy(d,button,hidePanel=false){
  if(!d)return;
  hideTip();
  try{
    await call('copy',{text:full(d),dismiss:hidePanel});
    if(hidePanel)return;
    if(button?.id==='copy'){
      clearTimeout(button._reset);button.replaceChildren(svg('check'),textElement('span','已复制'));
      button.setAttribute('aria-label','已复制提示词');
      button._reset=setTimeout(()=>resetCopy(button),1200);
      return;
    }
    if(button?.classList.contains('icon')){
      clearTimeout(button._reset);button.replaceChildren(svg('check'));button.dataset.tip='已复制';
      button._reset=setTimeout(()=>{button.replaceChildren(svg('copy'));button.dataset.tip=button.id==='copy'?'复制  ⌘⇧C':'复制提示词'},1300);
    }
    tell('已复制提示词',1200);
  }catch(e){tell('复制未成功，请选中正文手动复制',2600)}
}
async function toggleStar(d,fromList=false){
  if(!d)return;
  try{
    if(!d.id){d=await saveResult(d);ui.current=d}
    const starred=!d.star;
    await changeHistory('star',{id:d.id,value:starred});d.star=starred;invalidateArchive();
    if(ui.current?.id===d.id)ui.current=d;
    if(fromList)renderList(true);else renderResult();
    tell(starred?'已收藏这一版':'已取消收藏',1200);
  }catch(e){tell(err(e))}
}
function startEdit(){
  if(!ui.current||ui.working||ui.adjusting)return;
  closeRefs();ui.editing=true;document.querySelector('.entry').inert=true;document.body.classList.add('editing');
  ui.comparing=false;hide('spread');hide('review');hide('ops');hide('origin');show('revision');updateNav();
  const editableText=Poteto.revisionBase(ui.current);
  ui.fixedTail=full(ui.current).slice(editableText.length);
  put('edit-note',ui.fixedTail?'另存新版，附加规则保持原样':'修改后会另存一版');
  setText('rewrite',editableText,true);
  $('save-edit').disabled=true;
}
function cancelEdit(){if(ui.current)view(ui.current)}
function validEdit(s){return s.trim()!==Poteto.revisionBase(ui.current)&&s.trim().length>0&&s.length<=12000}
async function saveEdit(){
  const s=textIn($('rewrite')).trim();
  if(!ui.current||!validEdit(s))return;
  const parts=s.split(/\n+/),title=parts.shift(),body=parts.join('\n').trim();
  if(title.length>140){tell('首行太长了，请把具体要求放到下一行');return}
  try{
    const d={...ui.current,title,body:body+(ui.fixedTail||''),mode:'manual',refs:[],parent:ui.current.id||''};delete d.note;
    delete d.id;delete d.created;delete d.star;delete d.engine;delete d.retained;delete d.provider;
    delete d.trial;delete d.feedback;delete d.chosen;delete d.kept;
    const next=await saveResult(d);view(next);tell('已另存为新版',1400);
  }catch(e){tell(err(e))}
}
function regenerate(){
  const d=ui.current;if(!d)return;
  // Regeneration works from the raw sentence alone. Refinement is an explicit action.
  const strategy=d.requestMode||'auto';
  // A prior AI choice is not permission to send those entire method bodies.
  if(d.autoPicked?.length){generate(d.raw,true,false,{strategy,automatic:true});return}
  const personal=d.applied?priorPersonal(d,strategy):ui.retryPersonal;
  generate(d.raw,true,false,{strategy,personal,automatic:!d.personalSkipped&&!d.applied});
}
function prefill(text,select=false){
  if(ui.working)return;
  if(ui.editing)cancelEdit();if(ui.adjusting)closeAdjust(false);
  page('composer');setText('draft',text,select?'select':true);updateDraft();
}
async function putBack(){
  const d=ui.current;
  if(!d||!ui.offer)return;
  try{
    const ok=await call('replace',{text:full(d)});
    ui.offer=null;hide('put');
    if(!ok)tell('原选区已改变或不支持替换，已复制，请手动粘贴',3800);
  }catch(e){tell(err(e))}
}
editable($('draft'),5000,updateDraft);
editable($('rewrite'),12000,value=>{$('save-edit').disabled=!ui.current||!validEdit(value)});
on('edit',startEdit);on('cancel-edit',cancelEdit);on('save-edit',saveEdit);
on('older',()=>changeVersion(1));on('newer',()=>changeVersion(-1));
on('fav',()=>toggleStar(ui.current));on('again',regenerate);
on('copy',()=>copy(ui.current,$('copy')));on('put',putBack);
on('send',()=>{if(ui.working)stop();else if(ui.recording)call('voiceStop');else if(draft())generate(draft());else if(needsConnection())openEngines('composer');else focusText($('draft'))});
on('stop',stop);on('reuse',()=>view(ui.matched));on('matchcopy',()=>copy(ui.matched,$('matchcopy')));on('refresh',()=>generate(draft(),true));
