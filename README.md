# Motion

A **local-first**, lightning-fast Notion clone built with Tauri, React, and .NET.

## Features

### Editor
- **Rich text editing** — Bold, italic, underline, strikethrough, highlight, text color, background color
- **Block types** — Headings (H1-H3), paragraphs, bullet/numbered lists, task lists, code blocks (syntax-highlighted), blockquotes, tables, images, dividers, callouts, toggle blocks, superscript, subscript
- **Slash commands** — Type `/` for an 18-item command menu with hover previews
- **Floating toolbar** — Selection-based formatting, turn-into block types, AI actions, text/background colors
- **Image support** — Paste from clipboard, drag-and-drop files, URL embedding
- **Code blocks** — Syntax highlighting (lowlight), language label badge, One Dark + GitHub themes
- **Tables** — Resizable columns with full header/cell support
- **Callouts** — Info/warning/tip/error variants with icons
- **Toggle blocks** — Collapsible content sections

### AI (Groq)
- **8 AI actions** — Improve, proofread, explain, summarize, reformat, shorten, lengthen, translate
- **13 languages** — Translation support via floating toolbar
- **4 models** — Llama 3.3 70B (default), Llama 3.1 8B, Gemma 2 9B, Mixtral 8x7B
- **Configurable** — API key and model selection in settings

### Pages & Navigation
- **Nested pages** — Infinite depth with collapsible sidebar tree
- **Favorites** — Star pages for quick access, dedicated favorites section
- **Page history** — Back/forward navigation buttons
- **Breadcrumbs** — Full path navigation with clickable ancestors
- **Command palette** — `⌘K` for quick search, page switching, theme toggling
- **Last visited** — Automatically restores your last open page
- **Page templates** — 8 built-in templates (Meeting Notes, To-Do, Journal, Project Plan, etc.)
- **Table of contents** — Live heading outline panel with click-to-scroll
- **Page lock** — Read-only mode to prevent accidental edits

### Themes & Customization
- **Dark & light themes** — Full color system with CSS variables
- **System theme** — Follows OS preference
- **Syntax highlighting** — One Dark (dark) and GitHub (light) code themes
- **Configurable shortcuts** — 12 editable keyboard bindings
- **Focus mode** — Distraction-free writing with hidden sidebar

### Export
- **Copy as text/HTML/Markdown** — Three clipboard formats
- **Export as .md** — Download complete Markdown file
- **Print / PDF** — Styled print preview with browser Save as PDF

### Data Management
- **Trash system** — Soft delete with restore and permanent delete
- **Reading time** — Word count and estimated reading time in header
- **Full-text search** — FTS5-powered search with sidebar filter
- **Offline-first** — Works without internet, syncs when connected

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
| Editor | TipTap v3 (ProseMirror) |
| Styling | Tailwind CSS v4 |
| State | Zustand + React Query |
| Animations | Framer Motion |
| UI Components | Radix UI + shadcn/ui |
| CRDT Sync | Yjs + y-websocket |
| AI | Groq API (Llama 3.3) |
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