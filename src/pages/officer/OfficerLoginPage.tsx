import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorMessage, setAuthToken } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import {
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  ShieldCheckIcon,
} from "@/components/icons";

export function OfficerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading || !email.trim() || !password) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(email.trim(), password);
      setAuthToken(res.access_token);
      navigate("/officer", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 py-6 sm:py-10">
      <div className="space-y-2 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-primary-600 to-primary-800 text-white shadow-sm">
          <ShieldCheckIcon className="h-6 w-6" />
        </span>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Department Officer Sign In
        </h1>
        <p className="text-sm text-slate-600">
          Sign in with your department credentials to view, map, and update assigned complaints.
        </p>
      </div>

      <Card className="p-6 shadow-elevated">
        <form onSubmit={onSubmit} className="space-y-4">
          <TextField
            id="officer-email"
            type="email"
            label="Department Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="officer@department.gov.in"
            required
          />

          <div className="relative">
            <TextField
              id="officer-password"
              type={showPassword ? "text" : "password"}
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-[34px] grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
            </button>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <Button
            type="submit"
            fullWidth
            loading={loading}
            leftIcon={!loading ? <LockIcon className="h-4 w-4" /> : undefined}
          >
            Sign In to Officer Portal
          </Button>
        </form>
      </Card>

      <div className="text-center">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-primary-700"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to citizen portal</span>
        </Link>
      </div>
    </div>
  );
}
