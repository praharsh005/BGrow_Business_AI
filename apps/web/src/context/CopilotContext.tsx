import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { api } from "../lib/api";
import type { ChatMessage } from "../lib/types";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

interface CopilotValue {
  open: boolean;
  expanded: boolean;
  messages: ChatMessage[];
  sending: boolean;
  openCopilot: () => void;
  closeCopilot: () => void;
  toggleCopilot: (force?: boolean) => void;
  toggleExpanded: () => void;
  send: (text: string) => Promise<void>;
  clear: () => Promise<void>;
  exportChat: (format?: "txt" | "pdf") => Promise<void>;
}

const CopilotContext = createContext<CopilotValue | null>(null);

const nowLabel = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function CopilotProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!user) {
      setMessages([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const result = await api.get<{ messages: ChatMessage[] }>("/api/v1/copilot/history");
        if (!cancelled) setMessages(result.messages);
      } catch {
        if (!cancelled) setMessages([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const openCopilot = useCallback(() => setOpen(true), []);
  const closeCopilot = useCallback(() => setOpen(false), []);
  const toggleCopilot = useCallback((force?: boolean) => {
    setOpen((current) => (force === undefined ? !current : force));
  }, []);
  const toggleExpanded = useCallback(() => setExpanded((current) => !current), []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || sending) return;
      setSending(true);
      setMessages((current) => [
        ...current,
        { role: "user", content: message, actions: [], created_at: nowLabel() },
      ]);
      try {
        const result = await api.post<{
          reply: string;
          provider: string;
          actions: ChatMessage["actions"];
        }>("/api/v1/copilot/chat", { message });
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: result.reply,
            actions: result.actions || [],
            created_at: nowLabel(),
          },
        ]);
      } catch (caught) {
        const detail = caught instanceof Error ? caught.message : "The copilot is unavailable.";
        toast(detail, "alert-triangle");
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: `I could not reach the advisory engine: ${detail}\n\nPlease retry in a moment.`,
            actions: [],
            created_at: nowLabel(),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [sending, toast]
  );

  const clear = useCallback(async () => {
    const result = await api.delete<{ cleared: boolean }>("/api/v1/copilot/history");
    if (result.cleared) {
      const history = await api.get<{ messages: ChatMessage[] }>("/api/v1/copilot/history");
      setMessages(history.messages);
      toast("Copilot chat reset", "rotate-ccw");
    }
  }, [toast]);

  const exportChat = useCallback(
    async (format: "txt" | "pdf" = "txt") => {
      await api.download(`/api/v1/copilot/export?format=${format}`);
      toast(`Exported AI transcript (.${format})`, "download");
    },
    [toast]
  );

  const value = useMemo(
    () => ({
      open,
      expanded,
      messages,
      sending,
      openCopilot,
      closeCopilot,
      toggleCopilot,
      toggleExpanded,
      send,
      clear,
      exportChat,
    }),
    [
      open,
      expanded,
      messages,
      sending,
      openCopilot,
      closeCopilot,
      toggleCopilot,
      toggleExpanded,
      send,
      clear,
      exportChat,
    ]
  );

  return <CopilotContext.Provider value={value}>{children}</CopilotContext.Provider>;
}

export function useCopilot(): CopilotValue {
  const context = useContext(CopilotContext);
  if (!context) throw new Error("useCopilot must be used inside CopilotProvider");
  return context;
}
