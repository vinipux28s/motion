using Microsoft.Extensions.Options;
using Motion.Api.Models;
using Motion.Api.Options;
using Resend;

namespace Motion.Api.Services;

public sealed class ResendWaitlistEmailService(
    IResend resend,
    IOptions<ResendOptions> resendOptions,
    ILogger<ResendWaitlistEmailService> logger) : IWaitlistEmailService
{
    private readonly ResendOptions _resendOptions = resendOptions.Value;

    public async Task<bool> SendEnrollmentConfirmationAsync(WaitlistEntry entry, CancellationToken cancellationToken)
    {
        if (!_resendOptions.HasUsableConfiguration())
        {
            logger.LogWarning("Skipping waitlist confirmation email because Resend configuration is incomplete.");
            return false;
        }

        var message = new EmailMessage
        {
            From = FormatFromAddress(),
            Subject = "You're on the Motion waitlist",
            HtmlBody = BuildHtmlBody(entry),
            TextBody = BuildPlainTextBody(entry),
        };

        message.To.Add(entry.Email);

        try
        {
            await resend.EmailSendAsync(message, cancellationToken: cancellationToken);
            return true;
        }
        catch (ResendException ex) when (IsInvalidApiKey(ex))
        {
            logger.LogWarning(ex, "Skipping waitlist confirmation email because the configured Resend API key is invalid.");
            return false;
        }
        catch (ResendException ex)
        {
            logger.LogWarning(ex, "Skipping waitlist confirmation email because Resend rejected the request.");
            return false;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Skipping waitlist confirmation email because an unexpected email delivery error occurred.");
            return false;
        }
    }

    private static bool IsInvalidApiKey(ResendException ex)
    {
        if (ex.Message.Contains("API key is invalid", StringComparison.OrdinalIgnoreCase) ||
            ex.Message.Contains("API key", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        return ex.InnerException?.Message.Contains("API key is invalid", StringComparison.OrdinalIgnoreCase) == true;
    }

    private string FormatFromAddress() =>
        string.IsNullOrWhiteSpace(_resendOptions.FromName)
            ? _resendOptions.FromAddress
            : $"{_resendOptions.FromName} <{_resendOptions.FromAddress}>";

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
        var greeting = System.Net.WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(entry.Name) ? "Hi," : $"Hi {entry.Name},");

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
