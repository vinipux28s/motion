namespace Motion.Api.Options;

public sealed class ResendOptions
{
    public const string SectionName = "Resend";

    public string ApiToken { get; set; } = string.Empty;
    public string FromAddress { get; set; } = string.Empty;
    public string FromName { get; set; } = "Motion";
}
