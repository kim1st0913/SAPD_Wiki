import Cocoa
import Darwin
import Foundation
import WebKit

private let bundleIdentifier = "com.sapd.wiki.macos"
private let appDisplayName = "SAPD Wiki"
private let fallbackDisplayVersion = "0.5.0"
private let wrapperLogName = "app-wrapper.log"
private let runtimeFingerprintName = ".sapd-runtime-fingerprint"
private let backendGracefulShutdownTimeout: TimeInterval = 12.0
private let backendShutdownPollInterval: TimeInterval = 0.1

private enum DesktopSettingsBridge {
    static let get = "sapdSettingsGet"
    static let chooseDataRoot = "sapdSettingsChooseDataRoot"
    static let chooseImportDirectory = "sapdSettingsChooseImportDirectory"
    static let chooseDownloadDirectory = "sapdSettingsChooseDownloadDirectory"
    static let messageNames = [get, chooseDataRoot, chooseImportDirectory, chooseDownloadDirectory]

    static let userScript = """
    (() => {
      const handlers = window.webkit.messageHandlers;
      const desktop = Object.freeze({
        platform: "darwin",
        isDesktop: true,
        getSettings: () => handlers.\(get).postMessage(null),
        chooseDataRoot: () => handlers.\(chooseDataRoot).postMessage(null),
        chooseImportDirectory: () => handlers.\(chooseImportDirectory).postMessage(null),
        chooseDownloadDirectory: () => handlers.\(chooseDownloadDirectory).postMessage(null)
      });
      Object.defineProperty(window, "sapdDesktop", {
        configurable: false,
        enumerable: true,
        writable: false,
        value: desktop
      });
    })();
    """
}

private func currentDisplayVersion() -> String {
    let value = (Bundle.main.object(forInfoDictionaryKey: "SAPDWikiDisplayVersion") as? String ?? fallbackDisplayVersion)
        .trimmingCharacters(in: .whitespacesAndNewlines)
    return value.isEmpty ? fallbackDisplayVersion : value
}

private func windowDisplayTitle() -> String {
    "\(appDisplayName) \(currentDisplayVersion())"
}

private func currentLicenseMode() -> String {
    let value = (Bundle.main.object(forInfoDictionaryKey: "SAPDWikiLicenseMode") as? String ?? "license")
        .trimmingCharacters(in: .whitespacesAndNewlines)
        .lowercased()
    switch value {
    case "no-license", "none", "disabled", "open":
        return "no-license"
    default:
        return "license"
    }
}

fileprivate struct LicenseState: Sendable {
    let state: String
    let displayText: String
    let expiresAt: Date?
    let remainingDays: Int?

    var isActivated: Bool {
        state == "activated"
    }

    var isExpired: Bool {
        state == "expired"
    }

    var canSkip: Bool {
        state == "not_started" || state == "trial"
    }
}

fileprivate enum LicenseStore {
    private static let validPasscode = "Passc0de"
    private static let activatedKey = "SAPDWiki.LicenseActivated"
    private static let trialStartedAtKey = "SAPDWiki.TrialStartedAt"
    private static let trialExpiresAtKey = "SAPDWiki.TrialExpiresAt"
    private static let activatedAtKey = "SAPDWiki.LicenseActivatedAt"
    private static let trialDays = 30

    private static var isEnabled: Bool {
        currentLicenseMode() == "license"
    }

    static func currentState(now: Date = Date()) -> LicenseState {
        guard isEnabled else {
            return LicenseState(state: "open", displayText: "无限制版", expiresAt: nil, remainingDays: nil)
        }

        let defaults = UserDefaults.standard
        if defaults.bool(forKey: activatedKey) {
            return LicenseState(state: "activated", displayText: "已激活", expiresAt: nil, remainingDays: nil)
        }

        guard let expiresAt = defaults.object(forKey: trialExpiresAtKey) as? Date else {
            return LicenseState(state: "not_started", displayText: "未授权", expiresAt: nil, remainingDays: nil)
        }

        let remainingSeconds = expiresAt.timeIntervalSince(now)
        guard remainingSeconds > 0 else {
            return LicenseState(state: "expired", displayText: "授权已到期", expiresAt: expiresAt, remainingDays: 0)
        }

        let remainingDays = max(1, Int(ceil(remainingSeconds / 86_400)))
        return LicenseState(
            state: "trial",
            displayText: "使用有效期至 \(dateOnlyString(expiresAt))（剩余\(remainingDays)d）",
            expiresAt: expiresAt,
            remainingDays: remainingDays
        )
    }

    @MainActor
    static func ensureUsableLicense() throws -> LicenseState {
        guard isEnabled else {
            return currentState()
        }

        while true {
            let state = currentState()
            if state.isActivated {
                return state
            }

            switch promptForLicense(state: state) {
            case .activated:
                activate()
                return currentState()
            case .skipped:
                guard state.canSkip else {
                    continue
                }
                if state.state == "not_started" {
                    startTrial()
                }
                return currentState()
            case .cancelled:
                throw RuntimeError("授权未完成。")
            }
        }
    }

    static func currentStatusPayload(now: Date = Date()) -> [String: Any] {
        let state = currentState(now: now)
        var payload: [String: Any] = [
            "state": state.state,
            "display_text": state.displayText,
            "activated": state.isActivated,
            "can_skip": state.canSkip,
            "trial_days": trialDays,
            "license_mode": currentLicenseMode(),
            "enabled": isEnabled,
        ]
        if let expiresAt = state.expiresAt {
            payload["expires_at"] = ISO8601DateFormatter().string(from: expiresAt)
            payload["expires_on"] = dateOnlyString(expiresAt)
        }
        if let remainingDays = state.remainingDays {
            payload["remaining_days"] = remainingDays
        }
        return payload
    }

    private static func startTrial(now: Date = Date()) {
        let expiresAt = now.addingTimeInterval(TimeInterval(trialDays * 86_400))
        let defaults = UserDefaults.standard
        defaults.set(now, forKey: trialStartedAtKey)
        defaults.set(expiresAt, forKey: trialExpiresAtKey)
        AppWrapperLogger.write("license trial started expiresAt=\(ISO8601DateFormatter().string(from: expiresAt))")
    }

    private static func activate(now: Date = Date()) {
        let defaults = UserDefaults.standard
        defaults.set(true, forKey: activatedKey)
        defaults.set(now, forKey: activatedAtKey)
        AppWrapperLogger.write("license activated")
    }

    private static func dateOnlyString(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    private enum PromptResult {
        case activated
        case skipped
        case cancelled
    }

    @MainActor
    private static func promptForLicense(state: LicenseState) -> PromptResult {
        let panel = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 480, height: 224),
            styleMask: [.titled],
            backing: .buffered,
            defer: false
        )
        panel.title = "SAPD Wiki 授权"
        panel.isReleasedWhenClosed = false
        panel.center()

        let titleLabel = NSTextField(labelWithString: state.isExpired ? "授权已到期，请输入授权码" : "请输入 SAPD Wiki 授权码")
        titleLabel.font = .systemFont(ofSize: 18, weight: .semibold)

        let message = state.isExpired
            ? "试用期已结束，输入正确授权码后可继续使用。"
            : "不知道授权码时可以跳过输入，App 将开启或继续 30 天试用。"
        let messageLabel = NSTextField(labelWithString: message)
        messageLabel.font = .systemFont(ofSize: 12)
        messageLabel.textColor = .secondaryLabelColor
        messageLabel.lineBreakMode = .byWordWrapping
        messageLabel.maximumNumberOfLines = 2

        let codeField = NSSecureTextField()
        codeField.placeholderString = "授权码"
        codeField.font = .systemFont(ofSize: 14)
        codeField.translatesAutoresizingMaskIntoConstraints = false

        let statusLabel = NSTextField(labelWithString: state.displayText)
        statusLabel.font = .systemFont(ofSize: 12)
        statusLabel.textColor = state.isExpired ? .systemRed : .secondaryLabelColor

        let errorLabel = NSTextField(labelWithString: "")
        errorLabel.font = .systemFont(ofSize: 12)
        errorLabel.textColor = .systemRed
        errorLabel.maximumNumberOfLines = 1

        var result = PromptResult.cancelled
        let skipButton = NSButton(title: "跳过输入", target: nil, action: nil)
        skipButton.bezelStyle = .rounded
        skipButton.isEnabled = state.canSkip
        skipButton.toolTip = state.canSkip ? "进入 30 天试用" : "试用已到期，必须输入授权码"

        let confirmButton = NSButton(title: "确认", target: nil, action: nil)
        confirmButton.bezelStyle = .rounded
        confirmButton.keyEquivalent = "\r"

        let skipAction = ActionSleeve {
            result = .skipped
            NSApp.stopModal()
        }
        let confirmAction = ActionSleeve {
            let code = codeField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            guard code == validPasscode else {
                errorLabel.stringValue = "授权码不正确。"
                return
            }
            result = .activated
            NSApp.stopModal()
        }
        skipButton.target = skipAction
        skipButton.action = #selector(ActionSleeve.invoke(_:))
        confirmButton.target = confirmAction
        confirmButton.action = #selector(ActionSleeve.invoke(_:))

        let buttonRow = NSStackView(views: [skipButton, NSView(), confirmButton])
        buttonRow.orientation = .horizontal
        buttonRow.alignment = .centerY
        buttonRow.distribution = .fill
        buttonRow.spacing = 12

        let stack = NSStackView(views: [titleLabel, messageLabel, codeField, statusLabel, errorLabel, buttonRow])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false

        let contentView = NSView()
        contentView.addSubview(stack)
        panel.contentView = contentView
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 22),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: contentView.bottomAnchor, constant: -18),
            codeField.widthAnchor.constraint(equalTo: stack.widthAnchor),
            buttonRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
        ])

        panel.makeKeyAndOrderFront(nil)
        codeField.becomeFirstResponder()
        let actionSleeves = [skipAction, confirmAction]
        _ = withExtendedLifetime(actionSleeves) {
            NSApp.runModal(for: panel)
        }
        panel.orderOut(nil)
        return result
    }
}

