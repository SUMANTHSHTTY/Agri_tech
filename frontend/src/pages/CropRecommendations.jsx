import { useRef, useState } from "react";
import { Compass, Sprout } from "lucide-react";
import LanguageSelector from "../components/LanguageSelector";
import { useAuth } from "../context/AuthContext";
import { getCropRecommendations } from "../services/api";

export default function CropRecommendations() {
  const { user, getAuthToken } = useAuth();

  const [soilType, setSoilType] = useState("Red Loamy");
  const [location, setLocation] = useState(user?.location || "Karnataka");
  const [season, setSeason] = useState("Kharif (Monsoon)");
  const [waterAvailability, setWaterAvailability] = useState("Moderate");
  const [availableLand, setAvailableLand] = useState(2);
  const [language, setLanguage] = useState(user?.preferredLanguage || "en");

  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    setError("");
    setLoading(true);
    try {
      const token = await getAuthToken();
      const data = await getCropRecommendations({
        soilType,
        location,
        season,
        waterAvailability,
        availableLand: Number(availableLand),
        language,
        token,
      });
      setResult(data);
    } catch (err) {
      setError(err.message || "Could not generate crop recommendations.");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>Smart Crop Recommendations</h1>
          <p className="page-subtitle">
            Get AI crop suggestions tailored to your soil type, region, season, and water access.
          </p>
        </div>
        <LanguageSelector value={language} onChange={setLanguage} id="crop-rec-lang" />
      </div>

      <div className="two-col-grid">
        <section className="card">
          <div className="illustration-banner">
            <img
              src="/images/crop-fields.jpg"
              alt="Lush green agricultural crop rows"
              loading="lazy"
            />
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="rec-soil">Soil Type</label>
              <select
                id="rec-soil"
                className="form-control"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
              >
                <option value="Red Loamy">Red Loamy</option>
                <option value="Black Cotton">Black Cotton Soil</option>
                <option value="Alluvial">Alluvial</option>
                <option value="Sandy Loam">Sandy Loam</option>
                <option value="Clay">Clay</option>
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="rec-location">Location / District</label>
                <input
                  id="rec-location"
                  type="text"
                  className="form-control"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Mandya, Karnataka"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="rec-land">Available Land (Acres)</label>
                <input
                  id="rec-land"
                  type="number"
                  min="0.25"
                  step="0.25"
                  className="form-control"
                  value={availableLand}
                  onChange={(e) => setAvailableLand(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="rec-season">Farming Season</label>
                <select
                  id="rec-season"
                  className="form-control"
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                >
                  <option value="Kharif (Monsoon)">Kharif (June – Oct)</option>
                  <option value="Rabi (Winter)">Rabi (Nov – Mar)</option>
                  <option value="Zaid (Summer)">Zaid (Mar – June)</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="rec-water">Water Availability</label>
                <select
                  id="rec-water"
                  className="form-control"
                  value={waterAvailability}
                  onChange={(e) => setWaterAvailability(e.target.value)}
                >
                  <option value="Rainfed / Low">Rainfed / Low</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Abundant / Irrigated">Abundant / Irrigated</option>
                </select>
              </div>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
              {loading ? <span className="spinner" /> : <Compass size={16} />}
              {loading ? "Finding Best Crops..." : "Recommend Crops"}
            </button>
          </form>
        </section>

        <section className="card">
          {loading ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <span className="spinner" style={{ width: "28px", height: "28px" }} />
              <h3 style={{ marginTop: "12px" }}>Finding Suitable Crops...</h3>
              <p>Matching your soil, season, and water availability with regional crops.</p>
            </div>
          ) : !result ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <Sprout size={38} color="var(--forest-green)" />
              <h3 style={{ marginTop: "10px" }}>Crop Suitability Plan</h3>
              <p>
                Choose your soil, location, and season to see suitable crops and growing advice.
              </p>
            </div>
          ) : (
            <div>
              <p style={{ fontWeight: 600, marginBottom: "6px" }}>{result.summary}</p>
              <p className="page-subtitle" style={{ marginBottom: "16px" }}>
                Source:{" "}
                {result.mode === "gemini"
                  ? "Live Google Gemini AI"
                  : "Demo Preview (add GEMINI_API_KEY in backend/.env for live AI)"}
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
                {(result.recommendations || []).map((rec, idx) => (
                  <article
                    key={idx}
                    style={{
                      border: "1px solid var(--border-light)",
                      borderRadius: "8px",
                      padding: "14px",
                      background: "#fafcfa",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <strong style={{ color: "var(--primary-green-dark)", fontSize: "1.05rem" }}>
                        {rec.crop_name}
                      </strong>
                      <span className="badge">{rec.growing_duration}</span>
                    </div>
                    <p style={{ margin: "6px 0", fontSize: "0.92rem" }}>{rec.suitability_reason}</p>
                    <div className="product-meta">
                      <strong>Water:</strong> {rec.water_need} • <strong>Fertilizer Tip:</strong>{" "}
                      {rec.fertilizer_tip}
                    </div>
                    {rec.land_allocation_tip && (
                      <div className="product-meta" style={{ marginTop: "4px" }}>
                        <strong>Land Plan:</strong> {rec.land_allocation_tip}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {result.seasonal_tips?.length > 0 && (
                <div>
                  <h4 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>
                    Seasonal Best Practices
                  </h4>
                  <ul style={{ paddingLeft: "20px", fontSize: "0.92rem" }}>
                    {result.seasonal_tips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
