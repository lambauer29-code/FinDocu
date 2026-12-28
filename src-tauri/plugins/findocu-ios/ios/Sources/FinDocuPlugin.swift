// FinDocu – iPhone/iPad-Funktionen
// Etappe 1: Drucken (AirPrint), Teilen / „In Dateien sichern“, Vorschau (Quick Look)
// Etappe 3: Face ID / Touch ID, Dokumentscanner (VisionKit), Schnellaktionen am App-Symbol
import LocalAuthentication
import ObjectiveC
import QuickLook
import VisionKit
import SwiftRs
import Tauri
import UIKit
import WebKit

struct PrintArgs: Decodable {
  let path: String
  var title: String?
}

struct ShareArgs: Decodable {
  let paths: [String]
  var x: Double?
  var y: Double?
}

struct PathArgs: Decodable {
  let path: String
}

struct AuthArgs: Decodable {
  var reason: String?
}

struct ScanArgs: Decodable {
  var maxPages: Int?
  var quality: Double?
}

struct ShortcutEvent: Encodable {
  let type: String
}

// Schnellaktion, die vor dem Start der Oberfläche ankam (kalter Start über das App-Symbol)
var pendingShortcut: String? = nil
weak var activePlugin: FinDocuPlugin? = nil

class FinDocuPlugin: Plugin, QLPreviewControllerDataSource, VNDocumentCameraViewControllerDelegate {
  var previewItems: [URL] = []
  var scanInvoke: Invoke? = nil
  var scanQuality: CGFloat = 0.8

  // ---------- Schnellaktionen (3D-Touch / langes Drücken am App-Symbol) ----------
  // Tauris App-Delegate kennt performActionFor nicht – die Methode wird zur Laufzeit ergänzt.
  override func load(webview: WKWebView) {
    activePlugin = self
    // v1.5.1: Die Web-Ansicht rechnete den Bereich der Statusleiste als Einzug mit. Auf kurzen Seiten (nichts zu scrollen)
    // standen dadurch die untere Leiste, ＋ und „Zurück“ um die Höhe der Statusleiste zu hoch. Die Ränder (Notch, Home-Balken)
    // berücksichtigt die App selbst (viewport-fit=cover + safe-area), also keinen zusätzlichen Einzug vom System.
    DispatchQueue.main.async {
      webview.scrollView.contentInsetAdjustmentBehavior = .never
      webview.scrollView.contentInset = .zero
      webview.scrollView.scrollIndicatorInsets = .zero
    }
    guard let delegate = UIApplication.shared.delegate else { return }
    let cls: AnyClass = type(of: delegate)
    let sel = #selector(UIApplicationDelegate.application(_:performActionFor:completionHandler:))
    if class_getInstanceMethod(cls, sel) != nil { return }
    let block: @convention(block) (AnyObject, UIApplication, UIApplicationShortcutItem, @escaping (Bool) -> Void) -> Void = { _, _, item, completion in
      FinDocuPlugin.handleShortcut(item.type)
      completion(true)
    }
    let imp = imp_implementationWithBlock(unsafeBitCast(block, to: AnyObject.self))
    class_addMethod(cls, sel, imp, "v@:@@@?")
  }

  static func handleShortcut(_ type: String) {
    let short = type.replacingOccurrences(of: "at.findocu.app.", with: "")
    pendingShortcut = short
    if let p = activePlugin { try? p.trigger("shortcut", data: ShortcutEvent(type: short)) }
  }

  // Die Oberfläche holt sich beim Start eine noch nicht verarbeitete Schnellaktion ab
  @objc public func getPendingShortcut(_ invoke: Invoke) {
    let t = pendingShortcut
    pendingShortcut = nil
    invoke.resolve(["type": t as Any])
  }

