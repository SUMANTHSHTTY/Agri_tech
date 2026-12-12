import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LANGUAGES } from "../data/seedData";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState("farmer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [location, setLocation] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({
        name,
        email,
        password,
        role,
        location,
        phone,
        preferredLanguage,
      });
      navigate(created.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard");
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-backdrop">
      <div className="form-card">
        <h1 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>Create Account</h1>
        <p className="page-subtitle" style={{ marginBottom: "20px" }}>
          Join AgriConnect AI as a Farmer or Buyer.
        </p>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>I am registering as a:</label>
            <div className="role-selector">
              <button
                type="button"
                className={`role-option ${role === "farmer" ? "active" : ""}`}
                onClick={() => setRole("farmer")}
              >
                Farmer
              </button>
              <button
                type="button"
                className={`role-option ${role === "buyer" ? "active" : ""}`}
                onClick={() => setRole("buyer")}
              >
                Buyer
              </button>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              type="text"
              className="form-control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Gowda"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="reg-location">Village / City</label>
              <input
                id="reg-location"
                type="text"
                className="form-control"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Mandya, Karnataka"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-phone">Phone Number</label>
              <input
                id="reg-phone"
                type="tel"
                className="form-control"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reg-language">Preferred Language</label>
            <select
              id="reg-language"
              className="form-control"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label} ({lang.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Creating account..." : `Register as ${role === "farmer" ? "Farmer" : "Buyer"}`}
          </button>
        </form>

        <p style={{ marginTop: "18px", textAlign: "center", fontSize: "0.92rem" }}>
          Already have an account?{" "}
          <Link to="/login" style={{ color: "var(--primary-green)", fontWeight: 600 }}>
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
