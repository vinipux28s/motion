namespace Motion.Api.Options;

public sealed class ResendOptions
{
    public const string SectionName = "Resend";

    public string ApiToken { get; set; } = string.Empty;
    public string FromAddress { get; set; } = string.Empty;
    public string FromName { get; set; } = "Motion";

    public bool HasUsableConfiguration() =>
        IsRealValue(ApiToken) &&
        IsRealValue(FromAddress);

    private static bool IsRealValue(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        return value switch
        {
            "RESEND_API_KEY" => false,
            "WAITLIST_FROM_ADDRESS" => false,
            "WAITLIST_FROM_NAME" => false,
            _ => true,
        };
    }
}
