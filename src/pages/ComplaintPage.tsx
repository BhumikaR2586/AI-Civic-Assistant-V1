import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import type {
  Channel,
  ComplaintOut,
  ComplaintPriority,
  DraftResponse,
  Language,
  Topic,
} from "../api/types";
import { useTranslation } from "@/i18n/useTranslation";
import { LocationPickerMap } from "@/components/map/LocationPickerMap";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const en = {
  title: "Report & Track a Complaint",
  intro:
    "Describe the civic issue, pin its exact location on the map, and either submit it to the department workbench for tracking or copy a draft for official BMC channels.",
  trackPlaceholder: "Track by ref # (e.g. MCA-2026-1001)",
  trackBtn: "Track",
  description: "What is the problem?",
  descriptionPh: "For example: There is a big pothole near my house",
  location: "Where is it? (area, street)",
  landmark: "Nearby landmark (optional)",
  pinLocation: "Pin exact location on map (recommended)",
  priority: "Urgency / Priority",
  priorityLow: "Low",
  priorityMed: "Medium",
  priorityHigh: "High (safety / health hazard)",
  citizenName: "Your name (optional)",
  citizenContact: "Phone or email for updates (optional)",
  category: "Issue type",
  categoryPick: "Please choose the issue type",
  prepare: "Prepare draft",
  submitDirect: "Submit & Get Tracking ID",
  working: "Processing…",
  draftHeading: "Your draft (you can edit it)",
  subject: "Subject",
  message: "Message",
  copy: "Copy",
  copied: "Copied",
  submitFromDraft: "Submit this complaint for tracking",
  where: "Where to send on official BMC channels",
  others: "Other official options",
  next: "What to do next",
  startOver: "Report another issue",
  verified: "Verified",
  unverified: "Not yet verified",
  open: "Open official page",
  language: "Language",
  submittedTitle: "Complaint Logged for Department Action",
  trackNow: "Open live status tracker →",
};
type Labels = typeof en;

const LABELS: Record<Language, Labels> = {
  en,
  mr: {
    ...en,
    title: "तक्रार नोंदवा व मागोवा घ्या",
    intro:
      "समस्येचे वर्णन करा, नकाशावर नेमके ठिकाण निवडा आणि विभागाकडे नोंदवा किंवा अधिकृत BMC माध्यमासाठी मसुदा तयार करा.",
    description: "समस्या काय आहे?",
    descriptionPh: "उदा. माझ्या घराजवळ मोठा खड्डा आहे",
    location: "ठिकाण कुठे आहे? (परिसर, रस्ता)",
    landmark: "जवळची खूण (ऐच्छिक)",
    category: "समस्येचा प्रकार",
    categoryPick: "कृपया समस्येचा प्रकार निवडा",
    prepare: "मसुदा तयार करा",
    submitDirect: "नोंदवा आणि ट्रॅकिंग क्रमांक मिळवा",
    working: "तयार करत आहे…",
    draftHeading: "तुमचा मसुदा (तुम्ही बदल करू शकता)",
    subject: "विषय",
    message: "संदेश",
    copy: "कॉपी करा",
    copied: "कॉपी केले",
    where: "अधिकृत BMC माध्यमांवर कुठे पाठवायचे",
    others: "इतर अधिकृत पर्याय",
    next: "पुढे काय करावे",
    startOver: "पुन्हा सुरू करा",
    verified: "तपासलेले",
    unverified: "अजून तपासलेले नाही",
    open: "अधिकृत पान उघडा",
    language: "भाषा",
  },
  hi: {
    ...en,
    title: "शिकायत दर्ज करें और ट्रैक करें",
    intro:
      "समस्या बताएँ, मानचित्र पर सही स्थान पिन करें और विभाग को भेजें या आधिकारिक BMC माध्यम के लिए मसौदा तैयार करें।",
    description: "समस्या क्या है?",
    descriptionPh: "जैसे: मेरे घर के पास बड़ा गड्ढा है",
    location: "स्थान कहाँ है? (इलाका, सड़क)",
    landmark: "नज़दीकी पहचान स्थल (वैकल्पिक)",
    category: "समस्या का प्रकार",
    categoryPick: "कृपया समस्या का प्रकार चुनें",
    prepare: "मसौदा तैयार करें",
    submitDirect: "सबमिट करें और ट्रैकिंग आईडी पाएँ",
    working: "तैयार कर रहे हैं…",
    draftHeading: "आपका मसौदा (आप इसे बदल सकते हैं)",
    subject: "विषय",
    message: "संदेश",
    copy: "कॉपी करें",
    copied: "कॉपी हो गया",
    where: "आधिकारिक BMC माध्यम पर कहाँ भेजें",
    others: "अन्य आधिकारिक विकल्प",
    next: "आगे क्या करें",
    startOver: "फिर से शुरू करें",
    verified: "जाँचा गया",
    unverified: "अभी जाँचा नहीं गया",
    open: "आधिकारिक पेज खोलें",
    language: "भाषा",
  },
};

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", mr: "मराठी", hi: "हिन्दी" };
const isSafeUrl = (u: string) => /^https:\/\//i.test(u);

