using Microsoft.EntityFrameworkCore;
using Motion.Api.Models;

namespace Motion.Api.Data;

public class MotionDbContext : DbContext
{
    public MotionDbContext(DbContextOptions<MotionDbContext> options) : base(options) { }

    public DbSet<Block> Blocks => Set<Block>();
    public DbSet<BlockEmbedding> BlockEmbeddings => Set<BlockEmbedding>();
    public DbSet<EmbeddingOutbox> EmbeddingOutbox => Set<EmbeddingOutbox>();
    public DbSet<Workspace> Workspaces => Set<Workspace>();
    public DbSet<WorkspaceMember> WorkspaceMembers => Set<WorkspaceMember>();
    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<Asset> Assets => Set<Asset>();
    public DbSet<WaitlistEntry> WaitlistEntries => Set<WaitlistEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.HasPostgresExtension("vector");

        modelBuilder.Entity<AppUser>()
            .HasIndex(user => user.NormalizedEmail).IsUnique();

        modelBuilder.Entity<BlockEmbedding>(entity =>
        {
            entity.HasKey(e => e.BlockId);
            entity.Property(e => e.Embedding).HasColumnType("vector(1536)");
            entity.HasIndex(e => e.Embedding)
                .HasMethod("hnsw")
                .HasOperators("vector_cosine_ops")
                .HasFilter("\"Embedding\" IS NOT NULL");
        });

        modelBuilder.Entity<EmbeddingOutbox>(entity =>
        {
            entity.HasKey(e => e.BlockId);
            entity.HasIndex(e => e.QueuedAt);
            entity.HasIndex(e => e.SourceDocumentId);
        });

        // ── Block ───────────────────────────────────────────────
        modelBuilder.Entity<Block>(b =>
        {
            b.HasIndex(x => x.ParentId);
            b.HasIndex(x => x.WorkspaceId);
            b.HasIndex(x => new { x.ParentId, x.Position });
            b.HasIndex(x => x.Type);
            b.HasIndex(x => x.IsDeleted);

            // Self-referencing parent → children
            b.HasOne(x => x.Parent)
             .WithMany(x => x.Children)
             .HasForeignKey(x => x.ParentId)
             .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.Workspace)
             .WithMany(x => x.Blocks)
             .HasForeignKey(x => x.WorkspaceId)
             .OnDelete(DeleteBehavior.Cascade);

            // Global query filter for soft-delete
            b.HasQueryFilter(x => !x.IsDeleted);
        });

        // ── WorkspaceMember ─────────────────────────────────────
        modelBuilder.Entity<WorkspaceMember>(wm =>
        {
            wm.HasIndex(x => new { x.WorkspaceId, x.UserId }).IsUnique();
        });

        // ── Asset ───────────────────────────────────────────────
        modelBuilder.Entity<Asset>(a =>
        {
            a.HasIndex(x => x.BlockId);
            a.HasIndex(x => x.WorkspaceId);
        });

        modelBuilder.Entity<WaitlistEntry>(entry =>
        {
            entry.HasIndex(x => x.NormalizedEmail).IsUnique();
            entry.HasIndex(x => x.CreatedAt);
            entry.Property(x => x.Status).HasDefaultValue("enrolled");
            entry.Property(x => x.Source).HasDefaultValue("landing-page");
        });
    }
}
