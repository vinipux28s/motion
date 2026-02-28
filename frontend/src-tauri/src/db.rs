use rusqlite::{Connection, Result, params};
use std::path::PathBuf;
use std::sync::Mutex;

/// Thread-safe wrapper around the SQLite connection.
pub struct Database {
    pub conn: Mutex<Connection>,
}

impl Database {
    /// Open (or create) the local Motion database at the given path.
    pub fn open(path: &PathBuf) -> Result<Self> {
        // Ensure parent directory exists
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).ok();
        }

        let conn = Connection::open(path)?;

        // Performance pragmas for local-first speed
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;
             PRAGMA busy_timeout = 5000;
             PRAGMA cache_size = -20000;"  // ~20 MB cache
        )?;

        let db = Self { conn: Mutex::new(conn) };
        db.run_migrations()?;
        Ok(db)
    }

    /// Create tables if they don't exist yet.
    fn run_migrations(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();

        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS workspaces (
                id          TEXT PRIMARY KEY NOT NULL,
                name        TEXT NOT NULL DEFAULT '',
                created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            );

            CREATE TABLE IF NOT EXISTS blocks (
                id           TEXT PRIMARY KEY NOT NULL,
                parent_id    TEXT,
                type         TEXT NOT NULL DEFAULT 'paragraph',
                properties   TEXT NOT NULL DEFAULT '{}',
                position     INTEGER NOT NULL DEFAULT 0,
                workspace_id TEXT NOT NULL,
                yjs_state    BLOB,
                created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                is_deleted   INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (parent_id)    REFERENCES blocks(id),
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
            );

            CREATE INDEX IF NOT EXISTS idx_blocks_parent      ON blocks(parent_id);
            CREATE INDEX IF NOT EXISTS idx_blocks_workspace    ON blocks(workspace_id);
            CREATE INDEX IF NOT EXISTS idx_blocks_parent_pos   ON blocks(parent_id, position);
            CREATE INDEX IF NOT EXISTS idx_blocks_type         ON blocks(type);

            CREATE TABLE IF NOT EXISTS assets (
                id            TEXT PRIMARY KEY NOT NULL,
                block_id      TEXT,
                workspace_id  TEXT NOT NULL,
                file_name     TEXT NOT NULL,
                content_type  TEXT NOT NULL DEFAULT 'application/octet-stream',
                size_bytes    INTEGER NOT NULL DEFAULT 0,
                local_path    TEXT NOT NULL,
                storage_key   TEXT,
                uploaded      INTEGER NOT NULL DEFAULT 0,
                created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                FOREIGN KEY (block_id)      REFERENCES blocks(id),
                FOREIGN KEY (workspace_id)  REFERENCES workspaces(id)
            );

            CREATE INDEX IF NOT EXISTS idx_assets_block     ON assets(block_id);
            CREATE INDEX IF NOT EXISTS idx_assets_workspace ON assets(workspace_id);

            -- Full-text search virtual table for lightning-fast search
            CREATE VIRTUAL TABLE IF NOT EXISTS blocks_fts USING fts5(
                id UNINDEXED,
                type UNINDEXED,
                content,
                content_rowid=rowid
            );

            -- Sync queue: tracks changes that need to be pushed to the server
            CREATE TABLE IF NOT EXISTS sync_queue (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                block_id    TEXT NOT NULL,
                operation   TEXT NOT NULL,  -- 'create' | 'update' | 'delete'
                payload     TEXT NOT NULL DEFAULT '{}',
                created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                synced      INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (block_id) REFERENCES blocks(id)
            );

            CREATE INDEX IF NOT EXISTS idx_sync_queue_synced ON sync_queue(synced);
            "
        )?;

        Ok(())
    }
}

// ── Block CRUD operations ───────────────────────────────────────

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

