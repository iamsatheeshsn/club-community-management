// Minimal typings for web-push v4 (the package ships no type declarations).
declare module "web-push" {
  export type PushSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  export type VapidKeys = { publicKey: string; privateKey: string };
  export type SendOptions = {
    vapidDetails?: { subject: string; publicKey: string; privateKey: string };
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    topic?: string;
    timeout?: number;
    headers?: Record<string, string>;
  };
  export type SendResult = { statusCode: number; body: string; headers: Record<string, string> };
  export class WebPushError extends Error {
    statusCode: number;
    body: string;
    endpoint: string;
  }
  export function generateVAPIDKeys(): VapidKeys;
  export function sendNotification(subscription: PushSubscription, payload?: string | Buffer | null, options?: SendOptions): Promise<SendResult>;
}
