/**
 * S3-compatible media upload service using Presigned URLs via the Motion API.
 * Configuration is handled on the backend via environment variables.
 * 
 * Frontend requires:
 *   VITE_API_URL - URL of the C# backend (e.g. http://localhost:5000)
 */

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function isS3Configured(): boolean {
  // We assume if API_URL is set, the backend is reachable and can handle S3.
  // The API will return an error if its own S3 env vars are missing.
  return !!API_URL;
}

/**
 * Fetch a presigned URL from the backend and upload the file directly to S3.
 * Returns the public URL of the uploaded file.
 */
export async function uploadToS3(
  file: File,
  options?: { prefix?: string; onProgress?: (pct: number) => void },
): Promise<string> {
  if (!isS3Configured()) {
    throw new Error("API URL is not configured. Set VITE_API_URL.");
  }

  // 1. Get Presigned URL from backend
  const token = localStorage.getItem("motion-jwt-token");
  const presignRes = await fetch(`${API_URL.replace(/\/$/, "")}/api/storage/presign`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token ?? ""}`,
    },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      prefix: options?.prefix || "media",
    }),
  });

  if (!presignRes.ok) {
    const text = await presignRes.text();
    throw new Error(`Failed to get upload URL (${presignRes.status}): ${text}`);
  }

  const { uploadUrl, publicUrl } = await presignRes.json();

  // 2. PUT file directly to S3/Cloudflare using the Presigned URL
  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
    },
    body: file,
  });

  if (!uploadRes.ok) {
    const text = await uploadRes.text();
    throw new Error(`S3 upload failed (${uploadRes.status}): ${text}`);
  }

  // 3. Return the final public URL
  return publicUrl;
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
 * Falls back gracefully if upload fails or is not configured.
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
  } catch (e) {
    console.error("Presigned URL Upload failed, falling back", e);
    return null;
  }
}
