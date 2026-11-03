# Local PostgreSQL with pgvector

The deployment `docker-compose.yml` has no PostgreSQL service. Use the separate local file so a local database is not added to production deployments.

1. Set `MOTION_DEV_DB_PASSWORD` in your ignored root `.env` file, or in your shell. Keep the value out of Git.
2. Start Docker Desktop, then run `docker compose -f docker-compose.local.yml up -d postgres` from the repository root.
3. Configure the API and sync server with `POSTGRES_CONNECTION_STRING=Host=localhost;Port=5433;Database=motion_db;Username=motion;Password=<the same password>`. The container uses a new named volume; it does not import the existing bare-metal `motion_db`.
4. Start `backend/Motion.Api` in development. Its EF migrations create the `vector` extension and vector/outbox tables. Start `backend-sync` after the API migration succeeds.
5. Check the extension with `docker compose -f docker-compose.local.yml exec postgres psql -U motion -d motion_db -c "SELECT extversion FROM pg_extension WHERE extname = 'vector';"`.

The image is pinned to pgvector 0.8.7 on PostgreSQL 18. PostgreSQL 18 stores its data under `/var/lib/postgresql/18/docker`, so the named volume is mounted at `/var/lib/postgresql`.
