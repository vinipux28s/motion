using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;

namespace Motion.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(IConfiguration configuration, IHostEnvironment environment) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("login")]
    public IActionResult Login([FromBody] LoginRequest request)
    {
        if (!environment.IsDevelopment())
            return NotFound();

        var configuredUsername = configuration["DevAdmin:Username"];
        var configuredPassword = configuration["DevAdmin:Password"];
        if (string.IsNullOrEmpty(configuredUsername) || string.IsNullOrEmpty(configuredPassword))
            return StatusCode(StatusCodes.Status503ServiceUnavailable);

        if (!Matches(request.Username, configuredUsername) || !Matches(request.Password, configuredPassword))
            return Unauthorized();

        var signingKey = configuration["Jwt:SigningKey"]!;
        var expiresAt = DateTime.UtcNow.AddHours(1);
        var token = new JwtSecurityToken(
            issuer: configuration["Jwt:Issuer"] ?? "motion-api",
            audience: configuration["Jwt:Audience"] ?? "motion-client",
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, configuredUsername),
                new Claim(ClaimTypes.Role, "admin")
            ],
            expires: expiresAt,
            signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                SecurityAlgorithms.HmacSha256));

        return Ok(new LoginResponse(new JwtSecurityTokenHandler().WriteToken(token), expiresAt));
    }

    private static bool Matches(string? value, string expected)
    {
        var left = Encoding.UTF8.GetBytes(value ?? string.Empty);
        var right = Encoding.UTF8.GetBytes(expected);
        return left.Length == right.Length && CryptographicOperations.FixedTimeEquals(left, right);
    }
}

public sealed record LoginRequest(string Username, string Password);
public sealed record LoginResponse(string Token, DateTime ExpiresAt);
