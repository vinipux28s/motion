namespace Motion.Api.Dtos;

// ── Block DTOs ──────────────────────────────────────────────────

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

// ── Workspace DTOs ──────────────────────────────────────────────

public sealed record WorkspaceDto(
    Guid Id,
    string Name,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record CreateWorkspaceRequest(string Name);

// ── Sync DTOs ───────────────────────────────────────────────────

/// <summary>
/// A CRDT state-vector update sent over SignalR.
/// BlockId and ClientId as strings for flexibility with JS clients.
/// YjsUpdate is a base64-encoded byte array (System.Text.Json handles this natively).
/// </summary>
public sealed record SyncUpdate(
    Guid BlockId,
    byte[] YjsUpdate,
    string ClientId);

/// <summary>
/// Awareness info for collaborative cursors / presence.
/// </summary>
public sealed record AwarenessUpdate(
    Guid UserId,
    string DisplayName,
    string? CursorData);
