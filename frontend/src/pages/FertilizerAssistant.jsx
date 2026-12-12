import { useRef, useState } from "react";
import { FlaskConical } from "lucide-react";
import LanguageSelector from "../components/LanguageSelector";
import { useAuth } from "../context/AuthContext";
import { getFertilizerAdvice } from "../services/api";

export default function FertilizerAssistant() {
  const { user, getAuthToken } = useAuth();

  const [crop, setCrop] = useState("Tomato");
  const [soilType, setSoilType] = useState("Red Loamy");
  const [growthStage, setGrowthStage] = useState("Vegetative");
  const [areaAcres, setAreaAcres] = useState(1);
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
      const data = await getFertilizerAdvice({
        crop,
        soilType,
        growthStage,
        areaAcres: Number(areaAcres),
        language,
        token,
      });
      setResult(data);
    } catch (err) {
      setError(err.message || "Could not get fertilizer advice.");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>AI Fertilizer Assistant</h1>
          <p className="page-subtitle">
            Receive balanced NPK and organic fertilizer schedules for your field.
          </p>
        </div>
        <LanguageSelector value={language} onChange={setLanguage} id="fert-lang" />
      </div>

      <div className="two-col-grid">
        <section className="card">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="fert-crop">Crop Name</label>
              <input
                id="fert-crop"
                type="text"
                className="form-control"
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="fert-soil">Soil Type</label>
              <select
                id="fert-soil"
                className="form-control"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
              >
                <option value="Red Loamy">Red Loamy</option>
                <option value="Black Cotton">Black Cotton Soil</option>
                <option value="Alluvial">Alluvial</option>
                <option value="Sandy">Sandy</option>
                <option value="Clay">Clay</option>
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="fert-stage">Growth Stage</label>
                <select
                  id="fert-stage"
                  className="form-control"
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value)}
                >
                  <option value="Seedling">Seedling / Planting</option>
                  <option value="Vegetative">Vegetative Growth</option>
                  <option value="Flowering">Flowering</option>
                  <option value="Fruiting">Fruiting / Harvest</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="fert-area">Farm Size (Acres)</label>
                <input
                  id="fert-area"
                  type="number"
                  min="0.25"
                  step="0.25"
                  className="form-control"
                  value={areaAcres}
                  onChange={(e) => setAreaAcres(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && <div className="alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={loading}>
              {loading ? <span className="spinner" /> : <FlaskConical size={16} />}
              {loading ? "Generating Plan..." : "Get Fertilizer Guidance"}
            </button>
          </form>
        </section>

        <section className="card">
          {loading ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <span className="spinner" style={{ width: "28px", height: "28px" }} />
              <h3 style={{ marginTop: "12px" }}>Preparing Fertilizer Plan...</h3>
              <p>Calculating NPK dosage and organic schedule for your crop.</p>
            </div>
          ) : !result ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <FlaskConical size={36} color="var(--forest-green)" />
              <h3 style={{ marginTop: "10px" }}>Fertilizer Plan</h3>
              <p>Enter your crop details to view NPK ratios, schedules, and organic alternatives.</p>
            </div>
          ) : (
            <div>
              <span className="badge">{result.recommended_npk}</span>
              <p style={{ margin: "12px 0", fontWeight: 500 }}>{result.dosage_summary}</p>
              <p className="page-subtitle" style={{ marginBottom: "14px" }}>
                Source: {result.mode === "gemini" ? "Live Google Gemini AI" : "Demo Mode Preview"}
              </p>

              <AdviceBlock title="Application Schedule" items={result.schedule} />
              <AdviceBlock title="Organic Alternatives" items={result.organic_alternatives} />
              <AdviceBlock title="Safety Precautions" items={result.precautions} />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function AdviceBlock({ title, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div style={{ marginBottom: "14px" }}>
      <h4 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>{title}</h4>
      <ul style={{ paddingLeft: "20px", fontSize: "0.94rem" }}>
        {items.map((item, idx) => (
          <li key={idx} style={{ marginBottom: "4px" }}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
