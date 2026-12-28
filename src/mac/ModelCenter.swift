import Foundation

/// Only the selected provider, URL, model and auth method go to the profile file.
/// No provider is selected implicitly when there is no usable saved profile.
@MainActor final class ModelCenter{
    #if LEGACY_INFERENCE
    static let serviceOnly=false
    #else
    static let serviceOnly=true
    #endif
    static var initial:ModelProfile {
        serviceOnly ? ModelProfile(provider:"unconfigured",base:"",model:"连接模型",auth:"none") : .offline
    }
    struct State:Codable {
        var current:String=""
        var recent:String="opencode-go"
        var profiles:[String:ModelProfile]=[:]
    }
    static var file:URL{Paths.home.appendingPathComponent("models.json")}
    private var state=State()
    private var temporary=[String:String]()
    private var job:Task<Void,Never>?
    private var taskID=0
    var notice:String?
    init(){
        guard FileManager.default.fileExists(atPath:Self.file.path) else{return}
        do{
            var load=try JSONDecoder().decode(State.self,from:Data(contentsOf:Self.file))
            for (key,profile) in load.profiles{
                let check=try ModelProfile.from(profile.publicValue)
                guard key==check.provider,check.base==profile.base else{throw AppIssue("无效的模型设置")}
            }
            if let p=load.profiles[load.current],p.auth=="session"{
                load.current=Self.initial.provider
                notice="临时密钥已清除，请重新连接模型"
            }
            state=load
        }catch{notice="无法读取模型偏好，请重新设置"}
    }
    var current:ModelProfile{state.profiles[state.current] ?? Self.initial}
    var settings:Obj{
        var profiles=[String:Obj]()
        for (id,p) in state.profiles{
            var item=p.publicValue
            item["available"]=p.auth != "session" || temporary[p.account] != nil
            profiles[id]=item
        }
        return ["serviceOnly":Self.serviceOnly,"active":current.publicValue,"recent":state.recent,"profiles":profiles,
                "catalog":ModelProfile.presets,"canConnect":GoAccess.executable != nil]
    }
    private func write(_ next:State)throws{
        let url=Self.file
        do{
            try FileManager.default.createDirectory(at:url.deletingLastPathComponent(),withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            let e=JSONEncoder();e.outputFormatting=[.sortedKeys,.withoutEscapingSlashes]
            try e.encode(next).write(to:url,options:.atomic)
            try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:url.path)
        }catch{throw AppIssue("无法保存模型偏好，请检查本机可用空间")}
        state=next
    }
    // A custom endpoint can never borrow a key from the provider's previous endpoint.
    func validateManual(_ p:ModelProfile,_ supplied:String)throws->String?{
        guard p.auth=="session" || p.auth=="keychain" else{return nil}
        if !supplied.isEmpty{return try ModelProfile.validateKey(supplied)}
        guard let previous=state.profiles[p.provider],previous.account==p.account,previous.auth==p.auth else{
            throw AppIssue("地址或连接方式已改变，请重新填写 API Key")
        }
        if p.auth=="session" && temporary[p.account]==nil {throw AppIssue("请重新填写本次使用的 API Key")}
        return nil
    }
    func save(_ obj:Obj)throws{
        let p=try ModelProfile.from(obj)
        guard !Self.serviceOnly || p.provider != "bundled" else{throw AppIssue("请连接模型服务")}
        var next=state
        next.current=p.provider
        if p.provider != "bundled" {
            if p.auth=="opencode" && GoAccess.executable==nil{throw AppIssue("本机还没安装 OpenCode，可改填 API Key")}
            let supplied=try validateManual(p,obj["secret"] as? String ?? "")
            if let supplied=supplied{
                if p.auth=="keychain"{try ModelKeychain.set(p,supplied)}
                else{temporary[p.account]=supplied}
            }
            let previous=state.profiles[p.provider]
            next.profiles[p.provider]=p;next.recent=p.provider
            if let previous=previous,previous.account != p.account || previous.auth != p.auth{
                if previous.auth=="keychain"{try ModelKeychain.clear(previous)}
                if previous.auth=="session"{temporary.removeValue(forKey:previous.account)}
            }
        }
        try write(next);notice=nil
    }
    func forget(_ id:String)throws{
        guard let p=state.profiles[id] else{return}
        if p.auth=="keychain"{try ModelKeychain.clear(p)}
        temporary.removeValue(forKey:p.account)
        var next=state
        next.profiles.removeValue(forKey:id)
        if state.current==id{next.current=Self.initial.provider}
        try write(next)
    }
    func cancel(){
        taskID+=1
        job?.cancel();job=nil
    }
    /// No web-supplied URL or key can override the stored provider for a real rewrite.
    func request(_ command:String,info:Obj,complete:@escaping(Any?,String?)->Void){
        do{
            let listing=command=="models"
            let obj=info["profile"] as? Obj ?? [:]
            let p=try command=="rewrite" ? current:ModelProfile.from(obj,listing:listing)
            guard p.provider != "bundled",p.provider != "unconfigured" else{throw AppIssue("请选择在线服务或本机接口")}
            if command=="rewrite"{
                guard p.provider==info["expectedProvider"] as? String,p.model==info["expectedModel"] as? String else{throw AppIssue("模型选择已变化，请重试")}
            }
            let publicGoList=listing && p.provider=="opencode-go" && p.base==ModelProfile.goURL
            let raw=command=="rewrite" ? "":obj["secret"] as? String ?? ""
            let key=publicGoList ? nil:try validateManual(p,raw)
            let session=temporary[p.account]
            let data:Obj=command=="rewrite" ? (info["input"] as? Obj ?? [:]):[:]
            cancel()
            let startID=taskID
            job=Task.detached(priority:.userInitiated){[weak self] in
                do{
                    var secret=""
                    if !publicGoList{
                        switch p.auth {
                        case "opencode": secret=try GoAccess.key(for:p)
                        case "keychain": secret=try key ?? ModelKeychain.get(p)
                        case "session": secret=key ?? session ?? ""
                        default:break
                        }
                    }
                    try Task.checkCancellation()
                    let result=try await ModelTransport.run(p,secret:secret,task:command,input:data)
                    DispatchQueue.main.async{[weak self] in
                        guard self?.taskID==startID else{complete(nil,"已停止请求");return}
                        self?.job=nil;complete(result,nil)
                    }
                }catch{
                    let message=(error as? AppIssue)?.detail ?? "已停止请求"
                    DispatchQueue.main.async{[weak self] in
                        if self?.taskID==startID{self?.job=nil}
                        complete(nil,message)
                    }
                }
            }
        }catch{complete(nil,error.localizedDescription)}
    }
}
