import Foundation

// Retain only user choices. Package-owned addresses and data paths always come
// from the new runtime. The backend owns schema and record validation.
enum RuntimePreferences {
    static let compatibilityKey = "SAPDWikiMaturityCompatibility"
    static var compatibility: Bool { UserDefaults.standard.bool(forKey: compatibilityKey) }
    static let key = "maturity_persistence_enabled"
    private static let file = "app-config.json"

    private static func load(_ url: URL) throws -> [String: Any] {
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(url)
        guard let raw = try? Data(contentsOf: url),
              let object = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] else {
            throw RuntimeIntegrityError.invalid("无法读取 \(url.path)。请先恢复有效的配置文件并重新启动。")
        }
        return object
    }

    static func legacyFallback(runtimeRoot: URL, url: URL, requested: Bool) -> Bool {
        guard let options = try? load(runtimeRoot.appendingPathComponent("config/" + file)) else {
            return requested
        }
        guard requested || (try? flag(options)) == false else { return false }
        let preferred = options["preferred_port"] as? Int
            ?? Int(options["preferred_port"] as? String ?? "") ?? 18765
        return url.port != preferred
    }

    static func priorDirectories(runtimeRoot: URL) throws -> [String: URL] {
        let config = runtimeRoot.appendingPathComponent("config/" + file)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(config)
        guard FileManager.default.fileExists(atPath: config.path) else { return [:] }
        let options = try load(config)
        var result: [String: URL] = [:]
        for key in ["import_dir", "download_dir"] {
            guard let value = options[key] else { continue }
            guard let path = value as? String, path.hasPrefix("/"), !path.contains("\0"),
                  !path.split(separator: "/").contains("..") else {
                throw RuntimeIntegrityError.invalid("原上传或下载路径无效。请先在系统设置中重新选择文件夹。")
            }
            let directory = URL(fileURLWithPath: path, isDirectory: true)
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(directory)
            result[key] = directory
        }
        return result
    }

    private static func flag(_ object: [String: Any]) throws -> Bool? {
        guard let value = object[key] else { return nil }
        guard let number = value as? NSNumber, CFGetTypeID(number) == CFBooleanGetTypeID() else {
            throw RuntimeIntegrityError.invalid("config/app-config.json 的 \(key) 只能使用 true 或 false。请修正后重新启动。")
        }
        return number.boolValue
    }

    private static func checkStore(_ root: URL) throws {
        let store = root.appendingPathComponent("data/user/maturity", isDirectory: true)
        let paths = ["store.lock", "source/receipt.json", "live/maturity-v2.sqlite3"]
        let message = "成熟度工作区未就绪。请核对原保存位置，在 \(store.path) 恢复已初始化的工作区后重新启动。未创建或覆盖成熟度库。"
        do {
            for path in paths {
                let url = store.appendingPathComponent(path)
                try RuntimeIntegrity.rejectSymbolicLinksInWritePath(url)
                let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
                guard attrs[.type] as? FileAttributeType == .typeRegular,
                      (attrs[.size] as? NSNumber)?.intValue ?? 0 > 0 else { throw RuntimeIntegrityError.invalid(message) }
            }
            let rollback = store.appendingPathComponent("rollback")
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(rollback)
            guard !FileManager.default.fileExists(atPath: rollback.path) else { throw RuntimeIntegrityError.invalid(message) }
        } catch {
            throw RuntimeIntegrityError.invalid(message)
        }
    }

    static func backendError(status: Int32, runtimeRoot: URL) -> String {
        let logs = runtimeRoot.appendingPathComponent("logs")
        let fallback = "本地服务已退出（代码 \(status)）。请查看 \(logs.path)。"
        // Exit 2 is shared with other startup checks. Only use this run's explicit error.
        let console = logs.appendingPathComponent("backend-wrapper-console.log")
        guard status == 2, (try? RuntimeIntegrity.rejectSymbolicLinksInWritePath(console)) != nil,
              let handle = try? FileHandle(forReadingFrom: console) else { return fallback }
        defer { try? handle.close() }
        do {
            let end = try handle.seekToEnd()
            try handle.seek(toOffset: end > 16384 ? end - 16384 : 0)
            let tail = String(decoding: try handle.read(upToCount: 16384) ?? Data(), as: UTF8.self)
            guard let marker = tail.range(of: "\n--- wrapper start ", options: .backwards),
                  tail[marker.upperBound...].split(separator: "\n").contains(where: { $0.hasPrefix("maturity_store_error=") })
            else { return fallback }
            return "成熟度工作区未通过启动检查。请核对保存位置和工作区版本，保留原库，按 \(logs.path)/runtime.log 的检查结果恢复后重新启动。"
        } catch {
            return fallback
        }
    }

    static func prepareConfiguration(sourceRoot: URL, runtimeRoot: URL, refresh: Bool,
                                     destinationRoot: URL? = nil) throws {
        let manager = FileManager.default
        let target = (destinationRoot ?? runtimeRoot).appendingPathComponent("config", isDirectory: true)
        let config = runtimeRoot.appendingPathComponent("config").appendingPathComponent(file)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(config)
        let previous = manager.fileExists(atPath: config.path) ? try flag(load(config)) : nil
        if !refresh {
            if previous == true && !compatibility { try checkStore(runtimeRoot) }
            return
        }
        let source = sourceRoot.appendingPathComponent("config", isDirectory: true)
        var next = try load(source.appendingPathComponent(file))
        let bundled = try flag(next)
        // Neither a package update nor an earlier opt-in can override an explicit off.
        let enabled = previous == false || bundled == false ? false : previous ?? bundled
        if enabled == true && !compatibility { try checkStore(runtimeRoot) }
        let staged = (destinationRoot ?? runtimeRoot).appendingPathComponent(".config-\(UUID().uuidString)", isDirectory: true)
        defer { try? manager.removeItem(at: staged) }
        try manager.copyItem(at: source, to: staged)
        if let enabled, enabled != bundled {
            next[key] = enabled
            try JSONSerialization.data(withJSONObject: next, options: [.sortedKeys, .prettyPrinted])
                .write(to: staged.appendingPathComponent(file), options: .atomic)
        }
        if manager.fileExists(atPath: target.path) {
            _ = try manager.replaceItemAt(target, withItemAt: staged)
        } else {
            try manager.moveItem(at: staged, to: target)
        }
    }
}
