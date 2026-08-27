import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";
import pg from "pg";

const port = Number(process.env.SYNC_PORT ?? process.env.PORT ?? 1234);
const address = process.env.SYNC_HOST ?? "0.0.0.0";
const connectionString =
  process.env.POSTGRES_CONNECTION_STRING ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Set POSTGRES_CONNECTION_STRING or DATABASE_URL for backend-sync.");
}

const pool = new pg.Pool({ connectionString });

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
        await pool.query(
          `
            INSERT INTO "Documents" (id, data, updated_at)
            VALUES ($1, $2, NOW())
            ON CONFLICT (id)
            DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
          `,
          [documentName, state],
        );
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
