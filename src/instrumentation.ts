// Runs once when a server instance starts. Logs which database the app will use (host and name only, never
// the password), so a host that does not pass DATABASE_URL to the running app shows up in its runtime log.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const raw = process.env.DATABASE_URL;
  if (!raw) {
    console.log(`[startup] DATABASE_URL is not set${process.env.DEMO_MODE === "1" ? " (demo mode)" : ": using the local default database"}`);
    return;
  }
  try {
    const url = new URL(raw);
    console.log(`[startup] Database: ${url.protocol}//${url.hostname}:${url.port || "default"}${url.pathname}`);
  } catch {
    console.log("[startup] DATABASE_URL is set but is not a valid URL");
  }
}
