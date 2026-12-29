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
  const checks=Tools.checks(d,ui.methods),uncertain=checks.filter(c=>!c.ok).length;
  const owner=checks.some(c=>c.name==='代填人选');
  put('review-count',owner?'核对人选':uncertain?'核对 '+uncertain:'核对');
  $('review-result').dataset.tip=uncertain?uncertain+' 处需要人工确认':'核对原话、限制和数字';
  $('review-result').disabled=!!ui.rating;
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
function prepareRule(target){
  const d=ui.current,note=textIn($('direction')).trim();
  if(!d||!ui.adjusting||!note||$('for-future').disabled)return;
  if(d.feedback?.successor){tell('这版已经更新，请在试写版上继续改');return}
  const auto=personalMatch(d.raw,'auto',d.requestMode||'auto')?.method;
  const previous=d.applied&&ui.methods.find(m=>m.id===d.applied.id&&m.enabled);
  if(target===undefined&&d.applied?.also?.length){chooseFeedbackTarget(d,note);return}
  const old=target===undefined?(auto&&L.fullMethod(auto).includes(note)?auto:previous||auto):target;
  if(old&&!L.available(old,ui.project)){tell('请先切换到这条方法所属的项目');return}
  const category=L.category(d),[label,cues]=L.categories[category];
  const m=old?{...old}:{name:category==='other'?'':label+'偏好',category,cues,enabled:true,style:'blend',sources:[],text:''};
  delete m.also;
  const strict=L.isStrict(note);
  if(!L.fullMethod(m).includes(note)){
    if(strict&&old&&m.style==='blend')m.fixed=[m.fixed||'',note].filter(Boolean).join('\n');
    else{
      m.text=[m.text.trim(),note].filter(Boolean).join('\n');
      if(m.principles)m.principles+='\n'+note;
      if(!old&&strict)m.style='exact';
    }
  }
  m.sources=[...new Set([...(m.sources||[]),d.id].filter(Boolean))].slice(-1000);
  // A second method with a new local appendix must be primary. Surface
  // the proposed priority example in the editable draft before any write.
  let promoted=false;
  if(old&&d.applied?.also?.length&&m.fixed&&old.fixed!==m.fixed){
    const lead=L.instruction(d.raw);
    if(lead&&lead.length<=420&&!lead.includes('\n')){
      Object.assign(m,Tools.example(m,lead,true));promoted=true;
    }
  }
  const banner=(promoted?'必留要求需要优先使用这条方法。已把本句列为使用例句，可在适用范围中修改。':'')+(old?(m.fixed?.includes(note)?'这条反馈会逐字保留。':'已把反馈写在末尾。')+'可以直接修改，采纳试写后才更新原方法。':'把这次要求留给以后。检查触发说法和正文，采纳试写后才会保存。');
  const feedback=ui.feedbackMode;
  closeAdjust(false);if(!enterVault())return;
  V.flow={source:d,note,feedbackMode:feedback};
  editMethod(m,'feedback',banner,[d],old);
  const text=$(m.fixed?.includes(note)?'method-must':'method-text');focusText(text,'end');text.scrollTop=text.scrollHeight;
  if(!m.name)focusText($('method-name'));
  else if(!m.cues)focusText($('method-cues'));
  else text.scrollIntoView({block:'nearest'});
}
on('for-future',()=>prepareRule());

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
  t.index=index;t.source=t.items[index];t.result=null;t.rejected=null;
  const d=t.source,m=t.method;
  const next=t.replay?m:{...m,id:m.id||'new-trial',edition:(m.edition||0)+1,modified:Date.now(),example:false};
  t.target=next;
  const options=[next,...ui.methods.filter(r=>r.id!==next.id)];
  const chosen=Tools.reference(options,d.raw,d.project||'',d.requestMode||'auto');
  const automatic=L.applied(chosen).some(r=>r.id===next.id);
  // A multi-method trial shows the complete proposed set. No hidden
  // companions and no second model request when a rule is changed.
  const proposed=automatic&&d.applied?.also?.length?chosen:next;
  t.plan=Poteto.plan(d.raw,[],0,{strategy:d.requestMode||'auto',personal:proposed,project:d.project||'',serviceOnly:serviceOnly()});
  const members=L.applied(t.plan.personal);
  const bundle=members.length>1;
  const prior=ui.methods.find(row=>row.id===d.applied?.id&&row.edition===d.applied?.edition);
  // A change confined to the local appendix can be tested immediately,
  // keeping the same baseline for a fair comparison.
  t.localOnly=m.style==='exact'||(!bundle&&!d.applied?.also?.length&&prior&&m.id===prior.id&&m.style===prior.style&&L.material(m)===L.material(prior)&&!!m.fixed&&m.fixed!==prior.fixed&&!L.opposes(Poteto.revisionBase(d),m.fixed));
  t.blocked=!members.some(r=>r.id===next.id)||!automatic;
  t.disclosure=t.localOnly?'沿用原版，在本机更新附加内容，无需调用模型。':t.engine.provider==='bundled'?'由本机模型试写，不联网。':'仅将上方原话和方法正文交给 '+shortName(t.engine.model)+'，不发送原版、必留要求或其他记录。';
  if(!t.localOnly&&needsConnection())t.disclosure='请先连接模型，再进行试写。';
  if(!t.plan.personal)t.disclosure='原话和方法有冲突。请返回修改，避免覆盖本次要求。';
  else if(!automatic)t.disclosure='自动匹配不会选中这条方法。请换一条原话，或返回调整触发说法。';
  const fixed=t.plan.personal?.fixed;
  $('trial-required').hidden=!fixed;
  put('trial-required',fixed?'必留要求　'+fixed:'');
  $('trial-switch').hidden=t.items.length===1;
  $('test-prev').disabled=index===0;$('test-next').disabled=index===t.items.length-1;
  put('trial-index',(index+1)+' / '+t.items.length);
  put('trial-label',m.name+'  ·  '+(m.id?'第 '+next.edition+' 版':'新方法'));
  put('trial-raw',d.raw);put('trial-before',full(d));put('trial-after',bundle?members.map(r=>'「'+r.name+'」\n'+L.material(r)).join('\n\n'):L.material(m));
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
  const {id,name,style,category,edition,fixed}=plan.personal;
  const result={...source,body:base.slice(source.title.length+1)+tail,applied:{id,name,style,category,edition,fixed:!!fixed,tailLength:tail.length}};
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
      const reply=await call('rewrite',{expectedProvider:engine.provider,expectedModel:engine.model,input:Poteto.forService(p,false,t.rejected)});
      result=verifiedDraft(Poteto.fromService(p,reply.text,reply.model||engine.model));result.provider=engine.provider;
    }else{
      result=await inferDraft(p,()=>token===V.revision&&V.trial===t);
    }
    if(token!==V.revision||V.trial!==t)return;
    if(!result.applied||!result.title)throw Error('方法未生效，请返回检查触发说法');
    const local=L.localTail(t.plan.personal);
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
    if(e?.rejected)t.rejected=e.rejected;
    const message=e?.rejected==='source'?'模型推断了材料是否已提供，已拦下。重新试写会要求沿用原话的指代。':
      e?.rejected==='thin'?'这版只复述了原话。重新试写会要求补充具体的润色做法。':err(e).replace(/[。！？.!?]+$/,'')+'。';
    paintTrial('error',message+'未保存任何改动。');$('trial-go').focus({preventScroll:true});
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
    payload.participants=L.applied(t.plan.personal).map(m=>({id:m.id,edition:m.edition,target:m.id===t.target.id}));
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
