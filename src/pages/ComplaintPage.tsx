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
import {
  AlertIcon,
  ArrowRightIcon,
  BuildingIcon,
  CheckCircleIcon,
  CheckIcon,
  ClipboardIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
} from "@/components/icons";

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
  sectionIssue: "Describe the issue",
  sectionLocation: "Location & map pin",
  sectionContact: "Contact details (optional)",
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
  trackNow: "Open live status tracker",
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
    sectionIssue: "समस्येचे वर्णन",
    sectionLocation: "ठिकाण आणि नकाशा पिन",
    sectionContact: "संपर्क तपशील (ऐच्छिक)",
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
    sectionIssue: "समस्या का विवरण",
    sectionLocation: "स्थान और मैप पिन",
    sectionContact: "संपर्क जानकारी (वैकल्पिक)",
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
    <div className="rounded-xl border border-primary-100 bg-primary-50/60 p-3.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <BuildingIcon className="h-4 w-4 text-primary-700" />
        <span className="font-semibold text-slate-900">{ch.name}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            ch.verified
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {ch.verified ? L.verified : L.unverified}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-700">{ch.instructions}</p>
      {ch.url && isSafeUrl(ch.url) && (
        <a
          href={ch.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:underline"
        >
          <span>{L.open}</span>
          <ExternalLinkIcon className="h-3 w-3" />
        </a>
      )}
    </div>
  );
}

function StepBadge({ num, label }: { num: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-600 text-xs font-bold text-white shadow-sm">
        {num}
      </span>
      <h2 className="text-xs font-bold uppercase tracking-wider text-primary-900">{label}</h2>
    </div>
  );
}

