"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/api";

export function useHealth() {
  return useQuery({
    queryKey: ["system", "health"],
    queryFn: apiClient.getReadiness,
    refetchInterval: 15_000,
    retry: 1,
  });
}
