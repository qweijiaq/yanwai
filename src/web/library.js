'use strict';
function ago(created) {
  let duration=Math.max(0,(Date.now()-created)/1000);
  if(duration<55)return '刚刚';
  if(duration<3600)return Math.max(1,Math.floor(duration/60))+' 分钟前';
  if(duration<86400)return Math.floor(duration/3600)+' 小时前';
  if(duration<2592000)return Math.floor(duration/86400)+' 天前';
  const d=new Date(created);return (d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+' 年 ')+(d.getMonth()+1)+' 月 '+d.getDate()+' 日';
}
function textElement(tag,content,cls) {
  const e=document.createElement(tag);e.textContent=content;
  if(cls)e.className=cls;return e;
}
function listRows(query=textIn($('search')).trim()){
  const needle=query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if(!needle.length&&!ui.savedOnly&&!ui.historyFilter)return bookIndex().rows;
  return bookIndex().rows.filter(d=>{
    if(ui.savedOnly&&!d.star)return false;
    if(ui.historyFilter==='endorsed'&&d.feedback?.rating!=='good')return false;
    if(ui.historyFilter==='followup'&&!pendingOutcome(d))return false;
    if(!needle.length)return true;
    const haystack=searchable(d);
    return needle.every(n=>haystack.includes(n));
  });
}
function renderList(keep=false){
  const list=$('list'),top=list.scrollTop,active=document.activeElement,selRow=active?.closest('.row');
  const prevIdx=selRow?Array.from(list.children).indexOf(selRow):0;
  const btnIdx=selRow?$all('button',selRow).indexOf(active):-1;
  const query=textIn($('search')),searching=!!query.trim();
  const rows=listRows(query.trim()),ix=bookIndex(),numbers=ix.numbers;
  $('all').setAttribute('aria-pressed',String(!ui.savedOnly&&!ui.historyFilter));
  $('stars').setAttribute('aria-pressed',String(ui.savedOnly));
  for(const key of ['endorsed','followup'])$(key).setAttribute('aria-pressed',String(ui.historyFilter===key));
  $('erase').hidden=!searching;$('searchhint').hidden=!!query||$('search').dataset.composing==='yes';
  put('history-project',ui.project||'通用');$('history-project').dataset.tip='切换历史项目';
  const data=(ui.savedOnly||searching||ui.historyFilter)?rows:ix.current;
  list.replaceChildren();
  const chunkSize=55;
  let built=0;
  function more(){
    const fragment=document.createDocumentFragment();
    for(const d of data.slice(built,built+chunkSize)){
      const count=ix.byKey.get(d.key).length;
      let meta=(outcomeLabel(d)?outcomeLabel(d)+'   ·   ':'')+ago(d.created);
      if(count>1)meta+='   ·   第 '+numbers.get(d.id)+' 版 / 共 '+count+' 版';
      meta+='   ·   '+labelEngine(d)+(d.applied?'   ·   '+d.applied.name:'');
      const prior=ix.recent.get(d.id);
      if(prior){
        if(prior.meta.textContent!==meta)prior.meta.textContent=meta;
        fragment.append(prior.row);continue;
      }
      const row=document.createElement('div');row.className='row';row.dataset.id=d.id;
      const open=document.createElement('button');open.className='summary';
      open.append(textElement('strong',d.raw),textElement('span',pendingOutcome(d)&&d.feedback?.note?'希望改进 · '+d.feedback.note:d.title),textElement('span',meta,'meta'));
      open.setAttribute('aria-label','打开 '+d.raw+'  第 '+numbers.get(d.id)+' 版 '+outcomeLabel(d));
      open.onclick=()=>view(d);
      const tools=document.createElement('div');tools.className='rowtools';
      const favorite=iconButton('star',d.star?'取消收藏':'收藏这一版',()=>toggleStar(d,true));
      favorite.setAttribute('aria-pressed',String(d.star));if(d.star)favorite.classList.add('starred');
      const cp=iconButton('copy','复制提示词',()=>copy(d,cp));
      const again=iconButton('refresh','重新生成',()=>generate(d.raw,true,false,{strategy:d.requestMode||'auto',personal:priorPersonal(d,d.requestMode||'auto')}));
      const del=iconButton('delete','删除这一版',()=>askRemove(d,del));del.classList.add('delete');
      tools.append(favorite,again,cp,del);row.append(open,tools);fragment.append(row);
      ix.recent.set(d.id,{row,meta:open.lastElementChild});
      if(ix.recent.size>chunkSize*4)ix.recent.delete(ix.recent.keys().next().value);
    }
    list.append(fragment);built+=chunkSize;
  }
  more();
  while(keep&&built<data.length&&list.scrollHeight<top+list.clientHeight)more();
  list.onscroll=()=>{if(list.scrollHeight-list.scrollTop-list.clientHeight<110&&built<data.length)more()};
  list.scrollTop=keep?top:0;
  if(keep&&btnIdx>=0){
    const row=list.children[Math.min(prevIdx,list.children.length-1)];
    if(row)$all('button',row)[btnIdx]?.focus({preventScroll:true});else $('search').focus();
  }
  $('list').hidden=data.length===0;$('empty').hidden=data.length!==0;
  if(!data.length){
    $('examples').replaceChildren();
    if(searching){
      put('empty-title','没找到这句话');put('empty-detail','试试原话或生成结果里的其他词。');
    }else if(ui.historyFilter==='endorsed'){
      put('empty-title','还没有标记好用的版本');put('empty-detail','实际用过后，点一下「好用」。下次输入同一句话时会优先复用。');
    }else if(ui.historyFilter==='followup'){
      put('empty-title','没有待跟进的提示词');put('empty-detail','待改的原稿和采纳后还没反馈的试写版都在这里。');
    }else if(ui.savedOnly){
      put('empty-title','收藏夹还是空的');put('empty-detail','遇到想常用的版本，点一下星标就能留在这里。');
    }else{
      put('empty-title','先试一句大白话');put('empty-detail',ui.config.autosave?'改写过的原话和结果会保存在这台 Mac 上。':'已关闭自动保存。点击星标可单独保存。');
      for(const text of ['帮我把这个页面做得高级一点','帮我优化一下闪退']){
        const b=textElement('button',text,'textbtn');b.onclick=()=>prefill(text);$('examples').append(b);
      }
    }
  }
  const count=ui.historyFilter==='endorsed'?'好用 '+rows.length+' 版':ui.historyFilter==='followup'?'待跟进 '+rows.length+' 版':'';
  put('total',count||(ui.savedOnly?'收藏了 '+rows.length+' 版':searching?'找到 '+rows.length+' 版':ix.byKey.size+' 条原话，'+ix.rows.length+' 版提示词'));
  reflow();
}
async function openLibrary(savedOnly=false){
  if(ui.working)return;
  if(ui.editing||ui.adjusting){tell('请先保存或取消编辑');return}
  try{
    const response=await call('read',ui.revision?{revision:ui.revision}:{});
    if(Array.isArray(response)){ui.records=response;ui.revision=null}
    else if(response?.revision){
      if(Array.isArray(response.records))ui.records=response.records;
      ui.revision=response.revision;
    }else throw Error('历史读取失败，请重试');
  }catch(e){tell(err(e));return}
  if(ui.current?.id)ui.current=bookIndex().byID.get(ui.current.id)||null;
  ui.savedOnly=savedOnly;ui.historyFilter='';page('library');setText('search','');renderList();focusText($('search'));
}
function backToDraft(){
  page('composer');updateDraft();if(ui.current)renderResult();
  if(ui.editing)focusText($('rewrite'));else focusText($('draft'));
}
function askRemove(d,btn){
  ui.remove={d,btn};const n=versions(d.key).length;
  put('delete-title',d.star?'删除这版收藏？':'删除这一版？');
  put('delete-copy', '“'+d.raw.slice(0,36)+(d.raw.length>36?'…':'')+'”'+(n>1?' 的其他 '+(n-1)+' 版会保留。':' 的原话和提示词将从本机移除。'));
  $('library').inert=true;show('deletebox');$('no').focus({preventScroll:true});
}
function closeRemoval(){
  const saved=ui.remove;ui.remove=null;
  hide('deletebox');$('library').inert=false;
  if(saved?.btn.isConnected)saved.btn.focus({preventScroll:true});
}
async function removeCurrent(){
  const d=ui.remove?.d;if(!d)return;
  try{
    await changeHistory('remove',{id:d.id});
    closeRemoval();ui.records=ui.records.filter(r=>r.id!==d.id);
    for(const r of ui.records)if(r.feedback?.successor===d.id)delete r.feedback.successor;
    if(ui.current?.id===d.id)ui.current=versions(d.key)[0]||null;
    renderList(true);tell('已删除这一版',1400);
  }catch(e){closeRemoval();tell(err(e))}
}
on('no',closeRemoval);on('yes',removeCurrent);
$('deletebox').addEventListener('click',e=>{if(e.target===$('deletebox'))closeRemoval()});
on('history',()=>openLibrary());on('back',backToDraft);
for(const key of ['all','stars','endorsed','followup'])on(key,()=>{
  ui.savedOnly=key==='stars';ui.historyFilter=['all','stars'].includes(key)?'':key;renderList();
});
on('erase',()=>{setText('search','',true);renderList()});
editable($('search'),300,()=>renderList());
$('search').addEventListener('keydown',e=>{
  if(composed(e))return;
  if(e.key==='ArrowDown'){e.preventDefault();$('list').querySelector('.summary')?.focus()}
  if(e.key==='Enter'){e.preventDefault();$('list').querySelector('.summary')?.click()}
});
$('list').addEventListener('keydown',e=>{
  if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
  const row=e.target.closest('.row');if(!row)return;e.preventDefault();
  const target=e.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling;
  if(target)target.querySelector('.summary').focus();else if(e.key==='ArrowUp')$('search').focus();
});
