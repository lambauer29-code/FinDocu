// FinDocu – iPhone/iPad-Funktionen
// Etappe 1: Drucken (AirPrint), Teilen / „In Dateien sichern“, Vorschau (Quick Look)
import QuickLook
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

class FinDocuPlugin: Plugin, QLPreviewControllerDataSource {
  var previewItems: [URL] = []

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
