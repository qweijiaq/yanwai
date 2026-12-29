'use strict';
function drawSettings(){
  drawActive();
  const canChoose=serviceOnly()&&!needsConnection();
  $('smart').disabled=!canChoose;
  $('smart').setAttribute('aria-checked',String(canChoose&&!!ui.config.smart));
  put('smart-note',!canChoose?'连接模型后可开启':ui.config.smart?'已为当前连接开启，可在发送前查看候选':'只在本机匹配。开启后，模型可再选合适的方法');
  for(const name of ['autosave','pin','selection'])$(name).setAttribute('aria-checked',String(ui.config[name]));
  const {hot,shortcuts,registered}=ui.config;
  put('hotname',registered?shortcuts[hot]:'未设置');
  put('access-note',ui.config.selection&&ui.permission?'用快捷键带入选区，确认后填回，不自动发送':'按快捷键时读取选区，确认后才替换');
  $('access').hidden=ui.permission||!ui.config.selection;
}
async function settings(){
  if(ui.page==='engines'){engineEscape();return}
  if(ui.working||ui.page==='vault')return;
  if(ui.page==="clips")return;
  if(ui.editing||ui.adjusting){tell('请先保存或取消编辑');return}
  if(ui.page!=='options'&&ui.page!=='about')ui.viewBeforePrefs=ui.page;
  try{ui.config=await call('settings');ui.permission=ui.config.access}catch(e){tell(err(e));return}
  page('options');drawSettings();$('settings-content').scrollTop=0;$('pref-back').focus({preventScroll:true});
}
function backFromPrefs(){
  closeChoice();
  if(ui.viewBeforePrefs==='library'){page('library');renderList(true);$('search').focus()}
  else backToDraft();
}
async function setting(name,value){
  try{
    ui.config=await call('setting',{name,value});ui.permission=ui.config.access;
    drawSettings();if(name==='selection'&&!value){ui.offer=null;hide('put')}
    if(name==='autosave'&&!value)tell('从下一次开始，不再自动写入历史',2100);
  }catch(e){tell(err(e))}
}
function drawChoice(){
  const container=$('choices');container.replaceChildren();
  ui.config.shortcuts.forEach((label,index)=>{
    const el=textElement('button',label,'option');el.id='shortcut-'+index;
    el.setAttribute('role','option');el.setAttribute('aria-selected',String(index===ui.config.hot&&ui.config.registered));el.tabIndex=-1;
    if(index===ui.hotIndex)el.classList.add('active');
    if(index===ui.config.hot&&ui.config.registered)el.append(svg('check'));
    el.onmousedown=e=>e.preventDefault();
    el.onclick=()=>choose(index);container.append(el);
  });
  $('hot').setAttribute('aria-activedescendant','shortcut-'+ui.hotIndex);
}
function closeChoice(){hide('choices');$('hot').setAttribute('aria-expanded','false');$('hot').removeAttribute('aria-activedescendant')}
function choose(idx){closeChoice();$('hot').focus();if(idx!==ui.config.hot||!ui.config.registered)setting('hot',idx)}
function toggleChoice(){
  if(!$('choices').hidden){closeChoice();return}
  $('hot').focus();ui.hotIndex=ui.config.hot;drawChoice();show('choices');$('hot').setAttribute('aria-expanded','true');
}
$('hot').addEventListener('keydown',e=>{
  const isOpen=!$('choices').hidden;
  if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
    e.preventDefault();if(!isOpen)toggleChoice();
    const n=ui.config.shortcuts.length;
    ui.hotIndex=e.key==='Home'?0:e.key==='End'?n-1:(ui.hotIndex+(e.key==='ArrowUp'?-1:1)+n)%n;
    drawChoice();
  }else if(isOpen&&['Enter',' '].includes(e.key)){e.preventDefault();choose(ui.hotIndex)}
  else if(e.key==='Tab')closeChoice();
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#hot,#choices'))closeChoice()});
on('hot',toggleChoice);
on('smart',()=>smartPermission());
on('prefs',settings);on('lib-pref',settings);on('pref-back',backFromPrefs);
on('guide',()=>{page('about');$('about-back').focus()});
on('about-back',settings);
on('authorize',()=>call('access').catch(e=>tell(err(e))));
on('source-site',()=>call('open',{url:'https://poteto.fyi/'}));
on('close',()=>call('hide'));on('quit',()=>call('quit'));
for(const id of ['autosave','pin','selection'])on(id,()=>setting(id,!ui.config[id]));
function speech(state,text){
  if(state==='waiting'||state==='recording'){
    if(!ui.recording)ui.voiceBase=draft();
    ui.recording=true;document.body.classList.add('listening');$('mic').setAttribute('aria-label','停止听写');$('mic').dataset.tip='停止听写';
    $('draft').setAttribute('contenteditable','false');updateDraft();
    if(state==='waiting')put('hint','正在准备听写…');
    return;
  }
  if(state==='text'||state==='done'&&text){setText('draft',ui.voiceBase+(ui.voiceBase?' ':'')+text);updateDraft()}
  if(state==='done'||state==='error'){
    ui.recording=false;document.body.classList.remove('listening');$('mic').setAttribute('aria-label','语音输入');$('mic').dataset.tip='中文听写';
    $('draft').setAttribute('contenteditable','plaintext-only');updateDraft();
    if(ui.page==='composer')focusText($('draft'));if(state==='error')tell(text,3500);
  }
}
on('mic',()=>call('voice').catch(e=>tell(err(e))));
function escape(){
  if(ui.page==='studio'){studioBack();return}
  if(ui.page==='vault'){backVault();return}
  if(!$('method-panel').hidden){closeMethods(true);return}
  if(ui.page==='clips'){closeClips();return}
  if(ui.adjusting){closeAdjust();return}
  if(ui.page==='engines'){engineEscape();return}
  if(ui.remove){closeRemoval();return}
  if(!$('choices').hidden){closeChoice();$('hot').focus();return}
  if(!$('sources').hidden){closeRefs(true);return}
  if(ui.working){stop();return}
  if(ui.recording){call('voiceStop');return}
  if(ui.editing){cancelEdit();return}
  if(ui.page==='composer'&&ui.comparing){ui.comparing=false;paintComparison();$('compare').focus();return}
  if(ui.page==='composer'&&ui.carry){const v=ui.carry;ui.carry=null;prefill(v);return}
  if(ui.page==='about'){settings();return}
  if(ui.page==='options'){backFromPrefs();return}
  if(ui.page==='library'){
    if(textIn($('search'))){$('erase').click()}else backToDraft();
    return;
  }
  call('hide');
}
function shortcut(command){
  if(ui.page==='studio')return;
  if(ui.page==='vault'){if(command==='methods')backVault();return}
  if(ui.page==='engines'){if(command==='prefs')engineEscape();return}
  if(ui.remove||ui.recording||ui.editing||ui.adjusting||ui.working)return;
  if(ui.page==='clips'){if(command==='clips')closeClips();return}
  if(!$('method-panel').hidden)closeMethods();
  switch(command){
    case 'methods':if(['composer','library'].includes(ui.page))showVault();break;
    case 'clips':if(['composer','library'].includes(ui.page))openClips();break;
    case 'history':ui.page==='library'?backToDraft():openLibrary();break;
    case 'prefs':ui.page==='options'?backFromPrefs():settings();break;
    case 'copy':if(ui.page==='composer')copy(ui.matched||(!draft()&&ui.current),$('copy'));break;
    case 'dismissCopy':if(ui.page==='composer')copy(ui.matched||(!draft()&&ui.current),null,true);break;
    case 'renew':if(ui.page==='composer'){if(draft())generate(draft(),true);else regenerate()}break;
    case 'favorite':if(ui.page==='composer'&&ui.current&&!draft())toggleStar(ui.current);break;
    case 'new':ui.current=null;ui.carry=null;ui.method='auto';ui.personalChoice='auto';ui.offer=null;ui.comparing=false;ui.issue='';ui.retry=null;hide('generation-issue');prefill('');break;
    case 'search':if(ui.page!=='library')openLibrary();else focusText($('search'),'select');break;
  }
}
document.addEventListener('keydown',e=>{
  if(composed(e))return;
  if(e.key==='Escape'){e.preventDefault();escape();return}
  if(ui.page==='studio'){trap(e,$('studio'));return}
  if(ui.page==='engines'){engineKey(e);return}
  if(ui.page==='vault'){vaultKey(e);return}
  if(ui.remove){trap(e,$('deletebox'));return}
  if(!$('sources').hidden&&ui.hoverLocked){trap(e,$('sources'));return}
  if(e.key==='Tab'){trap(e,$(ui.page));return}
  const key=e.key.toLowerCase(),mod=e.metaKey||e.ctrlKey;
  if(ui.adjusting&&e.key!=='Tab')return;
  if(mod&&key==='enter'&&ui.editing){e.preventDefault();saveEdit();return}
  if(mod&&key==='enter'&&ui.page==='composer'&&draft()&&!ui.matched){e.preventDefault();generate(draft());return}
  if(mod&&!e.altKey){
    const cmd=key==='c'&&e.shiftKey?'copy':({k:'methods',j:'clips',y:'history',',':'prefs',r:'renew',n:'new',f:'search',enter:'dismissCopy',d:'favorite'})[key];
    if(cmd&&!e.isComposing){e.preventDefault();shortcut(cmd);return}
  }
  if(e.target===$('draft')&&e.key==='Enter'&&!e.shiftKey&&!e.altKey&&!ui.working&&!ui.recording){
    e.preventDefault();if(draft())generate(draft());else if(needsConnection())openEngines('composer');return;
  }
  if(e.target===$('draft')&&e.key==='ArrowUp'&&!draft()&&ui.current){
    e.preventDefault();setText('draft',ui.current.raw,'select');updateDraft();
  }
});
function wake(event){
  if(event.type==='escape'){escape();return}
  if(event.type==='speak'){speech(event.state,event.text);return}
  if(event.type==='command'){shortcut(event.command);return}
  if(event.type==='permission'){
    ui.permission=event.value;if(ui.page==='options')drawSettings();return;
  }
  if(event.type==='cap'){
    document.documentElement.style.setProperty('--cap',event.value+'px');reflow();return;
  }
  if(event.type==='activated'){
    if(ui.page==='studio')return;
    if(ui.page==='composer'||(ui.page==='vault'&&V.mode==='list'&&V.area==='mine'))syncMethods();
    if(ui.page==='vault'){if(V.locked)$('method-no').focus();return}
    if(ui.page==='engines'){if(chooser)focusText($('pick-search'));return}
    if(ui.adjusting){focusText($('direction'));return}
    if(ui.page==='clips'&&!$('clip-edit').hidden){focusText($('clip-field'));return}
    ui.offer=(ui.working||ui.editing||ui.remove)?null:(event.offer||null);
    if(ui.offer&&!ui.working&&!ui.editing&&!ui.remove){
      ui.current=null;ui.carry=null;ui.method='auto';ui.personalChoice='auto';prefill(ui.offer.text);
    }else if(ui.page==='composer'){
      if(ui.current&&!ui.editing)renderResult();
      if(!ui.working)focusText($(ui.editing?'rewrite':'draft'));
    }
    if(event.prefs)settings();
    return;
  }
  if(event.type==='deactivate'){
    closeRefs();closeMethods();hideTip();closeChoice();
    if(ui.page==='engines'&&chooser)endChoose(false);
    if(ui.remove)closeRemoval();
    if(ui.recording)call('voiceStop');
  }
}
window.PotetoWindow={wake};
async function init(){
  try{
    const result=await call('ready');ui.config=result.config;ui.records=result.records;ui.revision=result.historyRevision||null;loadDesk(result);await loadMethods(result);ui.permission=ui.config.access;
    if(result.cap)wake({type:'cap',value:result.cap});
    updateDraft('');focusText($('draft'));drawSettings();
    if(result.offer||result.prefs)wake({type:'activated',offer:result.offer,prefs:result.prefs});
    if(result.error)tell(result.error,4300);
    else if(!ui.config.registered)tell('快捷键已被占用，请在偏好设置中更换',4200);
    document.body.dataset.ready='yes';
    reflow();await call('loaded');
  }catch(e){tell(err(e),5000);document.body.dataset.ready='error'}
}
init();
