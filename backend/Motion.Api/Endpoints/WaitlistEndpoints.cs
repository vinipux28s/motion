using System.Net.Mail;
using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Dtos;
using Motion.Api.Models;
using Motion.Api.Services;

namespace Motion.Api.Endpoints;

public static class WaitlistEndpoints
{
    public static RouteGroupBuilder MapWaitlistEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/waitlist").WithTags("Waitlist");

        group.MapGet("/stats", async (MotionDbContext db, CancellationToken ct) =>
        {
            var subscriberCount = await db.WaitlistEntries.CountAsync(ct);
            return Results.Ok(new WaitlistStatsResponse(subscriberCount));
        })
        .WithName("GetWaitlistStats");

        group.MapPost("/", async (
            MotionDbContext db,
            IWaitlistEmailService emailService,
            ILoggerFactory loggerFactory,
            JoinWaitlistRequest request,
            CancellationToken ct) =>
        {
            var logger = loggerFactory.CreateLogger("Waitlist");

            var normalizedEmail = NormalizeEmail(request.Email);
            if (normalizedEmail is null)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["email"] = ["A valid email address is required."],
                });
            }

            var trimmedName = string.IsNullOrWhiteSpace(request.Name) ? null : request.Name.Trim();
            if (trimmedName is not null && trimmedName.Length > 120)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["name"] = ["Name must be 120 characters or fewer."],
                });
            }

            var source = string.IsNullOrWhiteSpace(request.Source) ? "landing-page" : request.Source.Trim();
            if (source.Length > 120)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["source"] = ["Source must be 120 characters or fewer."],
                });
            }

            var entry = await db.WaitlistEntries
                .SingleOrDefaultAsync(x => x.NormalizedEmail == normalizedEmail, ct);

            var alreadyJoined = entry is not null;
            var confirmationEmailSent = false;

            if (entry is null)
            {
                entry = new WaitlistEntry
                {
                    Email = normalizedEmail,
                    NormalizedEmail = normalizedEmail,
                    Name = trimmedName,
                    Source = source,
                    Status = "enrolled",
                };

                db.WaitlistEntries.Add(entry);

                try
                {
                    confirmationEmailSent = await emailService.SendEnrollmentConfirmationAsync(entry, ct);
                    if (confirmationEmailSent)
                    {
                        entry.ConfirmationEmailSentAt = DateTimeOffset.UtcNow;
                        entry.UpdatedAt = DateTimeOffset.UtcNow;
                    }
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "Failed to send waitlist confirmation to {Email}", normalizedEmail);
                }
            }

            await db.SaveChangesAsync(ct);
            var subscriberCount = await db.WaitlistEntries.CountAsync(ct);

            var response = new JoinWaitlistResponse(
                ToDto(entry),
                alreadyJoined,
                confirmationEmailSent,
                subscriberCount);

            return alreadyJoined ? Results.Ok(response) : Results.Created($"/api/waitlist/{entry.Id}", response);
        })
        .WithName("JoinWaitlist");

        return group;
    }

    private static string? NormalizeEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        try
        {
            var mailAddress = new MailAddress(email.Trim());
            return mailAddress.Address.Trim().ToLowerInvariant();
        }
        catch (FormatException)
        {
            return null;
        }
    }

    private static WaitlistEnrollmentDto ToDto(WaitlistEntry entry) =>
        new(
            entry.Id,
            entry.Email,
            entry.Name,
            entry.Source,
            entry.Status,
            entry.CreatedAt,
            entry.ConfirmationEmailSentAt);
}
