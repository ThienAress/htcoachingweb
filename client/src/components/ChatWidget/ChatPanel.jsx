import { lazy, Suspense, useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bot, X, PanelLeftOpen, ArrowUp, Maximize2, Sun, Moon } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import useAiChat from "../../hooks/useAiChat";
import useChatConsent from "../../hooks/useChatConsent";
import useScrollDockHidden from "../../hooks/useScrollDockHidden";
import ChatBubble from "./ChatBubble";
import ChatComposer from "./ChatComposer";
import ChatConsentCard from "./ChatConsentCard";
import ChatCreditBadge from "./ChatCreditBadge";
import { aiCreditsQueryOptions } from "../../queries/aiCredits.queries";
import ChatPanelSidebar from "./ChatPanelSidebar";
import ChatFootnote from "./ChatFootnote";
import ChatPrivacyDialog from "./ChatPrivacyDialog";
import ConversationNavigator from "./ConversationNavigator";
import TdeeFormCard from "./cards/TdeeFormCard";
import { createChatHistoryLoadGate } from "./chatHistoryLoadGate";
import { bindTurnCitationCards } from "./chatCitationBinding";
import {
  buildConversationQuestionItems,
  getConversationMessageKey,
} from "./conversationNavigatorRuntime";
import {
  getChatVisualViewportBounds,
  getAssistantStreamAnnouncement,
  getChatErrorAnnouncementProps,
  getChatQuotaStatusLine,
  getChatScrollBehavior,
  isChatNearBottom,
  isTdeeQuickAction,
  persistChatTheme,
  persistWebSearch,
  resolveInitialChatTheme,
  resolveInitialWebSearch,
  runChatActionWithAutoFollow,
} from "./chatPanelRuntime";
import { submitAiFeedback } from "../../services/ai.service";
import { compressChatImage } from "../../utils/compressChatImage";
import {
  getAiMessageContext,
  getAiPageContext,
  getAiPageSuggestions,
} from "../../config/aiPageContext";
import { getUserErrorMessage } from "../../utils/errorMessages";

// eslint-disable-next-line react-refresh/only-export-components
export function getPageType(pathname) {
  return getAiPageContext(pathname).pageType;
}

const TOOL_LABELS = {
  calculate_tdee: "Đang tính TDEE...",
  search_exercises: "Đang tìm bài tập...",
  suggest_meal: "Đang lên thực đơn...",
  get_trainer_info: "Đang tìm HLV...",
  search_knowledge: "Đang kiểm chứng thông tin...",
};

const QUOTA_STATUS_TONE_CLASSES = {
  normal: "text-gray-500 dark:text-gray-400",
  low: "font-medium text-amber-700 dark:text-amber-300",
  exhausted: "font-semibold text-rose-700 dark:text-rose-300",
};

const AiMemorySettings = lazy(() => import("./AiMemorySettings"));

