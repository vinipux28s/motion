import { Server } from "@hocuspocus/server";

const port = Number(process.env.SYNC_PORT ?? process.env.PORT ?? 1234);
const address = process.env.SYNC_HOST ?? "0.0.0.0";

const server = new Server({
  name: "motion-sync",
  port,
  address,
  quiet: true,
  async onListen({ port }) {
    console.log(`[sync] Hocuspocus listening on ws://${address}:${port}`);
  },
  async onConnect({ documentName }) {
    console.log(`[sync] client connected to ${documentName}`);
  },
});

await server.listen();
