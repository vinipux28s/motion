# 🚀 Motion: A Local-First, CRDT-Powered Notion Clone

Motion is a lightning-fast, local-first workspace and block-based editor. Designed to combine the absolute zero-latency performance of local desktop applications with the seamless, real-time collaboration of cloud-native platforms. 

Unlike traditional web applications where the cloud is the source of truth, **Motion treats the local SQLite database as the primary source of truth**, with the cloud acting purely as a sync relay and asynchronous processing engine.

---

## Product Screenshots

![Motion workspace overview](docs/motion_screenshot.png)

![Motion landing page](docs/motion_screenshot2.png)

![Motion editor detail](docs/motion_pic1.png)

![Motion interface detail](docs/motion_pic2.png)

---

## 🏗 High-Level Architecture

Motion relies on a hybrid architectural pattern: a tightly integrated local desktop client, a highly optimized Node.js real-time sync relay, and an enterprise-grade .NET Core microservices ecosystem for background processing and AI.

### 1. The Client (Tauri + React)
* **App Shell:** Tauri 2.0 (Rust). Extremely lightweight, providing native OS capabilities and IPC (Inter-Process Communication).
* **Frontend:** React + TypeScript.
* **State Management:** Zustand (UI state) + Yjs (Document state).
* **Editor Engine:** TipTap (Headless, block-based rich text editor with native collaborative support).
* **Local Persistence:** SQLite (via Tauri Rust plugins). Stores Yjs binary blobs for flawless offline merging, plus an FTS5 (Full-Text Search) read-model for instant document querying.

### 2. The Real-Time Sync Relay (Node.js + Hocuspocus)
* **Engine:** Hocuspocus (Node.js). A dedicated WebSockets server built specifically to route and manage Yjs CRDT (Conflict-free Replicated Data Type) updates.
* **Database:** PostgreSQL. Stores the authoritative cloud backup of Yjs binary updates.
* **Role:** Simply merges state vectors from multiple clients in real-time. It does *not* parse blocks or process business logic.

### 3. The Enterprise Services (.NET Core 8)
To keep the sync relay lightweight, all heavy computation, external API integrations, and background jobs are offloaded to an event-driven architecture powered by .NET Core.
* **Communication:** Webhooks from Hocuspocus, REST/gRPC from the Tauri client, and Message Queuing (RabbitMQ/Hangfire).

---

## 🧩 Core Data Philosophy

### Everything is a Block
A document in Motion is not an HTML string; it is a flat array of Blocks (paragraphs, database rows, checkboxes). 
* **Fractional Indexing:** Instead of maintaining fragile parent-child arrays, ordering is handled via fractional indexing strings (e.g., `sort_order: "a"`, `"b"`, `"c"`). This allows sub-millisecond sorting and prevents synchronization conflicts when multiple users reorder blocks offline.

### The Dual-Storage Sync Strategy
1. **The Sync Model (BLOBs):** Every keystroke generates a Yjs `Uint8Array` delta. Tauri saves this binary delta to a local SQLite `document_updates` table.
2. **The Read Model (FTS):** A background Rust worker occasionally extracts plain text from the Yjs state and populates a separate SQLite table using Full-Text Search (FTS5) for instant global search.

---

## ⚙️ The .NET Microservices Ecosystem

While the Node.js relay handles real-time WebSockets, the heavy lifting of the application is routed to a suite of highly scalable, robust C# microservices.

### 1. Motion AI Service (Semantic Kernel)
* **Purpose:** Generates content, summarizes documents, and adjusts tone on the fly.
* **Architecture:** When a user requests AI assistance, the Tauri client calls this ASP.NET Core Web API. The service utilizes **Microsoft Semantic Kernel** to orchestrate prompts, manage context windows, and stream responses back to the client via Server-Sent Events (SSE). 
* **Tech:** ASP.NET Core Web API, Semantic Kernel, OpenAI API, SSE.

### 2. Document Export Engine (Background Processing)
* **Purpose:** Compiles deeply nested block documents into clean PDF, Markdown, or HTML files.
* **Architecture:** Exporting a document is computationally heavy. The frontend requests an export, and the .NET API pushes a job to a message queue (**RabbitMQ** or **Hangfire**). A background `.NET Worker Service` picks up the job, fetches the document state, uses libraries like `PuppeteerSharp` or `iText7` to render the file, uploads it to an AWS S3 bucket, and notifies the client via SignalR or a webhook.
* **Tech:** .NET Worker Services, RabbitMQ/Hangfire, PuppeteerSharp, AWS S3.

### 3. Third-Party Integrations & Webhooks Gateway
* **Purpose:** Connects Motion to the outside world (e.g., `/jira` commands, GitHub PR previews, Slack notifications).
* **Architecture:** When a specific block type is updated or created, Hocuspocus fires a secure webhook to this .NET gateway. The gateway validates HMAC signatures, handles complex OAuth 2.0 flows, maps payloads, and communicates with external APIs. External API keys are securely managed via Azure Key Vault / AWS Secrets Manager.
* **Tech:** ASP.NET Core Minimal APIs, IHttpClientFactory, Azure Key Vault, OAuth2.

---

## 🚀 Future Roadmap (Someday/Maybe)

* **Asset Processing & OCR Pipeline (Cloud Native):** An event-driven .NET pipeline. When a user uploads an image/PDF to S3, an event triggers a `.NET Worker`. This worker will compress the asset, generate thumbnails, and run Azure AI Vision / Tesseract OCR to extract text from the images, pushing the result into the search database for universal indexing.

---

## 🛠 Getting Started
See [Project startup](docs/project-startup.md) for local development and deployment instructions. Locally, the Tauri/Rust desktop app and Vite frontend run on the host while PostgreSQL and the .NET API run in Docker. The deployment Compose file runs the API and landing page against an externally managed PostgreSQL database.
