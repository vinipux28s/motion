namespace Motion.Api.Dtos;

public sealed record BlockDto(
    Guid Id,
    Guid? ParentId,
    string Type,
    string Properties,
    int Position,
    Guid WorkspaceId,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    List<BlockDto>? Children = null);

public sealed record CreateBlockRequest(
    Guid? ParentId,
    string Type,
    string? Properties,
    int? Position,
    Guid WorkspaceId);

public sealed record UpdateBlockRequest(
    string? Type,
    string? Properties,
    int? Position);

public sealed record MoveBlockRequest(
    Guid NewParentId,
    int Position);

public sealed record WorkspaceDto(
    Guid Id,
    string Name,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record CreateWorkspaceRequest(string Name);

public sealed record JoinWaitlistRequest(
    string Email,
    string? Name,
    string? Source);

public sealed record WaitlistEnrollmentDto(
    Guid Id,
    string Email,
    string? Name,
    string Source,
    string Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? ConfirmationEmailSentAt);

public sealed record JoinWaitlistResponse(
    WaitlistEnrollmentDto Enrollment,
    bool AlreadyJoined,
    bool ConfirmationEmailSent,
    int SubscriberCount);

public sealed record WaitlistStatsResponse(
    int SubscriberCount);

public sealed record SyncUpdate(
    Guid BlockId,
    byte[] YjsUpdate,
    string ClientId);

public sealed record AwarenessUpdate(
    Guid UserId,
    string DisplayName,
    string? CursorData);
