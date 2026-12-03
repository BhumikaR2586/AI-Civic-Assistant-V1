import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import type { ServiceInfo } from "@/api/types";
import { useTranslation } from "@/i18n/useTranslation";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { JURISDICTION_LABEL, ServiceGuideModal } from "@/components/ServiceGuideDetail";

type Filter = "all" | "central" | "maharashtra" | "bmc";

export function HomePage() {
  const { language } = useTranslation();
  const [services, setServices] = useState<ServiceInfo[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ServiceInfo | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-primary-200 bg-gradient-to-br from-primary-50 via-white to-slate-50 p-6">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block rounded-full bg-primary-100 px-3 py-1 text-xs font-semibold text-primary-900">
            AI Civic & Document Assistant
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Document guides, civic chatbot & complaint tracking
          </h1>
          <p className="text-sm text-slate-700 sm:text-base">
            Check required documents, fees, and official steps for Aadhaar, PAN, Passport, Voter ID,
            Maharashtra certificates, and Mumbai BMC services — or report civic issues with live map tracking.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/ask"
              className="inline-flex h-11 items-center rounded-lg bg-primary-600 px-5 text-sm font-medium text-white hover:bg-primary-700"
            >
              Open AI Chatbot →
            </Link>
            <Link
              to="/complaints"
              className="inline-flex h-11 items-center rounded-lg border border-primary-200 bg-white px-5 text-sm font-medium text-primary-800 hover:bg-primary-50"
            >
              Report / Track Complaint
            </Link>
            <Link
              to="/officer"
              className="inline-flex h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Officer Workbench
            </Link>
          </div>
        </div>
      </section>

      <DisclaimerBanner compact />

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Document & Service Guides ({services.length})
            </h2>
            <p className="text-sm text-slate-600">
              Click any card to view required documents, fees, timelines, and step-by-step instructions.
            </p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Aadhaar, PAN, Passport, Gumasta…"
            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-72"
          />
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
          <p className="py-8 text-center text-sm text-slate-500">Loading service guides…</p>
        ) : services.length === 0 ? (
          <Card>
            <p className="py-6 text-center text-sm text-slate-600">
              No matching document guides found. Try asking the AI Chatbot!
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => {
              const j = JURISDICTION_LABEL[s.jurisdiction];
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelected(s)}
                  className="text-left"
                >
                  <Card interactive className="flex h-full flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${j.cls}`}>
                        {j.label}
                      </span>
                      <h3 className="text-base font-semibold text-slate-900">{s.name}</h3>
                      {s.summary && (
                        <p className="line-clamp-2 text-xs text-slate-600">{s.summary}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                      <span className="text-slate-500">
                        {s.required_documents?.length ? `${s.required_documents.length} doc rules` : "Official guide"}
                      </span>
                      <span className="font-semibold text-primary-700">View steps →</span>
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
