import { useRef, useState } from "react";
import { AlertTriangle, Leaf, Upload } from "lucide-react";
import LanguageSelector from "../components/LanguageSelector";
import { useAuth } from "../context/AuthContext";
import { detectCropDisease } from "../services/api";

export default function DiseaseDetector() {
  const { user, getAuthToken } = useAuth();

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [cropName, setCropName] = useState("");
  const [language, setLanguage] = useState(user?.preferredLanguage || "en");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const inFlightRef = useRef(false);

  function handleFileChange(e) {
    const selected = e.target.files?.[0];
    setResult(null);
    setError("");
    if (!selected) {
      setFile(null);
      setPreviewUrl("");
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    if (inFlightRef.current) return;
    if (!file) {
      setError("Please select a leaf image first.");
      return;
    }

    inFlightRef.current = true;
    setError("");
    setAnalyzing(true);
    try {
      const token = await getAuthToken();
      const data = await detectCropDisease({ file, cropName, language, token });
      setResult(data);
    } catch (err) {
      setError(err.message || "Could not analyze crop image.");
    } finally {
      inFlightRef.current = false;
      setAnalyzing(false);
    }
  }

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>AI Crop Disease Assistant</h1>
          <p className="page-subtitle">
            Upload a clear photo of an affected leaf to identify possible diseases and treatment steps.
          </p>
        </div>
        <LanguageSelector value={language} onChange={setLanguage} id="disease-lang" />
      </div>

      {/* Visual Reference Examples */}
      <section className="gallery-grid" style={{ marginBottom: "24px" }}>
        <article className="card">
          <div className="media-frame" style={{ aspectRatio: "16 / 9" }}>
            <img
              src="/images/photo-organic-farm.jpg"
              alt="Healthy vibrant green organic crop foliage growing in sunlight"
              loading="lazy"
            />
          </div>
          <h4>Healthy Crop Foliage Reference</h4>
          <p>Uniform deep green leaves without dark lesions, curling, or powdery patches.</p>
        </article>

        <article className="card">
          <div className="media-frame" style={{ aspectRatio: "16 / 9" }}>
            <img
              src="/images/farmers-working.jpg"
              alt="Farmers inspecting crop leaves closely in daylight"
              loading="lazy"
            />
          </div>
          <h4>Daylight Leaf Inspection Tip</h4>
          <p>Take close-up photos in natural daylight showing spots or discoloration clearly.</p>
        </article>
      </section>

      <div className="two-col-grid">
        <section className="card">
          <form onSubmit={handleAnalyze}>
            <div className="form-group">
              <label htmlFor="disease-crop">Crop Name (Optional)</label>
              <input
                id="disease-crop"
                type="text"
                className="form-control"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="e.g. Tomato, Paddy, Chilli"
              />
            </div>

            <div className="form-group">
              <label htmlFor="disease-image">Upload Leaf Photograph (JPG, PNG, WebP)</label>
              <input
                id="disease-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="form-control"
                onChange={handleFileChange}
              />
            </div>

            {previewUrl && (
              <div className="upload-preview-box" style={{ marginBottom: "16px" }}>
                <img src={previewUrl} alt="Selected leaf preview" loading="lazy" />
              </div>
            )}

            {error && <div className="alert-error">{error}</div>}

            <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={analyzing}>
              {analyzing ? <span className="spinner" /> : <Upload size={16} />}
              {analyzing ? "Analyzing Leaf with Gemini..." : "Detect Disease"}
            </button>
          </form>
        </section>

        <section className="card">
          {analyzing ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <span className="spinner" style={{ width: "28px", height: "28px" }} />
              <h3 style={{ marginTop: "12px" }}>Analyzing Leaf Image...</h3>
              <p>Checking symptoms and preparing treatment recommendations.</p>
            </div>
          ) : !result ? (
            <div style={{ textAlign: "center", padding: "36px 16px", color: "var(--text-muted)" }}>
              <Leaf size={36} color="var(--forest-green)" />
              <h3 style={{ marginTop: "10px" }}>Diagnosis Results</h3>
              <p>Upload a leaf photo and click &quot;Detect Disease&quot; to see AI recommendations.</p>
            </div>
          ) : (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <h2 style={{ color: "var(--primary-green-dark)" }}>{result.disease_name}</h2>
                <span className="badge badge-amber">
                  Severity: {result.severity} ({result.confidence})
                </span>
              </div>

              <p className="page-subtitle" style={{ margin: "6px 0 12px" }}>
                Source: {result.mode === "gemini" ? "Live Google Gemini AI" : "Demo Mode Preview (add GEMINI_API_KEY for live analysis)"}
              </p>

              {(result.uncertain || result.uncertainty_note) && (
                <div className="alert-warning">
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, marginBottom: "4px" }}>
                    <AlertTriangle size={16} />
                    Expert Verification Recommended
                  </div>
                  <span>{result.uncertainty_note}</span>
                </div>
              )}

              <ResultList title="Symptoms" items={result.symptoms} />
              <ResultList title="Organic Treatment" items={result.organic_treatment} />
              <ResultList title="Chemical Treatment" items={result.chemical_treatment} />
              <ResultList title="Prevention Tips" items={result.prevention} />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function ResultList({ title, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div style={{ marginBottom: "14px" }}>
      <h4 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>{title}</h4>
      <ul style={{ paddingLeft: "20px", color: "var(--text-main)", fontSize: "0.94rem" }}>
        {items.map((item, idx) => (
          <li key={idx} style={{ marginBottom: "4px" }}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
