'use strict';
// Local desk features never send a request just because a phrase or a draft was selected.
const titles={crash:'故障修复',bug:'定位根因',ui:'界面设计',writing:'内容写作',voice:'表达润色',performance:'性能优化',review:'项目审查',product:'产品设计',automation:'自动化',illustration:'视觉创作',research:'研究分析',recommend:'查找与比较',learn:'循序学习',verify:'验证结果',recurrence:'防止遗漏',plan:'制定计划',general:'梳理目标'};
function displayActiveEngine(x){
  $('model-short').hidden=needsConnection();
  put('model-name',shortName(x.model));$('model-symbol').replaceChildren(svg(x.provider==='bundled'?'mac':'cloud'));
  $('model-short').dataset.tip=displayModel(x.provider)+' · '+x.model+' · 切换模型';
}
function shortName(id){
  return String(id||'').replace(/^deepseek-v([0-9.]+)-flash$/i,'DeepSeek V$1 Flash').replace(/ · Q4_K_M$/,' · 离线');
}
function setTheme(name){
  ui.theme=['light','dark'].includes(name)?name:'auto';
  document.documentElement.dataset.theme=ui.theme;
  for(const id of ['auto','light','dark'])$(id+'-theme').setAttribute('aria-pressed',String(id===ui.theme));
}
for(const name of ['auto','light','dark'])on(name+'-theme',async()=>{
  try{await call('desk',{name:'theme',value:name});setTheme(name)}catch(e){tell(err(e))}
});
const starterClips=['保留现有功能和操作习惯。','只分析原因，先别改代码。','用同一份数据对照修改前后的结果。','说得自然一点，删掉空话和套话。'];
function loadDesk(d){
  ui.project=typeof d.project==='string'?d.project:'';
  setTheme(d.theme);
  ui.clips=Array.isArray(d.clips)?d.clips.filter(c=>typeof c==='string'&&c.length>0):starterClips.slice();
}
let activeMethod=0;
function drawMethod(raw){
  const intent=Poteto.pick(raw,ui.method),m=Poteto.method(intent.id);
  put('way',m.name);
  $('way-icon').replaceChildren(svg(m.icon));
  const detail=(ui.method==='auto'&&intent.matched?'自动识别 · ':'')+m.hint;
  $('technique').dataset.tip=detail;
  $('technique').setAttribute('aria-label','改写方式，'+m.name+'，'+detail);
  const info=raw.length>0&&!ui.matched&&intent.matched;
  const description=intent.id==='prevent'?'复现故障，找到共同根因，验证所有入口':intent.id==='diagnose'?'只定位原因，保留现场和代码':m.hint;
  put('scope-note',info?description:'');
  put('counter',raw.length>4400?raw.length+' / 5000':'');
  $('draft-note').hidden=ui.working||!!ui.issue||ui.recording||(!info&&raw.length<=4400);
  return intent;
}
function closeMethods(refocus=false){
  hide('method-panel');$('technique').setAttribute('aria-expanded','false');
  $('method-list').removeAttribute('aria-activedescendant');
  if(refocus)$('technique').focus({preventScroll:true});
  reflow();
}
function syncMethod(index){
  const list=$('method-list'),items=$all('[role=option]',list);
  activeMethod=(index+items.length)%items.length;
  items.forEach((e,i)=>e.classList.toggle('active',i===activeMethod));
  const item=items[activeMethod];
  list.setAttribute('aria-activedescendant',item.id);item.scrollIntoView({block:'nearest'});
}
function chooseMethod(index){
  const m=Poteto.methods[index];
  if($('method-'+m.id)?.disabled){tell('原话要求只排查，已保留这项限制');return}
  ui.method=m.id;closeMethods();updateDraft();focusText($('draft'));
}
function openMethods(){
  if(ui.working||ui.recording)return;
  if(!$('method-panel').hidden){closeMethods(true);return}
  const list=$('method-list');list.replaceChildren();
  const detected=Poteto.pick(draft());
  Poteto.methods.forEach((m,i)=>{
    const b=textElement('button','','method-option');
    b.id='method-'+m.id;b.setAttribute('role','option');b.tabIndex=-1;
    b.setAttribute('aria-selected',String(m.id===ui.method));
    b.disabled=m.id==='prevent'&&Poteto.pick(draft(),m.id).id!=='prevent';
    b.setAttribute('aria-disabled',String(b.disabled));
    const hint=b.disabled?'当前原话要求排查，请先调整原话':m.id==='auto'&&detected.matched?'当前识别为「'+Poteto.method(detected.id).name+'」':m.hint;
    const intro=textElement('span','');intro.append(textElement('b',m.name),textElement('small',hint));
    b.append(svg(m.icon),intro);
    if(m.id===ui.method)b.append(svg('check'));
    b.onpointermove=()=>{if(!b.disabled&&activeMethod!==i)syncMethod(i)};
    b.onmousedown=e=>e.preventDefault();b.onclick=()=>chooseMethod(i);
    list.append(b);
  });
  show('method-panel');$('technique').setAttribute('aria-expanded','true');
  list.focus({preventScroll:true});syncMethod(Math.max(0,Poteto.methods.findIndex(m=>m.id===ui.method)));reflow();
}
$('method-list').addEventListener('keydown',e=>{
  if(composed(e))return;
  let next=activeMethod;
  if(e.key==='Tab'){e.stopPropagation();e.preventDefault();closeMethods();$(e.shiftKey?'technique':needsConnection()?'mic':'model-short').focus();return}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();chooseMethod(activeMethod);return}
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const step=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
  const n=Poteto.methods.length;
  next=e.key==='Home'?0:e.key==='End'?n-1:(next+step+n)%n;
  while($('method-list').children[next].disabled)next=(next+step+n)%n;
  syncMethod(next);
});
$('technique').addEventListener('keydown',e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();openMethods()}
});
document.addEventListener('pointerdown',e=>{if(!$('method-panel').hidden&&!e.target.closest('#method-panel,#technique'))closeMethods()});
on('technique',openMethods);
on('model-short',()=>openEngines('composer'));
on('dismiss',()=>call('hide'));
on('new',()=>shortcut('new'));
on('revise-raw',()=>{if(ui.current)prefill(ui.current.raw)});
for(const id of ['example-bug','example-ui'])on(id,()=>prefill($(id).textContent.trim()));
// Only compare the local originals, never the saved responses or the active selection in another app.
on('similar-see',()=>{if(!ui.similar)return;ui.carry=draft();view(ui.similar);tell('已打开相似原话。按 Esc 可返回草稿',2400)});
on('similar-copy',()=>copy(ui.similar,$('similar-copy')));
function paintComparison(reset=false){
  const d=ui.current,showBoth=ui.comparing&&!ui.editing&&!ui.adjusting&&d;
  $('compare').setAttribute('aria-pressed',String(!!showBoth));
  $('spread').classList.toggle('two',!!showBoth);
  $('contrast').hidden=!showBoth;$('compare-caption').hidden=!showBoth;
  if(!showBoth)return;
  const all=versions(d.key).slice();if(!d.id)all.unshift(d);
  const current=all.findIndex(r=>r===d||r.id===d.id);
  const parent=all.find(r=>r.id&&r.id===d.parent);
  const other=parent||all[current+1]||all[current-1];
  if(!other)ui.compared='raw';
  if(reset)ui.compared=other?'prior':'raw';
  const prior=ui.compared==='prior';
  $('against-before').hidden=!other;
  put('against-before',other?'第 '+(all.length-all.indexOf(other))+' 版':'上一版');
  $('against-before').setAttribute('aria-pressed',String(prior));
  $('against-raw').setAttribute('aria-pressed',String(!prior));
  put('previous-copy',prior?full(other):d.raw);
  put('compare-caption','当前 · 第 '+(all.length-current)+' 版');
  $('previous-copy').scrollTop=0;$('reading').scrollTop=0;reflow();
}
on('compare',()=>{ui.comparing=!ui.comparing;closeRefs();paintComparison(true)});
on('against-before',()=>{ui.compared='prior';paintComparison()});
on('against-raw',()=>{ui.compared='raw';paintComparison()});
function adjust(value='',feedback=false){
  if(!ui.current||ui.working||ui.editing)return;
  if(ui.current.feedback?.successor){view(bookIndex().byID.get(ui.current.feedback.successor));tell('已打开根据这条反馈改过的版本');return}
  ui.feedbackMode=feedback;
  ui.adjusting=true;ui.comparing=false;paintComparison();closeRefs();
  document.body.classList.add('adjusting');
  document.querySelector('.entry').inert=true;$('review').inert=true;
  hide('ops');show('adjust');
  const hint=feedback?'哪一点没做好？例如，必须保留引文和脚注编号':'还要怎么改？比如更简短，保留验收条件';
  put('direction-hint',hint);$('direction').setAttribute('aria-placeholder',hint);
  $('direction').setAttribute('aria-label',feedback?'记录待改要求':'补充改写要求');
  $('one-off-enter').hidden=feedback;
  setText('direction',value,true);validateDirection(value);
  updateNav();reflow();
}
function closeAdjust(focus=true){
  ui.adjusting=false;ui.feedbackMode=false;document.body.classList.remove('adjusting');
  hide('adjust');show('ops');$('review').inert=false;
  document.querySelector('.entry').inert=false;updateNav();
  if(focus)$('refine').focus({preventScroll:true});reflow();
}
function validateDirection(s){
  $('direction-hint').hidden=!!s||!!$('direction').dataset.composing;
  const invalid=!s.trim()||s.length>500||!!$('direction').dataset.composing;
  const existing=ui.current?.feedback?.rating==='fix'&&ui.current.feedback.note===s.trim();
  $('adjust-run').disabled=$('for-future').disabled=$('save-fix').disabled=invalid||!!ui.rating;
  put('save-fix',existing?'撤销待改':ui.current?.id?'记为待改':'保存为待改');
  $('save-fix').dataset.tip=existing?'移除这条反馈':'只存本机，稍后再改';
  const privacy=activeEngine().provider==='bundled'?'仅改这次会在本机生成。':'仅改这次会发送原话、可编辑正文和补充要求。';
  put('adjust-note',ui.feedbackMode?(existing?'回车可预览方法。':'回车存到本机，稍后再改。')+privacy:privacy+'选「以后也用」可先检查规则。');
}
function submitAdjust(){
  const d=ui.current,note=textIn($('direction')).trim();
  if(!d||!ui.adjusting||!note||note.length>500||ui.working)return;
  const strategy=d.strategy||'auto';
  const opts={strategy,base:Poteto.revisionBase(d),note,parent:d.id,personal:priorPersonal(d,strategy)};
  closeAdjust(false);generate(d.raw,true,false,opts);
}
editable($('direction'),500,validateDirection);
$('direction').addEventListener('keydown',e=>{
  if(composed(e))return;
  if(e.key==='Enter'&&!e.shiftKey){
    e.preventDefault();e.stopPropagation();
    if(ui.feedbackMode){
      const same=ui.current?.feedback?.note===textIn($('direction')).trim();
      $(same?'for-future':'save-fix').click();
    }else submitAdjust();
  }
});
on('refine',()=>adjust(ui.current?.feedback?.note||''));on('adjust-cancel',()=>closeAdjust());on('adjust-run',submitAdjust);
function updateNav(){
  for(const id of ['history','prefs','new','phrases','methods'])$(id).disabled=!!(ui.working||ui.editing||ui.adjusting||ui.recording);
}
let editIndex=-1,clipRemoving=-1;
function openClips(){
  if(ui.working||ui.recording||ui.adjusting||ui.editing)return;
  ui.clipsFrom=ui.page;
  if(ui.page==='composer')ui.clipBase=draft()||ui.current?.raw||'';else ui.clipBase='';
  page('clips');hide('clip-edit');$('clip-add').disabled=false;renderClips();
  $('clips-back').focus({preventScroll:true});
}
function closeClips(){
  if(!$('clip-edit').hidden){closeClipEdit();return}
  if(clipRemoving!==-1){renderClips();$('clips-back').focus();return}
  if(ui.clipsFrom==='library'){page('library');renderList(true);focusText($('search'))}else backToDraft();
}
function renderClips(){
  const list=$('clip-list');list.replaceChildren();clipRemoving=-1;
  $('clip-current').hidden=!ui.clipBase||ui.clips.includes(ui.clipBase)||ui.clipBase.length>1200||!$('clip-edit').hidden;
  $('no-clips').hidden=ui.clips.length>0||!$('clip-edit').hidden;
  put('clip-status',ui.clipBase?'点击常用语，追加到原话末尾':'点击常用语，插入编辑器');
  ui.clips.forEach((str,i)=>{
    const div=textElement('div','','row clip');
    const take=textElement('button',str,'take-clip');
    take.setAttribute('aria-label','插入 '+str);
    take.onclick=()=>{
      const base=ui.clipBase;
      if(base.length+str.length+(base?1:0)>5000){tell('合并后超过 5000 字，先精简原话');return}
      prefill([base,str].filter(Boolean).join('\n'));
    };
    const bar=textElement('div','','rowtools');
    const dit=iconButton('pen','编辑常用语',()=>editClip(i));
    const cp=iconButton('copy','复制这句话',async()=>{
      try{await call('copy',{text:str,dismiss:false});tell('已复制常用语',1300)}catch(e){tell(err(e))}
    });
    const del=iconButton('delete','删除常用语',()=>{
      renderClips();clipRemoving=i;
      const area=list.children[i],cancel=textElement('button','取消','textbtn'),yes=textElement('button','删除','textbtn danger');
      const name=textElement('span','要删除这句常用语吗？','clip-question');
      cancel.onclick=()=>{renderClips();list.children[i]?.querySelector('.delete')?.focus()};
      yes.onclick=()=>storeClips(ui.clips.filter((_,j)=>i!==j),'已删除常用语');
      area.replaceChildren(name,cancel,yes);cancel.focus({preventScroll:true});
    });del.classList.add('delete');
    bar.append(dit,cp,del);div.append(take,bar);list.append(div);
  });
  list.inert=!$('clip-edit').hidden;
  reflow();
}
async function storeClips(next,message){
  if(ui.storing)return;
  if(next.length>150){tell('已存满 150 句常用语');return}
  if(new Set(next).size!==next.length){tell('这句常用语已经存过了');return}
  try{
    ui.storing=true;await call('desk',{name:'clips',value:next});ui.clips=next;
    closeClipEdit();tell(message,1200);
  }catch(e){tell(err(e))}finally{ui.storing=false}
}
function editClip(index=-1){
  editIndex=index;show('clip-edit');$('clip-add').disabled=true;
  $('clip-contents').scrollTop=0;setText('clip-field',ui.clips[index]||'',true);
  $('clip-save').disabled=true;renderClips();
}
function closeClipEdit(){
  hide('clip-edit');$('clip-add').disabled=false;renderClips();
  const edit=editIndex>=0?$('clip-list').children[editIndex]?.querySelector('.icon'):null;
  (edit||$('clip-add')).focus({preventScroll:true});editIndex=-1;
}
function saveClip(){
  if($('clip-save').disabled)return;
  const s=textIn($('clip-field')).trim(),next=ui.clips.slice();
  if(editIndex===-1)next.unshift(s);else next[editIndex]=s;
  storeClips(next,'已保存常用语');
}
on('clips-back',closeClips);on('phrases',openClips);on('clip-add',()=>editClip());
on('clip-current',()=>storeClips([ui.clipBase,...ui.clips],'已加入常用语'));
on('clip-cancel',closeClipEdit);on('clip-save',saveClip);
editable($('clip-field'),1200,s=>{$('clip-save').disabled=!s.trim()||s.length>1200||ui.clips[editIndex]===s.trim()});
$('clip-field').addEventListener('keydown',e=>{if(!composed(e)&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopPropagation();saveClip()}});
