using Microsoft.AspNetCore.SignalR;
using Motion.Api.Dtos;

namespace Motion.Api.Hubs;

/// <summary>
/// SignalR hub that relays Yjs CRDT updates between connected clients.
/// Each workspace is a SignalR "group" so updates are scoped correctly.
/// </summary>
public class SyncHub : Hub
{
    private readonly ILogger<SyncHub> _logger;

    public SyncHub(ILogger<SyncHub> logger)
    {
        _logger = logger;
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
    /// Relay a Yjs binary update to all other clients in the workspace.
    /// The server also persists the merged state for new clients.
    /// </summary>
    public async Task SendUpdate(Guid workspaceId, SyncUpdate update)
    {
        var group = $"workspace:{workspaceId}";
        await Clients.OthersInGroup(group).SendAsync("ReceiveUpdate", update);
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
