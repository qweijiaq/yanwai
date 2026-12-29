import Foundation

@main struct TransportChecks{
    static var count=0
    static func require(_ value:Bool,_ label:String)throws{
        guard value else{throw AppIssue("FAILED "+label)}
        count+=1
    }
    static func reject(_ f:()throws->Void)throws{
        do{try f()}catch{count+=1;return}
        throw AppIssue("invalid input was accepted")
    }
    @MainActor static func main()async{
        do{
            guard CommandLine.arguments.count==2,ProcessInfo.processInfo.environment["POTETO_DATA_DIR"] != nil,!FileManager.default.fileExists(atPath:ModelCenter.file.path) else{throw AppIssue("use isolated temporary profile")}
            let local="http://127.0.0.1:"+CommandLine.arguments[1]+"/v1"
            let profile=ModelProfile.openCode
            for url in ["https://example.org/v1","https://opencode.ai/inference/go/openai/v1.bad","https://opencode.ai:443/inference/go/openai/v1","https://opencode.ai.fake.invalid/v1","http://opencode.ai/inference/go/openai/v1","https://opencode.ai/inference/go/openai/v1?key=a","https://user:pw@example.org/v1",local]{
                var payload=profile.publicValue;payload["base"]=url
                try reject{_=try ModelProfile.from(payload)}
            }
            var bad=profile.publicValue;bad["provider"]="custom"
            try reject{_=try ModelProfile.from(bad)}
            let sample="PRIVATE_TEST_SAMPLE_NOT_REAL"
            let go=try ModelTransport.make(profile,secret:sample,task:"rewrite",input:["system":"modify","user":"hi","history":"NOT SENT"])
            let payload=try dictionary(go.httpBody!)
            try require((payload["thinking"] as? Obj)?["type"] as? String=="enabled" && payload["temperature"]==nil && (payload["max_tokens"] as? Int ?? 0)>=4096,"Go rewrite reasoning budget")
            let quick=try ModelTransport.make(profile,secret:sample,task:"rewrite",input:["system":"modify","user":"hi","quick":true])
            let fast=try dictionary(quick.httpBody!)
            try require((fast["thinking"] as? Obj)?["type"] as? String=="disabled" && fast["quick"]==nil && (fast["messages"] as? NSArray)?.isEqual(payload["messages"])==true,"fast route keeps full instructions without leaking hint")
            let probe=try ModelTransport.make(profile,secret:sample,task:"test",input:[:])
            let testPayload=try dictionary(probe.httpBody!)
            try require((testPayload["thinking"] as? Obj)?["type"] as? String=="disabled","connection test stays cheap")
            let clean=try ModelTransport.parse(profile,data:jsonData(["choices":[["message":["content":"成稿","reasoning_content":"discard"]]]]),task:"rewrite")
            try require(clean["text"] as? String=="成稿" && !String(describing:clean).contains("discard"),"only return the public answer")
            try require(go.url!.absoluteString==ModelProfile.goURL+"/chat/completions" && go.value(forHTTPHeaderField:"x-opencode-session") != nil,"official path and session")
            try require(!String(decoding:go.httpBody!,as:UTF8.self).contains("NOT SENT"),"history excluded")
            let anthropic=ModelProfile(provider:"anthropic",base:local,model:"test",auth:"session")
            let ar=try ModelTransport.make(anthropic,secret:sample,task:"test",input:[:])
            try require(ar.url!.path=="/v1/messages" && ar.value(forHTTPHeaderField:"x-api-key")==sample && ar.value(forHTTPHeaderField:"Authorization")==nil,"anthropic header")
            let reply=try await ModelTransport.run(anthropic,secret:sample,task:"test")
            try require(reply["text"] as? String=="ok","anthropic blocks")
            let p=ModelProfile(provider:"custom",base:local,model:"test",auth:"session")
            let items=try await ModelTransport.run(p,secret:sample,task:"models")
            try require(items["models"] as? [String]==["demo","sample"],"list deduplication")
            let list=try await ModelTransport.run(p,secret:sample,task:"rewrite",input:["system":"sys","user":"only this"])
            try require(list["text"] as? String=="response","compatible endpoint")
            for (name,part) in [("redirect","重定向"),("fail","密钥无效"),("402","额度不足"),("429","服务限额"),("timeout","截断"),("noresult","正文"),("reflect","密钥"),("notjson","JSON")] {
                let custom=ModelProfile(provider:"custom",base:local,model:name,auth:"session")
                do{
                    _=try await ModelTransport.run(custom,secret:sample,task:"test")
                    throw AppIssue("unexpected response")
                }catch{
                    try require(error.localizedDescription.contains(part) && !error.localizedDescription.contains(sample) && !error.localizedDescription.contains("离线"),"handled "+name)
                }
            }
            let center=ModelCenter()
            try require(center.current.provider=="unconfigured","fresh install requires setup")
            try reject{try center.save(ModelProfile.offline.publicValue)}
            var save=p.publicValue;save["secret"]=sample
            try center.save(save)
            let bytes=try Data(contentsOf:ModelCenter.file)
            try require(!String(decoding:bytes,as:UTF8.self).contains(sample),"profile contains no key")
            let publicSettings=try jsonText(center.settings)
            try require(!publicSettings.contains(sample),"public settings contain no key")
            try require(center.current.provider=="custom" && ModelCenter().current.provider=="unconfigured","session resets on exit")
            let moved=ModelProfile(provider:"custom",base:local+"/other",model:"test",auth:"session")
            try reject{_=try center.validateManual(moved,"")}
            try center.forget("custom");try require(center.current.provider=="unconfigured","forget")
            print("TRANSPORT_OK",count)
        }catch{print("FAILED",error.localizedDescription);exit(1)}
    }
}
