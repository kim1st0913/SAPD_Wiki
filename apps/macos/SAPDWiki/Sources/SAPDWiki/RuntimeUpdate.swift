import Foundation
import Darwin

/// Stages only program-owned paths. User databases, workspaces, reports, MCP
/// state, uploads and downloads never move, including during recovery.
enum RuntimeUpdate {
    private static let paths = [
        "SAPD-Wiki-Backend", "_internal", "app", "diagnostics", "README-FIRST.md",
        "start-macos.command", "stop-macos.command", "data/base", "config", ".sapd-runtime-fingerprint"
    ]
    private static var fm: FileManager { FileManager.default }
    private static let invalid = RuntimeIntegrityError.invalid("运行目录更新或备份不完整。已停止启动，请保留原目录和备份。")

    private struct Receipt: Codable {
        let location: String
        let previous: [String: String]
    }

    static func locked<T>(_ runtime: URL, perform: () throws -> T) throws -> T {
        let directory = open(runtime.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
        guard directory >= 0 else { throw invalid }
        defer { close(directory) }
        guard flock(directory, LOCK_EX | LOCK_NB) == 0 else {
            throw RuntimeIntegrityError.invalid("另一个窗口正在更新运行目录，请稍后重试。")
        }
        try recoverInterrupted(runtimeRoot: runtime)
        return try perform()
    }

    private static func inventory(_ root: URL) throws -> [String: String] {
        var files: [String: String] = [:]
        for name in paths {
            let path = root.appendingPathComponent(name)
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(path)
            guard fm.fileExists(atPath: path.path) else { continue }
            files[name] = "directory"
            try RuntimeIntegrity.visit(path) { child in
                let relative = String(child.path.dropFirst(root.path.count + 1))
                files[relative] = try RuntimeIntegrity.sha256(file: child)
            }
        }
        return files
    }

    private static func copy(_ name: String, from source: URL, to destination: URL) throws {
        let target = destination.appendingPathComponent(name)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(target)
        try fm.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        try fm.copyItem(at: source.appendingPathComponent(name), to: target)
    }

    private static func pending(_ runtime: URL) -> URL {
        runtime.deletingLastPathComponent().appendingPathComponent(".sapd-runtime-pending")
    }

    // A partial swap can be interrupted between any two components. The
    // verified prior copy remains untouched even if restoration itself fails.
    static func recoverInterrupted(runtimeRoot: URL) throws {
        let transaction = pending(runtimeRoot)
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(transaction)
        guard fm.fileExists(atPath: transaction.path) else { return }
        let record = transaction.appendingPathComponent("receipt.json")
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(record)
        let receipt = try JSONDecoder().decode(Receipt.self, from: Data(contentsOf: record))
        let previous = transaction.appendingPathComponent("previous")
        try RuntimeIntegrity.rejectSymbolicLinksInWritePath(previous)
        guard receipt.location == runtimeRoot.path,
              try inventory(previous) == receipt.previous else { throw invalid }
        let interrupted = transaction.appendingPathComponent("partial-" + UUID().uuidString)
        for name in paths {
            let target = runtimeRoot.appendingPathComponent(name)
            try RuntimeIntegrity.rejectSymbolicLinksInWritePath(target)
            if fm.fileExists(atPath: target.path) {
                let saved = interrupted.appendingPathComponent(name)
                try fm.createDirectory(at: saved.deletingLastPathComponent(), withIntermediateDirectories: true)
                try fm.moveItem(at: target, to: saved)
            }
            if receipt.previous[name] != nil { try copy(name, from: previous, to: runtimeRoot) }
        }
        guard try inventory(runtimeRoot) == receipt.previous else { throw invalid }
        try fm.moveItem(at: transaction, to: transaction.deletingLastPathComponent()
            .appendingPathComponent(".sapd-runtime-recovered-" + UUID().uuidString))
    }

    static func refresh(sourceRoot: URL, runtimeRoot: URL, finish: () throws -> Void = {}) throws {
        let parent = runtimeRoot.deletingLastPathComponent()
        let transaction = pending(runtimeRoot)
        let staging = parent.appendingPathComponent(".sapd-runtime-stage-" + UUID().uuidString)
        try fm.createDirectory(at: staging, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: staging) }
        let previous = staging.appendingPathComponent("previous")
        let next = staging.appendingPathComponent("incoming")
        try fm.createDirectory(at: previous, withIntermediateDirectories: false)
        try fm.createDirectory(at: next, withIntermediateDirectories: false)
        try RuntimePreferences.prepareConfiguration(sourceRoot: sourceRoot, runtimeRoot: runtimeRoot,
                                                    refresh: true, destinationRoot: next)
        for name in paths where name != "config" {
            if name == "_internal" && !fm.fileExists(atPath: sourceRoot.appendingPathComponent(name).path) { continue }
            try copy(name, from: sourceRoot, to: next)
        }
        try RuntimeIntegrity.validateInstalledData(root: next)
        let originals = try inventory(runtimeRoot)
        for name in paths where originals[name] != nil { try copy(name, from: runtimeRoot, to: previous) }
        guard try inventory(previous) == originals else { throw invalid }
        let receipt = Receipt(location: runtimeRoot.path, previous: originals)
        try JSONEncoder().encode(receipt).write(to: staging.appendingPathComponent("receipt.json"), options: .atomic)
        try fm.moveItem(at: staging, to: transaction)
        do {
            for name in paths {
                let target = runtimeRoot.appendingPathComponent(name)
                let replacement = transaction.appendingPathComponent("incoming").appendingPathComponent(name)
                try RuntimeIntegrity.rejectSymbolicLinksInWritePath(target)
                if originals[name] != nil { try fm.removeItem(at: target) }
                if fm.fileExists(atPath: replacement.path) {
                    try fm.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try fm.moveItem(at: replacement, to: target)
                }
            }
            try finish()
            try RuntimeIntegrity.validateInstalledData(root: runtimeRoot)
            let archived = parent.appendingPathComponent(".sapd-runtime-previous-" + UUID().uuidString)
            try fm.moveItem(at: transaction, to: archived)
            if originals.isEmpty { try? fm.removeItem(at: archived) }
        } catch {
            try recoverInterrupted(runtimeRoot: runtimeRoot)
            throw error
        }
    }
}
