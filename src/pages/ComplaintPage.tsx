import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import type {
  Channel,
  ComplaintOut,
  DraftResponse,
  Language,
  NearbyComplaintOut,
  Topic,
} from "../api/types";
import { STATUS_COLORS } from "@/components/map/mapIcons";
import { useTranslation } from "@/i18n/useTranslation";
import { LocationPickerMap, type PickedLocation } from "@/components/map/LocationPickerMap";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

const en = {
  title: "Civic Complaints",
  subtitle: "Raise a new civic complaint for Mumbai (BMC) or track an existing submission.",
  tabRaise: "Raise a Complaint",
  tabRaiseSub: "Report a new issue & pin on map",
  tabTrack: "Track Your Complaint",
  tabTrackSub: "Check status with reference ID",
  trackHeading: "Track an existing complaint",
  trackHint: "Enter your reference number (for example MCA-2026-1001) to view department assignment, map pin, and live status updates.",
  trackPlaceholder: "Enter reference ID (e.g. MCA-2026-1001)",
  trackBtn: "Track Complaint",
  recentTracks: "Recent submissions in this browser",
  sectionIssue: "1. Describe the issue",
  sectionLocation: "2. Location & map pin",
  sectionContact: "3. Contact details (optional)",
  gpsBadge: "Auto-filled from GPS",
  mapBadge: "Auto-filled from map",
  description: "What is the problem?",
  descriptionPh: "For example: There is a large pothole near Andheri East station road causing traffic delays.",
  location: "Where is it? (area, street)",
  locationPh: "e.g. Jagruti Nagar, Andheri East",
  landmark: "Nearby landmark (optional)",
  landmarkPh: "e.g. Near Metro Station Gate 2",
  pinLocation: "Pin exact location on map, search, or use GPS",
  citizenName: "Your name",
  citizenNamePh: "e.g. Aarav Sharma",
  citizenContact: "Phone or email",
  citizenContactPh: "e.g. 98XXXXXXXX or email",
  priorityNote: "Priority starts at Medium by default and is reviewed by the assigned department officer.",
  category: "Issue type",
  categoryPick: "Please choose the issue type",
  prepare: "Prepare official draft",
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
  startOver: "Raise another complaint",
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
    title: "नागरी तक्रारी",
    subtitle: "नवीन नागरी तक्रार नोंदवा किंवा आधीच्या तक्रारीचा मागोवा घ्या.",
    tabRaise: "तक्रार नोंदवा",
    tabRaiseSub: "नवीन समस्या व नकाशा पिन",
    tabTrack: "तक्रार ट्रॅक करा",
    tabTrackSub: "संदर्भ क्रमांकावरून स्थिती पहा",
    trackHeading: "नोंदवलेल्या तक्रारीचा मागोवा घ्या",
    trackHint: "थेट स्थिती, विभाग आणि नकाशा पाहण्यासाठी तुमचा संदर्भ क्रमांक (उदा. MCA-2026-1001) टाका.",
    trackBtn: "तक्रार ट्रॅक करा",
    sectionIssue: "१. समस्येचे वर्णन",
    sectionLocation: "२. ठिकाण आणि नकाशा पिन",
    sectionContact: "३. संपर्क तपशील (ऐच्छिक)",
    description: "समस्या काय आहे?",
    descriptionPh: "उदा. माझ्या घराजवळ मोठा खड्डा आहे",
    location: "ठिकाण कुठे आहे? (परिसर, रस्ता)",
    landmark: "जवळची खूण (ऐच्छिक)",
    citizenName: "तुमचे नाव",
    citizenContact: "फोन किंवा ईमेल",
    priorityNote: "प्राधान्यक्रम सुरुवातीला मध्यम (Medium) राहील आणि संबंधित अधिकारी त्याची तपासणी करतील.",
    category: "समस्येचा प्रकार",
    categoryPick: "कृपया समस्येचा प्रकार निवडा",
    prepare: "अधिकृत मसुदा तयार करा",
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
    startOver: "नवीन तक्रार नोंदवा",
    verified: "तपासलेले",
    unverified: "अजून तपासलेले नाही",
    open: "अधिकृत पान उघडा",
    language: "भाषा",
  },
  hi: {
    ...en,
    title: "नागरिक शिकायतें",
    subtitle: "नई नागरिक शिकायत दर्ज करें या अपनी मौजूदा शिकायत को ट्रैक करें।",
    tabRaise: "शिकायत दर्ज करें",
    tabRaiseSub: "नई समस्या व मैप पिन जोड़ें",
    tabTrack: "शिकायत ट्रैक करें",
    tabTrackSub: "रेफ़रेंस आईडी से स्थिति देखें",
    trackHeading: "अपनी शिकायत ट्रैक करें",
    trackHint: "विभाग, मैप पिन और ताज़ा स्थिति देखने के लिए अपना रेफ़रेंस नंबर (जैसे MCA-2026-1001) दर्ज करें।",
    trackBtn: "शिकायत ट्रैक करें",
    sectionIssue: "१. समस्या का विवरण",
    sectionLocation: "२. स्थान और मैप पिन",
    sectionContact: "३. संपर्क जानकारी (वैकल्पिक)",
    description: "समस्या क्या है?",
    descriptionPh: "जैसे: मेरे घर के पास बड़ा गड्ढा है",
    location: "स्थान कहाँ है? (इलाका, सड़क)",
    landmark: "नज़दीकी पहचान स्थल (वैकल्पिक)",
    citizenName: "आपका नाम",
    citizenContact: "फ़ोन या ईमेल",
    priorityNote: "प्राथमिकता डिफ़ॉल्ट रूप से Medium रहेगी और संबंधित अधिकारी इसकी समीक्षा करेंगे।",
    category: "समस्या का प्रकार",
    categoryPick: "कृपया समस्या का प्रकार चुनें",
    prepare: "आधिकारिक मसौदा तैयार करें",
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
    startOver: "नई शिकायत दर्ज करें",
    verified: "जाँचा गया",
    unverified: "अभी जाँचा नहीं गया",
    open: "आधिकारिक पेज खोलें",
    language: "भाषा",
  },
};

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", mr: "मराठी", hi: "हिन्दी" };
const isSafeUrl = (u: string) => /^https:\/\//i.test(u);
const RECENT_REFS_KEY = "mca.recent_complaint_refs_v1";

