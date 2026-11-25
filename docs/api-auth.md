# API authentication

The API validates JWT issuer, audience, signature, and expiry. Configure a random `Jwt__SigningKey` of at least 32 UTF-8 bytes; do not commit it. The deployment Compose file reads `JWT_SIGNING_KEY` and passes it to the API as `Jwt__SigningKey`. `JWT_ISSUER` and `JWT_AUDIENCE` are optional and default to `motion-api` and `motion-client`.

The startup sign-in screen includes **Create an account**. Registration needs an email and a password of 8–128 characters and signs the user in immediately. Existing accounts sign in with their email and password. Accounts persist in PostgreSQL; the API applies the `AddUserCredentials` migration on startup. Rebuild/restart the API when upgrading an existing installation.

`POST /api/auth/register` accepts `{ "email": "you@example.com", "password": "your-password" }`. `POST /api/auth/login` accepts `{ "username": "you@example.com", "password": "your-password" }` (the `username` key is retained for client compatibility). Both return `{ "token": "...", "expiresAt": "..." }` with a one-hour JWT. Emails are trimmed and matched case-insensitively. Passwords are stored using ASP.NET Core Identity's salted password hasher; new accounts receive the `user` role, never `admin`. Invalid input returns 400, invalid credentials 401, and duplicate registration 409. Both endpoints share a limit of 20 requests per minute per connection IP and return 429 when exceeded.

For local development, the ignored root `.env` can contain `Jwt__SigningKey`, `Jwt__Issuer`, `Jwt__Audience`, `DevAdmin__Username`, and `DevAdmin__Password`. The configured development credentials still work at `POST /api/auth/login` in Development mode only and receive the `admin` role. Registration and ordinary account login work in all environments. Email verification and password recovery are not implemented.

The media endpoint is `POST /api/storage/presign`. It requires `Authorization: Bearer <token>` and returns 401 for anonymous requests. The desktop upload client uses the current session token. Do not put development admin credentials in frontend code.
