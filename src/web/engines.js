'use strict';
const builtin={provider:'bundled',model:'Qwen3.5-4B · Q4_K_M',base:'',auth:'none'};
const generationConfig=()=>ui.config.generation||{active:builtin,profiles:{},catalog:[],recent:'opencode-go',canConnect:false};
const serviceOnly=()=>generationConfig().serviceOnly===true;
const needsConnection=()=>serviceOnly()&&activeEngine().provider==='unconfigured';
const serviceKey=()=>JSON.stringify([activeEngine().provider,activeEngine().base,activeEngine().model]);
function connectForVault(){
  if(!needsConnection())return false;
  openEngines('vault');
  feedback('先保存模型连接，再回到方法库继续。');
  return true;
}
async function analyze(input){
  if(!serviceOnly())return call('infer',{prompt:input,variant:0});
  const {provider,model}=activeEngine();
  if(needsConnection())throw Error('请先连接模型');
  const response=await call('rewrite',{expectedProvider:provider,expectedModel:model,input:{...input,quick:true}});
  if(!response?.text?.trim())throw Error('模型未返回内容');
  return response.text;
}
const activeEngine=()=>generationConfig().active||builtin;
const displayModel=(name)=>name==='bundled'?'内置离线':generationConfig().catalog.find(s=>s.id===name)?.name||'模型服务';
function labelEngine(d){
  if(d.kept)return d.engine||'本机判断';
  if(d.mode==='local')return '本地方法整理';
  if(d.mode==='manual')return '手动编辑';
  return d.engine||'Qwen3.5-4B · 离线';
}
function drawActive(){
  const x=activeEngine();
  displayActiveEngine(x);
  put('active-model',displayModel(x.provider)+'  ·  '+x.model);
  $('prefs').dataset.tip='偏好设置  ⌘,  ·  '+x.model;
  $('manage').disabled=!ui.config.generation;
}
let form,epoch=0,chooser=null;
function feedback(msg='',tone=''){
  put('service-feedback',msg);$('service-feedback').dataset.state=tone;
  $('service-feedback').hidden=!msg;reflow();
}
function checked(id,v){$(id).setAttribute('aria-checked',String(!!v))}
function optionValue(id){return $(id).getAttribute('aria-checked')==='true'}
function resetField(id,value){
  setText(id,value||'');$(id).scrollLeft=0;
}
function clearSecret(){
  // Replace the text host as well as its contents, isolating unrelated Undo histories.
  const old=$('secret'),fresh=old.cloneNode(false);
  old.replaceChildren();old.replaceWith(fresh);
  editable(fresh,4096,changed);
  for(const key of ['copy','cut','dragstart','drop'])fresh.addEventListener(key,e=>e.preventDefault());
  hide('clear-key');
}
function openEngines(returnTo=ui.page){
  if(ui.working||ui.recording||ui.editing)return;
  if(!ui.config.generation){settings();return}
  const conf=generationConfig(), selected=conf.active.provider;
  form={returnTo,focus:document.activeElement,device:!serviceOnly()&&selected==='bundled',busy:false,provider:null,list:null,listAddress:null};
  page('engines');$('use-device').parentElement.hidden=serviceOnly();
  loadProvider(selected==='bundled'||needsConnection()?conf.recent:selected);
  $('engine-scroll').scrollTop=0;$('engine-back').focus({preventScroll:true});
}
function loadProvider(id){
  const conf=generationConfig();
  const preset=conf.catalog.find(o=>o.id===id)||conf.catalog[0],profile=conf.profiles[preset.id];
  form.provider=preset;form.list=null;form.listAddress=null;
  resetField('model',profile?.model||preset.models[0]);
  resetField('base-url',profile?.base||preset.base);
  put('service-title',preset.name);
  clearSecret();hide('forget-confirm');
  checked('use-go',preset.id==='opencode-go'&&(profile?profile.auth==='opencode':conf.canConnect));
  checked('remember',profile?.auth==='keychain');
  $('use-go').disabled=!conf.canConnect;
  put('go-note',conf.canConnect?'沿用已登录的 Go 账户，只连接官方地址。':'未找到 OpenCode，请使用 API Key。');
  $('default-base').hidden=!preset.base;
  changed();
}
function formData(){
  const p=form.provider;
  if(form.device)return {...builtin};
  const go=p.id==='opencode-go'&&optionValue('use-go');
  const base=go?p.base:textIn($('base-url')).trim().replace(/\/+$/,'');
  const local=/^http[s]?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(base);
  const saved=generationConfig().profiles[p.id];
  const canKeep=saved?.base===base&&saved.available&&['session','keychain'].includes(saved.auth);
  const secret=go?'':textIn($('secret')).trim();
  const auth=go?'opencode':(local&&!secret&&!canKeep?'none':(optionValue('remember')?'keychain':'session'));
  return {provider:p.id,base,model:textIn($('model')).trim(),auth,secret};
}
function updateForm(){
  if(!form)return;
  const {device,provider:p,busy}=form;
  const data=formData(),saved=generationConfig().profiles[p.id];
  const go=data.auth==='opencode';
  const canKeep=data.base===saved?.base&&saved?.available&&saved?.auth===data.auth;
  $('use-device').setAttribute('aria-pressed',String(device));
  $('use-api').setAttribute('aria-pressed',String(!device));
  $('device-view').hidden=!device;$('api-view').hidden=device;
  $('go-access').hidden=p.id!=='opencode-go';
  $('manual-access').hidden=go;
  $('forget-profile').hidden=device||!saved||!$('forget-confirm').hidden;
  $('secret').dataset.empty=canKeep?'已配置，留空保留':data.auth==='none'?'本机服务，可留空':'粘贴 API Key';
  $('secret').setAttribute('aria-placeholder',$('secret').dataset.empty);
  $('clear-key').hidden=!data.secret;
  put('key-help',optionValue('remember')?'使用言外独立的钥匙串条目。':'手动填写的密钥仅用到退出 App，历史中不存密钥。');
  const local=/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(data.base);
  put('disclosure',local?'改写时将原话和方法发往本机接口。「继续改」还会发送所选版本和补充要求。':'改写会发送当前原话和选用的融入规则。「继续改」还会发送所选版本和补充要求。测试连接会用一条简短消息，可能占用额度。');
  const complete=!!(data.base&&data.model&&(go||data.auth==='none'||data.secret||canKeep));
  for(const id of ['use-device','use-api','service','select-model','default-base','clear-key','forget-profile','remember'])$(id).disabled=!!busy;
  $('use-go').disabled=busy||!generationConfig().canConnect;
  $('engine-scroll').inert=!!busy;
  $('engines').setAttribute('aria-busy',String(!!busy));
  $('verify-service').hidden=device;
  $('verify-service').disabled=!!busy||!complete;
  $('save-service').disabled=!!busy||(!device&&!complete);
  const publicGo=p.id==='opencode-go'&&data.base===p.base;
  $('reload-models').disabled=!!busy||!data.base||!(publicGo||go||data.secret||canKeep||data.auth==='none');
  $('verify-service').dataset.tip=complete?'只测试，不保存':'请填写完整的连接信息';
  reflow();
}
function changed(){
  if(!form)return;
  feedback();hide('forget-confirm');
  if(form.listAddress!==formData().base)form.list=null;
  updateForm();
}
function flipMode(device){
  if(!form||form.busy||serviceOnly())return;
  form.device=device;changed();$('engine-scroll').scrollTop=0;
}
function closeEngines(didSave=false){
  if(!form)return;
  if(form.busy){if(form.busy==='save')return;epoch++;call('cancel').catch(()=>{});form.busy=false;updateForm();feedback('已停止请求');return}
  const back=form.returnTo,previous=form.focus;
  endChoose(false);clearSecret();form=null;
  drawActive();
  if(back==='vault'){
    page('vault');
    if(V.mode==='trial'){V.trial.engine=activeEngine();presentSample(V.trial.index)}
    previous?.focus({preventScroll:true});
  }else if(back==='options'){page('options');drawSettings();$('manage').focus({preventScroll:true})}
  else{page('composer');updateDraft();if(ui.current)renderResult();focusText($('draft'))}
  if(didSave)tell('已选择 '+activeEngine().model,1800);
}
function openChoice(which){
  if(!form||form.busy)return;
  const model=which==='model',btn=model?'select-model':'service';
  const data=formData(),items=model?[...new Set([...(form.list||form.provider.models),data.model].filter(Boolean))].map(id=>({name:id,id})):generationConfig().catalog;
  if(!items.length){focusText($('model'));feedback('可手动填写模型 ID，也可以先刷新列表。');return}
  const selected=model?data.model:form.provider.id;
  chooser={which,btn,items,selected,idx:Math.max(0,items.findIndex(o=>o.id===selected))};
  put('pick-label',model?(form.list?'服务提供的模型':'推荐模型'):'选择服务商');
  resetField('pick-search','');show('model-pick');
  $(btn).setAttribute('aria-expanded','true');$('pick-search').setAttribute('aria-expanded','true');
  for(const x of ['.topline','#engine-scroll','.bottom'])$('engines').querySelector(x).inert=true;
  drawPicker();focusText($('pick-search'));
}
function drawPicker(reset=false){
  if(!chooser)return;
  const list=$('engine-list'),query=textIn($('pick-search')).trim().toLowerCase();
  chooser.filtered=chooser.items.filter(o=>(o.id+' '+o.name).toLowerCase().includes(query));
  if(reset)chooser.idx=0;
  list.replaceChildren();$('no-match').hidden=!!chooser.filtered.length;
  chooser.filtered.forEach((item,i)=>{
    const row=textElement('button','','option');row.id='service-row-'+i;row.tabIndex=-1;
    row.append(textElement('span',item.name));
    row.setAttribute('role','option');row.setAttribute('aria-selected',String(item.id===chooser.selected));
    if(item.id===chooser.selected)row.append(svg('check'));
    row.onmousedown=e=>e.preventDefault();row.onclick=()=>acceptChoice(i);
    list.append(row);
  });syncPicker();
}
function syncPicker(){
  const list=$('engine-list');
  list.querySelector('.active')?.classList.remove('active');
  const row=list.children[chooser.idx];
  if(row){row.classList.add('active');row.scrollIntoView({block:'nearest'});$('pick-search').setAttribute('aria-activedescendant',row.id)}
  else $('pick-search').removeAttribute('aria-activedescendant');
}
function endChoose(focus=true){
  if(!chooser)return;
  const btn=$(chooser.btn);
  btn.setAttribute('aria-expanded','false');
  $('pick-search').setAttribute('aria-expanded','false');$('pick-search').removeAttribute('aria-activedescendant');
  for(const x of ['.topline','#engine-scroll','.bottom'])$('engines').querySelector(x).inert=false;
  chooser=null;hide('model-pick');if(focus)btn.focus({preventScroll:true});
}
function acceptChoice(i){
  const item=chooser?.filtered[i],mode=chooser?.which;
  if(!item)return;
  endChoose();
  if(mode==='model'){resetField('model',item.id);changed()}
  else if(item.id!==form.provider.id){loadProvider(item.id);$('engine-scroll').scrollTop=0}
}
function engineKey(e) {
  if(!form||composed(e))return;
  if(chooser){
    if(e.key==='Tab'){trap(e,$('model-pick'));return}
    const n=chooser.filtered.length;
    if(e.key==='Enter'&&e.target===$('pick-search')){e.preventDefault();acceptChoice(chooser.idx);return}
    if(n&&['ArrowUp','ArrowDown','Home','End','PageDown','PageUp'].includes(e.key)){
      e.preventDefault();
      chooser.idx=e.key==='Home'?0:e.key==='End'?n-1:e.key==='PageUp'?Math.max(0,chooser.idx-6):e.key==='PageDown'?Math.min(n-1,chooser.idx+6):(chooser.idx+(e.key==='ArrowUp'?-1:1)+n)%n;
      syncPicker();
    }
    return;
  }
  if(e.key==='Tab'){trap(e,$('forget-confirm').hidden?$('engines'):$('forget-confirm'));return}
  if(!$('forget-confirm').hidden)return;
  if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();$('save-service').click();return}
  if(e.key==='Enter'&&e.target.classList.contains('one')){e.preventDefault();if(!$('save-service').disabled)$('save-service').focus();return}
  if(['ArrowUp','ArrowDown'].includes(e.key)&&['service','select-model','model'].includes(e.target.id)){
    e.preventDefault();openChoice(e.target.id==='service'?'provider':'model');
  }
}
function engineEscape(){
  if(chooser)endChoose();
  else if(!$('forget-confirm').hidden)$('forget-cancel').click();
  else closeEngines();
}
async function perform(which){
  if(!form||form.busy)return;
  const profile=formData(),id=++epoch,saved=which==='save';
  form.busy=which;updateForm();
  feedback(saved?'正在保存…':which==='models'?'正在读取模型列表…':'正在发送测试消息…');
  try{
    const r=await call(saved?'saveProfile':which,{profile});if(!form||epoch!==id)return;
    form.busy=false;updateForm();
    if(saved){ui.config=r;closeEngines(true);return}
    if(which==='models'){
      form.list=r.models;form.listAddress=profile.base;feedback('读取到 '+r.models.length+' 个模型');
      openChoice('model');
    }else {feedback('连接成功  ·  '+r.model+'   记得保存后再使用。','success');$('save-service').focus({preventScroll:true})}
  }catch(e){
    if(!form||epoch!==id)return;
    form.busy=false;updateForm();feedback(err(e),'error');$('engine-back').focus({preventScroll:true});
  }
}
for(const [key,limit] of [['model',256],['base-url',520]])editable($(key),limit,changed);
editable($('pick-search'),256,()=>drawPicker(true));
on('origin',()=>openEngines('composer'));on('manage',()=>openEngines('options'));
on('engine-back',engineEscape);on('use-device',()=>flipMode(true));on('use-api',()=>flipMode(false));
on('service',()=>openChoice('provider'));on('select-model',()=>openChoice('model'));on('cancel-pick',endChoose);
on('reload-models',()=>perform('models'));on('verify-service',()=>perform('test'));on('save-service',()=>perform('save'));
on('default-base',()=>{resetField('base-url',form.provider.base);changed()});
on('clear-key',()=>{clearSecret();changed();focusText($('secret'))});
on('remember',()=>{checked('remember',!optionValue('remember'));changed()});
on('use-go',()=>{checked('use-go',!optionValue('use-go'));clearSecret();changed()});
on('forget-profile',()=>{
  put('forget-copy','移除 '+form.provider.name+' 的本机配置？历史提示词和 OpenCode 登录不受影响。');
  hide('forget-profile');show('forget-confirm');$('forget-cancel').focus();
});
on('forget-cancel',()=>{hide('forget-confirm');show('forget-profile');$('forget-profile').focus()});
on('forget-yes',async()=>{
  try{
    const id=form.provider.id;
    ui.config=await call('forgetProfile',{provider:id});loadProvider(id);
    checked('use-go',false);changed();drawActive();feedback('已移除连接。历史记录保留在本机。');$('service').focus();
  }catch(e){feedback(err(e),'error')}
});
