import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";
import { existsSync, readFileSync } from "node:fs";
import type { PoolConfig } from "pg";
import pg from "pg";
import { extractBlockTexts } from "./embedding-text.js";

loadEnvFile(new URL("../../.env", import.meta.url));
loadEnvFile(new URL("../.env", import.meta.url));

const port = Number(process.env.SYNC_PORT ?? process.env.PORT ?? 1234);
const address = process.env.SYNC_HOST ?? "0.0.0.0";
const connectionString =
  process.env.POSTGRES_CONNECTION_STRING ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Set POSTGRES_CONNECTION_STRING or DATABASE_URL for backend-sync.");
}

const pool = new pg.Pool(toPoolConfig(connectionString));

await pool.query(`
  CREATE TABLE IF NOT EXISTS "Documents" (
    id TEXT PRIMARY KEY,
    data BYTEA NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);

const server = new Server({
  name: "motion-sync",
  port,
  address,
  quiet: true,
  debounce: Number(process.env.SYNC_STORE_DEBOUNCE_MS ?? 2000),
  maxDebounce: Number(process.env.SYNC_STORE_MAX_DEBOUNCE_MS ?? 10000),
  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        const result = await pool.query<{ data: Buffer }>(
          `SELECT data FROM "Documents" WHERE id = $1`,
          [documentName],
        );

        return result.rows[0]?.data ?? null;
      },
      store: async ({ documentName, state }) => {
        const blocks = extractBlockTexts(state);
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query(`
            INSERT INTO "Documents" (id, data, updated_at)
            VALUES ($1, $2, NOW())
            ON CONFLICT (id)
            DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
          `,
          [documentName, state]);
          if (blocks.length > 0) {
            await client.query(`
              INSERT INTO "EmbeddingOutbox" ("BlockId", "SourceDocumentId", "TextContent", "UpdatedAt")
              SELECT incoming."blockId"::uuid, $1, incoming."textContent", NOW()
              FROM jsonb_to_recordset($2::jsonb) AS incoming("blockId" text, "textContent" text)
              ON CONFLICT ("BlockId") DO UPDATE SET
                "SourceDocumentId" = EXCLUDED."SourceDocumentId",
                "TextContent" = EXCLUDED."TextContent",
                "UpdatedAt" = EXCLUDED."UpdatedAt",
                "QueuedAt" = NULL
              WHERE "EmbeddingOutbox"."TextContent" IS DISTINCT FROM EXCLUDED."TextContent"
                 OR "EmbeddingOutbox"."SourceDocumentId" IS DISTINCT FROM EXCLUDED."SourceDocumentId"
            `, [documentName, JSON.stringify(blocks)]);
          }
          await client.query(`
            UPDATE "EmbeddingOutbox" SET "TextContent" = '', "UpdatedAt" = NOW(), "QueuedAt" = NULL
            WHERE "SourceDocumentId" = $1 AND NOT ("BlockId" = ANY($2::uuid[])) AND "TextContent" <> ''
          `, [documentName, blocks.map(block => block.blockId)]);
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    }),
  ],
  async onListen({ port }) {
    console.log(`[sync] Hocuspocus listening on ws://${address}:${port}`);
  },
  async onConnect({ documentName }) {
    console.log(`[sync] client connected to ${documentName}`);
  },
});

await server.listen();

async function shutdown() {
  await server.destroy();
  await pool.end();
}

process.once("SIGINT", () => {
  void shutdown().finally(() => process.exit(0));
});
process.once("SIGTERM", () => {
  void shutdown().finally(() => process.exit(0));
});

function loadEnvFile(url: URL): void {
  if (!existsSync(url)) return;

  const lines = readFileSync(url, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^["']|["']$/g, "");
    process.env[key] ??= value;
  }
}

function toPoolConfig(value: string): PoolConfig {
  if (value.startsWith("postgres://") || value.startsWith("postgresql://")) {
    return { connectionString: value };
  }

  const pairs = value
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separatorIndex = part.indexOf("=");
      return [
        part.slice(0, separatorIndex).trim().toLowerCase(),
        part.slice(separatorIndex + 1).trim(),
      ] as const;
    });

  const config = Object.fromEntries(pairs);

  return {
    host: config.host,
    port: config.port ? Number(config.port) : undefined,
    database: config.database,
    user: config.username ?? config.user,
    password: config.password,
  };
}
