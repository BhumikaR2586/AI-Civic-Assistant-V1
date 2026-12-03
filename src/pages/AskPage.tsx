import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { AskResponse, ChatTurn, Language, Topic } from "../api/types";
import { useTranslation } from "@/i18n/useTranslation";
import { ServiceGuideCard } from "@/components/ServiceGuideDetail";
import { Button } from "@/components/ui/Button";

const en = {
  title: "Civic & Document AI Assistant",
  subtitle: "Ask about Aadhaar, PAN, Passport, Voter ID, certificates, or civic issues in English, Hindi, or Marathi.",
  placeholder: "Ask a question… (e.g. What documents are needed for a PAN card?)",
  ask: "Send",
  searching: "Thinking…",
  newChat: "New chat",
  steps: "Steps to follow",
  services: "Relevant Official Guides",
  open: "Open official page",
  verified: "Verified",
  unverified: "Not yet verified",
  channel: "Official BMC channel",
  language: "Language",
  prepareComplaint: "Report & Pin on Map →",
  starterHeading: "Popular questions to try",
};
type Labels = typeof en;

const LABELS: Record<Language, Labels> = {
  en,
  mr: {
    ...en,
    title: "नागरी आणि कागदपत्र सहाय्यक",
    subtitle: "आधार, पॅन, पासपोर्ट, मतदार ओळखपत्र, दाखले किंवा नागरी समस्यांबद्दल विचारा.",
    placeholder: "तुमचा प्रश्न विचारा… (उदा. पॅन कार्डसाठी कोणती कागदपत्रे लागतात?)",
    ask: "पाठवा",
    searching: "विचार करत आहे…",
    newChat: "नवीन संवाद",
    steps: "पुढील पायऱ्या",
    services: "संबंधित अधिकृत मार्गदर्शक",
    open: "अधिकृत पान उघडा",
    verified: "तपासलेले",
    unverified: "अजून तपासलेले नाही",
    channel: "अधिकृत BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "तक्रार नोंदवा व नकाशावर पिन करा →",
    starterHeading: "लोकप्रिय प्रश्न",
  },
  hi: {
    ...en,
    title: "नागरिक और दस्तावेज़ AI सहायक",
    subtitle: "आधार, पैन, पासपोर्ट, वोटर आईडी, प्रमाणपत्र या नागरिक समस्याओं के बारे में पूछें।",
    placeholder: "अपना प्रश्न पूछें… (जैसे: पैन कार्ड के लिए कौन से दस्तावेज़ चाहिए?)",
    ask: "भेजें",
    searching: "सोच रहे हैं…",
    steps: "आगे के चरण",
    services: "संबंधित आधिकारिक गाइड",
    open: "आधिकारिक पेज खोलें",
    verified: "जाँचा गया",
    unverified: "अभी जाँचा नहीं गया",
    channel: "आधिकारिक BMC माध्यम",
    language: "भाषा",
    prepareComplaint: "शिकायत दर्ज करें और मैप पर पिन करें →",
    starterHeading: "लोकप्रिय प्रश्न",
  },
};

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", mr: "मराठी", hi: "हिन्दी" };
const isSafeUrl = (u: string) => /^https:\/\//i.test(u);
const STORAGE_KEY = "mca.ask_chat_v1";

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
  const bottomRef = useRef<HTMLDivElement | null>(null);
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

  async function submit(q: string) {
    const text = q.trim();
    if (!text || loading) return;

    const userMsg: ChatMessageItem = { id: `u-${Date.now()}`, role: "user", text };
    const historyTurns: ChatTurn[] = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);
    setError(null);

    try {
      const res = await api.ask({
        question: text,
        language: lang,
        session_id: sessionId,
        history: historyTurns,
      });
      if (res.session_id) setSessionId(res.session_id);
      const assistantMsg: ChatMessageItem = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.answer ?? "",
        response: res,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === "network_error"
          ? "Cannot reach the server. Is the backend running?"
          : e instanceof ApiError
            ? e.message
            : "Something went wrong.",
      );
    } finally {
      setLoading(false);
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
    setError(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch { /* noop */ }
  }

  async function sendFeedback(msgId: string, rating: "up" | "down") {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, feedback: rating } : m)),
    );
    try {
      await api.feedback({ rating, comment: `chat:${msgId}` });
    } catch { /* non-blocking */ }
  }

  const examples = topics.flatMap((t) => t.example_questions);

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

      {messages.length === 0 && examples.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {L.starterHeading}
          </p>
          <div className="flex flex-wrap gap-2" aria-label="Example questions">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void submit(ex)}
                className="rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-left text-xs font-medium text-slate-800 transition-colors hover:border-primary-300 hover:bg-primary-50"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        {messages.map((m) => {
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
          return (
            <div key={m.id} className="flex justify-start">
              <div className="w-full space-y-3 rounded-2xl rounded-bl-sm border border-slate-200 bg-white p-4 shadow-sm">
                {res?.is_mock && (
                  <span className="inline-block rounded bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                    Demo data
                  </span>
                )}

                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-900">
                  {m.text}
                </p>

                {res && res.services.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {L.services}
                    </h2>
                    {res.services.map((s) => (
                      <ServiceGuideCard key={s.id} service={s} compact={res.services.length > 1} />
                    ))}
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
                        .slice(0, messages.indexOf(m))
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
                        onClick={() => void submit(sug)}
                        className="rounded-full border border-primary-200 bg-primary-50/60 px-3 py-1 text-xs font-medium text-primary-900 hover:bg-primary-100"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <span className="max-w-xl">{res?.disclaimer}</span>
                  <div className="flex items-center gap-1">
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
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
              {L.searching}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="sticky bottom-16 z-20 flex gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-md md:bottom-3"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={1000}
          placeholder={L.placeholder}
          className="h-11 flex-1 rounded-xl px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <Button type="submit" size="sm" loading={loading} disabled={!question.trim()}>
          {L.ask}
        </Button>
      </form>
    </div>
  );
}
