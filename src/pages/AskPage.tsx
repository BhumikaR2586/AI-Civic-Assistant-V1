import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { AskResponse, ChatTurn, Language, ServiceInfo, Topic } from "../api/types";
import { useTranslation } from "@/i18n/useTranslation";
import { ChatMarkdown } from "@/components/ChatMarkdown";
import {
  JURISDICTION_LABEL,
  ServiceGuideCard,
  ServiceGuideModal,
} from "@/components/ServiceGuideDetail";
import { Button } from "@/components/ui/Button";
import {
  ArrowRightIcon,
  BuildingIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  MapPinIcon,
  RefreshIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  XIcon,
} from "@/components/icons";

const en = {
  title: "Civic & Document AI Assistant",
  subtitle: "Ask about Aadhaar, PAN, Passport, Voter ID, certificates, or civic issues in English, Hindi, or Marathi.",
  placeholder: "Ask a question or follow up… (e.g. What are the fees for PAN?)",
  ask: "Send",
  searching: "Searching official guides…",
  streaming: "Replying…",
  newChat: "New chat",
  steps: "Steps to follow",
  services: "Official Guide Reference",
  open: "Open official page",
  portal: "Official portal",
  showGuide: "Full guide",
  hideGuide: "Hide guide",
  activeContext: "Active Topic",
  viewGuideModal: "View full guide",
  copy: "Copy",
  copied: "Copied",
  verified: "Verified",
  unverified: "Not yet verified",
  channel: "Official BMC channel",
  language: "Language",
  prepareComplaint: "Report & Pin on Map",
  starterHeading: "Popular questions to try",
  welcomeTitle: "How can I help you today?",
  welcomeBody: "Answers are grounded on verified Indian government, Maharashtra, and Mumbai BMC service guides.",
  simplifiedNotice: "Simplified answer (rule-based fallback used because AI model was unavailable).",
  sourcesLabel: "Verified sources",
  sectionLabel: "Section",
  checkedOnLabel: "Checked",
};
type Labels = typeof en;

