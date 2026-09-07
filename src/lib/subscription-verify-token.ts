import { randomBytes } from "crypto";

export function generateSubscriptionVerifyToken(): string {
  return randomBytes(32).toString("hex");
}
