# Motion Landing Page

This folder contains the Figma-generated landing page as a standalone Vite + React app.

## Requirements

- `Node.js` 20 or newer
- `npm` 10 or newer

## Run Locally

The waitlist form calls `backend/Motion.Api`. For the standard local setup, start the Dockerized API and PostgreSQL from the repository root using [Project startup](../docs/project-startup.md), then run the landing page:

```sh
cd landing-page
npm install
npm run dev
```

Vite prints its local URL, usually `http://localhost:5173`. The waitlist API URL defaults to `http://localhost:5186`; set `VITE_API_URL=http://localhost:5000` in `landing-page/.env.local` to use the local Docker API port.

The page supports light and dark theme switching from the top navigation and respects the system theme by default.

## Waitlist Email Setup

To send confirmation emails through Resend, configure these variables in your local `.env`:

```env
RESEND_API_KEY=re_your_api_key
WAITLIST_FROM_ADDRESS=hello@motion.app
WAITLIST_FROM_NAME=Motion
```

The sender address must be on a domain you verified in Resend. Without valid Resend settings, the backend will still save waitlist entries, but confirmation email delivery will fail.

## Build For Production

```powershell
cd landing-page
npm run build
```

The production files are written to `landing-page/dist`.

## Preview The Production Build

```powershell
cd landing-page
npm run preview
```

## Notes

- This is currently a standalone app. It is not wired into the main `frontend` app.
- Some CTA links and buttons are still placeholders and should be connected to real destinations.
- The generated project includes more UI components than this landing page currently uses. That is normal for Figma exports.
