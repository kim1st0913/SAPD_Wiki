// Only compiled by desktop_acceptance.py, never linked by the Swift package.
import AppKit
import WebKit
import UniformTypeIdentifiers

@MainActor
final class DesktopProbe: NSObject, NSApplicationDelegate {
    private let shell = AppDelegate()
    private var folder: URL!
    private var origin: URL!
    private var busy = false
    private var timer: Timer?
    private var lastAction = Date()

    func applicationDidFinishLaunching(_ notification: Notification) {
        let args = CommandLine.arguments
        guard args.count == 5, args[1] == "--url", args[3] == "--session",
              let url = URL(string: args[2]), url.scheme == "http", url.host == "127.0.0.1",
              let port = url.port, port > 1024, port < 65536, port != 5173,
              url.user == nil, url.password == nil, args[4].hasPrefix("/private/tmp/"),
              Bundle.main.bundleIdentifier?.hasPrefix("com.sapd.wiki.probe.") == true else {
            fatalError("Use a private session directory and a dedicated loopback server")
        }
        folder = URL(fileURLWithPath: args[4], isDirectory: true)
        let home = folder.appendingPathComponent("home")
        let env = ProcessInfo.processInfo.environment
        guard folder.path == args[4], !folder.pathComponents.contains(".."),
              home.path == env["CFFIXED_USER_HOME"], home.path == env["HOME"],
              home.resolvingSymlinksInPath().path == FileManager.default.homeDirectoryForCurrentUser.resolvingSymlinksInPath().path,
              (try? RuntimeIntegrity.rejectSymbolicLinksInWritePath(home)) != nil,
              let attrs = try? FileManager.default.attributesOfItem(atPath: folder.path),
              attrs[.ownerAccountID] as? Int == Int(getuid()),
              (attrs[.posixPermissions] as? Int ?? 0) & 0o077 == 0 else {
            fatalError("Session must be a private mode 0700 directory with isolated home")
        }
        origin = url
        let store = folder.appendingPathComponent("SAPDWiki")
        do { try shell.configureProbeWorkspace(store) }
        catch { fatalError("Cannot initialize the private workspace: \(error.localizedDescription)") }
        NSApp.setActivationPolicy(.regular)
        shell.configureMainMenu()
        shell.createWindow(dataStore: .nonPersistent())
        shell.load(url: url)
        emit(["pid": Int(getpid()), "bundleId": Bundle.main.bundleIdentifier!, "url": url.absoluteString], to: "ready.json")
        timer = Timer.scheduledTimer(withTimeInterval: 0.06, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.poll() }
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        timer?.invalidate()
        shell.applicationWillTerminate(notification)
        UserDefaults.standard.synchronize()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        shell.applicationShouldHandleReopen(sender, hasVisibleWindows: flag)
    }

    func applicationDidChangeScreenParameters(_ notification: Notification) {
        shell.applicationDidChangeScreenParameters(notification)
    }

    private func workbook(_ name: String) throws -> URL {
        guard !name.isEmpty, (name as NSString).lastPathComponent == name,
              (name as NSString).pathExtension.lowercased() == "xlsx" else {
            throw RuntimeError("Use a workbook filename in SAPDWiki/import")
        }
        let file = folder.appendingPathComponent("SAPDWiki/import").appendingPathComponent(name)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(file)
        let attributes = try FileManager.default.attributesOfItem(atPath: file.path)
        guard attributes[.type] as? FileAttributeType == .typeRegular,
              attributes[.referenceCount] as? Int == 1,
              attributes[.ownerAccountID] as? Int == Int(getuid()) else {
            throw RuntimeError("Expected an isolated workbook")
        }
        return file
    }

