// ZI108: zidev's browser. A browser is a tmux pane (`zidev web`, a tab or the bar next to Claude); the app lays a
// web page over each one in view, exactly on its cells, and keeps the page while its pane is parked.
// tmux's hooks say when to look again (`notifyutil -p zidev.layout`); the keys follow tmux's active pane.
import AppKit
import WebKit

/// a browser pane as tmux has it: its cells, its address, in view or parked, active
struct BrowserPane {
    let pane: String
    let address: String
    let cells: NSRect  // x: left, y: top, in cells
    let shown: Bool  // in the window in view
    let active: Bool  // the window's active pane: the page has the keys
}

/// what tmux says about its panes: the browsers, and the floating panes in view (the preview) a page would cover
struct Layout {
    var browsers: [BrowserPane] = []
    var floating: [NSRect] = []

    static let format = ["#{session_name}", "#{window_active}", "#{pane_id}", "#{@zidev_side}", "#{@zidev_file}",
                         "#{pane_left}", "#{pane_top}", "#{pane_width}", "#{pane_height}", "#{pane_active}",
                         "#{pane_floating_flag}"].joined(separator: "\t")

    /// one line per pane, in `format`
    init(_ out: String) {
        for line in out.split(separator: "\n") {
            let f = line.split(separator: "\t", omittingEmptySubsequences: false).map(String.init)
            guard f.count == 11, let left = Int(f[5]), let top = Int(f[6]), let width = Int(f[7]),
                  let height = Int(f[8]) else { continue }
            let cells = NSRect(x: left, y: top, width: width, height: height)
            let shown = f[0] == "zidev" && f[1] == "1"
            if f[3] == "web" || f[3] == "webbar" {
                browsers.append(BrowserPane(pane: f[2], address: f[4], cells: cells, shown: shown, active: f[9] == "1"))
            } else if shown && f[10] == "1" {
                floating.append(cells)
            }
        }
    }
}

/// the zidev tab keys that also work while a page has the keys; the other keys are the page's (cmd-c, cmd-l, …)
let tabKeys: Set<String> = ["cmd-w", "cmd-t", "cmd-shift-t", "cmd-b", "cmd-s", "cmd-up", "cmd-down", "cmd-k", "cmd-n"]

