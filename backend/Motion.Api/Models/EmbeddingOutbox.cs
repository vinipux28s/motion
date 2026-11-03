namespace Motion.Api.Models;

public class EmbeddingOutbox
{
    public Guid BlockId { get; set; }
    public string SourceDocumentId { get; set; } = string.Empty;
    public string TextContent { get; set; } = string.Empty;
    public DateTimeOffset UpdatedAt { get; set; }
    public DateTimeOffset? QueuedAt { get; set; }
}
