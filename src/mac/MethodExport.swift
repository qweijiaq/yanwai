import Foundation

enum MethodExport {
    // Only allow-listed method fields. No agent folders, credentials, prompt
    // history or external sharing. A large library gets restorable parts.
    static func backup(_ rows:[Obj],isolated:Bool)throws->URL{
        let fm=FileManager.default
        guard !rows.isEmpty,let parent=isolated ? Paths.home.appendingPathComponent("Exports",isDirectory:true):fm.urls(for:.downloadsDirectory,in:.userDomainMask).first
        else{throw AppIssue("未找到下载目录或可备份的方法")}
        let fmt=DateFormatter();fmt.locale=Locale(identifier:"en_US_POSIX");fmt.dateFormat="yyyyMMdd-HHmmss"
        let folder=parent.appendingPathComponent("言外方法-"+fmt.string(from:Date())+"-"+String(UUID().uuidString.prefix(6)),isDirectory:true)
        try fm.createDirectory(at:parent,withIntermediateDirectories:true)
        try fm.createDirectory(at:folder,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
        var parts=[[Obj]](),chunk=[Obj](),bytes=0
        do{
            for row in rows{
                let size=try jsonData(row).count+1
                if chunk.count>=500 || bytes+size>1_900_000{parts.append(chunk);chunk=[];bytes=0}
                chunk.append(row);bytes+=size
            }
            if !chunk.isEmpty{parts.append(chunk)}
            for (i,methods) in parts.enumerated(){
                let payload:Obj=["format":"yanwai-methods","version":1,"methods":methods]
                let file=folder.appendingPathComponent("methods-\(i+1).json")
                try jsonData(payload).write(to:file,options:.withoutOverwriting)
                try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:file.path)
            }
            return folder
        }catch{
            try? fm.removeItem(at:folder)
            throw AppIssue("无法写入下载目录，未生成备份")
        }
    }
    // Only an explicit user click can create a standalone directory. No agent installation or code execution.
    static func write(_ slug:String,_ markdown:String,isolated:Bool)throws->URL{
        guard slug.utf8.count<=64,slug.range(of:"^[a-z0-9]+(?:-[a-z0-9]+)*$",options:.regularExpression) != nil,
              !slug.contains("\n"),!slug.contains("\r"),markdown.hasPrefix("---\nname: "+slug+"\ndescription: "),
              markdown.contains("\n---\n\n# "),markdown.utf8.count<90000 else{throw AppIssue("请检查 Skill 名称与格式")}
        let fm=FileManager.default
        let parent:URL
        if isolated{parent=Paths.home.appendingPathComponent("Exports",isDirectory:true)}
        else{
            guard let downloads=fm.urls(for:.downloadsDirectory,in:.userDomainMask).first else{throw AppIssue("未找到下载目录，可以复制 Markdown")}
            parent=downloads
        }
        try fm.createDirectory(at:parent,withIntermediateDirectories:true)
        let fmt=DateFormatter();fmt.locale=Locale(identifier:"en_US_POSIX");fmt.dateFormat="yyyyMMdd-HHmmss"
        let folder=parent.appendingPathComponent("言外-"+fmt.string(from:Date())+"-"+String(UUID().uuidString.prefix(5)),isDirectory:true)
        let destination=folder.appendingPathComponent(slug,isDirectory:true)
        let file=destination.appendingPathComponent("SKILL.md",isDirectory:false)
        do{
            try fm.createDirectory(at:folder,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
            try fm.createDirectory(at:destination,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
            try Data(markdown.utf8).write(to:file,options:.withoutOverwriting)
            try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:file.path)
            return file
        }catch{throw AppIssue("无法写入下载目录。可先复制 Markdown，再手动保存。")}
    }
}
