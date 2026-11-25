use crate::db::{self, AssetRow, BlockRow, SyncQueueItem, WorkspaceRow};
use sea_orm::DatabaseConnection;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{ipc::{InvokeBody, Request, Response}, Manager, State};

/// Managed state – Arc lets us clone cheaply into async tasks.
pub struct DbState(pub Arc<DatabaseConnection>);

// ── Error ────────────────────────────────────────────────────────

#[derive(Debug, thiserror::Error)]
pub enum CommandError {
    #[error("Database error: {0}")]
    Db(#[from] sea_orm::DbErr),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Not found")]
    NotFound,
    #[error("Invalid binary payload: {0}")]
    InvalidPayload(&'static str),
}

impl serde::Serialize for CommandError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

type CmdResult<T> = Result<T, CommandError>;

// ── Workspace commands ────────────────────────────────────────────

#[tauri::command]
pub async fn get_workspaces(db: State<'_, DbState>) -> CmdResult<Vec<WorkspaceRow>> {
    Ok(db::get_workspaces(&db.0).await?)
}

#[tauri::command]
pub async fn create_workspace(db: State<'_, DbState>, name: String) -> CmdResult<WorkspaceRow> {
    Ok(db::create_workspace(&db.0, &name).await?)
}

// ── Block commands ────────────────────────────────────────────────

#[tauri::command]
pub async fn get_blocks(
    db: State<'_, DbState>,
    workspace_id: String,
    parent_id: Option<String>,
) -> CmdResult<Vec<BlockRow>> {
    Ok(db::get_children(&db.0, &workspace_id, parent_id.as_deref()).await?)
}

#[tauri::command]
pub async fn get_databases(db: State<'_, DbState>, workspace_id: String) -> CmdResult<Vec<BlockRow>> {
    Ok(db::get_databases(&db.0, &workspace_id).await?)
}

#[tauri::command]
pub async fn get_block(db: State<'_, DbState>, id: String) -> CmdResult<BlockRow> {
    db::get_block(&db.0, &id)
        .await?
        .ok_or(CommandError::NotFound)
}

#[tauri::command]
pub async fn create_block(
    db: State<'_, DbState>,
    id: Option<String>,
    parent_id: Option<String>,
    block_type: String,
    properties: String,
    position: i32,
    workspace_id: String,
) -> CmdResult<BlockRow> {
    Ok(db::create_block(
        &db.0,
        id.as_deref(),
        parent_id.as_deref(),
        &block_type,
        &properties,
        position,
        &workspace_id,
    )
    .await?)
}

#[tauri::command]
pub async fn update_block(
    db: State<'_, DbState>,
    id: String,
    block_type: Option<String>,
    properties: Option<String>,
    position: Option<i32>,
) -> CmdResult<bool> {
    Ok(db::update_block(
        &db.0,
        &id,
        block_type.as_deref(),
        properties.as_deref(),
        position,
    )
    .await?)
}

#[tauri::command]
pub async fn delete_block(db: State<'_, DbState>, id: String) -> CmdResult<bool> {
    Ok(db::delete_block(&db.0, &id).await?)
}

// ── Search ────────────────────────────────────────────────────────

#[tauri::command]
pub async fn search_blocks(
    db: State<'_, DbState>,
    workspace_id: String,
    query: String,
) -> CmdResult<Vec<BlockRow>> {
    Ok(db::search_blocks(&db.0, &workspace_id, &query).await?)
}

// ── Asset commands ────────────────────────────────────────────────

#[tauri::command]
pub async fn save_asset(
    db: State<'_, DbState>,
    app_handle: tauri::AppHandle,
    block_id: Option<String>,
    workspace_id: String,
    file_name: String,
    content_type: String,
    data: Vec<u8>,
) -> CmdResult<AssetRow> {
    let app_data = app_handle
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let assets_dir = app_data.join("assets").join(&workspace_id);
    std::fs::create_dir_all(&assets_dir)?;

    let ext = file_name.rsplit('.').next().unwrap_or("bin");
    let asset_id = uuid::Uuid::new_v4().to_string();
    let local_filename = format!("{}.{}", asset_id, ext);
    let local_path = assets_dir.join(&local_filename);

    std::fs::write(&local_path, &data)?;

    Ok(db::create_asset(
        &db.0,
        block_id.as_deref(),
        &workspace_id,
        &file_name,
        &content_type,
        data.len() as i64,
        local_path.to_str().unwrap_or(""),
    )
    .await?)
}

#[tauri::command]
pub async fn get_asset_path(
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

// ── Sync commands ─────────────────────────────────────────────────

#[tauri::command]
pub async fn get_pending_syncs(db: State<'_, DbState>) -> CmdResult<Vec<SyncQueueItem>> {
    Ok(db::get_pending_syncs(&db.0).await?)
}

#[tauri::command]
pub async fn mark_synced(db: State<'_, DbState>, ids: Vec<i64>) -> CmdResult<()> {
    Ok(db::mark_synced(&db.0, &ids).await?)
}

// ── Yjs state commands ────────────────────────────────────────────

#[tauri::command]
pub async fn save_yjs_state(
    db: State<'_, DbState>,
    request: Request<'_>,
) -> CmdResult<bool> {
    let block_id = request.headers().get("x-block-id")
        .ok_or(CommandError::InvalidPayload("missing block id"))?
        .to_str().map_err(|_| CommandError::InvalidPayload("invalid block id"))?;
    let InvokeBody::Raw(state) = request.body() else {
        return Err(CommandError::InvalidPayload("expected raw bytes"));
    };
    Ok(db::save_yjs_state(&db.0, block_id, state).await?)
}

#[tauri::command]
pub async fn get_yjs_state(db: State<'_, DbState>, block_id: String) -> CmdResult<Response> {
    Ok(Response::new(db::get_yjs_state(&db.0, &block_id).await?.unwrap_or_default()))
}
