using System.ComponentModel.DataAnnotations;

namespace Motion.Api.Models;

public class WaitlistEntry
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required]
    [MaxLength(320)]
    public string Email { get; set; } = string.Empty;

    [Required]
    [MaxLength(320)]
    public string NormalizedEmail { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? Name { get; set; }

    [MaxLength(120)]
    public string Source { get; set; } = "landing-page";

    [MaxLength(40)]
    public string Status { get; set; } = "enrolled";

    public DateTimeOffset? ConfirmationEmailSentAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}
