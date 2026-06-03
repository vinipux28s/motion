using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;
using Motion.Api.Models;
using Motion.Api.Options;

namespace Motion.Api.Services;

public sealed class SmtpWaitlistEmailService(
    IOptions<SmtpOptions> smtpOptions,
    ILogger<SmtpWaitlistEmailService> logger) : IWaitlistEmailService
{
    private readonly SmtpOptions _smtpOptions = smtpOptions.Value;

    public async Task SendEnrollmentConfirmationAsync(WaitlistEntry entry, CancellationToken cancellationToken)
    {
        ValidateOptions();

        using var message = new MailMessage
        {
            From = new MailAddress(_smtpOptions.FromAddress, _smtpOptions.FromName),
            Subject = "You're on the Motion waitlist",
            Body = BuildPlainTextBody(entry),
            IsBodyHtml = false,
            BodyEncoding = System.Text.Encoding.UTF8,
            SubjectEncoding = System.Text.Encoding.UTF8,
        };

        message.To.Add(new MailAddress(entry.Email, entry.Name));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(
            BuildHtmlBody(entry),
            System.Text.Encoding.UTF8,
            "text/html"));

        using var client = new SmtpClient(_smtpOptions.Host, _smtpOptions.Port)
        {
            EnableSsl = _smtpOptions.EnableSsl,
            DeliveryMethod = SmtpDeliveryMethod.Network,
            UseDefaultCredentials = false,
            Credentials = string.IsNullOrWhiteSpace(_smtpOptions.Username)
                ? CredentialCache.DefaultNetworkCredentials
                : new NetworkCredential(_smtpOptions.Username, _smtpOptions.Password),
        };

        logger.LogInformation("Sending waitlist confirmation email to {Email}", entry.Email);
        await client.SendMailAsync(message, cancellationToken);
    }

    private void ValidateOptions()
    {
        if (string.IsNullOrWhiteSpace(_smtpOptions.Host) ||
            string.IsNullOrWhiteSpace(_smtpOptions.FromAddress))
        {
            throw new InvalidOperationException("SMTP settings are incomplete. Configure Smtp:Host and Smtp:FromAddress.");
        }
    }

    private static string BuildPlainTextBody(WaitlistEntry entry)
    {
        var greeting = string.IsNullOrWhiteSpace(entry.Name) ? "Hi," : $"Hi {entry.Name},";

        return $"""
            {greeting}

            You're officially on the Motion waitlist.

            Thanks for your interest in a local-first workspace built for zero-latency editing and reliable collaboration. We'll reach out when we have updates to share.

            If you didn't sign up for this waitlist, you can ignore this email.

            - Motion
            """;
    }

    private static string BuildHtmlBody(WaitlistEntry entry)
    {
        var greeting = WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(entry.Name) ? "Hi," : $"Hi {entry.Name},");

        return $"""
            <!doctype html>
            <html lang="en">
            <body style="margin:0;padding:32px;background:#fafaf9;color:#1c1917;font-family:Inter,Segoe UI,sans-serif;">
              <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid rgba(28,25,23,0.08);border-radius:16px;padding:32px;">
                <div style="display:inline-block;padding:8px 12px;border-radius:999px;background:#ecfdf5;color:#047857;font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">
                  Motion waitlist
                </div>
                <h1 style="margin:20px 0 12px;font-size:28px;line-height:1.2;">You're on the list.</h1>
                <p style="margin:0 0 20px;font-size:16px;line-height:1.6;">{greeting}</p>
                <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#44403c;">
                  Thanks for signing up for Motion. You're officially on the waitlist for a workspace built around local-first performance and conflict-free collaboration.
                </p>
                <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#44403c;">
                  We'll email you when we have something ready to share.
                </p>
                <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#78716c;">
                  If you didn't request this, you can safely ignore this email.
                </p>
              </div>
            </body>
            </html>
            """;
    }
}