export function ComplaintPage() {
  const routerLoc = useLocation();
  const nav = routerLoc.state as {
    description?: string;
    language?: Language;
    mode?: PageMode;
  } | null;
  const navigate = useNavigate();

  const { language: lang, setLanguage: setLang } = useTranslation();
  const [mode, setMode] = useState<PageMode>(
    nav?.mode ?? (routerLoc.pathname === "/report" ? "raise" : "raise"),
  );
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
  const [refCopied, setRefCopied] = useState(false);
  const [nearby, setNearby] = useState<NearbyComplaintOut[]>([]);
  const [upvotingId, setUpvotingId] = useState<number | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Record<number, boolean>>({});

  const L = LABELS[lang];

  useEffect(() => {
    if (nav?.mode) {
      setMode(nav.mode);
    } else if (routerLoc.pathname === "/report") {
      setMode("raise");
    }
  }, [nav?.mode, routerLoc.pathname]);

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

  async function copyRef(refNo: string) {
    try {
      await navigator.clipboard.writeText(refNo);
      setRefCopied(true);
      setTimeout(() => setRefCopied(false), 1800);
    } catch { /* noop */ }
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
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800 ring-1 ring-primary-200/80">
            <ClipboardIcon className="h-3.5 w-3.5" />
            <span>Mumbai Citizen Desk</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{L.title}</h1>
          <p className="mt-0.5 text-sm text-slate-600">{L.subtitle}</p>
        </div>
        <label className="flex items-center gap-1.5 text-sm">
          <span className="text-xs font-medium text-slate-500">{L.language}:</span>
          <select
            value={lang}
            disabled={result !== null || submitted !== null}
            onChange={(e) => setLang(e.target.value as Language)}
            className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-800 shadow-sm disabled:opacity-50"
          >
            {(Object.keys(LANGUAGE_NAMES) as Language[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* 2-option selector */}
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
          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
            mode === "raise"
              ? "border-primary-500 bg-white shadow-elevated ring-2 ring-primary-500/20"
              : "border-slate-200/90 bg-white/80 hover:border-slate-300 hover:bg-white"
          }`}
        >
          <span
            aria-hidden="true"
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
              mode === "raise" ? "bg-primary-600 text-white shadow-sm" : "bg-slate-100 text-slate-500"
            }`}
          >
            <PlusIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">{L.tabRaise}</p>
            <p className="mt-0.5 text-xs text-slate-500">{L.tabRaiseSub}</p>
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
          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
            mode === "track"
              ? "border-primary-500 bg-white shadow-elevated ring-2 ring-primary-500/20"
              : "border-slate-200/90 bg-white/80 hover:border-slate-300 hover:bg-white"
          }`}
        >
          <span
            aria-hidden="true"
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
              mode === "track" ? "bg-primary-600 text-white shadow-sm" : "bg-slate-100 text-slate-500"
            }`}
          >
            <SearchIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">{L.tabTrack}</p>
            <p className="mt-0.5 text-xs text-slate-500">{L.tabTrackSub}</p>
          </div>
        </button>
      </div>

      {/* TRACK MODE */}
      {mode === "track" && (
        <Card className="animate-fade-in space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{L.trackHeading}</h2>
            <p className="mt-1 text-sm text-slate-600">{L.trackHint}</p>
          </div>

          <form onSubmit={onQuickTrack} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={trackRef}
                onChange={(e) => setTrackRef(e.target.value)}
                placeholder={L.trackPlaceholder}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              />
            </div>
            <Button
              type="submit"
              disabled={!trackRef.trim()}
              rightIcon={<ArrowRightIcon className="h-4 w-4" />}
            >
              {L.trackBtn}
            </Button>
          </form>

          {recentRefs.length > 0 && (
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {L.recentTracks}
              </p>
              <div className="flex flex-wrap gap-2">
                {recentRefs.map((refNo) => (
                  <Link
                    key={refNo}
                    to={`/complaints/${encodeURIComponent(refNo)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50/80 px-3 py-1.5 font-mono text-xs font-semibold text-primary-800 transition hover:bg-primary-100"
                  >
                    <span>{refNo}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* SUBMITTED RECEIPT */}
      {mode === "raise" && submitted && (
        <Card className="animate-fade-in space-y-5 border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-white">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircleIcon className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  {L.submittedTitle}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-2xl font-bold text-slate-900">
                    {submitted.reference_no}
                  </h2>
                  <button
                    type="button"
                    onClick={() => void copyRef(submitted.reference_no)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    {refCopied ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3.5 w-3.5" />
                        <span>Copy ID</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
              {submitted.department_name}
            </span>
          </div>

          <p className="text-sm text-slate-700">
            Routed to <span className="font-semibold text-slate-900">{submitted.department_name}</span>
            {submitted.ward ? ` · Ward ${submitted.ward}` : ""}. Save your reference number to check live progress updates.
          </p>

          {analysisInfo && analysisInfo.terms.length > 0 && (
            <p className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-700">Auto-categorization signals:</span>{" "}
              {analysisInfo.terms.join(", ")} ({Math.round(analysisInfo.confidence * 100)}% confidence)
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to={`/complaints/${submitted.reference_no}`}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700"
            >
              <span>{L.trackNow}</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Button type="button" variant="secondary" onClick={startOver}>
              {L.startOver}
            </Button>
          </div>
        </Card>
      )}

      {/* RAISE FORM */}
      {mode === "raise" && !result && !submitted && (
        <Card className="animate-fade-in space-y-6">
          {/* Section 1: Issue details */}
          <section className="space-y-3.5">
            <StepBadge num={1} label={L.sectionIssue} />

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
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-primary-100 bg-primary-50/60 px-3.5 py-2 text-xs text-slate-700">
                <SparklesIcon className="h-3.5 w-3.5 text-primary-600" />
                <span className="font-semibold text-primary-900">AI detected:</span>
                <span className="font-medium text-slate-900">{analysisInfo.categoryName}</span>
                <span className="text-slate-500">({Math.round(analysisInfo.confidence * 100)}%)</span>
                <span>·</span>
                {analysisInfo.terms.map((term) => (
                  <span
                    key={term}
                    className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 ring-1 ring-slate-200"
                  >
                    {term}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Location & Map */}
          <section className="space-y-3.5 border-t border-slate-100 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StepBadge num={2} label={L.sectionLocation} />
              {locationSource && locationSource !== "manual" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-800 ring-1 ring-primary-200">
                  <MapPinIcon className="h-3 w-3" />
                  <span>{locationSource === "gps" ? L.gpsBadge : L.mapBadge}</span>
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <p className="mb-2.5 text-xs font-semibold text-slate-700">{L.pinLocation}</p>
              <LocationPickerMap
                latitude={latitude}
                longitude={longitude}
                onChange={handleMapLocationPick}
              />
            </div>

            {nearby.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
                <div className="flex items-start gap-2.5">
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-amber-950">
                      Possible related complaints within 250m ({nearby.length})
                    </p>
                    <p className="mt-0.5 text-xs text-amber-900/90">
                      To avoid duplicate reports, you can support (+1) an existing issue below to boost its priority.
                    </p>
                  </div>
                </div>
                <ul className="space-y-2">
                  {nearby.map((item) => {
                    const st = STATUS_COLORS[item.status];
                    const supported = !!upvotedIds[item.id];
                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-white p-3 text-xs shadow-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-semibold text-primary-800">
                              {item.reference_no}
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.badge}`}>
                              {st.label}
                            </span>
                            <span className="text-slate-500">{item.distance_m}m away</span>
                            {typeof item.similarity_score === "number" && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  item.similarity_score >= 0.35
                                    ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {Math.round(item.similarity_score * 100)}% match
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-slate-900">{item.title}</p>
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
                            className="rounded-lg px-2 py-1 font-semibold text-primary-700 hover:bg-primary-50"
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

          {/* Section 3: Contact details */}
          <section className="space-y-3.5 border-t border-slate-100 pt-5">
            <StepBadge num={3} label={L.sectionContact} />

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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
              rightIcon={!loading ? <ArrowRightIcon className="h-4 w-4" /> : undefined}
              onClick={() => void submitDirect()}
            >
              {loading ? L.working : L.submitDirect}
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={loading}
              disabled={!description.trim()}
              leftIcon={<FileTextIcon className="h-4 w-4" />}
              onClick={() => void prepare()}
            >
              {L.prepare}
            </Button>
          </div>

          {notes.length > 0 && (
            <div role="status" className="space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
              {notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
        </Card>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* DRAFT REVIEW */}
      {mode === "raise" && result && !submitted && (
        <Card className="animate-fade-in space-y-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileTextIcon className="h-5 w-5 text-primary-600" />
              <h2 className="text-lg font-bold text-slate-900">{L.draftHeading}</h2>
            </div>
          </div>

          {analysisInfo && analysisInfo.terms.length > 0 && (
            <p className="rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-700">Why this category:</span>{" "}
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
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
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
              className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              loading={loading}
              rightIcon={!loading ? <ArrowRightIcon className="h-4 w-4" /> : undefined}
              onClick={() => void submitDirect()}
            >
              {L.submitFromDraft}
            </Button>
            <Button
              type="button"
              variant="secondary"
              leftIcon={copied ? <CheckIcon className="h-4 w-4 text-emerald-600" /> : <CopyIcon className="h-4 w-4" />}
              onClick={() => void copy()}
            >
              {copied ? L.copied : L.copy}
            </Button>
            <Button type="button" variant="ghost" onClick={startOver}>
              {L.startOver}
            </Button>
          </div>

          {result.channel && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-bold text-slate-900">{L.where}</h3>
              <ChannelBox ch={result.channel} L={L} />
            </div>
          )}

          {result.other_channels.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900">{L.others}</h3>
              <div className="space-y-2">
                {result.other_channels.map((c) => (
                  <ChannelBox key={c.name} ch={c} L={L} />
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <h3 className="text-sm font-bold text-slate-900">{L.next}</h3>
            <ol className="mt-2 space-y-1.5 text-sm text-slate-700">
              {result.next_steps.map((s, idx) => (
                <li key={s} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-800">
                    {idx + 1}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </div>

          <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">{result.disclaimer}</p>
        </Card>
      )}
    </div>
  );
}
