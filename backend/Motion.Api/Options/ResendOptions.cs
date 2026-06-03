namespace Motion.Api.Options;

public sealed class ResendOptions
{
    public const string SectionName = "Resend";

    public string ApiKey { get; set; } = string.Empty;
    public string FromAddress { get; set; } = string.Empty;
    public string FromName { get; set; } = "Motion";
    public string BaseUrl { get; set; } = "https://api.resend.com";
}
