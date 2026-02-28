use crate::db::{BlockRow, Database, WorkspaceRow, AssetRow, SyncQueueItem};
use std::path::PathBuf;
use tauri::{Manager, State};

/// Managed state holding our local SQLite database.
pub struct DbState(pub Database);

// ── Error handling ──────────────────────────────────────────────

#[derive(Debug, thiserror::Error)]
pub enum CommandError {
    #[error("Database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Not found")]
    NotFound,
}

// Tauri requires errors to be serializable
impl serde::Serialize for CommandError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

type CmdResult<T> = Result<T, CommandError>;

// ── Workspace commands ──────────────────────────────────────────

#[tauri::command]
pub fn get_workspaces(db: State<'_, DbState>) -> CmdResult<Vec<WorkspaceRow>> {
    Ok(db.0.get_workspaces()?)
}

#[tauri::command]
pub fn create_workspace(db: State<'_, DbState>, name: String) -> CmdResult<WorkspaceRow> {
    let id = uuid::Uuid::new_v4().to_string();
    Ok(db.0.create_workspace(&id, &name)?)
}

// ── Block commands ──────────────────────────────────────────────

#[tauri::command]
pub fn get_blocks(
    db: State<'_, DbState>,
    workspace_id: String,
    parent_id: Option<String>,
) -> CmdResult<Vec<BlockRow>> {
    Ok(db.0.get_children(&workspace_id, parent_id.as_deref())?)
}

#[tauri::command]
pub fn get_block(db: State<'_, DbState>, id: String) -> CmdResult<BlockRow> {
    db.0.get_block(&id)?.ok_or(CommandError::NotFound)
}

#[tauri::command]
pub fn create_block(
    db: State<'_, DbState>,
    parent_id: Option<String>,
    block_type: String,
    properties: String,
    position: i32,
    workspace_id: String,
) -> CmdResult<BlockRow> {
    let id = uuid::Uuid::new_v4().to_string();
    Ok(db.0.create_block(&id, parent_id.as_deref(), &block_type, &properties, position, &workspace_id)?)
}

#[tauri::command]
pub fn update_block(
    db: State<'_, DbState>,
    id: String,
    block_type: Option<String>,
    properties: Option<String>,
    position: Option<i32>,
) -> CmdResult<bool> {
    Ok(db.0.update_block(&id, block_type.as_deref(), properties.as_deref(), position)?)
}

#[tauri::command]
pub fn delete_block(db: State<'_, DbState>, id: String) -> CmdResult<bool> {
    Ok(db.0.delete_block(&id)?)
}

// ── Search commands ─────────────────────────────────────────────

#[tauri::command]
pub fn search_blocks(
    db: State<'_, DbState>,
    workspace_id: String,
    query: String,
) -> CmdResult<Vec<BlockRow>> {
    Ok(db.0.search_blocks(&workspace_id, &query)?)
}

// ── Asset commands ──────────────────────────────────────────────

#[tauri::command]
pub fn save_asset(
    db: State<'_, DbState>,
    app_handle: tauri::AppHandle,
    block_id: Option<String>,
    workspace_id: String,
    file_name: String,
    content_type: String,
    data: Vec<u8>,
) -> CmdResult<AssetRow> {
    let id = uuid::Uuid::new_v4().to_string();

    // Save file to local app data
    let app_data = app_handle
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let assets_dir = app_data.join("assets").join(&workspace_id);
    std::fs::create_dir_all(&assets_dir)?;

    let ext = file_name
        .rsplit('.')
        .next()
        .unwrap_or("bin");
    let local_filename = format!("{}.{}", id, ext);
    let local_path = assets_dir.join(&local_filename);

    std::fs::write(&local_path, &data)?;

    let asset = db.0.create_asset(
        &id,
        block_id.as_deref(),
        &workspace_id,
        &file_name,
        &content_type,
        data.len() as i64,
        local_path.to_str().unwrap_or(""),
    )?;

    Ok(asset)
}

#[tauri::command]
pub fn get_asset_path(
    _db: State<'_, DbState>,
    app_handle: tauri::AppHandle,
    workspace_id: String,
    asset_id: String,
    extension: String,
) -> CmdResult<String> {
    let app_data = app_handle
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let local_path = app_data
        .join("assets")
        .join(&workspace_id)
        .join(format!("{}.{}", asset_id, extension));

    if local_path.exists() {
        Ok(local_path.to_string_lossy().to_string())
    } else {
        Err(CommandError::NotFound)
    }
}

// ── Sync commands ───────────────────────────────────────────────

#[tauri::command]
pub fn get_pending_syncs(db: State<'_, DbState>) -> CmdResult<Vec<SyncQueueItem>> {
    Ok(db.0.get_pending_syncs()?)
}

#[tauri::command]
pub fn mark_synced(db: State<'_, DbState>, ids: Vec<i64>) -> CmdResult<()> {
    Ok(db.0.mark_synced(&ids)?)
}
