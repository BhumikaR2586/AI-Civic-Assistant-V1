import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { ServiceInfo } from "@/api/types";
import { Button } from "@/components/ui/Button";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XIcon,
} from "@/components/icons";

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
    <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 text-sm shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-base font-bold text-slate-900 sm:text-lg">{service.name}</h3>
          <p className="text-xs font-medium text-slate-500">{service.authority}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${j.cls}`}>
            {j.label}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              service.verified
                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
            }`}
          >
            {service.verified && <ShieldCheckIcon className="h-3 w-3" />}
            {service.verified ? "Verified" : "Unverified"}
          </span>
        </div>
      </div>

      {service.summary && (
        <p className="text-sm leading-relaxed text-slate-700">{service.summary}</p>
      )}

      {!compact && subs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {subs.map((sub) => (
            <span
              key={sub}
              className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {sub}
            </span>
          ))}
        </div>
      )}

      {(service.fees || service.processing_time) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {service.fees && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <FileTextIcon className="h-3.5 w-3.5 text-primary-600" />
                <span>Fees</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-800">{service.fees}</p>
            </div>
          )}
          {service.processing_time && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <ClockIcon className="h-3.5 w-3.5 text-primary-600" />
                <span>Typical Timeline</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-800">{service.processing_time}</p>
            </div>
          )}
        </div>
      )}

      {docs.length > 0 && (
        <div className="rounded-xl border border-slate-200/70 bg-slate-50/40 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Required Documents ({docs.length})
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
            {docs.map((d) => (
              <li key={d} className="flex items-start gap-2">
                <CheckCircleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && steps.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Step-by-Step Process
          </p>
          <ol className="mt-2.5 space-y-2 text-xs text-slate-700">
            {steps.map((st, idx) => (
              <li key={st} className="flex items-start gap-2.5">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-800">
                  {idx + 1}
                </span>
                <span className="pt-0.5 leading-relaxed">{st}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {isSafeUrl(service.official_url) ? (
          <a
            href={service.official_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 transition hover:bg-primary-100"
          >
            <span>Open official portal</span>
            <ExternalLinkIcon className="h-3.5 w-3.5" />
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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={service.name}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-fade-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#F6F8FB] shadow-float">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary-50 text-primary-700">
              <FileTextIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Document &amp; Service Guide</h2>
              <p className="text-xs text-slate-500">{service.authority}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto p-4 sm:p-5">
          <ServiceGuideCard service={service} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<SparklesIcon className="h-4 w-4 text-primary-600" />}
            rightIcon={<ArrowRightIcon className="h-3.5 w-3.5" />}
            onClick={() => {
              onClose();
              navigate("/ask", {
                state: { initialQuestion: `Tell me the documents, fees, and steps for ${service.name}` },
              });
            }}
          >
            Ask AI Chatbot about this
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
