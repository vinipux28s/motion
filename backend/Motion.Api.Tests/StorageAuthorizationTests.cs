using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Motion.Api.Tests;

public sealed class StorageAuthorizationTests : IClassFixture<MotionApiFactory>
{
    private readonly HttpClient _client;

    public StorageAuthorizationTests(MotionApiFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Presign_WithoutJwt_ReturnsUnauthorized()
    {
        var response = await _client.PostAsJsonAsync("/api/storage/presign", new
        {
            filename = "test.txt",
            contentType = "text/plain"
        });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}

public sealed class MotionApiFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Jwt:SigningKey", new string('t', 32));
        builder.UseSetting(
            "ConnectionStrings:DefaultConnection",
            "Host=localhost;Database=motion_test;Username=motion;Password=motion");
    }
}