private final class ActionSleeve: NSObject {
    private let action: () -> Void

    init(action: @escaping () -> Void) {
        self.action = action
    }

    @objc func invoke(_ sender: Any?) {
        action()
    }
}

fileprivate struct AppSettings: Sendable {
    let dataRoot: URL
    let importDirectory: URL
    let downloadDirectory: URL
}

@MainActor
fileprivate enum AppSettingsStore {
    private static let dataRootFolderName = "SAPDWiki"
    private static let dataRootKey = "SAPDWiki.DataRootPath"
    private static let importDirectoryKey = "SAPDWiki.ImportDirectoryPath"
    private static let downloadDirectoryKey = "SAPDWiki.DownloadDirectoryPath"

    static func load() -> AppSettings? {
        let defaults = UserDefaults.standard
        let dataRootPath = (defaults.string(forKey: dataRootKey) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let downloadPath = (defaults.string(forKey: downloadDirectoryKey) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !dataRootPath.isEmpty, !downloadPath.isEmpty else {
            return nil
        }
        let dataRoot = URL(fileURLWithPath: dataRootPath, isDirectory: true).standardizedFileURL
        let importPath = (defaults.string(forKey: importDirectoryKey) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let importDirectory = importPath.isEmpty
            ? defaultImportDirectory(for: dataRoot)
            : URL(fileURLWithPath: importPath, isDirectory: true).standardizedFileURL
        if importPath.isEmpty {
            defaults.set(importDirectory.path, forKey: importDirectoryKey)
        }
        var downloadDirectory = URL(fileURLWithPath: downloadPath, isDirectory: true).standardizedFileURL
        if downloadDirectory.path == legacyDefaultDownloadDirectory().path {
            downloadDirectory = defaultDownloadDirectory(for: dataRoot)
            defaults.set(downloadDirectory.path, forKey: downloadDirectoryKey)
        }
        return AppSettings(
            dataRoot: dataRoot,
            importDirectory: importDirectory,
            downloadDirectory: downloadDirectory
        )
    }

    // Older installs can have custom directories only in Runtime/config.
    // A non-default native selection, including an explicit reset, wins.
    private static let selectedRootKey = "SAPDWiki.ExplicitDirectoryRoot"

    static func preservingDirectories(_ settings: AppSettings) throws -> AppSettings {
        let root = settings.dataRoot
        guard UserDefaults.standard.string(forKey: selectedRootKey) != root.path else { return settings }
        let paths = try RuntimePreferences.priorDirectories(runtimeRoot: root.appendingPathComponent("Runtime"))
        return AppSettings(
            dataRoot: root,
            importDirectory: isDefaultImportDirectory(settings.importDirectory, for: root)
                ? (paths["import_dir"] ?? settings.importDirectory) : settings.importDirectory,
            downloadDirectory: isDefaultDownloadDirectory(settings.downloadDirectory, for: root)
                ? (paths["download_dir"] ?? settings.downloadDirectory) : settings.downloadDirectory
        )
    }

    static func ensureConfigured() throws -> AppSettings {
        if let saved = load() {
            let settings = try preservingDirectories(saved)
            try ensureDirectories(for: settings)
            save(settings)
            return settings
        }

        let alert = NSAlert()
        alert.messageText = "首次启动需要设置 App 保存位置"
        alert.informativeText = "请选择 App 保存位置。SAPD Wiki 会在该位置下创建 SAPDWiki 文件夹，并分别管理文件上传路径、文件下载路径和 Runtime。"
        alert.addButton(withTitle: "开始设置")
        alert.addButton(withTitle: "取消")
        guard alert.runModal() == .alertFirstButtonReturn else {
            throw RuntimeError("已取消首次启动路径设置。")
        }

        return try promptForSettings(existing: nil)
    }

    static func promptForSettings(existing: AppSettings?) throws -> AppSettings {
        let selectedParent = try chooseDirectory(
            title: "选择 App 保存位置",
            message: "系统会在所选位置下创建 SAPDWiki 文件夹，并分别管理文件上传路径、文件下载路径和 Runtime。",
            defaultURL: existing.map { parentDirectoryForDataRoot($0.dataRoot) } ?? defaultDataRootParent()
        )
        let dataRoot = dataRoot(forSelectedDirectory: selectedParent)
        let shouldMoveImport = existing.map { isDefaultImportDirectory($0.importDirectory, for: $0.dataRoot) } ?? true
        let shouldMoveDownload = existing.map { isDefaultDownloadDirectory($0.downloadDirectory, for: $0.dataRoot) } ?? true
        let importDirectory = shouldMoveImport ? defaultImportDirectory(for: dataRoot) : existing?.importDirectory ?? defaultImportDirectory(for: dataRoot)
        let downloadDirectory = shouldMoveDownload ? defaultDownloadDirectory(for: dataRoot) : existing?.downloadDirectory ?? defaultDownloadDirectory(for: dataRoot)
        let settings = try preservingDirectories(AppSettings(dataRoot: dataRoot, importDirectory: importDirectory,
                                                              downloadDirectory: downloadDirectory))
        try ensureDirectories(for: settings)
        save(settings)
        return settings
    }

    static func save(_ settings: AppSettings, explicit: Bool = false) {
        let defaults = UserDefaults.standard
        if explicit { defaults.set(settings.dataRoot.path, forKey: selectedRootKey) }
        defaults.set(settings.dataRoot.path, forKey: dataRootKey)
        defaults.set(settings.importDirectory.path, forKey: importDirectoryKey)
        defaults.set(settings.downloadDirectory.path, forKey: downloadDirectoryKey)
    }

    static func ensureDirectories(for settings: AppSettings) throws {
        try FileManager.default.createDirectory(at: settings.dataRoot, withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: settings.importDirectory, withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: settings.importDirectory.appendingPathComponent("maturity-templates", isDirectory: true), withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: settings.importDirectory.appendingPathComponent("maturity-scores", isDirectory: true), withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: settings.downloadDirectory, withIntermediateDirectories: true)
        for category in ["maturity-reports", "maturity-scores", "maturity-templates", "issues", "diagnostics"] {
            try FileManager.default.createDirectory(at: settings.downloadDirectory.appendingPathComponent(category, isDirectory: true), withIntermediateDirectories: true)
        }
    }

    static func chooseDirectory(title: String, message: String, defaultURL: URL) throws -> URL {
        try? FileManager.default.createDirectory(at: defaultURL, withIntermediateDirectories: true)
        let panel = NSOpenPanel()
        panel.title = title
        panel.message = message
        panel.prompt = "选择"
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false
        panel.canCreateDirectories = true
        panel.directoryURL = defaultURL
        guard panel.runModal() == .OK, let url = panel.url else {
            throw RuntimeError("已取消路径选择。")
        }
        return url.standardizedFileURL
    }

    static func defaultSettings() -> AppSettings {
        let dataRoot = defaultDataRoot()
        return AppSettings(
            dataRoot: dataRoot,
            importDirectory: defaultImportDirectory(for: dataRoot),
            downloadDirectory: defaultDownloadDirectory(for: dataRoot)
        )
    }

    static func defaultImportDirectory(for dataRoot: URL) -> URL {
        dataRoot.appendingPathComponent("import", isDirectory: true).standardizedFileURL
    }

    static func defaultDownloadDirectory(for dataRoot: URL) -> URL {
        dataRoot.appendingPathComponent("export", isDirectory: true).standardizedFileURL
    }

    static func dataRoot(forSelectedDirectory selectedDirectory: URL) -> URL {
        let standardized = selectedDirectory.standardizedFileURL
        if standardized.lastPathComponent == dataRootFolderName {
            return standardized
        }
        return standardized.appendingPathComponent(dataRootFolderName, isDirectory: true).standardizedFileURL
    }

    static func parentDirectoryForDataRoot(_ dataRoot: URL) -> URL {
        let standardized = dataRoot.standardizedFileURL
        if standardized.lastPathComponent == dataRootFolderName {
            return standardized.deletingLastPathComponent()
        }
        return standardized
    }

    static func isDefaultDownloadDirectory(_ downloadDirectory: URL, for dataRoot: URL) -> Bool {
        downloadDirectory.standardizedFileURL.path == defaultDownloadDirectory(for: dataRoot).path
            || downloadDirectory.standardizedFileURL.path == legacyDefaultDownloadDirectory().path
    }

    static func isDefaultImportDirectory(_ importDirectory: URL, for dataRoot: URL) -> Bool {
        importDirectory.standardizedFileURL.path == defaultImportDirectory(for: dataRoot).path
    }

    private static func defaultDataRoot() -> URL {
        dataRoot(forSelectedDirectory: defaultDataRootParent())
    }

    private static func defaultDataRootParent() -> URL {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser
        return documents.standardizedFileURL
    }

    private static func legacyDefaultDownloadDirectory() -> URL {
        let downloads = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Downloads", isDirectory: true)
        return downloads.appendingPathComponent(appDisplayName, isDirectory: true)
    }
}

final class RuntimeInstaller {
    private let fileManager = FileManager.default
    private let settings: AppSettings

    fileprivate init(settings: AppSettings) {
        self.settings = settings
    }

    func prepareRuntime() throws -> URL {
        guard let sourceRuntime = Bundle.main.resourceURL?.appendingPathComponent("Runtime") else {
            throw RuntimeError("Cannot locate bundled runtime resources.")
        }
        guard fileManager.fileExists(atPath: sourceRuntime.path) else {
            throw RuntimeError("Bundled runtime is missing at \(sourceRuntime.path).")
        }
        try RuntimeIntegrity.validateRequiredContentAssetDatabase(root: sourceRuntime)
        if Bundle.main.bundleURL.pathExtension == "app" {
            try RuntimeIntegrity.validateConfirmedData(root: sourceRuntime)
        }

        AppWrapperLogger.write("prepare-runtime start source=\(sourceRuntime.path)")
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(settings.dataRoot)
        let runtimeRoot = settings.dataRoot.appendingPathComponent("Runtime", isDirectory: true)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(runtimeRoot)
        try fileManager.createDirectory(at: settings.dataRoot, withIntermediateDirectories: true)
        try fileManager.createDirectory(at: settings.downloadDirectory, withIntermediateDirectories: true)
        try fileManager.createDirectory(at: runtimeRoot, withIntermediateDirectories: true)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(runtimeRoot)

        try RuntimeUpdate.locked(runtimeRoot) {
            func finish() throws {
                try seedUserDataIfNeeded(from: sourceRuntime, to: runtimeRoot)
                try seedMaturityReportsIfNeeded(from: sourceRuntime, to: runtimeRoot)
                try writeRuntimePreferences(to: runtimeRoot)
                try fileManager.createDirectory(at: runtimeRoot.appendingPathComponent("logs", isDirectory: true),
                                                withIntermediateDirectories: true)
            }
            if runtimeIsCurrent(sourceRoot: sourceRuntime, targetRoot: runtimeRoot) {
                try RuntimeIntegrity.validateInstalledData(root: runtimeRoot)
                try RuntimePreferences.prepareConfiguration(sourceRoot: sourceRuntime, runtimeRoot: runtimeRoot, refresh: false)
                try finish()
                AppWrapperLogger.write("prepare-runtime reuse-current-runtime")
            } else {
                try RuntimeUpdate.refresh(sourceRoot: sourceRuntime, runtimeRoot: runtimeRoot, finish: finish)
            }
        }
        clearQuarantineRecursively(at: runtimeRoot)

        let backend = runtimeRoot.appendingPathComponent("SAPD-Wiki-Backend")
        chmod(backend.path, S_IRUSR | S_IWUSR | S_IXUSR | S_IRGRP | S_IXGRP | S_IROTH | S_IXOTH)
        AppWrapperLogger.write("prepare-runtime done runtime=\(runtimeRoot.path)")
        return runtimeRoot
    }

    private func runtimeIsCurrent(sourceRoot: URL, targetRoot: URL) -> Bool {
        let sourceFingerprint = readTrimmed(sourceRoot.appendingPathComponent(runtimeFingerprintName))
        let targetFingerprint = readTrimmed(targetRoot.appendingPathComponent(runtimeFingerprintName))
        guard !sourceFingerprint.isEmpty, sourceFingerprint == targetFingerprint else {
            return false
        }
        for relativePath in ["SAPD-Wiki-Backend", "app/frontend-dist/index.html", "config/app-config.json", "data/base/base-manifest.json"] {
            if !fileManager.fileExists(atPath: targetRoot.appendingPathComponent(relativePath).path) {
                return false
            }
        }
        if fileManager.fileExists(atPath: sourceRoot.appendingPathComponent("_internal").path),
           !fileManager.fileExists(atPath: targetRoot.appendingPathComponent("_internal").path) {
            return false
        }
        return true
    }

    private func readTrimmed(_ url: URL) -> String {
        guard let data = try? Data(contentsOf: url), let value = String(data: data, encoding: .utf8) else {
            return ""
        }
        return value.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func clearQuarantineRecursively(at root: URL) {
        var urls = [root]
        if let enumerator = fileManager.enumerator(
            at: root,
            includingPropertiesForKeys: nil,
            options: [],
            errorHandler: { url, error in
                AppWrapperLogger.write("prepare-runtime quarantine-enumeration-warning path=\(url.path) error=\(error.localizedDescription)")
                return true
            }
        ) {
            let userData = root.appendingPathComponent("data/user").path
            for case let url as URL in enumerator {
                if url.path == userData {
                    enumerator.skipDescendants()
                    continue
                }
                urls.append(url)
            }
        }

        var removed = 0
        var failures = 0
        for url in urls {
            let result = url.path.withCString { path in
                removexattr(path, "com.apple.quarantine", XATTR_NOFOLLOW)
            }
            if result == 0 {
                removed += 1
            } else if errno != ENOATTR {
                failures += 1
            }
        }
        AppWrapperLogger.write("prepare-runtime quarantine-clear removed=\(removed) failures=\(failures)")
    }

    private func writeRuntimePreferences(to runtimeRoot: URL) throws {
        let configURL = runtimeRoot.appendingPathComponent("config/app-config.json")
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(configURL)
        guard fileManager.fileExists(atPath: configURL.path) else {
            throw RuntimeError("Runtime config is missing at \(configURL.path).")
        }

        let data = try Data(contentsOf: configURL)
        var object = (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
        object["app_data_root"] = settings.dataRoot.path
        object["download_dir"] = settings.downloadDirectory.path
        object["import_dir"] = settings.importDirectory.path
        object["runtime_root"] = runtimeRoot.path
        object["user_database_path"] = runtimeRoot
            .appendingPathComponent("data/user/sapd_wiki_user.sqlite3")
            .path
        object["license"] = LicenseStore.currentStatusPayload()

        let output = try JSONSerialization.data(withJSONObject: object, options: [.prettyPrinted, .sortedKeys])
        try output.write(to: configURL, options: .atomic)
        AppWrapperLogger.write("prepare-runtime config-updated dataRoot=\(settings.dataRoot.path) importDir=\(settings.importDirectory.path) downloadDir=\(settings.downloadDirectory.path) licenseState=\(LicenseStore.currentState().state)")
    }

    private func seedUserDataIfNeeded(from sourceRoot: URL, to targetRoot: URL) throws {
        let sourceUser = sourceRoot.appendingPathComponent("data/user", isDirectory: true)
        let targetUser = targetRoot.appendingPathComponent("data/user", isDirectory: true)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(targetUser)
        try fileManager.createDirectory(at: targetUser, withIntermediateDirectories: true)
        let sourceDB = sourceUser.appendingPathComponent("sapd_wiki_user.sqlite3")
        let targetDB = targetUser.appendingPathComponent("sapd_wiki_user.sqlite3")
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(targetDB)
        if !fileManager.fileExists(atPath: targetDB.path) {
            for suffix in ["-wal", "-shm", "-journal"] {
                let sidecar = URL(fileURLWithPath: targetDB.path + suffix)
                try RuntimeIntegrity.rejectSymbolicLinksInWritePath(sidecar)
                if fileManager.fileExists(atPath: sidecar.path) {
                    throw RuntimeError("用户库文件不完整。请保留原目录并恢复原库，未填入空库。")
                }
            }
        }
        guard fileManager.fileExists(atPath: sourceDB.path) else {
            AppWrapperLogger.write("prepare-runtime user-db-seed-skipped missing-source=\(sourceDB.path)")
            return
        }

        let sourceFingerprint = readTrimmed(sourceRoot.appendingPathComponent(runtimeFingerprintName))
        let targetExists = fileManager.fileExists(atPath: targetDB.path)
        guard !targetExists else {
            AppWrapperLogger.write("prepare-runtime user-db-reuse path=\(targetDB.path)")
            return
        }

        try fileManager.copyItem(at: sourceDB, to: targetDB)
        if !sourceFingerprint.isEmpty {
            try sourceFingerprint.write(
                to: targetUser.appendingPathComponent(".sapd-user-db-created-from-runtime"),
                atomically: true,
                encoding: .utf8
            )
        }
        AppWrapperLogger.write("prepare-runtime user-db-created-from-template path=\(targetDB.path) fingerprint=\(sourceFingerprint)")
    }

    private func seedMaturityReportsIfNeeded(from sourceRoot: URL, to targetRoot: URL) throws {
        let sourceReports = sourceRoot.appendingPathComponent("app/maturity-reports", isDirectory: true)
        guard fileManager.fileExists(atPath: sourceReports.path) else {
            AppWrapperLogger.write("prepare-runtime maturity-report-seed-skipped missing-source=\(sourceReports.path)")
            return
        }

        let targetReports = targetRoot.appendingPathComponent("data/user/maturity-reports", isDirectory: true)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(targetReports)
        guard !fileManager.fileExists(atPath: targetReports.path) else {
            AppWrapperLogger.write("prepare-runtime maturity-report-seed-preserved path=\(targetReports.path)")
            return
        }

        try fileManager.createDirectory(at: targetReports.deletingLastPathComponent(), withIntermediateDirectories: true)
        try fileManager.copyItem(at: sourceReports, to: targetReports)
        AppWrapperLogger.write("prepare-runtime maturity-report-seed-created path=\(targetReports.path)")
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    private(set) var window: NSWindow?
    private(set) var webView: WKWebView?
    private let workspace = DesktopWorkspace()
    let dialogs = DesktopDialogs()
    let files = DesktopFiles()
    var downloadDirectory: URL {
        (settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()).downloadDirectory
    }
    private var backendProcess: Process?
    private var runtimeRoot: URL?
    private var isTerminating = false
    private var interruptedOrigin: URL?
    private(set) var recoveryPrompt: NSAlert?
    #if SAPD_DESKTOP_PROBE
    var probeCloseState: DesktopCloseState { workspace.closeState }
    #endif
    private var settings: AppSettings?
    #if SAPD_DESKTOP_PROBE
    func configureProbeWorkspace(_ root: URL) throws {
        // Foundation standardizes /private/tmp as /tmp, which is a symlink. Keep
        // the validated physical path instead of weakening production file guards.
        let paths = AppSettings(dataRoot: root, importDirectory: root.appendingPathComponent("import"),
                                downloadDirectory: root.appendingPathComponent("export"))
        for directory in [paths.importDirectory, paths.downloadDirectory] {
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(directory)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        }
        settings = paths
    }
    #endif

    private var settingsWindow: NSWindow?
    private var settingsDataRootField: NSTextField?
    private var settingsImportField: NSTextField?
    private var settingsDownloadField: NSTextField?
    private var settingsRuntimeField: NSTextField?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        configureMainMenu()
        createWindow()
        do {
            _ = try LicenseStore.ensureUsableLicense()
            let settings = try AppSettingsStore.ensureConfigured()
            self.settings = settings
            launchBackend(settings: settings)
        } catch {
            showStatus("启动已暂停：\(error.localizedDescription)。请重新打开 SAPD Wiki 完成授权或设置。")
        }
    }

    private func launchBackend(settings: AppSettings) {
        showStatus("正在准备本地运行环境...")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                AppWrapperLogger.write("launch-backend start")
                let runtimeRoot = try RuntimeInstaller(settings: settings).prepareRuntime()
                AppDelegate.terminateExistingBackends(runtimeRoot: runtimeRoot)
                DispatchQueue.main.async {
                    guard let delegate = NSApp.delegate as? AppDelegate, !delegate.isTerminating else {
                        return
                    }
                    do {
                        let process = try AppDelegate.startBackend(runtimeRoot: runtimeRoot)
                        delegate.runtimeRoot = runtimeRoot
                        delegate.backendProcess = process
                        delegate.waitForBackendAndLoad(runtimeRoot: runtimeRoot, process: process)
                    } catch {
                        AppWrapperLogger.write("launch-backend failed error=\(error.localizedDescription)")
                        delegate.showStatus("启动失败：\(error.localizedDescription)")
                    }
                }
            } catch {
                AppWrapperLogger.write("launch-backend failed error=\(error.localizedDescription)")
                DispatchQueue.main.async {
                    guard let delegate = NSApp.delegate as? AppDelegate, !delegate.isTerminating else {
                        return
                    }
                    delegate.showStatus("启动失败：\(error.localizedDescription)")
                }
            }
        }
    }

    private func waitForBackendAndLoad(runtimeRoot: URL, process: Process) {
        DispatchQueue.global(qos: .userInitiated).async {
            let result = Result { try AppDelegate.waitForBackend(runtimeRoot: runtimeRoot, process: process) }
            DispatchQueue.main.async {
                guard let delegate = NSApp.delegate as? AppDelegate,
                      delegate.backendProcess === process,
                      !delegate.isTerminating
                else {
                    return
                }
                switch result {
                case .success(let url):
                    AppWrapperLogger.write("launch-backend ready url=\(url.absoluteString)")
                    if RuntimePreferences.legacyFallback(runtimeRoot: runtimeRoot, url: url,
                                                         requested: process.arguments?.contains("--maturity-compatibility") == true) {
                        let alert = NSAlert()
                        alert.messageText = "本次使用备用入口，可能看不到旧项目"
                        alert.informativeText = "旧项目保存在原应用的常用入口。请先退出，关闭占用该入口的其他窗口，再重新打开原应用。若继续查看，请核对项目后再编辑，避免重复创建。"
                        alert.addButton(withTitle: "退出应用")
                        alert.addButton(withTitle: "继续查看")
                        if alert.runModal() != .alertSecondButtonReturn {
                            NSApp.terminate(nil)
                            return
                        }
                    }
                    delegate.load(url: url)
                case .failure(let error):
                    AppWrapperLogger.write("launch-backend failed error=\(error.localizedDescription)")
                    delegate.stopBackend()
                    delegate.showStatus("启动失败：\(error.localizedDescription)")
                }
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showPrimaryWindow()
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        isTerminating = true
        workspace.closeState.cancel()
        dismissRecoveryPrompt()
        files.cancelOpenPanel()
        dialogs.setOrigin(nil)
        workspace.remember(window)
        stopBackend()
    }

    func createWindow(dataStore: WKWebsiteDataStore = .default()) {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = dataStore
        DesktopWorkspace.configure(configuration)
        for messageName in DesktopSettingsBridge.messageNames {
            configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: messageName)
        }
        configuration.userContentController.addUserScript(WKUserScript(
            source: DesktopSettingsBridge.userScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.pageZoom = 1
        self.webView = webView

        let window = NSWindow(
            contentRect: NSRect(origin: .zero, size: DesktopGeometry.preferredContent),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = windowDisplayTitle()
        window.isReleasedWhenClosed = false
        window.animationBehavior = .documentWindow
        window.contentView = webView
        window.initialFirstResponder = webView
        configureToolbar(for: window)
        workspace.fit(window, restore: true)
        self.window = window
        window.delegate = self
        showPrimaryWindow()
    }

    private func configureToolbar(for window: NSWindow) {
        let toolbar = NSToolbar(identifier: ToolbarIdentifiers.main)
        toolbar.delegate = self
        toolbar.displayMode = .iconOnly
        toolbar.allowsUserCustomization = false
        toolbar.autosavesConfiguration = false
        window.toolbar = toolbar
    }

    func configureMainMenu() {
        let mainMenu = NSMenu(title: "Main Menu")

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu(title: appDisplayName)
        appMenuItem.submenu = appMenu

        addMenuItem(to: appMenu, title: "系统设置...", action: #selector(openSettings(_:)), keyEquivalent: ",")
        appMenu.addItem(.separator())
        addMenuItem(to: appMenu, title: "退出 SAPD Wiki", action: #selector(quitApp(_:)), keyEquivalent: "q")

        DesktopWorkspace.addEditMenu(to: mainMenu)
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "窗口")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        addMenuItem(to: windowMenu, title: "显示主窗口", action: #selector(showMainWindow(_:)), keyEquivalent: "0")
        windowMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.command, .control]
        NSApp.windowsMenu = windowMenu

        NSApp.mainMenu = mainMenu
    }

    @discardableResult
    private func addMenuItem(to menu: NSMenu, title: String, action: Selector, keyEquivalent: String) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: keyEquivalent)
        item.target = self
        menu.addItem(item)
        return item
    }

    @objc private func openSettings(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        settings = current
        AppSettingsStore.save(current)
        try? AppSettingsStore.ensureDirectories(for: current)

        if let settingsWindow {
            refreshSettingsFields()
            settingsWindow.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            return
        }

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 860, height: 516),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        window.title = "系统设置"
        window.isReleasedWhenClosed = false
        window.center()

        let contentView = NSView()
        contentView.translatesAutoresizingMaskIntoConstraints = false

        let titleLabel = NSTextField(labelWithString: "SAPD Wiki 系统设置")
        titleLabel.font = .systemFont(ofSize: 18, weight: .semibold)

        let descriptionLabel = NSTextField(labelWithString: "上传和下载文件与 Runtime 分开管理；路径变更会在重启 SAPD Wiki 后完整生效。")
        descriptionLabel.font = .systemFont(ofSize: 12)
        descriptionLabel.textColor = .secondaryLabelColor

        let versionRow = settingsInfoRow(title: "当前版本", value: currentDisplayVersion())
        let dataRootRow = settingsPathRow(
            title: "App 保存位置",
            path: current.dataRoot.path,
            changeAction: #selector(changeDataRootPath(_:)),
            revealAction: #selector(revealDataRoot(_:))
        ) { field in
            self.settingsDataRootField = field
        }
        let importRow = settingsPathRow(
            title: "文件上传路径",
            path: current.importDirectory.path,
            changeAction: #selector(changeImportPath(_:)),
            revealAction: #selector(revealImportDirectory(_:))
        ) { field in
            self.settingsImportField = field
        }
        let downloadRow = settingsPathRow(
            title: "文件下载路径",
            path: current.downloadDirectory.path,
            changeAction: #selector(changeDownloadPath(_:)),
            revealAction: #selector(revealDownloadDirectory(_:))
        ) { field in
            self.settingsDownloadField = field
        }
        let runtimeRow = settingsPathRow(
            title: "Runtime",
            path: current.dataRoot.appendingPathComponent("Runtime", isDirectory: true).path,
            changeAction: nil,
            revealAction: #selector(revealRuntimeDirectory(_:))
        ) { field in
            self.settingsRuntimeField = field
        }

        let runtimeNote = NSTextField(labelWithString: "Runtime 保存用户数据库、报告历史和日志，请勿手动移动、改名或删除。")
        runtimeNote.font = .systemFont(ofSize: 12)
        runtimeNote.textColor = .secondaryLabelColor

        let compatibility = NSButton(checkboxWithTitle: "使用兼容模式查看旧项目",
                                     target: self, action: #selector(changeCompatibility(_:)))
        compatibility.state = RuntimePreferences.compatibility ? .on : .off
        compatibility.identifier = NSUserInterfaceItemIdentifier("maturity-compatibility")
        let compatibilityNote = NSTextField(wrappingLabelWithString: "请先保存项目并重启应用。查看旧项目时，请用原应用和原入口打开。备用入口可能看不到旧项目。两个工作区分别保留，取消勾选后沿用原设置。")
        compatibilityNote.font = .systemFont(ofSize: 12)
        compatibilityNote.textColor = .secondaryLabelColor

        let doneButton = NSButton(title: "完成", target: self, action: #selector(closeSettingsWindow(_:)))
        doneButton.bezelStyle = .rounded
        doneButton.keyEquivalent = "\r"

        let buttonRow = NSStackView(views: [NSView(), doneButton])
        buttonRow.orientation = .horizontal
        buttonRow.alignment = .centerY
        buttonRow.distribution = .fill
        buttonRow.translatesAutoresizingMaskIntoConstraints = false

        let stack = NSStackView(views: [titleLabel, descriptionLabel, versionRow, dataRootRow, importRow, downloadRow, runtimeRow, runtimeNote, compatibility, compatibilityNote, buttonRow])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false

        contentView.addSubview(stack)
        window.contentView = contentView
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: contentView.topAnchor, constant: 22),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: contentView.bottomAnchor, constant: -20),
            versionRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            dataRootRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            importRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            downloadRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            runtimeRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
            runtimeNote.widthAnchor.constraint(equalTo: stack.widthAnchor),
            compatibilityNote.widthAnchor.constraint(equalTo: stack.widthAnchor),
            buttonRow.widthAnchor.constraint(equalTo: stack.widthAnchor),
        ])

        settingsWindow = window
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func settingsInfoRow(title: String, value: String) -> NSStackView {
        let titleLabel = NSTextField(labelWithString: title)
        titleLabel.font = .systemFont(ofSize: 13, weight: .semibold)
        titleLabel.widthAnchor.constraint(equalToConstant: 104).isActive = true

        let valueLabel = NSTextField(labelWithString: value)
        valueLabel.font = .systemFont(ofSize: 13, weight: .regular)
        valueLabel.textColor = .secondaryLabelColor
        valueLabel.lineBreakMode = .byTruncatingTail
        valueLabel.maximumNumberOfLines = 1
        valueLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        let row = NSStackView(views: [titleLabel, valueLabel])
        row.orientation = .horizontal
        row.alignment = .centerY
        row.spacing = 12
        row.distribution = .fill
        row.translatesAutoresizingMaskIntoConstraints = false
        return row
    }

    private func settingsPathRow(title: String, path: String, changeAction: Selector?, revealAction: Selector, fieldHandler: (NSTextField) -> Void) -> NSStackView {
        let titleLabel = NSTextField(labelWithString: title)
        titleLabel.font = .systemFont(ofSize: 13, weight: .semibold)
        titleLabel.widthAnchor.constraint(equalToConstant: 104).isActive = true

        let pathField = NSTextField(labelWithString: path)
        pathField.font = .monospacedSystemFont(ofSize: 12, weight: .regular)
        pathField.textColor = .secondaryLabelColor
        pathField.lineBreakMode = .byTruncatingMiddle
        pathField.maximumNumberOfLines = 1
        pathField.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        fieldHandler(pathField)

        let revealButton = NSButton(title: "在 Finder 中显示", target: self, action: revealAction)
        revealButton.bezelStyle = .rounded
        revealButton.setContentHuggingPriority(.required, for: .horizontal)

        var views: [NSView] = [titleLabel, pathField, revealButton]
        if let changeAction {
            let changeButton = NSButton(title: "更改", target: self, action: changeAction)
            changeButton.bezelStyle = .rounded
            changeButton.setContentHuggingPriority(.required, for: .horizontal)
            views.append(changeButton)
        }

        let row = NSStackView(views: views)
        row.orientation = .horizontal
        row.alignment = .centerY
        row.spacing = 12
        row.distribution = .fill
        row.translatesAutoresizingMaskIntoConstraints = false
        return row
    }

    @objc private func changeCompatibility(_ sender: NSButton) {
        UserDefaults.standard.set(sender.state == .on, forKey: RuntimePreferences.compatibilityKey)
    }

    @objc private func changeDataRootPath(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        do {
            let selectedParent = try AppSettingsStore.chooseDirectory(
                title: "选择 App 保存位置",
                message: "系统会在所选位置下创建 SAPDWiki 文件夹，并分别管理文件上传路径、文件下载路径和 Runtime。",
                defaultURL: AppSettingsStore.parentDirectoryForDataRoot(current.dataRoot)
            )
            let nextDataRoot = AppSettingsStore.dataRoot(forSelectedDirectory: selectedParent)
            let shouldMoveImport = AppSettingsStore.isDefaultImportDirectory(current.importDirectory, for: current.dataRoot)
            let shouldMoveDownload = AppSettingsStore.isDefaultDownloadDirectory(current.downloadDirectory, for: current.dataRoot)
            let nextImport = shouldMoveImport ? AppSettingsStore.defaultImportDirectory(for: nextDataRoot) : current.importDirectory
            let nextDownload = shouldMoveDownload ? AppSettingsStore.defaultDownloadDirectory(for: nextDataRoot) : current.downloadDirectory
            saveSettings(AppSettings(dataRoot: nextDataRoot, importDirectory: nextImport, downloadDirectory: nextDownload))
        } catch {
            AppWrapperLogger.write("settings data-root change cancelled-or-failed error=\(error.localizedDescription)")
        }
    }

    @objc private func changeImportPath(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        do {
            let nextImport = try AppSettingsStore.chooseDirectory(
                title: "选择文件上传路径",
                message: "模板和评分文件的选择器会默认从这里打开。",
                defaultURL: current.importDirectory
            )
            saveSettings(AppSettings(dataRoot: current.dataRoot, importDirectory: nextImport, downloadDirectory: current.downloadDirectory))
        } catch {
            AppWrapperLogger.write("settings import change cancelled-or-failed error=\(error.localizedDescription)")
        }
    }

    @objc private func changeDownloadPath(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        do {
            let nextDownload = try AppSettingsStore.chooseDirectory(
                title: "选择文件下载路径",
                message: "批注导出和后续文件导出会保存到这里。",
                defaultURL: current.downloadDirectory
            )
            saveSettings(AppSettings(dataRoot: current.dataRoot, importDirectory: current.importDirectory, downloadDirectory: nextDownload))
        } catch {
            AppWrapperLogger.write("settings download change cancelled-or-failed error=\(error.localizedDescription)")
        }
    }

    private func saveSettings(_ next: AppSettings) {
        settings = next
        AppSettingsStore.save(next, explicit: true)
        try? AppSettingsStore.ensureDirectories(for: next)
        refreshSettingsFields()
    }

    private func refreshSettingsFields() {
        guard let current = settings ?? AppSettingsStore.load() else {
            return
        }
        settingsDataRootField?.stringValue = current.dataRoot.path
        settingsImportField?.stringValue = current.importDirectory.path
        settingsDownloadField?.stringValue = current.downloadDirectory.path
        settingsRuntimeField?.stringValue = current.dataRoot.appendingPathComponent("Runtime", isDirectory: true).path
    }

    private func revealDirectory(_ url: URL) {
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        NSWorkspace.shared.open(url)
    }

    @objc private func revealDataRoot(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        revealDirectory(current.dataRoot)
    }

    @objc private func revealImportDirectory(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        revealDirectory(current.importDirectory)
    }

    @objc private func revealDownloadDirectory(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        revealDirectory(current.downloadDirectory)
    }

    @objc private func revealRuntimeDirectory(_ sender: Any?) {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        revealDirectory(current.dataRoot.appendingPathComponent("Runtime", isDirectory: true))
    }

    @objc private func closeSettingsWindow(_ sender: Any?) {
        settingsWindow?.orderOut(nil)
    }

    private func settingsPayload(extra: [String: Any] = [:]) -> [String: Any] {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        var payload: [String: Any] = [
            "currentVersion": currentDisplayVersion(),
            "dataRoot": current.dataRoot.path,
            "importDirectory": current.importDirectory.path,
            "downloadDirectory": current.downloadDirectory.path,
            "runtimeRoot": current.dataRoot.appendingPathComponent("Runtime", isDirectory: true).path,
            "licenseDisplay": LicenseStore.currentState().displayText,
            "available": true,
            "changed": false,
            "restartRequired": false,
        ]
        extra.forEach { payload[$0.key] = $0.value }
        return payload
    }

    private func isTrustedSettingsMessage(_ message: WKScriptMessage) -> Bool {
        guard let webView, message.webView === webView else { return false }
        return dialogs.accepts(webView, frame: message.frameInfo)
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void
    ) {
        guard isTrustedSettingsMessage(message) else {
            replyHandler(nil, "Settings bridge rejected an untrusted renderer.")
            return
        }

        switch message.name {
        case DesktopSettingsBridge.get:
            replyHandler(settingsPayload(), nil)
        case DesktopSettingsBridge.chooseDataRoot:
            replyHandler(chooseSettingsDirectoryForBridge(.dataRoot), nil)
        case DesktopSettingsBridge.chooseImportDirectory:
            replyHandler(chooseSettingsDirectoryForBridge(.importDirectory), nil)
        case DesktopSettingsBridge.chooseDownloadDirectory:
            replyHandler(chooseSettingsDirectoryForBridge(.downloadDirectory), nil)
        default:
            replyHandler(nil, "Unsupported settings bridge request.")
        }
    }

    private enum BridgeDirectoryKind {
        case dataRoot
        case importDirectory
        case downloadDirectory
    }

    private func chooseSettingsDirectoryForBridge(_ kind: BridgeDirectoryKind) -> [String: Any] {
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        do {
            let next: AppSettings
            switch kind {
            case .dataRoot:
                let selectedParent = try AppSettingsStore.chooseDirectory(
                    title: "选择 App 保存位置",
                    message: "系统会在所选位置下创建 SAPDWiki 文件夹，并分别管理文件上传路径、文件下载路径和 Runtime。",
                    defaultURL: AppSettingsStore.parentDirectoryForDataRoot(current.dataRoot)
                )
                let nextDataRoot = AppSettingsStore.dataRoot(forSelectedDirectory: selectedParent)
                let nextImport = AppSettingsStore.isDefaultImportDirectory(current.importDirectory, for: current.dataRoot)
                    ? AppSettingsStore.defaultImportDirectory(for: nextDataRoot)
                    : current.importDirectory
                let nextDownload = AppSettingsStore.isDefaultDownloadDirectory(current.downloadDirectory, for: current.dataRoot)
                    ? AppSettingsStore.defaultDownloadDirectory(for: nextDataRoot)
                    : current.downloadDirectory
                next = AppSettings(dataRoot: nextDataRoot, importDirectory: nextImport, downloadDirectory: nextDownload)
            case .importDirectory:
                let selected = try AppSettingsStore.chooseDirectory(
                    title: "选择文件上传路径",
                    message: "模板和评分文件的选择器会默认从这里打开。",
                    defaultURL: current.importDirectory
                )
                next = AppSettings(dataRoot: current.dataRoot, importDirectory: selected, downloadDirectory: current.downloadDirectory)
            case .downloadDirectory:
                let selected = try AppSettingsStore.chooseDirectory(
                    title: "选择文件下载路径",
                    message: "批注导出和后续文件导出会保存到这里。",
                    defaultURL: current.downloadDirectory
                )
                next = AppSettings(dataRoot: current.dataRoot, importDirectory: current.importDirectory, downloadDirectory: selected)
            }

            let changed = next.dataRoot != current.dataRoot
                || next.importDirectory != current.importDirectory
                || next.downloadDirectory != current.downloadDirectory
            guard changed else {
                return settingsPayload()
            }
            saveSettings(next)
            return settingsPayload(extra: ["changed": true, "restartRequired": true])
        } catch {
            AppWrapperLogger.write("settings bridge directory change cancelled-or-failed error=\(error.localizedDescription)")
            return settingsPayload(extra: ["cancelled": true])
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        guard webView === self.webView, dialogs.accepts(webView, frame: frame),
              let window = webView.window, window.isVisible, window.attachedSheet == nil else {
            completionHandler(nil)
            return
        }
        let current = settings ?? AppSettingsStore.load() ?? AppSettingsStore.defaultSettings()
        files.openWorkbook(in: current.importDirectory, window: window, multiple: parameters.allowsMultipleSelection,
                           completion: completionHandler)
    }

    @objc private func showMainWindow(_ sender: Any?) {
        showPrimaryWindow()
    }

    @objc private func quitApp(_ sender: Any?) {
        NSApp.terminate(sender)
    }

    @objc private func reloadPage(_ sender: Any?) {
        guard let webView else {
            return
        }
        AppWrapperLogger.write("webview reload requested url=\(webView.url?.absoluteString ?? "unknown")")
        if let origin = interruptedOrigin { load(url: origin); return }
        webView.reload()
    }

    @objc private func reloadPageFromOrigin(_ sender: Any?) {
        guard let webView else {
            return
        }
        AppWrapperLogger.write("webview reload-from-origin requested url=\(webView.url?.absoluteString ?? "unknown")")
        if let origin = interruptedOrigin { load(url: origin); return }
        webView.reloadFromOrigin()
    }

    nonisolated private static func startBackend(runtimeRoot: URL) throws -> Process {
        let backendURL = runtimeRoot.appendingPathComponent("SAPD-Wiki-Backend")
        guard FileManager.default.isExecutableFile(atPath: backendURL.path) else {
            throw RuntimeError("SAPD-Wiki-Backend is missing or not executable.")
        }

        let process = Process()
        process.executableURL = backendURL
        process.currentDirectoryURL = runtimeRoot
        process.arguments = ["--bundle-root", runtimeRoot.path, "--no-browser"]
            + (RuntimePreferences.compatibility ? ["--maturity-compatibility"] : [])

        let logsRoot = runtimeRoot.appendingPathComponent("logs", isDirectory: true)
        try FileManager.default.createDirectory(at: logsRoot, withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: logsRoot.appendingPathComponent("runtime-state.json"))

        let consoleURL = logsRoot.appendingPathComponent("backend-wrapper-console.log")
        if !FileManager.default.fileExists(atPath: consoleURL.path) {
            FileManager.default.createFile(atPath: consoleURL.path, contents: nil)
        }
        let output = try FileHandle(forWritingTo: consoleURL)
        try output.seekToEnd()
        try output.write(contentsOf: Data("\n--- wrapper start \(AppWrapperLogger.timestamp()) ---\n".utf8))
        process.standardOutput = output
        process.standardError = output
        process.terminationHandler = { terminated in
            AppWrapperLogger.write("backend-process terminated status=\(terminated.terminationStatus) reason=\(terminated.terminationReason.rawValue)")
            if terminated.terminationStatus != 0 {
                let message = RuntimePreferences.backendError(status: terminated.terminationStatus, runtimeRoot: runtimeRoot)
                DispatchQueue.main.async {
                    guard let delegate = NSApp.delegate as? AppDelegate,
                          delegate.backendProcess === terminated, !delegate.isTerminating else { return }
                    delegate.showStatus(message)
                }
            }
        }

        AppWrapperLogger.write("backend-process run executable=\(backendURL.path) bundleRoot=\(runtimeRoot.path)")
        try process.run()
        AppWrapperLogger.write("backend-process pid=\(process.processIdentifier)")
        return process
    }

    nonisolated private static func terminateExistingBackends(runtimeRoot: URL) {
        let backendPath = runtimeRoot.appendingPathComponent("SAPD-Wiki-Backend").path
        let bundleRootArg = "--bundle-root \(runtimeRoot.path)"
        guard let output = try? runProcessOutput(executable: "/bin/ps", arguments: ["-ax", "-o", "pid=,command="]) else {
            return
        }
        let matchingPIDs = output
            .split(separator: "\n")
            .compactMap { line -> pid_t? in
                let value = String(line)
                guard value.contains(backendPath), value.contains(bundleRootArg) else {
                    return nil
                }
                let pidText = value.trimmingCharacters(in: .whitespaces).split(separator: " ").first
                return pidText.flatMap { pid_t($0) }
            }

        for pid in matchingPIDs {
            Darwin.kill(pid, SIGTERM)
        }
        if !matchingPIDs.isEmpty {
            let pidsText = matchingPIDs.map { String($0) }.joined(separator: ",")
            AppWrapperLogger.write("stale-backend terminate pids=\(pidsText)")
            let deadline = Date().addingTimeInterval(backendGracefulShutdownTimeout)
            while matchingPIDs.contains(where: { Darwin.kill($0, 0) == 0 }), Date() < deadline {
                Thread.sleep(forTimeInterval: backendShutdownPollInterval)
            }
        }
        for pid in matchingPIDs where Darwin.kill(pid, 0) == 0 {
            Darwin.kill(pid, SIGKILL)
            AppWrapperLogger.write("stale-backend force-kill pid=\(pid)")
        }
    }

    nonisolated private static func runProcessOutput(executable: String, arguments: [String]) throws -> String {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = arguments
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = Pipe()
        try process.run()
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        process.waitUntilExit()
        return String(data: data, encoding: .utf8) ?? ""
    }

    nonisolated private static func waitForBackend(runtimeRoot: URL, process: Process) throws -> URL {
        let stateURL = runtimeRoot.appendingPathComponent("logs/runtime-state.json")
        let deadline = Date().addingTimeInterval(35)
        while Date() < deadline {
            if let url = readRuntimeURL(from: stateURL, pid: process.processIdentifier),
               healthCheck(url: url, pid: process.processIdentifier) {
                return url
            }
            if !process.isRunning {
                throw RuntimeError(RuntimePreferences.backendError(status: process.terminationStatus, runtimeRoot: runtimeRoot))
            }
            Thread.sleep(forTimeInterval: 0.35)
        }

        throw RuntimeError("本地服务启动超时。请查看 \(runtimeRoot.appendingPathComponent("logs/runtime.log").path)。")
    }

    nonisolated fileprivate static func readRuntimeURL(from stateURL: URL, pid: Int32) -> URL? {
        guard let data = try? Data(contentsOf: stateURL),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              object["pid"] as? Int == Int(pid),
              let value = object["url"] as? String,
              let url = URL(string: value), url.scheme == "http",
              ["127.0.0.1", "localhost"].contains(url.host ?? ""),
              url.user == nil, url.password == nil, url.port != nil,
              url.port == object["port"] as? Int
        else {
            return nil
        }
        return url
    }

    nonisolated private static func healthCheck(url: URL, pid: Int32) -> Bool {
        guard let healthURL = URL(string: "/api/v1/health", relativeTo: url)?.absoluteURL else {
            return false
        }
        let semaphore = DispatchSemaphore(value: 0)
        let result = HealthCheckResult()
        let task = URLSession.shared.dataTask(with: healthURL) { data, response, _ in
            if let http = response as? HTTPURLResponse, http.statusCode == 200, let data,
               let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let state = payload["state"] as? [String: Any], state["pid"] as? Int == Int(pid),
               state["port"] as? Int == url.port {
                result.isReady = true
            }
            semaphore.signal()
        }
        task.resume()
        _ = semaphore.wait(timeout: .now() + 1.0)
        return result.isReady
    }

    func load(url: URL) {
        dismissRecoveryPrompt()
        if interruptedOrigin != nil { window?.subtitle = "" }
        interruptedOrigin = nil
        files.cancelOpenPanel()
        dialogs.setOrigin(url)
        webView?.load(URLRequest(url: url))
        window?.title = windowDisplayTitle()
    }

    func showPrimaryWindow() {
        guard let window, !isTerminating else { return }
        workspace.closeState.cancel()
        if window.isMiniaturized {
            window.deminiaturize(nil)
        }
        if !window.isVisible { workspace.fit(window) }
        webView?.isHidden = false
        window.contentView?.isHidden = false
        window.title = windowDisplayTitle()
        window.makeKeyAndOrderFront(nil)
        if window.firstResponder == nil || window.firstResponder === window {
            window.makeFirstResponder(webView)
        }
        window.orderFrontRegardless()
        window.contentView?.needsDisplay = true
        webView?.needsDisplay = true
        NSApp.unhide(nil)
        NSApp.activate(ignoringOtherApps: true)
        showRecoveryIfNeeded()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard webView === self.webView, !isTerminating, let origin = dialogs.origin,
              DesktopDialogs.accepts(origin: origin, page: origin, frame: origin, main: true) else { return }
        files.cancelOpenPanel()
        dialogs.cancel()
        interruptedOrigin = origin
        window?.subtitle = "页面已中断，可点击刷新重新打开。"
        AppWrapperLogger.write("web content process terminated; waiting for user recovery")
        showRecoveryIfNeeded()
    }

    private func dismissRecoveryPrompt() {
        guard let prompt = recoveryPrompt else { return }
        recoveryPrompt = nil
        prompt.window.sheetParent?.endSheet(prompt.window, returnCode: .cancel)
    }

    private func showRecoveryIfNeeded() {
        guard let window, let origin = interruptedOrigin, dialogs.origin == origin, !isTerminating,
              window.isVisible, !window.isMiniaturized, !NSApp.isHidden, window.attachedSheet == nil,
              recoveryPrompt == nil, !workspace.closeState.pending, !workspace.transitioningFullScreen else { return }
        let prompt = NSAlert()
        prompt.messageText = "页面已中断"
        prompt.informativeText = "尚未保存的输入可能丢失。重新打开本地工作台后，请先核对项目和保存状态。也可以稍后点击刷新。"
        prompt.addButton(withTitle: "稍后处理").keyEquivalent = "\u{1b}"
        prompt.addButton(withTitle: "重新打开")
        recoveryPrompt = prompt
        prompt.beginSheetModal(for: window) { [weak self, weak prompt] response in
            guard let self, let prompt, self.recoveryPrompt === prompt else { return }
            self.recoveryPrompt = nil
            guard response == .alertSecondButtonReturn, !self.isTerminating,
                  self.interruptedOrigin == origin, self.dialogs.origin == origin else { return }
            self.load(url: origin)
        }
    }

    private func showStatus(_ message: String) {
        dismissRecoveryPrompt()
        interruptedOrigin = nil
        files.cancelOpenPanel()
        dialogs.setOrigin(nil)
        let html = """
        <!doctype html>
        <html lang="zh-CN">
        <meta charset="utf-8">
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
            color: #1f2937;
            background: #f7f8fb;
          }
          main {
            width: min(560px, calc(100vw - 64px));
            padding: 32px;
            border: 1px solid #d8dee9;
            border-radius: 14px;
            background: white;
            box-shadow: 0 20px 50px rgba(31, 41, 55, 0.12);
          }
          h1 {
            margin: 0 0 12px;
            font-size: 22px;
          }
          p {
            margin: 0;
            line-height: 1.7;
            font-size: 14px;
            color: #4b5563;
          }
        </style>
        <main>
          <h1>SAPD Wiki</h1>
          <p>\(escapeHTML(message))</p>
        </main>
        </html>
        """
        webView?.loadHTMLString(html, baseURL: nil)
    }

    private func stopBackend() {
        AppWrapperLogger.write("stop-backend requested")
        guard let process = backendProcess else {
            return
        }
        backendProcess = nil
        guard process.isRunning else {
            return
        }
        process.terminate()
        let deadline = Date().addingTimeInterval(backendGracefulShutdownTimeout)
        while process.isRunning, Date() < deadline {
            Thread.sleep(forTimeInterval: backendShutdownPollInterval)
        }
        if process.isRunning {
            AppWrapperLogger.write("backend-process graceful-shutdown-timeout pid=\(process.processIdentifier)")
            Darwin.kill(process.processIdentifier, SIGKILL)
        }
    }

    private func escapeHTML(_ value: String) -> String {
        value
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }
}

extension AppDelegate: NSToolbarDelegate {
    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        [.flexibleSpace, ToolbarIdentifiers.reloadPage, ToolbarIdentifiers.reloadFromOrigin]
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        [.flexibleSpace, ToolbarIdentifiers.reloadPage, ToolbarIdentifiers.reloadFromOrigin]
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier itemIdentifier: NSToolbarItem.Identifier, willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        switch itemIdentifier {
        case ToolbarIdentifiers.reloadPage:
            return toolbarButton(
                identifier: itemIdentifier,
                label: "刷新页面",
                toolTip: "刷新页面（保留 WebView 缓存）",
                systemSymbolName: "arrow.clockwise",
                action: #selector(reloadPage(_:))
            )
        case ToolbarIdentifiers.reloadFromOrigin:
            return toolbarButton(
                identifier: itemIdentifier,
                label: "强制刷新",
                toolTip: "强制刷新（绕过缓存重新加载）",
                systemSymbolName: "arrow.triangle.2.circlepath",
                action: #selector(reloadPageFromOrigin(_:))
            )
        default:
            return nil
        }
    }

    private func toolbarButton(identifier: NSToolbarItem.Identifier, label: String, toolTip: String, systemSymbolName: String, action: Selector) -> NSToolbarItem {
        let item = NSToolbarItem(itemIdentifier: identifier)
        item.label = label
        item.paletteLabel = label
        item.toolTip = toolTip
        item.image = NSImage(systemSymbolName: systemSymbolName, accessibilityDescription: label)
        item.target = self
        item.action = action
        return item
    }
}

extension AppDelegate: NSWindowDelegate {
    func applicationDidChangeScreenParameters(_ notification: Notification) {
        if let window { workspace.fit(window) }
    }

    func windowDidMove(_ notification: Notification) { workspace.remember(window) }
    func windowDidEndLiveResize(_ notification: Notification) { workspace.didResize(window) }
    func windowDidResize(_ notification: Notification) { workspace.didResize(window) }

    func windowDidChangeScreen(_ notification: Notification) {
        guard let window, notification.object as? NSWindow === window, !window.isMiniaturized,
              !window.inLiveResize, NSEvent.pressedMouseButtons == 0 else { return }
        workspace.fit(window)
    }

    func windowWillEnterFullScreen(_ notification: Notification) {
        guard notification.object as? NSWindow === window else { return }
        workspace.remember(window)
        workspace.closeState.begin(.entering)
    }

    func windowWillExitFullScreen(_ notification: Notification) {
        guard notification.object as? NSWindow === window else { return }
        workspace.closeState.begin(.exiting)
    }

    func windowDidEnterFullScreen(_ notification: Notification) {
        finishTransition(notification, .entering)
    }

    func windowDidExitFullScreen(_ notification: Notification) {
        finishTransition(notification, .exiting)
    }

    private func finishTransition(_ notification: Notification, _ phase: DesktopCloseState.Transition) {
        guard let window, notification.object as? NSWindow === window else { return }
        // Leave AppKit's delegate callback before toggling or hiding. A reopen
        // before this turn cancels the intent but still completes the transition.
        DispatchQueue.main.async { [weak self, weak window] in
            guard let self, let window, self.window === window, !self.isTerminating,
                  self.workspace.closeState.transition == phase else { return }
            let action = self.workspace.closeState.completed(phase, fullScreen: window.styleMask.contains(.fullScreen))
            if phase == .exiting { self.workspace.fit(window) }
            self.performCloseAction(action, window: window)
            self.showRecoveryIfNeeded()
        }
    }

    func windowDidFailToEnterFullScreen(_ sender: NSWindow) {
        guard sender === window else { return }
        workspace.closeState.failed(.entering)
        showRecoveryIfNeeded()
    }

    func windowDidFailToExitFullScreen(_ sender: NSWindow) {
        guard sender === window else { return }
        workspace.closeState.failed(.exiting)
        showRecoveryIfNeeded()
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        guard sender === window else { return true }
        guard !isTerminating, !workspace.closeState.pending,
              sender.isVisible || workspace.transitioningFullScreen || sender.styleMask.contains(.fullScreen)
        else { return false }
        files.cancelOpenPanel()
        dialogs.cancel()
        dismissRecoveryPrompt()
        let action = workspace.closeState.request(fullScreen: sender.styleMask.contains(.fullScreen))
        performCloseAction(action, window: sender)
        return false
    }

    private func performCloseAction(_ action: DesktopCloseState.Action, window: NSWindow) {
        switch action {
        case .wait:
            return
        case .exitFullScreen:
            window.toggleFullScreen(nil)
        case .hide:
            guard !window.styleMask.contains(.fullScreen), !workspace.transitioningFullScreen else { return }
            workspace.remember(window)
            window.orderOut(nil)
            NSApp.hide(nil)
            AppWrapperLogger.write("window close requested hide-instead-of-quit")
        }
    }

    func windowDidMiniaturize(_ notification: Notification) {
        AppWrapperLogger.write("window miniaturized")
    }

    func windowDidDeminiaturize(_ notification: Notification) {
        guard notification.object as? NSWindow === window else {
            return
        }
        AppWrapperLogger.write("window deminiaturized")
        showPrimaryWindow()
    }
}

private enum ToolbarIdentifiers {
    static let main = NSToolbar.Identifier("SAPDWiki.MainToolbar")
    static let reloadPage = NSToolbarItem.Identifier("SAPDWiki.ReloadPage")
    static let reloadFromOrigin = NSToolbarItem.Identifier("SAPDWiki.ReloadFromOrigin")
}

private final class HealthCheckResult: @unchecked Sendable {
    var isReady = false
}

private enum AppWrapperLogger {
    nonisolated static func timestamp() -> String {
        ISO8601DateFormatter().string(from: Date())
    }

    nonisolated static func write(_ message: String) {
        let line = "[\(timestamp())] \(message)\n"
        do {
            let logDir = FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent("Library", isDirectory: true)
                .appendingPathComponent("Logs", isDirectory: true)
                .appendingPathComponent(appDisplayName, isDirectory: true)
            try FileManager.default.createDirectory(at: logDir, withIntermediateDirectories: true)
            let logURL = logDir.appendingPathComponent(wrapperLogName)
            if !FileManager.default.fileExists(atPath: logURL.path) {
                FileManager.default.createFile(atPath: logURL.path, contents: nil)
            }
            let handle = try FileHandle(forWritingTo: logURL)
            try handle.seekToEnd()
            try handle.write(contentsOf: Data(line.utf8))
            try handle.close()
        } catch {
            NSLog("SAPD Wiki wrapper log failed: \(error.localizedDescription)")
        }
    }
}

struct RuntimeError: LocalizedError {
    let message: String

    init(_ message: String) {
        self.message = message
    }

    var errorDescription: String? {
        message
    }
}

let app = NSApplication.shared
#if SAPD_DESKTOP_PROBE
let delegate = DesktopProbe()
#else
let delegate = AppDelegate()
#endif
app.delegate = delegate
app.run()
