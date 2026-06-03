
import { createRoot } from "react-dom/client";

import App from "./app/App.tsx";
import { ThemeProvider } from "./app/components/ThemeProvider.tsx";
import { Toaster } from "./app/components/ui/sonner.tsx";
import "./styles/index.css";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
    <App />
    <Toaster richColors position="top-right" />
  </ThemeProvider>,
);
  
