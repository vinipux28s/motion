using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;

namespace Motion.Api.Services;

public sealed class EmbeddingService(MotionDbContext db) : IEmbeddingService
{
    public async Task GenerateAndStoreEmbeddingAsync(Guid blockId, string textContent, DateTimeOffset sourceUpdatedAt)
    {
        // A delayed older job must not replace newer text. Empty text is a versioned tombstone.
        // The embedding provider is not configured yet, so new or changed text has a NULL vector.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "BlockEmbeddings" ("BlockId", "TextContent", "Embedding", "UpdatedAt")
            VALUES ({blockId}, {textContent}, NULL, {sourceUpdatedAt})
            ON CONFLICT ("BlockId") DO UPDATE SET
                "TextContent" = EXCLUDED."TextContent",
                "Embedding" = CASE
                    WHEN "BlockEmbeddings"."TextContent" IS DISTINCT FROM EXCLUDED."TextContent"
                        OR EXCLUDED."TextContent" = '' THEN NULL
                    ELSE "BlockEmbeddings"."Embedding"
                END,
                "UpdatedAt" = EXCLUDED."UpdatedAt"
            WHERE "BlockEmbeddings"."UpdatedAt" <= EXCLUDED."UpdatedAt"
            """);
    }
}
