'use strict';
// A copy is not a verdict. Only an explicit rating or adoption writes anything.
function feedbackSource(d){
  return d.id?{id:d.id}:{sourceRecord:d};
}
function mergeHistory(row){
  if(!row)return;
  const i=ui.records.findIndex(r=>r.id===row.id);
  if(i<0)ui.records.unshift(row);else ui.records[i]=row;
  invalidateArchive();
}
function paintOutcome(){
  const d=ui.current;if(!d)return;
  const f=d.feedback,linked=f?.successor,ok=f?.rating==='good',fix=f?.rating==='fix';
  put('outcome-caption',linked?'已根据反馈试写新版':ok?'已标记好用，同句优先复用':fix?'待改 · '+f.note:d.trial?'新方法用起来怎么样？':d.id?'用后反馈':'标记反馈会保存这一版');
  $('outcome-caption').dataset.tip=fix?f.note:'';
  $('follow-next').hidden=!linked;
  for(const id of ['mark-good','mark-fix']){
    const el=$(id);
    el.hidden=!!linked;el.disabled=!!ui.rating;el.setAttribute('aria-pressed',String(id==='mark-good'?ok:fix));
  }
  $('mark-good').dataset.tip=ok?'撤销好用':'下次同句优先复用';
  $('mark-fix').dataset.tip=fix?'继续改进或撤销反馈':'记录一条改进意见';
}
async function rateResult(rating,note=''){
  const d=ui.current;
  if(!d||ui.rating||ui.working||d.feedback?.successor)return;
  ui.rating=true;paintOutcome();
  if(ui.adjusting)validateDirection(note);
  try{
    const saved=await changeHistory('rate',{...feedbackSource(d),rating,note});
    mergeHistory(saved);ui.skipAdvice=false;
    if(ui.current!==d)return;
    ui.current=saved;
    if(ui.adjusting)closeAdjust(false);
    paintOutcome();renderResult();
    $(rating==='fix'?'mark-fix':'mark-good').focus({preventScroll:true});
    tell(rating==='fix'?'已存到「历史 · 待跟进」，可以稍后试写':rating==='good'?'已记住这一版':'已撤销标记',1800);
  }catch(e){tell(err(e))}
  finally{
    ui.rating=false;paintOutcome();
    if(ui.adjusting)validateDirection(textIn($('direction')));
    else if(ui.current&&!draft())$(rating==='fix'?'mark-fix':'mark-good').focus({preventScroll:true});
  }
}
on('mark-good',()=>rateResult(ui.current?.feedback?.rating==='good'?'':'good'));
on('mark-fix',()=>adjust(ui.current?.feedback?.note||'',true));
on('follow-next',()=>view(bookIndex().byID.get(ui.current?.feedback?.successor)));
on('save-fix',()=>{
  const note=textIn($('direction')).trim(),f=ui.current?.feedback;
  if(!note||$('save-fix').disabled)return;
  if(f?.rating==='fix'&&f.note===note)rateResult('');
  else rateResult('fix',note);
});
function prepareRule(){
  const d=ui.current,note=textIn($('direction')).trim();
  if(!d||!ui.adjusting||!note||$('for-future').disabled)return;
  if(d.feedback?.successor){tell('这版已经更新，请在试写版上继续改');return}
  const auto=personalMatch(d.raw,'auto',d.requestMode||'auto')?.method;
  const previous=d.applied&&ui.methods.find(m=>m.id===d.applied.id&&m.enabled);
  const old=auto&&L.fullMethod(auto).includes(note)?auto:previous||auto;
  const category=L.category(d),[label,cues]=L.categories[category];
  const m=old?{...old}:{name:category==='other'?'':label+'偏好',category,cues,enabled:true,style:'blend',sources:[],text:''};
  delete m.also;
  const strict=L.isStrict(note);
  if(!L.fullMethod(m).includes(note)){
    if(strict&&old&&m.style==='blend')m.fixed=[m.fixed||'',note].filter(Boolean).join('\n');
    else{
      m.text=[m.text.trim(),note].filter(Boolean).join('\n');
      if(!old&&strict)m.style='exact';
    }
  }
  m.sources=[...new Set([...(m.sources||[]),d.id].filter(Boolean))].slice(-1000);
  const banner=old?(m.fixed?.includes(note)?'这条反馈会逐字保留。':'已把反馈写在末尾。')+'可以直接修改，采纳试写后才更新原方法。':'把这次要求留给以后。检查触发说法和正文，采纳试写后才会保存。';
  const feedback=ui.feedbackMode;
  closeAdjust(false);if(!enterVault())return;
  V.flow={source:d,note,feedbackMode:feedback};
  editMethod(m,'feedback',banner,[d],old);
  const text=$(m.fixed?.includes(note)?'method-must':'method-text');focusText(text,'end');text.scrollTop=text.scrollHeight;
  if(!m.name)focusText($('method-name'));
  else if(!m.cues)focusText($('method-cues'));
  else text.scrollIntoView({block:'nearest'});
}
on('for-future',prepareRule);

