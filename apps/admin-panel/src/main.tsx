import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { AuthProvider } from "./auth";
import "./styles.css";

// After a new deploy an old cached page can ask for files that no longer
// exist: reload once to pick up the current version.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  const key = "gyami.admin.chunk-reload-at";
  if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 30000) return;
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
});
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15000 } },
});
const routerBase =
  import.meta.env.BASE_URL === "/"
    ? "/"
    : import.meta.env.BASE_URL.replace(/\/$/, "");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={routerBase}>
      <AuthProvider>
        <QueryClientProvider client={client}>
          <App />
        </QueryClientProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
