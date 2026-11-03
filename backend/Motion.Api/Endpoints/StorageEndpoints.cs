using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.AspNetCore.Mvc;

namespace Motion.Api.Endpoints;

public static class StorageEndpoints
{
    public static RouteGroupBuilder MapStorageEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/storage").WithTags("Storage");

        group.MapPost("/presign", (
            [FromBody] PresignRequest request,
            IConfiguration config) =>
        {
            var endpoint = config["S3_ENDPOINT"];
            var bucket = config["S3_BUCKET"];
            var accessKey = config["S3_ACCESS_KEY"];
            var secretKey = config["S3_SECRET_KEY"];
            var publicUrlPrefix = config["S3_PUBLIC_URL"] ?? endpoint;

            if (string.IsNullOrEmpty(endpoint) || string.IsNullOrEmpty(bucket) ||
                string.IsNullOrEmpty(accessKey) || string.IsNullOrEmpty(secretKey))
            {
                return Results.Problem("S3 storage is not completely configured on the backend.", statusCode: 500);
            }

            // Generate unique object key
            var ext = Path.GetExtension(request.Filename);
            if (string.IsNullOrEmpty(ext)) ext = ".bin";
            var prefix = request.Prefix ?? "media";
            var key = $"{prefix}/{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid()}{ext}";

            var s3Config = new AmazonS3Config
            {
                ServiceURL = endpoint,
                ForcePathStyle = true // Common for MinIO, Cloudflare R2
            };

            using var s3Client = new AmazonS3Client(accessKey, secretKey, s3Config);

            var presignRequest = new GetPreSignedUrlRequest
            {
                BucketName = bucket,
                Key = key,
                Expires = DateTime.UtcNow.AddMinutes(10), // 10 min validity
                Verb = HttpVerb.PUT,
                ContentType = request.ContentType
            };

            var uploadUrl = s3Client.GetPreSignedURL(presignRequest);
            var publicUrl = string.IsNullOrEmpty(config["S3_PUBLIC_URL"])
                ? $"{endpoint!.TrimEnd('/')}/{bucket}/{key}"
                : $"{publicUrlPrefix!.TrimEnd('/')}/{key}";

            return Results.Ok(new PresignResponse(uploadUrl, publicUrl));
        }).WithName("PresignUpload").RequireAuthorization();

        return group;
    }
}

public record PresignRequest(string Filename, string ContentType, string? Prefix);
public record PresignResponse(string UploadUrl, string PublicUrl);
