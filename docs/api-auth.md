# API authentication

The API validates JWT issuer, audience, signature, and expiry. Configure a random `Jwt__SigningKey` of at least 32 UTF-8 bytes; do not commit it. The deployment Compose file reads `JWT_SIGNING_KEY` and passes it to the API as `Jwt__SigningKey`. `JWT_ISSUER` and `JWT_AUDIENCE` are optional and default to `motion-api` and `motion-client`.

For local development, the ignored root `.env` can contain `Jwt__SigningKey`, `Jwt__Issuer`, `Jwt__Audience`, `DevAdmin__Username`, and `DevAdmin__Password`. `POST /api/auth/login` accepts those development credentials and returns a one-hour token. This dummy login returns 404 outside Development; production needs a real identity provider before users can obtain tokens.

The existing media endpoint is `POST /api/storage/presign`. It now requires `Authorization: Bearer <token>` and returns 401 for anonymous requests. The desktop upload client currently has no token flow, so its direct upload action cannot work until user sign-in is integrated. Do not put development admin credentials in frontend code.
