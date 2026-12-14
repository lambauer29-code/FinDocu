// Befehle, die aus der Oberfläche direkt an das Swift-Modul gehen (plugin:findocu-ios|<befehl>)
const COMMANDS: &[&str] = &["print_pdf", "share_files", "preview_file", "authenticate", "biometric_available", "scan_document", "get_pending_shortcut", "register_listener", "remove_listener"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).ios_path("ios").build();
}
