use sea_orm::{
    sea_query::Expr, ActiveModelTrait, ActiveValue::Set, ColumnTrait, ConnectionTrait, Database,
    ConnectOptions, DatabaseBackend, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Statement,
};
use serde_json::{json, Value};
use std::path::PathBuf;
use uuid::Uuid;

use crate::entities::{asset, block, sync_queue, workspace};

// ── DTO types returned to the frontend ──────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct WorkspaceRow {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct BlockRow {
    pub id: String,
    pub parent_id: Option<String>,
    #[serde(rename = "type")]
    pub block_type: String,
    pub properties: String,
    pub position: i32,
    pub workspace_id: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct AssetRow {
    pub id: String,
    pub block_id: Option<String>,
    pub workspace_id: String,
    pub file_name: String,
    pub content_type: String,
    pub size_bytes: i64,
    pub local_path: String,
    pub storage_key: Option<String>,
    pub uploaded: bool,
    pub created_at: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct SyncQueueItem {
    pub id: i64,
    pub block_id: String,
    pub operation: String,
    pub payload: String,
    pub created_at: String,
}

// ── Database setup ────────────────────────────────────────────────

pub async fn open_db(path: &PathBuf) -> Result<DatabaseConnection, sea_orm::DbErr> {
    // Convert OS path to SQLite URL (forward slashes required on all platforms)
    let path_str = path.to_string_lossy().replace('\\', "/");
    let url = format!("sqlite:///{}?mode=rwc", path_str);

    let mut options = ConnectOptions::new(url);
    // SQLx applies these to every pooled connection when it opens.
    options.map_sqlx_sqlite_opts(|opts| {
        opts.pragma("journal_mode", "WAL")
            .pragma("synchronous", "NORMAL")
            .pragma("foreign_keys", "ON")
            .pragma("busy_timeout", "5000")
            .pragma("cache_size", "-64000")
            .pragma("mmap_size", "2147483648")
            .pragma("temp_store", "MEMORY")
    });
    let conn = Database::connect(options).await?;

    run_migrations(&conn).await?;
    Ok(conn)
}

async fn run_migrations(conn: &DatabaseConnection) -> Result<(), sea_orm::DbErr> {
    // Execute each DDL statement individually to avoid multi-statement issues
    let stmts = [
        "CREATE TABLE IF NOT EXISTS workspaces (\
            id          TEXT PRIMARY KEY NOT NULL,\
            name        TEXT NOT NULL DEFAULT '',\
            created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),\
            updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))\
        )",
        "CREATE TABLE IF NOT EXISTS blocks (\
            id           TEXT PRIMARY KEY NOT NULL,\
            parent_id    TEXT,\
            type         TEXT NOT NULL DEFAULT 'paragraph',\
            properties   TEXT NOT NULL DEFAULT '{}',\
            position     INTEGER NOT NULL DEFAULT 0,\
            workspace_id TEXT NOT NULL,\
            yjs_state    BLOB,\
            created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),\
            updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),\
            is_deleted   INTEGER NOT NULL DEFAULT 0\
        )",
        "CREATE INDEX IF NOT EXISTS idx_blocks_parent     ON blocks(parent_id)",
        "CREATE INDEX IF NOT EXISTS idx_blocks_workspace  ON blocks(workspace_id)",
        "CREATE INDEX IF NOT EXISTS idx_blocks_parent_pos ON blocks(parent_id, position)",
        "CREATE TABLE IF NOT EXISTS assets (\
            id            TEXT PRIMARY KEY NOT NULL,\
            block_id      TEXT,\
            workspace_id  TEXT NOT NULL,\
            file_name     TEXT NOT NULL,\
            content_type  TEXT NOT NULL DEFAULT 'application/octet-stream',\
            size_bytes    INTEGER NOT NULL DEFAULT 0,\
            local_path    TEXT NOT NULL,\
            storage_key   TEXT,\
            uploaded      INTEGER NOT NULL DEFAULT 0,\
            created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))\
        )",
        "CREATE VIRTUAL TABLE IF NOT EXISTS blocks_fts USING fts5(\
            id UNINDEXED,\
            type UNINDEXED,\
            content\
        )",
        "CREATE TABLE IF NOT EXISTS sync_queue (\
            id         INTEGER PRIMARY KEY AUTOINCREMENT,\
            block_id   TEXT NOT NULL,\
            operation  TEXT NOT NULL,\
            payload    TEXT NOT NULL DEFAULT '{}',\
            created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),\
            synced     INTEGER NOT NULL DEFAULT 0\
        )",
        "CREATE INDEX IF NOT EXISTS idx_sync_queue_synced ON sync_queue(synced)",
        // FTS triggers — automatically maintain search index on block changes
        "CREATE TRIGGER IF NOT EXISTS blocks_fts_insert AFTER INSERT ON blocks \
         WHEN NEW.is_deleted = 0 BEGIN \
           INSERT OR REPLACE INTO blocks_fts(id, type, content) VALUES (NEW.id, NEW.type, NEW.properties); \
         END",
        "CREATE TRIGGER IF NOT EXISTS blocks_fts_update AFTER UPDATE ON blocks \
         WHEN NEW.is_deleted = 0 BEGIN \
           DELETE FROM blocks_fts WHERE id = OLD.id; \
           INSERT INTO blocks_fts(id, type, content) VALUES (NEW.id, NEW.type, NEW.properties); \
         END",
        "CREATE TRIGGER IF NOT EXISTS blocks_fts_delete AFTER UPDATE ON blocks \
         WHEN NEW.is_deleted = 1 BEGIN \
           DELETE FROM blocks_fts WHERE id = OLD.id; \
         END",
    ];

    for sql in &stmts {
        conn.execute(Statement::from_string(
            DatabaseBackend::Sqlite,
            sql.to_string(),
        ))
        .await?;
    }

    Ok(())
}

fn now_str() -> String {
    chrono::Utc::now()
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}

fn parse_properties(properties: &str) -> Value {
    serde_json::from_str(properties).unwrap_or_else(|_| json!({}))
}

fn serialize_properties(properties: Value) -> String {
    serde_json::to_string(&properties).unwrap_or_else(|_| "{}".to_string())
}

fn to_block_row(m: block::Model) -> BlockRow {
    BlockRow {
        id: m.id,
        parent_id: m.parent_id,
        block_type: m.block_type,
        properties: serialize_properties(m.properties),
        position: m.position,
        workspace_id: m.workspace_id,
        created_at: m.created_at,
        updated_at: m.updated_at,
    }
}

// ── Workspace operations ──────────────────────────────────────────

pub async fn get_workspaces(
    conn: &DatabaseConnection,
) -> Result<Vec<WorkspaceRow>, sea_orm::DbErr> {
    let rows = workspace::Entity::find()
        .order_by_desc(workspace::Column::UpdatedAt)
        .all(conn)
        .await?;

    Ok(rows
        .into_iter()
        .map(|m| WorkspaceRow {
            id: m.id,
            name: m.name,
            created_at: m.created_at,
            updated_at: m.updated_at,
        })
        .collect())
}

pub async fn create_workspace(
    conn: &DatabaseConnection,
    name: &str,
) -> Result<WorkspaceRow, sea_orm::DbErr> {
    let id = Uuid::new_v4().to_string();
    let now = now_str();

    workspace::ActiveModel {
        id: Set(id.clone()),
        name: Set(name.to_string()),
        created_at: Set(now.clone()),
        updated_at: Set(now.clone()),
    }
    .insert(conn)
    .await?;

    Ok(WorkspaceRow {
        id,
        name: name.to_string(),
        created_at: now.clone(),
        updated_at: now,
    })
}

// ── Block operations ──────────────────────────────────────────────

pub async fn get_children(
    conn: &DatabaseConnection,
    workspace_id: &str,
    parent_id: Option<&str>,
) -> Result<Vec<BlockRow>, sea_orm::DbErr> {
    let mut query = block::Entity::find()
        .filter(block::Column::WorkspaceId.eq(workspace_id))
        .filter(block::Column::IsDeleted.eq(0))
        .order_by_asc(block::Column::Position);

    query = match parent_id {
        Some(pid) => query.filter(block::Column::ParentId.eq(pid)),
        None => query.filter(block::Column::ParentId.is_null()),
    };

    Ok(query
        .all(conn)
        .await?
        .into_iter()
        .map(to_block_row)
        .collect())
}

pub async fn get_databases(
    conn: &DatabaseConnection,
    workspace_id: &str,
) -> Result<Vec<BlockRow>, sea_orm::DbErr> {
    Ok(block::Entity::find()
        .filter(block::Column::WorkspaceId.eq(workspace_id))
        .filter(block::Column::BlockType.eq("database"))
        .filter(block::Column::IsDeleted.eq(0))
        .order_by_asc(block::Column::CreatedAt)
        .all(conn)
        .await?
        .into_iter()
        .map(to_block_row)
        .collect())
}

pub async fn get_block(
    conn: &DatabaseConnection,
    id: &str,
) -> Result<Option<BlockRow>, sea_orm::DbErr> {
    Ok(block::Entity::find_by_id(id)
        .filter(block::Column::IsDeleted.eq(0))
        .one(conn)
        .await?
        .map(to_block_row))
}

pub async fn create_block(
    conn: &DatabaseConnection,
    id: Option<&str>,
    parent_id: Option<&str>,
    block_type: &str,
    properties: &str,
    position: i32,
    workspace_id: &str,
) -> Result<BlockRow, sea_orm::DbErr> {
    let id = match id {
        Some(id) => Uuid::parse_str(id)
            .map_err(|err| sea_orm::DbErr::Custom(format!("Invalid block id: {err}")))?,
        None => Uuid::new_v4(),
    }
    .to_string();
    let now = now_str();

    block::ActiveModel {
        id: Set(id.clone()),
        parent_id: Set(parent_id.map(|s| s.to_string())),
        block_type: Set(block_type.to_string()),
        properties: Set(parse_properties(properties)),
        position: Set(position),
        workspace_id: Set(workspace_id.to_string()),
        yjs_state: Set(None),
        created_at: Set(now.clone()),
        updated_at: Set(now.clone()),
        is_deleted: Set(0),
    }
    .insert(conn)
    .await?;

    // FTS is updated automatically via trigger

    sync_queue::ActiveModel {
        id: sea_orm::ActiveValue::NotSet,
        block_id: Set(id.clone()),
        operation: Set("create".to_string()),
        payload: Set(properties.to_string()),
        created_at: Set(now.clone()),
        synced: Set(0),
    }
    .insert(conn)
    .await?;

    Ok(BlockRow {
        id,
        parent_id: parent_id.map(|s| s.to_string()),
        block_type: block_type.to_string(),
        properties: properties.to_string(),
        position,
        workspace_id: workspace_id.to_string(),
        created_at: now.clone(),
        updated_at: now,
    })
}

pub async fn update_block(
    conn: &DatabaseConnection,
    id: &str,
    block_type: Option<&str>,
    properties: Option<&str>,
    position: Option<i32>,
) -> Result<bool, sea_orm::DbErr> {
    let Some(row) = block::Entity::find_by_id(id).one(conn).await? else {
        return Ok(false);
    };

    let now = now_str();
    let mut active: block::ActiveModel = row.into();
    active.updated_at = Set(now.clone());
    if let Some(t) = block_type {
        active.block_type = Set(t.to_string());
    }
    if let Some(p) = properties {
        active.properties = Set(parse_properties(p));
    }
    if let Some(pos) = position {
        active.position = Set(pos);
    }
    active.update(conn).await?;

    // FTS is updated automatically via trigger

    sync_queue::ActiveModel {
        id: sea_orm::ActiveValue::NotSet,
        block_id: Set(id.to_string()),
        operation: Set("update".to_string()),
        payload: Set(properties.unwrap_or("{}").to_string()),
        created_at: Set(now),
        synced: Set(0),
    }
    .insert(conn)
    .await?;

    Ok(true)
}

pub async fn delete_block(conn: &DatabaseConnection, id: &str) -> Result<bool, sea_orm::DbErr> {
    let Some(row) = block::Entity::find_by_id(id).one(conn).await? else {
        return Ok(false);
    };

    let now = now_str();
    let mut active: block::ActiveModel = row.into();
    active.is_deleted = Set(1);
    active.updated_at = Set(now.clone());
    active.update(conn).await?;

    // FTS is cleaned up automatically via trigger (is_deleted = 1)

    sync_queue::ActiveModel {
        id: sea_orm::ActiveValue::NotSet,
        block_id: Set(id.to_string()),
        operation: Set("delete".to_string()),
        payload: Set("{}".to_string()),
        created_at: Set(now),
        synced: Set(0),
    }
    .insert(conn)
    .await?;

    Ok(true)
}

pub async fn search_blocks(
    conn: &DatabaseConnection,
    workspace_id: &str,
    query: &str,
) -> Result<Vec<BlockRow>, sea_orm::DbErr> {
    let escaped = query.replace('"', "\"\"");
    let fts_query = format!("\"{}\"", escaped);

    let rows = conn
        .query_all(Statement::from_sql_and_values(
            DatabaseBackend::Sqlite,
            "SELECT b.id, b.parent_id, b.type, b.properties, b.position, b.workspace_id, b.created_at, b.updated_at \
             FROM blocks b \
             INNER JOIN blocks_fts f ON b.id = f.id \
             WHERE f.blocks_fts MATCH $1 AND b.workspace_id = $2 AND b.is_deleted = 0 \
             ORDER BY b.position",
            [fts_query.into(), workspace_id.into()],
        ))
        .await?;

    Ok(rows
        .into_iter()
        .map(|r| BlockRow {
            id: r.try_get("", "id").unwrap_or_default(),
            parent_id: r.try_get("", "parent_id").ok(),
            block_type: r.try_get("", "type").unwrap_or_default(),
            properties: r.try_get("", "properties").unwrap_or_default(),
            position: r.try_get("", "position").unwrap_or(0),
            workspace_id: r.try_get("", "workspace_id").unwrap_or_default(),
            created_at: r.try_get("", "created_at").unwrap_or_default(),
            updated_at: r.try_get("", "updated_at").unwrap_or_default(),
        })
        .collect())
}

// ── Asset operations ──────────────────────────────────────────────

pub async fn create_asset(
    conn: &DatabaseConnection,
    block_id: Option<&str>,
    workspace_id: &str,
    file_name: &str,
    content_type: &str,
    size_bytes: i64,
    local_path: &str,
) -> Result<AssetRow, sea_orm::DbErr> {
    let id = Uuid::new_v4().to_string();
    let now = now_str();

    asset::ActiveModel {
        id: Set(id.clone()),
        block_id: Set(block_id.map(|s| s.to_string())),
        workspace_id: Set(workspace_id.to_string()),
        file_name: Set(file_name.to_string()),
        content_type: Set(content_type.to_string()),
        size_bytes: Set(size_bytes),
        local_path: Set(local_path.to_string()),
        storage_key: Set(None),
        uploaded: Set(0),
        created_at: Set(now.clone()),
    }
    .insert(conn)
    .await?;

    Ok(AssetRow {
        id,
        block_id: block_id.map(|s| s.to_string()),
        workspace_id: workspace_id.to_string(),
        file_name: file_name.to_string(),
        content_type: content_type.to_string(),
        size_bytes,
        local_path: local_path.to_string(),
        storage_key: None,
        uploaded: false,
        created_at: now,
    })
}

// ── Sync queue operations ─────────────────────────────────────────

pub async fn get_pending_syncs(
    conn: &DatabaseConnection,
) -> Result<Vec<SyncQueueItem>, sea_orm::DbErr> {
    Ok(sync_queue::Entity::find()
        .filter(sync_queue::Column::Synced.eq(0))
        .order_by_asc(sync_queue::Column::Id)
        .all(conn)
        .await?
        .into_iter()
        .map(|m| SyncQueueItem {
            id: m.id,
            block_id: m.block_id,
            operation: m.operation,
            payload: m.payload,
            created_at: m.created_at,
        })
        .collect())
}

pub async fn mark_synced(conn: &DatabaseConnection, ids: &[i64]) -> Result<(), sea_orm::DbErr> {
    sync_queue::Entity::update_many()
        .col_expr(sync_queue::Column::Synced, Expr::value(1))
        .filter(sync_queue::Column::Id.is_in(ids.to_vec()))
        .exec(conn)
        .await?;
    Ok(())
}

// ── Yjs state operations ──────────────────────────────────────────

/// Save the full Yjs document state (binary) for a block/page.
pub async fn save_yjs_state(
    conn: &DatabaseConnection,
    block_id: &str,
    state: &[u8],
) -> Result<bool, sea_orm::DbErr> {
    let Some(row) = block::Entity::find_by_id(block_id).one(conn).await? else {
        return Ok(false);
    };

    let now = now_str();
    let mut active: block::ActiveModel = row.into();
    active.yjs_state = Set(Some(state.to_vec()));
    active.updated_at = Set(now);
    active.update(conn).await?;

    Ok(true)
}

/// Load the Yjs document state (binary) for a block/page.
pub async fn get_yjs_state(
    conn: &DatabaseConnection,
    block_id: &str,
) -> Result<Option<Vec<u8>>, sea_orm::DbErr> {
    let row = block::Entity::find_by_id(block_id).one(conn).await?;
    Ok(row.and_then(|r| r.yjs_state))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn sqlite_connection_applies_per_connection_pragmas() {
        let path = std::env::temp_dir().join(format!("motion-pragmas-{}.db", Uuid::new_v4()));
        let conn = open_db(&path).await.unwrap();
        for (pragma, expected) in [
            ("journal_mode", "wal"),
            ("synchronous", "1"),
            ("cache_size", "-64000"),
            // SQLite's Windows build caps the effective mapping at 2 GiB minus 64 KiB.
            ("mmap_size", "2147418112"),
            ("temp_store", "2"),
        ] {
            let row = conn.query_one(Statement::from_string(DatabaseBackend::Sqlite, format!("PRAGMA {pragma}"))).await.unwrap().unwrap();
            let actual: String = if pragma == "journal_mode" { row.try_get("", pragma).unwrap() } else {
                row.try_get::<i64>("", pragma).unwrap().to_string()
            };
            assert_eq!(actual, expected, "{pragma}");
        }
        drop(conn);
        for suffix in ["", "-wal", "-shm"] {
            let _ = std::fs::remove_file(format!("{}{}", path.display(), suffix));
        }
    }

    #[tokio::test]
    async fn block_creation_preserves_client_ids_and_supports_legacy_callers() {
        let conn = Database::connect("sqlite::memory:").await.unwrap();
        run_migrations(&conn).await.unwrap();
        let workspace = create_workspace(&conn, "Editor test").await.unwrap();
        let id = Uuid::new_v4().to_string();
        let block = create_block(&conn, Some(&id), None, "paragraph", "{}", 0, &workspace.id)
            .await.unwrap();
        assert_eq!(block.id, id);
        assert_eq!(get_block(&conn, &id).await.unwrap().unwrap().id, id);
        assert!(create_block(&conn, Some("invalid"), None, "paragraph", "{}", 1, &workspace.id).await.is_err());
        assert!(create_block(&conn, Some(&id), None, "paragraph", "{}", 1, &workspace.id).await.is_err());
        let legacy = create_block(&conn, None, None, "paragraph", "{}", 1, &workspace.id)
            .await.unwrap();
        assert!(Uuid::parse_str(&legacy.id).is_ok());
        assert_ne!(legacy.id, id);
    }

    #[tokio::test]
    async fn block_properties_preserve_deep_database_schemas() {
        let conn = Database::connect("sqlite::memory:").await.unwrap();
        run_migrations(&conn).await.unwrap();
        let workspace = create_workspace(&conn, "Database test").await.unwrap();
        let properties = json!({
            "title": "Projects",
            "schema": [{
                "id": "status",
                "name": "Status",
                "type": "select",
                "options": [{ "id": "active", "name": "Active", "color": "cyan" }]
            }]
        });
        let block = create_block(
            &conn,
            None,
            None,
            "database",
            &properties.to_string(),
            0,
            &workspace.id,
        ).await.unwrap();
        let stored: Value = serde_json::from_str(&get_block(&conn, &block.id).await.unwrap().unwrap().properties).unwrap();
        assert_eq!(stored, properties);
    }
    #[tokio::test]
    async fn database_discovery_is_workspace_scoped_and_excludes_deleted_and_non_database_blocks() {
        let conn = Database::connect("sqlite::memory:").await.unwrap();
        run_migrations(&conn).await.unwrap();
        let workspace = create_workspace(&conn, "Source workspace").await.unwrap();
        let other = create_workspace(&conn, "Other workspace").await.unwrap();
        let page = create_block(&conn, None, None, "page", "{}", 0, &workspace.id).await.unwrap();
        let source = create_block(&conn, None, Some(&page.id), "database", "{}", 0, &workspace.id).await.unwrap();
        let deleted = create_block(&conn, None, None, "database", "{}", 1, &workspace.id).await.unwrap();
        create_block(&conn, None, None, "database", "{}", 0, &other.id).await.unwrap();
        delete_block(&conn, &deleted.id).await.unwrap();
        let found = get_databases(&conn, &workspace.id).await.unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].id, source.id);
        assert_eq!(found[0].parent_id, Some(page.id));
    }

}