  // ---------- Face ID / Touch ID ----------
  @objc public func biometricAvailable(_ invoke: Invoke) {
    let ctx = LAContext()
    var err: NSError?
    let ok = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
    let kind: String
    if #available(iOS 11.0, *) {
      switch ctx.biometryType { case .faceID: kind = "Face ID"; case .touchID: kind = "Touch ID"; default: kind = "" }
    } else { kind = "" }
    invoke.resolve(["available": ok, "type": kind])
  }

  @objc public func authenticate(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AuthArgs.self)
    let ctx = LAContext()
    ctx.localizedCancelTitle = "Passwort eingeben"
    var err: NSError?
    guard ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err) else {
      invoke.reject(err?.localizedDescription ?? "Face ID / Touch ID nicht verfügbar")
      return
    }
    ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: args.reason ?? "FinDocu entsperren") { ok, e in
      DispatchQueue.main.async {
        if ok { invoke.resolve(["ok": true]) } else { invoke.reject(e?.localizedDescription ?? "Nicht erkannt") }
      }
    }
  }

  // ---------- Dokumentscanner (VisionKit): Kanten, Entzerren, mehrere Seiten – liefert JPEG-Seiten als Base64 ----------
  @objc public func scanDocument(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ScanArgs.self)
    scanQuality = CGFloat(args.quality ?? 0.8)
    DispatchQueue.main.async {
      guard VNDocumentCameraViewController.isSupported, let vc = self.manager.viewController else {
        invoke.reject("Dokumentscanner auf diesem Gerät nicht verfügbar")
        return
      }
      self.scanInvoke = invoke
      let cam = VNDocumentCameraViewController()
      cam.delegate = self
      vc.present(cam, animated: true, completion: nil)
    }
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
    var pages: [String] = []
    for i in 0..<scan.pageCount {
      if let d = scan.imageOfPage(at: i).jpegData(compressionQuality: scanQuality) { pages.append(d.base64EncodedString()) }
    }
    controller.dismiss(animated: true) { self.scanInvoke?.resolve(["pages": pages]); self.scanInvoke = nil }
  }

  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    controller.dismiss(animated: true) { self.scanInvoke?.resolve(["pages": [String]()]); self.scanInvoke = nil }
  }

  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
    controller.dismiss(animated: true) { self.scanInvoke?.reject(error.localizedDescription); self.scanInvoke = nil }
  }

  // Punkt, an dem Menüs am iPad andocken (Klickposition oder Bildschirmmitte)
  private func anchor(_ view: UIView, _ x: Double?, _ y: Double?) -> CGRect {
    let px = x.map { CGFloat($0) } ?? view.bounds.midX
    let py = y.map { CGFloat($0) } ?? view.bounds.midY
    return CGRect(x: px, y: py, width: 1, height: 1)
  }

  // PDF über den Druckdialog von iOS (AirPrint)
  @objc public func printPdf(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(PrintArgs.self)
    let url = URL(fileURLWithPath: args.path)
    DispatchQueue.main.async {
      guard UIPrintInteractionController.isPrintingAvailable else {
        invoke.reject("Drucken ist auf diesem Gerät nicht verfügbar")
        return
      }
      let info = UIPrintInfo(dictionary: nil)
      info.outputType = .general
      info.jobName = args.title ?? url.deletingPathExtension().lastPathComponent
      let pc = UIPrintInteractionController.shared
      pc.printInfo = info
      pc.printingItem = url
      if UIDevice.current.userInterfaceIdiom == .pad, let view = self.manager.viewController?.view {
        pc.present(from: self.anchor(view, nil, nil), in: view, animated: true, completionHandler: nil)
      } else {
        pc.present(animated: true, completionHandler: nil)
      }
      invoke.resolve()
    }
  }

  // System-Teilen-Menü: AirDrop, Mail, Nachrichten, „In Dateien sichern“, Drucken …
  @objc public func shareFiles(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ShareArgs.self)
    let urls = args.paths.map { URL(fileURLWithPath: $0) }
    DispatchQueue.main.async {
      guard let vc = self.manager.viewController else {
        invoke.reject("Kein Fenster verfügbar")
        return
      }
      let av = UIActivityViewController(activityItems: urls, applicationActivities: nil)
      if let pop = av.popoverPresentationController {
        pop.sourceView = vc.view
        pop.sourceRect = self.anchor(vc.view, args.x, args.y)
      }
      vc.present(av, animated: true, completion: nil)
      invoke.resolve()
    }
  }

  // Datei ansehen (PDF, Bild …) mit Quick Look – dort auch Teilen und Drucken
  @objc public func previewFile(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(PathArgs.self)
    DispatchQueue.main.async {
      guard let vc = self.manager.viewController else {
        invoke.reject("Kein Fenster verfügbar")
        return
      }
      self.previewItems = [URL(fileURLWithPath: args.path)]
      let ql = QLPreviewController()
      ql.dataSource = self
      vc.present(ql, animated: true, completion: nil)
      invoke.resolve()
    }
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int {
    return previewItems.count
  }

  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    return previewItems[index] as NSURL
  }
}

@_cdecl("init_plugin_findocu_ios")
public func initPlugin() -> Plugin {
  return FinDocuPlugin()
}
