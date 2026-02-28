using System.ComponentModel.DataAnnotations;

namespace Motion.Api.Models;

/// <summary>
/// Minimal user entity — authentication is handled externally,
/// this stores profile data and links to workspaces.
/// </summary>
public class AppUser
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required]
    [MaxLength(320)]
    public string Email { get; set; } = string.Empty;

    [MaxLength(200)]
    public string DisplayName { get; set; } = string.Empty;

    [MaxLength(2048)]
    public string? AvatarUrl { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Navigation
    public ICollection<WorkspaceMember> Memberships { get; set; } = [];
}
