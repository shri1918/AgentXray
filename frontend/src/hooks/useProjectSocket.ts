"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { apiClient, getWsBaseUrl } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import type { TelemetryEvent } from "@/types/api";

export type SocketStatus = "disconnected" | "connecting" | "connected";

export function useProjectSocket(projectId: string | null) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SocketStatus>("disconnected");
  const [recentEvents, setRecentEvents] = useState<TelemetryEvent[]>([]);
  const lastEventTimeRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!projectId || !accessToken) {
      setStatus("disconnected");
      return;
    }

    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;

    const connect = () => {
      if (cancelled) return;
      setStatus("connecting");
      const url = `${getWsBaseUrl()}/ws/projects/${projectId}?token=${encodeURIComponent(accessToken)}`;
      ws = new WebSocket(url);

      ws.onopen = async () => {
        if (cancelled) return;
        attempts = 0;
        setStatus("connected");
        // Recover missed events since last seen timestamp via HTTP API
        if (lastEventTimeRef.current) {
          try {
            const missed = await apiClient.recoverEvents(
              projectId,
              lastEventTimeRef.current,
            );
            if (missed.length > 0 && !cancelled) {
              lastEventTimeRef.current = missed[missed.length - 1].timestamp;
              setRecentEvents((prev) => [...missed.reverse(), ...prev].slice(0, 50));
              queryClient.invalidateQueries({ queryKey: ["traces", projectId] });
              queryClient.invalidateQueries({ queryKey: ["analytics"] });
            }
          } catch {
            // Non-fatal recovery failure
          }
        }
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 25_000);
      };

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as {
            type: string;
            data?: TelemetryEvent & { event_id?: string };
          };
          if (parsed.type === "telemetry_event" && parsed.data) {
            lastEventTimeRef.current = parsed.data.timestamp;
            setRecentEvents((prev) => [parsed.data!, ...prev].slice(0, 50));
            queryClient.invalidateQueries({ queryKey: ["traces", projectId] });
            queryClient.invalidateQueries({
              queryKey: ["trace", projectId, parsed.data.trace_id],
            });
            queryClient.invalidateQueries({ queryKey: ["analytics"] });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        if (cancelled) return;
        setStatus("disconnected");
        const delayMs = Math.min(15_000, 1000 * Math.pow(2, attempts));
        attempts += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [projectId, accessToken, queryClient]);

  return { status, recentEvents };
}
