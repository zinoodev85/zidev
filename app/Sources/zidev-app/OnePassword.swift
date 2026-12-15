// ZI112: sign in with 1Password in a page. The 1Password CLI (`op`, unlocked through the 1Password app) lists the
// logins saved for the page's site; the one picked is filled into the page's sign-in form. Passwords stay in
// memory: never written, logged or put on the clipboard.
import AppKit
import WebKit

/// a login as `op item list` has it: no secrets
struct Login: Decodable {
    struct Link: Decodable { let href: String }
    let id: String
    let title: String
    let additionalInformation: String?  // its username
    let urls: [Link]?
}

/// a field of a login as `op item get --reveal` has it
struct LoginField: Decodable {
    let type: String?
    let purpose: String?
    let value: String?
    let totp: String?
}

struct LoginItem: Decodable { let fields: [LoginField]? }

/// what op prints; or what went wrong, said short
enum OpResult {
    case done(Data)
    case failed(String)
}

func runOp(_ args: [String]) -> OpResult {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    p.arguments = ["op"] + args
    let out = Pipe(), err = Pipe()
    p.standardOutput = out
    p.standardError = err
    guard (try? p.run()) != nil else { return .failed("1Password CLI (op) not found") }
    let data = out.fileHandleForReading.readDataToEndOfFile()
    let why = String(decoding: err.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    p.waitUntilExit()
    if p.terminationStatus == 0 { return .done(data) }
    if p.terminationStatus == 127 { return .failed("1Password CLI (op) not found: brew install 1password-cli") }
    let line = why.split(separator: "\n").last.map(String.init) ?? "op failed"
    return .failed("1Password: " + line.replacingOccurrences(of: #"^\[ERROR\] \S+ \S+ "#, with: "", options: .regularExpression))
}

/// a host without its "www."
func bareHost(_ host: String) -> String {
    let lower = host.lowercased()
    return lower.hasPrefix("www.") ? String(lower.dropFirst(4)) : lower
}

/// a login's website is the page's site: the same host, or one a subdomain of the other
func sameSite(_ href: String, _ pageHost: String) -> Bool {
    let link = href.contains("://") ? href : "https://" + href
    guard let host = URL(string: link)?.host else { return false }
    let saved = bareHost(host), page = bareHost(pageHost)
    return saved == page || page.hasSuffix("." + saved) || saved.hasSuffix("." + page)
}

/// fills the sign-in form; runs in its own JavaScript world, so the page's scripts can't reach the values.
/// Returns what it filled
let fillScript = """
const usable = el => el.offsetParent !== null && !el.disabled && !el.readOnly;
const inputs = [...document.querySelectorAll('input')].filter(usable);
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
const put = (el, value) => {
  if (!el || !value) return false;
  el.focus();
  setter.call(el, value);
  el.dispatchEvent(new Event('input', {bubbles: true}));
  el.dispatchEvent(new Event('change', {bubbles: true}));
  return true;
};
const password = inputs.find(el => el.type === 'password');
let name = inputs.find(el => /username|email/.test(el.autocomplete || ''));
if (!name) {
  const before = password ? inputs.slice(0, inputs.indexOf(password)) : inputs;
  name = before.reverse().find(el => ['email', 'text', 'tel'].includes(el.type));
}
const code = inputs.find(el => el.autocomplete === 'one-time-code' ||
  /otp|totp|one.?time|2fa|mfa|verification|token/i.test((el.name || '') + ' ' + (el.id || '')));
const filled = [];
if (password || !code) {
  if (put(name, user)) filled.push('username');
  if (put(password, pass)) filled.push('password');
} else if (put(code, otp)) {
  filled.push('code');
}
return filled;
"""

extension Page {
    /// the 🔑 button and cmd-\: the logins for this page's site; one is filled at once, several are a menu
    @objc func signIn(_ sender: Any?) {
        guard let host = web.url?.host else { return say("1Password: open the sign-in page first") }
        say("1Password: looking for \(bareHost(host)) …")
        DispatchQueue.global().async {
            let result = runOp(["item", "list", "--categories", "Login", "--format", "json"])
            DispatchQueue.main.async { self.offer(result, host: host) }
        }
    }

    func offer(_ result: OpResult, host: String) {
        guard case .done(let data) = result else {
            if case .failed(let why) = result { say(why) }
            return
        }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let all = (try? decoder.decode([Login].self, from: data)) ?? []
        let logins = all.filter { login in (login.urls ?? []).contains { sameSite($0.href, host) } }
        switch logins.count {
        case 0: say("1Password: no login for \(bareHost(host))")
        case 1: fill(id: logins[0].id)
        default: pick(logins)
        }
    }

    /// several logins for the site: a menu under the 🔑 button
    func pick(_ logins: [Login]) {
        say("")
        let menu = NSMenu()
        for login in logins {
            let title = [login.title, login.additionalInformation].compactMap { $0 }.filter { !$0.isEmpty }
            let item = menu.addItem(withTitle: title.joined(separator: " — "), action: #selector(picked(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = login.id
        }
        menu.popUp(positioning: nil, at: NSPoint(x: signInKey.frame.minX, y: signInKey.frame.minY), in: view)
    }

    @objc func picked(_ item: NSMenuItem) {
        guard let id = item.representedObject as? String else { return }
        fill(id: id)
    }

    /// the login's username, password and current one-time code, into the page's form
    func fill(id: String) {
        DispatchQueue.global().async {
            let result = runOp(["item", "get", id, "--format", "json", "--reveal"])
            DispatchQueue.main.async {
                switch result {
                case .failed(let why): self.say(why)
                case .done(let data): self.put((try? JSONDecoder().decode(LoginItem.self, from: data))?.fields ?? [])
                }
            }
        }
    }

    func put(_ fields: [LoginField]) {
        let user = fields.first { $0.purpose == "USERNAME" }?.value ?? ""
        let pass = fields.first { $0.purpose == "PASSWORD" }?.value ?? ""
        let otp = fields.first { $0.type == "OTP" }?.totp ?? ""
        web.callAsyncJavaScript(fillScript, arguments: ["user": user, "pass": pass, "otp": otp], in: nil,
                                in: .defaultClient) { result in
            let filled = (try? result.get()) as? [String] ?? []
            self.say(filled.isEmpty ? "1Password: no sign-in form on this page" : "")
            if !filled.isEmpty { self.view.window?.makeFirstResponder(self.web) }
        }
    }

    /// a short note in the address row, for 3 s ("" ends it)
    func say(_ note: String) {
        if note.isEmpty {
            field.placeholderString = placeholder
            if field.currentEditor() == nil { field.stringValue = web.url?.absoluteString ?? address }
            return
        }
        field.placeholderString = note
        if field.currentEditor() == nil { field.stringValue = "" }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self, self.field.placeholderString == note else { return }
            self.say("")
        }
    }
}
