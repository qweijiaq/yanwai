#if LEGACY_INFERENCE
import Foundation

/// The helper is isolated from the app and exits as soon as the answer is ready.
/// Termination and the deadline are both enforced even when the panel is hidden.
final class Inference {
    private let queue=DispatchQueue(label:"local.poteto.inference",qos:.userInitiated)
    private var child:Process?
    private var serial=0
    private var reply: ((Result<String,Error>)->Void)?
    private var deadline:DispatchWorkItem?
    static let weights = Paths.resources.appendingPathComponent("Poteto.gguf")
    static let executable = Paths.bin.appendingPathComponent("PotetoInfer")
    func start(prompt:String,variant:Int,complete:@escaping(Result<String,Error>)->Void) {
        guard prompt.utf8.count<90000, !prompt.isEmpty else{complete(.failure(AppIssue("内容过长，请分成两句")));return}
        cancel()
        serial+=1
        let id=serial
        let process=Process(), input=Pipe(), output=Pipe()
        process.executableURL=Self.executable
        let seed = variant>0 ? UInt32.random(in:1..<UInt32.max):34
        process.arguments=[Self.weights.path,String(seed),variant>0 ? "0.57":"0.21"]
        process.standardInput=input
        process.standardOutput=output
        process.standardError=FileHandle.nullDevice
        do {try process.run()} catch {complete(.failure(AppIssue("本地模型未启动")));return}
        self.child=process; self.reply=complete
        let timeout=DispatchWorkItem{ [weak self] in
            guard let self=self,self.serial==id,self.child != nil else{return}
            self.stop(with:AppIssue("本地模型超时，请重试"))
        }
        deadline=timeout
        DispatchQueue.main.asyncAfter(deadline:.now()+60,execute:timeout)
        queue.async { [weak self] in
            try? input.fileHandleForWriting.write(contentsOf:Data(prompt.utf8))
            try? input.fileHandleForWriting.close()
            let data=output.fileHandleForReading.readDataToEndOfFile()
            process.waitUntilExit()
            let value=String(decoding:data,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            let success=process.terminationStatus==0 && !value.isEmpty
            DispatchQueue.main.async {
                guard let self=self, self.serial==id, self.child === process else{return}
                self.deadline?.cancel();self.deadline=nil;self.child=nil
                let cb=self.reply; self.reply=nil
                cb?(success ? .success(value):.failure(AppIssue("本地模型这次没有返回结果")))
            }
        }
    }
    private func stop(with error:Error) {
        deadline?.cancel();deadline=nil
        if let p=child,p.isRunning {p.terminate()}
        child=nil;serial+=1
        let cb=reply;reply=nil
        cb?(.failure(error))
    }
    func cancel(){stop(with:AppIssue("已停止生成"))}
}

#endif
