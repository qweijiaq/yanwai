import Foundation
import Security

struct ModelProfile: Codable {
    let provider:String
    let base:String
    let model:String
    let auth:String
    var publicValue:Obj {["provider":provider,"base":base,"model":model,"auth":auth]}
    var account:String {provider+"|"+base}
    static let offline=ModelProfile(provider:"bundled",base:"",model:"Qwen3.5-4B · Q4_K_M",auth:"none")
    static let goURL="https://opencode.ai/inference/go/openai/v1"
    static let goModel="deepseek-v4.1-flash"
    static let openCode=ModelProfile(provider:"opencode-go",base:goURL,model:goModel,auth:"opencode")
    static let presets:[Obj]=[
        option("opencode-go","OpenCode Go",goURL,[goModel,"deepseek-v4-pro","deepseek-v4.1-flash-fast","kimi-k3.1-pro"]),
        option("deepseek","DeepSeek","https://api.deepseek.com",["deepseek-flash","deepseek-v4.1-flash","deepseek-v4-pro"]),
        option("zhipu","智谱 GLM","https://open.bigmodel.cn/api/paas/v4",["glm-5.3","glm-4.6v","glm-4-plus"]),
        option("alibaba","阿里云百炼","https://dashscope.aliyuncs.com/compatible-mode/v1",["qwen3.8-max","qwen3.7-plus","qwen-max","qwen-plus"]),
        option("moonshot","Moonshot Kimi","https://api.moonshot.cn/v1",["kimi-k3","kimi-k3.1-pro","moonshot-v1-128k"]),
        option("anthropic","Anthropic Claude","https://api.anthropic.com/v1",["claude-sonnet-5","claude-opus-5","claude-haiku-5"]),
        option("openai","OpenAI","https://api.openai.com/v1",["gpt-5.6-sol","gpt-4o-mini","gpt-4o"]),
        option("openrouter","OpenRouter","https://openrouter.ai/api/v1",["anthropic/claude-sonnet-5","deepseek/deepseek-chat","openai/gpt-4o"]),
        option("opencode","OpenCode Console","https://opencode.ai/inference/openai/v1",["qwen3.8-flash","deepseek-v4.1-flash","claude-opus-4-6"]),
        option("opendesign","OpenDesign","https://amr-link.open-design.ai/v1",["deepseek-v4-flash","deepseek-v4.1-flash","glm-5.3-flash","kimi-k2.7-code"]),
        option("ollama","本机 Ollama","http://localhost:11434/v1",["qwen3:8b","llama3.1","llava"]),
        option("lmstudio","本机 LM Studio","http://localhost:1234/v1",["local-model"]),
        option("custom","自定义兼容服务","",[])
    ]
    static func option(_ id:String,_ title:String,_ base:String,_ models:[String])->Obj{
        ["id":id,"name":title,"base":base,"models":models]
    }
    static func isLoopback(_ host:String)->Bool{
        ["localhost","127.0.0.1","[::1]","::1"].contains(host.lowercased())
    }
    static func from(_ payload:Obj,listing:Bool=false)throws->Self{
        guard let id=payload["provider"] as? String else{throw AppIssue("请选择服务商")}
        if id==offline.provider{return offline}
        guard presets.contains(where:{$0["id"] as? String==id}) else{throw AppIssue("不认识这个服务商")}
        var base=(payload["base"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        while base.last=="/"{base.removeLast()}
        for suffix in ["/chat/completions","/messages","/models"] where base.hasSuffix(suffix) {base.removeLast(suffix.count)}
        if id=="anthropic" && !base.hasSuffix("/v1"){base += "/v1"}
        guard !base.contains("\\"),!base.contains(" "),base.count<=520,
              let parts=URLComponents(string:base),let host=parts.host,!host.isEmpty,
              parts.user==nil,parts.password==nil,parts.query==nil,parts.fragment==nil,parts.url != nil,
              parts.scheme=="https" || (parts.scheme=="http" && isLoopback(host)) else{
            throw AppIssue("请用 HTTPS 基础地址，只有本机服务可用 HTTP。地址中不要放密钥或参数")
        }
        if ["ollama","lmstudio"].contains(id) && !isLoopback(host){throw AppIssue("本机服务只允许连接本机，其他地址请选择自定义服务")}
        let model=(payload["model"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        guard (listing || !model.isEmpty),model.utf8.count<=256,model.rangeOfCharacter(from:.controlCharacters)==nil, !model.hasPrefix("sk-") else{throw AppIssue("请填写正确的模型 ID")}
        let auth=(payload["auth"] as? String ?? "none")
        guard ["none","keychain","session","opencode"].contains(auth) else{throw AppIssue("请选择连接方式")}
        if auth=="opencode" && (id != "opencode-go" || base != goURL) {throw AppIssue("本机 OpenCode 的连接只能用于官方 Go 地址")}
        if auth=="none" && !isLoopback(host) && !listing{throw AppIssue("请填写 API Key 或选择本机 OpenCode")}
        return ModelProfile(provider:id,base:base,model:model,auth:auth)
    }
    static func validateKey(_ key:String)throws->String{
        let secret=key.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !secret.isEmpty, secret.utf8.count<=4096,secret.utf8.allSatisfy({$0>32 && $0<127}) else{throw AppIssue("请检查 API Key 是否完整，不能包含空格或换行")}
        return secret
    }
}

/// The only bridge to OpenCode. No key is stored, logged, passed on argv or exposed to the web view.
enum GoAccess {
    static var executable:URL?{
        let fm=FileManager.default
        let files=[fm.homeDirectoryForCurrentUser.appendingPathComponent(".opencode/bin/opencode").path,
                   "/opt/homebrew/bin/opencode","/usr/local/bin/opencode"]
        return files.first(where:{fm.isExecutableFile(atPath:$0)}).map{URL(fileURLWithPath:$0)}
    }
    static func key(for profile:ModelProfile)throws->String{
        guard profile.auth=="opencode",profile.provider=="opencode-go",profile.base==ModelProfile.goURL else{
            throw AppIssue("只能为 OpenCode Go 官方地址读取连接")
        }
        guard let url=executable else{throw AppIssue("没有找到本机 OpenCode，可改用 API Key")}
        let process=Process(),pipe=Pipe()
        process.executableURL=url
        process.arguments=["auth","export","opencode","--log-level","none"]
        process.currentDirectoryURL=FileManager.default.homeDirectoryForCurrentUser
        process.standardInput=FileHandle.nullDevice
        process.standardOutput=pipe
        process.standardError=FileHandle.nullDevice
        do{try process.run()}catch{throw AppIssue("无法读取 OpenCode 连接，请检查本机 OpenCode")}
        let stop=DispatchWorkItem{if process.isRunning{process.terminate()}}
        DispatchQueue.global().asyncAfter(deadline:.now()+12,execute:stop)
        defer{stop.cancel()}
        let data=pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        if process.terminationReason == .uncaughtSignal {throw AppIssue("读取本机 OpenCode 连接超时或中断，原话未发送。请重试或使用离线模型")}
        if process.terminationStatus != 0 {throw AppIssue("本机 OpenCode 暂未返回连接，原话未发送。请重试或使用离线模型")}
        guard data.count<1024*1024,
            let list=(try? JSONSerialization.jsonObject(with:data)) as? [Obj],
            let row=list.first(where:{$0["active"] as? Bool==true}),
            let value=row["value"] as? Obj,
            let key=value["key"] as? String else{throw AppIssue("未找到可用的 OpenCode 连接，请在 OpenCode 登录或改填 API Key")}
        return try ModelProfile.validateKey(key)
    }
}

/// This service is private to the app. Test runs use only session credentials.
enum ModelKeychain {
    static func query(_ profile:ModelProfile)->[CFString:Any]{
        [kSecClass:kSecClassGenericPassword,kSecAttrService:"local.poteto.prompt.model.v1",kSecAttrAccount:profile.account]
    }
    static func get(_ p:ModelProfile)throws->String{
        var q=query(p);q[kSecReturnData]=true;q[kSecMatchLimit]=kSecMatchLimitOne
        var result:CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary,&result)==errSecSuccess,
              let data=result as? Data,let key=String(data:data,encoding:.utf8)
        else {throw AppIssue("钥匙串中没有可读的密钥，请重新填写")}
        return try ModelProfile.validateKey(key)
    }
    static func set(_ p:ModelProfile,_ key:String)throws{
        let data=Data(key.utf8)
        var q=query(p)
        let code=SecItemUpdate(q as CFDictionary,[kSecValueData:data] as CFDictionary)
        if code==errSecSuccess{return}
        q[kSecValueData]=data;q[kSecAttrLabel]="言外 · "+p.provider
        guard code==errSecItemNotFound,SecItemAdd(q as CFDictionary,nil)==errSecSuccess else{throw AppIssue("无法保存到钥匙串，可关掉记住密钥再试")}
    }
    static func clear(_ p:ModelProfile)throws{
        let status=SecItemDelete(query(p) as CFDictionary)
        guard status==errSecSuccess || status==errSecItemNotFound else{throw AppIssue("未能移除钥匙串里的密钥")}
    }
}
