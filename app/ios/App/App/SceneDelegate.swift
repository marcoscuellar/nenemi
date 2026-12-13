import UIKit
import Capacitor
import NenemiSpeechPlugin

// Capacitor 8 auto-registers only plugins that come from npm (the list `cap sync` writes).
// Our speech plugin is a local Swift package, so it's registered here by hand, or the mic never reaches the app.
// RevenueCat (npm: @revenuecat/purchases-capacitor) registers itself through that list.
class NenemiViewController: CAPBridgeViewController {
    // Text colour of the status bar: .darkContent on the light screens (the white Porch), .lightContent on the dark ones.
    // The page asks through NenemiChrome.setStatusBar; the default is dark text because the app opens on the Porch.
    var nenemiStatusStyle: UIStatusBarStyle = .darkContent

    override var preferredStatusBarStyle: UIStatusBarStyle { nenemiStatusStyle }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(SpeechRecognition())
        bridge?.registerPluginInstance(NenemiChrome())
    }
}

// The page's status-bar hook (syncChrome in index.html): Capacitor.Plugins.NenemiChrome.setStatusBar({ style: 'dark' | 'light' }).
// 'dark' means dark text for a light screen, 'light' means light text for a dark one. Anything else is ignored.
@objc(NenemiChrome)
public class NenemiChrome: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NenemiChrome"
    public let jsName = "NenemiChrome"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setStatusBar", returnType: CAPPluginReturnPromise)
    ]

    @objc func setStatusBar(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? ""
        guard style == "dark" || style == "light" else { call.reject("style must be dark or light"); return }
        DispatchQueue.main.async {
            if let vc = self.bridge?.viewController as? NenemiViewController {
                vc.nenemiStatusStyle = style == "dark" ? .darkContent : .lightContent
                vc.setNeedsStatusBarAppearanceUpdate()
            }
            call.resolve()
        }
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = NenemiViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
