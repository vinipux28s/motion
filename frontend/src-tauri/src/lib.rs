mod commands;
mod db;

use commands::DbState;
use db::Database;
use std::path::PathBuf;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Resolve the app data directory for the local SQLite database
            let app_data: PathBuf = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));

            let db_path = app_data.join("motion.db");

            let database = Database::open(&db_path)
                .expect("Failed to open local SQLite database");

            app.manage(DbState(database));

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Workspace
            commands::get_workspaces,
            commands::create_workspace,
            // Blocks
            commands::get_blocks,
            commands::get_block,
            commands::create_block,
            commands::update_block,
            commands::delete_block,
            // Search
            commands::search_blocks,
            // Assets
            commands::save_asset,
            commands::get_asset_path,
            // Sync
            commands::get_pending_syncs,
            commands::mark_synced,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
