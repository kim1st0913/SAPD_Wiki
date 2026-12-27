import AppKit
import UniformTypeIdentifiers
import WebKit

// The backend owns categorized exports. Only actual HTML downloads come through WebKit.
@MainActor
final class DesktopFiles {
    private(set) var panel: NSOpenPanel?
    private var selection: (([URL]?) -> Void)?
    private var destinations: [ObjectIdentifier: URL] = [:]
    private(set) var lastDownload: [String: String] = ["state": "idle"]

    func openWorkbook(in directory: URL, window: NSWindow, multiple: Bool, completion: @escaping ([URL]?) -> Void) {
        guard panel == nil, let type = UTType(filenameExtension: "xlsx") else { completion(nil); return }
        let picker = NSOpenPanel()
        picker.title = "选择要导入的文件"
        picker.message = "请选择 XLSX 文件。"
        picker.prompt = "导入"
        picker.canChooseFiles = true
        picker.canChooseDirectories = false
        picker.allowsMultipleSelection = multiple
        picker.directoryURL = directory
        picker.allowedContentTypes = [type]
        panel = picker
        selection = completion
        picker.beginSheetModal(for: window) { [weak self, weak picker] result in
            guard let self, let picker, self.panel === picker else { return }
            self.finishOpenPanel(result == .OK ? picker.urls : nil)
        }
    }

    private func finishOpenPanel(_ urls: [URL]?) {
        let complete = selection
        selection = nil
        panel = nil
        complete?(urls)
    }

    func cancelOpenPanel() {
        guard let picker = panel else { return }
        finishOpenPanel(nil)
        picker.cancel(nil)
    }

    #if SAPD_DESKTOP_PROBE
    // Feed only a validated, probe-local fixture through the real WebKit completion handler.
    func selectFixture(_ file: URL) {
        guard let picker = panel else { return }
        finishOpenPanel([file])
        picker.cancel(nil)
    }
    #endif

    static func isLocalDownload(_ url: URL?, origin: URL?) -> Bool {
        guard let url else { return false }
        let source = url.scheme == "blob" ? URL(string: String(url.absoluteString.dropFirst(5))) : url
        return DesktopDialogs.accepts(origin: origin, page: source, frame: source, main: true)
    }

    static func destination(in directory: URL, name: String, reserved: Set<URL> = []) throws -> URL {
        let filename = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = filename as NSString
        guard directory.isFileURL, !filename.hasPrefix("."), !filename.contains("/"),
              !filename.contains("\\"), !filename.contains(":"),
              filename.rangeOfCharacter(from: .controlCharacters) == nil,
              ["xlsx", "html", "json", "md", "pdf", "svg"].contains(parts.pathExtension.lowercased()) else {
            throw RuntimeError("下载文件名或类型不受支持。")
        }
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(directory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        for index in 1...999 {
            let leaf = index == 1 ? filename : "\(parts.deletingPathExtension) (\(index)).\(parts.pathExtension)"
            let file = directory.appendingPathComponent(leaf, isDirectory: false)
            if reserved.contains(file) || FileManager.default.fileExists(atPath: file.path) { continue }
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(file)
            return file
        }
        throw RuntimeError("下载目录中存在过多同名文件。")
    }

    func begin(_ download: WKDownload, in directory: URL, name: String) throws -> URL {
        let file = try Self.destination(in: directory, name: name, reserved: Set(destinations.values))
        destinations[ObjectIdentifier(download)] = file
        lastDownload = ["state": "writing", "path": file.path]
        return file
    }

    func finish(_ download: WKDownload, error: Error? = nil) {
        let file = destinations.removeValue(forKey: ObjectIdentifier(download))
        let message: String
        if let error {
            message = "下载失败，请检查下载目录和文件类型。"
            lastDownload = ["state": "failed", "error": error.localizedDescription]
        } else if let file {
            message = "已保存到 \(file.path)"
            lastDownload = ["state": "saved", "path": file.path]
        } else { return }
        guard let window = download.webView?.window else { return }
        window.subtitle = message
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak window] in
            if window?.subtitle == message { window?.subtitle = "" }
        }
    }
}

extension AppDelegate: WKDownloadDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload {
            let allowed = webView === self.webView && dialogs.accepts(webView, frame: action.sourceFrame)
                && DesktopFiles.isLocalDownload(url, origin: dialogs.origin)
            decisionHandler(allowed ? .download : .cancel)
            return
        }
        #if SAPD_DESKTOP_PROBE
        if action.targetFrame?.isMainFrame != false,
           !DesktopDialogs.accepts(origin: dialogs.origin, page: url, frame: url, main: true) {
            decisionHandler(.cancel)
            return
        }
        #endif
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, decisionHandler: @escaping @MainActor (WKDownload.RedirectPolicy) -> Void) {
        decisionHandler(.cancel)
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping @MainActor (URL?) -> Void) {
        do {
            guard download.webView === webView,
                  DesktopFiles.isLocalDownload(response.url, origin: dialogs.origin),
                  (200...299).contains((response as? HTTPURLResponse)?.statusCode ?? 200) else {
                throw RuntimeError("下载地址或响应无效。")
            }
            completionHandler(try files.begin(download, in: downloadDirectory, name: suggestedFilename))
        } catch {
            files.finish(download, error: error)
            completionHandler(nil)
        }
    }

    func downloadDidFinish(_ download: WKDownload) { files.finish(download) }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        files.finish(download, error: error)
    }
}
