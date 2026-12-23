import Cocoa
import CryptoKit

struct UpdateEnvelope: Decodable {let payload: Data; let signature: Data}
struct WebRelease: Decodable {
    let version: String
    let minimumBuild: Int
    let files: [String:String]
}
enum UpdateFailure: Error {case invalid, download}
final class Updater {
    let fm = FileManager.default
    let data = FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("WeixinReader")
    var base:URL {data.appendingPathComponent("Updates")}
    var appVersion:String {Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.1.0"}
    var build:Int {Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "4") ?? 4}
    var installed:String
    let releaseURL=URL(string:"https://github.com/h5517538/weixin-reader/releases/latest")!
    var busy=false
    var reload:(()->Void)?
    init(){installed=Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.1.0"}
    func decode(_ raw:Data)throws->WebRelease {
        guard raw.count<4_000_000 else {throw UpdateFailure.invalid}
        let env=try JSONDecoder().decode(UpdateEnvelope.self,from:raw)
        let publicKey=try Curve25519.Signing.PublicKey(rawRepresentation:Data(base64Encoded:"2GcG1aZ9YXXUS3SbVH2Hd4wUx/uc5FzKFNUoQO0PhKQ=")!)
        guard publicKey.isValidSignature(env.signature,for:env.payload) else {throw UpdateFailure.invalid}
        let release=try JSONDecoder().decode(WebRelease.self,from:env.payload)
        guard release.version.range(of:"^[0-9]+[.][0-9]+[.][0-9]+$",options:.regularExpression) != nil,
              release.files["index.html"]?.contains("薇信 · 私人阅读室") == true,
              release.files["chat.js"] != nil,
              release.files.keys.allSatisfy({$0.range(of:"^[a-zA-Z0-9_-]+[.](css|js|html|svg)$",options:.regularExpression) != nil}) else {throw UpdateFailure.invalid}
        return release
    }
    func newer(_ version:String)->Bool {version.compare(installed,options:.numeric) == .orderedDescending}
    func activate(_ release:WebRelease,raw:Data)throws {
        guard release.minimumBuild<=build,newer(release.version) else {throw UpdateFailure.invalid}
        try fm.createDirectory(at:base,withIntermediateDirectories:true)
        let work=base.appendingPathComponent(UUID().uuidString)
        let active=base.appendingPathComponent("active")
        defer {try? fm.removeItem(at:work)}
        try fm.copyItem(at:Bundle.main.resourceURL!.appendingPathComponent("web"),to:work)
        for (name,content) in release.files {try Data(content.utf8).write(to:work.appendingPathComponent(name),options:.atomic)}
        try raw.write(to:base.appendingPathComponent("installed.json"),options:.atomic)
        if fm.fileExists(atPath:active.path){
            _ = try fm.replaceItemAt(active,withItemAt:work)
        } else {try fm.moveItem(at:work,to:active)}
        installed=release.version
    }
    func prepare(){
        do {
            let raw=try Data(contentsOf:base.appendingPathComponent("installed.json"))
            try activate(decode(raw),raw:raw)
        } catch {try? fm.removeItem(at:base.appendingPathComponent("active"))}
    }
    func message(_ title:String,_ body:String,_ action:String?=nil)->Bool{
        let alert=NSAlert();alert.messageText=title;alert.informativeText=body
        alert.addButton(withTitle:action ?? "好")
        if action != nil {alert.addButton(withTitle:"稍后")}
        return alert.runModal() == .alertFirstButtonReturn
    }
    func check(manual:Bool){
        if busy {if manual {_ = message("正在检查更新","请稍候。")};return}
        busy=true
        var request=URLRequest(url:releaseURL.appendingPathComponent("download/reader-update.json"),cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:25)
        request.setValue("WeixinReader/"+appVersion,forHTTPHeaderField:"User-Agent")
        URLSession.shared.dataTask(with:request){bytes,response,_ in
            DispatchQueue.main.async {
                defer {self.busy=false}
                do {
                    guard let raw=bytes,(response as? HTTPURLResponse)?.statusCode==200 else {throw UpdateFailure.download}
                    let next=try self.decode(raw)
                    guard self.newer(next.version) else {
                        if manual {_ = self.message("已是最新版本","薇信 "+self.appVersion+" · 界面 "+self.installed)}
                        return
                    }
                    if next.minimumBuild>self.build {
                        if self.message("发现新版薇信 "+next.version,"此版本需要安装新版桌面程序。","打开下载页"){NSWorkspace.shared.open(self.releaseURL)}
                    } else if self.message("发现界面更新 "+next.version,"签名验证通过。更新后将刷新阅读界面，书架和缓存会保留。","立即更新"){
                        try self.activate(next,raw:raw)
                        self.reload?()
                    }
                } catch {
                    if manual {_ = self.message("无法完成更新","请检查网络或稍后重试。未通过签名校验的更新不会安装。")}
                }
            }
        }.resume()
    }
}