function ChannelBox({ ch, L }: { ch: Channel; L: Labels }) {
  return (
    <div className="rounded bg-blue-50 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{ch.name}</span>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            ch.verified ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
          }`}
        >
          {ch.verified ? L.verified : L.unverified}
        </span>
      </div>
      <p className="text-gray-700">{ch.instructions}</p>
      {ch.url && isSafeUrl(ch.url) && (
        <a
          href={ch.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline"
        >
          {L.open}
        </a>
      )}
    </div>
  );
}

export function ComplaintPage() {
  const nav = useLocation().state as { description?: string; language?: Language } | null;
  const navigate = useNavigate();

  const { language: lang, setLanguage: setLang } = useTranslation();
  const [trackRef, setTrackRef] = useState("");
  const [description, setDescription] = useState(nav?.description ?? "");
  const [location, setLocation] = useState("");
  const [landmark, setLandmark] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [citizenName, setCitizenName] = useState("");
  const [citizenContact, setCitizenContact] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [showCategory, setShowCategory] = useState(false);
  const [topics, setTopics] = useState<Topic[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [result, setResult] = useState<DraftResponse | null>(null);
  const [submitted, setSubmitted] = useState<ComplaintOut | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);

  const L = LABELS[lang];

  useEffect(() => {
    if (nav?.language) {
      setLang(nav.language);
    }
  }, [nav?.language, setLang]);

  useEffect(() => {
    api
      .topics(lang)
      .then((r) => setTopics(r.topics.filter((t) => t.complaint_enabled)))
      .catch(() => setTopics([]));
  }, [lang]);

  async function resolveCategoryAndLocation(): Promise<{
    cat: string;
    resolvedLocation: string;
    resolvedLandmark?: string;
    resolvedPriority: ComplaintPriority;
  } | null> {
    const a = await api.analyze({
      description: description.trim(),
      location: location.trim() || undefined,
      language: lang,
    });

    if (!location.trim() && a.extracted.location) {
      setLocation(a.extracted.location);
    }
    if (!landmark.trim() && a.extracted.landmark) {
      setLandmark(a.extracted.landmark);
    }
    if (a.extracted.suggested_priority) {
      setPriority(a.extracted.suggested_priority);
    }

    const questions = a.follow_up_questions.filter(
      (q) => !(q.field === "description" && categoryId),
    );
    const cat = categoryId || a.category_id;
    setShowCategory(!a.category_id);

    const resolvedLocation = (location.trim() || a.extracted.location || "").trim();
    if (!cat || !resolvedLocation || questions.length > 0) {
      setNotes(questions.map((q) => q.question));
      return null;
    }

    return {
      cat,
      resolvedLocation,
      resolvedLandmark: landmark.trim() || a.extracted.landmark || undefined,
      resolvedPriority: a.extracted.suggested_priority ?? priority,
    };
  }

  async function prepare() {
    if (loading || !description.trim()) return;
    setLoading(true);
    setError(null);
    setNotes([]);
    try {
      const resolved = await resolveCategoryAndLocation();
      if (!resolved) return;

      const d = await api.draft({
        category_id: resolved.cat,
        description: description.trim(),
        location: resolved.resolvedLocation,
        landmark: resolved.resolvedLandmark,
        language: lang,
      });
      setCategoryId(resolved.cat);
      setResult(d);
      setTitle(d.draft.title);
      setBody(d.draft.body);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function submitDirect() {
    if (loading || !description.trim()) return;
    setLoading(true);
    setError(null);
    setNotes([]);
    try {
      const resolved = await resolveCategoryAndLocation();
      if (!resolved) return;

      const created = await api.submitComplaint({
        category_id: resolved.cat,
        title: title.trim() || undefined,
        description: description.trim(),
        location_text: resolved.resolvedLocation,
        landmark: resolved.resolvedLandmark,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        priority: priority || resolved.resolvedPriority,
        language: lang,
        citizen_name: citizenName.trim() || undefined,
        citizen_contact: citizenContact.trim() || undefined,
      });
      setSubmitted(created);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Please select the text and copy it.");
    }
  }

  function startOver() {
    setResult(null);
    setSubmitted(null);
    setNotes([]);
    setError(null);
    setCategoryId("");
    setShowCategory(false);
    setLatitude(null);
    setLongitude(null);
    setTitle("");
    setBody("");
  }

  function onQuickTrack(e: FormEvent) {
    e.preventDefault();
    const ref = trackRef.trim();
    if (ref) navigate(`/complaints/${encodeURIComponent(ref)}`);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">{L.title}</h1>
        <label className="text-sm">
          <span className="mr-1.5 text-slate-600">{L.language}:</span>
          <select
            value={lang}
            disabled={result !== null || submitted !== null}
            onChange={(e) => setLang(e.target.value as Language)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 disabled:opacity-50"
          >
            {(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="bg-slate-50/70">
        <form onSubmit={onQuickTrack} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            value={trackRef}
            onChange={(e) => setTrackRef(e.target.value)}
            placeholder={L.trackPlaceholder}
            className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm"
          />
          <Button type="submit" variant="secondary" size="sm">
            {L.trackBtn}
          </Button>
        </form>
      </Card>

      {submitted && (
        <Card className="space-y-4 border-green-300 bg-green-50/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                {L.submittedTitle}
              </p>
              <h2 className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {submitted.reference_no}
              </h2>
            </div>
            <span className="rounded-full border border-green-300 bg-green-100 px-3 py-1 text-xs font-semibold text-green-900">
              {submitted.department_name}
            </span>
          </div>

          <p className="text-sm text-slate-700">
            Routed to <span className="font-medium">{submitted.department_name}</span>
            {submitted.ward ? ` · Ward ${submitted.ward}` : ""}. Save your reference number to check status updates.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link
              to={`/complaints/${submitted.reference_no}`}
              className="inline-flex h-11 items-center rounded-lg bg-primary-600 px-5 text-sm font-medium text-white hover:bg-primary-700"
            >
              {L.trackNow}
            </Link>
            <Button type="button" variant="secondary" size="sm" onClick={startOver}>
              {L.startOver}
            </Button>
          </div>
        </Card>
      )}

      {!result && !submitted && (
        <Card className="space-y-4">
          <p className="text-sm text-slate-700">{L.intro}</p>

          <div className="space-y-4">
            <div>
              <label htmlFor="desc" className="block text-sm font-medium text-slate-800">
                {L.description}
              </label>
              <textarea
                id="desc"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={L.descriptionPh}
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="loc" className="block text-sm font-medium text-slate-800">
                  {L.location}
                </label>
                <input
                  id="loc"
                  maxLength={300}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label htmlFor="lm" className="block text-sm font-medium text-slate-800">
                  {L.landmark}
                </label>
                <input
                  id="lm"
                  maxLength={200}
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-800">{L.pinLocation}</p>
              <LocationPickerMap
                latitude={latitude}
                longitude={longitude}
                onChange={({ latitude: lat, longitude: lng, address }) => {
                  setLatitude(lat);
                  setLongitude(lng);
                  if (address && !location.trim()) {
                    setLocation(address.split(",").slice(0, 3).join(",").trim());
                  }
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pri" className="block text-sm font-medium text-slate-800">
                  {L.priority}
                </label>
                <select
                  id="pri"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="low">{L.priorityLow}</option>
                  <option value="medium">{L.priorityMed}</option>
                  <option value="high">{L.priorityHigh}</option>
                </select>
              </div>
              <div>
                <label htmlFor="cname" className="block text-sm font-medium text-slate-800">
                  {L.citizenName}
                </label>
                <input
                  id="cname"
                  maxLength={120}
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="ccontact" className="block text-sm font-medium text-slate-800">
                  {L.citizenContact}
                </label>
                <input
                  id="ccontact"
                  maxLength={120}
                  value={citizenContact}
                  onChange={(e) => setCitizenContact(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            {showCategory && (
              <div>
                <label htmlFor="cat" className="block text-sm font-medium text-slate-800">
                  {L.category}
                </label>
                <select
                  id="cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">{L.categoryPick}</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                type="button"
                loading={loading}
                disabled={!description.trim()}
                onClick={() => void submitDirect()}
              >
                {loading ? L.working : L.submitDirect}
              </Button>
              <Button
                type="button"
                variant="secondary"
                loading={loading}
                disabled={!description.trim()}
                onClick={() => void prepare()}
              >
                {L.prepare}
              </Button>
            </div>
          </div>

          {notes.length > 0 && (
            <div role="status" className="space-y-1 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm">
              {notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
        </Card>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {result && !submitted && (
        <Card className="space-y-4" aria-live="polite">
          <h2 className="text-lg font-semibold text-slate-900">{L.draftHeading}</h2>

          <div>
            <label htmlFor="dt" className="block text-sm font-medium">
              {L.subject}
            </label>
            <input
              id="dt"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="db" className="block text-sm font-medium">
              {L.message}
            </label>
            <textarea
              id="db"
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="button" loading={loading} onClick={() => void submitDirect()}>
              {L.submitFromDraft}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void copy()}>
              {copied ? L.copied : L.copy}
            </Button>
            <Button type="button" variant="ghost" onClick={startOver}>
              {L.startOver}
            </Button>
          </div>

          {result.channel && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">{L.where}</h3>
              <ChannelBox ch={result.channel} L={L} />
            </div>
          )}

          {result.other_channels.length > 0 && (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">{L.others}</h3>
              {result.other_channels.map((c) => (
                <ChannelBox key={c.name} ch={c} L={L} />
              ))}
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold">{L.next}</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
              {result.next_steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>

          <p className="border-t pt-2 text-xs text-slate-600">{result.disclaimer}</p>
        </Card>
      )}
    </div>
  );
}
