import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage, setAuthToken } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";

const DEMO_ACCOUNTS = [
  { email: "roads.officer@civic.local", label: "Roads & Traffic Officer" },
  { email: "waste.officer@civic.local", label: "Solid Waste Officer" },
  { email: "drainage.officer@civic.local", label: "Storm Water Drains Officer" },
  { email: "water.officer@civic.local", label: "Water Supply Officer" },
  { email: "lights.officer@civic.local", label: "Streetlights Officer" },
  { email: "admin@civic.local", label: "Civic Nodal Admin (All Depts)" },
];

export function OfficerLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="mx-auto max-w-md space-y-5 py-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Department Officer Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access complaints, map locations, and status workflows assigned to your civic department.
        </p>
      </div>

      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <TextField
            id="officer-email"
            type="email"
            label="Department Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="roads.officer@civic.local"
            required
          />
          <TextField
            id="officer-password"
            type="password"
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <Button type="submit" fullWidth loading={loading}>
            Sign In to Officer Portal
          </Button>
        </form>
      </Card>

      <Card className="space-y-2.5 bg-slate-50">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Demo Accounts (Password: <span className="font-mono text-slate-900">officer123</span>)
        </p>
        <div className="grid gap-1.5">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              onClick={() => {
                setEmail(acc.email);
                setPassword("officer123");
              }}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-primary-300 hover:bg-primary-50"
            >
              <span className="font-medium text-slate-800">{acc.label}</span>
              <span className="font-mono text-slate-500">{acc.email}</span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
