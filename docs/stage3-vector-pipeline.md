# Stage 3 vector pipeline

The existing .NET 10 API is `backend/Motion.Api`; the Yjs relay remains `backend-sync`.

1. Install the PostgreSQL `vector` extension on the database server. EF migration `AddBlockEmbeddings` enables it in the database and creates the 1536-dimensional nullable vector column and cosine HNSW index.
2. Start the API first so EF applies `AddBlockEmbeddings` and `AddEmbeddingOutbox`. The API now fails startup if migration fails. The sync server requires the outbox table before its first document flush.
3. Each sync flush saves Yjs bytes in `Documents` and extracted block text in `EmbeddingOutbox` in one PostgreSQL transaction. Unchanged text is not requeued; removed blocks receive an empty-text tombstone.
4. Hangfire polls the outbox each minute and enqueues `IEmbeddingService` jobs. The placeholder service stores the latest text and leaves `Embedding` null. A source timestamp prevents delayed jobs from replacing newer text.

No embedding provider or semantic-search endpoint is configured yet. The 1536-dimensional column is a schema choice for a future provider; do not interpret null vectors as indexed content. The outbox is keyed by block ID and does not yet carry workspace authorization data, so it must not be exposed directly as a cross-workspace search API.

The Hangfire dashboard is available only in local development at `/jobs`. Hangfire uses the same PostgreSQL connection as EF and creates its own storage schema.
