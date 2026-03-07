using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Endpoints;
using Motion.Api.Hubs;

var builder = WebApplication.CreateBuilder(args);

// ── Load Environment Variables ──────────────────────────────────
if (builder.Environment.IsDevelopment())
{
    // Traverse up to find the root folder containing the .env file
    var currentDir = new DirectoryInfo(Directory.GetCurrentDirectory());
    while (currentDir != null && !File.Exists(Path.Combine(currentDir.FullName, ".env")))
    {
        currentDir = currentDir.Parent;
    }

    if (currentDir != null)
    {
        var envPath = Path.Combine(currentDir.FullName, ".env");
        DotNetEnv.Env.Load(envPath);
        Console.WriteLine($"Loaded .env from: {envPath}");

        // Add to configuration so it's available via IConfiguration immediately
        builder.Configuration.AddEnvironmentVariables();
    }
    else
    {
        Console.WriteLine("Warning: .env file not found in any parent directory.");
    }
}

// ── Database ────────────────────────────────────────────────────
var connectionString = Environment.GetEnvironmentVariable("POSTGRES_CONNECTION_STRING");
Console.WriteLine($"Connection string from Env: {(string.IsNullOrEmpty(connectionString) ? "NULL" : "FOUND")}");

if (string.IsNullOrEmpty(connectionString))
{
    connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
    Console.WriteLine($"Connection string from Config: {connectionString}");
}

builder.Services.AddDbContext<MotionDbContext>(options =>
    options.UseNpgsql(
        connectionString,
        npg => npg.MigrationsAssembly("Motion.Api")));

// ── Overwrite Configuration with Environment Variables ──────────
var s3Endpoint = Environment.GetEnvironmentVariable("S3_ENDPOINT");
if (!string.IsNullOrEmpty(s3Endpoint)) builder.Configuration["Storage:Endpoint"] = s3Endpoint;

var s3AccessKey = Environment.GetEnvironmentVariable("S3_ACCESS_KEY");
if (!string.IsNullOrEmpty(s3AccessKey)) builder.Configuration["Storage:AccessKeyId"] = s3AccessKey;

var s3SecretKey = Environment.GetEnvironmentVariable("S3_SECRET_KEY");
if (!string.IsNullOrEmpty(s3SecretKey)) builder.Configuration["Storage:SecretAccessKey"] = s3SecretKey;

var s3Bucket = Environment.GetEnvironmentVariable("S3_BUCKET");
if (!string.IsNullOrEmpty(s3Bucket)) builder.Configuration["Storage:BucketName"] = s3Bucket;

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
