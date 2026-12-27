import CryptoKit
import Foundation

enum RuntimeIntegrityError: LocalizedError {
    case invalid(String)

    var errorDescription: String? {
        switch self {
        case .invalid(let message): return message
        }
    }
}

enum RuntimeIntegrity {
    static func rejectSymbolicLinksInWritePath(_ target: URL) throws {
        var current = URL(fileURLWithPath: "/", isDirectory: true)
        for component in target.pathComponents.dropFirst() {
            current.appendPathComponent(component)
            // fileExists follows links, so a dangling link needs a separate check.
            guard FileManager.default.fileExists(atPath: current.path)
                    || (try? FileManager.default.destinationOfSymbolicLink(atPath: current.path)) != nil else { continue }
            let attributes = try FileManager.default.attributesOfItem(atPath: current.path)
            if attributes[.type] as? FileAttributeType == .typeSymbolicLink {
                throw RuntimeIntegrityError.invalid("Runtime install write path contains a symbolic link: \(current.path)")
            }
        }
    }

    static func validateRequiredContentAssetDatabase(root: URL) throws {
        let baseRoot = root.appendingPathComponent("data/base", isDirectory: true)
        let manifestURL = baseRoot.appendingPathComponent("base-manifest.json")
        try rejectSymbolicLinksInWritePath(manifestURL)
        let data: Data
        do {
            data = try Data(contentsOf: manifestURL)
        } catch {
            throw RuntimeIntegrityError.invalid("Runtime manifest is missing or unreadable: \(manifestURL.path)")
        }
        guard
            let manifest = try JSONSerialization.jsonObject(with: data) as? [String: Any],
            let declaration = manifest["content_asset_database"] as? [String: Any],
            let file = declaration["file"] as? String,
            !file.isEmpty,
            let expectedHash = declaration["sha256"] as? String,
            expectedHash.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil
        else {
            throw RuntimeIntegrityError.invalid("Runtime content asset database manifest declaration is missing or invalid.")
        }
        guard URL(fileURLWithPath: file).lastPathComponent == file, file != ".", file != ".." else {
            throw RuntimeIntegrityError.invalid("Runtime content asset database manifest path is invalid: \(file)")
        }
        let assetURL = baseRoot.appendingPathComponent(file)
        try rejectSymbolicLinksInWritePath(assetURL)
        guard FileManager.default.fileExists(atPath: assetURL.path) else {
            throw RuntimeIntegrityError.invalid("Required Runtime content asset database is missing: \(assetURL.path)")
        }
        let actualHash = try sha256(file: assetURL)
        guard actualHash == expectedHash else {
            throw RuntimeIntegrityError.invalid(
                "Runtime content asset database hash mismatch: expected=\(expectedHash); actual=\(actualHash)"
            )
        }
    }

    static func validateInstalledData(root: URL) throws {
        // The application always uses the confirmed release. Standalone asset
        // diagnostics may operate on a manifest without a query projection.
        if Bundle.main.bundleURL.pathExtension == "app" ||
            FileManager.default.fileExists(atPath: root.appendingPathComponent("data/base/sapd_wiki_base.sqlite3").path) {
            try validateConfirmedData(root: root)
        } else {
            try validateRequiredContentAssetDatabase(root: root)
        }
    }