type PageMode = "raise" | "track";
type LocationFillSource = "gps" | "search" | "map" | "manual" | null;

function ChannelBox({ ch, L }: { ch: Channel; L: Labels }) {
  return (
    <div className="rounded-xl border border-primary-100 bg-primary-50/70 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-900">{ch.name}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            ch.verified ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
          }`}
        >
          {ch.verified ? L.verified : L.unverified}
        </span>
      </div>
      <p className="mt-1 text-slate-700">{ch.instructions}</p>
      {ch.url && isSafeUrl(ch.url) && (
        <a
          href={ch.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-xs font-semibold text-primary-700 underline"
        >
          {L.open} ↗
        </a>
      )}
    </div>
  );
}

export function ComplaintPage() {
  const nav = useLocation().state as {
    description?: string;
    language?: Language;
    mode?: PageMode;
  } | null;
  const navigate = useNavigate();

  const { language: lang, setLanguage: setLang } = useTranslation();
  const [mode, setMode] = useState<PageMode>(nav?.mode ?? "raise");
  const [trackRef, setTrackRef] = useState("");
  const [recentRefs, setRecentRefs] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(RECENT_REFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [description, setDescription] = useState(nav?.description ?? "");
  const [location, setLocation] = useState("");
  const [landmark, setLandmark] = useState("");
  const [locationSource, setLocationSource] = useState<LocationFillSource>(null);
  const [landmarkAutoFilled, setLandmarkAutoFilled] = useState(false);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [citizenName, setCitizenName] = useState("");
  const [citizenContact, setCitizenContact] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [showCategory, setShowCategory] = useState(false);
  const [analysisInfo, setAnalysisInfo] = useState<{
    categoryName: string | null;
    confidence: number;
    source?: string | null;
    terms: string[];
  } | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [result, setResult] = useState<DraftResponse | null>(null);
  const [submitted, setSubmitted] = useState<ComplaintOut | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);
  const [nearby, setNearby] = useState<NearbyComplaintOut[]>([]);
  const [upvotingId, setUpvotingId] = useState<number | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Record<number, boolean>>({});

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

  useEffect(() => {
    if (latitude === null || longitude === null) {
      setNearby([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .nearbyComplaints({
          lat: latitude,
          lng: longitude,
          topic_id: categoryId || undefined,
          q: description.trim() || undefined,
          radius_m: 250,
        })
        .then((r) => setNearby(r.complaints))
        .catch(() => setNearby([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [latitude, longitude, categoryId, description]);

  function rememberRef(refNo: string) {
    setRecentRefs((prev) => {
      const next = [refNo, ...prev.filter((r) => r !== refNo)].slice(0, 5);
      try {
        sessionStorage.setItem(RECENT_REFS_KEY, JSON.stringify(next));
      } catch { /* noop */ }
      return next;
    });
  }

  function handleMapLocationPick(picked: PickedLocation) {
    setLatitude(picked.latitude);
    setLongitude(picked.longitude);

    const isExplicitSearchOrGps = picked.source === "gps" || picked.source === "search";
    if (picked.address && (isExplicitSearchOrGps || !location.trim() || locationSource !== "manual")) {
      setLocation(picked.address);
      setLocationSource(picked.source);
    }
    if (
      picked.landmark &&
      (isExplicitSearchOrGps || !landmark.trim() || landmarkAutoFilled)
    ) {
      setLandmark(picked.landmark);
      setLandmarkAutoFilled(true);
    }
  }

  async function supportExisting(c: NearbyComplaintOut) {
    if (upvotingId !== null || upvotedIds[c.id]) return;
    setUpvotingId(c.id);
    try {
      const updated = await api.upvoteComplaint(c.id);
      setNearby((prev) =>
        prev.map((item) =>
          item.id === c.id ? { ...item, upvotes: updated.upvotes ?? item.upvotes + 1 } : item,
        ),
      );
      setUpvotedIds((prev) => ({ ...prev, [c.id]: true }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUpvotingId(null);
    }
  }

  async function resolveCategoryAndLocation(): Promise<{
    cat: string;
    resolvedLocation: string;
    resolvedLandmark?: string;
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

    const questions = a.follow_up_questions.filter(
      (q) => !(q.field === "description" && categoryId),
    );
    const cat = categoryId || a.category_id;
    setShowCategory(!a.category_id);
    if (a.category_name || (a.explanation_terms && a.explanation_terms.length > 0)) {
      setAnalysisInfo({
        categoryName: a.category_name,
        confidence: a.confidence,
        source: a.classification_source,
        terms: a.explanation_terms ?? [],
      });
    } else {
      setAnalysisInfo(null);
    }

    const resolvedLocation = (location.trim() || a.extracted.location || "").trim();
    if (!cat || !resolvedLocation || questions.length > 0) {
      setNotes(questions.map((q) => q.question));
      return null;
    }

    return {
      cat,
      resolvedLocation,
      resolvedLandmark: landmark.trim() || a.extracted.landmark || undefined,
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
        priority: "medium",
        language: lang,
        citizen_name: citizenName.trim() || undefined,
        citizen_contact: citizenContact.trim() || undefined,
      });
      rememberRef(created.reference_no);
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
    setAnalysisInfo(null);
    setLatitude(null);
    setLongitude(null);
    setLocation("");
    setLandmark("");
    setLocationSource(null);
    setLandmarkAutoFilled(false);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{L.title}</h1>
          <p className="mt-0.5 text-sm text-slate-600">{L.subtitle}</p>
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <span className="text-slate-600">{L.language}:</span>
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

      {/* 2-option selector: Raise a Complaint vs Track Your Complaint */}
      <div
        role="tablist"
        aria-label="Complaint options"
        className="grid gap-3 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "raise"}
          onClick={() => {
            setMode("raise");
            setError(null);
          }}
          className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
            mode === "raise"
              ? "border-primary-500 bg-primary-50/70 shadow-sm ring-1 ring-primary-500"
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
          }`}
        >
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold ${
              mode === "raise" ? "bg-primary-600 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            +
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">{L.tabRaise}</p>
            <p className="mt-0.5 text-xs text-slate-600">{L.tabRaiseSub}</p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "track"}
          onClick={() => {
            setMode("track");
            setError(null);
          }}
          className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
            mode === "track"
              ? "border-primary-500 bg-primary-50/70 shadow-sm ring-1 ring-primary-500"
              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
          }`}
        >
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
              mode === "track" ? "bg-primary-600 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            🔍
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">{L.tabTrack}</p>
            <p className="mt-0.5 text-xs text-slate-600">{L.tabTrackSub}</p>
          </div>
        </button>
      </div>

      {mode === "track" && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{L.trackHeading}</h2>
            <p className="mt-1 text-sm text-slate-600">{L.trackHint}</p>
          </div>

          <form onSubmit={onQuickTrack} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <input
              type="text"
              value={trackRef}
              onChange={(e) => setTrackRef(e.target.value)}
              placeholder={L.trackPlaceholder}
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400"
            />
            <Button type="submit" disabled={!trackRef.trim()}>
              {L.trackBtn}
            </Button>
          </form>

          {recentRefs.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {L.recentTracks}
              </p>
              <div className="flex flex-wrap gap-2">
                {recentRefs.map((refNo) => (
                  <Link
                    key={refNo}
                    to={`/complaints/${encodeURIComponent(refNo)}`}
                    className="rounded-full border border-primary-200 bg-primary-50 px-3 py-1 font-mono text-xs font-semibold text-primary-800 hover:bg-primary-100"
                  >
                    {refNo} →
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {mode === "raise" && submitted && (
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

          {analysisInfo && analysisInfo.terms.length > 0 && (
            <p className="text-xs text-slate-600">
              <span className="font-medium text-slate-700">Why this category:</span>{" "}
              {analysisInfo.terms.join(", ")} ({Math.round(analysisInfo.confidence * 100)}% confidence)
            </p>
          )}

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

      {mode === "raise" && !result && !submitted && (
        <Card className="space-y-6">
          {/* Section 1: Issue details */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary-800">
                {L.sectionIssue}
              </h2>
            </div>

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
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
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

            {analysisInfo && analysisInfo.terms.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                <span className="font-medium text-slate-700">Why this category:</span>
                <span>{analysisInfo.categoryName}</span>
                <span>({Math.round(analysisInfo.confidence * 100)}%)</span>
                <span>·</span>
                {analysisInfo.terms.map((term) => (
                  <span
                    key={term}
                    className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200"
                  >
                    {term}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Location & Map */}
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-primary-800">
                {L.sectionLocation}
              </h2>
              {locationSource && locationSource !== "manual" && (
                <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-medium text-primary-800 ring-1 ring-primary-200">
                  {locationSource === "gps" ? L.gpsBadge : L.mapBadge}
                </span>
              )}
            </div>

            <div className="grid items-end gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="loc" className="block text-sm font-medium text-slate-800">
                  {L.location}
                </label>
                <input
                  id="loc"
                  maxLength={300}
                  value={location}
                  placeholder={L.locationPh}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setLocationSource("manual");
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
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
                  placeholder={L.landmarkPh}
                  onChange={(e) => {
                    setLandmark(e.target.value);
                    setLandmarkAutoFilled(false);
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="mb-2 text-xs font-medium text-slate-700">{L.pinLocation}</p>
              <LocationPickerMap
                latitude={latitude}
                longitude={longitude}
                onChange={handleMapLocationPick}
              />
            </div>

            {nearby.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                    Possible related complaints within 250m ({nearby.length})
                  </p>
                  <p className="text-xs text-amber-900/90">
                    To avoid duplicate reports, you can support (+1) an existing issue below to help boost its priority.
                  </p>
                </div>
                <ul className="space-y-2">
                  {nearby.map((item) => {
                    const st = STATUS_COLORS[item.status];
                    const supported = !!upvotedIds[item.id];
                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-white p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-primary-800">
                              {item.reference_no}
                            </span>
                            <span className={`rounded border px-1.5 py-0.5 font-medium ${st.badge}`}>
                              {st.label}
                            </span>
                            <span className="text-slate-500">{item.distance_m}m away</span>
                            {typeof item.similarity_score === "number" && (
                              <span
                                className={`rounded px-1.5 py-0.5 font-medium ${
                                  item.similarity_score >= 0.35
                                    ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {Math.round(item.similarity_score * 100)}% match
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-slate-900">{item.title}</p>
                          <p className="text-slate-600">{item.location_text}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={supported ? "secondary" : "primary"}
                            disabled={supported}
                            loading={upvotingId === item.id}
                            onClick={() => void supportExisting(item)}
                          >
                            {supported ? `Supported (${item.upvotes})` : `+1 Support (${item.upvotes})`}
                          </Button>
                          <Link
                            to={`/complaints/${item.reference_no}`}
                            className="font-medium text-primary-700 hover:underline"
                          >
                            View
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* Section 3: Contact details — aligned single row, officer assigns priority */}
          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-primary-800">
              {L.sectionContact}
            </h2>

            <div className="grid items-end gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cname" className="block truncate text-sm font-medium text-slate-800">
                  {L.citizenName}
                </label>
                <input
                  id="cname"
                  maxLength={120}
                  value={citizenName}
                  placeholder={L.citizenNamePh}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
              <div>
                <label htmlFor="ccontact" className="block truncate text-sm font-medium text-slate-800">
                  {L.citizenContact}
                </label>
                <input
                  id="ccontact"
                  maxLength={120}
                  value={citizenContact}
                  placeholder={L.citizenContactPh}
                  onChange={(e) => setCitizenContact(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <p className="text-xs text-slate-500">{L.priorityNote}</p>
          </section>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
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

          {notes.length > 0 && (
            <div role="status" className="space-y-1 rounded-xl border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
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

      {mode === "raise" && result && !submitted && (
        <Card className="space-y-4" aria-live="polite">
          <h2 className="text-lg font-semibold text-slate-900">{L.draftHeading}</h2>
          {analysisInfo && analysisInfo.terms.length > 0 && (
            <p className="text-xs text-slate-600">
              <span className="font-medium text-slate-700">Why this category:</span>{" "}
              {analysisInfo.terms.join(", ")} ({Math.round(analysisInfo.confidence * 100)}%)
            </p>
          )}

          <div>
            <label htmlFor="dt" className="block text-sm font-medium text-slate-800">
              {L.subject}
            </label>
            <input
              id="dt"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="db" className="block text-sm font-medium text-slate-800">
              {L.message}
            </label>
            <textarea
              id="db"
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 p-2.5 text-sm"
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
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">{L.where}</h3>
              <ChannelBox ch={result.channel} L={L} />
            </div>
          )}

          {result.other_channels.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">{L.others}</h3>
              {result.other_channels.map((c) => (
                <ChannelBox key={c.name} ch={c} L={L} />
              ))}
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-slate-900">{L.next}</h3>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">
              {result.next_steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>

          <p className="border-t border-slate-100 pt-2 text-xs text-slate-600">{result.disclaimer}</p>
        </Card>
      )}
    </div>
  );
}
