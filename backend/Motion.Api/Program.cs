using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Endpoints;
using Motion.Api.Hubs;
using Motion.Api.Options;
using Motion.Api.Services;
using Npgsql;
using Pgvector.EntityFrameworkCore;
using Pgvector.Npgsql;
using Resend;

var builder = WebApplication.CreateBuilder(args);

if (builder.Environment.IsDevelopment())
{
    var currentDir = new DirectoryInfo(Directory.GetCurrentDirectory());
    while (currentDir is not null && !File.Exists(Path.Combine(currentDir.FullName, ".env")))
    {
        currentDir = currentDir.Parent;
    }

    if (currentDir is not null)
    {
        var envPath = Path.Combine(currentDir.FullName, ".env");
        DotNetEnv.Env.Load(envPath);
        builder.Configuration.AddEnvironmentVariables();
    }
    else
    {
        Console.WriteLine("Warning: .env file not found in any parent directory.");
    }
}

var connectionString = Environment.GetEnvironmentVariable("POSTGRES_CONNECTION_STRING");

if (string.IsNullOrEmpty(connectionString))
{
    connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
}

var dataSourceBuilder = new NpgsqlDataSourceBuilder(
    connectionString ?? throw new InvalidOperationException("Set POSTGRES_CONNECTION_STRING or ConnectionStrings:DefaultConnection."));
dataSourceBuilder.UseVector();
var dataSource = dataSourceBuilder.Build();
builder.Services.AddSingleton(dataSource);
builder.Services.AddDbContext<MotionDbContext>(options =>
    options.UseNpgsql(dataSource, npg => npg.MigrationsAssembly("Motion.Api").UseVector()));

var s3Endpoint = Environment.GetEnvironmentVariable("S3_ENDPOINT");
if (!string.IsNullOrEmpty(s3Endpoint)) builder.Configuration["Storage:Endpoint"] = s3Endpoint;

var s3AccessKey = Environment.GetEnvironmentVariable("S3_ACCESS_KEY");
if (!string.IsNullOrEmpty(s3AccessKey)) builder.Configuration["Storage:AccessKeyId"] = s3AccessKey;

var s3SecretKey = Environment.GetEnvironmentVariable("S3_SECRET_KEY");
if (!string.IsNullOrEmpty(s3SecretKey)) builder.Configuration["Storage:SecretAccessKey"] = s3SecretKey;

var s3Bucket = Environment.GetEnvironmentVariable("S3_BUCKET");
if (!string.IsNullOrEmpty(s3Bucket)) builder.Configuration["Storage:BucketName"] = s3Bucket;

var resendApiKey = Environment.GetEnvironmentVariable("RESEND_API_KEY");
if (!string.IsNullOrEmpty(resendApiKey)) builder.Configuration["Resend:ApiToken"] = resendApiKey;

var resendApiToken = Environment.GetEnvironmentVariable("RESEND_APITOKEN");
if (!string.IsNullOrEmpty(resendApiToken)) builder.Configuration["Resend:ApiToken"] = resendApiToken;

var resendFromAddress = Environment.GetEnvironmentVariable("WAITLIST_FROM_ADDRESS");
if (!string.IsNullOrEmpty(resendFromAddress)) builder.Configuration["Resend:FromAddress"] = resendFromAddress;

var resendFromName = Environment.GetEnvironmentVariable("WAITLIST_FROM_NAME");
if (!string.IsNullOrEmpty(resendFromName)) builder.Configuration["Resend:FromName"] = resendFromName;

var configuredResendApiToken = builder.Configuration["Resend:ApiToken"];
if (string.IsNullOrWhiteSpace(configuredResendApiToken))
{
    var legacyApiKey = builder.Configuration["Resend:ApiKey"];
    if (!string.IsNullOrWhiteSpace(legacyApiKey))
    {
        builder.Configuration["Resend:ApiToken"] = legacyApiKey;
    }
}

builder.Services.AddOptions();
builder.Services.AddHttpClient<ResendClient>();
builder.Services.Configure<ResendOptions>(builder.Configuration.GetSection(ResendOptions.SectionName));
builder.Services.Configure<ResendClientOptions>(options =>
{
    options.ApiToken = builder.Configuration["Resend:ApiToken"]!;
});
builder.Services.AddTransient<IResend, ResendClient>();
builder.Services.AddScoped<IWaitlistEmailService, ResendWaitlistEmailService>();

builder.Services.AddSignalR()
    .AddJsonProtocol(options =>
    {
        options.PayloadSerializerOptions.PropertyNamingPolicy =
            System.Text.Json.JsonNamingPolicy.CamelCase;
    });

builder.Services.AddCors(options =>
{
    options.AddPolicy("Motion", policy =>
    {
        policy.SetIsOriginAllowed(origin =>
            {
                if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
                    return false;

                if (uri.Host is "localhost" or "127.0.0.1")
                    return true;

                if (uri.Scheme == "tauri")
                    return true;

                // Production + *.motion.preview.oleksandr-vinichenko.xyz
                return uri.Host == "motion.oleksandr-vinichenko.xyz"
                    || uri.Host.EndsWith(".motion.preview.oleksandr-vinichenko.xyz", StringComparison.OrdinalIgnoreCase)
                    || uri.Host == "tauri.localhost";
            })
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

// Apply pending Entity Framework migrations automatically on startup
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    try
    {
        var context = services.GetRequiredService<MotionDbContext>();
        context.Database.Migrate();
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred while migrating the database.");
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("Motion");

app.MapBlockEndpoints();
app.MapWorkspaceEndpoints();
app.MapStorageEndpoints();
app.MapWaitlistEndpoints();

app.MapHub<SyncHub>("/hubs/sync");

app.MapGet("/health", () => Results.Ok(new { status = "healthy", timestamp = DateTimeOffset.UtcNow }))
   .WithName("HealthCheck");

if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<MotionDbContext>();
    await db.Database.MigrateAsync();
}

app.Run();