    // macOS 0.5.0 consumes the reviewed query paired with its own knowledge,
    // role and asset projections. The bundled fingerprint alone is not evidence
    // that an installed copy still contains those bytes.
    static func validateConfirmedData(root: URL) throws {
        let base = root.appendingPathComponent("data/base")
        let manifestURL = base.appendingPathComponent("base-manifest.json")
        let configURL = root.appendingPathComponent("config/app-config.json")
        try rejectSymbolicLinksInWritePath(manifestURL)
        try rejectSymbolicLinksInWritePath(configURL)
        let query = "805df1d3765c540d8f4c339f9a18ec9cdb9f00d97e5dbc666e785c34de91da38"
        let asset = "64824deda937d38ac1c7fa1d43d8579005ad68dd487ea74de6b3878e810c5e3b"
        let role = "4bfbdb3094c6003e9402dcd19618713ab900d690bdc232d9fb5292e559558b1f"
        let invalid = RuntimeIntegrityError.invalid("知识库、岗位、资产与页面数据版本不一致。请恢复同一版本后重试。")
        guard let manifest = try JSONSerialization.jsonObject(with: Data(contentsOf: manifestURL)) as? [String: Any],
              manifest["app_version"] as? String == "0.5.0",
              ["mac-arm64", "mac-x64"].contains(manifest["platform"] as? String ?? ""),
              manifest["knowledge_version"] as? String == "base-805df1d3765c540d",
              manifest["parent_source_db_sha256"] as? String == "188f20efed31631f1f53219d4d8ef6f5e8c4fa5f2f07309b6bbe185994cf3680",
              manifest["projection_contract_version"] as? String == "sapd-ui-projection-v1",
              manifest["role_review_sha256"] as? String == role,
              let db = manifest["base_database"] as? [String: Any],
              db["file"] as? String == "sapd_wiki_base.sqlite3", db["sha256"] as? String == query,
              let assets = manifest["content_asset_database"] as? [String: Any],
              assets["file"] as? String == "sapd_content_assets.sqlite3", assets["sha256"] as? String == asset,
              let config = try JSONSerialization.jsonObject(with: Data(contentsOf: configURL)) as? [String: Any],
              config["frontend_dist"] as? String == "app/frontend-dist",
              config["base_database"] as? String == "data/base/sapd_wiki_base.sqlite3",
              config["content_asset_database"] as? String == "data/base/sapd_content_assets.sqlite3"
        else { throw invalid }

        let files = ["sapd_wiki_base.sqlite3": query, "sapd_content_assets.sqlite3": asset,
                     "oi038-reviewed-roles.json": role]
        for (name, expected) in files {
            let path = base.appendingPathComponent(name)
            try rejectSymbolicLinksInWritePath(path)
            guard try sha256(file: path) == expected else { throw invalid }
            for suffix in ["-shm", "-wal", "-journal"] {
                let sidecar = base.appendingPathComponent(name + suffix)
                try rejectSymbolicLinksInWritePath(sidecar)
                guard !FileManager.default.fileExists(atPath: sidecar.path) else { throw invalid }
            }
        }
        let frontend = root.appendingPathComponent("app/frontend-dist")
        try rejectSymbolicLinksInWritePath(frontend)
        let data = frontend.appendingPathComponent("public/data")
        var paths: [String] = []
        try visit(frontend) { path in
            let name = path.lastPathComponent.lowercased()
            if ["dashboard-home-demo.html", "dashboard-home-demo.css", "dashboard-home-demo.js"].contains(name) {
                throw invalid
            }
            if path.path.hasPrefix(data.path + "/"), name != ".ds_store" {
                paths.append(String(path.path.dropFirst(data.path.count + 1)))
            }
        }
        // UTF-8 relative path, NUL, lowercase content SHA-256 and LF. The
        // ArchiMate PDF is supplied by the asset database and must be absent.
        var digest = SHA256()
        for path in paths.sorted(by: { $0.utf8.lexicographicallyPrecedes($1.utf8) }) {
            let hash = try sha256(file: data.appendingPathComponent(path))
            digest.update(data: Data((path + "\0" + hash + "\n").utf8))
        }
        guard paths.count == 533,
              digest.finalize().map({ String(format: "%02x", $0) }).joined() ==
              "f0533ad43fb15bac32d6ca4f8f0b9f786ec9aaadb5fbf1f2a553e3abc7adecf0"
        else { throw invalid }
    }

    static func visit(_ path: URL, file: (URL) throws -> Void) throws {
        let info = try path.resourceValues(forKeys: [.isSymbolicLinkKey, .isRegularFileKey, .isDirectoryKey])
        guard info.isSymbolicLink == false else {
            throw RuntimeIntegrityError.invalid("Runtime symbolic link: " + path.path)
        }
        if info.isDirectory == true {
            for child in try FileManager.default.contentsOfDirectory(at: path, includingPropertiesForKeys: nil) {
                try visit(child, file: file)
            }
        } else if info.isRegularFile == true {
            try file(path)
        } else {
            throw RuntimeIntegrityError.invalid("Unsupported Runtime entry: " + path.path)
        }
    }

    static func sha256(file: URL) throws -> String {
        var digest = SHA256()
        try update(&digest, withFile: file)
        return digest.finalize().map { String(format: "%02x", $0) }.joined()
    }

    private static func update(_ digest: inout SHA256, withFile url: URL) throws {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        while true {
            let data = try handle.read(upToCount: 1024 * 1024) ?? Data()
            if data.isEmpty { break }
            digest.update(data: data)
        }
    }
}