const LABELS: Record<Language, Labels> = {
  en,
  mr: {
    ...en,
    title: "नागरी आणि कागदपत्र सहाय्यक",
    subtitle: "आधार, पॅन, पासपोर्ट, मतदार ओळखपत्र, दाखले किंवा नागरी समस्यांबद्दल विचारा.",
    placeholder: "तुमचा प्रश्न किंवा पुढील प्रश्न विचारा… (उदा. पॅन कार्डचे शुल्क किती?)",
    ask: "पाठवा",
    searching: "अधिकृत मार्गदर्शक तपासत आहे…",
    streaming: "उत्तर देत आहे…",
    newChat: "नवीन संवाद",
    steps: "पुढील पायऱ्या",
    services: "अधिकृत मार्गदर्शक संदर्भ",
    open: "अधिकृत पान उघडा",
    portal: "अधिकृत पोर्टल",
    showGuide: "संपूर्ण मार्गदर्शक",
    hideGuide: "लपवा",
    activeContext: "विषय",
    viewGuideModal: "पूर्ण मार्गदर्शक पहा",
    copy: "कॉपी",
    copied: "कॉपी केले",
    verified: "तपासलेले",
    unverified: "अजून तपासलेले नाही",
    channel: "अधिकृत BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "तक्रार नोंदवा व नकाशावर पिन करा",
    starterHeading: "लोकप्रिय प्रश्न",
    welcomeTitle: "मी तुम्हाला आज कशी मदत करू शकतो?",
    welcomeBody: "उत्तरे भारत सरकार, महाराष्ट्र आणि मुंबई BMC च्या अधिकृत मार्गदर्शकांवर आधारित आहेत.",
    simplifiedNotice: "सोपे उत्तर (AI उपलब्ध नसल्यामुळे नियम-आधारित प्रणालीद्वारे उत्तर दिले आहे).",
    sourcesLabel: "तपासलेले स्रोत",
    sectionLabel: "विभाग",
    checkedOnLabel: "तपासले",
  },
  hi: {
    ...en,
    title: "नागरिक और दस्तावेज़ AI सहायक",
    subtitle: "आधार, पैन, पासपोर्ट, वोटर आईडी, प्रमाणपत्र या नागरिक समस्याओं के बारे में पूछें।",
    placeholder: "अपना प्रश्न पूछें… (जैसे: पैन कार्ड की फीस कितनी है?)",
    ask: "भेजें",
    searching: "आधिकारिक गाइड खोज रहे हैं…",
    streaming: "जवाब लिख रहे हैं…",
    newChat: "नया चैट",
    steps: "आगे के चरण",
    services: "आधिकारिक गाइड संदर्भ",
    open: "आधिकारिक पेज खोलें",
    portal: "आधिकारिक पोर्टल",
    showGuide: "पूरी गाइड देखें",
    hideGuide: "छिपाएँ",
    activeContext: "विषय",
    viewGuideModal: "पूरी गाइड खोलें",
    copy: "कॉपी",
    copied: "कॉपी हुआ",
    verified: "जाँचा गया",
    unverified: "अभी जाँचा नहीं गया",
    channel: "आधिकारिक BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "शिकायत दर्ज करें और मैप पर पिन करें",
    starterHeading: "लोकप्रिय प्रश्न",
    welcomeTitle: "आज मैं आपकी क्या मदद कर सकता हूँ?",
    welcomeBody: "सभी उत्तर भारत सरकार, महाराष्ट्र और मुंबई BMC की आधिकारिक गाइड पर आधारित हैं।",
    simplifiedNotice: "सरल उत्तर (AI उपलब्ध न होने के कारण नियम-आधारित प्रणाली से उत्तर दिया गया)।",
    sourcesLabel: "सत्यापित स्रोत",
    sectionLabel: "अनुभाग",
    checkedOnLabel: "जाँचा गया",
  },
};

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", mr: "मराठी", hi: "हिन्दी" };
const isSafeUrl = (u: string) => /^https:\/\//i.test(u);
const STORAGE_KEY = "mca.ask_chat_v1";
const FEATURED_STARTER_TOPIC_IDS = [
  "aadhaar_card",
  "pan_card",
  "passport",
  "revenue_certificates",
  "birth_death_certificates",
  "roads_potholes",
];

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AskResponse;
  feedback?: "up" | "down";
}

