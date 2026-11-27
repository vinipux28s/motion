mod commands;
mod db;
mod entities;

use commands::DbState;
use db::open_db;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Emitter, Listener, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init());

    #[cfg(debug_assertions)]
    let builder = builder.plugin(
        tauri_plugin_mcp_bridge::Builder::new()
            .bind_address("127.0.0.1")
            .build(),
    );

    builder
        .setup(|app| {
            let app_data: PathBuf = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));

            let db_path = app_data.join("motion.db");
            println!("[motion] Opening database at: {}", db_path.display());

            // Block on async DB setup using Tauri's async runtime
            let conn = tauri::async_runtime::block_on(open_db(&db_path))
                .expect("Failed to open SQLite database");

            app.manage(DbState(Arc::new(conn)));

            // Handle deep links — when the OS opens motion://... we emit to the frontend
            let handle = app.handle().clone();
            app.listen("deep-link://new-url", move |event| {
                if let Some(urls) = event
                    .payload()
                    .strip_prefix('"')
                    .and_then(|s| s.strip_suffix('"'))
                {
                    let _ = handle.emit("deep-link-navigate", urls);
                } else {
                    let _ = handle.emit("deep-link-navigate", event.payload());
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_workspaces,
            commands::create_workspace,
            commands::get_blocks,
            commands::get_databases,
            commands::get_block,
            commands::create_block,
            commands::update_block,
            commands::delete_block,
            commands::search_blocks,
            commands::save_asset,
            commands::get_asset_path,
            commands::get_pending_syncs,
            commands::mark_synced,
            commands::save_yjs_state,
            commands::get_yjs_state,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