impl Database {
    /// Get child blocks of a parent (or root pages when parent_id is None).
    pub fn get_children(&self, workspace_id: &str, parent_id: Option<&str>) -> Result<Vec<BlockRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, parent_id, type, properties, position, workspace_id, created_at, updated_at
             FROM blocks
             WHERE workspace_id = ?1 AND parent_id IS ?2 AND is_deleted = 0
             ORDER BY position"
        )?;

        let rows = stmt.query_map(params![workspace_id, parent_id], |row| {
            Ok(BlockRow {
                id: row.get(0)?,
                parent_id: row.get(1)?,
                block_type: row.get(2)?,
                properties: row.get(3)?,
                position: row.get(4)?,
                workspace_id: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(rows)
    }

    /// Get a single block by id.
    pub fn get_block(&self, id: &str) -> Result<Option<BlockRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, parent_id, type, properties, position, workspace_id, created_at, updated_at
             FROM blocks
             WHERE id = ?1 AND is_deleted = 0"
        )?;

        let mut rows = stmt.query_map(params![id], |row| {
            Ok(BlockRow {
                id: row.get(0)?,
                parent_id: row.get(1)?,
                block_type: row.get(2)?,
                properties: row.get(3)?,
                position: row.get(4)?,
                workspace_id: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?;

        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    }

    /// Create a new block and enqueue it for sync.
    pub fn create_block(
        &self,
        id: &str,
        parent_id: Option<&str>,
        block_type: &str,
        properties: &str,
        position: i32,
        workspace_id: &str,
    ) -> Result<BlockRow> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

        conn.execute(
            "INSERT INTO blocks (id, parent_id, type, properties, position, workspace_id, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
            params![id, parent_id, block_type, properties, position, workspace_id, now],
        )?;

        // Update FTS index
        Self::update_fts_static(&conn, id, block_type, properties)?;

        // Enqueue for sync
        conn.execute(
            "INSERT INTO sync_queue (block_id, operation, payload) VALUES (?1, 'create', ?2)",
            params![id, properties],
        )?;

        Ok(BlockRow {
            id: id.to_string(),
            parent_id: parent_id.map(|s| s.to_string()),
            block_type: block_type.to_string(),
            properties: properties.to_string(),
            position,
            workspace_id: workspace_id.to_string(),
            created_at: now.clone(),
            updated_at: now,
        })
    }

    /// Update an existing block.
    pub fn update_block(
        &self,
        id: &str,
        block_type: Option<&str>,
        properties: Option<&str>,
        position: Option<i32>,
    ) -> Result<bool> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

        // Build dynamic SET clause
        let mut sets = vec!["updated_at = ?1".to_string()];
        let mut param_idx = 2u32;
        let mut param_values: Vec<Box<dyn rusqlite::types::ToSql>> = vec![Box::new(now)];

        if let Some(t) = block_type {
            sets.push(format!("type = ?{}", param_idx));
            param_values.push(Box::new(t.to_string()));
            param_idx += 1;
        }
        if let Some(p) = properties {
            sets.push(format!("properties = ?{}", param_idx));
            param_values.push(Box::new(p.to_string()));
            param_idx += 1;
        }
        if let Some(pos) = position {
            sets.push(format!("position = ?{}", param_idx));
            param_values.push(Box::new(pos));
            param_idx += 1;
        }

        // id as last param
        let id_param_idx = param_idx;
        param_values.push(Box::new(id.to_string()));

        let sql = format!(
            "UPDATE blocks SET {} WHERE id = ?{} AND is_deleted = 0",
            sets.join(", "),
            id_param_idx
        );

        let params_refs: Vec<&dyn rusqlite::types::ToSql> = param_values.iter().map(|p| p.as_ref()).collect();
        let affected = conn.execute(&sql, params_refs.as_slice())?;

        if affected > 0 {
            // Update FTS
            if let Some(props) = properties {
                let bt = block_type.unwrap_or("paragraph");
                Self::update_fts_static(&conn, id, bt, props)?;
            }

            // Enqueue for sync
            conn.execute(
                "INSERT INTO sync_queue (block_id, operation, payload) VALUES (?1, 'update', ?2)",
                params![id, properties.unwrap_or("{}")],
            )?;
        }

        Ok(affected > 0)
    }

    /// Soft-delete a block.
    pub fn delete_block(&self, id: &str) -> Result<bool> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

        let affected = conn.execute(
            "UPDATE blocks SET is_deleted = 1, updated_at = ?1 WHERE id = ?2",
            params![now, id],
        )?;

        if affected > 0 {
            // Remove from FTS
            conn.execute("DELETE FROM blocks_fts WHERE id = ?1", params![id])?;

            // Enqueue for sync
            conn.execute(
                "INSERT INTO sync_queue (block_id, operation) VALUES (?1, 'delete')",
                params![id],
            )?;
        }

        Ok(affected > 0)
    }

    /// Full-text search across all blocks in a workspace.
    pub fn search_blocks(&self, workspace_id: &str, query: &str) -> Result<Vec<BlockRow>> {
        let conn = self.conn.lock().unwrap();

        let fts_query = format!("{}*", query.replace('"', "\"\""));

        let mut stmt = conn.prepare(
            "SELECT b.id, b.parent_id, b.type, b.properties, b.position, b.workspace_id, b.created_at, b.updated_at
             FROM blocks_fts f
             JOIN blocks b ON b.id = f.id
             WHERE blocks_fts MATCH ?1 AND b.workspace_id = ?2 AND b.is_deleted = 0
             ORDER BY rank
             LIMIT 50"
        )?;

        let rows = stmt.query_map(params![fts_query, workspace_id], |row| {
            Ok(BlockRow {
                id: row.get(0)?,
                parent_id: row.get(1)?,
                block_type: row.get(2)?,
                properties: row.get(3)?,
                position: row.get(4)?,
                workspace_id: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(rows)
    }

    // ── FTS helper ──────────────────────────────────────────────

    fn update_fts_static(conn: &Connection, id: &str, block_type: &str, properties: &str) -> Result<()> {
        // Extract text from properties JSON for FTS indexing
        let text = extract_text_from_properties(properties);

        // Upsert into FTS
        conn.execute("DELETE FROM blocks_fts WHERE id = ?1", params![id])?;
        conn.execute(
            "INSERT INTO blocks_fts (id, type, content) VALUES (?1, ?2, ?3)",
            params![id, block_type, text],
        )?;

        Ok(())
    }
}

// ── Workspace operations ────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct WorkspaceRow {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
}

impl Database {
    pub fn get_workspaces(&self) -> Result<Vec<WorkspaceRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, created_at, updated_at FROM workspaces ORDER BY updated_at DESC"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(WorkspaceRow {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
                updated_at: row.get(3)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(rows)
    }

    pub fn create_workspace(&self, id: &str, name: &str) -> Result<WorkspaceRow> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();

        conn.execute(
            "INSERT INTO workspaces (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
            params![id, name, now],
        )?;

        Ok(WorkspaceRow {
            id: id.to_string(),
            name: name.to_string(),
            created_at: now.clone(),
            updated_at: now,
        })
    }
}

// ── Asset operations ────────────────────────────────────────────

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

impl Database {
    pub fn create_asset(
        &self,
        id: &str,
        block_id: Option<&str>,
        workspace_id: &str,
        file_name: &str,
        content_type: &str,
        size_bytes: i64,
        local_path: &str,
    ) -> Result<AssetRow> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ").to_string();
        let storage_key = format!("workspaces/{}/assets/{}", workspace_id, id);

        conn.execute(
            "INSERT INTO assets (id, block_id, workspace_id, file_name, content_type, size_bytes, local_path, storage_key, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![id, block_id, workspace_id, file_name, content_type, size_bytes, local_path, storage_key, now],
        )?;

        Ok(AssetRow {
            id: id.to_string(),
            block_id: block_id.map(|s| s.to_string()),
            workspace_id: workspace_id.to_string(),
            file_name: file_name.to_string(),
            content_type: content_type.to_string(),
            size_bytes,
            local_path: local_path.to_string(),
            storage_key: Some(storage_key),
            uploaded: false,
            created_at: now,
        })
    }

    pub fn mark_asset_uploaded(&self, id: &str) -> Result<bool> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "UPDATE assets SET uploaded = 1 WHERE id = ?1",
            params![id],
        )?;
        Ok(affected > 0)
    }

    pub fn get_pending_uploads(&self) -> Result<Vec<AssetRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, block_id, workspace_id, file_name, content_type, size_bytes, local_path, storage_key, uploaded, created_at
             FROM assets WHERE uploaded = 0"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(AssetRow {
                id: row.get(0)?,
                block_id: row.get(1)?,
                workspace_id: row.get(2)?,
                file_name: row.get(3)?,
                content_type: row.get(4)?,
                size_bytes: row.get(5)?,
                local_path: row.get(6)?,
                storage_key: row.get(7)?,
                uploaded: row.get(8)?,
                created_at: row.get(9)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(rows)
    }
}

