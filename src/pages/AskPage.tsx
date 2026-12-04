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

const en = {
  title: "Civic & Document AI Assistant",
  subtitle: "Ask about Aadhaar, PAN, Passport, Voter ID, certificates, or civic issues in English, Hindi, or Marathi.",
  placeholder: "Ask a question or follow up… (e.g. What are the fees for PAN?)",
  ask: "Send",
  searching: "Thinking…",
  streaming: "Replying…",
  newChat: "New chat",
  steps: "Steps to follow",
  services: "Official Guide Reference",
  open: "Open official page",
  portal: "Official portal ↗",
  showGuide: "Full guide",
  hideGuide: "Hide guide",
  activeContext: "Topic",
  viewGuideModal: "View full guide",
  copy: "Copy",
  copied: "Copied ✓",
  verified: "Verified",
  unverified: "Not yet verified",
  channel: "Official BMC channel",
  language: "Language",
  prepareComplaint: "Report & Pin on Map →",
  starterHeading: "Popular questions to try",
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
    searching: "विचार करत आहे…",
    streaming: "उत्तर देत आहे…",
    newChat: "नवीन संवाद",
    steps: "पुढील पायऱ्या",
    services: "अधिकृत मार्गदर्शक संदर्भ",
    open: "अधिकृत पान उघडा",
    portal: "अधिकृत पोर्टल ↗",
    showGuide: "संपूर्ण मार्गदर्शक",
    hideGuide: "लपवा",
    activeContext: "विषय",
    viewGuideModal: "पूर्ण मार्गदर्शक पहा",
    copy: "कॉपी",
    copied: "कॉपी केले ✓",
    verified: "तपासलेले",
    unverified: "अजून तपासलेले नाही",
    channel: "अधिकृत BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "तक्रार नोंदवा व नकाशावर पिन करा →",
    starterHeading: "लोकप्रिय प्रश्न",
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
    searching: "सोच रहे हैं…",
    streaming: "जवाब लिख रहे हैं…",
    newChat: "नया चैट",
    steps: "आगे के चरण",
    services: "आधिकारिक गाइड संदर्भ",
    open: "आधिकारिक पेज खोलें",
    portal: "आधिकारिक पोर्टल ↗",
    showGuide: "पूरी गाइड देखें",
    hideGuide: "छिपाएँ",
    activeContext: "विषय",
    viewGuideModal: "पूरी गाइड खोलें",
    copy: "कॉपी",
    copied: "कॉपी हुआ ✓",
    verified: "जाँचा गया",
    unverified: "अभी जाँचा नहीं गया",
    channel: "आधिकारिक BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "शिकायत दर्ज करें और मैप पर पिन करें →",
    starterHeading: "लोकप्रिय प्रश्न",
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{L.title}</h1>
          <p className="text-sm text-slate-600">{L.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label={L.language}
            value={lang}
            onChange={(e) => setLang(e.target.value as Language)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
          >
            {(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
          {messages.length > 0 && (
            <Button type="button" variant="secondary" size="sm" onClick={resetChat}>
              {L.newChat}
            </Button>
          )}
        </div>
      </div>

      {messages.length > 0 && activeService && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200 bg-primary-50/70 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold uppercase tracking-wide text-primary-800">
              {L.activeContext}:
            </span>
            <span className="font-medium text-slate-900">{activeService.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setModalService(activeService)}
            className="rounded-lg bg-white px-2.5 py-1 font-semibold text-primary-700 shadow-sm ring-1 ring-primary-200 transition hover:bg-primary-50"
          >
            {L.viewGuideModal} ↗
          </button>
        </div>
      )}

      {messages.length === 0 && starterItems.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {L.starterHeading}
          </p>

          <div className="grid gap-2 sm:grid-cols-2" aria-label="Example questions">
            {starterItems.map((item) => (
              <button
                key={`${item.topicId}:${item.question}`}
                type="button"
                disabled={loading}
                onClick={() => void submit(item.question)}
                className="group flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-primary-300 hover:bg-primary-50/60"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide text-primary-700">
                  {item.topicName}
                </span>
                <span className="text-xs font-medium text-slate-800 group-hover:text-slate-950">
                  {item.question}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        {messages.map((m, idx) => {
          if (m.role === "user") {
            return (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary-600 px-4 py-2.5 text-sm text-white shadow-sm">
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
            <div key={m.id} className="flex justify-start">
              <div className="w-full space-y-3 rounded-2xl rounded-bl-sm border border-slate-200 bg-white p-4 shadow-sm">
                {res?.is_mock && (
                  <span className="inline-block rounded bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                    Demo data
                  </span>
                )}

                {isWaitingFirstToken ? (
                  <div className="flex items-center gap-2 py-1 text-sm text-slate-500">
                    <span className="flex gap-1" aria-hidden="true">
                      <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500 [animation-delay:-0.2s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500 [animation-delay:-0.1s]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-primary-500" />
                    </span>
                    <span>{L.searching}</span>
                  </div>
                ) : (
                  <ChatMarkdown text={m.text} streaming={isStreamingThis} />
                )}

                {res?.is_simplified && res.intent !== "complaint" && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                    {L.simplifiedNotice}
                  </p>
                )}

                {res?.verification_note && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                    {res.verification_note}
                  </p>
                )}

                {res?.sources && res.sources.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {L.sourcesLabel}
                    </p>
                    {res.sources.map((src) => (
                      <div key={`${src.url}:${src.section ?? ""}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {isSafeUrl(src.url) ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-primary-700 underline"
                          >
                            {src.title}
                          </a>
                        ) : (
                          <span className="font-medium text-slate-800">{src.title}</span>
                        )}
                        {src.section && (
                          <span>
                            · {L.sectionLabel}: <span className="text-slate-800">{src.section}</span>
                          </span>
                        )}
                        {src.retrieved_at && (
                          <span>
                            · {L.checkedOnLabel}: {src.retrieved_at.slice(0, 10)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {showGuidesSection && (
                  <div className="space-y-2 pt-1">
                    <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {L.services}
                    </h2>
                    {res.services.map((s) => {
                      const key = `${m.id}:${s.id}`;
                      const isExpanded = expandedGuides[key] ?? guideDisplay === "full";
                      const j = JURISDICTION_LABEL[s.jurisdiction];

                      return (
                        <div key={s.id} className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">{s.name}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${j.cls}`}>
                                {j.label}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  s.verified
                                    ? "bg-green-100 text-green-800"
                                    : "bg-yellow-100 text-yellow-800"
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
                                  className="font-semibold text-primary-700 hover:underline"
                                >
                                  {L.portal}
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleGuide(m.id, s.id)}
                                aria-expanded={isExpanded}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 transition hover:border-primary-300 hover:text-primary-800"
                              >
                                {isExpanded ? `${L.hideGuide} ▴` : `${L.showGuide} ▾`}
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
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {L.steps}
                    </h2>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                      {res.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {res?.intent === "complaint" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const prevUser = messages
                        .slice(0, idx)
                        .reverse()
                        .find((x) => x.role === "user");
                      navigate("/complaints", {
                        state: { description: prevUser?.text ?? "", language: lang },
                      });
                    }}
                  >
                    {L.prepareComplaint}
                  </Button>
                )}

                {res?.official_channel && (
                  <div className="rounded-xl bg-primary-50 p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-primary-900">{L.channel}</h2>
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          res.official_channel.verified
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {res.official_channel.verified ? L.verified : L.unverified}
                      </span>
                    </div>
                    <p className="font-medium text-slate-900">{res.official_channel.name}</p>
                    <p className="text-slate-700">{res.official_channel.instructions}</p>
                    {res.official_channel.url && isSafeUrl(res.official_channel.url) && (
                      <a
                        href={res.official_channel.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary-700 underline"
                      >
                        {L.open}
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
                        className="rounded-full border border-primary-200 bg-primary-50/70 px-3 py-1 text-xs font-medium text-primary-900 transition hover:border-primary-300 hover:bg-primary-100 disabled:opacity-50"
                      >
                        {sug} →
                      </button>
                    ))}
                  </div>
                )}

                {res && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                    <span className="max-w-xl">{res.disclaimer}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyAnswer(m.id, m.text)}
                        className="rounded px-2 py-1 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        {copiedId === m.id ? L.copied : L.copy}
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendFeedback(m.id, "up")}
                        aria-label="Helpful"
                        className={`rounded px-2 py-1 hover:bg-slate-100 ${
                          m.feedback === "up" ? "bg-green-100 text-green-800" : ""
                        }`}
                      >
                        👍
                      </button>
                      <button
                        type="button"
                        onClick={() => void sendFeedback(m.id, "down")}
                        aria-label="Not helpful"
                        className={`rounded px-2 py-1 hover:bg-slate-100 ${
                          m.feedback === "down" ? "bg-red-100 text-red-800" : ""
                        }`}
                      >
                        👎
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

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="sticky bottom-16 z-20 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-md md:bottom-3"
      >
        <input
          ref={inputRef}
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={1000}
          placeholder={loading ? L.streaming : L.placeholder}
          className="h-11 flex-1 rounded-xl px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {question && !loading && (
          <button
            type="button"
            onClick={() => setQuestion("")}
            aria-label="Clear input"
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        )}
        <Button type="submit" size="sm" loading={loading} disabled={!question.trim()}>
          {L.ask}
        </Button>
      </form>

      {modalService && (
        <ServiceGuideModal service={modalService} onClose={() => setModalService(null)} />
      )}
    </div>
  );
}
