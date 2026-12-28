import AVFoundation
import Speech

/// Only listens while the waveform button is active. No recordings on disk.
final class Dictation {
    var update:((String,String)->Void)?
    private var active=false
    private var generation=0
    private var hasTap=false
    private var engine:AVAudioEngine?
    private var request:SFSpeechAudioBufferRecognitionRequest?
    private var task:SFSpeechRecognitionTask?
    private var recognizer:SFSpeechRecognizer?
    private var finalText=""
    private var timer:Timer?
    private func notify(_ state:String,_ text:String=""){ update?(state,text) }
    func toggle(){
        if active {finish();return}
        active=true;generation+=1
        let id=generation
        notify("waiting")
        AVCaptureDevice.requestAccess(for:.audio){ [weak self] ok in
            DispatchQueue.main.async{
                guard let self=self,self.generation==id,self.active else{return}
                guard ok else{self.fail("未获得麦克风权限，仍可键盘输入");return}
                SFSpeechRecognizer.requestAuthorization{ [weak self] auth in
                    DispatchQueue.main.async{
                        guard let self=self,self.generation==id,self.active else{return}
                        guard auth == .authorized else{self.fail("未获得语音识别权限，仍可键盘输入");return}
                        self.begin(id)
                    }
                }
            }
        }
    }
    private func begin(_ id:Int){
        guard let r=SFSpeechRecognizer(locale:Locale(identifier:"zh-CN")), r.isAvailable,r.supportsOnDeviceRecognition else{
            fail("本机暂无中文离线听写，可使用键盘输入");return
        }
        let session=AVAudioEngine(), req=SFSpeechAudioBufferRecognitionRequest()
        req.requiresOnDeviceRecognition=true;req.shouldReportPartialResults=true
        let node=session.inputNode,format=node.outputFormat(forBus:0)
        guard format.sampleRate>0 && format.channelCount>0 else {fail("没有可用的麦克风");return}
        self.engine=session;request=req;recognizer=r;finalText=""
        node.installTap(onBus:0,bufferSize:1024,format:format){ buffer,_ in req.append(buffer) }
        hasTap=true
        session.prepare()
        do{try session.start()}catch{fail("麦克风启动失败，请再试一次");return}
        notify("recording")
        task=r.recognitionTask(with:req){[weak self] result,error in
            DispatchQueue.main.async {
                guard let self=self, self.active,self.generation==id else{return}
                if let result=result{
                    self.finalText=result.bestTranscription.formattedString
                    self.notify("text",self.finalText)
                    if result.isFinal{self.finish();return}
                }
                if error != nil{
                    if self.finalText.isEmpty{self.fail("没有听清，请再试一次")}else{self.finish()}
                }
            }
        }
        timer=Timer.scheduledTimer(withTimeInterval:55,repeats:false){[weak self] _ in self?.finish()}
    }
    private func fail(_ s:String){clean();notify("error",s)}
    func finish(){
        guard active else{return}
        let text=finalText
        clean();notify("done",text)
    }
    private func clean(){
        active=false;generation+=1;timer?.invalidate();timer=nil
        engine?.stop()
        if hasTap{engine?.inputNode.removeTap(onBus:0);hasTap=false}
        request?.endAudio();task?.cancel()
        engine=nil; request=nil;task=nil;recognizer=nil;finalText=""
    }
    deinit{clean()}
}