    private func emit(_ value: [String: Any], to name: String) {
        do {
            let data = try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys])
            try data.write(to: folder.appendingPathComponent(name), options: .atomic)
        } catch {
            NSLog("Probe output error: %@", error.localizedDescription)
            NSApp.terminate(nil)
        }
    }

    private func poll() {
        if Date().timeIntervalSince(lastAction) > 600 { NSApp.terminate(nil); return }
        let command = folder.appendingPathComponent("command.json")
        guard !busy, FileManager.default.fileExists(atPath: command.path) else { return }
        busy = true
        lastAction = Date()
        do {
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(command)
            let data = try Data(contentsOf: command)
            try FileManager.default.removeItem(at: command)
            guard let input = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let id = input["id"] as? Int, let action = input["action"] as? String else {
                throw RuntimeError("Command requires an integer id and action")
            }
            Task { @MainActor in
                defer { self.busy = false }
                do {
                    let result = try await self.perform(action, input)
                    self.emit(["id": id, "ok": true, "result": result], to: "response.json")
                    if action == "quit" { NSApp.terminate(nil) }
                } catch {
                    self.emit(["id": id, "ok": false, "error": error.localizedDescription], to: "response.json")
                }
            }
        } catch {
            emit(["id": -1, "ok": false, "error": error.localizedDescription], to: "response.json")
            busy = false
        }
    }

    private func perform(_ action: String, _ input: [String: Any]) async throws -> Any {
        guard let window = shell.window, let web = shell.webView else { throw RuntimeError("No window") }
        func rect(_ r: NSRect) -> [String: CGFloat] { ["x": r.minX, "y": r.minY, "width": r.width, "height": r.height] }
        func windowState() -> [String: Any] {
            let state = shell.probeCloseState
            return ["fullScreen": window.styleMask.contains(.fullScreen),
                    "transition": state.transition.rawValue, "closePending": state.pending,
                    "isMiniaturized": window.isMiniaturized, "isOnActiveSpace": window.isOnActiveSpace,
                    "isVisible": window.isVisible, "isHidden": NSApp.isHidden, "isActive": NSApp.isActive,
                    "isKey": window.isKeyWindow, "recoveryVisible": shell.recoveryPrompt?.window.isVisible == true,
                    "frame": rect(window.frame), "visibleFrame": rect(window.screen?.visibleFrame ?? .zero)]
        }
        switch action {
        case "windowState": return windowState()
        case "state":
            let js = "({focus:document.activeElement?.id || document.activeElement?.tagName || '', history:history.length, width:innerWidth, height:innerHeight, scale:document.documentElement.dataset.sapdUiScale || '', layout:document.documentElement.dataset.sapdUiLayout || '',ready:document.readyState})"
            var result = (try? await web.evaluateJavaScript(js)) as? [String: Any] ?? [:]
            result.merge(windowState()) { _, current in current }
            result["bounds"] = rect(web.bounds)
            result["content"] = rect(window.contentLayoutRect)
            result["pageZoom"] = web.pageZoom
            result["url"] = web.url?.absoluteString ?? ""
            result["firstResponder"] = window.firstResponder.map { String(describing: type(of: $0)) } ?? ""
            result["contentMinSize"] = ["width": window.contentMinSize.width, "height": window.contentMinSize.height]
            result["windowNumber"] = window.windowNumber
            result["keyWindowNumber"] = NSApp.keyWindow?.windowNumber ?? -1
            result["editTargets"] = NSApp.mainMenu?.items.first { $0.title == "编辑" }?.submenu?.items.compactMap { item -> [String: Any]? in
                guard let action = item.action else { return nil }
                let target = NSApp.target(forAction: action, to: item.target, from: item)
                return ["key": item.keyEquivalent, "target": target.map { String(describing: type(of: $0)) } ?? "", "enabled": item.isEnabled]
            } ?? []
            return result
        case "eval":
            guard let script = input["script"] as? String, web.url?.host == origin.host,
                  web.url?.port == origin.port else { throw RuntimeError("Waiting for local page") }
            return try await web.evaluateJavaScript(script)
        case "resize":
            guard let w = input["width"] as? Double, let h = input["height"] as? Double,
                  (1...6000).contains(w), (1...4000).contains(h) else { throw RuntimeError("Invalid size") }
            window.setContentSize(NSSize(width: w, height: h))
        case "position":
            guard let x = input["x"] as? Double, let y = input["y"] as? Double else { throw RuntimeError("Invalid position") }
            window.setFrameOrigin(NSPoint(x: x, y: y))
        case "download": return shell.files.lastDownload
        case "openPanel":
            guard let picker = shell.files.panel else { return ["visible": false] }
            return ["visible": picker.isVisible, "directory": picker.directoryURL?.path ?? "",
                    "multiple": picker.allowsMultipleSelection, "directories": picker.canChooseDirectories,
                    "types": picker.allowedContentTypes.compactMap(\.preferredFilenameExtension)] as [String: Any]
        case "chooseFile":
            guard let picker = shell.files.panel, picker.isVisible, let accept = input["accept"] as? Bool else {
                throw RuntimeError("No open workbook picker or missing accept flag")
            }
            if accept {
                shell.files.selectFixture(try workbook(input["name"] as? String ?? ""))
            } else {
                picker.cancel(nil)
            }
        case "sheet":
            guard let sheet = shell.dialogs.active else { return ["visible": false] }
            return ["visible": sheet.window.isVisible, "message": sheet.informativeText,
                    "hasInput": sheet.accessoryView is NSTextField, "canCancel": sheet.buttons.count > 1,
                    "isKey": sheet.window.isKeyWindow] as [String: Any]
        case "respond":
            guard let sheet = shell.dialogs.active, let accept = input["accept"] as? Bool,
                  accept || sheet.buttons.count > 1 else { throw RuntimeError("No such dialog action") }
            if let value = input["value"] as? String, let field = sheet.accessoryView as? NSTextField {
                field.stringValue = value
                field.currentEditor()?.string = value
            }
            sheet.buttons[accept ? 0 : 1].performClick(nil)
        case "fullScreen": window.toggleFullScreen(nil)
        case "requestClose":
            _ = shell.windowShouldClose(window)
            return windowState()
        case "toggleAndRequestClose":
            window.toggleFullScreen(nil)
            _ = shell.windowShouldClose(window)
            return windowState()
        case "closeAndReopen":
            _ = shell.windowShouldClose(window)
            let before = windowState()
            _ = shell.applicationShouldHandleReopen(NSApp, hasVisibleWindows: window.isVisible)
            return ["before": before, "after": windowState()]
        case "reopen":
            _ = shell.applicationShouldHandleReopen(NSApp, hasVisibleWindows: window.isVisible)
        case "interruptWebContent":
            // Inject the callback only. Never terminate a system process.
            shell.webViewWebContentProcessDidTerminate(web)
        case "respondRecovery":
            guard let prompt = shell.recoveryPrompt, let accept = input["accept"] as? Bool else {
                throw RuntimeError("No recovery prompt or missing accept flag")
            }
            prompt.buttons[accept ? 1 : 0].performClick(nil)
        case "close":
            if shell.dialogs.active != nil || shell.files.panel != nil || shell.recoveryPrompt != nil {
                _ = shell.windowShouldClose(window)
            } else { window.performClose(nil) }
        case "show": shell.showPrimaryWindow()
        case "minimize": window.miniaturize(nil)
        case "key":
            try sendKey(input, to: shell.files.panel ?? shell.dialogs.active?.window ?? window)
        case "snapshot":
            let image = try await web.takeSnapshot(configuration: nil)
            guard let data = image.tiffRepresentation, let rep = NSBitmapImageRep(data: data),
                  let png = rep.representation(using: .png, properties: [:]) else { throw RuntimeError("Snapshot unavailable") }
            let file = folder.appendingPathComponent("web-\(input["id"] as! Int)-\(UUID().uuidString).png")
            try png.write(to: file, options: .atomic)
            return file.path
        case "quit": break
        default: throw RuntimeError("Unknown action")
        }
        return true
    }

    private func sendKey(_ input: [String: Any], to window: NSWindow) throws {
        let key = input["key"] as? String ?? ""
        let special: [String: (String, UInt16)] = [
            "Escape": ("\u{1b}",53), "Tab": ("\t",48), "Enter": ("\r",36), "Backspace": ("\u{7f}",51),
            "ArrowLeft": ("\u{f702}",123), "ArrowRight": ("\u{f703}",124), "ArrowUp": ("\u{f700}",126),
            "ArrowDown": ("\u{f701}",125), "Space": (" ",49), "=": ("=",24), "-": ("-",27), "+": ("+",24),
        ]
        let letters = Array("asdfhgzxcv bqwerty123465=97-80]ou[ip\rlj'k;\\,/nm.\t ")
        let plain = key.lowercased()
        guard let (chars, code) = special[key] ?? letters.firstIndex(where: { String($0) == plain }).map({ (plain, UInt16($0)) }) else {
            throw RuntimeError("Unsupported key")
        }
        var flags: NSEvent.ModifierFlags = []
        if key.hasPrefix("Arrow") { flags = [.numericPad, .function] }
        let known: [String: NSEvent.ModifierFlags] = ["command": .command, "control": .control, "option": .option, "shift": .shift]
        for name in input["modifiers"] as? [String] ?? [] {
            guard let flag = known[name] else { throw RuntimeError("Unsupported modifier") }
            flags.insert(flag)
        }
        let text = flags.contains(.shift) ? chars.uppercased() : chars
        for kind in [NSEvent.EventType.keyDown, .keyUp] {
            guard let event = NSEvent.keyEvent(with: kind, location: .zero, modifierFlags: flags,
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: text, charactersIgnoringModifiers: text, isARepeat: false, keyCode: code) else {
                throw RuntimeError("No native key event")
            }
            NSApp.sendEvent(event)
        }
    }
}
