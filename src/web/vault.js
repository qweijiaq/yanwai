'use strict';
const L=window.YanwaiLearning;
const Tools=window.YanwaiTools;
const V={area:'mine',mode:'list',origin:'composer',fromForm:'list',draft:null,selected:new Set(),items:[],style:'blend',
  automatic:true,revision:0,loading:false,focus:null,locked:null,learning:null,target:null,confirmed:null};
async function loadMethods(result) {
  ui.methods=Array.isArray(result.methods)?result.methods:[];ui.deferred=result.deferred||'';
  if(result.methodSeed===false){
    try{const rows=await call('methodStarter',{record:L.example()});if(Array.isArray(rows))ui.methods=rows}
    catch{tell('示例未写入，你仍然可以手动添加方法')}
  }
}
function personalMatch(raw,choice=ui.personalChoice,mode=ui.method){
  const candidate=L.choose(raw,ui.methods,choice,m=>Poteto.canApply(raw,mode,m),ui.project);
  if(!candidate)return null;
  const allowed=Poteto.canApply(raw,mode,candidate.method);
  return allowed?candidate:null;
}
// Use only the additional methods that were disclosed when this version was made.
function priorPersonal(row,strategy){
  let prior=row.applied;
  if(row.autoPicked?.length){
    const kept=L.applied(prior).filter(m=>!row.autoPicked.includes(m.id));
    if(!kept.length)return null;
    prior={...kept[0],also:kept.slice(1)};
  }
  if(!prior||!ui.methods.some(m=>m.id===prior.id&&m.enabled))return null;
  if(prior.also?.length){
    const used=[prior,...prior.also];
    const same=ui.methods.filter(m=>used.some(r=>r.id===m.id&&r.edition===m.edition));
    const choice=L.choose(row.raw,same.filter(m=>m.enabled),used.map(m=>m.id),m=>Poteto.canApply(row.raw,strategy,m),ui.project);
    if(choice?.method.id===prior.id)return choice.method;
  }
  return personalMatch(row.raw,prior.id,strategy)?.method||null;
}
function drawPersonal(raw,visible=true,retry=false){
  const pick=visible?personalMatch(raw):null;
  const manual=ui.personalChoice!=='off'&&ui.personalChoice!=='auto';
  const prepared=manual&&(!raw||!pick)&&ui.methods.find(x=>x.id===(Array.isArray(ui.personalChoice)?ui.personalChoice[0]:ui.personalChoice));
  const skipped=visible&&!pick&&ui.personalChoice==='off'&&personalMatch(raw,'auto');
  const method=pick?.method||skipped?.method||prepared;
  ui.ruleMatch=pick;
  const extra=$('rule-extra');
  const additions=pick?.method.also||[];
  extra.replaceChildren();extra.hidden=!additions.length||!!ui.issue;
  if(additions.length){
    for(const item of additions){
      const inspect=textElement('button',item.name,'textbtn secondary-rule');
      inspect.dataset.tip='查看「'+item.name+'」';inspect.onclick=()=>openMethodID(item.id);
      extra.append(inspect);
    }
    const only=textElement('button','只用首条','textbtn');
    only.onclick=()=>{ui.personalChoice=method.id;updateDraft();focusText($('draft'))};
    extra.append(only);
  }
  $('applied-rule').hidden=!visible||!method||!!ui.issue;
  if($('applied-rule').hidden)return null;
  const action=method.style==='exact'?'本机附加':activeEngine().provider==='bundled'?'本机融入':'随原话发给模型';
  const reason=skipped?'已跳过':retry?'重写时使用':prepared?(raw?'受原话限制，已跳过':'本次指定'):pick.why;
  $('applied-rule').classList.toggle('paused',!!skipped||!!prepared&&!!raw);
  put('rule-inspect',method.name);
  put('rule-why',(additions.length&&!retry?(1+additions.length)+' 条方法':reason)+(skipped||prepared?'':' · '+action+(method.fixed&&method.style!=='exact'?'，必留要求本机附加':'')));
  $('rule-inspect').dataset.tip='查看「'+method.name+'」 · 第 '+method.edition+' 版';
  $('rule-inspect').dataset.id=method.id;
  $('rule-resume').hidden=!skipped;$('rule-skip').hidden=!!skipped;
  return pick?.method;
}
on('rule-skip',()=>{ui.personalChoice='off';updateDraft();focusText($('draft'))});
on('rule-resume',()=>{ui.personalChoice='auto';updateDraft();focusText($('draft'))});
on('rule-inspect',()=>openMethodID($('rule-inspect').dataset.id));
function openMethodID(id){
  const m=ui.methods.find(x=>x.id===id);
  if(!m){tell('这条方法已删除，原来的稿子仍然保留');return}
  enterVault();editMethod(m,'exit');
}
function enterVault(area='mine'){
  if(ui.working||ui.adjusting||ui.editing||ui.recording)return false;
  if(ui.page!=='vault'){V.origin=ui.page;V.focus=document.activeElement}
  V.area=area;V.mode='list';V.confirmed=null;V.learned=null;V.target=null;
  page('vault');setText('method-query','');return true;
}
function showVault(area='mine'){
  if(!enterVault(area))return;
  drawBrowse(area,true);
}
function leaveVault(){
  V.revision++;V.draft=null;V.selected.clear();V.items=[];V.learned=null;V.target=null;V.preview=null;V.locked=null;
  V.trial=null;V.flow=null;V.evidence=[];
  if(V.origin==='library'){page('library');renderList(true);focusText($('search'))}
  else backToDraft();
}
function vaultFace(mode,title){
  V.mode=mode;
  for(const id of ['method-studio','merge-replay','merge-view','merge-stop','merge-apply','merge-undo','method-bulk','method-refresh','method-summary','browse','method-form','skill-form','evidence','gathering','vault-tabs','add-method','toggle-all','vault-status','editor-actions','export-actions','learn','from-history','show-groups','editor-guidance','restore-cancel','vault-filter','vault-note','trial-view','trial-actions'])hide(id);
  $('vault-bottom').hidden=mode==='thinking';
  put('vault-title',title);put('vault-status','');
  $('vault-back').setAttribute('aria-label',mode==='list'?'返回编辑器':'返回');
  $('vault').dataset.view=mode;
  $('vault-back').focus({preventScroll:true});hideTip();reflow();
}
const info=(text,cls='empty-msg')=>textElement('p',text,cls);
function messageRow(text){
  const n=info(text);$('vault-list').append(n);return n;
}
function methodRow(name,hint,detail,handler){
  const div=textElement('div','','vault-row');
  const open=textElement('button','','open-row');
  open.append(textElement('strong',name));
  if(hint)open.append(textElement('span',hint,'under'));
  if(detail)open.append(textElement('small',detail));
  open.onclick=handler;div.append(open);
  $('vault-list').append(div);return div;
}
function nextTo(div,handler,label='查看详情'){
  const arrow=iconButton('right',label,handler);div.append(arrow);return arrow;
}
function drawBrowse(area=V.area,reset=false){
  V.area=area;V.mode='list';V.fromForm='list';V.target=null;V.learned=null;
  vaultFace('list','方法库');show('vault-tabs');show('add-method');show('browse');
  for(const id of ['mine','organize','inspire'])$(id).setAttribute('aria-pressed',String(area===id));
  if(reset)setText('method-query','');
  show('vault-status');
  $('vault-filter').hidden=area==='organize';
  $('show-groups').hidden=area!=='mine';$('from-history').hidden=area!=='organize'||bookIndex().rows.length===0;
  if(area==='mine'){
    show('method-studio');show('method-refresh');show('method-summary');show('method-bulk');
    syncMethods();
  }
  $('browse').scrollTop=0;
  if(area==='organize'){
    const groups=indexedGroups(),total=groups.reduce((sum,g)=>sum+g.items.length,0);
    show('vault-note');put('vault-note',total?'相同原话只算一次。优先选好用的版本，待改稿只提取你的要求。':'改写过的提示词会按用途自动归类。');
    const list=$('vault-list');list.replaceChildren();
    for(const group of groups){
      const prev=targetFor(group.items),updates=prev?unseen(prev,group.items):[];
      const detail=prev?('可更新「'+prev.name+'」'+(updates.length?' · '+updates.length+' 条新例子':'')):'';
      const txt=indexedSignals(group.items).filter(x=>x.count>1)[0]?.rule||group.items[0].raw;
      const open=()=>chooseSamples(group.items,group.name,prev);
      const row=methodRow(group.name,txt,detail,open);
      row.append(textElement('span',group.items.length+' 条','group-count'));nextTo(row,open,'选择示例');
    }
    if(!groups.length)messageRow('先写一句，或直接添加已有提示词。');
    put('vault-status',total+' 条原话 · '+groups.length+' 个分类');
  }else filterVault();
  $(area).focus({preventScroll:true});reflow();
}
function drawLearningSuggestion(active){
  ui.suggestion=null;hide('suggest-learning');
  if(!active||ui.skipAdvice)return;
  const follow=nextOutcome();
  if(follow){
    const key='follow-'+follow.id+'-'+(follow.feedback?.updated||'trial');
    if(key!==ui.deferred){
      if(follow.feedback?.note){
        const items=indexedGroups().find(g=>g.category===L.category(follow))?.items||[];
        const related=items.filter(r=>r.feedback?.rating==='fix'&&r.feedback.note===follow.feedback.note);
        const method=personalMatch(follow.raw,'auto',follow.requestMode||'auto')?.method;
        if(related.length>=2&&(!method||!L.fullMethod(method).includes(follow.feedback.note))){
          const name=L.categories[L.category(follow)][0];
          ui.suggestion={group:{name,items:related},prior:targetFor(related),key};
          put('suggest-title',related.length+' 次「'+name+'」有相同反馈，整理成方法');
          show('suggest-learning');hide('ideas');return;
        }
      }
      ui.suggestion={follow,key};
      put('suggest-title',follow.feedback?'继续改进「'+follow.raw.slice(0,17)+(follow.raw.length>17?'…':'')+'」':'「'+(follow.applied?.name||'新方法')+'」试写版用起来怎么样？');
      show('suggest-learning');hide('ideas');return;
    }
  }
  if(bookIndex().rows.length<3)return;
  const groups=indexedGroups();
  for(const group of groups){
    if(group.category==='other')continue;
    const prior=targetFor(group.items);
    const pending=prior?unseen(prior,group.items):group.items;
    const rated=pending.filter(r=>r.feedback||r.star||r.mode==='manual'||r.note);
    if(pending.length<3||!(rated.length>=2||indexedSignals(pending).some(k=>k.count>=2)))continue;
    const key=group.category+'-'+pending.length+'-'+pending[0].id;
    if(ui.deferred===key)continue;
    ui.suggestion={group,prior,key};
    put('suggest-title',pending.length+' 条「'+group.name+'」'+(prior?'新记录，更新方法':'记录可以整理成方法'));
    show('suggest-learning');hide('ideas');return;
  }
}
const participation=(r,id)=>L.applied(r.applied).find(x=>x.id===id);
function relatedRecord(r,m){
  if(!L.available(m,r.project||''))return false;
  if(participation(r,m.id)||m.sources?.includes(r.id))return true;
  if(r.applied||!m.enabled||r.personalSkipped)return false;
  // When the record has no attribution, consider the actual current
  // combination, not every same-topic rule in isolation. Reuse it for all
  // rows in the method list. New snapshots own new caches.
  const ix=bookIndex();
  if(ix.decisionMethods!==ui.methods){ix.decisionMethods=ui.methods;ix.decisions=new WeakMap()}
  let ids=ix.decisions.get(r);
  if(!ids){
    const best=Tools.reference(ui.methods,r.raw,r.project||'',r.requestMode||'auto');
    ix.decisions.set(r,ids=new Set(L.applied(best).map(item=>item.id)));
  }
  return ids.has(m.id);
}
function unseen(m,items){
  const ix=bookIndex(),cache=ix.pending??=new WeakMap();
  const old=cache.get(m);
  if(old?.items===items&&old.methods===ui.methods)return old.fresh;
  const set=new Set(m.sources||[]),fresh=items.filter(r=>!set.has(r.id)&&Math.max(r.created,r.feedback?.updated||0)>m.modified&&relatedRecord(r,m));
  cache.set(m,{items,fresh,methods:ui.methods});return fresh;
}
function targetFor(items){
  const own=indexedGroups().find(g=>g.items===items);
  const key=own?.category||(items[0]&&L.category(items[0]));
  if(!key||key==='other'||(!own&&!items.every(d=>L.category(d)===key)))return null;
  const same=ui.methods.filter(m=>m.category===key&&!m.example&&L.available(m,ui.project));
  const relevant=same.filter(m=>items.every(d=>relatedRecord(d,m)));
  return relevant.length===1?relevant[0]:null;
}
function matchControls(){
  const rows=ui.methods;
  $('methods-enable').disabled=V.loading||!rows.some(m=>!m.enabled||!m.cues?.trim());
  $('methods-disable').disabled=V.loading||!rows.some(m=>m.enabled);
  $('method-bulk').setAttribute('aria-busy',String(V.loading));
  for(const el of $all('#vault-list .toggle'))el.disabled=V.loading;
}
async function toggleMatching(enabled,one=null){
  const browsing=()=>ui.page==='vault'&&V.mode==='list'&&V.area==='mine';
  if(!browsing()||V.loading||V.locked||!ui.methods.length)return;
  const rows=one?[one]:ui.methods;
  const targets=rows.map(({id,edition,enabled:was,name,category,cues})=>({
    id,edition,enabled:was,name,category,cues:cues||'',
    suggestion:enabled&&!cues?.trim()?L.suggestCues(name,category):''
  }));
  const list=$('browse'),scroll=list.scrollTop;
  V.loading=true;matchControls();hideTip();
  try{
    const result=await call('methodToggle',{enabled,all:!one,targets});
    receiveMethods(result);
    if(!browsing()){if(ui.page==='composer')updateDraft();return}
    filterVault();list.scrollTop=scroll;
    if(!one||result.added)tell((one?'已启用':(enabled?'已启用':'已停用')+'全部 '+rows.length+' 个方法')+
      (result.added?'，已补齐 '+result.added+' 个方法的触发词':''));
  }catch(e){tell(err(e))}
  finally{
    V.loading=false;
    if(browsing()){
      matchControls();
      const row=one&&$all('.vault-row').find(r=>r.dataset.id===one.id);
      const next=one?row?.querySelector('.toggle'):$('methods-'+(enabled?'disable':'enable'));
      if(document.activeElement===document.body||$('method-bulk').contains(document.activeElement)){
        (next&&!next.disabled?next:$('method-query')).focus({preventScroll:true});
        if(row)row.scrollIntoView({block:'nearest'});
      }
    }else if(V.mode==='editor')refreshEditor();
  }
}
on('methods-enable',()=>toggleMatching(true));
on('methods-disable',()=>toggleMatching(false));
function filterVault(){
  if(ui.page!=='vault'||V.mode!=='list'||V.area==='organize')return;
  const list=$('vault-list'),keyword=textIn($('method-query')).trim().toLowerCase();list.replaceChildren();
  $('clear-method-query').hidden=!keyword;
  const contains=(...fields)=>keyword.split(/\s+/).every(w=>fields.join(' ').toLowerCase().includes(w));
  if(V.area==='mine'){
    $('merge-undo').hidden=!V.undoBatch;
    const groups=indexedGroups();
    const triggers=m=>m.cues?.trim()||L.suggestCues(m.name,m.category);
    const rows=ui.methods.filter(m=>contains(m.name,m.project||'',m.when||'',m.text,L.fullMethod(m),triggers(m),L.categories[m.category]?.[0]||''));
    if(!rows.length)messageRow(keyword?'没有匹配的方法。试试换个关键词。':'点「新方法」粘贴提示词，也可以从历史里整理。');
    for(const method of rows){
      const matched=bookIndex().byMethod.get(method.id)||[];
      const examples=method.sources?.length||0;
      const status=[L.categories[method.category]?.[0]||'我的方法'];
      if(method.project)status.unshift(method.project);
      if(method.example)status.push('示例');
      if(method.edition>1)status.push('第 '+method.edition+' 版');
      if(examples)status.push('来自 '+examples+' 条原话');
      const current=matched.filter(d=>participation(d,method.id)?.edition===method.edition);
      const solo=current.filter(d=>!d.applied.also?.length);
      const good=solo.filter(d=>d.feedback?.rating==='good').length,pending=solo.filter(pendingOutcome).length;
      const joint=current.filter(d=>d.applied.also?.length&&d.feedback?.rating==='good').length;
      if(matched.length)status.push('用过 '+matched.length+' 次');
      if(joint)status.push('组合好用 '+joint+' 次');
      if(good)status.push('本版好用 '+good+' 次');
      if(pending)status.push('待跟进 '+pending);
      const open=()=>editMethod(method,'list');
      const a=methodRow(method.name,method.cues?.trim()||((method.enabled?'自动识别':'推荐')+' · '+triggers(method)),status.join(' · '),open);
      a.dataset.id=method.id;
      const group=groups.find(g=>g.category===method.category);
      const newer=group&&unseen(method,group.items);
      if(newer?.length>=2&&!method.example){
        const action=textElement('button',newer.length+' 条新例子','textbtn link');
        action.onclick=()=>chooseSamples(newer,group.name,method);a.append(action);
      }
      const toggle=textElement('button','','toggle');
      toggle.append(document.createElement('i'));toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-label','自动应用 '+method.name);toggle.setAttribute('aria-checked',String(method.enabled));
      toggle.dataset.tip=method.enabled?'停用自动匹配':method.cues?.trim()?'启用自动匹配':'启用并保存推荐触发词';
      toggle.onclick=()=>toggleMatching(!method.enabled,method);
      a.append(toggle);nextTo(a,open,'编辑方法');
    }
    matchControls();
    put('vault-status',ui.methods.length+' 个方法 · '+ui.methods.filter(m=>m.enabled&&L.effectiveCues(m)).length+' 个自动匹配');
  }else{
    const all=Object.keys(Poteto.library).map(x=>Poteto.reference(x));
    const filtered=all.filter(m=>contains(m.name,m.title,m.source,m.summary));
    for(const m of filtered){
      const fill=()=>editMethod({name:m.title,text:m.summary,style:'blend',cues:'',enabled:true,sources:[],category:'other'},'list','根据公开方法「'+m.name+'」整理。写下适用说法，保存到我的方法。');
      const a=methodRow(m.title,m.summary,m.source+' · '+m.name,fill);
      const link=iconButton('external','查看原文',()=>call('open',{url:m.url}).catch(e=>tell(err(e))));
      const add=iconButton('plus','改为我的方法',fill);
      a.append(link,add);
    }
    if(!filtered.length)messageRow('没有找到相关方法');
    put('vault-status','公开资料的中文解读 · '+filtered.length+' 条');
  }
  reflow();
}
function chooseSamples(items,name,prior=null,keep=false){
  V.items=items;V.groupName=name;V.target=prior;
  vaultFace('samples','整理'+(name==='全部历史'?'历史':' · '+name));show('browse');show('vault-note');show('vault-status');show('learn');show('toggle-all');
  put('vault-note','优先选好用的稿子，待改版只参考你的原话和要求。');
  const list=$('vault-list');list.replaceChildren();
  if(!keep){
    const preferred=L.preselected(items,prior);
    V.selected=new Set((name==='全部历史'?[]:preferred).map(r=>r.id));
  }
  if(prior){
    const b=textElement('div','','update-target');
    const add=textElement('button','更新「'+prior.name+'」','textbtn');
    const create=textElement('button','另建方法','textbtn');
    const pick=y=>{V.update=y;add.setAttribute('aria-pressed',String(y));create.setAttribute('aria-pressed',String(!y))};
    add.onclick=()=>pick(true);create.onclick=()=>pick(false);
    b.append(add,create);list.append(b);pick(keep?V.update:true);
  }else V.update=false;
  const max=12;
  for(const d of items){
    const div=textElement('div','','sample-wrap');
    const b=textElement('button','','sample');b.setAttribute('role','checkbox');b.dataset.row=d.id;
    const box=textElement('span','','checkmark');box.append(svg('check'));
    const caption=textElement('span','','sample-caption');
    caption.append(textElement('strong',d.raw),textElement('span',(outcomeLabel(d)?outcomeLabel(d)+' · ':'')+(d.feedback?.note||(d.note?'补充要求 · '+d.note:d.title))));
    b.append(box,caption);
    if(d.star)b.append(svg('star'));
    b.onclick=()=>{
      if(V.selected.has(d.id))V.selected.delete(d.id);
      else if(V.selected.size>=max){tell('一次最多整理 12 条，请先取消部分选择');return}
      else V.selected.add(d.id);
      sampleState();
    };
    const detail=info(full(d),'sample-content');detail.hidden=true;
    const reveal=iconButton('down','查看完整提示词',()=>{detail.hidden=!detail.hidden;reveal.setAttribute('aria-expanded',String(!detail.hidden));reflow()});
    reveal.setAttribute('aria-expanded','false');div.append(b,reveal,detail);list.append(div);
  }
  $('browse').scrollTop=0;sampleState();list.querySelector('.sample')?.focus({preventScroll:true});reflow();
}
function selectedRows(){return V.items.filter(r=>V.selected.has(r.id))}
function sampleState(){
  $all('.sample',$('vault-list')).forEach(b=>b.setAttribute('aria-checked',String(V.selected.has(b.dataset.row))));
  put('toggle-all',V.selected.size?'取消选择':V.items.length>12?'选前 12 条':'全选');
  $('learn').disabled=!V.selected.size;
  put('vault-status','已选 '+V.selected.size+' / '+V.items.length+' 条'+(serviceOnly()?' · 确认后交给所选模型':' · 仅在本机处理'));
  put('learn',V.selected.size===1?'整理成方法':'提炼共同要求');
}
function cancelLearn(){
  if(V.mode!=='thinking')return;
  V.revision++;call('cancel').catch(()=>{});chooseSamples(V.items,V.groupName,V.target,true);
}
async function learn(){
  if(V.mode!=='samples'||!V.selected.size)return;
  if(V.locked||connectForVault())return;
  const rows=selectedRows();
  if(!serviceOnly())return learnRows(rows);
  requestConfirm('用所选模型整理这 '+rows.length+' 条记录？',
    '将向 '+shortName(activeEngine().model)+' 发送选中的原话、补充、反馈和认可稿的摘录。可能消耗额度。生成的草稿由你审核后保存。','发送并提炼',()=>learnRows(rows),false);
}
async function learnRows(rows){
  const ticket=++V.revision;
  vaultFace('thinking','整理历史');show('gathering');$('study-stop').focus({preventScroll:true});
  let answer='',fallback=false;
  const archive=bookIndex(),prompt=L.distillPrompt(rows,serviceOnly()),key=JSON.stringify([serviceKey(),prompt]);
  try{
    if(archive.study?.key===key)answer=archive.study.answer;
    else{
      answer=await analyze(prompt);
      if(ticket===V.revision&&answer)archive.study={key,answer};
    }
  }
  catch(e){
    if(ticket!==V.revision)return;
    if(serviceOnly()){chooseSamples(V.items,V.groupName,V.target,true);tell(err(e),4000);return}
    fallback=true;
  }
  if(ticket!==V.revision)return;
  const proposal=L.proposal(rows,answer);
  const target=(V.update&&V.target)||null;
  if(!proposal.text&&!proposal.conflicts?.length){chooseSamples(V.items,V.groupName,V.target,true);tell('没有找到反复出现的要求，试试更接近的例子，或只选择一条。',3600);return}
  const next=target?L.merge(target,proposal):proposal;
  const detail=next.conflicts?.length?('「'+next.conflicts.join('、')+'」有分歧，'+(target?'保留原方法中的写法。':'已暂时略过。')+'可查看依据后手动补充。'):
    target?'已保留原方法，新增要求放在末尾。':'检查哪些要求值得长期保留，删掉只适用这一次的细节。';
  const banner=(serviceOnly()?'已用 '+shortName(activeEngine().model)+' 整理':fallback?'本机模型未返回结果，按重复表达整理':'已在本机整理')+' · '+rows.length+' 条原话。'+detail;
  editMethod(next,'samples',banner,rows,target);
}
function methodFromResult(){
  const d=ui.current;if(!d||ui.working)return;
  enterVault();const cat=L.category(d),[name,cues]=L.categories[cat];
  editMethod({name:name+'方法',cues,text:Poteto.revisionBase(d),category:cat,style:'blend',enabled:true,sources:d.id?[d.id]:[]},'exit','这是当前稿的副本。已略去本机附加内容，删掉一次性要求后再保存。',[d]);
}
function normalizeFields(m){
  return JSON.stringify([m.name.trim(),(m.cues||'').trim(),m.text.trim(),(m.fixed||'').trim(),m.style,!!m.enabled,L.profileKey(m)]);
}
function methodData(){
  const name=textIn($('method-name')).trim(),cues=textIn($('method-cues')).trim(),text=textIn($('method-text')).trim();
  const existing=V.draft;
  const unchanged=existing?.id&&existing.name===name&&(!cues||existing.cues===cues||cues===L.suggestCues(name,existing.category));
  const category=unchanged&&L.categories[existing.category]?existing.category:L.infer(name,cues,text,existing?.category);
  const profile={...V.profile};
  if(V.style==='exact'||text!==V.profileSource){profile.principles='';profile.tips=''}
  return {...V.draft,...profile,name,cues,text,fixed:textIn($('method-must')).trim(),style:V.style,enabled:V.automatic,category};
}
function formChanged(){
  if(!V.draft)return false;
  return normalizeFields(methodData())!==V.initial;
}
function editMethod(m=null,from='list',banner='',evidence=[],original=null){
  if(from!=='feedback')V.flow=null;
  V.trial=null;
  V.fromForm=from;V.evidence=evidence;
  V.draft=m?{...m}:{name:'',cues:'',text:'',style:'blend',enabled:true,category:'other',sources:[]};
  if(!V.draft.id&&V.draft.project===undefined)V.draft.project=ui.project;
  V.profile=Object.fromEntries(L.profileFields.map(k=>[k,V.draft[k]||'']));
  V.profileSource=V.draft.text.trim();
  V.style=V.draft.style;V.automatic=V.draft.enabled;
  V.initial=normalizeFields(original||V.draft);
  V.baseMethod=original||m;
  vaultFace('editor',m?.id?'编辑方法':'新方法');show('method-form');show('editor-actions');
  setText('method-name',V.draft.name);setText('method-text',V.draft.text);setText('method-cues',V.draft.cues);
  setText('method-must',V.draft.fixed||'');openMust(!!V.draft.fixed);
  put('method-banner',banner);$('method-banner').hidden=!banner;
  if(!evidence.length&&V.draft.sources?.length){
    const included=new Set(V.draft.sources);V.evidence=bookIndex().rows.filter(x=>included.has(x.id));
  }
  $('editor-guidance').hidden=!V.evidence.length;$('method-source-note').hidden=!V.draft.sources?.length;
  if(V.draft.sources?.length)put('method-source-note','由 '+V.draft.sources.length+' 条原话整理。'+(V.draft.sources.length>V.evidence.length?'部分原稿已移除。':''));
  $('method-delete').hidden=!m?.id;$('method-history').hidden=!m?.id;
  $('method-use').hidden=!m?.id;
  put('edition-num','第 '+(m?.edition||1)+' 版');
  put('method-save',m?.id?'保存新版':'保存方法');
  refreshEditor();$('method-form').scrollTop=0;
  if(!m)focusText($('method-name'));
  else if(evidence.length||banner)focusText($('method-text'),'start');
  else $('vault-back').focus({preventScroll:true});
}
function refreshEditor(){
  if(!V.draft||V.mode!=='editor')return;
  const d=methodData(),changed=formChanged();
  $('method-active').setAttribute('aria-checked',String(V.automatic));
  for(const id of ['blend','exact'])$('style-'+id).setAttribute('aria-pressed',String(V.style===id));
  put('category-name',L.categories[d.category][0]);
  const h=L.suggestCues(d.name,d.category);
  $('method-cues').dataset.empty=d.enabled&&h?'自动匹配  '+h:'用逗号分开，例如润色文章，去 AI 味';
  $('method-cues').setAttribute('aria-placeholder',$('method-cues').dataset.empty);
  $('cue-suggest').hidden=!h||!!d.cues;
  $('method-copy').disabled=!d.text||V.loading;
  put('rule-size',d.text.length+' / 12000');
  put('style-hint',d.style==='blend'?'改写时发送这一条方法，让模型结合原话来写。':'生成后在本机原样追加，模型不会收到这段规则。');
  if(!d.cues&&d.enabled&&!h)put('style-hint','填写触发说法后可以自动应用。');
  if(!d.cues&&d.enabled&&h)put('style-hint',d.style==='exact'?'使用建议的触发说法，在本机原样追加。':'使用建议的说法匹配。生成时会将规则交给所选模型。');
  const profileIssue=Tools.validate(d);
  if(V.profile.principles&&!d.principles&&d.style==='blend')put('style-hint','正文有改动，保存后将按新正文改写。可重新拆解。');
  if(d.principles)put('style-hint','改写时，这条方法只使用你确认的核心要求和可选做法。');
  put('scope-caption',[d.project||'适用范围',d.principles?'已拆解':'',d.include||d.exclude?'已纠正':''].filter(Boolean).join(' · '));
  const valid=!profileIssue&&d.text&&d.name&&d.name.length<=60&&d.cues.length<=450&&d.text.length<=12000&&(!d.cues||L.cues(d.cues).some(k=>k.replace(/\s/g,'').length>=2));
  const writing=['method-text','method-name','method-cues','method-must'].some(key=>$(key).dataset.composing);
  $('method-analyze').disabled=d.style!=='blend'||!d.text||d.text.length>12000||V.loading||writing;
  $('method-analyze').dataset.tip=d.style==='exact'?'原文附加不发送模型':'分析适用范围和可复用的要求';
  $('method-profile').disabled=V.loading||writing;
  $('method-replay').disabled=!valid||V.loading||writing;
  if(profileIssue&&d.name&&d.text)put('style-hint',profileIssue);
  const conflicts=d.fixed&&L.conflicts(L.fullMethod(d));
  if(conflicts.length)put('style-hint','请先统一「'+conflicts.join('、')+'」的要求。');
  if(d.fixed.length>3000)put('style-hint','必留要求最多 3000 字，请先精简。');
  $('method-save').disabled=!!(V.loading||!valid||d.fixed.length>3000||conflicts.length||d.id&&!changed||writing);
  $('method-use').disabled=!!(changed||!d.id||V.loading);
  $('method-skill').disabled=!valid||V.loading||!!conflicts.length||d.fixed.length>3000||writing;
  $('method-history').disabled=!d.id||d.edition<2||changed||V.loading;
  $('method-delete').disabled=V.loading;
  $('method-use').dataset.tip=changed?'保存新版后使用':'将这条方法带回输入框';
  updateTestAction(d,changed);
  reflow();
}
function completeForm(){
  if(V.fromForm==='feedback'){const flow=V.flow;leaveVault();adjust(flow.note,flow.feedbackMode);return}
  if(V.fromForm==='exit'){leaveVault();return}
  if(V.fromForm==='samples'){chooseSamples(V.items,V.groupName,V.target,true);return}
  drawBrowse(V.area);
}
function requestConfirm(title,detail,yes,action,destructive=true){
  $('method-yes').classList.toggle('destructive',destructive);
  V.locked={action,focus:document.activeElement};
  put('method-confirm-title',title);put('method-confirm-detail',detail);put('method-yes',yes);
  for(const child of $('vault').children)if(child.id!=='method-confirm')child.inert=true;
  show('method-confirm');$('method-no').focus({preventScroll:true});
}
function dismissConfirmation(){
  if(!V.locked)return;
  for(const child of $('vault').children)child.inert=false;
  const {focus}=V.locked;V.locked=null;hide('method-confirm');focus?.focus({preventScroll:true});
}
async function saveMethod(){
  if(V.fromForm==='feedback'){previewTrial();return}
  if($('method-save').disabled||V.loading)return;
  const d=methodData();
  V.loading=true;refreshEditor();
  try{
    if(!d.cues&&d.enabled)d.cues=L.suggestCues(d.name,d.category);
    if(!d.cues)d.enabled=false;
    if(d.text.length>12000)throw Error('方法太长，请先精简');
    ui.methods=await call('methodSave',{record:d});
    const record=ui.methods[0];const applied=record.enabled&&!!record.cues;
    const done=()=>tell(applied?'已保存，下一次匹配时会自动用上':'已保存为手动方法',1900);
    if(V.fromForm==='exit'){leaveVault();done();return}
    drawBrowse('mine',true);done();
  }catch(e){tell(err(e),3400)}
  finally{V.loading=false;refreshEditor()}
}
async function deleteMethod(){
  if(V.loading||!V.draft?.id)return;
  const m=V.draft;
  V.loading=true;
  try{
    ui.methods=await call('methodRemove',{id:m.id});
    if(ui.personalChoice===m.id)ui.personalChoice='auto';
    drawBrowse('mine',true);tell('方法及其版本已移除。已有提示词保留在历史中。');
  }catch(e){tell(err(e))}finally{V.loading=false}
}
function useMethod(){
  if(!V.draft?.id||$('method-use').disabled)return;
  const m=V.draft;
  const text=draft()||ui.current?.raw||'';
  if(!L.available(m,ui.project)){tell('这条方法属于「'+m.project+'」，请先切换项目');return}
  if(text&&!personalMatch(text,m.id)){tell('这条方法与当前原话的限制不一致，请先修改原话');return}
  ui.personalChoice=m.id;V.origin='composer';leaveVault();
  if(text&&!draft())prefill(text);else updateDraft();
  focusText($('draft'));
}
function resumeEditor(){
  vaultFace('editor',V.draft.id?'编辑方法':'新方法');show('method-form');show('editor-actions');
  $('editor-guidance').hidden=!V.evidence.length;refreshEditor();
}
function showEvidence(){
  vaultFace('support','整理依据');show('evidence');show('vault-status');
  const area=$('evidence');area.replaceChildren();
  if(V.draft.conflicts?.length){
    area.append(textElement('h3','有分歧的要求'));
    for(const label of V.draft.conflicts)area.append(info(label+'。请对照原稿，手动决定是否采用。','under'));
  }
  const signal=L.signals(V.evidence);
  if(signal.length){
    area.append(textElement('h3','原话与补充要求里出现过的偏好'));
    for(const item of signal.slice(0,8)){
      const row=info('','found-rule');row.append(textElement('span',item.count+' 条'),textElement('span',item.rule));area.append(row);
    }
  }
  area.append(textElement('h3','本次参考的原稿'));
  for(const r of V.evidence){
    const box=textElement('div','','record-proof');
    box.append(textElement('strong',r.raw));if(r.note)box.append(info('补充 · '+r.note,'under'));
    if(r.feedback)box.append(info(outcomeLabel(r)+(r.feedback.note?' · '+r.feedback.note:''),'under'));
    box.append(info(full(r),'proof-copy'));area.append(box);
  }
  put('vault-status','仅供核对，不会附到新提示词或 Skill 里');
  area.scrollTop=0;
}
async function showRevisions(){
  const m=V.draft;if(!m?.id||V.loading)return;
  V.loading=true;
  try{
    const revs=await call('methodEditions',{id:m.id});
    if(V.mode!=='editor'||V.draft!==m)return;
    vaultFace('versions','历史版本');show('browse');show('vault-status');
    const list=$('vault-list');list.replaceChildren();
    for(const d of revs){
      const take=()=>{
        if(d.edition===m.edition){resumeEditor();return}
        editMethod({...d,edition:m.edition,enabled:m.enabled},V.fromForm,'已载入第 '+d.edition+' 版。保存后将新增一版，现有版本仍会保留。',[],m);
      };
      const votes=(bookIndex().byMethod.get(d.id)||[]).filter(r=>participation(r,d.id)?.edition===d.edition);
      const solo=votes.filter(r=>!r.applied.also?.length),joint=votes.length-solo.length;
      const good=solo.filter(r=>r.feedback?.rating==='good').length,fix=solo.filter(r=>r.feedback?.rating==='fix').length;
      const item=methodRow('第 '+d.edition+' 版 · '+d.name,d.fixed?'必留 · '+d.fixed:d.text,ago(d.modified)+(joint?' · 组合使用 '+joint:'')+(good?' · 好用 '+good:'')+(fix?' · 待改反馈 '+fix:''),take);
      const use=textElement('button',d.edition===m.edition?'当前':'载入','textbtn');use.onclick=take;item.append(use);
    }
    put('vault-status','选中旧稿，检查后另存一版即可恢复');
    $('browse').scrollTop=0;
  }catch(e){tell(err(e))}finally{V.loading=false}
}
function prepareSkill(){
  if($('method-skill').disabled)return;
  V.preview=methodData();
  if(V.preview.enabled&&!V.preview.cues)V.preview.cues=L.suggestCues(V.preview.name,V.preview.category);
  vaultFace('export','导出为 Skill');show('skill-form');show('export-actions');
  setText('skill-slug',L.slug(V.preview));renderSkill();$('skill-form').scrollTop=0;
}
function renderSkill(){
  const slug=textIn($('skill-slug')).trim();
  const valid=L.validSlug(slug);
  put('skill-info',valid?'仅导出下方内容。文件保存到下载目录，不会自动安装。':'请用 1 至 64 位小写英文、数字和单个连字符，不能以连字符开头或结尾。');
  $('skill-slug').setAttribute('aria-invalid',String(!valid));
  $('skill-export').disabled=!valid||V.loading;$('skill-copy').disabled=!valid||V.loading;
  const text=valid?L.skill(V.preview,slug):'';
  put('skill-preview',text);return {slug,markdown:text};
}
async function skillAction(copyOnly){
  if(V.loading)return;
  const data=renderSkill();if(!data.markdown)return;
  V.loading=true;renderSkill();
  try{
    if(copyOnly){await call('copy',{text:data.markdown,dismiss:false});tell('已复制完整的 SKILL.md')}
    else{await call('exportMethod',data);tell('已导出到下载目录')}
  }catch(e){tell(err(e),3000)}
  finally{V.loading=false;if(V.mode==='export')renderSkill()}
}
function backVault(){
  if(V.loading)return;
  if(V.locked){dismissConfirmation();return}
  if(V.mode==='summary'){exitSummary();return}
  if(V.mode==='thinking'){cancelLearn();return}
  if(V.mode==='trial'){returnToMethod();return}
  if(['versions','support','export'].includes(V.mode)){const old=V.mode;resumeEditor();$(old==='versions'?'method-history':old==='support'?'editor-guidance':'method-skill').focus({preventScroll:true});return}
  if(V.mode==='editor'){
    if((V.fromForm==='feedback'?normalizeFields(methodData())!==normalizeFields(V.draft):formChanged())||V.fromForm==='samples'&&V.draft?.text){
      requestConfirm('放弃这次改动？','还没有保存。返回后，你已有的方法和原稿都不会改变。','放弃改动',completeForm);return
    }
    completeForm();return;
  }
  if(V.mode==='samples'){drawBrowse(V.area,true);return}
  if(textIn($('method-query')).trim()&&V.area!=='organize'){$('clear-method-query').click();return}
  leaveVault();
}
function vaultKey(e){
  if(V.locked){trap(e,$('method-confirm'));return}
  if(e.key==='Tab'){trap(e,$('vault'));return}
  const cmd=e.metaKey||e.ctrlKey;
  if(cmd&&e.key.toLowerCase()==='r'&&V.mode==='list'&&V.area==='mine'){e.preventDefault();syncMethods(true);return}
  if(cmd&&e.key.toLowerCase()==='s'&&V.mode==='editor'){e.preventDefault();saveMethod();return}
  if(cmd&&e.key==='Enter'){e.preventDefault();if(V.mode==='editor')saveMethod();else if(V.mode==='samples')learn();return}
  if(cmd&&e.key.toLowerCase()==='f'&&V.mode==='list'&&V.area!=='organize'){e.preventDefault();focusText($('method-query'),'select');return}
  if(cmd&&e.key.toLowerCase()==='k'){e.preventDefault();backVault();return}
  if(V.mode==='list'||V.mode==='samples'){
    const rows=$all('button.open-row,button.sample',$('vault-list'));
    const i=rows.indexOf(e.target);
    if(e.key==='Enter'&&e.target===$('method-query')){e.preventDefault();rows[0]?.click()}
    if((e.key==='ArrowUp'||e.key==='ArrowDown')&&(i>=0||e.target===$('method-query'))){
      e.preventDefault();const next=i+(e.key==='ArrowDown'?1:-1);
      if(next>=0&&rows[next])rows[next].focus();else if(next<0&&!$('vault-filter').hidden)focusText($('method-query'));
    }
  }
}
on('methods',()=>showVault());on('vault-back',backVault);on('keep-rule',methodFromResult);
on('lib-organize',()=>showVault('organize'));on('show-groups',()=>drawBrowse('organize',true));
for(const id of ['mine','inspire','organize'])on(id,()=>drawBrowse(id,true));
editable($('method-query'),160,()=>{filterVault();$('browse').scrollTop=0});
on('clear-method-query',()=>{setText('method-query','',true);filterVault()});
on('add-method',()=>editMethod());
for(const [key,n] of [['method-name',60],['method-cues',450],['method-text',12000],['method-must',3000]])editable($(key),n,refreshEditor);
function openMust(open){
  $('must-add').hidden=open;$('must-field').hidden=!open;
  const contents=textIn($('method-must')).trim();
  $('must-add').replaceChildren(svg(contents?'down':'plus'),textElement('span',contents?'展开必留要求':'必留要求'));
  $('must-add').setAttribute('aria-expanded',String(open));reflow();
}
on('must-add',()=>{openMust(true);focusText($('method-must'));$('method-must').scrollIntoView({block:'nearest'})});
on('must-fold',()=>{
  setText('method-must',textIn($('method-must')));
  openMust(false);$('must-add').focus({preventScroll:true});
});
for(const v of ['blend','exact'])on('style-'+v,()=>{V.style=v;refreshEditor()});
on('method-active',()=>{
  if($('method-cues').dataset.composing)return;
  V.automatic=!V.automatic;
  const d=methodData();
  if(V.automatic&&!d.cues)setText('method-cues',L.suggestCues(d.name,d.category));
  refreshEditor();
});
on('method-save',saveMethod);on('method-use',useMethod);on('method-history',showRevisions);
on('method-delete',()=>requestConfirm('删除这条方法？','将删除「'+V.draft.name+'」和它的全部版本。已经写好的提示词会保留。','删除方法',deleteMethod));
on('editor-guidance',showEvidence);
on('method-yes',()=>{const action=V.locked?.action;dismissConfirmation();action?.()});
on('method-no',dismissConfirmation);
on('method-skill',prepareSkill);on('skill-copy',()=>skillAction(true));on('skill-export',()=>skillAction(false));
editable($('skill-slug'),64,renderSkill);
on('cue-suggest',()=>{setText('method-cues',L.suggestCues(methodData().name,methodData().category),true);refreshEditor()});
on('toggle-all',()=>{V.selected=new Set(V.selected.size?[]:V.items.slice(0,12).map(d=>d.id));sampleState()});
on('from-history',()=>chooseSamples(indexedGroups().flatMap(g=>g.items).sort((a,b)=>b.created-a.created),'全部历史'));
on('learn',learn);on('study-stop',cancelLearn);

on('method-copy',async()=>{
  const text=L.fullMethod(methodData());if(!text)return;
  try{await call('copy',{text,dismiss:false});tell('已复制方法正文',1100)}catch(e){tell(err(e))}
});
on('open-suggestion',()=>{
  if(!ui.suggestion)return;
  if(ui.suggestion.follow){view(ui.suggestion.follow);return}
  const {group,prior}=ui.suggestion;
  if(enterVault('organize'))chooseSamples(group.items,group.name,prior);
});
on('skip-suggestion',async()=>{
  const value=ui.suggestion?.key;
  if(value){
    ui.deferred=value;
    try{await call('desk',{name:'deferred',value})}catch{}
  }
  ui.skipAdvice=true;updateDraft();focusText($('draft'));
});