// ── Sync queue operations ───────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct SyncQueueItem {
    pub id: i64,
    pub block_id: String,
    pub operation: String,
    pub payload: String,
    pub created_at: String,
}

impl Database {
    pub fn get_pending_syncs(&self) -> Result<Vec<SyncQueueItem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, block_id, operation, payload, created_at
             FROM sync_queue WHERE synced = 0 ORDER BY id"
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(SyncQueueItem {
                id: row.get(0)?,
                block_id: row.get(1)?,
                operation: row.get(2)?,
                payload: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?.collect::<Result<Vec<_>>>()?;

        Ok(rows)
    }

    pub fn mark_synced(&self, ids: &[i64]) -> Result<()> {
        if ids.is_empty() { return Ok(()); }
        let conn = self.conn.lock().unwrap();
        let placeholders: Vec<String> = ids.iter().map(|_| "?".to_string()).collect();
        let sql = format!("UPDATE sync_queue SET synced = 1 WHERE id IN ({})", placeholders.join(", "));

        let params: Vec<Box<dyn rusqlite::types::ToSql>> = ids.iter().map(|id| Box::new(*id) as Box<dyn rusqlite::types::ToSql>).collect();
        let params_refs: Vec<&dyn rusqlite::types::ToSql> = params.iter().map(|p| p.as_ref()).collect();
        conn.execute(&sql, params_refs.as_slice())?;
        Ok(())
    }
}

// ── Utility ─────────────────────────────────────────────────────

/// Extract searchable text content from a JSON properties string.
fn extract_text_from_properties(properties: &str) -> String {
    // Try to extract "text" field from the JSON
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(properties) {
        let mut texts = Vec::new();
        extract_text_recursive(&val, &mut texts);
        texts.join(" ")
    } else {
        String::new()
    }
}

fn extract_text_recursive(val: &serde_json::Value, out: &mut Vec<String>) {
    match val {
        serde_json::Value::String(s) => out.push(s.clone()),
        serde_json::Value::Object(map) => {
            for v in map.values() {
                extract_text_recursive(v, out);
            }
        }
        serde_json::Value::Array(arr) => {
            for v in arr {
                extract_text_recursive(v, out);
            }
        }
        _ => {}
    }
}