/// the address typed into a page's address row: a web address as it is, localhost:5173 with http://,
/// example.com with https://, anything else searched with Google
func webAddress(_ typed: String) -> URL? {
    let text = typed.trimmingCharacters(in: .whitespaces)
    if text.contains("://") { return URL(string: text) }
    let local = text.hasPrefix("localhost") || text.hasPrefix("127.0.0.1") || text.range(of: #"^[\w.-]+:\d+"#, options: .regularExpression) != nil
    if local { return URL(string: "http://" + text) }
    if text.contains(".") && !text.contains(" ") { return URL(string: "https://" + text) }
    var search = URLComponents(string: "https://www.google.com/search")
    search?.queryItems = [URLQueryItem(name: "q", value: text)]
    return search?.url
}

/// one browser pane's page: an address row on top, the page under it
final class Page: NSObject, WKNavigationDelegate, WKUIDelegate, NSTextFieldDelegate, WKScriptMessageHandler {
    let pane: String
    let view = NSView()
    let field = NSTextField()
    let signInKey = NSButton(title: "🔑", target: nil, action: nil)  // ZI112: sign in with 1Password
    let placeholder = "address or search  (cmd-l)"
    let web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    /// the address tmux has for the pane: as last read, or as last told
    var address = ""
    /// reports to tmux still running: tmux's address is old until they are done
    var telling = 0
    var told = ""
    var watches: [NSKeyValueObservation] = []

    init(pane: String) {
        self.pane = pane
        super.init()
        field.isBordered = false
        field.drawsBackground = false
        field.focusRingType = .none
        field.font = NSFont(name: "MesloLGS-NF-Regular", size: 13) ?? .monospacedSystemFont(ofSize: 13, weight: .regular)
        field.placeholderString = placeholder
        signInKey.isBordered = false
        signInKey.target = self
        signInKey.action = #selector(signIn(_:))
        signInKey.toolTip = "Sign in with 1Password (cmd-\\)"
        field.delegate = self
        web.navigationDelegate = self
        web.uiDelegate = self
        web.configuration.userContentController.addUserScript(
            WKUserScript(source: pageSays, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.configuration.userContentController.add(self, name: "zidev")
        web.allowsBackForwardNavigationGestures = true
        view.addSubview(field)
        view.addSubview(signInKey)
        view.addSubview(web)
        watches = [web.observe(\.url) { [weak self] _, _ in self?.moved() },
                   web.observe(\.title) { [weak self] _, _ in self?.moved() }]
    }

    /// over its pane's rect (in the window's content view), the address row one terminal row high
    func place(_ rect: NSRect, row: CGFloat) {
        view.frame = rect
        let fieldHeight = min(row, rect.height)
        let fieldY = rect.height - fieldHeight + (fieldHeight - 17) / 2
        field.frame = NSRect(x: 6, y: fieldY, width: max(0, rect.width - 40), height: 17)
        signInKey.frame = NSRect(x: rect.width - 30, y: rect.height - fieldHeight, width: 24, height: fieldHeight)
        web.frame = NSRect(x: 0, y: 0, width: rect.width, height: rect.height - fieldHeight)
    }

    func load(_ text: String) {
        address = text
        field.stringValue = text
        guard !text.isEmpty, let url = webAddress(text) else { return }
        web.load(URLRequest(url: url))
    }

    /// the keyboard to the page; a page with no address yet: to its address row
    func takeKeys() {
        if address.isEmpty && web.url == nil {
            view.window?.makeFirstResponder(field)
        } else {
            view.window?.makeFirstResponder(web)
        }
    }

    /// the page's own keys; false: not one of them
    func key(_ name: String) -> Bool {
        switch name {
        case "cmd-l":
            view.window?.makeFirstResponder(field)
            field.currentEditor()?.selectAll(nil)
        case "cmd-r": web.reload()
        case "cmd-[": web.goBack()
        case "cmd-]": web.goForward()
        case "cmd-\\": signIn(nil)
        default: return false
        }
        return true
    }

    /// the page went to another address or got its title: the row shows it, tmux keeps it (`zidev web-seen`)
    func moved() {
        guard let url = web.url?.absoluteString, url != "about:blank" else { return }
        if field.currentEditor() == nil { field.stringValue = url }
        let title = web.title ?? ""
        guard told != url + "\n" + title else { return }
        told = url + "\n" + title
        address = url
        telling += 1
        DispatchQueue.global().async {
            _ = output(of: ["zidev", "web-seen", self.pane, url, title])
            DispatchQueue.main.async { self.telling -= 1 }
        }
    }

    /// ⏎ in the address row loads what is typed; esc gives the keys back to the page
    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        if selector == #selector(NSResponder.insertNewline(_:)) {
            load(field.stringValue)
            view.window?.makeFirstResponder(web)
            return true
        }
        if selector == #selector(NSResponder.cancelOperation(_:)) {
            field.stringValue = web.url?.absoluteString ?? address
            view.window?.makeFirstResponder(web)
            return true
        }
        return false
    }

    /// a link that opens a new window opens here
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        webView.load(action.request)
        return nil
    }

    /// ZL12: what an artifact page sends (Submit, a question about it) is typed into its session's Claude
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let text = body["text"] as? String, !text.isEmpty else { return }
        let url = message.frameInfo.request.url?.absoluteString ?? ""  // a status page goes to its own session (ZL16)
        DispatchQueue.global().async { _ = output(of: ["zidev", "page-say", self.pane, text, url]) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        failed(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        failed(error)
    }

    /// a page that does not open says why, on the page and in zidev's log (`zidev logs`), instead of staying white
    func failed(_ error: Error) {
        let failure = error as NSError
        guard failure.code != NSURLErrorCancelled else { return }  // another page was asked for meanwhile
        let why = "\(failure.localizedDescription) (\(failure.domain) \(failure.code))"
        let shown = why.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        web.loadHTMLString("<body style='font: 15px -apple-system, sans-serif; padding: 2em; color: #666'>"
                           + "<p>This page did not open: \(shown)</p></body>", baseURL: nil)
        let line = "\(Date()) zidev.app: \(address) did not open: \(why)\n"
        if let log = FileHandle(forWritingAtPath: NSHomeDirectory() + "/.zidev/zidev.log") {
            log.seekToEndOfFile()
            log.write(Data(line.utf8))
            log.closeFile()
        }
    }

    /// ZL10, ZL14: a page of zidev's own artifacts server (artifacts.local.de), or of this Mac's puma-dev, opens
    /// although macOS does not trust their certificate authorities
    func webView(_ webView: WKWebView, didReceive challenge: URLAuthenticationChallenge,
                 completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust, let trust = space.serverTrust,
              localAuthorities.contains(where: { signed(trust, host: space.host, by: $0) }) else {
            completionHandler(.performDefaultHandling, nil)
            return
        }
        completionHandler(.useCredential, URLCredential(trust: trust))
    }
}

/// ZL12: an artifact page without its live server sends its answers to zidev instead of copying them; a live
/// server's own script replaces this one
let pageSays = """
if (window.artifactLive === undefined) {
  const send = (text) => Promise.resolve(window.webkit.messageHandlers.zidev.postMessage({ text }));
  window.artifactLive = {
    zidev: true,  // ZL16: no comment box of its own; the page draws one
    submit: ({ text }) => send(text),
    ask: ({ about, selected, comment }) => send("Comment on the status page" + (about ? ", at “" + about + "”" : "") +
      (selected ? ", on the text “" + selected + "”" : "") + ": " + comment),
  };
}
"""

