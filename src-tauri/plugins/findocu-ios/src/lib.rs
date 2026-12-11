//! FinDocu – iPhone/iPad-Funktionen als Swift-Modul (ios/Sources).
//! Die Befehle werden von der Oberfläche direkt aufgerufen: invoke("plugin:findocu-ios|print_pdf", …).
//! Am Mac/Windows/Linux ist das Plugin leer.
use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_findocu_ios);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("findocu-ios")
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            _api.register_ios_plugin(init_plugin_findocu_ios)?;
            Ok(())
        })
        .build()
}
