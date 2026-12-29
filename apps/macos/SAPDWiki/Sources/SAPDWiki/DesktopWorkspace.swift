import AppKit
import WebKit

// Close never releases the WebView. Only a successful exit may hide a
// full-screen window, including when Close arrives during an animation.
struct DesktopCloseState {
    enum Transition: String { case idle, entering, exiting }
    enum Action { case wait, exitFullScreen, hide }

    private(set) var transition: Transition = .idle
    private(set) var pending = false

    mutating func request(fullScreen: Bool) -> Action {
        guard !pending else { return .wait }
        pending = true
        guard transition == .idle else { return .wait }
        return advance(fullScreen: fullScreen)
    }

    mutating func begin(_ phase: Transition) { transition = phase }

    mutating func completed(_ phase: Transition, fullScreen: Bool) -> Action {
        guard transition == phase, phase != .idle else { return .wait }
        transition = .idle
        guard pending else { return .wait }
        // If AppKit still reports the old state, never hide that Space.
        guard (phase == .entering) == fullScreen else {
            cancel()
            return .wait
        }
        return advance(fullScreen: fullScreen)
    }

    mutating func failed(_ phase: Transition) {
        guard transition == phase else { return }
        transition = .idle
        cancel()
    }

    mutating func cancel() { pending = false }

    private mutating func advance(fullScreen: Bool) -> Action {
        if fullScreen {
            transition = .exiting
            return .exitFullScreen
        }
        pending = false
        return .hide
    }
}

// All dimensions are screen points. The shared frontend owns reading density.
enum DesktopGeometry {
    static let preferredContent = CGSize(width: 1440, height: 920)
    static let minimumContent = CGSize(width: 960, height: 700)

    static func placement(saved: CGRect?, screens: [CGRect], chrome: CGSize) -> (frame: CGRect, minimum: CGSize)? {
        let displays = screens.filter { !$0.isEmpty && !$0.isInfinite && !$0.isNull }
        guard let fallback = displays.first else { return nil }
        let valid = saved.flatMap { frame -> CGRect? in
            guard !frame.isInfinite, !frame.isNull, [frame.minX, frame.minY, frame.width, frame.height].allSatisfy(\.isFinite),
                  frame.size.width > 0, frame.size.height > 0 else { return nil }
            return frame
        }
        var area: CGFloat = 0
        var screen = fallback
        if let valid {
            for candidate in displays {
                let overlap = candidate.intersection(valid)
                if !overlap.isNull && overlap.width * overlap.height > area {
                    screen = candidate
                    area = overlap.width * overlap.height
                }
            }
        }
        let minimum = CGSize(width: min(minimumContent.width, max(1, screen.width - chrome.width)),
                             height: min(minimumContent.height, max(1, screen.height - chrome.height)))
        let width = min(screen.width, max(minimum.width + chrome.width, valid?.width ?? preferredContent.width + chrome.width))
        let height = min(screen.height, max(minimum.height + chrome.height, valid?.height ?? preferredContent.height + chrome.height))
        var x = (screen.midX - width / 2).rounded()
        var y = (screen.midY - height / 2).rounded()
        if let valid, area > 0 {
            x = valid.minX
            y = valid.minY
        }
        return (CGRect(x: max(screen.minX, min(x, screen.maxX - width)),
                       y: max(screen.minY, min(y, screen.maxY - height)), width: width, height: height), minimum)
    }
}

@MainActor
final class DesktopWorkspace {
    private static let frameKey = "SAPDWiki.MainWindowFrame.v1"
    private var applyingFrame = false
    var closeState = DesktopCloseState()
    var transitioningFullScreen: Bool { closeState.transition != .idle }

    static func configure(_ configuration: WKWebViewConfiguration) {
        configuration.preferences.tabFocusesLinks = true
        configuration.preferences.minimumFontSize = 0
        configuration.preferences.isElementFullscreenEnabled = true
    }

    static func addEditMenu(to main: NSMenu) {
        let parent = main.addItem(withTitle: "编辑", action: nil, keyEquivalent: "")
        let edit = NSMenu(title: "编辑")
        parent.submenu = edit
        // Keep the target nil so WebKit and native text fields own their edits.
        edit.addItem(withTitle: "撤销", action: NSSelectorFromString("undo:"), keyEquivalent: "z")
        edit.addItem(withTitle: "重做", action: NSSelectorFromString("redo:"), keyEquivalent: "z").keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    }

    func fit(_ window: NSWindow, restore: Bool = false) {
        guard !applyingFrame, !transitioningFullScreen, !window.styleMask.contains(.fullScreen) else { return }
        var screens = NSScreen.screens.map(\.visibleFrame)
        let preferred = restore ? NSScreen.main : (window.screen ?? NSScreen.main)
        if let preferred, screens.contains(preferred.visibleFrame) {
            screens.removeAll { $0 == preferred.visibleFrame }
            screens.insert(preferred.visibleFrame, at: 0)
        }
        let saved = restore ? UserDefaults.standard.string(forKey: Self.frameKey).map(NSRectFromString) : window.frame
        let frame = window.frameRect(forContentRect: CGRect(origin: .zero, size: DesktopGeometry.preferredContent))
        let chrome = CGSize(width: max(0, frame.width - DesktopGeometry.preferredContent.width),
                            height: max(0, frame.height - DesktopGeometry.preferredContent.height))
        guard let placement = DesktopGeometry.placement(saved: saved, screens: screens, chrome: chrome) else { return }
        applyingFrame = true
        defer { applyingFrame = false }
        window.contentMinSize = placement.minimum
        if window.frame != placement.frame { window.setFrame(placement.frame, display: window.isVisible) }
    }

    func didResize(_ window: NSWindow?) {
        guard let window, !window.inLiveResize, !window.isMiniaturized else { return }
        // AppKit constrains live dragging. A direct setContentSize can bypass it.
        fit(window)
        remember(window)
    }

    func remember(_ window: NSWindow?) {
        guard let window, !applyingFrame, !transitioningFullScreen, !window.inLiveResize,
              !window.isMiniaturized, !window.styleMask.contains(.fullScreen), !window.frame.isEmpty else { return }
        UserDefaults.standard.set(NSStringFromRect(window.frame), forKey: Self.frameKey)
    }
}
