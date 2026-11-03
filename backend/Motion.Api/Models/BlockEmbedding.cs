using Pgvector;

namespace Motion.Api.Models;

public class BlockEmbedding
{
    public Guid BlockId { get; set; }
    public string TextContent { get; set; } = string.Empty;
    public Vector? Embedding { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}
