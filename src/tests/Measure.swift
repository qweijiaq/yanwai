import Cocoa
import WebKit
// Separate, offline-only timing entry point for the same AppKit window and database.
extension PotetoApp {
    func audit(){
        Task { @MainActor in
            do{
                guard selfTesting,!panel.isVisible,!NSApp.isActive,let store=library else{throw AppIssue("requires isolated mode")}
                let t=Date()
                let count=try store.read().count
                let loading=Date().timeIntervalSince(t)*1000
                guard [16,3000].contains(count) else {throw AppIssue("fixture size")}
                let js="""
                const items=ui.records.length, width=$('host').offsetWidth;
                const totals=[],search=[],find=[],clear=[],opens=[],hints=[],afterWrite=[];
                const type=(el,text)=>{setText(el,text);$(el).dispatchEvent(new InputEvent('input',{bubbles:true}))};
                const measure=async (timer,work)=>{const t=performance.now();await work();await Promise.resolve();void $('host').offsetHeight;timer.push(performance.now()-t)};
                if(items!==expected || !width)throw Error("Initial row count or window");
                for(let i=0;i<8;i++){
                  await measure(opens,()=>openLibrary());
                  const summary=$('total').innerText;
                  if(!summary.includes((expected/2)+' 条原话') || !summary.includes(expected+' 版'))throw Error("Rows not displayed "+summary);
                  totals.push($('list').childElementCount);
                  for (const s of ['青石巷','保留','青石巷 采访','登录闪退','失配词项','原稿 7','青石巷']){
                    await measure(search,()=>type('search',s));
                    if(s==='青石巷' && listRows().length!==Math.ceil(items/30))throw Error('search result count');
                  }
                  backToDraft();
                  for (const s of ['帮我润色采访稿，保留原意','查查登录崩溃怎么出现','做一张强调重点的海报','帮我把文章改得自然些']){
                    await measure(find,()=>type('draft',s));
                    if(s.includes('润色')&&!ui.ruleMatch)throw Error('lost rule');
                  }
                  await measure(clear,()=>type('draft',''));
                  if(Boolean(ui.suggestion)!==(items>=3000)) throw Error('unexpected suggestion for '+items);
                  await measure(hints,()=>showVault('organize'));
                  if(!$('vault-status').innerText.includes((items/2)+' 条原话'))throw Error('dedup');
                  leaveVault();
                }
                for(let j=0;j<6;j++){
                  const before=ui.records[0],expected=!before.star;
                  await toggleStar(before);tell('');
                  await measure(afterWrite,()=>openLibrary());
                  if(ui.records[0].star!==expected||ui.records[0].id!==before.id)throw Error("stale archive after toggle");
                  backToDraft();
                }
                // Count an actual input event, matching and synchronous layout,
                // not just string operations. Never change the saved catalogue.
                const catalogue=ui.methods,originalConfig=ui.config,small=[],large=[],smartSmall=[],smartLarge=[];
                const hasSmart=typeof drawSmart==='function';
                const examples=['请优化这个日记的叙述顺序','能把这份演讲的章节结构列成提纲吗','这句话换成英语怎么说','请翻译商品说明，保留专有名词'];
                try{
                  for(const [n,timer,enabledTimer] of [[44,small,smartSmall],[1000,large,smartLarge]]){
                    ui.config=originalConfig;
                    ui.methods=Array.from({length:n},(_,i)=>({
                      id:'test-only-'+i,edition:1,category:'writing',name:'临时示例'+i,text:'使用具体例子，保留原文的事实。',enabled:true,style:'blend',
                      cues:(i===0?'翻译':i===1?'列提纲':'文稿审查'+i)+'，草拟回复'+i+'，检查内容'+i+'，编辑草稿'+i
                    }));
                    for(let i=0;i<32;i++){
                      const raw=examples[i%examples.length];
                      await measure(timer,()=>type('draft',raw));
                      if(i%4===3 && ui.ruleMatch?.method.id!=='test-only-0')throw Error('lost literal cue: '+n);
                    }
                    if(hasSmart){
                      // Dry-run the same local input event with an approved
                      // synthetic profile. Never press Send or persist it.
                      ui.config={...originalConfig,smart:true,generation:{...originalConfig.generation,active:{provider:'custom',model:'measure'}}};
                      ui.methods[2]={...ui.methods[2],name:'决策伙伴',text:'考虑哪些证据会改变判断。'};
                      ui.methods[3]={...ui.methods[3],name:'比较选项的利弊',text:'维护的时间可能用在什么地方？'};
                      const drafts=['这个工具还值得继续开发吗？','给这个项目加新功能有没有必要继续做下去？','把这份报表整理一下','现在数据统计页面看着很乱，帮我优化布局'];
                      for(let i=0;i<32;i++){
                        await measure(enabledTimer,()=>type('draft',drafts[i%4]));
                        if(i%4===0&&ui.smartPreview?.candidates.length!==2)throw Error('smart preview incomplete');
                      }
                    }
                  }
                }finally{ui.methods=catalogue;ui.config=originalConfig}
                if(ui.working)throw Error('unexpected model request');
                return JSON.stringify({items,opens,search,find,clear,hints,totals,afterWrite,small,large,...(hasSmart?{smartSmall,smartLarge}:{})});
                """
                guard let json=try await web.callAsyncJavaScript(js,arguments:["expected":count],in:nil,contentWorld:.page) as? String else{throw AppIssue("missing timings")}
                guard !panel.isVisible,!NSApp.isActive else{throw AppIssue("foreground not allowed")}
                print("STORE_MS",loading); print("MEASURE",json)
                fflush(stdout);NSApp.terminate(nil)
            }catch{print("FAILED",error as NSError,(error as NSError).userInfo);fflush(stdout);exit(1)}
        }
    }
}
