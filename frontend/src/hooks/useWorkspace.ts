import { useQuery } from "@tanstack/react-query";
import { api, ensureSession } from "../services/api";
import type { Session } from "../types/api";

export const useSession = () => useQuery({
  queryKey: ["session"],
  queryFn: ensureSession,
  staleTime: Infinity,
  retry: false,
});

export const keys = {
  threads: (userId: string) => ["threads", userId] as const,
  memory: (userId: string) => ["memory", userId] as const,
  tickets: (userId: string) => ["tickets", userId] as const,
  documents: (userId: string) => ["documents", userId] as const,
  conversation: (userId: string, threadId: string | null) => ["conversation", userId, threadId] as const,
};

export function useWorkspace(session: Session) {
  const { token, userId } = session;
  return {
    threads: useQuery({ queryKey: keys.threads(userId), queryFn: () => api.threads(token) }),
    memory: useQuery({ queryKey: keys.memory(userId), queryFn: () => api.memory(token) }),
    tickets: useQuery({ queryKey: keys.tickets(userId), queryFn: () => api.tickets(token) }),
    documents: useQuery({ queryKey: keys.documents(userId), queryFn: () => api.documents(token) }),
    health: useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 30000, retry: false }),
  };
}
