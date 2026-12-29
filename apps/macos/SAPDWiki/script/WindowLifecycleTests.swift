// Compile with DesktopWorkspace.swift. No NSApplication, window, server or defaults.
import Foundation

@main
enum WindowLifecycleTests {
    static func main() {
        var state = DesktopCloseState()
        precondition(state.request(fullScreen: false) == .hide)
        precondition(!state.pending && state.transition == .idle)

        // A burst of Close and Command-W must request just one exit.
        precondition(state.request(fullScreen: true) == .exitFullScreen)
        state.begin(.exiting)
        for _ in 0..<5 { precondition(state.request(fullScreen: false) == .wait) }
        precondition(state.completed(.exiting, fullScreen: false) == .hide)
        precondition(state.completed(.exiting, fullScreen: false) == .wait)

        // Closing during entry must wait for both notifications.
        state.begin(.entering)
        precondition(state.request(fullScreen: false) == .wait)
        precondition(state.completed(.entering, fullScreen: true) == .exitFullScreen)
        precondition(state.completed(.exiting, fullScreen: false) == .hide)

        for phase in [DesktopCloseState.Transition.entering, .exiting] {
            for full in [false, true] {
                state.begin(phase)
                precondition(state.request(fullScreen: full) == .wait)
                state.cancel()
                precondition(state.completed(phase, fullScreen: phase == .entering) == .wait)
                precondition(!state.pending && state.transition == .idle)

                state.begin(phase)
                precondition(state.request(fullScreen: full) == .wait)
                state.failed(phase)
                precondition(!state.pending && state.transition == .idle)
                precondition(state.completed(phase, fullScreen: false) == .wait)
            }
        }

        state.begin(.exiting)
        precondition(state.request(fullScreen: true) == .wait)
        state.cancel()
        precondition(state.request(fullScreen: true) == .wait)
        precondition(state.completed(.exiting, fullScreen: false) == .hide)
        precondition(state.request(fullScreen: true) == .exitFullScreen)
        precondition(state.completed(.exiting, fullScreen: true) == .wait)
        precondition(!state.pending)

        // The current display breaks ties. A missing external screen falls
        // back to the first available display and keeps the title bar visible.
        let main = CGRect(x: 0, y: 0, width: 1600, height: 960)
        let left = CGRect(x: -1300, y: 0, width: 1300, height: 850)
        let straddling = CGRect(x: -500, y: 10, width: 1000, height: 800)
        let chrome = CGSize(width: 0, height: 52)
        let onLeft = DesktopGeometry.placement(saved: straddling, screens: [left, main], chrome: chrome)!
        let onMain = DesktopGeometry.placement(saved: straddling, screens: [main, left], chrome: chrome)!
        precondition(left.contains(onLeft.frame) && main.contains(onMain.frame))
        let restored = DesktopGeometry.placement(saved: onLeft.frame, screens: [main], chrome: chrome)!
        precondition(main.contains(restored.frame))
        print("window lifecycle and screen placement checks passed")
    }
}