/// the certificate authorities of this Mac's local servers: zidev's own (ZL14) and puma-dev's
let localAuthorities = [".zidev/tls/ca.pem", "Library/Application Support/io.puma.dev/cert.pem"]
    .map { FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent($0) }

/// a server certificate signed by the certificate authority in that file; checked on a copy of the trust, so
/// other sites keep macOS's own check
func signed(_ trust: SecTrust, host: String, by file: URL) -> Bool {
    guard let pem = try? String(contentsOf: file, encoding: .utf8) else { return false }
    let base64 = pem.split(separator: "\n").filter { !$0.hasPrefix("-----") }.joined()
    guard let der = Data(base64Encoded: base64), let authority = SecCertificateCreateWithData(nil, der as CFData),
          let chain = SecTrustCopyCertificateChain(trust) else { return false }
    var copy: SecTrust?
    guard SecTrustCreateWithCertificates(chain, SecPolicyCreateSSL(true, host as CFString), &copy) == errSecSuccess,
          let check = copy else { return false }
    SecTrustSetAnchorCertificates(check, [authority] as CFArray)
    SecTrustSetAnchorCertificatesOnly(check, true)
    return SecTrustEvaluateWithError(check, nil)
}

/// every page, by its pane
final class Browsers {
    var pages: [String: Page] = [:]
    let term: ZidevView
    let host: NSView  // the window's content view: the pages lie in it, over the terminal
    var asked = false

    init(term: ZidevView, host: NSView) {
        self.term = term
        self.host = host
    }

    /// `zidev.layout`: ask tmux where the browser panes are now; a burst of hooks asks once
    func refresh() {
        guard !asked else { return }
        asked = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.03) {
            self.asked = false
            DispatchQueue.global().async {
                let out = output(of: ["tmux", "-L", "zidev", "list-panes", "-a", "-F", Layout.format])
                let layout = Layout(String(decoding: out, as: UTF8.self))
                DispatchQueue.main.async { self.apply(layout) }
            }
        }
    }

    /// each page over its pane while that is in view and nothing lies over it; the keys as tmux has them
    func apply(_ layout: Layout) {
        let live = Set(layout.browsers.map(\.pane))
        for (pane, page) in pages where !live.contains(pane) {
            page.view.removeFromSuperview()
            pages[pane] = nil
        }
        let popup = paletteOpen()
        let cell = term.cellSize()
        var withKeys: Page?
        for b in layout.browsers {
            let page = pages[b.pane] ?? add(b.pane)
            if b.address != page.address && page.telling == 0 { page.load(b.address) }
            page.view.isHidden = !b.shown || popup || layout.floating.contains { $0.intersects(b.cells) }
            guard !page.view.isHidden else { continue }
            let rect = NSRect(x: b.cells.minX * cell.width, y: term.bounds.height - b.cells.maxY * cell.height,
                              width: b.cells.width * cell.width, height: b.cells.height * cell.height)
            page.place(term.convert(rect, to: host), row: cell.height)
            if b.active { withKeys = page }
        }
        follow(withKeys)
    }

    func add(_ pane: String) -> Page {
        let page = Page(pane: pane)
        host.addSubview(page.view, positioned: .above, relativeTo: term)
        pages[pane] = page
        return page
    }

    /// the page of tmux's active pane has the keys; none: the terminal has them
    func follow(_ page: Page?) {
        guard let window = term.window else { return }
        let now = withKeys()
        if let page, now !== page {
            page.takeKeys()
        } else if page == nil, now != nil || window.firstResponder === window {  // window: its page just closed
            window.makeFirstResponder(term)
        }
    }

    /// the page that has the keys (its web view or its address row)
    func withKeys() -> Page? {
        guard let responder = term.window?.firstResponder as? NSView else { return nil }
        return pages.values.first { responder.isDescendant(of: $0.view) }
    }

    /// a click on a page (true): its pane becomes tmux's active one, so zidev's keys (cmd-w) are about it
    func clicked(_ e: NSEvent) -> Bool {
        guard e.window === term.window, let hit = host.hitTest(host.convert(e.locationInWindow, from: nil)),
              let page = pages.values.first(where: { hit.isDescendant(of: $0.view) }) else { return false }
        if e.type == .leftMouseDown {
            DispatchQueue.global().async { _ = output(of: ["tmux", "-L", "zidev", "select-pane", "-t", page.pane]) }
        }
        return true
    }

    /// the cmd-k palette popup is open (zidev writes its pid to ~/.zidev/popup): no page may cover it
    func paletteOpen() -> Bool {
        guard let text = try? String(contentsOfFile: NSHomeDirectory() + "/.zidev/popup", encoding: .utf8),
              let pid = Int32(text.trimmingCharacters(in: .whitespacesAndNewlines)) else { return false }
        return kill(pid, 0) == 0
    }
}
