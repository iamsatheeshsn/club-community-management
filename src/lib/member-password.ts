import "server-only";
import { randomInt } from "node:crypto";

/** First password for a member: six digits, easy to read out and type. They must replace it when they first sign in. */
export function temporaryPassword() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}
