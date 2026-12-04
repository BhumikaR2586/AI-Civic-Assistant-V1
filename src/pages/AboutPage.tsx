import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import type { MetaResponse, SourceRuleOut } from "@/api/types";
import { Card } from "@/components/ui/Card";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { LoadingState } from "@/components/states/LoadingState";
import {
  ArrowRightIcon,
  LockIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "@/components/icons";

export function AboutPage() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [sources, setSources] = useState<SourceRuleOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterText, setFilterText] = useState("");

  useEffect(() => {
    Promise.all([
      api.meta().catch(() => null),
      api.sources().catch(() => ({ sources: [] })),
    ])
      .then(([m, s]) => {
        setMeta(m);
        setSources(s.sources);
      })
      .finally(() => setLoading(false));
  }, []);

  const verifiedCount = sources.filter((s) => s.verified).length;

  const filteredSources = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.host.toLowerCase().includes(q) ||
        s.topics.some((t) => t.toLowerCase().includes(q)),
    );
  }, [sources, filterText]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800 ring-1 ring-primary-200/80">
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          <span>Transparency &amp; Source Governance</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">About &amp; Trust</h1>
        <p className="text-sm text-slate-600 sm:text-base">
          How this independent civic and document assistant works, where information comes from, and how your data is handled.
        </p>
      </div>

      <DisclaimerBanner />

      {meta?.disclaimer && (
        <Card className="border-amber-200 bg-amber-50/70">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
            Independence Notice
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-amber-950">{meta.disclaimer}</p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary-700">
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <h2 className="text-base font-bold text-slate-900">How Answers Are Grounded</h2>
          </div>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            <li>
              Every document guide (Aadhaar, PAN, Passport, Voter ID, Driving Licence, Maharashtra &amp; BMC services) is backed by an explicit allow-list of official{" "}
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">.gov.in</span> / authorized portals.
            </li>
            <li>
              The AI chatbot uses hybrid RAG over curated official guides rather than open-ended web guessing, and declines when evidence is insufficient.
            </li>
            <li>
              Links marked <strong>Verified</strong> have been manually checked against official government domains; unverified entries are clearly flagged.
            </li>
          </ul>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <LockIcon className="h-5 w-5" />
            </span>
            <h2 className="text-base font-bold text-slate-900">Privacy &amp; Complaint Handling</h2>
          </div>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            <li>
              Server logs intentionally omit request bodies and query strings so personal details in questions are not written to log files.
            </li>
            <li>
              Submitted civic complaints are stored with a tracking reference (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">MCA-YYYY-XXXX</span>) and routed only to the relevant department workbench.
            </li>
            <li>
              Contact details on complaints are optional; you can track status anytime using your reference number.
            </li>
          </ul>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Official Source Allow-List ({sources.length})
              </h2>
              {meta?.version && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700">
                  v{meta.version}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Only HTTPS URLs on these domains can appear in guides and citations ({verifiedCount} verified,{" "}
              {sources.length - verifiedCount} pending review).
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter domains or topics…"
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            />
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading allow-listed sources…" />
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSources.map((s) => (
              <div key={s.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{s.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        s.verified
                          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                          : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                      }`}
                    >
                      {s.verified ? "Verified" : "Pending review"}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-primary-700">https://{s.host}</p>
                  {s.notes && <p className="text-xs text-slate-500">{s.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {s.topics.map((tp) => (
                    <span
                      key={tp}
                      className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {tp === "*" ? "all topics" : tp}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          to="/ask"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 font-medium text-white shadow-sm hover:bg-primary-700"
        >
          <span>Ask the AI Assistant</span>
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
        <Link
          to="/complaints"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 font-medium text-slate-800 shadow-sm hover:bg-slate-50"
        >
          <span>Report or Track a Complaint</span>
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
