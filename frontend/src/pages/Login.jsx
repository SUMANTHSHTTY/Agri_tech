import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { SEED_USERS } from "../data/seedData";

export default function Login() {
  const { login, isFirebaseConfigured } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const loggedUser = await login({ email, password });
      navigate(loggedUser.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard");
    } catch (err) {
      setError(err.message || "Failed to log in.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(presetUser) {
    setError("");
    setSubmitting(true);
    try {
      const loggedUser = await login({
        email: presetUser.email,
        password: presetUser.password,
      });
      navigate(loggedUser.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard");
    } catch (err) {
      setError(err.message || "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-backdrop">
      <div className="form-card">
        <h1 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>Welcome Back</h1>
        <p className="page-subtitle" style={{ marginBottom: "20px" }}>
          Log in to your Farmer or Buyer account.
        </p>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Logging in..." : "Login"}
          </button>
        </form>

        {!isFirebaseConfigured && (
          <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid var(--border-light)" }}>
            <p className="page-subtitle" style={{ marginBottom: "10px", fontWeight: 600 }}>
              Quick Demo Logins:
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleDemoLogin(SEED_USERS[0])}
                disabled={submitting}
              >
                Demo Farmer (Ramesh)
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleDemoLogin(SEED_USERS[1])}
                disabled={submitting}
              >
                Demo Buyer (Ananya)
              </button>
            </div>
          </div>
        )}

        <p style={{ marginTop: "18px", textAlign: "center", fontSize: "0.92rem" }}>
          Don&apos;t have an account?{" "}
          <Link to="/register" style={{ color: "var(--primary-green)", fontWeight: 600 }}>
            Register here
          </Link>
        </p>
      </div>
    </main>
  );
}
