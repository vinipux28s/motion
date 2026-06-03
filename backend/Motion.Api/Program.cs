using Microsoft.EntityFrameworkCore;
using Motion.Api.Data;
using Motion.Api.Endpoints;
using Motion.Api.Hubs;
using Motion.Api.Options;
using Motion.Api.Services;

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

builder.Services.AddDbContext<MotionDbContext>(options =>
    options.UseNpgsql(
        connectionString,
        npg => npg.MigrationsAssembly("Motion.Api")));

var s3Endpoint = Environment.GetEnvironmentVariable("S3_ENDPOINT");
if (!string.IsNullOrEmpty(s3Endpoint)) builder.Configuration["Storage:Endpoint"] = s3Endpoint;

var s3AccessKey = Environment.GetEnvironmentVariable("S3_ACCESS_KEY");
if (!string.IsNullOrEmpty(s3AccessKey)) builder.Configuration["Storage:AccessKeyId"] = s3AccessKey;

var s3SecretKey = Environment.GetEnvironmentVariable("S3_SECRET_KEY");
if (!string.IsNullOrEmpty(s3SecretKey)) builder.Configuration["Storage:SecretAccessKey"] = s3SecretKey;

var s3Bucket = Environment.GetEnvironmentVariable("S3_BUCKET");
if (!string.IsNullOrEmpty(s3Bucket)) builder.Configuration["Storage:BucketName"] = s3Bucket;

var smtpHost = Environment.GetEnvironmentVariable("SMTP_HOST");
if (!string.IsNullOrEmpty(smtpHost)) builder.Configuration["Smtp:Host"] = smtpHost;

var smtpPort = Environment.GetEnvironmentVariable("SMTP_PORT");
if (int.TryParse(smtpPort, out var parsedSmtpPort)) builder.Configuration["Smtp:Port"] = parsedSmtpPort.ToString();

var smtpUsername = Environment.GetEnvironmentVariable("SMTP_USERNAME");
if (!string.IsNullOrEmpty(smtpUsername)) builder.Configuration["Smtp:Username"] = smtpUsername;

var smtpPassword = Environment.GetEnvironmentVariable("SMTP_PASSWORD");
if (!string.IsNullOrEmpty(smtpPassword)) builder.Configuration["Smtp:Password"] = smtpPassword;

var smtpFromAddress = Environment.GetEnvironmentVariable("WAITLIST_FROM_ADDRESS");
if (!string.IsNullOrEmpty(smtpFromAddress)) builder.Configuration["Smtp:FromAddress"] = smtpFromAddress;

var smtpFromName = Environment.GetEnvironmentVariable("WAITLIST_FROM_NAME");
if (!string.IsNullOrEmpty(smtpFromName)) builder.Configuration["Smtp:FromName"] = smtpFromName;

var smtpEnableSsl = Environment.GetEnvironmentVariable("SMTP_ENABLE_SSL");
if (bool.TryParse(smtpEnableSsl, out var parsedSmtpEnableSsl)) builder.Configuration["Smtp:EnableSsl"] = parsedSmtpEnableSsl.ToString();

builder.Services.Configure<SmtpOptions>(builder.Configuration.GetSection(SmtpOptions.SectionName));
builder.Services.AddScoped<IWaitlistEmailService, SmtpWaitlistEmailService>();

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
        policy.WithOrigins(
                "http://localhost:1420",
                "http://localhost:5173",
                "http://localhost:4173",
                "tauri://localhost",
                "https://tauri.localhost")
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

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
