using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Dtos;
using Motion.Api.Models;

namespace Motion.Api.Endpoints;

public static class WorkspaceEndpoints
{
    public static RouteGroupBuilder MapWorkspaceEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/workspaces").WithTags("Workspaces");

        group.MapGet("/", async (MotionDbContext db, CancellationToken ct) =>
        {
            var workspaces = await db.Workspaces
                .OrderByDescending(w => w.UpdatedAt)
                .Select(w => new WorkspaceDto(w.Id, w.Name, w.CreatedAt, w.UpdatedAt))
                .ToListAsync(ct);

            return Results.Ok(workspaces);
        }).WithName("GetWorkspaces");

        group.MapGet("/{id:guid}", async (MotionDbContext db, Guid id, CancellationToken ct) =>
        {
            var w = await db.Workspaces.FindAsync([id], ct);
            if (w is null) return Results.NotFound();
            return Results.Ok(new WorkspaceDto(w.Id, w.Name, w.CreatedAt, w.UpdatedAt));
        }).WithName("GetWorkspace");

        group.MapPost("/", async (MotionDbContext db, CreateWorkspaceRequest req, CancellationToken ct) =>
        {
            var workspace = new Workspace { Name = req.Name };
            db.Workspaces.Add(workspace);
            await db.SaveChangesAsync(ct);

            return Results.Created($"/api/workspaces/{workspace.Id}",
                new WorkspaceDto(workspace.Id, workspace.Name, workspace.CreatedAt, workspace.UpdatedAt));
        }).WithName("CreateWorkspace");

        group.MapGet("/{id:guid}/pages", async (MotionDbContext db, Guid id, CancellationToken ct) =>
        {
            // Root-level pages = blocks with type "page" and no parent in this workspace
            var pages = await db.Blocks
                .Where(b => b.WorkspaceId == id && b.Type == "page" && b.ParentId == null)
                .OrderBy(b => b.Position)
                .Select(b => new BlockDto(
                    b.Id, b.ParentId, b.Type, b.Properties,
                    b.Position, b.WorkspaceId, b.CreatedAt, b.UpdatedAt))
                .ToListAsync(ct);

            return Results.Ok(pages);
        }).WithName("GetWorkspacePages");

        return group;
    }
}
