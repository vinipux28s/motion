# Motion Landing Page

This folder contains the Figma-generated landing page as a standalone Vite + React app.

## Requirements

- `Node.js` 20 or newer
- `npm` 10 or newer

## Run Locally

From the repo root:

```powershell
cd landing-page
npm install
npm run dev
```

Vite will print a local URL, usually `http://localhost:5173`.

The page now supports light and dark theme switching from the top navigation and also respects the system theme by default.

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
