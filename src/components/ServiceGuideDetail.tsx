import { useNavigate } from "react-router-dom";
import type { ServiceInfo } from "@/api/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const JURISDICTION_LABEL: Record<ServiceInfo["jurisdiction"], { label: string; cls: string }> = {
  central: { label: "Central Govt (India)", cls: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  maharashtra: { label: "Maharashtra State", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  bmc: { label: "Mumbai (BMC)", cls: "bg-primary-50 text-primary-800 border-primary-200" },
};

const isSafeUrl = (u: string) => /^https:\/\//i.test(u);

export function ServiceGuideCard({
  service,
  compact = false,
}: {
  service: ServiceInfo;
  compact?: boolean;
}) {
  const j = JURISDICTION_LABEL[service.jurisdiction];
  const docs = service.required_documents ?? [];
  const steps = service.steps ?? [];
  const subs = service.sub_services ?? [];

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{service.name}</h3>
          <p className="text-xs text-slate-600">{service.authority}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${j.cls}`}>
            {j.label}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              service.verified ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"
            }`}
          >
            {service.verified ? "Verified" : "Unverified"}
          </span>
        </div>
      </div>

      {service.summary && <p className="text-slate-700">{service.summary}</p>}

      {!compact && subs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {subs.map((sub) => (
            <span
              key={sub}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
            >
              {sub}
            </span>
          ))}
        </div>
      )}

      {(service.fees || service.processing_time) && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {service.fees && (
            <div className="rounded-lg bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Fees</p>
              <p className="mt-0.5 text-xs text-slate-800">{service.fees}</p>
            </div>
          )}
          {service.processing_time && (
            <div className="rounded-lg bg-slate-50 p-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Typical Timeline
              </p>
              <p className="mt-0.5 text-xs text-slate-800">{service.processing_time}</p>
            </div>
          )}
        </div>
      )}

      {docs.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Required Documents
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-700">
            {docs.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {!compact && steps.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Step-by-Step Process
          </p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-slate-700">
            {steps.map((st) => (
              <li key={st}>{st}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {isSafeUrl(service.official_url) ? (
          <a
            href={service.official_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-primary-700 hover:underline"
          >
            Open official portal ↗
          </a>
        ) : (
          <span />
        )}
        {service.checked_on && (
          <span className="text-[11px] text-slate-400">Checked {service.checked_on}</span>
        )}
      </div>
    </div>
  );
}

export function ServiceGuideModal({
  service,
  onClose,
}: {
  service: ServiceInfo;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={service.name}
    >
      <Card className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto p-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-semibold text-slate-900">Document & Service Guide</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Close ✕
          </button>
        </div>

        <ServiceGuideCard service={service} />

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onClose();
              navigate("/ask", {
                state: { initialQuestion: `Tell me the documents, fees, and steps for ${service.name}` },
              });
            }}
          >
            Ask AI Chatbot about this →
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </Card>
    </div>
  );
}