function trialExamples(){
  if(V.flow)return [V.flow.source];
  if(V.evidence?.length)return V.evidence;
  if(ui.current&&!draft())return [ui.current];
  return [];
}
function updateTestAction(m,changed){
  const fromFix=!!V.flow,button=$('method-test');
  V.replay=fromFix&&!!m.id&&!changed&&L.fullMethod(m).includes(V.flow.note);
  $('method-save').hidden=fromFix;
  $('method-delete').hidden=fromFix||!m.id;
  $('method-use').hidden=fromFix||!m.id||changed;
  $('method-history').hidden=fromFix||!m.id;
  $('method-skill').hidden=fromFix;
  $('method-active').disabled=fromFix;
  button.hidden=!fromFix&&(!trialExamples().length||!m.enabled||!!m.id&&!changed);
  button.className=fromFix?'primary':'action';
  const issues=L.conflicts(L.fullMethod(m));
  const missing=!(m.cues||L.suggestCues(m.name,m.category));
  button.disabled=(!V.replay&&$('method-save').disabled)||missing||!!issues.length||V.loading||!!$('method-form').querySelector('[data-composing]');
  if(!button.hidden){
    if(issues.length)put('style-hint','请先统一「'+issues.join('、')+'」的要求，再试写。');
    else if(missing)put('style-hint','填写一个能触发这条方法的说法，再试写。');
    else if(V.replay)put('style-hint','这条反馈已写入当前方法。可以直接试写，无需再存一版方法。');
    else if(m.id&&!changed)put('style-hint','调整方法后可以试写。');
    button.dataset.tip='先看原话和要使用的方法，确认后才生成';
  }
}
function previewTrial(){
  if(V.mode!=='editor'||V.loading||$('method-test').hidden||$('method-test').disabled)return;
  const method=methodData(),items=trialExamples();
  if(!method.cues)method.cues=L.suggestCues(method.name,method.category);
  if(!items.length)return;
  V.trial={method,items,index:0,engine:activeEngine(),phase:'preview',replay:V.replay};
  vaultFace('trial','试写对照');show('trial-view');show('trial-actions');
  presentSample(0);$('trial-go').focus({preventScroll:true});
}
function presentSample(index){
  const t=V.trial;if(!t||!t.items[index]||t.phase==='running')return;
  t.index=index;t.source=t.items[index];t.result=null;
  const d=t.source,m=t.method;
  const next=t.replay?m:{...m,id:m.id||'new-trial',edition:(m.edition||0)+1,modified:Date.now(),example:false};
  t.plan=Poteto.plan(d.raw,[],0,{strategy:d.requestMode||'auto',personal:next});
  const automatic=L.choose(d.raw,[next,...ui.methods.filter(r=>r.id!==next.id)])?.method.id===next.id;
  const prior=ui.methods.find(row=>row.id===d.applied?.id&&row.edition===d.applied?.edition);
  // A change confined to the local appendix can be tested immediately,
  // keeping the same baseline for a fair comparison.
  t.localOnly=m.style==='exact'||(prior&&m.id===prior.id&&m.style===prior.style&&m.text===prior.text&&!!m.fixed&&m.fixed!==prior.fixed&&!L.opposes(Poteto.revisionBase(d),m.fixed));
  t.blocked=!t.plan.personal||!automatic;
  t.disclosure=t.localOnly?'沿用原版，在本机更新附加内容，无需调用模型。':t.engine.provider==='bundled'?'由本机模型试写，不联网。':'仅将上方原话和方法正文交给 '+shortName(t.engine.model)+'，不发送原版、必留要求或其他记录。';
  if(!t.localOnly&&needsConnection())t.disclosure='请先连接模型，再进行试写。';
  if(!t.plan.personal)t.disclosure='原话和方法有冲突。请返回修改，避免覆盖本次要求。';
  else if(!automatic)t.disclosure='自动匹配不会选中这条方法。请换一条原话，或返回调整触发说法。';
  $('trial-required').hidden=!m.fixed;
  put('trial-required',m.fixed?'必留要求　'+m.fixed:'');
  $('trial-switch').hidden=t.items.length===1;
  $('test-prev').disabled=index===0;$('test-next').disabled=index===t.items.length-1;
  put('trial-index',(index+1)+' / '+t.items.length);
  put('trial-label',m.name+'  ·  '+(m.id?'第 '+next.edition+' 版':'新方法'));
  put('trial-raw',d.raw);put('trial-before',full(d));put('trial-after',m.text);
  for(const id of ['trial-before','trial-after','trial-raw'])$(id).scrollTop=0;
  paintTrial('preview',t.disclosure);
}
function paintTrial(phase,tip){
  const t=V.trial;t.phase=phase;
  const done=phase==='ready',running=phase==='running';
  put('trial-heading',done?'试写版 · '+t.by:running?'正在试写…':'拟用方法');
  put('trial-tip',tip);
  $('trial-view').setAttribute('aria-busy',String(running));
  $('trial-go').hidden=running||done;$('trial-go').disabled=!!t.blocked;
  $('trial-offline').hidden=serviceOnly()||phase!=='error'||t.engine.provider==='bundled'||!!t.localOnly;
  $('trial-accept').hidden=$('trial-copy').hidden=!done;
  $('trial-stop').hidden=!running;$('trial-back').hidden=running;
  $('trial-switch').hidden=running||done||t.items.length<2;
  put('trial-go',phase==='error'?'重新试写':'开始试写');
  put('trial-accept',t.replay?'采纳试写版':t.method.id?'采纳并更新':'采纳并保存');
  reflow();
}
function exactSample(source,plan){
  const base=Poteto.revisionBase(source),tail='\n\n'+L.localTail(plan.personal);
  const result={...source,body:base.slice(source.title.length+1)+tail,applied:{...plan.personal,tailLength:tail.length}};
  for(const k of ['id','created','star','feedback','trial','parent'])delete result[k];
  return result;
}
async function runTrial(offline=false){
  const t=V.trial;
  if(!t||V.mode!=='trial'||t.blocked||!['error','preview'].includes(t.phase))return;
  if(!t.localOnly&&connectForVault())return;
  const token=++V.revision,engine=offline===true&&!serviceOnly()?builtin:t.engine,p=t.plan;
  const online=engine.provider!=='bundled',exact=t.localOnly;
  paintTrial('running','试写期间可以停止。你的原版和方法会保留。');
  $('trial-stop').focus({preventScroll:true});
  try{
    let result;
    if(exact)result=exactSample(t.source,p);
    else if(online){
      const reply=await call('rewrite',{expectedProvider:engine.provider,expectedModel:engine.model,input:Poteto.forService(p)});
      result=verifiedDraft(Poteto.fromService(p,reply.text,reply.model||engine.model));result.provider=engine.provider;
    }else{
      result=await inferDraft(p,()=>token===V.revision&&V.trial===t);
    }
    if(token!==V.revision||V.trial!==t)return;
    if(!result.applied||!result.title)throw Error('方法未生效，请返回检查触发说法');
    const local=L.localTail(t.method);
    if(local&&L.opposes(Poteto.revisionBase(result),local))throw Error('试写正文与必留要求冲突，请先调整正文');
    if(full(result).replace(/\s/g,'')===full(t.source).replace(/\s/g,''))throw Error('两版内容一致。请返回调整方法或重新试写');
    t.result=result;
    t.by=exact?'本机附加':shortName(labelEngine(result));
    put('trial-after',Poteto.revisionBase(result));
    if(local)$('trial-after').append(textElement('span','\n\n'+local,'trial-local'));
    $('trial-required').hidden=true;$('trial-after').scrollTop=0;
    paintTrial('ready',t.replay?'采纳只保存这次试写，沿用当前方法。':'可以先复制去试用。采纳会保存'+(!t.source.id?'原版、':'')+'试写版和方法，原稿仍可查看。');
    $('trial-copy').focus({preventScroll:true});
  }catch(e){
    if(token!==V.revision||V.trial!==t)return;
    paintTrial('error',err(e)+'。未保存任何改动。');$('trial-go').focus({preventScroll:true});
  }
}
function stopTrial(){
  const t=V.trial;if(t?.phase!=='running')return;
  V.revision++;call('cancel').catch(()=>{});
  paintTrial('preview','已停止，未保存。'+t.disclosure);$('trial-go').focus({preventScroll:true});
}
function returnToMethod(){
  if(V.loading)return;
  if(V.trial?.phase==='running'){stopTrial();return}
  V.revision++;V.trial=null;
  resumeEditor();$('method-test').focus({preventScroll:true});
}
async function adoptTrial(){
  const t=V.trial;
  if(V.mode!=='trial'||t?.phase!=='ready'||!t.result||V.loading)return;
  V.loading=true;
  for(const key of ['trial-accept','trial-back','vault-back','trial-copy'])$(key).disabled=true;
  try{
    const payload={...feedbackSource(t.source),method:t.method,trial:t.result,replay:t.replay};
    if(V.flow)payload.correction=V.flow.note;
    else if(t.source.feedback?.rating==='fix'&&!t.source.feedback.successor)payload.correction=t.source.feedback.note;
    const saved=await changeHistory('adoptTrial',payload);
    ui.methods=saved.methods;mergeHistory(saved.source);mergeHistory(saved.record);
    ui.skipAdvice=false;ui.offer=ui.current===t.source?ui.offer:null;
    const previous=draft();
    V.origin='composer';leaveVault();view(saved.record,true);
    if(previous)ui.carry=previous;
    tell(previous?'已采纳。按 Esc 返回之前的输入。':'方法已生效。用过之后，标记这版的效果。',2200);
  }catch(e){put('trial-tip',err(e)+'。试写仍保留，原方法未改动。')}
  finally{
    V.loading=false;
    for(const key of ['trial-accept','trial-back','vault-back','trial-copy'])$(key).disabled=false;
  }
}
on('method-test',previewTrial);on('trial-go',runTrial);on('trial-stop',stopTrial);
on('trial-offline',()=>runTrial(true));
on('trial-copy',()=>copy(V.trial?.result,$('trial-copy')));
on('trial-accept',adoptTrial);on('trial-back',returnToMethod);
on('test-prev',()=>presentSample(V.trial.index-1));on('test-next',()=>presentSample(V.trial.index+1));
