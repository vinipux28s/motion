# Motion

A **local-first**, lightning-fast Notion clone built with Tauri, React, and .NET.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        Tauri Desktop App                         │
│  ┌────────────────────────┐   ┌────────────────────────────────┐ │
│  │   React + TypeScript   │   │       Rust Backend (Tauri)     │ │
│  │                        │◄─►│                                │ │
│  │  • TipTap Editor       │IPC│  • SQLite (WAL mode)           │ │
│  │  • Zustand Stores      │   │  • FTS5 Full-Text Search       │ │
│  │  • Yjs CRDT Engine     │   │  • Local Asset Storage         │ │
│  │  • React Query         │   │  • Sync Queue                  │ │
│  │  • Virtual Scrolling   │   │                                │ │
│  └────────────┬───────────┘   └────────────────────────────────┘ │
│               │ WebSocket                                        │
└───────────────┼──────────────────────────────────────────────────┘
                │
    ┌───────────▼──────────────┐
    │   .NET 10 API Server     │
    │                          │
    │  • SignalR Hub (sync)    │
    │  • Block CRUD REST API   │
    │  • PostgreSQL (EF Core)  │
    │  • S3/R2 Asset Storage   │
    └──────────────────────────┘
```

### Everything is a Block

Pages, paragraphs, headings, images, todos — they're all **blocks** with a unified schema:

```json
{
  "id": "uuid",
  "parent_id": "uuid | null",
  "type": "paragraph | heading_1 | todo | image | ...",
  "properties": { "text": "Hello world" },
  "position": 0,
  "workspace_id": "uuid"
}
```

### Local-First Data Flow

1. **User types** → Write to local SQLite immediately (< 1ms)
2. **UI updates** → Zustand store reflects change instantly
3. **Sync queue** → Change is enqueued for background sync
4. **Online?** → Yjs CRDT delta sent via WebSocket to SignalR hub
5. **Server merges** → PostgreSQL updated, delta broadcast to other clients
6. **Conflict-free** → Yjs CRDTs guarantee automatic, seamless merging

## Tech Stack

| Layer | Technology |
|-------|-----------|
| App Shell | Tauri v2 (Rust + Web) |
| Frontend | React 19 + TypeScript |
| Editor | TipTap (ProseMirror) |
| State | Zustand + React Query |
| CRDT Sync | Yjs + y-websocket |
| Virtualization | @tanstack/react-virtual |
| Local DB | SQLite (rusqlite, WAL, FTS5) |
| Remote API | .NET 10 Minimal API + SignalR |
| Remote DB | PostgreSQL 15 (EF Core) |
| Object Storage | S3-compatible (Cloudflare R2) |
| Icons | Lucide React |

## Getting Started

### Prerequisites

- [Rust](https://rustup.rs/) (stable)
- [Node.js](https://nodejs.org/) (v20+)
- [.NET 10 SDK](https://dotnet.microsoft.com/)
- [Docker](https://docs.docker.com/get-docker/) (for PostgreSQL)

### Development

```bash
# 1. Start PostgreSQL
docker compose up db -d

# 2. Start the .NET API
cd backend/Motion.Api
dotnet run

# 3. Start the Tauri desktop app (from the frontend directory)
cd frontend
npm install --legacy-peer-deps
npm run tauri dev
```

### Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

## Project Structure

```
motion/
├── backend/
│   └── Motion.Api/
│       ├── Data/          # EF Core DbContext
│       ├── Dtos/          # Request/response DTOs
│       ├── Endpoints/     # REST API endpoints
│       ├── Hubs/          # SignalR sync hub
│       ├── Models/        # Entity models (Block, Workspace, etc.)
│       └── Migrations/    # EF Core migrations
├── frontend/
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── lib/           # Tauri bridge, sync engine
│   │   ├── stores/        # Zustand state management
│   │   ├── styles/        # Global + editor CSS
│   │   └── types/         # TypeScript type definitions
│   └── src-tauri/
│       └── src/
│           ├── db.rs       # SQLite database + FTS5
│           ├── commands.rs # Tauri IPC commands
│           └── lib.rs      # App setup
└── docker-compose.yml
```

## License

See [LICENSE](LICENSE).