import type { AssistantConversation, AssistantEvent, AssistantFeedback, AssistantRequest } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { readChoice, saveChoice } from "./choices";

type Messages = AssistantConversation["messages"];
type Retry = { input: AssistantRequest; previous: Messages };
const question = (text: string) => ({ role: "user" as const, text, card: null });

function appendText(messages: Messages, text: string): Messages {
  const last = messages.at(-1);
  if (last?.role === "assistant" && !last.card) {
    return [...messages.slice(0, -1), { ...last, text: last.text + text }];
  }
  return [...messages, { role: "assistant", text, card: null }];
}

export function useAssistant(initial?: AssistantConversation) {
  const { session, profile } = useMember();
  const [messages, setMessages] = useState<Messages>(initial?.messages ?? []);
  const [conversationId, setConversationId] = useState(initial?.id);
  const [remaining, setRemaining] = useState<number>();
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState(() => !readChoice("searchOff", profile.id));
  const [consent, setConsent] = useState(() => readChoice("agreed", profile.id));
  const [busy, setBusy] = useState(false);
  const [tool, setTool] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<Retry>();
  const [stopped, setStopped] = useState(false);
  const [rating, setRating] = useState("");
  const [rateError, setRateError] = useState("");
  const ratePending = useRef(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setTool(false);
    setStopped(true);
  }

  async function rate(messageId: string, feedback: AssistantFeedback) {
    if (!conversationId || active.current || ratePending.current) return;
    ratePending.current = true;
    setRating(messageId);
    setRateError("");
    try {
      const saved = await session.assistant.rate(conversationId, messageId, feedback);
      setMessages(items => items.map(item => item.messageId === messageId ? { ...item, feedback: saved.feedback } : item));
    } catch {
      setRateError(messageId);
    } finally {
      ratePending.current = false;
      setRating("");
    }
  }

  async function send(attempt?: Retry) {
    if (active.current || ratePending.current || !consent || !(attempt || draft.trim())) return;
    const controller = new AbortController();
    active.current = controller;
    const current = () => active.current === controller;
    const input: AssistantRequest = attempt?.input ?? {
      requestId: randomUUID(), conversationId, message: draft.trim(),
      webSearch: search, providerDataUseAccepted: true,
    };
    const previous = attempt?.previous ?? messages.slice(-39);
    setBusy(true);
    setError("");
    setStopped(false);
    setRetry(undefined);
    setDraft("");
    setMessages([...previous, question(input.message)]);
    function receive(event: AssistantEvent) {
      if (!current()) return;
      switch (event.type) {
        case "quota": setRemaining(event.remaining); break;
        case "conversation": setConversationId(event.conversationId); break;
        case "tool_start": setTool(true); break;
        case "tool_result": setTool(false); break;
        case "text": setMessages(items => appendText(items, event.content)); break;
        case "ui_card": setMessages(items => [...items, { role: "assistant", text: "", card: event.card }]); break;
      }
    }
    try {
      const end = await session.assistant.send(input, controller.signal, receive);
      if (!current()) return;
      setConversationId(end.conversationId);
      if (end.type === "error") {
        setError(end.retryable ? "Phản hồi chưa hoàn tất. Bạn có thể gửi lại."
          : "Chưa rõ kết quả. Hãy kiểm tra lịch sử trước khi gửi tin khác.");
        if (end.retryable) {
          setRetry({ previous, input: { ...input, conversationId: end.conversationId } });
        }
      } else if (end.duplicate) {
        // Máy chủ đã nhận yêu cầu trước khi mất kết nối. Chỉ đọc lại kết quả đã lưu.
        const saved = await session.assistant.detail(end.conversationId);
        if (current()) {
          setMessages(saved.messages);
          if (saved.messages.at(-1)?.role === "user") {
            setError("Tin nhắn đã được nhận. Hãy mở lại lịch sử sau ít phút để xem phản hồi.");
          }
        }
      } else if (end.messageId) {
        setMessages(items => items.map((item, index) => index === items.length - 1 && item.role === "assistant"
          ? { ...item, messageId: end.messageId } : item));
      }
    } catch (failure) {
      if (!current()) return;
      setError(userMessage(failure, "Chưa gửi được tin nhắn. Vui lòng thử lại."));
      if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500) {
        setMessages(previous);
        setDraft(input.message);
      } else {
        setRetry({ previous, input });
      }
    } finally {
      if (current()) {
        active.current = null;
        setBusy(false);
        setTool(false);
      }
    }
  }

  function agree() {
    saveChoice("agreed", profile.id, true);
    setConsent(true);
  }

  function changeSearch(on: boolean) {
    saveChoice("searchOff", profile.id, !on);
    setSearch(on);
  }

  function changeDraft(value: string) {
    setDraft(value);
    setError("");
    setRetry(undefined);
    setStopped(false);
  }

  return {
    messages, remaining, draft, changeDraft, consent, agree, search, changeSearch,
    busy, tool, error, retry, stopped, send, stop, rate, rating, rateError,
  };
}
