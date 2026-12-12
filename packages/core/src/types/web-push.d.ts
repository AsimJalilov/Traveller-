// Minimal typings for web-push v4 (ships without types). Only what we use.
declare module 'web-push' {
  export interface PushSubscriptionKeys {
    p256dh: string;
    auth: string;
  }
  export interface PushSubscriptionLike {
    endpoint: string;
    keys: PushSubscriptionKeys;
  }
  export interface RequestDetails {
    method: string;
    headers: Record<string, string | number>;
    body: Uint8Array | null;
    endpoint: string;
  }
  export function generateRequestDetails(
    subscription: PushSubscriptionLike,
    payload?: string | null,
    options?: {
      vapidDetails?: { subject: string; publicKey: string; privateKey: string };
      TTL?: number;
      urgency?: 'very-low' | 'low' | 'normal' | 'high';
    },
  ): RequestDetails;
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
}
