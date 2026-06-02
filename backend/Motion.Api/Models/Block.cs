using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Motion.Api.Models;

/// <summary>
/// Core entity — everything in Motion is a Block.
/// Pages, headings, paragraphs, images, databases, todos — all blocks.
/// </summary>
public class Block
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    /// <summary>Parent block id. Null means this is a root-level page.</summary>
    public Guid? ParentId { get; set; }

    [ForeignKey(nameof(ParentId))]
    public Block? Parent { get; set; }

    /// <summary>
    /// Block type discriminator: page, heading_1, heading_2, heading_3,
    /// paragraph, todo, bulleted_list, numbered_list, toggle, quote,
    /// divider, image, code, database, callout, table, embed, etc.
    /// </summary>
    [Required]
    [MaxLength(50)]
    public string Type { get; set; } = "paragraph";

    /// <summary>
    /// JSON-serialised properties bag (text content, checked state, language, url …).
    /// Stored as <c>jsonb</c> in PostgreSQL for indexed querying.
    /// </summary>
    [Column(TypeName = "jsonb")]
    public string Properties { get; set; } = "{}";

    /// <summary>Ordered position among siblings.</summary>
    public int Position { get; set; }

    /// <summary>
    /// The workspace / user this block belongs to (multi-tenancy).
    /// </summary>
    public Guid WorkspaceId { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    /// <summary>
    /// Yjs document state vector, stored as base-64.
    /// Used by the CRDT sync engine.
    /// </summary>
    public byte[]? YjsState { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    /// <summary>Soft-delete flag.</summary>
    public bool IsDeleted { get; set; }

    // Navigation
    public ICollection<Block> Children { get; set; } = [];
}
