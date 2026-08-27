Motion: System Architecture & Project Specification
1. Product Vision & Core Philosophy
Motion is a next-generation, high-performance productivity and knowledge management platform. It is designed to disrupt legacy web-based tools (like Notion) by solving their fundamental flaws: extreme RAM bloat, slow Virtual DOM rendering, and mandatory cloud dependency.

Motion achieves sub-200MB memory footprints and microsecond responsiveness by utilizing a Local-First Triad Architecture, combining native device processing with CRDT-based real-time syncing and enterprise-grade cloud microservices.

2. System Architecture: The Local-First Triad
The system distributes its computing load across three distinct environments to guarantee maximum speed and prevent UI thread blocking.

A. The Frontend (The Glass / UI)
Framework: React + Vite.

Editor Core: Headless Vanilla JS Editor (Lexical or ProseMirror). Bypasses the React Virtual DOM to handle keystrokes directly on the DOM, ensuring zero-lag typing.

Grid Rendering: DOM Virtualization (TanStack Virtual / AG Grid). Only renders the blocks and rows currently visible on the user's screen.

State Management: Zustand (UI state) and Yjs (CRDT mathematical conflict resolution for document data).

B. The Native Core (The Desktop/Mobile Engine)
Framework: Tauri v2 (Rust). Replaces the heavy "Electron Tax" by using the OS's native web engine (WebKit/WebView2).

Local Data Caching: SQLite, managed via SeaORM. Acts as the local vault for Yjs binary update logs.

Formula Engine: deno_core embedded in Rust. Executes custom "Pro User" JavaScript formulas in an isolated, secure V8 sandbox in microseconds.

OS Integrations: Deep linking (motion://), native file system access, and native OS notifications.

C. The Cloud Backend (Microservices)
The cloud infrastructure is explicitly split into two services to separate real-time typing traffic from heavy API workloads.

The Sync Server (Real-Time Node):

Stack: Node.js + Hocuspocus (Yjs).

Role: Strictly handles WebSocket connections for live collaboration. Merges CRDT operations from multiple users and periodically flushes the final document state to the database.

The Main API (Heavy Lifter):

Stack: C# .NET 10 Web API.

Role: The master brain for business logic, User Auth (JWT), and workspace management.

Background Jobs: Hangfire or Quartz.NET for executing third-party integrations (Google Calendar, Slack, Discord) without blocking HTTP requests.

AI Data Layer: Communicates with LLMs (OpenAI/Anthropic) and queries pgvector for workspace context search.

Events: MassTransit + RabbitMQ/Redis for queuing public Webhooks.

3. Database & Storage Strategy
Relational Data
Primary DB: PostgreSQL 15+.

The Block Model: The entire app relies on a self-referencing tree structure.

Id: Guid

ParentId: Nullable Guid (Adjacency List pattern)

Type: String

Properties: jsonb (allows dynamic column structures without SQL migrations).

Vector Data: pgvector extension for storing and searching AI embeddings.

Media Storage (Files/Images/Video)
Strict Rule: Never store files in PostgreSQL or SQLite.

Provider: Cloudflare R2 (S3-compatible, zero egress fees).

Upload Architecture (Presigned URLs):

React UI requests an upload URL.

C# .NET API uses secret credentials to generate a 10-minute Presigned PUT URL.

React UI uploads the file directly to the Cloudflare edge network via fetch.

Security Rule: VITE_S3_* secret keys are strictly forbidden in the frontend code. Keys exist exclusively in the C# .env file.

4. Platform Ecosystem & Wearables
Desktop (Windows, macOS, Linux): Primary targets built via Tauri.

Mobile (iOS, Android): Built via Tauri Mobile Support, sharing the exact same Rust core with responsive React layouts.

Wear OS (Smartwatches):

No Tauri or React. Built using native Kotlin / Jetpack Compose for Wear OS.

Server-Side Flattening: The C# API strips away complex Notion-style JSON layouts and feeds the watch flattened, standard strings.

UI: Utilizes Horologist for rotary dial support, native "Tiles" for habit/timer widgets, and TransformingLazyColumn for curved, virtualized lists to protect battery life.

5. DevOps, CI/CD, & Quality Benchmarks
To guarantee the product remains the fastest in its class, strict CI/CD pipelines (GitHub Actions) are enforced:

Automated Builds: Every Pull Request to main automatically compiles the desktop executables (.exe, .dmg) for QA testing.

Performance Gates:

UI Benchmarks: Playwright runs automated rendering tests on complex grids.

API Load Tests: k6 executes high-volume stress tests against the .NET API.

Strict Rule: Merges are automatically blocked if the 95th percentile API response time drops below 50ms.