import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  type LocalVideoTrack,
  type Participant,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";
import type { LiveReactionEmoji } from "./types";

export interface LiveMediaParticipantView {
  identity: string;
  name: string;
  isLocal: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  isMuted: boolean;
  videoTrack: Track | null;
  audioTrack: Track | null;
}

export interface UseLiveKitRoomOptions {
  wsUrl: string | null;
  token: string | null;
  canPublish: boolean;
  videoDeviceId?: string;
  audioDeviceId?: string;
  onReaction?: (emoji: LiveReactionEmoji, senderIdentity: string) => void;
  onDisconnected?: (reason?: string) => void;
}

const REACTION_TOPIC = "ping-live-reaction";

export function useLiveKitRoom({
  wsUrl,
  token,
  canPublish,
  videoDeviceId,
  audioDeviceId,
  onReaction,
  onDisconnected,
}: UseLiveKitRoomOptions) {
  const roomRef = useRef<Room | null>(null);
  const lastReactionSentRef = useRef(0);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.Disconnected,
  );
  const [error, setError] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(canPublish);
  const [cameraEnabled, setCameraEnabled] = useState(canPublish);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [participants, setParticipants] = useState<LiveMediaParticipantView[]>([]);
  const [audioOnlyFallback, setAudioOnlyFallback] = useState(false);

  const syncParticipants = useCallback((room: Room) => {
    const buildView = (p: Participant, isLocal: boolean): LiveMediaParticipantView => {
      const videoPub = p.getTrackPublication(Track.Source.Camera);
      const audioPub = p.getTrackPublication(Track.Source.Microphone);
      const videoTrack = videoPub?.track ?? null;
      const audioTrack = audioPub?.track ?? null;
      return {
        identity: p.identity,
        name: p.name || p.identity.slice(0, 8),
        isLocal,
        hasVideo: Boolean(videoTrack && !videoPub?.isMuted),
        hasAudio: Boolean(audioTrack && !audioPub?.isMuted),
        isMuted: Boolean(!audioPub || audioPub.isMuted),
        videoTrack,
        audioTrack,
      };
    };

    const list: LiveMediaParticipantView[] = [];
    if (canPublish || room.localParticipant.trackPublications.size > 0) {
      list.push(buildView(room.localParticipant, true));
    }
    room.remoteParticipants.forEach((rp: RemoteParticipant) => {
      if (rp.trackPublications.size > 0) {
        list.push(buildView(rp, false));
      }
    });
    setParticipants(list);
  }, [canPublish]);

  const disconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      // Stop local MediaStreamTracks cleanly before disconnecting
      room.localParticipant.trackPublications.forEach((pub) => {
        try {
          pub.track?.stop();
        } catch {
          // ignore
        }
      });
      await room.disconnect().catch(() => {});
    }
    setParticipants([]);
    setConnectionState(ConnectionState.Disconnected);
  }, []);

  useEffect(() => {
    if (!wsUrl || !token) return;

    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: VideoPresets.h540.resolution,
        facingMode: "user",
        ...(videoDeviceId ? { deviceId: videoDeviceId } : {}),
      },
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(audioDeviceId ? { deviceId: audioDeviceId } : {}),
      },
      publishDefaults: {
        simulcast: true,
        videoEncoding: VideoPresets.h540.encoding,
      },
    });
    roomRef.current = room;

    const refresh = () => {
      if (!cancelled) syncParticipants(room);
    };

    room
      .on(RoomEvent.ConnectionStateChanged, (state) => {
        if (!cancelled) setConnectionState(state);
      })
      .on(RoomEvent.TrackSubscribed, (_track: RemoteTrack, _pub: RemoteTrackPublication) => refresh())
      .on(RoomEvent.TrackUnsubscribed, refresh)
      .on(RoomEvent.TrackMuted, refresh)
      .on(RoomEvent.TrackUnmuted, refresh)
      .on(RoomEvent.LocalTrackPublished, refresh)
      .on(RoomEvent.LocalTrackUnpublished, refresh)
      .on(RoomEvent.ParticipantConnected, refresh)
      .on(RoomEvent.ParticipantDisconnected, refresh)
      .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (topic !== REACTION_TOPIC || !onReaction) return;
        try {
          const text = new TextDecoder().decode(payload);
          const parsed = JSON.parse(text) as { emoji?: LiveReactionEmoji };
          if (parsed.emoji) {
            onReaction(parsed.emoji, participant?.identity ?? "viewer");
          }
        } catch {
          // ignore malformed ephemeral data packets
        }
      })
      .on(RoomEvent.Disconnected, (reason) => {
        if (!cancelled) {
          setConnectionState(ConnectionState.Disconnected);
          onDisconnected?.(reason ? String(reason) : undefined);
        }
      });

    (async () => {
      try {
        setError(null);
        await room.connect(wsUrl, token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        if (canPublish) {
          try {
            await room.localParticipant.setCameraEnabled(true);
            setCameraEnabled(true);
            setAudioOnlyFallback(false);
          } catch {
            // Graceful audio-only fallback when camera is denied/unavailable on mobile
            setCameraEnabled(false);
            setAudioOnlyFallback(true);
          }
          try {
            await room.localParticipant.setMicrophoneEnabled(true);
            setMicEnabled(true);
          } catch {
            setMicEnabled(false);
          }
        }
        refresh();
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not connect to live stream.");
          setConnectionState(ConnectionState.Disconnected);
        }
      }
    })();

    // Backgrounding behavior: pause outbound video on mobile tab hidden to save data/battery
    const handleVisibility = () => {
      if (!roomRef.current || !canPublish) return;
      if (document.visibilityState === "hidden") {
        void roomRef.current.localParticipant.setCameraEnabled(false).catch(() => {});
      } else if (cameraEnabled && !audioOnlyFallback) {
        void roomRef.current.localParticipant.setCameraEnabled(true).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      void disconnect();
    };
    // Intentionally connect once per wsUrl/token/role session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsUrl, token, canPublish]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room || !canPublish) return;
    const next = !micEnabled;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
    syncParticipants(room);
  }, [canPublish, micEnabled, syncParticipants]);

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room || !canPublish) return;
    const next = !cameraEnabled;
    try {
      await room.localParticipant.setCameraEnabled(next);
      setCameraEnabled(next);
      setAudioOnlyFallback(!next);
      syncParticipants(room);
    } catch {
      setCameraEnabled(false);
      setAudioOnlyFallback(true);
    }
  }, [cameraEnabled, canPublish, syncParticipants]);

  const switchCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room || !canPublish) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const localVideo = pub?.track as LocalVideoTrack | undefined;
    if (localVideo && typeof localVideo.restartTrack === "function") {
      await localVideo.restartTrack({ facingMode: nextFacing });
      setFacingMode(nextFacing);
      syncParticipants(room);
    }
  }, [canPublish, facingMode, syncParticipants]);

  const sendReaction = useCallback(async (emoji: LiveReactionEmoji) => {
    const room = roomRef.current;
    const now = Date.now();
    // Throttle ephemeral reactions client-side (max 2 / second)
    if (!room || now - lastReactionSentRef.current < 450) return false;
    lastReactionSentRef.current = now;
    try {
      const encoded = new TextEncoder().encode(JSON.stringify({ emoji }));
      await room.localParticipant.publishData(encoded, {
        reliable: false,
        topic: REACTION_TOPIC,
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    connectionState,
    error,
    micEnabled,
    cameraEnabled,
    audioOnlyFallback,
    facingMode,
    participants,
    toggleMic,
    toggleCamera,
    switchCamera,
    sendReaction,
    disconnect,
  };
}
