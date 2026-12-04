import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextAreaField } from "@/components/ui/TextField";
import {
  CheckCircleIcon,
  MessageSquareIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "@/components/icons";

const AREAS = [
  "Document & Service Guides",
  "AI Civic Chatbot",
  "Complaint Filing & Map",
  "Complaint Tracking",
  "Officer Workbench",
  "General Experience",
];

export function FeedbackPage() {
  const [rating, setRating] = useState<"up" | "down">("up");
  const [area, setArea] = useState(AREAS[0]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const formatted = `[${area}] ${comment.trim()}`.trim();
      await api.feedback({ rating, comment: formatted || area });
      setSubmitted(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-primary-800 ring-1 ring-primary-200/80">
          <MessageSquareIcon className="h-3.5 w-3.5" />
          <span>Citizen Feedback</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Share Your Feedback
        </h1>
        <p className="text-sm text-slate-600">
          Help us improve document guides, multilingual translations, and complaint workflows.
        </p>
      </div>

      {submitted ? (
        <Card className="space-y-4 border-emerald-200 bg-emerald-50/50 text-center py-8">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">Thank you for your feedback!</h2>
            <p className="text-sm text-slate-600">
              Your response has been recorded and helps make this citizen tool better.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Link
              to="/"
              className="inline-flex h-10 items-center rounded-xl bg-primary-600 px-4 text-sm font-medium text-white hover:bg-primary-700"
            >
              Back to Guides
            </Link>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setSubmitted(false);
                setComment("");
              }}
            >
              Send another response
            </Button>
          </div>
        </Card>
      ) : (
        <Card>
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-800">
                How was your experience overall?
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRating("up")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    rating === "up"
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <ThumbsUpIcon className="h-4 w-4" />
                  <span>Helpful</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRating("down")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    rating === "down"
                      ? "border-amber-500 bg-amber-50 text-amber-900 ring-1 ring-amber-500"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <ThumbsDownIcon className="h-4 w-4" />
                  <span>Needs Improvement</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="fb-area" className="block text-sm font-medium text-slate-800">
                Area of the app
              </label>
              <select
                id="fb-area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <TextAreaField
              id="fb-comment"
              label="Comments or suggestions (optional)"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              placeholder="Share what worked well, or what was confusing or missing…"
            />

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={loading}>
                Submit Feedback
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
