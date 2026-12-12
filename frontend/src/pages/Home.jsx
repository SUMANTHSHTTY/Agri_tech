import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Leaf, MessageSquare, ShoppingBasket, TrendingUp } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { checkBackendHealth } from "../services/api";

export default function Home() {
  const { user } = useAuth();
  const [backendStatus, setBackendStatus] = useState({
    state: "checking",
    message: "Checking backend connection...",
  });

  useEffect(() => {
    checkBackendHealth()
      .then((data) => {
        setBackendStatus({
          state: "connected",
          message: data.message || "Connected to Flask backend!",
        });
      })
      .catch(() => {
        setBackendStatus({
          state: "error",
          message: "Backend not reachable yet (start Flask on port 5000).",
        });
      });
  }, []);

  const dashboardPath = user?.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard";

  return (
    <main className="container">
      {/* Hero Banner */}
      <section className="hero-banner-card">
        <img
          src="/images/hero-banner.jpg"
          alt="Lush green agricultural farmland at sunrise"
          className="hero-banner-img"
        />
        <div className="hero-banner-overlay">
          <h1>Welcome to AgriConnect AI</h1>
          <p>
            Connecting small-scale farmers directly with buyers while providing AI crop disease
            assistance, fertilizer guidance, smart crop planning, and multilingual support in
            Kannada, English, Hindi, and Telugu.
          </p>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "18px" }}>
            {user ? (
              <Link to={dashboardPath} className="btn btn-primary">
                Go to My Dashboard
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary">
                  Get Started (Register)
                </Link>
                <Link to="/login" className="btn btn-outline" style={{ background: "#ffffff" }}>
                  Login
                </Link>
              </>
            )}
            <Link to="/marketplace" className="btn btn-outline" style={{ background: "#ffffff" }}>
              Explore Marketplace
            </Link>
          </div>

          <div className="status-box" style={{ color: "var(--text-main)" }}>
            <span className={`status-dot ${backendStatus.state}`} />
            <span>{backendStatus.message}</span>
          </div>
        </div>
      </section>

      {/* Agricultural Showcase Gallery */}
      <section style={{ marginTop: "36px" }}>
        <h2 style={{ color: "var(--primary-green-dark)", marginBottom: "6px" }}>
          Empowering Modern Indian Agriculture
        </h2>
        <p className="page-subtitle" style={{ marginBottom: "16px" }}>
          From healthy fields and local harvests to AI-assisted farm decisions.
        </p>

        <div className="gallery-grid">
          <article className="card">
            <div className="media-frame">
              <img
                src="/images/crop-fields.jpg"
                alt="Green vegetable crop rows growing in fertile farmland"
                loading="lazy"
              />
            </div>
            <h3>Thriving Green Crop Fields</h3>
            <p>Plan seasonal crops, monitor soil nutrition, and protect yields sustainably.</p>
          </article>

          <article className="card">
            <div className="media-frame">
              <img
                src="/images/farmers-working.jpg"
                alt="Farmers inspecting healthy crops together in the field"
                loading="lazy"
              />
            </div>
            <h3>Farmers Working Together</h3>
            <p>Direct farm-to-buyer connections help smallholders earn fair market value.</p>
          </article>

          <article className="card">
            <div className="media-frame">
              <img
                src="/images/modern-agritech.jpg"
                alt="Farmer using modern smart agriculture tablet beside drip-irrigated crops"
                loading="lazy"
              />
            </div>
            <h3>Modern Agricultural Technology</h3>
            <p>Instant leaf disease analysis, fertilizer schedules, and multilingual AI support.</p>
          </article>
        </div>
      </section>

      {/* Feature Shortcuts */}
      <section className="features-grid">
        <Link to="/marketplace" className="card">
          <ShoppingBasket size={26} color="#2e7d32" />
          <h3>Direct Marketplace</h3>
          <p>Farmers list fresh crops with photos and buyers connect without middlemen.</p>
        </Link>

        <Link to="/disease-detector" className="card">
          <Leaf size={26} color="#2e7d32" />
          <h3>AI Disease &amp; Fertilizer Help</h3>
          <p>Upload crop leaf photos for diagnosis and tailored fertilizer schedules.</p>
        </Link>

        <Link to="/crop-recommendations" className="card">
          <Compass size={26} color="#2e7d32" />
          <h3>Smart Crop Planner</h3>
          <p>Discover suitable crops for your soil type, season, and water availability.</p>
        </Link>

        <Link to="/chatbot" className="card">
          <MessageSquare size={26} color="#2e7d32" />
          <h3>Multilingual Assistant</h3>
          <p>Ask farming questions in English, Kannada, Hindi, or Telugu.</p>
        </Link>

        <Link to="/price-comparison" className="card">
          <TrendingUp size={26} color="#2e7d32" />
          <h3>Price Comparison &amp; Market AI</h3>
          <p>Compare seller prices with reference market rates and ask the Market Assistant.</p>
        </Link>
      </section>
    </main>
  );
}
