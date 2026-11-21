const PREVIEW_HOST_PATTERN = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/;
const PROJECT_DEV_HOST_PATTERN = /^project--[^.]+-dev\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/;

function isLovablePreviewHost(hostname: string): boolean {
  return (
    PREVIEW_HOST_PATTERN.test(hostname) ||
    PROJECT_DEV_HOST_PATTERN.test(hostname) ||
    hostname === "lovableproject.com" ||
    hostname.endsWith(".lovableproject.com") ||
    hostname === "lovableproject-dev.com" ||
    hostname.endsWith(".lovableproject-dev.com") ||
    hostname === "beta.lovable.dev" ||
    hostname.endsWith(".beta.lovable.dev")
  );
}

async function unregisterAppWorkers(): Promise<void> {
  const registrations = await navigator.serviceWorker.getRegistrations();
  const appRegistrations = registrations.filter((registration) => {
    const worker = registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) return false;
    return new URL(worker.scriptURL).pathname === "/sw.js";
  });
  await Promise.all(appRegistrations.map((registration) => registration.unregister()));
}

export function registerOfflineApp(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const hostname = window.location.hostname.toLowerCase();
  const isRefusedContext =
    !import.meta.env.PROD ||
    window.top !== window.self ||
    isLovablePreviewHost(hostname) ||
    new URLSearchParams(window.location.search).has("sw") &&
      new URLSearchParams(window.location.search).get("sw") === "off";

  if (isRefusedContext) {
    void unregisterAppWorkers().catch(() => undefined);
    return;
  }

  void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
}