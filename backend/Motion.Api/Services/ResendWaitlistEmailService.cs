using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Motion.Api.Models;
using Motion.Api.Options;

namespace Motion.Api.Services;

public sealed class ResendWaitlistEmailService(
    HttpClient httpClient,
    IOptions<ResendOptions> resendOptions,
    ILogger<ResendWaitlistEmailService> logger) : IWaitlistEmailService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly ResendOptions _resendOptions = resendOptions.Value;

    public async Task SendEnrollmentConfirmationAsync(WaitlistEntry entry, CancellationToken cancellationToken)
    {
        ValidateOptions();

        var payload = new ResendEmailRequest(
            From: FormatFromAddress(),
            To: [entry.Email],
            Subject: "You're on the Motion waitlist",
            Html: BuildHtmlBody(entry),
            Text: BuildPlainTextBody(entry));

        using var request = new HttpRequestMessage(HttpMethod.Post, "emails")
        {
            Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json"),
        };

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _resendOptions.ApiKey);
        request.Headers.UserAgent.ParseAdd("motion-api/1.0");
        request.Headers.Add("Idempotency-Key", $"waitlist-{entry.Id}");

        logger.LogInformation("Sending waitlist confirmation email to {Email} via Resend API", entry.Email);

        using var response = await httpClient.SendAsync(request, cancellationToken);
        var responseBody = await response.Content.ReadAsStringAsync(cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException($"Resend API request failed with status {(int)response.StatusCode}: {responseBody}");
        }
    }

    private void ValidateOptions()
    {
        if (string.IsNullOrWhiteSpace(_resendOptions.ApiKey) ||
            string.IsNullOrWhiteSpace(_resendOptions.FromAddress))
        {
            throw new InvalidOperationException("Resend settings are incomplete. Configure Resend:ApiKey and Resend:FromAddress.");
        }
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

    private sealed record ResendEmailRequest(
        string From,
        IReadOnlyList<string> To,
        string Subject,
        string Html,
        string Text);
}
