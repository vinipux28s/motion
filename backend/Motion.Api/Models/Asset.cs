using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Motion.Api.Models;

/// <summary>
/// Tracks uploaded files / images linked to blocks.
/// The actual binary lives in object storage (R2/S3).
/// </summary>
public class Asset
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>Block this asset is embedded in (nullable for orphaned uploads).</summary>
    public Guid? BlockId { get; set; }

    [ForeignKey(nameof(BlockId))]
    public Block? Block { get; set; }

    public Guid WorkspaceId { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    [Required]
    [MaxLength(500)]
    public string FileName { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string ContentType { get; set; } = "application/octet-stream";

    public long SizeBytes { get; set; }

    /// <summary>Object-storage key (e.g. "workspaces/{wid}/assets/{id}").</summary>
    [Required]
    [MaxLength(1024)]
    public string StorageKey { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
