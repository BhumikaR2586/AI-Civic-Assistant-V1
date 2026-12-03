import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/api/client";
import type { MetaResponse, SourceRuleOut } from "@/api/types";
import { Card } from "@/components/ui/Card";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";

export function AboutPage() {
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [sources, setSources] = useState<SourceRuleOut[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">About &amp; Trust</h1>
        <p className="text-sm text-slate-600 sm:text-base">
          How this independent civic and document assistant works, where information comes from, and how your data is handled.
        </p>
      </div>

      <DisclaimerBanner />

      {meta?.disclaimer && (
        <Card className="border-amber-200 bg-amber-50/60">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-900">
            Independence Notice
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-amber-950">{meta.disclaimer}</p>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">How Answers Are Grounded</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            <li>
              Every document guide (Aadhaar, PAN, Passport, Voter ID, Driving Licence, Maharashtra &amp; BMC services) is backed by an explicit allow-list of official <span className="font-mono text-xs">.gov.in</span> / authorized portals.
            </li>
            <li>
              The AI chatbot uses hybrid RAG over curated official guides rather than open-ended web guessing, and declines when evidence is insufficient.
            </li>
            <li>
              Links marked <strong>Verified</strong> have been manually checked against official government domains; unverified entries are clearly flagged.
            </li>
          </ul>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Privacy &amp; Complaint Handling</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
            <li>
              Server logs intentionally omit request bodies and query strings so personal details in questions are not written to log files.
            </li>
            <li>
              Submitted civic complaints are stored with a tracking reference (<span className="font-mono text-xs">MCA-YYYY-XXXX</span>) and routed only to the relevant department workbench.
            </li>
            <li>
              Contact details on complaints are optional; you can track status anytime using your reference number.
            </li>
          </ul>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Official Source Allow-List ({sources.length})
            </h2>
            <p className="text-xs text-slate-600">
              Only HTTPS URLs on these domains can appear in guides and citations ({verifiedCount} verified,{" "}
              {sources.length - verifiedCount} pending review).
            </p>
          </div>
          {meta?.version && (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700">
              v{meta.version}
            </span>
          )}
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading allow-listed sources…</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {sources.map((s) => (
              <div key={s.id} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900">{s.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        s.verified ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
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
                    <span key={tp} className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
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
        <Link to="/ask" className="font-medium text-primary-700 hover:underline">
          Ask the AI Assistant →
        </Link>
        <Link to="/complaints" className="font-medium text-primary-700 hover:underline">
          Report or Track a Complaint →
        </Link>
      </div>
    </div>
  );
}
