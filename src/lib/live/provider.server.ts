import { AccessToken, RoomServiceClient, WebhookReceiver, type WebhookEvent } from "livekit-server-sdk";
import type { LiveProviderStatus, LiveStreamRole } from "./types";

export interface LiveRoomCreateInput {
  roomName: string;
  emptyTimeoutSeconds?: number;
  maxParticipants?: number;
  metadata?: string;
}

export interface LiveTokenMintInput {
  roomName: string;
  identity: string;
  name: string;
  role: LiveStreamRole;
  canPublish: boolean;
  ttlSeconds: number;
  metadata?: string;
}

export interface LiveStreamProviderAdapter {
  readonly providerName: "livekit";
  getStatus(): LiveProviderStatus;
  ensureRoom(input: LiveRoomCreateInput): Promise<{ roomName: string }>;
  endRoom(roomName: string): Promise<void>;
  removeParticipant(roomName: string, identity: string): Promise<void>;
  mintToken(input: LiveTokenMintInput): Promise<{ token: string; wsUrl: string; expiresInSeconds: number }>;
  verifyWebhook(rawBody: string, authHeader: string | null): Promise<WebhookEvent>;
}

export interface LiveKitEnvConfig {
  url: string | undefined;
  apiKey: string | undefined;
  apiSecret: string | undefined;
  webhookSecret?: string | undefined;
}

export function readLiveKitEnv(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
): LiveKitEnvConfig {
  return {
    url: env["LIVEKIT_URL"]?.trim() || undefined,
    apiKey: env["LIVEKIT_API_KEY"]?.trim() || undefined,
    apiSecret: env["LIVEKIT_API_SECRET"]?.trim() || undefined,
    webhookSecret: env["LIVEKIT_WEBHOOK_SECRET"]?.trim() || undefined,
  };
}

export function getLiveKitStatus(env?: Record<string, string | undefined>): LiveProviderStatus {
  const cfg = readLiveKitEnv(env);
  const missingEnv: string[] = [];
  if (!cfg.url) missingEnv.push("LIVEKIT_URL");
  if (!cfg.apiKey) missingEnv.push("LIVEKIT_API_KEY");
  if (!cfg.apiSecret) missingEnv.push("LIVEKIT_API_SECRET");

  return {
    provider: "livekit",
    configured: missingEnv.length === 0,
    wsUrlConfigured: Boolean(cfg.url && /^wss?:\/\//i.test(cfg.url)),
    missingEnv,
  };
}

function toHttpApiUrl(wsOrHttpUrl: string): string {
  if (wsOrHttpUrl.startsWith("wss://")) return `https://${wsOrHttpUrl.slice(6)}`;
  if (wsOrHttpUrl.startsWith("ws://")) return `http://${wsOrHttpUrl.slice(5)}`;
  return wsOrHttpUrl;
}

/**
 * Real LiveKit Cloud / self-hosted LiveKit adapter.
 * All credentials remain strictly server-side. Never simulates a stream or mints
 * fake tokens when credentials are missing.
 */
export function createLiveKitProviderAdapter(
  env?: Record<string, string | undefined>,
): LiveStreamProviderAdapter {
  const cfg = readLiveKitEnv(env);

  const requireConfig = () => {
    const status = getLiveKitStatus(env);
    if (!status.configured || !cfg.url || !cfg.apiKey || !cfg.apiSecret) {
      throw new LiveProviderNotConfiguredError(status.missingEnv);
    }
    return {
      url: cfg.url,
      apiUrl: toHttpApiUrl(cfg.url),
      apiKey: cfg.apiKey,
      apiSecret: cfg.apiSecret,
      webhookSecret: cfg.webhookSecret || cfg.apiSecret,
    };
  };

  const getRoomClient = () => {
    const c = requireConfig();
    return new RoomServiceClient(c.apiUrl, c.apiKey, c.apiSecret);
  };

  return {
    providerName: "livekit",

    getStatus(): LiveProviderStatus {
      return getLiveKitStatus(env);
    },

    async ensureRoom(input: LiveRoomCreateInput) {
      const client = getRoomClient();
      await client.createRoom({
        name: input.roomName,
        emptyTimeout: input.emptyTimeoutSeconds ?? 300,
        maxParticipants: input.maxParticipants ?? 500,
        metadata: input.metadata ?? "",
      });
      return { roomName: input.roomName };
    },

    async endRoom(roomName: string) {
      const client = getRoomClient();
      try {
        await client.deleteRoom(roomName);
      } catch (err) {
        // Ignore room-not-found during idempotent teardown
        const msg = String((err as { message?: string })?.message ?? "").toLowerCase();
        if (!msg.includes("not found") && !msg.includes("does not exist")) {
          throw err;
        }
      }
    },

    async removeParticipant(roomName: string, identity: string) {
      const client = getRoomClient();
      try {
        await client.removeParticipant(roomName, identity);
      } catch (err) {
        const msg = String((err as { message?: string })?.message ?? "").toLowerCase();
        if (!msg.includes("not found") && !msg.includes("does not exist")) {
          throw err;
        }
      }
    },

    async mintToken(input: LiveTokenMintInput) {
      const c = requireConfig();
      const at = new AccessToken(c.apiKey, c.apiSecret, {
        identity: input.identity,
        name: input.name,
        ttl: input.ttlSeconds,
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      });

      const isHostOrCohost = input.role === "host" || input.role === "cohost";
      at.addGrant({
        room: input.roomName,
        roomJoin: true,
        canSubscribe: true,
        canPublish: isHostOrCohost && input.canPublish,
        canPublishData: true,
        roomAdmin: false,
        roomCreate: false,
      });

      const token = await at.toJwt();
      return {
        token,
        wsUrl: c.url,
        expiresInSeconds: input.ttlSeconds,
      };
    },

    async verifyWebhook(rawBody: string, authHeader: string | null): Promise<WebhookEvent> {
      const c = requireConfig();
      if (!authHeader?.trim()) {
        throw new Error("Missing Authorization signature header");
      }
      const receiver = new WebhookReceiver(c.apiKey, c.webhookSecret);
      return await receiver.receive(rawBody, authHeader);
    },
  };
}

export class LiveProviderNotConfiguredError extends Error {
  readonly missingEnv: string[];
  constructor(missingEnv: string[]) {
    super(
      `Live streaming provider (LiveKit) is not configured on this server. Missing: ${missingEnv.join(", ")}`,
    );
    this.name = "LiveProviderNotConfiguredError";
    this.missingEnv = missingEnv;
  }
}
