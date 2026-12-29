// Index local history once per revision. UI mutations use immutable arrays or
// invalidateArchive(); new SQLite revisions replace the entire snapshot.
'use strict';
let localArchive;
const invalidateArchive=()=>{localArchive=null};
async function changeHistory(action,args){
  const revision=ui.revision;
  const answer=await call(action,revision?{...args,historyRevision:revision}:args);
  if(revision&&answer?.revision&&Object.hasOwn(answer,'change')){
    if(ui.revision===revision)ui.revision=answer.revision;
    return answer.change;
  }
  return answer;
}
function bookIndex(){
  const original=ui.records,project=ui.project||'';
  if(localArchive?.original===original&&localArchive.project===project&&localArchive.length===original.length&&localArchive.newest===original[0])return localArchive;
  // The same words in two projects can be two different commissions.
  const rows=original.filter(r=>(r.project||'')===project);
  const byKey=new Map(),byID=new Map(),byMethod=new Map(),numbers=new Map();
  for(let j=rows.length-1;j>=0;j--){
    const d=rows[j];byID.set(d.id,d);
    if(!byKey.has(d.key))byKey.set(d.key,[]);
    const group=byKey.get(d.key);group.push(d);numbers.set(d.id,group.length);
    for(const m of L.applied(d.applied)){
      if(!byMethod.has(m.id))byMethod.set(m.id,[]);
      byMethod.get(m.id).push(d);
    }
  }
  for(const group of byKey.values())group.reverse();
  for(const group of byMethod.values())group.reverse();
  const current=rows.filter(d=>byKey.get(d.key)[0]===d);
  return localArchive={rows,original,project,length:original.length,newest:original[0],byKey,byID,byMethod,numbers,current,cache:new WeakMap(),signals:new WeakMap(),recent:new Map()};
}
const versions=key=>bookIndex().byKey.get(key)?.slice()||[];
function pendingOutcome(r){
  return r.feedback?.rating==='fix'?!r.feedback.successor:!!r.trial&&!r.feedback;
}
function outcomeLabel(r){
  if(r.feedback?.rating==='good')return '好用';
  if(r.feedback?.rating==='fix')return r.feedback.successor?'已有试写版':'待改';
  return r.trial?'待验证':'';
}
// A model may select optional methods after local routing. Match that saved
// subset by edition without reopening the network or trusting stale choices.
function reusePersonal(raw,row,mode,local){
  if(!row?.autoPicked?.length||ui.personalChoice!=='auto'||mode!=='auto'||!ui.config.smart)return local;
  const prior=L.applied(row.applied),pins=L.applied(local);
  if(!prior.length||prior.length!==pins.length+row.autoPicked.length||
      !pins.every((m,i)=>prior[i].id===m.id&&prior[i].edition===m.edition))return local;
  const active=ui.methods.filter(m=>prior.some(p=>m.id===p.id&&m.edition===p.edition));
  if(active.length!==prior.length||Tools.optionsForAI(active,raw,ui.project,mode).length!==prior.length)return local;
  return row.applied;
}
function preferredVersion(group,raw,mode,personal){
  let chosen=null;
  for(const r of group){
    if(r.feedback?.rating!=='good'||chosen&&r.feedback.updated<=chosen.feedback.updated)continue;
    if(!Poteto.shouldUpgrade(raw,r,mode,reusePersonal(raw,r,mode,personal)))chosen=r;
  }
  // A rejected version remains browsable but must never become the default.
  return chosen||group.find(r=>r.feedback?.rating!=='fix')||group[0]||null;
}
function shouldWrite(raw,d,mode,personal){
  return d?.feedback?.rating==='fix'||Poteto.shouldUpgrade(raw,d,mode,reusePersonal(raw,d,mode,personal));
}
function nextOutcome(){
  const ix=bookIndex();
  if(!Object.hasOwn(ix,'followup'))ix.followup=ix.rows.filter(pendingOutcome)
    .sort((a,b)=>(b.feedback?.updated||b.created)-(a.feedback?.updated||a.created))[0]||null;
  return ix.followup;
}
function indexedGroups(){
  const ix=bookIndex();
  return ix.groups??=L.collect(ix.rows);
}
function indexedSignals(items){
  const memo=bookIndex().signals;
  if(!memo.has(items))memo.set(items,L.signals(items));
  return memo.get(items);
}
function searchable(d){
  const memo=bookIndex().cache;
  let text=memo.get(d);
  if(!text){
    text=(d.raw+'\n'+full(d)+'\n'+labelEngine(d)+' '+(d.note||'')+' '+Poteto.method(d.strategy).name+' '+L.applied(d.applied).map(m=>m.name).join(' ')+' '+(d.feedback?.note||'')).toLocaleLowerCase();
    memo.set(d,text);
  }
  return text;
}
function nearKey(text){return text.replace(/^(麻烦|请|帮忙|帮我|你帮我)+/,'')}
function bigrams(s){
  const result=new Set();for(let i=1;i<s.length;i++)result.add(s.slice(i-1,i+1));return result;
}
function recentPhrases(){
  const ix=bookIndex();if(ix.phrases)return ix.phrases;
  const seen=new Set(),choices=[];
  for(const r of ix.rows.slice(0,400)){
    if(seen.has(r.key)||r.key.length>260)continue;seen.add(r.key);
    const value=nearKey(r.key);
    const group=ix.byKey.get(r.key);
    const row=group.find(d=>d.feedback?.rating==='good')||group.find(d=>d.feedback?.rating!=='fix');
    if(value.length>=4&&row)choices.push({row,value});
  }
  return ix.phrases=choices;
}
function localNear(raw){
  const s=nearKey(Poteto.normalizeKey(raw));
  if(s.length<5||s.length>200||!ui.records.length)return null;
  const a=bigrams(s);let result=null,score=.58;
  for(const item of recentPhrases()){
    const len=item.value.length;
    if(Math.min(len,s.length)/Math.max(len,s.length)<.52)continue;
    const b=item.tokens??=bigrams(item.value);let overlap=0;
    for(const g of a)if(b.has(g))overlap++;
    const n=2*overlap/(a.size+b.size);
    if(n>score&&overlap>=3){score=n;result=item.row}
  }
  return result;
}
