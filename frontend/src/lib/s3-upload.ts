/**
 * S3-compatible media upload service for Cloudflare R2 (or any S3-compatible storage).
 *
 * Configuration is via environment variables:
 *   VITE_S3_ENDPOINT     — e.g. https://<account>.r2.cloudflarestorage.com
 *   VITE_S3_BUCKET       — bucket name
 *   VITE_S3_ACCESS_KEY   — access key ID
 *   VITE_S3_SECRET_KEY   — secret access key
 *   VITE_S3_PUBLIC_URL   — public URL prefix for uploaded files (optional)
 */

const S3_ENDPOINT = import.meta.env.VITE_S3_ENDPOINT || "";
const S3_BUCKET = import.meta.env.VITE_S3_BUCKET || "";
const S3_ACCESS_KEY = import.meta.env.VITE_S3_ACCESS_KEY || "";
const S3_SECRET_KEY = import.meta.env.VITE_S3_SECRET_KEY || "";
const S3_PUBLIC_URL = import.meta.env.VITE_S3_PUBLIC_URL || "";

export function isS3Configured(): boolean {
  return !!(S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY && S3_SECRET_KEY);
}

/**
 * Generate a unique object key for an upload.
 */
function generateKey(file: File, prefix = "media"): string {
  const ext = file.name.split(".").pop() || "bin";
  const id = crypto.randomUUID();
  const timestamp = Date.now();
  return `${prefix}/${timestamp}-${id}.${ext}`;
}

/**
 * Create HMAC-SHA256 signature for AWS Signature V4.
 * Uses subtle crypto (available in modern browsers and Tauri).
 */
async function hmacSha256(key: ArrayBuffer, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
}

async function sha256(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getSignatureKey(
  secretKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  let key = await hmacSha256(new TextEncoder().encode(`AWS4${secretKey}`).buffer as ArrayBuffer, dateStamp);
  key = await hmacSha256(key, region);
  key = await hmacSha256(key, service);
  key = await hmacSha256(key, "aws4_request");
  return key;
}

/**
 * Upload a file to S3-compatible storage using AWS Signature V4.
 * Returns the public URL of the uploaded file.
 */
export async function uploadToS3(
  file: File,
  options?: { prefix?: string; onProgress?: (pct: number) => void },
): Promise<string> {
  if (!isS3Configured()) {
    throw new Error("S3 is not configured. Set VITE_S3_* environment variables.");
  }

  const key = generateKey(file, options?.prefix);
  const endpoint = S3_ENDPOINT.replace(/\/$/, "");
  const url = `${endpoint}/${S3_BUCKET}/${key}`;

  // Date formatting
  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const amzDate = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const region = "auto"; // Cloudflare R2 uses "auto"
  const service = "s3";

  // Read file as ArrayBuffer
  const fileBuffer = await file.arrayBuffer();
  const payloadHash = await sha256(fileBuffer);

  // Canonical headers
  const host = new URL(url).host;
  const canonicalHeaders = `content-type:${file.type}\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

  // Canonical request
  const canonicalUri = `/${S3_BUCKET}/${key}`;
  const canonicalRequest = [
    "PUT",
    canonicalUri,
    "", // query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    await sha256(new TextEncoder().encode(canonicalRequest).buffer as ArrayBuffer),
  ].join("\n");

  const signingKey = await getSignatureKey(S3_SECRET_KEY, dateStamp, region, service);
  const signatureBuffer = await hmacSha256(signingKey, stringToSign);
  const signature = Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const authHeader = `AWS4-HMAC-SHA256 Credential=${S3_ACCESS_KEY}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authHeader,
    },
    body: fileBuffer,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`S3 upload failed (${response.status}): ${text}`);
  }

  // Return the public URL
  if (S3_PUBLIC_URL) {
    return `${S3_PUBLIC_URL.replace(/\/$/, "")}/${key}`;
  }
  return url;
}

/**
 * Convenience: pick a file from the user's filesystem and upload it.
 * Optionally enforce a max file size in bytes.
 */
export function pickAndUpload(
  accept: string = "*/*",
  options?: { prefix?: string; maxSizeBytes?: number; onProgress?: (pct: number) => void },
): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return reject(new Error("No file selected"));
      if (options?.maxSizeBytes && file.size > options.maxSizeBytes) {
        const limitMB = (options.maxSizeBytes / (1024 * 1024)).toFixed(0);
        return reject(new Error(`File too large. Maximum size is ${limitMB} MB.`));
      }
      try {
        const url = await uploadToS3(file, options);
        resolve(url);
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

/**
 * Pick and upload a file, returning the resulting URL.
 * Falls back gracefully if S3 is not configured.
 */
export async function pickAndUploadOrFallback(
  accept: string,
  options?: { prefix?: string; maxSizeBytes?: number },
): Promise<string | null> {
  if (!isS3Configured()) {
    return null; // caller should fall back to URL prompt
  }
  try {
    return await pickAndUpload(accept, options);
  } catch {
    return null;
  }
}
