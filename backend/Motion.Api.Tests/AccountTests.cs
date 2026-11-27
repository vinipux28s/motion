using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Motion.Api.Controllers;
using Motion.Api.Data;
using Motion.Api.Models;
using Xunit;

namespace Motion.Api.Tests;

public sealed class AccountTests
{
    [Fact]
    public async Task Register_ReturnsSession_StoresHash_AndAllowsCaseInsensitiveLogin()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email = " Writer@Example.com ", password = "correct-horse-battery" });
        response.EnsureSuccessStatusCode();
        var session = (await response.Content.ReadFromJsonAsync<LoginResponse>())!;
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(session.Token);
        Assert.Contains(jwt.Claims, claim => claim.Type == ClaimTypes.Role && claim.Value == "user");
        using var scope = factory.Services.CreateScope();
        var user = await scope.ServiceProvider.GetRequiredService<MotionDbContext>().Users.SingleAsync();
        Assert.NotNull(user.PasswordHash);
        Assert.NotEqual("correct-horse-battery", user.PasswordHash);
        Assert.Equal(user.Id.ToString(), jwt.Subject);

        var login = await client.PostAsJsonAsync("/api/auth/login", new { username = "writer@EXAMPLE.com", password = "correct-horse-battery" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    [Fact]
    public async Task Register_DuplicateEmail_IsRejectedWithoutChangingPassword()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", new { email = "writer@example.com", password = "original-password" });
        var duplicate = await client.PostAsJsonAsync("/api/auth/register", new { email = "WRITER@example.com", password = "different-password" });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username = "writer@example.com", password = "original-password" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    [Theory]
    [InlineData("not-an-email", "long-enough-password")]
    [InlineData("writer@example.com", "short")]
    [InlineData("", "long-enough-password")]
    public async Task Register_InvalidInput_ReturnsBadRequest(string email, string password)
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        using var scope = factory.Services.CreateScope();
        Assert.False(await scope.ServiceProvider.GetRequiredService<MotionDbContext>().Users.AnyAsync());
    }

    [Fact]
    public async Task Login_WrongPasswordAndUnknownAccount_ReturnSameUnauthorizedResponse()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", new { email = "writer@example.com", password = "original-password" });
        var wrong = await client.PostAsJsonAsync("/api/auth/login", new { username = "writer@example.com", password = "incorrect-password" });
        var missing = await client.PostAsJsonAsync("/api/auth/login", new { username = "missing@example.com", password = "incorrect-password" });
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(wrong.StatusCode, missing.StatusCode);
        var wrongProblem = await wrong.Content.ReadFromJsonAsync<ProblemDetails>();
        var missingProblem = await missing.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(wrongProblem!.Title, missingProblem!.Title);
        Assert.Equal(wrongProblem.Status, missingProblem.Status);
    }

    [Fact]
    public async Task AuthEndpoints_LimitRepeatedAttempts()
    {
        await using var factory = CreateFactory();
        using var client = factory.CreateClient();
        for (var attempt = 0; attempt < 20; attempt++)
        {
            var response = await client.PostAsJsonAsync("/api/auth/login", new { username = "", password = "" });
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }
        var limited = await client.PostAsJsonAsync("/api/auth/register", new { email = "writer@example.com", password = "original-password" });
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
    }

    private static WebApplicationFactory<Program> CreateFactory()
    {
        var databaseName = Guid.NewGuid().ToString();
        return new MotionApiFactory().WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<MotionDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<MotionDbContext>>();
            services.AddDbContext<MotionDbContext>(options => options.UseInMemoryDatabase(databaseName));
            services.AddScoped<MotionDbContext>(provider => new AccountDbContext(
                provider.GetRequiredService<DbContextOptions<MotionDbContext>>()));
        }));
    }

    private sealed class AccountDbContext(DbContextOptions<MotionDbContext> options) : MotionDbContext(options)
    {
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            // The in-memory provider cannot map pgvector; account tests do not use embeddings.
            modelBuilder.Ignore<BlockEmbedding>();
        }
    }
}
