# Project startup

The local desktop workflow runs the React/Vite frontend and the Tauri/Rust app on the host. PostgreSQL and the .NET API run in Docker. The production Compose file is separate: it deploys the API and landing page, while PostgreSQL is supplied by the deployment environment.

## Local development

### Prerequisites

- Docker Engine with the Compose plugin
- Node.js 20 or newer and npm
- Rust and the platform dependencies required by Tauri 2 (see the [Tauri Linux prerequisites](https://v2.tauri.app/start/prerequisites/#linux))

On Fedora, install the native build dependencies before running Tauri. `webkit2gtk4.1-devel` brings in GLib development files; the `c-development` group provides the compiler and build tools:

```sh
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file \
  libappindicator-gtk3-devel librsvg2-devel libxdo-devel
sudo dnf group install "c-development"
```

On Ubuntu or Debian, use the corresponding packages below. `libglib2.0-dev` provides the `glib-2.0.pc` file required by `glib-sys`:

```sh
sudo apt update
sudo apt install build-essential curl wget file libssl-dev libxdo-dev \
  libayatana-appindicator3-dev librsvg2-dev libwebkit2gtk-4.1-dev libglib2.0-dev
```

On another Linux distribution, use the matching package list in the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/#linux).

From the repository root, create a local environment file and set a database password:

```sh
cp .env.example .env
```

Edit `.env` and set `MOTION_DEV_DB_PASSWORD` to a non-empty local value. The checked-in example uses a placeholder. `.env` is ignored by Git.

Start PostgreSQL and the .NET API:

```sh
docker compose -f docker-compose.local.yml up -d --build
```

Compose waits for PostgreSQL to pass its readiness check before starting the API. The API applies EF migrations on startup. It is available at `http://localhost:5000`; check `http://localhost:5000/health` and inspect startup output with:

```sh
docker compose -f docker-compose.local.yml logs -f api
```

Start the desktop app in another terminal:

```sh
cd frontend
npm install --legacy-peer-deps
npm run tauri -- dev
```

Tauri starts the Vite server on `http://localhost:1420` and builds/runs the Rust desktop shell natively. The frontend's local API default is `http://localhost:5000`, matching the Docker port mapping. Set `VITE_API_URL` before starting Tauri only if you need a different API address.

The Compose PostgreSQL service is published on `127.0.0.1:5433`. The .NET API connects over the Compose network as `postgres:5432`; applications running directly on the host use `localhost:5433`. The local database uses a named Docker volume and is separate from any PostgreSQL installation or existing data directory on the machine.

The Hocuspocus real-time relay is a separate Node service and is not started by this Compose file. If you need cross-client Yjs collaboration locally, start it on the host after the API has applied migrations:

```sh
npm install --prefix backend-sync
POSTGRES_CONNECTION_STRING='Host=localhost;Port=5433;Database=motion_db;Username=motion;Password=YOUR_MOTION_DEV_DB_PASSWORD' npm run --prefix backend-sync dev
```

Use the same password configured in `.env`. The relay listens on port `1234` by default. If you do not need real-time collaboration, you can omit it.

To stop the local services while preserving database contents:

```sh
docker compose -f docker-compose.local.yml down
```

To remove the local database volume as well, run `docker compose -f docker-compose.local.yml down -v`. This permanently deletes the database stored in that local volume.

## Production deployment

`docker-compose.yml` is the deployment Compose file. It builds and runs the .NET API and landing page; it deliberately does not define PostgreSQL. Configure a reachable production PostgreSQL instance and set `POSTGRES_CONNECTION_STRING` (or `DATABASE_URL`) in the deployment environment. The API container receives the connection string through `POSTGRES_CONNECTION_STRING` and applies migrations when it starts.

Before deploying, provide `JWT_SIGNING_KEY` with at least 32 UTF-8 bytes. Configure production storage and mail settings as needed (`S3_*`, `RESEND_API_KEY`, and `WAITLIST_FROM_*`). `LANDING_PAGE_VITE_API_URL` is baked into the landing page at image build time and should point to the public API URL. The API container listens on port `8080`; Compose publishes it as host port `5000`.

The Compose file also expects the external Docker network named `shared-network` to exist on the deployment host. The deployment pipeline must create or provide that network before `docker compose up`.

The production Compose file currently does not deploy `backend-sync` or PostgreSQL. If the deployed desktop app needs the Hocuspocus relay, deploy `backend-sync` as a separate service and configure it with the same production database connection (it uses the API-created `EmbeddingOutbox` table). Do not point a production service at the local `docker-compose.local.yml` database.

## Useful commands

Build the frontend without launching the desktop shell:

```sh
cd frontend
npm run build
```

View local container status or stop just one service:

```sh
docker compose -f docker-compose.local.yml ps
docker compose -f docker-compose.local.yml stop api
```
