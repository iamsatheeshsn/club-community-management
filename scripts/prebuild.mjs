// Runs before `npm run build` (npm's "prebuild" hook). On hosts whose build command is fixed to `npm run build`
// (Hostinger), set DB_SETUP_ON_BUILD=1 to apply the database migrations and create the first super admin first
// (`npm run setup:prod`). Local and Vercel builds leave it unset, so nothing happens there.
import { execSync } from "node:child_process";

if (process.env.DB_SETUP_ON_BUILD === "1") {
  console.log("DB_SETUP_ON_BUILD=1: setting up the database before the build…");
  execSync("npm run setup:prod", { stdio: "inherit" });
}
