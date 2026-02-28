using System.ComponentModel.DataAnnotations;

namespace Motion.Api.Models;

/// <summary>
/// A workspace groups blocks and users together (multi-tenancy root).
/// </summary>
public class Workspace
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required]
    [MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Navigation
    public ICollection<Block> Blocks { get; set; } = [];
    public ICollection<WorkspaceMember> Members { get; set; } = [];
}