export default function ChatPanel({ initiallyOpen = false }) {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [sidebarOpen, setSidebarOpen] = useState(
    window.innerWidth >= 768 && Boolean(user),
  );
  const [chatTheme, setChatTheme] = useState(resolveInitialChatTheme);
  const [mobileViewport, setMobileViewport] = useState(null);
  const [input, setInput] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [webSearchEnabled, setWebSearchEnabled] = useState(resolveInitialWebSearch);
  const [memorySettingsOpen, setMemorySettingsOpen] = useState(false);
  const [showTdeeForm, setShowTdeeForm] = useState(false);
  const [streamAnnouncement, setStreamAnnouncement] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  // Câu hỏi khách đã gõ trước khi đồng ý, giữ lại để gửi ngay sau đó.
  const [pendingQuestion, setPendingQuestion] = useState("");
  const agreedHereRef = useRef(false);

  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const consentHeadingRef = useRef(null);
  const pillInputRef = useRef(null);
  const pillRef = useRef(null);
  const messagesEndRef = useRef(null);
  const messagesScrollRef = useRef(null);
  const messagesContentRef = useRef(null);
  const questionTargetRefs = useRef(new Map());
  const historyLoadGateRef = useRef(null);
  const wasOpenRef = useRef(initiallyOpen);
  const shouldFollowMessagesRef = useRef(true);
  const wasLoadingRef = useRef(false);

  if (historyLoadGateRef.current == null) {
    historyLoadGateRef.current = createChatHistoryLoadGate();
  }

  const [pillInput, setPillInput] = useState("");
  const [pillExpanded, setPillExpanded] = useState(false);
  const noAuthPaths = ["/login", "/register", "/login-success"];
  const hidePillPaths = ["/admin", "/trainer"];

  const authenticatedUserId = user?._id || user?.id || null;
  const [agreed, setAgreed] = useChatConsent(authenticatedUserId);
  // Chưa biết đang là tài khoản nào thì chưa gửi gì cho AI.
  const consentGiven = agreed && !authLoading;

  const {
    messages, isLoading, activeTool, error, terminalOutcome, isReconciling,
    quota, conversationId,
    conversations, pendingConversationIds, sendMessage, loadHistory, loadConversations,
    clearHistory, switchConversation, removeConversation, cancelRequest,
    retryLastMessage, editMessage, updateMessageFeedback,
  } = useAiChat({
    persistenceEnabled: Boolean(user),
    webSearchEnabled: Boolean(user) && webSearchEnabled,
    consentGiven,
  });
  const dockHiddenByScroll = useScrollDockHidden({
    disabled: isOpen || pillExpanded,
  });
  const creditsQuery = useQuery(aiCreditsQueryOptions(authenticatedUserId, isOpen));
  // Quota từ SSE là trạng thái mới nhất sau mỗi lượt; khi chưa hỏi gì thì dùng số đọc từ server.
  const creditQuota = quota?.serviceKey === "ai_credits" ? quota : creditsQuery.data?.quota;
  const creditCosts = creditsQuery.data?.costs || null;
  const displayMessages = useMemo(() => bindTurnCitationCards(messages), [messages]);
  const conversationQuestionItems = useMemo(
    () => buildConversationQuestionItems(displayMessages),
    [displayMessages],
  );
  const getQuestionTarget = useCallback(
    (key) => questionTargetRefs.current.get(key) || null,
    [],
  );
  const handleNavigateToQuestion = useCallback((key) => {
    const scrollContainer = messagesScrollRef.current;
    const target = questionTargetRefs.current.get(key);
    if (!scrollContainer || !target) return;

    const containerRect = scrollContainer.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    scrollContainer.scrollTo({
      top: Math.max(
        0,
        scrollContainer.scrollTop + targetRect.top - containerRect.top - 24,
      ),
      behavior: getChatScrollBehavior(window),
    });
  }, []);
  const handleMessagesScroll = useCallback((event) => {
    shouldFollowMessagesRef.current = isChatNearBottom(event.currentTarget);
  }, []);
  const sendFollowingMessage = useCallback(
    (...args) => runChatActionWithAutoFollow(
      shouldFollowMessagesRef,
      sendMessage,
      ...args
    ),
    [sendMessage],
  );
  const retryFollowingMessage = useCallback(
    (...args) => runChatActionWithAutoFollow(
      shouldFollowMessagesRef,
      retryLastMessage,
      ...args
    ),
    [retryLastMessage],
  );
  const buildCurrentContext = useCallback(
    () => getAiMessageContext(location.pathname, document.title),
    [location.pathname],
  );

  useEffect(() => {
    persistChatTheme(chatTheme);
  }, [chatTheme]);

  useEffect(() => {
    persistWebSearch(webSearchEnabled);
  }, [webSearchEnabled]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setSidebarOpen(!mobile && Boolean(authenticatedUserId));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [authenticatedUserId]);

  useEffect(() => {
    if (!isOpen || !isMobile) return;

    const visualViewport = window.visualViewport;
    const syncViewport = () => {
      setMobileViewport(getChatVisualViewportBounds(window));
    };

    syncViewport();
    visualViewport?.addEventListener("resize", syncViewport);
    visualViewport?.addEventListener("scroll", syncViewport);
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      visualViewport?.removeEventListener("resize", syncViewport);
      visualViewport?.removeEventListener("scroll", syncViewport);
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, [isMobile, isOpen]);

  useEffect(() => {
    if (
      !isOpen ||
      !authenticatedUserId ||
      !historyLoadGateRef.current.shouldLoad(authenticatedUserId)
    ) {
      return;
    }
    if (isOpen && user) {
      loadConversations();
      // Luôn tạo cuộc hội thoại mới khi mở chat → hiện suggestions context-aware
      if (messages.length === 0 && !conversationId) loadHistory();
    }
  }, [
    authenticatedUserId,
    conversationId,
    isOpen,
    loadConversations,
    loadHistory,
    messages.length,
    user,
  ]);

  useEffect(() => {
    if (!shouldFollowMessagesRef.current) return;
    messagesEndRef.current?.scrollIntoView({
      behavior: getChatScrollBehavior(window, { streaming: isLoading }),
    });
  }, [messages, activeTool, isLoading]);

  useEffect(() => {
    const announcement = getAssistantStreamAnnouncement({
      isLoading,
      wasLoading: wasLoadingRef.current,
      terminalOutcome,
    });
    wasLoadingRef.current = isLoading;
    setStreamAnnouncement(announcement);
  }, [isLoading, terminalOutcome]);

  // Chưa đồng ý thì tiêu điểm đứng ở tiêu đề, không đứng ở nút, để phím Enter giữ lâu không bấm thay khách.
  const focusEntry = useCallback(() => {
    (inputRef.current || consentHeadingRef.current)?.focus();
  }, []);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(focusEntry, 150);
      return () => clearTimeout(timer);
    }
  }, [consentGiven, focusEntry, isOpen]);

  useEffect(() => {
    if (!isOpen || !consentGiven || !pendingQuestion) return;
    const timer = setTimeout(() => {
      setPendingQuestion("");
      // Đồng ý ở thẻ khác thì câu hỏi thành bản nháp, khách tự bấm gửi.
      if (agreedHereRef.current) sendFollowingMessage(pendingQuestion, buildCurrentContext());
      else setInput((draft) => draft.trim() ? draft : pendingQuestion);
      agreedHereRef.current = false;
    }, 0);
    return () => clearTimeout(timer);
  }, [buildCurrentContext, consentGiven, isOpen, pendingQuestion, sendFollowingMessage]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;

    wasOpenRef.current = false;
    const frame = window.requestAnimationFrame(() => pillRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  useEffect(() => {
    if (!pillExpanded) return;
    const handleOutside = (e) => {
      if (pillRef.current && !pillRef.current.contains(e.target)) {
        setPillExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [pillExpanded]);

  useEffect(() => {
    if (!isOpen) return;

    const body = document.body;
    const root = document.documentElement;
    const scrollY = window.scrollY;
    const previousBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
    };
    const previousRootStyles = {
      overflow: root.style.overflow,
      overscrollBehavior: root.style.overscrollBehavior,
    };

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    root.style.overflow = "hidden";
    root.style.overscrollBehavior = "none";

    const handleKey = (e) => { if (e.key === "Escape") setIsOpen(false); };
    const handleClose = () => setIsOpen(false);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("close-ai-chat", handleClose);
    return () => {
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("close-ai-chat", handleClose);
      Object.assign(body.style, previousBodyStyles);
      Object.assign(root.style, previousRootStyles);
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const handleSend = useCallback(() => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    const context = {
      ...buildCurrentContext(),
      ...(selectedImage && { image: selectedImage }),
    };

    sendFollowingMessage(input.trim(), context);
    setInput("");
    setSelectedImage(null);
  }, [buildCurrentContext, input, selectedImage, isLoading, sendFollowingMessage]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setSelectedImage(await compressChatImage(file));
    } catch (imageError) {
      toast.error(getUserErrorMessage(imageError, "Không xử lý được ảnh. Vui lòng chọn ảnh khác."));
    }
    e.target.value = "";
  };

  const toggleWebSearch = () => {
    setWebSearchEnabled((enabled) => !enabled);
  };

  const handleNewConversation = () => {
    runChatActionWithAutoFollow(shouldFollowMessagesRef, clearHistory);
    setShowTdeeForm(false);
    if (isMobile) setSidebarOpen(false);
    setTimeout(focusEntry, 100);
  };

  const getContextSuggestions = useCallback(
    () => getAiPageSuggestions(location.pathname),
    [location.pathname],
  );

  const handleSuggestion = useCallback((action) => {
    if (isTdeeQuickAction(action)) {
      setShowTdeeForm(true);
      return;
    }
    sendFollowingMessage(action.value, buildCurrentContext());
  }, [buildCurrentContext, sendFollowingMessage]);

  const handleTdeeSubmit = useCallback(({ text, structuredAction }) => {
    setShowTdeeForm(false);
    sendFollowingMessage(text, buildCurrentContext(), { structuredAction });
  }, [buildCurrentContext, sendFollowingMessage]);

  const handleSwitchConversation = async (id) => {
    if (id === conversationId) return;
    await runChatActionWithAutoFollow(
      shouldFollowMessagesRef,
      switchConversation,
      id,
    );
    if (isMobile) setSidebarOpen(false);
  };

  const handleFeedback = useCallback(async (messageId, feedback) => {
    if (!user || !conversationId || !messageId) return;
    await submitAiFeedback(conversationId, messageId, feedback);
    updateMessageFeedback(conversationId, messageId, feedback);
  }, [conversationId, updateMessageFeedback, user]);

  const handleEditMessage = useCallback((messageId, newText) => {
    if (!newText?.trim()) return;
    runChatActionWithAutoFollow(
      shouldFollowMessagesRef,
      editMessage,
      messageId,
      newText,
    );
  }, [editMessage]);

  const handleWithdraw = () => {
    setPrivacyOpen(false);
    setShowTdeeForm(false);
    if (isLoading) cancelRequest();
    setAgreed(false);
  };

  if (noAuthPaths.includes(location.pathname)) return null;
  const showPill = !hidePillPaths.some((p) => location.pathname.startsWith(p));

  const handlePillSend = () => {
    if (!pillInput.trim()) return;
    const text = pillInput.trim();
    setPillInput("");
    setPillExpanded(false);
    setIsOpen(true);
    if (!consentGiven) {
      setPendingQuestion(text);
      return;
    }
    // Câu hỏi mới thay cho câu cũ còn chờ đồng ý.
    setPendingQuestion("");
    setTimeout(() => {
      sendFollowingMessage(text, buildCurrentContext());
    }, 200);
  };

  const toggleTheme = () => {
    setChatTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const quotaStatusLine = getChatQuotaStatusLine(creditQuota);
  const isEmptyChat = messages.length === 0 && !isLoading && !showTdeeForm;

  const renderConsentArea = () => authLoading ? (
    <div
      role="status"
      aria-label="Đang tải"
      className="mx-auto h-36 w-full max-w-3xl animate-pulse rounded-3xl bg-gray-100 motion-reduce:animate-none dark:bg-white/5"
    />
  ) : (
    <ChatConsentCard
      headingRef={consentHeadingRef}
      guest={!user}
      question={pendingQuestion}
      onAgree={() => {
        agreedHereRef.current = Boolean(pendingQuestion);
        setAgreed(true);
      }}
    />
  );

  const renderInputArea = () => (
    <div className="relative w-full max-w-3xl mx-auto flex flex-col gap-2">
      <ChatComposer
        inputRef={inputRef}
        value={input}
        onChange={setInput}
        onSend={handleSend}
        onStop={cancelRequest}
        isLoading={isLoading}
        selectedImage={selectedImage}
        onSelectImage={handleImageUpload}
        onRemoveImage={() => setSelectedImage(null)}
        canAttach={Boolean(user)}
        webSearchEnabled={webSearchEnabled}
        onToggleWebSearch={toggleWebSearch}
        canUseWebSearch={Boolean(user)}
        smartSearchCost={
          creditCosts
            ? creditCosts.chat + creditCosts.smart_search_surcharge
            : null
        }
      />
      {quotaStatusLine && (
        <p
          className={`px-3 text-xs ${QUOTA_STATUS_TONE_CLASSES[quotaStatusLine.tone]}`}
          role="status"
          aria-live="polite"
        >
          {quotaStatusLine.label}
        </p>
      )}
    </div>
  );

  return (
    <div className={chatTheme === 'dark' ? 'dark' : ''}>
      {/* Pill Bar */}
      {showPill && (
        <div
          ref={pillRef}
          role={pillExpanded ? "group" : "button"}
          tabIndex={pillExpanded ? -1 : 0}
          aria-label={pillExpanded ? "Nhập câu hỏi cho HT Assistant" : "Mở ô hỏi HT Assistant"}
          onKeyDown={(event) => {
            if (!pillExpanded && ["Enter", " "].includes(event.key)) {
              event.preventDefault();
              if (isMobile) setIsOpen(true);
              else setPillExpanded(true);
            }
          }}
          onClick={() => {
            if (isMobile) {
              setIsOpen(true);
              return;
            }
            if (!pillExpanded) {
              setPillExpanded(true);
              setTimeout(() => pillInputRef.current?.focus(), 250);
            }
          }}
          className={`pill-bar-wrapper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 focus-within:ring-1 focus-within:ring-emerald-400/60 ${
            isOpen ? "hidden-state" : "visible-state"
          } ${pillExpanded ? "pill-expanded" : "pill-collapsed"} ${
            dockHiddenByScroll ? "dock-scroll-hidden" : ""
          }`}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="relative w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 via-emerald-400 to-cyan-400 flex items-center justify-center shadow-md shadow-emerald-500/10 shrink-0">
              <Bot size={15} className="text-white relative z-10" />
              <span className="absolute inset-0 rounded-full bg-emerald-400/20 blur-[3px]" />
            </div>
            <span className={`pill-collapsed-text text-[13.5px] text-gray-400/70 select-none truncate font-medium tracking-wide ${pillExpanded ? "pill-hide" : ""}`}>
              Hỏi về tập luyện & dinh dưỡng...
            </span>
            <input
              ref={pillInputRef}
              type="text"
              value={pillInput}
              onChange={(e) => setPillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handlePillSend();
                }
              }}
              placeholder="Hỏi bất kỳ điều gì về tập luyện & dinh dưỡng..."
              className={`pill-input-field flex-1 bg-transparent text-[13.5px] text-gray-200 placeholder-gray-400/60 outline-none font-medium tracking-wide min-w-0 ${pillExpanded ? "" : "pill-hide"}`}
              tabIndex={pillExpanded ? 0 : -1}
            />
          </div>
          <div className={`pill-actions flex items-center gap-1.5 shrink-0 ${pillExpanded ? "" : "pill-hide"}`}>
            <button aria-label="Gửi tin nhắn"
              onClick={(e) => { e.stopPropagation(); handlePillSend(); }}
              disabled={!pillInput.trim()}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-[color,background-color,box-shadow] duration-150 motion-reduce:transition-none ${
                pillInput.trim()
                  ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-500/20 hover:from-blue-500 hover:to-cyan-400"
                  : "bg-white/[0.06] text-gray-500 cursor-default"
              }`}
            >
              <ArrowUp size={15} strokeWidth={2.5} />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setIsOpen(true); setPillExpanded(false); }}
              className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/5 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              title="Mở rộng"
            >
              <Maximize2 size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Panel */}
      <div
        ref={panelRef}
        className={`fixed inset-0 z-[60] flex w-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
        style={
          isMobile && mobileViewport
            ? {
                top: `${mobileViewport.top}px`,
                height: `${mobileViewport.height}px`,
                bottom: "auto",
              }
            : undefined
        }
        role="dialog"
        aria-label="HT Assistant"
        aria-modal={isOpen ? "true" : undefined}
        aria-hidden={!isOpen}
        inert={!isOpen}
      >
        {/* Main Background */}
        <div className="flex w-full h-full bg-white dark:bg-[#131314] text-gray-900 dark:text-white transition-colors duration-200 motion-reduce:transition-none overflow-hidden">

          {/* Sidebar */}
          {user && (
            <div
              className={`transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none overflow-hidden shrink-0 absolute md:relative z-20 h-full border-r border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-[#1e1f22] ${
                sidebarOpen ? "w-full md:w-[260px] opacity-100" : "w-0 opacity-0"
              }`}
            >
              <ChatPanelSidebar
                conversations={conversations}
                activeId={conversationId}
                pendingConversationIds={pendingConversationIds}
                onNew={handleNewConversation}
                onSwitch={handleSwitchConversation}
                onDelete={removeConversation}
                onToggle={() => setSidebarOpen(false)}
                onOpenMemory={() => setMemorySettingsOpen(true)}
              />
            </div>
          )}

          {/* Main content */}
          <div className="relative flex flex-col flex-1 min-w-0">
            <p
              className="sr-only"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {streamAnnouncement}
            </p>
            {/* Header Actions */}
            <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex items-center justify-between gap-2">
              <div className="flex justify-start">
                {user && !sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    title="Mở menu"
                    aria-label="Mở menu"
                    className="inline-flex size-11 items-center justify-center rounded-full text-gray-600 dark:text-gray-400 bg-white/80 dark:bg-black/20 hover:bg-gray-100 dark:hover:bg-white/10 backdrop-blur-sm transition-colors pointer-events-auto shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                  >
                    <PanelLeftOpen size={18} />
                  </button>
                )}
              </div>
              <div className="pointer-events-auto flex items-center justify-end gap-2">
                <ChatCreditBadge quota={creditQuota} costs={creditCosts} />
                <button
                  type="button"
                  onClick={toggleTheme}
                  title="Đổi giao diện"
                  aria-label="Đổi giao diện"
                  className="inline-flex size-11 items-center justify-center rounded-full text-gray-600 dark:text-gray-400 bg-white/80 dark:bg-black/20 hover:bg-gray-100 dark:hover:bg-white/10 backdrop-blur-sm transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                >
                  {chatTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Đóng"
                  aria-label="Đóng"
                  className="inline-flex size-11 items-center justify-center rounded-full text-gray-600 dark:text-gray-400 bg-white/80 dark:bg-black/20 hover:bg-gray-100 dark:hover:bg-white/10 backdrop-blur-sm transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Messages area */}
            <div className="flex-1 flex flex-col min-h-0 relative">
              {isEmptyChat ? (
                /* Empty state - Center aligned */
                <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center-safe px-4 pt-20 pb-4 md:px-8">
                  <div className="w-12 h-12 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 via-emerald-400 to-cyan-400 flex items-center justify-center shadow-lg mb-6">
                    <Bot size={24} className="text-white" />
                  </div>
                  <h1 className="text-2xl md:text-3xl font-semibold mb-8 text-center text-balance text-gray-800 dark:text-gray-100">
                    {user?.name
                      ? `Tôi có thể giúp gì cho bạn, ${user.name}?`
                      : "Tôi có thể giúp gì cho bạn?"}
                  </h1>

                  {!user && (
                    <div className="mb-6 flex max-w-xl flex-col items-center justify-center gap-1 text-center text-sm text-gray-600 dark:text-gray-300">
                      <span>Bạn đang dùng chế độ khách với số credit giới hạn.</span>
                      <Link
                        to="/login"
                        onClick={() => setIsOpen(false)}
                        className="min-h-11 rounded-xl px-3 py-2 font-semibold text-emerald-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-emerald-300"
                      >
                        Đăng nhập để lưu lịch sử
                      </Link>
                    </div>
                  )}

                  {/* Centered Input Area */}
                  <div className="w-full mb-8">
                    {consentGiven ? renderInputArea() : renderConsentArea()}
                  </div>

                  {consentGiven && (() => {
                    const actions = getContextSuggestions();
                    return (
                      <div className={`grid grid-cols-2 ${actions.length > 2 ? 'md:grid-cols-4' : 'md:grid-cols-2'} gap-3 w-full max-w-3xl mx-auto`}>
                        {actions.map((a) => (
                          <button
                            key={a.value}
                            onClick={() => handleSuggestion(a)}
                            className="flex flex-col items-start gap-2 p-4 rounded-2xl bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/5 transition-colors duration-150 motion-reduce:transition-none text-left"
                          >
                            <span className="text-2xl">{a.emoji}</span>
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{a.label}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                /* Chat state */
                <>
                  <div
                    ref={messagesScrollRef}
                    onScroll={handleMessagesScroll}
                    className="flex-1 overflow-y-auto px-4 py-6 pt-20 md:px-6"
                  >
                    <div
                      ref={messagesContentRef}
                      className="flex flex-col gap-4 max-w-4xl mx-auto"
                    >
                      {displayMessages.map((msg, i) => {
                        const messageKey = getConversationMessageKey(msg, i);
                        const isLastAssistant =
                          msg.role === "assistant" &&
                          i === displayMessages.length - 1 &&
                          isLoading;
                        return (
                          <div
                            key={messageKey}
                            data-message-id={msg._id || undefined}
                            ref={msg.role === "user" ? (node) => {
                              if (node) questionTargetRefs.current.set(messageKey, node);
                              else questionTargetRefs.current.delete(messageKey);
                            } : undefined}
                          >
                            <ChatBubble
                              message={msg}
                              onRetry={user && consentGiven && !isReconciling ? retryFollowingMessage : undefined}
                              onEdit={user && consentGiven && !isReconciling ? handleEditMessage : undefined}
                              isThinking={isLastAssistant}
                              onFeedback={user ? handleFeedback : undefined}
                              onCardAction={handleTdeeSubmit}
                              cardActionsDisabled={isLoading || !consentGiven}
                              conversationId={conversationId}
                            />
                          </div>
                        );
                      })}

                      {showTdeeForm && (
                        <TdeeFormCard onSubmit={handleTdeeSubmit} />
                      )}

                      {activeTool && (
                        <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                          <div className="flex gap-1">
                            {[0, 1, 2].map((i) => (
                              <span
                                key={i}
                                className="h-1.5 w-1.5 animate-pulse motion-reduce:animate-none rounded-full bg-emerald-500 dark:bg-emerald-400"
                                style={{ animationDelay: `${i * 0.15}s` }}
                              />
                            ))}
                          </div>
                          {TOOL_LABELS[activeTool] || "Đang xử lý..."}
                        </div>
                      )}
                      {error && (
                        <div
                          {...getChatErrorAnnouncementProps()}
                          className="flex items-center justify-between text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl px-4 py-3"
                        >
                          <span>{error}</span>
                          {user && consentGiven && (
                            <button
                              onClick={() => retryFollowingMessage()}
                              disabled={isReconciling}
                              className="px-3 py-1.5 bg-red-100 dark:bg-red-500/20 hover:bg-red-200 dark:hover:bg-red-500/40 rounded-lg transition-colors font-medium flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-wait disabled:opacity-60"
                            >
                              {isReconciling ? "Đang đồng bộ..." : "🔄 Thử lại"}
                            </button>
                          )}
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </div>
                  </div>
                  <ConversationNavigator
                    items={conversationQuestionItems}
                    scrollContainerRef={messagesScrollRef}
                    contentRef={messagesContentRef}
                    getTarget={getQuestionTarget}
                    onNavigate={handleNavigateToQuestion}
                  />

                  {/* Bottom Suggestions + Input Area */}
                  <div
                    className={`shrink-0 px-4 md:px-6 pt-2 bg-gradient-to-t from-white via-white to-transparent dark:from-[#131314] dark:via-[#131314] z-10 ${
                      consentGiven ? "" : "max-h-[65%] overflow-y-auto pb-6"
                    }`}
                  >
                    {/* Persistent suggestions */}
                    {consentGiven && !isLoading && (() => {
                      const actions = getContextSuggestions();
                      if (actions.length === 0) return null;
                      return (
                        <div className="w-full max-w-3xl mx-auto flex flex-wrap justify-center gap-2 mb-3">
                          {actions.map((a) => (
                            <button
                              key={a.value}
                              onClick={() => handleSuggestion(a)}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium bg-white dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 transition-colors shadow-sm"
                            >
                              <span>{a.emoji}</span>
                              <span className="whitespace-nowrap">{a.label}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                    {consentGiven ? renderInputArea() : renderConsentArea()}
                  </div>
                </>
              )}
              {consentGiven && (
                <ChatFootnote onOpenPrivacy={() => setPrivacyOpen(true)}>
                  {!user && !isEmptyChat && (
                    <Link
                      to="/login"
                      onClick={() => setIsOpen(false)}
                      className="font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                    >
                      Đăng nhập để hỏi thêm và lưu lịch sử.
                    </Link>
                  )}
                </ChatFootnote>
              )}
            </div>
          </div>
        </div>
      </div>
      {isOpen && consentGiven && privacyOpen && (
        <ChatPrivacyDialog
          guest={!user}
          onWithdraw={handleWithdraw}
          onClose={() => setPrivacyOpen(false)}
        />
      )}
      {user && memorySettingsOpen && (
        <Suspense fallback={null}>
          <AiMemorySettings onClose={() => setMemorySettingsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
