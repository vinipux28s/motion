using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Endpoints;
using Motion.Api.Hubs;

var builder = WebApplication.CreateBuilder(args);

// ── Database ────────────────────────────────────────────────────
builder.Services.AddDbContext<MotionDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection"),
        npg => npg.MigrationsAssembly("Motion.Api")));

// ── SignalR ─────────────────────────────────────────────────────
builder.Services.AddSignalR()
    .AddJsonProtocol(options =>
    {
        options.PayloadSerializerOptions.PropertyNamingPolicy =
            System.Text.Json.JsonNamingPolicy.CamelCase;
    });

// ── CORS (dev: allow Tauri + Vite origins) ──────────────────────
builder.Services.AddCors(options =>
{
    options.AddPolicy("Motion", policy =>
    {
        policy.WithOrigins(
                "http://localhost:1420",  // Vite dev
                "tauri://localhost",       // Tauri webview
                "https://tauri.localhost") // Tauri webview (https)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

// ── Middleware pipeline ─────────────────────────────────────────
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("Motion");

// ── Endpoints ───────────────────────────────────────────────────
app.MapBlockEndpoints();
app.MapWorkspaceEndpoints();
app.MapStorageEndpoints();

// ── SignalR hub ─────────────────────────────────────────────────
app.MapHub<SyncHub>("/hubs/sync");

// ── Health check ────────────────────────────────────────────────
app.MapGet("/health", () => Results.Ok(new { status = "healthy", timestamp = DateTimeOffset.UtcNow }))
   .WithName("HealthCheck");

// ── Auto-migrate in development ─────────────────────────────────
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<MotionDbContext>();
    await db.Database.MigrateAsync();
}

app.Run();
