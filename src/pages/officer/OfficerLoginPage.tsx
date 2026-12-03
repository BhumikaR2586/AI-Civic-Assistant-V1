import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage, setAuthToken } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";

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
    <div className="mx-auto max-w-md space-y-5 py-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Department Officer Sign In</h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in with your department credentials to view, map, and update assigned complaints.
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
            placeholder="officer@department.gov.in"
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
    </div>
  );
}
