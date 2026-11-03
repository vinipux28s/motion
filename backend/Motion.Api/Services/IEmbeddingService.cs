namespace Motion.Api.Services;

public interface IEmbeddingService
{
    Task GenerateAndStoreEmbeddingAsync(Guid blockId, string textContent, DateTimeOffset sourceUpdatedAt);
}
