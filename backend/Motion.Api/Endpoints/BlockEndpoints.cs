using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Dtos;
using Motion.Api.Models;

namespace Motion.Api.Endpoints;

public static class BlockEndpoints
{
    public static RouteGroupBuilder MapBlockEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/blocks").WithTags("Blocks");

        // ── GET children of a parent (or root pages) ───────────
        group.MapGet("/", async (
            MotionDbContext db,
            Guid workspaceId,
            Guid? parentId,
            CancellationToken ct) =>
        {
            var blocks = await db.Blocks
                .Where(b => b.WorkspaceId == workspaceId && b.ParentId == parentId)
                .OrderBy(b => b.Position)
                .Select(b => new BlockDto(
                    b.Id, b.ParentId, b.Type, b.Properties,
                    b.Position, b.WorkspaceId, b.CreatedAt, b.UpdatedAt))
                .ToListAsync(ct);

            return Results.Ok(blocks);
        }).WithName("GetBlocks");

        // ── GET single block with one level of children ─────────
        group.MapGet("/{id:guid}", async (
            MotionDbContext db,
            Guid id,
            CancellationToken ct) =>
        {
            var block = await db.Blocks
                .Include(b => b.Children.Where(c => !c.IsDeleted).OrderBy(c => c.Position))
                .FirstOrDefaultAsync(b => b.Id == id, ct);

            if (block is null) return Results.NotFound();

            var dto = new BlockDto(
                block.Id, block.ParentId, block.Type, block.Properties,
                block.Position, block.WorkspaceId, block.CreatedAt, block.UpdatedAt,
                block.Children.Select(c => new BlockDto(
                    c.Id, c.ParentId, c.Type, c.Properties,
                    c.Position, c.WorkspaceId, c.CreatedAt, c.UpdatedAt)).ToList());

            return Results.Ok(dto);
        }).WithName("GetBlock");

        // ── GET full page tree (recursive) ──────────────────────
        group.MapGet("/{id:guid}/tree", async (
            MotionDbContext db,
            Guid id,
            CancellationToken ct) =>
        {
            // Load all blocks in the workspace that descend from this root.
            // For large pages we use a flat query + in-memory tree build.
            var root = await db.Blocks.FirstOrDefaultAsync(b => b.Id == id, ct);
            if (root is null) return Results.NotFound();

            var allBlocks = await db.Blocks
                .Where(b => b.WorkspaceId == root.WorkspaceId)
                .OrderBy(b => b.Position)
                .ToListAsync(ct);

            BlockDto BuildTree(Block node)
            {
                var children = allBlocks
                    .Where(b => b.ParentId == node.Id)
                    .Select(BuildTree)
                    .ToList();

                return new BlockDto(
                    node.Id, node.ParentId, node.Type, node.Properties,
                    node.Position, node.WorkspaceId, node.CreatedAt, node.UpdatedAt,
                    children.Count > 0 ? children : null);
            }

            return Results.Ok(BuildTree(root));
        }).WithName("GetBlockTree");

        // ── POST create block ───────────────────────────────────
        group.MapPost("/", async (
            MotionDbContext db,
            CreateBlockRequest req,
            CancellationToken ct) =>
        {
            var block = new Block
            {
                ParentId = req.ParentId,
                Type = req.Type,
                Properties = req.Properties ?? "{}",
                Position = req.Position ?? 0,
                WorkspaceId = req.WorkspaceId,
            };

            db.Blocks.Add(block);
            await db.SaveChangesAsync(ct);

            var dto = new BlockDto(
                block.Id, block.ParentId, block.Type, block.Properties,
                block.Position, block.WorkspaceId, block.CreatedAt, block.UpdatedAt);

            return Results.Created($"/api/blocks/{block.Id}", dto);
        }).WithName("CreateBlock");

        // ── PUT update block ────────────────────────────────────
        group.MapPut("/{id:guid}", async (
            MotionDbContext db,
            Guid id,
            UpdateBlockRequest req,
            CancellationToken ct) =>
        {
            var block = await db.Blocks.FindAsync([id], ct);
            if (block is null) return Results.NotFound();

            if (req.Type is not null) block.Type = req.Type;
            if (req.Properties is not null) block.Properties = req.Properties;
            if (req.Position.HasValue) block.Position = req.Position.Value;
            block.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);

            return Results.Ok(new BlockDto(
                block.Id, block.ParentId, block.Type, block.Properties,
                block.Position, block.WorkspaceId, block.CreatedAt, block.UpdatedAt));
        }).WithName("UpdateBlock");

        // ── PUT move block to new parent ────────────────────────
        group.MapPut("/{id:guid}/move", async (
            MotionDbContext db,
            Guid id,
            MoveBlockRequest req,
            CancellationToken ct) =>
        {
            var block = await db.Blocks.FindAsync([id], ct);
            if (block is null) return Results.NotFound();

            block.ParentId = req.NewParentId;
            block.Position = req.Position;
            block.UpdatedAt = DateTimeOffset.UtcNow;

            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).WithName("MoveBlock");

        // ── DELETE soft-delete block ────────────────────────────
        group.MapDelete("/{id:guid}", async (
            MotionDbContext db,
            Guid id,
            CancellationToken ct) =>
        {
            var block = await db.Blocks
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(b => b.Id == id, ct);

            if (block is null) return Results.NotFound();

            block.IsDeleted = true;
            block.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);

            return Results.NoContent();
        }).WithName("DeleteBlock");

        return group;
    }
}
