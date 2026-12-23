import Cocoa
import WebKit

final class ReaderWindow: NSWindow, WKScriptMessageHandler {
    weak var chatView: WKWebView?
    weak var siteLabel: NSTextField?
    var dragArea = NSRect.zero

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.webView === chatView, message.frameInfo.isMainFrame,
              let rect = message.body as? [Double], rect.count == 4 else { return }
        dragArea = NSRect(x:rect[0],y:rect[1],width:rect[2],height:rect[3])
    }

    func canDrag(_ point:NSPoint) -> Bool {
        guard let chat = chatView, !styleMask.contains(.fullScreen) else {return false}
        if chat.isHidden {
            guard let label = siteLabel else {return false}
            return label.bounds.contains(label.convert(point, from:nil))
        }
        let p = chat.convert(point, from:nil)
        let y = chat.isFlipped ? p.y : chat.bounds.height-p.y
        return dragArea.contains(NSPoint(x:p.x,y:y))
    }

    override func sendEvent(_ event:NSEvent) {
        if event.type == .leftMouseDown && canDrag(event.locationInWindow) {
            if event.clickCount == 2 { performZoom(nil) }
            else { performDrag(with:event) }
            return
        }
        super.sendEvent(event)
    }
}

class Reader: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    let updater=Updater()
    @objc func checkUpdate(){updater.check(manual:true)}
    let home = URL(string:CommandLine.arguments.contains("--smoke") ? "http://127.0.0.1:18765/" : "http://127.0.0.1:18763/")!
    let library = WKWebView(frame:.zero)
    let online = WKWebView(frame:.zero)
    let loading = NSStackView()
    let spinner = NSProgressIndicator()
    func showLoading(in view:NSView) {
        library.isHidden = true
        let icon = NSImageView()
        icon.image = NSApp.applicationIconImage
        icon.imageScaling = .scaleProportionallyUpOrDown
        icon.setAccessibilityElement(false)
        spinner.style = .spinning
        spinner.controlSize = .small
        spinner.sizeToFit()
        let text = NSTextField(labelWithString:"正在打开书架…")
        text.textColor = .secondaryLabelColor
        let status = NSStackView(views:[spinner,text])
        status.spacing = 8
        loading.orientation = .vertical
        loading.alignment = .centerX
        loading.spacing = 12
        loading.addArrangedSubview(icon)
        loading.addArrangedSubview(status)
        loading.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(loading)
        NSLayoutConstraint.activate([
            icon.widthAnchor.constraint(equalToConstant:76),
            icon.heightAnchor.constraint(equalToConstant:76),
            loading.centerXAnchor.constraint(equalTo:view.centerXAnchor),
            loading.centerYAnchor.constraint(equalTo:view.centerYAnchor,constant:12)
        ])
        spinner.startAnimation(nil)
    }
    let bar = NSStackView()
    let label = NSTextField(labelWithString:"")
    var window: ReaderWindow!
    var server: Process?
    var tries = 0
    var observations: [NSKeyValueObservation] = []
    func saveChapter() {
        guard !test, let url = online.url, let host = url.host,
              url.scheme == "https",
              (host == "t.shuqi.com" && url.path == "/reader/8954616") ||
              (host == "fanqienovel.com" && url.path.range(of:"^/reader/[0-9]+$",options:.regularExpression) != nil) ||
              (host == "wenxue.iqiyi.com" && url.path.range(of:"^/book/reader-[a-zA-Z0-9-]+[.]html$",options:.regularExpression) != nil)
        else {return}
        var clean = "https://" + host + url.path
        if host == "t.shuqi.com" {
            let items = URLComponents(url:url,resolvingAgainstBaseURL:false)?.queryItems ?? []
            guard let id = items.first(where:{$0.name == "forceChapterId"})?.value,
                  id.range(of:"^[0-9]+$",options:.regularExpression) != nil else {return}
            clean += "/?forceChapterId=" + id
        }
        let info = ["title":host == "t.shuqi.com" ? "星痕之门 · 书旗小说" : (online.title ?? host),"url":clean]
        if let data = try? JSONSerialization.data(withJSONObject:info),let json = String(data:data,encoding:.utf8) {
            library.evaluateJavaScript("rememberChapter("+json+")")
        }
    }
    let test = CommandLine.arguments.contains("--check")
    func button(_ name:String,_ action:Selector) -> NSButton {
        let b = NSButton(title:name,target:self,action:action)
        b.bezelStyle = .rounded
        return b
    }
    func applicationDidFinishLaunching(_ notification:Notification) {
        let menu = NSMenu()
        NSApp.mainMenu = menu
        for (title,items) in [("薇信",[("退出薇信","terminate:","q")]),("编辑",[("剪切","cut:","x"),("拷贝","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")])] {
            let sub = NSMenu(title:title)
            menu.addItem(withTitle:title,action:nil,keyEquivalent:"").submenu = sub
            for (t,a,k) in items { sub.addItem(withTitle:t, action:NSSelectorFromString(a),keyEquivalent:k) }
        }
        let updateItem = NSMenuItem(title:"检查更新…",action:#selector(checkUpdate),keyEquivalent:"")
        updateItem.target=self
        menu.items.first?.submenu?.insertItem(updateItem,at:0)
        updater.prepare()
        updater.reload = { [weak self] in self?.library.reloadFromOrigin() }
        if !test && !CommandLine.arguments.contains("--smoke") {
            DispatchQueue.main.asyncAfter(deadline:.now()+6){self.updater.check(manual:false)}
        }
        window = ReaderWindow(contentRect:NSMakeRect(0,0,1150,780),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.title = "薇信 · 私人阅读室"
        window.chatView = library
        window.siteLabel = label
        library.configuration.userContentController.add(window, name:"dragArea")
        window.isMovable = true
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(srgbRed: 32/255, green: 32/255, blue: 34/255, alpha: 1)
        library.underPageBackgroundColor = window.backgroundColor
        window.minSize = NSSize(width:680,height:500)
        window.center()
        let view = window.contentView!
        bar.orientation = .horizontal
        bar.spacing = 8
        label.lineBreakMode = .byTruncatingTail
        label.setContentCompressionResistancePriority(.defaultLow,for:.horizontal)
        for v in [button("‹ 返回薇信",#selector(closeSite)),button("后退",#selector(back)),button("前进",#selector(forwardPage)),button("刷新",#selector(refresh)),label,button("浏览器打开 ↗",#selector(external))] as [NSView] {bar.addArrangedSubview(v)}
        for v in [library,online,bar] as [NSView] {
            view.addSubview(v);v.translatesAutoresizingMaskIntoConstraints = false
            let pad:CGFloat = v === bar ? 12:0
            v.leadingAnchor.constraint(equalTo:view.leadingAnchor,constant:v === bar ? 84:0).isActive = true
            v.trailingAnchor.constraint(equalTo:view.trailingAnchor,constant:-pad).isActive = true
            v.topAnchor.constraint(equalTo:view.topAnchor,constant:v === online ? 46:0).isActive = true
            if v === bar {v.heightAnchor.constraint(equalToConstant:46).isActive = true}
            else {v.bottomAnchor.constraint(equalTo:view.bottomAnchor).isActive = true}
        }
        library.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15 SongjianDesktop/1"
        for web in [library,online] {web.navigationDelegate = self;web.uiDelegate = self}
        observations = [online.observe(\.title,options:[.new]) { [weak self] web,_ in
            self?.saveChapter()
            self?.label.stringValue = (web.url?.host ?? "") + "   ·   " + (web.title ?? "")
        }]
        bar.isHidden = true;online.isHidden = true
        showLoading(in:view)
        window.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)
        connect()
    }
    func connect(){
        var req = URLRequest(url:home,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:1)
        req.httpMethod = "GET"
        URLSession.shared.dataTask(with:req){ data,_,_ in
            DispatchQueue.main.async {
                if let data = data,String(decoding:data,as:UTF8.self).contains("薇信 · 私人阅读室"){
                    let useShuqi = self.test || CommandLine.arguments.contains("--star")
                    let start = self.home.absoluteString + "?v=send11" + (useShuqi ? "#shuqi" : "")
                    self.library.load(URLRequest(url:URL(string:start)!));return
                }
                if self.tries == 0 {
                    let root=Bundle.main.resourceURL!
                    let proc=Process()
                    proc.executableURL=Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("ReaderService")
                    proc.arguments=["--quiet"]
                    proc.environment=ProcessInfo.processInfo.environment.merging([
                      "WX_PORT":String(self.home.port!), "WX_RESOURCES":root.path, "WX_DATA":self.updater.data.path,
                      "WX_UPDATES":self.updater.base.path, "PATH":"/usr/bin:/bin:/usr/sbin:/sbin"
                    ]){_,new in new}
                    proc.standardOutput = FileHandle.nullDevice;proc.standardError = FileHandle.nullDevice
                    try? proc.run();self.server = proc
                }
                self.tries += 1
                if self.tries > 35 {
                    let alert = NSAlert();alert.messageText = "无法启动薇信";alert.informativeText = "本地服务无法启动。请退出其他版本的薇信，并确认 18763 端口可用。";alert.runModal();NSApp.terminate(nil);return
                }
                DispatchQueue.main.asyncAfter(deadline:.now()+0.35){self.connect()}
            }
        }.resume()
    }
    func show(_ url:URL){
        guard url.scheme == "https" else {return}
        library.isHidden = true;online.isHidden = false;bar.isHidden = false
        label.stringValue = url.host ?? ""
        online.load(URLRequest(url:url))
    }
    @objc func closeSite(){saveChapter();online.stopLoading();online.isHidden = true;bar.isHidden = true;library.isHidden = false;window.title = "薇信 · 私人阅读室"}
    @objc func back(){if online.canGoBack {online.goBack()}}
    @objc func forwardPage(){online.goForward()}
    @objc func refresh(){online.reload()}
    @objc func external(){if let u = online.url,u.scheme == "https" {NSWorkspace.shared.open(u)}}
    func webView(_ web:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView? {
        if let u = action.request.url {show(u)}
        return nil
    }
    func webView(_ web:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let u = action.request.url else {decisionHandler(.cancel);return}
        if web === library && u.scheme == "https" {decisionHandler(.cancel);show(u);return}
        let local = u.scheme == "http" && u.host == home.host && u.port == home.port
        decisionHandler((web === library ? local : u.scheme == "https" || u.absoluteString == "about:blank") ? .allow:.cancel)
    }
    func launchFailed(_ web:WKWebView,_ error:Error) {
        guard web === library, loading.superview != nil, (error as NSError).code != NSURLErrorCancelled else {return}
        spinner.stopAnimation(nil)
        let alert = NSAlert()
        alert.messageText = "书架加载失败"
        alert.informativeText = error.localizedDescription
        alert.addButton(withTitle:"重试")
        alert.addButton(withTitle:"退出")
        if alert.runModal() == .alertFirstButtonReturn {
            spinner.startAnimation(nil)
            connect()
        } else { NSApp.terminate(nil) }
    }
    func webView(_ web:WKWebView,didFail navigation:WKNavigation!,withError error:Error){launchFailed(web,error)}
    func webView(_ web:WKWebView,didCommit navigation:WKNavigation!){
        if web === online {label.stringValue = web.url?.host ?? ""}
    }
    func webView(_ web:WKWebView,didFinish navigation:WKNavigation!){
        if web === library && loading.superview != nil {
            library.isHidden = false
            spinner.stopAnimation(nil)
            loading.removeFromSuperview()
        }
        if web === library && web.url?.path == "/classic.html" { window.dragArea = .zero }
        if web === online {
            let title = web.title ?? ""
            label.stringValue = (web.url?.host ?? "") + "   ·   " + title
            window.title = "薇信 · " + title
            saveChapter()
        } else if CommandLine.arguments.contains("--smoke") {
            DispatchQueue.main.asyncAfter(deadline:.now()+1.3){
                self.library.evaluateJavaScript("document.querySelectorAll('.contact').length"){ result,_ in
                    print("contacts",result ?? "error","owned service",self.server?.isRunning == true)
                    fflush(stdout);NSApp.terminate(nil)
                }
            }
        } else if test || CommandLine.arguments.contains("--star") {
            verifyChat(0)
        }
    }
    func verifyChat(_ attempt:Int){
        library.evaluateJavaScript("""
        (() => {
          if(typeof current === 'undefined' || !current) return null;
          if(current.id !== 'star')return null;
          const bubble=document.querySelector('#activeMessage .bubble');
          if(!bubble || bubble.innerText.length<100) return null;
          return [current.title, current.source, bubble.querySelector('h2').innerText, bubble.innerText.length].join(' · ');
        })()
        """){ result,_ in
            if let text=result as? String {
                if self.test { print(text);fflush(stdout);NSApp.terminate(nil) }
            } else if attempt<40 {
                DispatchQueue.main.asyncAfter(deadline:.now()+0.4){self.verifyChat(attempt+1)}
            } else if self.test {print("No chapter");fflush(stdout);NSApp.terminate(nil)}
        }
    }
    func webView(_ web:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if web === library {launchFailed(web,error);return}
        if (error as NSError).code != NSURLErrorCancelled {label.stringValue = error.localizedDescription}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func applicationWillTerminate(_ notification:Notification){if server?.isRunning == true {server?.terminate()}}
}
let app = NSApplication.shared
let delegate = Reader()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
