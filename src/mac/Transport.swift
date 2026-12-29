import Foundation

private final class NoRedirect:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping @Sendable (URLRequest?)->Void){completionHandler(nil)}
}
enum ModelTransport {
    private static let sessionID=UUID().uuidString
    private static let transport:URLSession = {
        let c=URLSessionConfiguration.ephemeral
        c.urlCache=nil;c.httpCookieStorage=nil;c.urlCredentialStorage=nil
        c.httpShouldSetCookies=false;c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.timeoutIntervalForResource=84
        c.timeoutIntervalForRequest=58
        return URLSession(configuration:c,delegate:NoRedirect(),delegateQueue:nil)
    }()
    static func make(_ p:ModelProfile,secret:String,task:String,input:Obj)throws->URLRequest{
        let listing=task=="models",anthropic=p.provider=="anthropic"
        let checked=try ModelProfile.from(p.publicValue,listing:listing)
        let suffix=listing ? "/models":(anthropic ? "/messages":"/chat/completions")
        guard checked.base==p.base,let endpoint=URL(string:checked.base+suffix),p.provider != "bundled" else{throw AppIssue("请检查基础地址")}
        if p.auth=="opencode" && endpoint.absoluteString != ModelProfile.goURL+suffix {throw AppIssue("请使用官方 Go 地址")}
        var r=URLRequest(url:endpoint,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:listing ? 16:58)
        r.setValue("Yanwai/3.1.0 (macOS)",forHTTPHeaderField:"User-Agent")
        r.setValue("application/json",forHTTPHeaderField:"Accept")
        if !secret.isEmpty {
            let key=try ModelProfile.validateKey(secret)
            if anthropic{r.setValue(key,forHTTPHeaderField:"x-api-key")}
            else{r.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")}
        }else if p.auth != "none" && !(listing && p.provider=="opencode-go" && p.base==ModelProfile.goURL){
            throw AppIssue("请填写 API Key")
        }
        if anthropic{r.setValue("2023-06-01",forHTTPHeaderField:"anthropic-version")}
        if p.provider=="opencode" || p.provider=="opencode-go"{r.setValue(sessionID,forHTTPHeaderField:"x-opencode-session")}
        if p.provider=="opendesign" {
            r.setValue("https://open-design.ai",forHTTPHeaderField:"HTTP-Referer")
            r.setValue("PotetoPrompt",forHTTPHeaderField:"X-Title")
        }
        if listing{r.httpMethod="GET";return r}
        let test=task=="test"
        guard test || task=="rewrite" else{throw AppIssue("请求方式无效")}
        let system=test ? "请只回复一个大写单词 OK。":input["system"] as? String ?? ""
        let user=test ? "连接测试":input["user"] as? String ?? ""
        guard !system.isEmpty,system.utf8.count<26000,!user.isEmpty,user.utf16.count<=23000 else {throw AppIssue("请检查输入的长度")}
        var body:Obj=["model":p.model,"stream":false]
        let message=["role":"user","content":user]
        if anthropic {
            body["system"]=system;body["messages"]=[message];body["max_tokens"]=test ? 160:1500
        }else{
            body["messages"]=[["role":"system","content":system],message]
            if p.provider=="openai" {body["max_completion_tokens"]=test ? 512:2200}
            else{body["max_tokens"]=test ? 256:1600}
            if ["deepseek","opencode","opencode-go"].contains(p.provider) && p.model.lowercased().contains("deepseek"){
                // Only the default Go profile uses adaptive reasoning. The local
                // routing hint never becomes a field in the service request.
                let reason = task=="rewrite" && p.provider=="opencode-go" && p.base==ModelProfile.goURL && p.model==ModelProfile.goModel && input["quick"] as? Bool != true
                body["thinking"]=["type":reason ? "enabled":"disabled"]
                if reason {body["max_tokens"]=4096}
                else if p.provider=="opencode-go"{body["temperature"]=0.35}
            }
        }
        r.httpMethod="POST";r.setValue("application/json",forHTTPHeaderField:"Content-Type")
        r.httpBody=try jsonData(body)
        return r
    }
    static func parse(_ p:ModelProfile,data:Data,task:String)throws->Obj{
        guard let json=try? dictionary(data) else{throw AppIssue("服务返回的不是 JSON，请核对 API 地址")}
        if task=="models"{
            guard let items=(json["data"] ?? json["models"]) as? [Obj] else{throw AppIssue("未找到模型列表，可以直接填写模型 ID")}
            var result:[String]=[],seen=Set<String>()
            for item in items{
                if let id=(item["id"] ?? item["name"]) as? String,!id.isEmpty,id.utf8.count<=256,
                   id.rangeOfCharacter(from:.controlCharacters)==nil,seen.insert(id).inserted{
                    result.append(id)
                }
                if result.count==500{break}
            }
            guard !result.isEmpty else{throw AppIssue("列表为空，可以直接填写模型 ID")}
            return ["models":result]
        }
        let first=(json["choices"] as? [Obj])?.first
        if first?["finish_reason"] as? String=="length" || json["stop_reason"] as? String=="max_tokens"{
            throw AppIssue("模型回复被截断，请切换到更快的非思考模型或稍后再试")
        }
        let content=p.provider=="anthropic" ? json["content"]:(first?["message"] as? Obj)?["content"]
        let pieces=(content as? [Obj])?.compactMap {piece->String? in
            if let type=piece["type"] as? String,!["text","output_text"].contains(type){return nil}
            return piece["text"] as? String
        }.joined(separator:"\n")
        let value=(content as? String ?? pieces ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        guard !value.isEmpty else{
            if p.provider=="opencode-go",p.model==ModelProfile.goModel,task=="rewrite"{
                throw AppIssue("模型没有返回正文，原话已保留。可以重试或切换模型。")
            }
            throw AppIssue("服务未返回有效正文，请检查模型和接口类型")
        }
        guard value.utf8.count<48000 else{throw AppIssue("模型正文过长，原话已保留。请减少输入或切换模型。")}
        var engine=p.model
        if let name=json["model"] as? String, !name.isEmpty,name.utf8.count<200,name.rangeOfCharacter(from:.controlCharacters)==nil {engine=name}
        return ["model":engine,"text":value,"requested":p.model,"provider":p.provider]
    }
    static func run(_ p:ModelProfile,secret:String,task:String,input:Obj=[:])async throws->Obj{
        let r=try make(p,secret:secret,task:task,input:input)
        try Task.checkCancellation()
        do{
            let (bytes,response)=try await transport.bytes(for:r)
            guard let http=response as? HTTPURLResponse else{throw AppIssue("服务没有返回有效响应")}
            switch http.statusCode{
            case 200...299:break
            case 300...399:throw AppIssue("已阻止接口重定向，请填写最终的基础地址")
            case 401: throw AppIssue("登录已过期或密钥无效，请检查连接方式")
            case 402: throw AppIssue("服务商额度不足，请检查套餐或切换服务商")
            case 403: throw AppIssue("当前账户无权访问这个模型，请检查服务权限")
            case 404: throw AppIssue("找不到接口或模型，请检查基础地址和模型 ID")
            case 429: throw AppIssue("达到服务限额，请稍后再试或切换服务商")
            case 500...599:throw AppIssue("服务暂不可用，请稍后再试（\(http.statusCode)）")
            default:throw AppIssue("请求被拒绝（\(http.statusCode)），请检查模型与地址")
            }
            let limit=task=="models" ? 3*1024*1024:1024*1024
            guard response.expectedContentLength<=limit else{throw AppIssue("服务返回内容过大")}
            var data=Data()
            for try await b in bytes{
                if data.count>=limit{throw AppIssue("回复超出大小限制")}
                if (data.count & 8191)==0{try Task.checkCancellation()}
                data.append(b)
            }
            try Task.checkCancellation()
            // Do not surface response headers, arbitrary server errors, or reflected API credentials.
            if secret.utf8.count>=8 && data.range(of:Data(secret.utf8)) != nil{throw AppIssue("服务意外返回了密钥，已停止处理")}
            return try parse(p,data:data,task:task)
        }catch let e as AppIssue {throw e}
        catch let e as URLError where e.code == .timedOut{throw AppIssue("服务响应超时，原话已保留")}
        catch let e as URLError where [.serverCertificateUntrusted,.serverCertificateHasBadDate,.secureConnectionFailed].contains(e.code){throw AppIssue("无法验证服务的 HTTPS 证书")}
        catch let e as URLError where e.code == .cancelled{throw AppIssue("已停止请求")}
        catch is CancellationError{throw AppIssue("已停止请求")}
        catch{throw AppIssue("连接失败，请检查网络和基础地址")}
    }
}
