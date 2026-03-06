using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Dtos;

namespace Motion.Api.Hubs;

/// <summary>
/// SignalR hub that relays Yjs CRDT updates between connected clients.
/// Each workspace is a SignalR "group" so updates are scoped correctly.
/// Server also persists merged Yjs state for new/reconnecting clients.
/// </summary>
public class SyncHub : Hub
{
    private readonly ILogger<SyncHub> _logger;
    private readonly MotionDbContext _db;

    public SyncHub(ILogger<SyncHub> logger, MotionDbContext db)
    {
        _logger = logger;
        _db = db;
    }

    /// <summary>
    /// Client joins a workspace room to receive block updates.
    /// </summary>
    public async Task JoinWorkspace(Guid workspaceId)
    {
        var group = $"workspace:{workspaceId}";
        await Groups.AddToGroupAsync(Context.ConnectionId, group);
        _logger.LogInformation("Client {ConnectionId} joined {Group}", Context.ConnectionId, group);
    }

    /// <summary>
    /// Client leaves a workspace room.
    /// </summary>
    public async Task LeaveWorkspace(Guid workspaceId)
    {
        var group = $"workspace:{workspaceId}";
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, group);
        _logger.LogInformation("Client {ConnectionId} left {Group}", Context.ConnectionId, group);
    }

    /// <summary>
    /// Relay a Yjs binary update to all other clients in the workspace,
    /// and merge + persist the state on the server.
    /// </summary>
    public async Task SendUpdate(Guid workspaceId, SyncUpdate update)
    {
        var group = $"workspace:{workspaceId}";

        // Persist the update to the block's YjsState in PostgreSQL
        try
        {
            var block = await _db.Blocks.FindAsync(update.BlockId);
            if (block is not null)
            {
                // Merge: if existing state exists, the client should send the full state.
                // For simplicity, we store the latest state vector sent.
                block.YjsState = update.YjsUpdate;
                block.UpdatedAt = DateTimeOffset.UtcNow;
                await _db.SaveChangesAsync();
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to persist Yjs state for block {BlockId}", update.BlockId);
        }

        await Clients.OthersInGroup(group).SendAsync("ReceiveUpdate", update);
    }

    /// <summary>
    /// Client requests the current persisted Yjs state for a block.
    /// Used on reconnect to sync up.
    /// </summary>
    public async Task RequestState(Guid blockId)
    {
        var block = await _db.Blocks
            .AsNoTracking()
            .FirstOrDefaultAsync(b => b.Id == blockId);

        if (block?.YjsState is { Length: > 0 })
        {
            await Clients.Caller.SendAsync("ReceiveState", new SyncUpdate(
                blockId,
                block.YjsState,
                string.Empty));
        }
    }

    /// <summary>
    /// Broadcast awareness (cursor position, user presence) to workspace members.
    /// </summary>
    public async Task SendAwareness(Guid workspaceId, AwarenessUpdate awareness)
    {
        var group = $"workspace:{workspaceId}";
        await Clients.OthersInGroup(group).SendAsync("ReceiveAwareness", awareness);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        _logger.LogInformation("Client {ConnectionId} disconnected", Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }
}
