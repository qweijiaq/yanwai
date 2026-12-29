'use strict';
let refreshSerial=0,reviewCache=null;
// Cache only an unedited, in-memory review for this exact catalogue.
const reviewKey=rows=>serviceKey()+JSON.stringify(rows.map(m=>[m.id,m.edition,m.name,m.category,m.cues,m.text,m.style,m.fixed,m.enabled,m.sources,L.profileKey(m)]));
function receiveMethods(data){
  if(!Array.isArray(data?.methods))throw Error('未能读取个人方法，请刷新重试');
  if(reviewCache&&reviewCache.key!==reviewKey(data.methods))reviewCache=null;
  ui.methods=data.methods;
  V.undoBatch=data.undoBatch||'';
  V.undoCount=data.undoCount||0;
}
async function syncMethods(manual=false){
  if(V.loading||ui.working||ui.editing||ui.adjusting||ui.recording||V.locked)return;
  const ticket=++refreshSerial,prior=ui.methods;
  const trigger=$('method-refresh');
  if(manual)trigger.disabled=true;
  try{
    const data=await call('methodSnapshot');
    if(ticket!==refreshSerial||prior!==ui.methods||V.loading||V.locked)return;
    if(!data?.methods&&!native&&!manual)return;
    const browsing=ui.page==='vault'&&V.mode==='list'&&V.area==='mine';
    if(!browsing&&ui.page!=='composer')return;
    const same=JSON.stringify(prior)===JSON.stringify(data.methods);
    // Keep the memoized trigger index if a refresh found the same snapshot.
    receiveMethods(same?{...data,methods:prior}:data);
    if(browsing){
      if(!same||manual)filterVault();
      $('merge-undo').hidden=!V.undoBatch;
      if(manual){
        const extra=ui.methods.filter(m=>!prior.some(old=>old.id===m.id)).length;
        tell('已刷新 '+ui.methods.length+' 条方法'+(extra?'，新增 '+extra+' 条':'')+(textIn($('method-query')).trim()?'，保留当前搜索':''));
      }
    }else if(!same&&!ui.working&&!ui.editing&&!ui.adjusting&&!ui.recording)updateDraft();
  }catch(e){if(manual||native)tell(err(e))}
  finally{if(manual){trigger.disabled=false;if(document.activeElement===document.body&&!trigger.hidden)trigger.focus()}}
}
function exitSummary(){
  const run=V.summary;
  if(run?.inferring)call('cancel').catch(()=>{});
  V.summary=null;V.revision++;
  drawBrowse('mine');$('method-summary').focus({preventScroll:true});
}
function summaryProgress(msg){
  $('merge-view').replaceChildren(info(msg,'summary-progress'));
  reflow();
}
async function startSummary(){
  if(V.loading||V.mode!=='list'||V.area!=='mine')return;
  if(V.locked||connectForVault())return;
  if(!serviceOnly())return runSummary();
  requestConfirm('用所选模型总结整个个人库？',
    '将向 '+shortName(activeEngine().model)+' 分批发送融入式方法的名称、触发词、正文摘录和候选全文，可能消耗多次额度。必留要求和原文附加不发送。合并前还需确认。','发送并总结',runSummary,false);
}
async function runSummary(){
  ++refreshSerial;tell('');
  const run=V.summary={groups:[],failed:0,separate:[]};
  vaultFace('summary','全局总结');
  show('merge-view');show('merge-stop');show('vault-status');
  put('vault-status','正在分析，不会自动改动方法');
  $('merge-view').setAttribute('aria-busy','true');
  $('merge-stop').focus({preventScroll:true});
  summaryProgress('正在读取全部方法…');
  try{
    const data=await call('methodSnapshot');
    if(V.summary!==run)return;
    receiveMethods(data);
    run.snapshot=ui.methods;
    const key=reviewKey(run.snapshot);
    if(reviewCache?.key===key){
      run.groups=reviewCache.groups.map(g=>({...g}));
      renderSummary(run,reviewCache);
      return;
    }
    const plan=MethodSummary.plan(run.snapshot,serviceOnly());
    for(const [i,batch] of plan.batches.entries()){
      summaryProgress('正在比较 '+run.snapshot.length+' 条方法的用途与要求'+(plan.batches.length>1?'　'+(i+1)+' / '+plan.batches.length:'')+'…');
      try{
        run.inferring=true;
        const answer=await analyze(MethodSummary.prompt(batch,serviceOnly()));
        if(V.summary!==run)return;
        if(!MethodSummary.collect(plan,batch,answer,serviceOnly()))run.failed++;
      }catch{if(V.summary!==run)return;run.failed++}
      finally{run.inferring=false}
    }
    const candidates=MethodSummary.finish(plan);
    for(const [i,g] of candidates.entries()){
      const prompt=MethodSummary.synthesis(g,serviceOnly());
      const fallback=()=>run.groups.push(...(g.verify?MethodSummary.duplicates(g):[g]));
      if(!prompt){fallback();continue}
      summaryProgress('正在核对原文，起草合并建议　'+(i+1)+' / '+candidates.length);
      try{
        run.inferring=true;
        const answer=await analyze(prompt);
        if(V.summary!==run)return;
        const draft=MethodSummary.refine(g,answer);
        if(draft)run.groups.push(draft);
        else{
          // Respect the second pass veto. Keep literal duplicates available
          // and let a future, explicitly requested summary review the rest.
          run.separate.push(g.items.map(m=>m.name));
          run.groups.push(...MethodSummary.duplicates(g));
        }
      }catch{if(V.summary!==run)return;fallback();run.failed++}
      finally{run.inferring=false}
    }
    if(!run.failed&&!run.separate.length)reviewCache={key,groups:run.groups.map(g=>({...g})),summary:plan.summary,skipped:plan.skipped};
    renderSummary(run,plan);
  }catch(e){if(V.summary===run){exitSummary();tell(err(e),4000)}}
}
function mergeCounts(){
  const run=V.summary,chosen=run.groups.filter(g=>g.selected);
  const removed=chosen.reduce((n,g)=>n+g.items.length-1,0);
  put('vault-status',run.groups.length?'已选 '+chosen.length+' 组'+(removed?'，减少 '+removed+' 条':''):'已检查 '+run.snapshot.length+' 条方法');
  $('merge-replay').hidden=!chosen.length;$('merge-replay').disabled=V.loading||!!run.stale;
  $('merge-apply').disabled=!chosen.length||V.loading||!!run.stale;
}
function renderSummary(run,plan){
  const view=$('merge-view'),n=run.snapshot.length,groups=run.groups;
  view.replaceChildren();view.setAttribute('aria-busy','false');
  const title=groups.length?'发现 '+groups.length+' 组可以合并的方法':run.failed?'未发现明显重复':'未发现适合合并的方法';
  view.append(textElement('h3',title),info(n+' 条个人方法　'+plan.summary.map(([k,v])=>k+' '+v).join(' · '),'merge-overview'));
  if(run.failed)view.append(info('有 '+run.failed+' 批模型结果不可用。已完成全文比对，部分近义方法可能漏掉。','merge-note'));
  if(run.separate.length){
    const first=run.separate[0].slice(0,2).join('、');
    const rest=run.separate.length>1||run.separate[0].length>2?'等':'';
    view.append(info('全文复核后有 '+run.separate.length+' 组暂时分开，包括「'+first+'」'+rest+'。再次发起全局总结时会重新核对。','merge-note'));
  }
  if(plan.skipped.size)view.append(info('已跳过要求相互冲突的候选。','merge-note'));
  if(groups.length)view.append(info('展开核对原文，勾选要合并的组。未选中的方法保持原样。','merge-note'));
  else view.append(info('原库没有改动。自动匹配状态或附加方式不同的方法会分开保留。','merge-note'));
  for(const [index,group] of groups.entries())renderGroup(view,group,index);
  view.scrollTop=0;
  hide('merge-stop');show('merge-apply');mergeCounts();
  if(groups.length)view.querySelector('.merge-heading').focus({preventScroll:true});
  else $('vault-back').focus({preventScroll:true});
  reflow();
}
function renderGroup(view,g,i){
  const [main,...rest]=g.items,wrap=textElement('div','','merge-group');
  const open=textElement('button','','merge-heading'),detail=textElement('div','','merge-detail');
  detail.id='merge-detail-'+i;detail.hidden=i!==0;
  open.setAttribute('aria-controls',detail.id);open.setAttribute('aria-expanded',String(!detail.hidden));
  const flag=textElement('span',g.literal?'重复':'相似','merge-kind');
  open.append(flag,textElement('strong',main.name),textElement('span',g.items.length+' 条合为 1 条'),svg('down'));
  open.onclick=()=>{detail.hidden=!detail.hidden;open.setAttribute('aria-expanded',String(!detail.hidden));reflow()};
  wrap.append(open,detail);view.append(wrap);
  const desc=m=>[m.project||'通用',L.categories[m.category]?.[0]||m.category,m.enabled?'自动匹配':'手动使用',m.style==='exact'?'原文附加':m.principles?'已拆解':'融入改写'].join(' · ');
  const before=textElement('div','','merge-before'),after=textElement('div','','merge-after');
  detail.append(before,after);
  before.append(info('合并前','merge-label'));
  for(const m of g.items){
    before.append(textElement('h4',m.name+' · 第 '+m.edition+' 版'),info(desc(m)+(m.cues?'　'+m.cues:''),'merge-meta'),info(m.text,'merge-copy'));
    if(m.fixed)before.append(info('必留要求　'+m.fixed,'merge-copy'));
  }
  const label=info('合并后'+(g.ai?' · 模型草稿':g.literal?' · 保留原文':' · 原句去重'),'merge-label');
  after.append(label);
  after.append(textElement('h4',main.name+' · 第 '+(main.edition+1)+' 版'),info(desc(main)+(g.cues?'　'+g.cues:''),'merge-meta'));
  const check=textElement('button','','sample merge-check');
  check.setAttribute('role','checkbox');check.setAttribute('aria-checked','false');
  const mark=textElement('span','','checkmark');mark.append(svg('check'));
  check.append(mark,textElement('span','选中这一组'));
  function select(chosen){
    g.selected=chosen;check.setAttribute('aria-checked',String(chosen));
    flag.textContent=chosen?'已选':g.literal?'重复':'相似';
    mergeCounts();
  }
  check.onclick=()=>select(!g.selected);
  const warning=info('','merge-warning');
  function validate(){
    let issue='';
    if(!g.text||g.text.length>12000)issue='请将正文调整为 1 至 12,000 个字符。';
    else if(g.cues.length>450||g.fixed.length>3000||new Set(g.items.flatMap(m=>m.sources||[])).size>1000)issue='合并后超出方法容量，请先在方法库精简。';
    else if(L.opposes(g.text,g.fixed)||g.items.some(m=>L.opposes(L.fullMethod(m),g.text)))issue='合并稿和原要求有冲突，请核对。';
    warning.hidden=!issue;warning.textContent=issue;check.disabled=!!issue;
  }
  if(main.style==='blend'&&!main.principles){
    const edit=textElement('div',g.text,'editable method-field merge-text');
    edit.contentEditable='plaintext-only';edit.tabIndex=0;edit.setAttribute('role','textbox');edit.setAttribute('aria-multiline','true');
    edit.setAttribute('aria-label','合并后的正文，可编辑 · '+main.name);
    editable(edit,12000,s=>{g.text=s.trim();label.textContent='合并后 · 已编辑';select(false);validate()});after.append(edit);
  }else after.append(info(g.text,'merge-copy'));
  if(main.principles)after.append(info('保留相同的核心要求和可选做法\n'+L.material(main),'merge-copy'));
  if(main.include||main.exclude||main.avoid)after.append(info('保留相同的匹配例句和跳过词','merge-meta'));
  if(g.fixed)after.append(info('必留要求　'+g.fixed,'merge-copy'));
  after.append(info('归档　'+rest.map(m=>m.name).join('、')+'。原版本和改写历史保留。','merge-meta'),warning,check);
  validate();
}
async function writeMerge(action,args,success){
  if(V.loading)return;
  V.loading=true;
  $('vault').setAttribute('aria-busy','true');
  $('merge-apply').disabled=true;
  $('vault').inert=true;
  try{
    const data=await call(action,{...args,confirmed:true});
    receiveMethods(data);V.summary=null;drawBrowse('mine',true);
    $('merge-undo').hidden=!V.undoBatch;tell(success,3300);
  }catch(e){
    if(V.summary){
      V.summary.stale=true;
      put('vault-status','请返回重新总结');
    }
    tell(err(e),5000);
  }finally{V.loading=false;$('vault').inert=false;$('vault-back').focus({preventScroll:true});$('vault').removeAttribute('aria-busy')}
}
function confirmMerge(){
  const run=V.summary;
  if(!run||V.loading||run.stale)return;
  const groups=run.groups.filter(g=>g.selected).map(({ids,text,cues,fixed})=>({ids,text,cues,fixed}));
  if(!groups.length)return;
  const n=groups.reduce((sum,g)=>sum+g.ids.length-1,0);
  requestConfirm('确认合并这 '+groups.length+' 组方法？','个人方法将从 '+run.snapshot.length+' 条变为 '+(run.snapshot.length-n)+' 条。归档的 '+n+' 条不再参与匹配，原版本和改写历史保留。','确认合并',()=>writeMerge('methodCombine',{snapshot:run.snapshot,groups},'已合并 '+groups.length+' 组，归档 '+n+' 条方法'));
}
on('method-refresh',()=>syncMethods(true));
on('method-summary',startSummary);
on('merge-stop',exitSummary);
on('merge-apply',confirmMerge);
on('merge-undo',()=>{
  const batch=V.undoBatch;
  if(!batch||V.loading)return;
  requestConfirm('撤销上次合并？','恢复归档的 '+V.undoCount+' 条方法及合并前的正文。若方法已有新修改，将停止撤销。','确认撤销',()=>writeMerge('methodUndo',{batch},'已恢复合并前的方法'));
});
