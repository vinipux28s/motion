using Motion.Api.Models;

namespace Motion.Api.Services;

public interface IWaitlistEmailService
{
    Task<bool> SendEnrollmentConfirmationAsync(WaitlistEntry entry, CancellationToken cancellationToken);
}
