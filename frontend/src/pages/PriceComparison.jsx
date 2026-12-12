import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Send } from "lucide-react";
import LanguageSelector from "../components/LanguageSelector";
import { useAuth } from "../context/AuthContext";
import { fetchPriceComparison, streamMarketAssistant } from "../services/api";
import { listProducts } from "../services/dataService";

export default function PriceComparison() {
  const { user, getAuthToken } = useAuth();

  const [selectedCrop, setSelectedCrop] = useState("");
  const [benchmarks, setBenchmarks] = useState([]);
  const [marketListings, setMarketListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // AI Market Assistant state
  const [question, setQuestion] = useState("");
  const [language, setLanguage] = useState(user?.preferredLanguage || "en");
  const [aiReply, setAiReply] = useState(null);
  const [aiError, setAiError] = useState("");
  const [askingAi, setAskingAi] = useState(false);

  const allProductsRef = useRef([]);
  const aiInFlightRef = useRef(false);
  const aiAbortRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function loadPrices() {
      setLoading(true);
      setError("");
      try {
        const [apiData, products] = await Promise.all([
          fetchPriceComparison(selectedCrop),
          listProducts(),
        ]);
        if (cancelled) return;

        allProductsRef.current = products || [];
        setBenchmarks(apiData.benchmarks || []);

        const combinedListings =
          apiData.firestoreListings && apiData.firestoreListings.length > 0
            ? apiData.firestoreListings
            : products.filter(
                (p) =>
                  !selectedCrop ||
                  p.cropName.toLowerCase().includes(selectedCrop.toLowerCase())
              );
        setMarketListings(combinedListings);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not load price comparison data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadPrices();
    return () => {
      cancelled = true;
    };
  }, [selectedCrop]);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  async function handleAskMarketAI(e, presetQuestion = null) {
    if (e) e.preventDefault();
    const q = (presetQuestion || question).trim();
    if (!q || aiInFlightRef.current) return;

    aiInFlightRef.current = true;
    setAiError("");
    setAskingAi(true);
    setAiReply({ reply: "" });
    if (presetQuestion) setQuestion(presetQuestion);

    const controller = new AbortController();
    aiAbortRef.current = controller;

    try {
      const token = await getAuthToken();
      const listings =
        allProductsRef.current.length > 0
          ? allProductsRef.current
          : await listProducts();
      allProductsRef.current = listings;

      const finalData = await streamMarketAssistant({
        question: q,
        listings,
        language,
        token,
        signal: controller.signal,
        onChunk: (_chunk, accumulated) => {
          setAiReply({ reply: accumulated });
        },
      });
      setAiReply((prev) => ({ ...finalData, reply: finalData.reply || prev?.reply || "" }));
    } catch (err) {
      if (err.name !== "AbortError") {
        setAiReply(null);
        setAiError(err.message || "Market assistant request failed.");
      }
    } finally {
      aiInFlightRef.current = false;
      aiAbortRef.current = null;
      setAskingAi(false);
    }
  }

  const maxBenchmarkPrice = Math.max(
    ...benchmarks.map((b) => Number(b.mandiMax || 0)),
    100
  );

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>Crop Price Comparison &amp; AI Market Assistant</h1>
          <p className="page-subtitle">
            Compare direct farmer prices against reference mandi benchmarks (₹ / kg) and ask grounded market questions.
          </p>
        </div>

        <select
          className="form-control"
          value={selectedCrop}
          onChange={(e) => setSelectedCrop(e.target.value)}
          style={{ width: "auto", minWidth: "200px" }}
        >
          <option value="">All Crops</option>
          <option value="Tomato">Tomato</option>
          <option value="Onion">Onion</option>
          <option value="Potato">Potato</option>
          <option value="Rice">Rice (Paddy)</option>
          <option value="Green Chilli">Green Chilli</option>
          <option value="Turmeric">Turmeric</option>
          <option value="Banana">Banana</option>
          <option value="Groundnut">Groundnut</option>
          <option value="Mango">Mango</option>
        </select>
      </div>

      {/* Grounded AI Market Assistant */}
      <section className="card" style={{ marginBottom: "28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Bot size={24} color="var(--forest-green)" />
            <div>
              <h2 style={{ margin: 0, color: "var(--primary-green-dark)", fontSize: "1.25rem" }}>
                AI Market Assistant
              </h2>
              <p className="page-subtitle">
                Analyzes only real AgriConnect listings and reference benchmarks—never invents live prices.
              </p>
            </div>
          </div>

          <LanguageSelector value={language} onChange={setLanguage} id="market-ai-lang" />
        </div>

        {!user ? (
          <p className="page-subtitle">
            <Link to="/login" style={{ color: "var(--primary-green)", fontWeight: 600 }}>
              Log in
            </Link>{" "}
            as a Farmer or Buyer to ask the AI Market Assistant questions about current listings.
          </p>
        ) : (
          <>
            <div className="chip-row">
              <button
                type="button"
                className="chip-btn"
                disabled={askingAi}
                onClick={() => handleAskMarketAI(null, "How are Tomato prices compared to mandi modal?")}
              >
                Compare Tomato prices
              </button>
              <button
                type="button"
                className="chip-btn"
                disabled={askingAi}
                onClick={() => handleAskMarketAI(null, "What is the benchmark price range for Onion?")}
              >
                Check Onion range
              </button>
              <button
                type="button"
                className="chip-btn"
                disabled={askingAi}
                onClick={() => handleAskMarketAI(null, "Compare Turmeric listings and benchmark rates.")}
              >
                Turmeric pricing insight
              </button>
            </div>

            <form onSubmit={(e) => handleAskMarketAI(e)} style={{ display: "flex", gap: "10px" }}>
              <input
                type="text"
                className="form-control"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about crop pricing on AgriConnect..."
              />
              <button type="submit" className="btn btn-primary" disabled={askingAi || !question.trim()}>
                {askingAi ? <span className="spinner" /> : <Send size={16} />}
                {askingAi ? "Analyzing..." : "Ask Market AI"}
              </button>
            </form>

            {aiError && <div className="alert-error" style={{ marginTop: "12px" }}>{aiError}</div>}

            {askingAi && !aiReply?.reply && (
              <div className="alert-success" style={{ marginTop: "14px", display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="spinner" />
                <span>Analyzing market listings &amp; benchmarks...</span>
              </div>
            )}

            {aiReply?.reply && (
              <div className="alert-success" style={{ marginTop: "14px", whiteSpace: "pre-wrap" }}>
                {aiReply.reply}
              </div>
            )}
          </>
        )}
      </section>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <p>Loading price comparisons...</p>
      ) : (
        <div className="two-col-grid">
          <section>
            <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
              Mandi Benchmark Prices
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {benchmarks.map((item) => {
                const widthPercent = Math.min(
                  100,
                  Math.round((item.mandiModal / maxBenchmarkPrice) * 100)
                );
                return (
                  <article key={item.crop} className="card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{item.crop}</strong>
                      <span className="badge">
                        Modal: ₹{item.mandiModal}/{item.unit}
                      </span>
                    </div>
                    <div className="product-meta" style={{ marginTop: "4px" }}>
                      Range: ₹{item.mandiMin} – ₹{item.mandiMax}/kg • {item.market} (Trend:{" "}
                      <strong>{item.trend}</strong>)
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${widthPercent}%` }} />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section>
            <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
              Direct Farmer Listings vs. Benchmark
            </h2>
            {marketListings.length === 0 ? (
              <div className="card">
                <p>No farmer listings match this crop filter yet.</p>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Crop</th>
                    <th>Farmer</th>
                    <th>Location</th>
                    <th>Farmer Price</th>
                    <th>Mandi Modal</th>
                  </tr>
                </thead>
                <tbody>
                  {marketListings.map((listing) => {
                    const match = benchmarks.find(
                      (b) =>
                        b.crop.toLowerCase().includes(listing.cropName.toLowerCase()) ||
                        listing.cropName.toLowerCase().includes(b.crop.toLowerCase())
                    );
                    const modal = match?.mandiModal;
                    const isGoodDeal = modal && Number(listing.pricePerKg) <= modal;
                    return (
                      <tr key={listing.id}>
                        <td>
                          <strong>{listing.cropName}</strong>
                        </td>
                        <td>{listing.farmerName}</td>
                        <td>{listing.location}</td>
                        <td>
                          <strong>₹{listing.pricePerKg}/kg</strong>{" "}
                          {isGoodDeal && <span className="badge">Fair / Good</span>}
                        </td>
                        <td>{modal ? `₹${modal}/kg` : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
