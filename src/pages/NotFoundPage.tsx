import { Link } from "react-router-dom";
import { useTranslation } from "@/i18n/useTranslation";
import { Card } from "@/components/ui/Card";
import { ArrowLeftIcon, ChatIcon, ClipboardIcon } from "@/components/icons";

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card className="space-y-5 p-8 text-center">
        <span className="inline-block rounded-full bg-primary-50 px-3.5 py-1 font-mono text-xs font-bold text-primary-800 ring-1 ring-primary-200">
          404
        </span>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">{t("notFound.title")}</h1>
          <p className="text-sm text-slate-600">{t("notFound.body")}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Link
            to="/"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-primary-700"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>{t("notFound.action")}</span>
          </Link>
          <Link
            to="/ask"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ChatIcon className="h-4 w-4" />
            <span>{t("nav.ask")}</span>
          </Link>
          <Link
            to="/complaints"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ClipboardIcon className="h-4 w-4" />
            <span>{t("nav.complaints")}</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}
