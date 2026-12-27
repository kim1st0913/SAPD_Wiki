import AppKit
import WebKit

@MainActor
final class DesktopDialogResponse {
    private var completion: ((String?) -> Void)?

    init(_ completion: @escaping (String?) -> Void) {
        self.completion = completion
    }

    func finish(_ value: String?) {
        let pending = completion
        completion = nil
        pending?(value)
    }
}

@MainActor
final class DesktopDialogs {
    enum Kind { case alert, confirm, prompt(String?) }

    private(set) var origin: URL?
    private var response: DesktopDialogResponse?
    private(set) var active: NSAlert?

    func setOrigin(_ url: URL?) {
        cancel()
        origin = url
    }

    static func accepts(origin: URL?, page: URL?, frame: URL?, main: Bool) -> Bool {
        guard main, let origin, let page, let frame, origin.scheme == "http",
              origin.host == "127.0.0.1", origin.port != nil else { return false }
        for url: URL in [page, frame] {
            guard url.scheme == "http", url.host == "127.0.0.1", url.port == origin.port,
                  url.user == nil, url.password == nil else { return false }
        }
        return true
    }

    func accepts(_ webView: WKWebView, frame: WKFrameInfo) -> Bool {
        Self.accepts(origin: origin, page: webView.url, frame: frame.request.url, main: frame.isMainFrame)
            && frame.securityOrigin.protocol == origin?.scheme && frame.securityOrigin.host == origin?.host
            && frame.securityOrigin.port == origin?.port
    }

    func present(_ kind: Kind, message: String, webView: WKWebView, frame: WKFrameInfo,
                 completion: @escaping (String?) -> Void) {
        guard accepts(webView, frame: frame), let window = webView.window, window.isVisible,
              active == nil, window.attachedSheet == nil else {
            completion(nil)
            return
        }

        let panel = NSAlert()
        panel.alertStyle = .informational
        panel.messageText = "SAPD Wiki"
        panel.informativeText = message
        panel.addButton(withTitle: "确定").keyEquivalent = "\r"
        switch kind {
        case .alert: break
        case .confirm, .prompt:
            panel.addButton(withTitle: "取消").keyEquivalent = "\u{1b}"
        }
        if case .prompt(let value) = kind {
            let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
            field.stringValue = value ?? ""
            field.setAccessibilityLabel(message)
            panel.accessoryView = field
            panel.window.initialFirstResponder = field
        }
        let result = DesktopDialogResponse(completion)
        active = panel
        response = result
        panel.beginSheetModal(for: window) { [weak self, weak panel] choice in
            let value = (panel?.accessoryView as? NSTextField)?.stringValue ?? ""
            if self?.response === result {
                self?.active = nil
                self?.response = nil
            }
            result.finish(choice == .alertFirstButtonReturn ? value : nil)
        }
    }

    func cancel() {
        guard let panel = active, let result = response else { return }
        active = nil
        response = nil
        panel.window.sheetParent?.endSheet(panel.window, returnCode: .cancel)
        result.finish(nil)
    }
}

extension AppDelegate {
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        dialogs.present(.alert, message: message, webView: webView, frame: frame) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        dialogs.present(.confirm, message: message, webView: webView, frame: frame) { completionHandler($0 != nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (String?) -> Void) {
        dialogs.present(.prompt(defaultText), message: prompt, webView: webView, frame: frame, completion: completionHandler)
    }
}
