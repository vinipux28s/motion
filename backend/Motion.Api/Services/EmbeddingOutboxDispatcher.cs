using Hangfire;
using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;

namespace Motion.Api.Services;

public sealed class EmbeddingOutboxDispatcher(MotionDbContext db, IBackgroundJobClient jobs)
{
    [DisableConcurrentExecution(60)]
    public async Task DispatchAsync()
    {
        await using var transaction = await db.Database.BeginTransactionAsync();
        var pending = await db.EmbeddingOutbox.FromSqlRaw(
            "SELECT * FROM \"EmbeddingOutbox\" WHERE \"QueuedAt\" IS NULL ORDER BY \"UpdatedAt\" LIMIT 100 FOR UPDATE SKIP LOCKED")
            .ToListAsync();

        foreach (var item in pending)
        {
            jobs.Enqueue<IEmbeddingService>(service =>
                service.GenerateAndStoreEmbeddingAsync(item.BlockId, item.TextContent, item.UpdatedAt));
            item.QueuedAt = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync();
        await transaction.CommitAsync();
    }
}
