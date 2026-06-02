using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Motion.Api.Models;

/// <summary>
/// Join entity between a user and a workspace (role-based access).
/// </summary>
public class WorkspaceMember
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public Guid WorkspaceId { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    public Guid UserId { get; set; }

    [ForeignKey(nameof(UserId))]
    public AppUser? User { get; set; }

    [Required]
    [MaxLength(50)]
    public string Role { get; set; } = "member"; // owner | admin | member | viewer

    public DateTimeOffset JoinedAt { get; set; } = DateTimeOffset.UtcNow;
}
