import { createRoot } from "react-dom/client";
import { ThemeProvider } from "./app/components/ThemeProvider";
import "./styles/index.css";

const root = createRoot(document.getElementById("root")!);

async function start() {
  const guest = new URLSearchParams(location.search).get("guest") === "1";
  // Guest document titles and activity must stay on the device.
  if (!guest && import.meta.env.PROD && location.hostname === "motion.oleksandr-vinichenko.com") {
    const analytics = document.createElement("script");
    analytics.src = "https://analytics.oleksandr-vinichenko.com/script.js";
    analytics.dataset.websiteId = "0291fa73-80a5-4fed-a09c-bf0ac8fc7cab";
    document.head.appendChild(analytics);
  }
  const { default: App } = guest ? await import("./guest/GuestWorkspace") : await import("./app/App");
  const Toaster = guest ? null : (await import("./app/components/ui/sonner")).Toaster;
  root.render(
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <App />
      {Toaster && <Toaster richColors position="top-right" />}
    </ThemeProvider>,
  );
}

void start();