export function AskPage() {
  const { language: lang, setLanguage: setLang } = useTranslation();
  const navState = useLocation().state as { initialQuestion?: string } | null;
  const navigate = useNavigate();

  const [sessionId, setSessionId] = useState<string | undefined>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as { sessionId?: string }).sessionId;
    } catch { /* noop */ }
    return undefined;
  });
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return (JSON.parse(raw) as { messages?: ChatMessageItem[] }).messages ?? [];
    } catch { /* noop */ }
    return [];
  });
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [expandedGuides, setExpandedGuides] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modalService, setModalService] = useState<ServiceInfo | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const consumedNavRef = useRef(false);

  const L = LABELS[lang];

  useEffect(() => {
    api.topics(lang).then((r) => setTopics(r.topics)).catch(() => setTopics([]));
  }, [lang]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, messages }));
    } catch { /* noop */ }
  }, [sessionId, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const activeService = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const svcs = messages[i].response?.services;
      if (svcs && svcs.length > 0) return svcs[0];
    }
    return null;
  }, [messages]);

  const starterItems = useMemo(() => {
    const byId = new Map(topics.map((tp) => [tp.id, tp]));
    const picked: Topic[] = [];
    for (const id of FEATURED_STARTER_TOPIC_IDS) {
      const tp = byId.get(id);
      if (tp && tp.example_questions.length > 0) picked.push(tp);
    }
    for (const tp of topics) {
      if (picked.length >= 6) break;
      if (!picked.includes(tp) && tp.example_questions.length > 0) {
        picked.push(tp);
      }
    }
    return picked.slice(0, 6).map((tp) => ({
      topicId: tp.id,
      topicName: tp.name,
      question: tp.example_questions[0],
    }));
  }, [topics]);

  async function submit(q: string) {
    const text = q.trim();
    if (!text || loading) return;

    const userMsg: ChatMessageItem = { id: `u-${Date.now()}`, role: "user", text };
    const assistantId = `a-${Date.now() + 1}`;
    const historyTurns: ChatTurn[] = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", text: "" },
    ]);
    setQuestion("");
    setLoading(true);
    setError(null);

    try {
      const res = await api.askStream(
        {
          question: text,
          language: lang,
          session_id: sessionId,
          history: historyTurns,
        },
        (delta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: m.text + delta } : m,
            ),
          );
        },
      );
      if (res.session_id) setSessionId(res.session_id);

      const shouldAutoExpand = (res.guide_display ?? "full") === "full";
      if (shouldAutoExpand && res.services.length > 0) {
        setExpandedGuides((prev) => {
          const next = { ...prev };
          for (const svc of res.services) {
            next[`${assistantId}:${svc.id}`] = true;
          }
          return next;
        });
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, text: res.answer ?? m.text, response: res }
            : m,
        ),
      );
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
      setError(
        e instanceof ApiError && e.code === "network_error"
          ? "Cannot reach the server. Is the backend running?"
          : e instanceof ApiError
            ? e.message
            : "Something went wrong.",
      );
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  useEffect(() => {
    if (navState?.initialQuestion && !consumedNavRef.current) {
      consumedNavRef.current = true;
      void submit(navState.initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navState?.initialQuestion]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit(question);
  }

  function resetChat() {
    setMessages([]);
    setSessionId(undefined);
    setExpandedGuides({});
    setError(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch { /* noop */ }
    inputRef.current?.focus();
  }

  async function sendFeedback(msgId: string, rating: "up" | "down") {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, feedback: rating } : m)),
    );
    try {
      await api.feedback({ rating, comment: `chat:${msgId}` });
    } catch { /* non-blocking */ }
  }

  async function copyAnswer(msgId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => {
        setCopiedId((cur) => (cur === msgId ? null : cur));
      }, 1800);
    } catch { /* noop */ }
  }

  function toggleGuide(msgId: string, serviceId: string) {
    const key = `${msgId}:${serviceId}`;
    setExpandedGuides((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      {/* Workspace Header */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-card sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary-600 to-primary-800 text-white shadow-sm">
              <SparklesIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">{L.title}</h1>
                <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 sm:inline-flex">
                  <ShieldCheckIcon className="h-3 w-3" />
                  <span>Verified RAG</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 sm:text-sm">{L.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label={L.language}
              value={lang}
              onChange={(e) => setLang(e.target.value as Language)}
              className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:border-primary-500 focus:outline-none sm:text-sm"
            >
              {(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_NAMES[code]}
                </option>
              ))}
            </select>
            {messages.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<RefreshIcon className="h-3.5 w-3.5" />}
                onClick={resetChat}
              >
                {L.newChat}
              </Button>
            )}
          </div>
        </div>

        {messages.length > 0 && activeService && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200/80 bg-primary-50/70 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <FileTextIcon className="h-3.5 w-3.5 text-primary-700" />
              <span className="font-semibold uppercase tracking-wide text-primary-800">
                {L.activeContext}:
              </span>
              <span className="font-semibold text-slate-900">{activeService.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setModalService(activeService)}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-primary-700 shadow-sm ring-1 ring-primary-200 transition hover:bg-primary-50"
            >
              <span>{L.viewGuideModal}</span>
              <ExternalLinkIcon className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Empty Welcome & Starter Questions */}
      {messages.length === 0 && (
        <div className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-card sm:p-7">
          <div className="mx-auto max-w-lg space-y-2 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary-50 text-primary-700 ring-1 ring-primary-100">
              <SparklesIcon className="h-6 w-6" />
            </span>
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              {L.welcomeTitle}
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              {L.welcomeBody}
            </p>
          </div>

          {starterItems.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {L.starterHeading}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2" aria-label="Example questions">
                {starterItems.map((item) => (
                  <button
                    key={`${item.topicId}:${item.question}`}
                    type="button"
                    disabled={loading}
                    onClick={() => void submit(item.question)}
                    className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/60 px-4 py-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/50 hover:shadow-sm"
                  >
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700 ring-1 ring-slate-200/80">
                        {item.topicName}
                      </span>
                      <p className="text-xs font-medium text-slate-800 group-hover:text-slate-950 sm:text-sm">
                        {item.question}
                      </p>
                    </div>
                    <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Conversation Thread */}
      {messages.length > 0 && (
        <div className="space-y-4">
          {messages.map((m, idx) => {
            if (m.role === "user") {
              return (
                <div key={m.id} className="animate-fade-in flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-br from-primary-600 to-primary-700 px-4 py-3 text-sm leading-relaxed text-white shadow-sm sm:max-w-[75%]">
                    {m.text}
                  </div>
                </div>
              );
            }

            const res = m.response;
            const isLast = idx === messages.length - 1;
            const isStreamingThis = loading && isLast && !res;
            const isWaitingFirstToken = isStreamingThis && m.text.length === 0;
            const guideDisplay = res?.guide_display ?? "full";
            const showGuidesSection = res && res.services.length > 0 && guideDisplay !== "none";

            return (
              <div key={m.id} className="animate-fade-in flex items-start gap-2.5 sm:gap-3">
                <span
                  aria-hidden="true"
                  className="mt-1 hidden h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-primary-200/80 sm:grid"
                >
                  <SparklesIcon className="h-4 w-4" />
                </span>

                <div className="min-w-0 flex-1 space-y-3 rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-4 shadow-card sm:p-5">
                  {res?.is_mock && (
                    <span className="inline-block rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      Demo data
                    </span>
                  )}

                  {isWaitingFirstToken ? (
                    <div className="flex items-center gap-2.5 py-1 text-sm text-slate-500">
                      <span className="flex gap-1" aria-hidden="true">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500 [animation-delay:-0.2s]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500 [animation-delay:-0.1s]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500" />
                      </span>
                      <span className="text-xs font-medium">{L.searching}</span>
                    </div>
                  ) : (
                    <ChatMarkdown text={m.text} streaming={isStreamingThis} />
                  )}

                  {res?.is_simplified && res.intent !== "complaint" && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                      {L.simplifiedNotice}
                    </p>
                  )}

                  {res?.verification_note && (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      {res.verification_note}
                    </p>
                  )}

                  {res?.sources && res.sources.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{L.sourcesLabel}</span>
                      </p>
                      <div className="space-y-1">
                        {res.sources.map((src) => (
                          <div
                            key={`${src.url}:${src.section ?? ""}`}
                            className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
                          >
                            {isSafeUrl(src.url) ? (
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-900"
                              >
                                <span>{src.title}</span>
                                <ExternalLinkIcon className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="font-medium text-slate-800">{src.title}</span>
                            )}
                            {src.section && (
                              <span className="text-slate-500">
                                · {L.sectionLabel}: <span className="text-slate-700">{src.section}</span>
                              </span>
                            )}
                            {src.retrieved_at && (
                              <span className="text-slate-400">
                                · {L.checkedOnLabel}: {src.retrieved_at.slice(0, 10)}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {showGuidesSection && (
                    <div className="space-y-2 pt-1">
                      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {L.services}
                      </h2>
                      {res.services.map((s) => {
                        const key = `${m.id}:${s.id}`;
                        const isExpanded = expandedGuides[key] ?? guideDisplay === "full";
                        const j = JURISDICTION_LABEL[s.jurisdiction];

                        return (
                          <div key={s.id} className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-900">{s.name}</span>
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${j.cls}`}>
                                  {j.label}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    s.verified
                                      ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                                      : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                  }`}
                                >
                                  {s.verified ? L.verified : L.unverified}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {isSafeUrl(s.official_url) && (
                                  <a
                                    href={s.official_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline"
                                  >
                                    <span>{L.portal}</span>
                                    <ExternalLinkIcon className="h-3 w-3" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleGuide(m.id, s.id)}
                                  aria-expanded={isExpanded}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 shadow-sm transition hover:border-primary-300 hover:text-primary-800"
                                >
                                  <span>{isExpanded ? L.hideGuide : L.showGuide}</span>
                                  {isExpanded ? (
                                    <ChevronUpIcon className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDownIcon className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <ServiceGuideCard service={s} compact={res.services.length > 1} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {res && res.steps.length > 0 && res.services.length === 0 && (
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {L.steps}
                      </h2>
                      <ol className="mt-2 space-y-1.5 text-sm text-slate-700">
                        {res.steps.map((s, i) => (
                          <li key={s} className="flex items-start gap-2">
                            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-800">
                              {i + 1}
                            </span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {res?.intent === "complaint" && (
                    <div className="rounded-xl border border-primary-200 bg-primary-50/60 p-3.5">
                      <Button
                        type="button"
                        size="sm"
                        leftIcon={<MapPinIcon className="h-4 w-4" />}
                        rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
                        onClick={() => {
                          const prevUser = messages
                            .slice(0, idx)
                            .reverse()
                            .find((x) => x.role === "user");
                          navigate("/complaints", {
                            state: { description: prevUser?.text ?? "", language: lang, mode: "raise" },
                          });
                        }}
                      >
                        {L.prepareComplaint}
                      </Button>
                    </div>
                  )}

                  {res?.official_channel && (
                    <div className="rounded-xl border border-primary-100 bg-primary-50/70 p-3.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <BuildingIcon className="h-4 w-4 text-primary-700" />
                        <h2 className="font-semibold text-primary-950">{L.channel}</h2>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            res.official_channel.verified
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {res.official_channel.verified ? L.verified : L.unverified}
                        </span>
                      </div>
                      <p className="mt-1 font-medium text-slate-900">{res.official_channel.name}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                        {res.official_channel.instructions}
                      </p>
                      {res.official_channel.url && isSafeUrl(res.official_channel.url) && (
                        <a
                          href={res.official_channel.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline"
                        >
                          <span>{L.open}</span>
                          <ExternalLinkIcon className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {res?.follow_up_suggestions && res.follow_up_suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {res.follow_up_suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          disabled={loading}
                          onClick={() => void submit(sug)}
                          className="inline-flex items-center gap-1 rounded-full border border-primary-200 bg-primary-50/70 px-3 py-1.5 text-xs font-medium text-primary-900 transition hover:border-primary-300 hover:bg-primary-100 disabled:opacity-50"
                        >
                          <span>{sug}</span>
                          <ArrowRightIcon className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  {res && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      <span className="max-w-xl">{res.disclaimer}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void copyAnswer(m.id, m.text)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          {copiedId === m.id ? (
                            <>
                              <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                              <span className="text-emerald-700">{L.copied}</span>
                            </>
                          ) : (
                            <>
                              <CopyIcon className="h-3.5 w-3.5" />
                              <span>{L.copy}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendFeedback(m.id, "up")}
                          aria-label="Helpful"
                          className={`grid h-7 w-7 place-items-center rounded-lg transition hover:bg-slate-100 ${
                            m.feedback === "up" ? "bg-emerald-100 text-emerald-700" : "text-slate-500"
                          }`}
                        >
                          <ThumbsUpIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendFeedback(m.id, "down")}
                          aria-label="Not helpful"
                          className={`grid h-7 w-7 place-items-center rounded-lg transition hover:bg-slate-100 ${
                            m.feedback === "down" ? "bg-red-100 text-red-700" : "text-slate-500"
                          }`}
                        >
                          <ThumbsDownIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Pinned Composer Bar */}
      <form
        onSubmit={onSubmit}
        className="sticky bottom-16 z-20 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-2 shadow-float backdrop-blur-md md:bottom-4"
      >
        <input
          ref={inputRef}
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={1000}
          placeholder={loading ? L.streaming : L.placeholder}
          className="h-11 flex-1 rounded-xl bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {question && !loading && (
          <button
            type="button"
            onClick={() => setQuestion("")}
            aria-label="Clear input"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XIcon className="h-4 w-4" />
          </button>
        )}
        <Button
          type="submit"
          size="sm"
          loading={loading}
          disabled={!question.trim()}
          rightIcon={!loading ? <SendIcon className="h-3.5 w-3.5" /> : undefined}
        >
          {L.ask}
        </Button>
      </form>

      {modalService && (
        <ServiceGuideModal service={modalService} onClose={() => setModalService(null)} />
      )}
    </div>
  );
}
