'use strict';
const $ = id => document.getElementById(id);
const $all = (q,p=document) => Array.from(p.querySelectorAll(q));
const hide = id => { $(id).hidden = true; };
const show = id => { $(id).hidden = false; };
const put = (id,s) => { $(id).textContent = s; };
const on = (id,fn) => $(id).addEventListener('click',fn);
const symbols = {
  bookmark:'<path d="M6 5.7c0-1.3.9-2.2 2.2-2.2h7.6c1.35 0 2.2.9 2.2 2.2v14.5L12 16l-6 4.2Z"/>',
  plus:'<path d="M4.5 12h15M12 4.5v15"/>',
  mic:'<rect x="8.8" y="2.8" width="6.4" height="11.4" rx="3.2"/><path d="M5.2 10.8a6.8 6.8 0 0 0 13.6 0M12 17.6v3.6"/>',
  arrowin:'<path d="M6 18 18 6M6 9v9h9"/>',
  enter:'<path d="M20 5.5v6.7a2.1 2.1 0 0 1-2.1 2.1H4M9.4 8.9 4 14.3l5.4 5.3"/>',
  auto:'<path d="m3.6 16.6 4-9.2 4 9.2m-6.5-3h5.1M13 8h7.5m-6.2 4h6.2m-4.6 4h4.6"/>',
  shield:'<path d="M4.3 5.8 12 2.7l7.7 3.1v5.1c0 4.35-3.45 8.2-7.7 10.4-4.2-2.1-7.7-6.05-7.7-10.4Z"/><path d="m8.7 11.7 2.1 2.1 4.4-4.5"/>',
  plan:'<path d="M6 4h12a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 4ZM8.6 9h6.8m-6.8 5h4.1"/>',
  trim:'<path d="m7 3 5 5 5-5M4 12h16M7 21l5-5 5 5"/>',
  cloud:'<path d="M7.6 18.5H6.4a4.5 4.5 0 0 1-.23-9 6.46 6.46 0 0 1 12.7 1.17c4.32 1.1 4.04 7.83-.79 7.83H7.6Z"/>',
  mac:'<rect x="3.3" y="4" width="17.4" height="12.2" rx="2.1"/><path d="M8.2 20h7.6M12 16.3V20"/>',
  compare:'<rect x="3" y="4" width="18" height="16" rx="2.2"/><path d="M12 4v16"/>',
  adjust:'<path d="M6 5h12a2.4 2.4 0 0 1 2.4 2.4v7a2.4 2.4 0 0 1-2.4 2.4H9.4l-5.8 3.4V7.4A2.4 2.4 0 0 1 6 5Z"/><path d="M8 9.3h8m-8 3.3h4.3"/>',
  book:'<path d="M12 6q-4-2.4-9-1v13q5-1.4 9 1 4-2.4 9-1V5q-5-1.4-9 1Zm0 0v13"/>',

  clock:'<path d="M3.25 11a8.6 8.6 0 1 1 1.9 6.35"/><path d="M3.25 5.9v5.2h5.1M12.2 7.7v4.8l3.2 1.9"/>',
  sliders:'<path d="M3.5 7.4h5m4.3 0h7.7m-17 9.2h8m4.6 0h4.4"/><circle cx="10.5" cy="7.4" r="2.35"/><circle cx="13.9" cy="16.6" r="2.35"/>',
  left:'<path d="m14.8 5.5-6.5 6.5 6.5 6.5"/>',right:'<path d="m9.2 5.5 6.5 6.5-6.5 6.5"/>',
  down:'<path d="m5.5 9.2 6.5 6.5 6.5-6.5"/>',
  back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  undo:'<path d="M4 5v6h6M4.5 10.5a8 8 0 1 1 1 7.5"/>',
  pen:'<path d="m5 15.3-.9 4.8 4.6-.9 10-10.1a2 2 0 0 0 .1-2.9l-1.1-1.1a2.2 2.2 0 0 0-3 0L5 15.3Zm8.1-8.5 4.1 4.1"/>',
  refresh:'<path d="M20.1 10a8.4 8.4 0 1 0-1.8 7.2M20.2 4.5V10h-5.4"/>',
  star:'<path d="m12 3 2.9 5.9 6.5.94-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.94L12 3Z"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2.6"/><path d="M14.8 8V6.2c0-1.5-.9-2.5-2.5-2.5H6.2A2.45 2.45 0 0 0 3.7 6.2v6.2c0 1.6 1 2.6 2.5 2.6H8"/>',
  search:'<circle cx="10" cy="10.2" r="6.65"/><path d="m15.1 15.3 5.4 5.4"/>',
  cross:'<path d="m5.7 5.7 12.6 12.6m0-12.6L5.7 18.3"/>',
  check:'<path d="m3.8 12.1 5.1 5.15L20 6.9" stroke-width="2.25"/>',
  delete:'<path d="M3.7 6.5h16.6m-14.5 0 .8 12.2c.1 1.1.8 1.9 2 1.9h6.9a2 2 0 0 0 1.9-1.9l.8-12M9 6.5V4.9c0-1 .6-1.5 1.6-1.5h2.8c1 0 1.6.5 1.6 1.5v1.6m-5 4.2v5.8m4-5.8v5.8"/>',
  external:'<path d="M6 18 18 6m-9.5 0H18v9.5"/>',
  stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>'
};
function svg(name) {
  const template=document.createElement('template');
  template.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[name]+'</svg>';
  return template.content.firstChild;
}
$all('[data-icon]').forEach(e=>e.append(svg(e.dataset.icon)));
function iconButton(name,label,fn) {
  const b=document.createElement('button'); b.className='icon';b.setAttribute('aria-label',label);
  b.dataset.tip=label; b.append(svg(name)); b.onclick=fn;
  return b;
}
const native=window.webkit?.messageHandlers?.poteto;
const call = (action,args={}) => native ? native.postMessage({action,...args}) : window.previewBridge({action,...args});
if (native) document.body.classList.add('mac');
function err(e){return String(e?.message || e || '请重试').replace(/^Error: /,'');}
let msgTimer,tipTimer;
function tell(message,delay=2300){
  clearTimeout(msgTimer);hideTip();
  if(!message){hide('message');return}
  put('message',message);show('message');
  msgTimer=setTimeout(()=>hide('message'),delay);
}
function hideTip(){clearTimeout(tipTimer);hide('tip');}
function placeTip(el){
  hideTip();
  if(!el?.dataset.tip||el.disabled||!$('message').hidden)return;
  tipTimer=setTimeout(()=>{
    if(!el.isConnected||!el.getClientRects().length || !el.matches(':hover, :focus-visible'))return;
    const panel=$('host').getBoundingClientRect(),r=el.getBoundingClientRect();
    put('tip',el.dataset.tip);show('tip');
    const t=$('tip'), w=t.offsetWidth,h=t.offsetHeight;
    const left=Math.max(6,Math.min(panel.width-w-6,r.left-panel.left+(r.width-w)/2));
    const above=r.top-panel.top-h-4, below=r.bottom-panel.top+3;
    const top=above>=4?above:(below+h<panel.height-2?below:Math.max(4,(r.top+r.bottom-h)*.5-panel.top));
    t.style.top=top+'px';
    t.style.left=(above<4&&below+h>=panel.height-2 ? (r.left-panel.left > w+20 ? r.left-panel.left-w-6 : r.right-panel.left+6):left)+'px';
  },650);
}
document.addEventListener('pointerover',e=>placeTip(e.target.closest('[data-tip]')));
document.addEventListener('pointerout',e=>{if(!e.target.closest('[data-tip]')?.contains(e.relatedTarget))hideTip()});
document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))placeTip(e.target)});
document.addEventListener('focusout',hideTip);
document.addEventListener('pointerdown',hideTip);
document.addEventListener('keydown',hideTip);
const textIn=el=>(el.innerText||'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/\u200b/g,'');
const draft=()=>textIn($('draft')).trim();
function focusText(el,mode='end'){
  if(el.hidden||!el.isConnected||!el.getClientRects().length)return;
  el.focus({preventScroll:true});
  const r=document.createRange();r.selectNodeContents(el);
  if(mode!=='select')r.collapse(mode==='start');
  const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);
  if(mode==='end')el.scrollTop=el.scrollHeight;
}
function setText(id,text,focus=false){
  const el=$(id);el.textContent=text||'';
  if(focus)focusText(el,focus===true?'end':focus);
}
function editable(el,limit,onChange) {
  let composing=false;
  function change(){
    if(composing)return;
    let value=textIn(el);
    if(value==='\n'||value===''){if(el.firstChild)el.replaceChildren();value='';}
    if(value.length>limit){tell('最多可输入 '+limit+' 个字符，内容过长，请先精简');}
    onChange(value);
  }
  el.addEventListener('compositionstart',()=>{composing=true;el.dataset.composing='yes';onChange(' ')});
  el.addEventListener('compositionend',()=>{composing=false;delete el.dataset.composing;queueMicrotask(change)});
  el.addEventListener('input',change);
  el.addEventListener('beforeinput',e=>{
    if(composing||e.isComposing)return;
    if((el.id==='search'||el.classList.contains('one'))&&['insertParagraph','insertLineBreak'].includes(e.inputType)){e.preventDefault();return}
    if(e.inputType==='insertText' && textIn(el).length+(e.data?.length||0)-(window.getSelection()?.toString().length||0)>limit){
      e.preventDefault();tell('最多可输入 '+limit+' 个字符');
    }
  });
  el.addEventListener('paste',e=>{
    e.preventDefault();
    const paste=e.clipboardData?.getData('text/plain')||'';
    if(textIn(el).length+paste.length-(window.getSelection()?.toString().length||0)>limit){
      tell('这段文字超过 '+limit+' 个字符，未粘贴');return;
    }
    document.execCommand('insertText',false,(el.id==='search'||el.classList.contains('one'))?paste.replace(/[\r\n]+/g,' '):paste);
  });
}
function composed(e){return e.isComposing||e.keyCode===229||!!e.target.closest('[data-composing=yes]')}
function trap(e,container){
  if(e.key!=='Tab')return;
  const items=$all('button:not([disabled]),[href],[contenteditable="plaintext-only"],[tabindex="0"]',container)
     .filter(el=>el.getClientRects().length&&!el.closest('[inert]')&&el.tabIndex>=0);
  if(!items.length)return;
  const from=items.indexOf(document.activeElement);
  if(e.shiftKey&&(from===0||from===-1)){e.preventDefault();items.at(-1).focus()}
  else if(!e.shiftKey&&(from===items.length-1||from===-1)){e.preventDefault();items[0].focus()}
}
let resizeTicket=0;
let lastLayout='';
function reflow(){
  if(resizeTicket)return;
  // WKWebView suspends animation frames while the menu panel is hidden.
  // Coalesce synchronous edits without making window placement wait for a frame.
  resizeTicket=1;
  queueMicrotask(()=>{
    resizeTicket=0;
    const panel=$('panel'),box=$('sources'),host=$('host');
    const panelHeight=Math.ceil(panel.getBoundingClientRect().height);
    const extra=0;
    if(!box.hidden){
      const tag=$('reference').getBoundingClientRect();
      const y=Math.max(8,Math.min(panelHeight-184,tag.bottom-panel.getBoundingClientRect().top+5));
      box.style.top=y+'px';
    }
    const key=panelHeight+'/'+extra;
    if(lastLayout!==key){
      lastLayout=key;
      call('size',{height:panelHeight,extra}).catch(()=>{});
    }
  });
}
const observer=new ResizeObserver(reflow);
observer.observe($('panel'));observer.observe($('sources'));
window.addEventListener('resize',reflow);
function visibilityChanged(){
  document.documentElement.toggleAttribute('data-background',document.hidden);
  reflow();
}
document.addEventListener('visibilitychange',visibilityChanged);
visibilityChanged();
const ui={project:'',methods:[],personalChoice:'auto',ruleMatch:null,method:'auto',adjusting:false,comparing:false,compared:'raw',similar:null,clips:[],theme:'auto',page:'composer',records:[],current:null,query:'',savedOnly:false,matched:null,working:false,
  writing:false,editing:false,permission:false,viewBeforePrefs:'composer',config:{autosave:true,pin:false,selection:false,hot:0},offer:null,
  ticket:0,hoverLocked:false,hoverIn:false,hotIndex:0,remove:null,voiceBase:'',recording:false};
const full=d=>Poteto.promptText(d);
function page(id){
  if(ui.recording)call('voiceStop').catch(()=>{});
  if(id!=='composer'){closeRefs();closeMethods()};
  if(id!=='options')closeChoice();
  document.body.classList.remove('always');
  for(const name of ['composer','library','options','about','engines','clips','vault','studio'])$(name).hidden=name!==id;
  ui.page=id;hideTip();tell('');reflow();
}
