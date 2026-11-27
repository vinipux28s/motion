using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Motion.Api.Data;
using Motion.Api.Models;
using Npgsql;

namespace Motion.Api.Controllers;

[ApiController]
[Route("api/auth")]
[EnableRateLimiting("auth")]
public sealed class AuthController(
    IConfiguration configuration,
    IHostEnvironment environment,
    MotionDbContext db,
    IPasswordHasher<AppUser> passwordHasher) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim();
        if (!new EmailAddressAttribute().IsValid(email))
            return BadRequest(new { message = "Enter a valid email address." });

        var normalizedEmail = email.ToUpperInvariant();
        if (await db.Users.AnyAsync(user => user.NormalizedEmail == normalizedEmail
            || user.Email.ToUpper() == normalizedEmail, ct))
            return Conflict(new { message = "An account with this email already exists. Sign in instead." });

        var user = new AppUser { Email = email, NormalizedEmail = normalizedEmail };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_Users_NormalizedEmail" })
        {
            return Conflict(new { message = "An account with this email already exists. Sign in instead." });
        }

        return Ok(CreateSession(user.Id.ToString(), "user"));
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var configuredUsername = configuration["DevAdmin:Username"];
        var configuredPassword = configuration["DevAdmin:Password"];
        if (environment.IsDevelopment()
            && !string.IsNullOrEmpty(configuredUsername) && !string.IsNullOrEmpty(configuredPassword)
            && Matches(request.Username.Trim(), configuredUsername) && Matches(request.Password, configuredPassword))
            return Ok(CreateSession(configuredUsername, "admin"));

        var normalizedEmail = request.Username.Trim().ToUpperInvariant();
        var user = await db.Users.SingleOrDefaultAsync(user => user.NormalizedEmail == normalizedEmail, ct);
        // Verify a dummy hash too so unknown accounts take the same password-hashing work.
        var verification = passwordHasher.VerifyHashedPassword(
            user ?? new AppUser(), user?.PasswordHash ?? DummyPasswordHash, request.Password);
        if (user?.PasswordHash is null || verification == PasswordVerificationResult.Failed)
            return Unauthorized();

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
        }

        return Ok(CreateSession(user.Id.ToString(), "user"));
    }

    private static readonly string DummyPasswordHash =
        new PasswordHasher<AppUser>().HashPassword(new AppUser(), Guid.NewGuid().ToString());

    private LoginResponse CreateSession(string subject, string role)
    {
        var signingKey = configuration["Jwt:SigningKey"]!;
        var expiresAt = DateTime.UtcNow.AddHours(1);
        var token = new JwtSecurityToken(
            issuer: configuration["Jwt:Issuer"] ?? "motion-api",
            audience: configuration["Jwt:Audience"] ?? "motion-client",
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, subject),
                new Claim(ClaimTypes.Role, role)
            ],
            expires: expiresAt,
            signingCredentials: new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                SecurityAlgorithms.HmacSha256));

        return new LoginResponse(new JwtSecurityTokenHandler().WriteToken(token), expiresAt);
    }

    private static bool Matches(string? value, string expected)
    {
        var left = Encoding.UTF8.GetBytes(value ?? string.Empty);
        var right = Encoding.UTF8.GetBytes(expected);
        return left.Length == right.Length && CryptographicOperations.FixedTimeEquals(left, right);
    }
}

public sealed record RegisterRequest(
    [Required, StringLength(320)] string Email,
    [Required, StringLength(128, MinimumLength = 8)] string Password);
public sealed record LoginRequest(
    [Required, StringLength(320)] string Username,
    [Required, StringLength(128)] string Password);
public sealed record LoginResponse(string Token, DateTime ExpiresAt);
