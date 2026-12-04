import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "@/api/client";
import type { ServiceInfo } from "@/api/types";
import { useTranslation } from "@/i18n/useTranslation";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { CardSkeletonGrid } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/states/EmptyState";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { JURISDICTION_LABEL, ServiceGuideModal } from "@/components/ServiceGuideDetail";
import {
  ArrowRightIcon,
  BuildingIcon,
  ChatIcon,
  ClipboardIcon,
  FileTextIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from "@/components/icons";

type Filter = "all" | "central" | "maharashtra" | "bmc";

const RECENT_REFS_KEY = "mca.recent_complaint_refs_v1";

export function HomePage() {
  const { language } = useTranslation();
  const navigate = useNavigate();

  const [services, setServices] = useState<ServiceInfo[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ServiceInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const [heroQuestion, setHeroQuestion] = useState("");
  const [quickTrackId, setQuickTrackId] = useState("");
  const [recentRefs] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(RECENT_REFS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setLoading(true);
    api
      .services({
        lang: language,
        jurisdiction: filter === "all" ? undefined : filter,
        q: search.trim() || undefined,
      })
      .then((r) => setServices(r.services))
      .catch(() => setServices([]))
      .finally(() => setLoading(false));
  }, [language, filter, search]);

  function onHeroAsk(e: FormEvent) {
    e.preventDefault();
    const q = heroQuestion.trim();
    if (!q) {
      navigate("/ask");
      return;
    }
    navigate("/ask", { state: { initialQuestion: q } });
  }

  function onQuickTrack(e: FormEvent) {
    e.preventDefault();
    const ref = quickTrackId.trim();
    if (ref) navigate(`/complaints/${encodeURIComponent(ref)}`);
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section
        style={{ background: "linear-gradient(135deg, #E8F4F8 0%, #FFFFFF 55%, #F0F7FA 100%)" }}
        className="relative overflow-hidden rounded-3xl border border-primary-200/90 p-6 text-slate-900 shadow-sm sm:p-8 lg:p-10"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary-200/40 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-cyan-200/30 blur-3xl"
        />

        <div className="relative grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white/90 px-3 py-1 text-xs font-semibold text-primary-800 shadow-sm">
              <SparklesIcon className="h-3.5 w-3.5 text-primary-600" />
              <span>AI Civic &amp; Document Assistant · EN / HI / MR</span>
            </div>

            <div className="space-y-2.5">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Document guides, civic AI &amp; complaint tracking
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Check required documents, fees, and official steps for Aadhaar, PAN, Passport,
                Maharashtra certificates, and Mumbai BMC services — or log civic issues with live map tracking.
              </p>
            </div>

            {/* Instant Ask Bar */}
            <form
              onSubmit={onHeroAsk}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3">
                <ChatIcon className="h-4 w-4 shrink-0 text-primary-600" />
                <input
                  type="text"
                  value={heroQuestion}
                  onChange={(e) => setHeroQuestion(e.target.value)}
                  placeholder="Ask AI: e.g. Documents needed for PAN card or Passport?"
                  className="h-10 w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700"
              >
                <span>Ask AI</span>
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                to="/report"
                state={{ mode: "raise" }}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-primary-200 bg-white px-4 text-sm font-medium text-primary-800 shadow-sm transition hover:bg-primary-50"
              >
                <ClipboardIcon className="h-4 w-4 text-primary-600" />
                <span>Report Civic Issue</span>
              </Link>
              <Link
                to="/officer"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <BuildingIcon className="h-4 w-4 text-slate-500" />
                <span>Officer Workbench</span>
              </Link>
            </div>
          </div>

          {/* Right Quick Track & Coverage Card */}
          <div className="lg:col-span-5">
            <div className="space-y-4 rounded-2xl border border-primary-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Quick Track Complaint</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  Live Status
                </span>
              </div>

              <form onSubmit={onQuickTrack} className="flex gap-2">
                <input
                  type="text"
                  value={quickTrackId}
                  onChange={(e) => setQuickTrackId(e.target.value)}
                  placeholder="MCA-2026-1001"
                  aria-label="Complaint reference ID"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={!quickTrackId.trim()}
                  className="inline-flex h-10 shrink-0 items-center rounded-xl bg-primary-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-50"
                >
                  Track
                </button>
              </form>

              {recentRefs.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">Recent in this session</p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentRefs.slice(0, 3).map((refNo) => (
                      <Link
                        key={refNo}
                        to={`/complaints/${encodeURIComponent(refNo)}`}
                        className="rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-primary-800 hover:bg-primary-100"
                      >
                        {refNo} →
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5 text-center">
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-2 py-2">
                  <p className="font-display text-lg font-bold text-primary-800">15+</p>
                  <p className="text-[11px] font-medium text-slate-600">Official Guides</p>
                </div>
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-2 py-2">
                  <p className="font-display text-lg font-bold text-primary-800">24</p>
                  <p className="text-[11px] font-medium text-slate-600">BMC Wards</p>
                </div>
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-2 py-2">
                  <p className="font-display text-lg font-bold text-primary-800">3</p>
                  <p className="text-[11px] font-medium text-slate-600">Languages</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <DisclaimerBanner compact />

      {/* Directory Section */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Document &amp; Service Guides
              </h2>
              <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800 ring-1 ring-primary-200/80">
                {services.length}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">
              Select a guide to inspect required documents, official fees, timelines, and application steps.
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Aadhaar, PAN, Passport, Gumasta…"
              aria-label="Search service guides"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Chip selected={filter === "all"} onClick={() => setFilter("all")}>
            All Guides
          </Chip>
          <Chip selected={filter === "central"} onClick={() => setFilter("central")}>
            Central IDs (Aadhaar, PAN, Passport…)
          </Chip>
          <Chip selected={filter === "maharashtra"} onClick={() => setFilter("maharashtra")}>
            Maharashtra State
          </Chip>
          <Chip selected={filter === "bmc"} onClick={() => setFilter("bmc")}>
            Mumbai BMC
          </Chip>
        </div>

        {loading ? (
          <CardSkeletonGrid count={6} />
        ) : services.length === 0 ? (
          <EmptyState
            icon={<FileTextIcon className="h-6 w-6" />}
            title="No matching document guides found"
            description="Try a different keyword or ask the AI Civic Assistant directly."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear search
                  </button>
                )}
                <Link
                  to="/ask"
                  state={{ initialQuestion: search.trim() || undefined }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white hover:bg-primary-700"
                >
                  <SparklesIcon className="h-3.5 w-3.5" />
                  <span>Ask AI Chatbot</span>
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => {
              const j = JURISDICTION_LABEL[s.jurisdiction];
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelected(s)}
                  className="group h-full text-left"
                >
                  <Card interactive className="flex h-full flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${j.cls}`}>
                          {j.label}
                        </span>
                        {s.verified && (
                          <span
                            title="Verified official portal"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700"
                          >
                            <ShieldCheckIcon className="h-3.5 w-3.5" />
                            <span>Verified</span>
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-slate-900 transition-colors group-hover:text-primary-700">
                          {s.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">{s.authority}</p>
                      </div>

                      {s.summary && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{s.summary}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <FileTextIcon className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {s.required_documents?.length
                            ? `${s.required_documents.length} doc rules`
                            : "Official guide"}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-primary-700 transition-transform group-hover:translate-x-0.5">
                        <span>View steps</span>
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Card>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {selected && <ServiceGuideModal service={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
