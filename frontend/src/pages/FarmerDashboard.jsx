import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Compass,
  FlaskConical,
  Leaf,
  MessageCircle,
  MessageSquare,
  PlusCircle,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { listProducts, listUserConversations } from "../services/dataService";

export default function FarmerDashboard() {
  const { user } = useAuth();
  const [myListings, setMyListings] = useState([]);
  const [conversations, setConversations] = useState([]);

  useEffect(() => {
    async function loadSummary() {
      const [allProducts, userConvs] = await Promise.all([
        listProducts(),
        listUserConversations(user.uid),
      ]);
      setMyListings(allProducts.filter((p) => p.farmerId === user.uid));
      setConversations(userConvs);
    }
    loadSummary();
  }, [user.uid]);

  const totalStockKg = myListings.reduce((sum, item) => sum + Number(item.quantityKg || 0), 0);

  return (
    <main className="container page-section">
      <section className="page-hero-banner">
        <img
          src="/images/photo-organic-farm.jpg"
          alt="Lush green organic farm rows in morning sunlight"
          className="page-hero-bg"
        />
        <div className="page-hero-scrim">
          <div className="avatar-header">
            <img
              src="/images/farmer-avatar.jpg"
              alt={`${user.name} farmer profile avatar`}
              className="avatar-ring"
              loading="lazy"
            />
            <div>
              <h1>Farmer Dashboard</h1>
              <p className="page-subtitle">
                Welcome back, <strong>{user.name}</strong> ({user.location || "India"})
              </p>
            </div>
          </div>

          <Link to="/manage-listings" className="btn btn-primary">
            <PlusCircle size={18} />
            Add / Manage Crops
          </Link>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">My Active Crop Listings</div>
          <div className="stat-value">{myListings.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Stock Listed</div>
          <div className="stat-value">{totalStockKg} kg</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Buyer Conversations</div>
          <div className="stat-value">{conversations.length}</div>
        </div>
      </section>

      <section className="two-col-grid" style={{ marginBottom: "28px" }}>
        <article className="card">
          <div className="media-frame">
            <img
              src="/images/photo-rice-wheat.jpg"
              alt="Green rice paddy and golden wheat fields under morning sun"
              loading="lazy"
            />
          </div>
          <h3>Seasonal Farm Activity</h3>
          <p>
            Keep your crop listings updated with fresh photos, monitor leaf health early, and
            compare mandi benchmarks before pricing your harvest.
          </p>
        </article>

        <article className="card">
          <h3 style={{ marginTop: 0, marginBottom: "12px" }}>My Listed Crops Preview</h3>
          {myListings.length === 0 ? (
            <p>No active crops yet. Click &quot;Add / Manage Crops&quot; to publish your first listing.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {myListings.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "8px",
                    border: "1px solid var(--border-light)",
                    borderRadius: "8px",
                  }}
                >
                  <img
                    src={(item.imageUrl || "/images/crop-placeholder.jpg").replace(".svg", ".jpg")}
                    alt={item.cropName}
                    loading="lazy"
                    style={{ width: "56px", height: "56px", borderRadius: "6px", objectFit: "cover" }}
                    onError={(e) => {
                      e.currentTarget.src = "/images/crop-placeholder.jpg";
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <strong>{item.cropName}</strong>
                    <div className="product-meta">
                      ₹{item.pricePerKg}/kg • {item.quantityKg} kg available
                    </div>
                  </div>
                  <Link to="/manage-listings" className="btn btn-outline btn-sm">
                    Manage
                  </Link>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>Farmer Tools</h2>
      <section className="features-grid" style={{ paddingTop: 0 }}>
        <Link to="/disease-detector" className="card">
          <Leaf size={26} color="currentColor" />
          <h3>AI Crop Disease Detection</h3>
          <p>Upload a leaf photo to detect diseases and view organic/chemical remedies.</p>
        </Link>

        <Link to="/crop-recommendations" className="card">
          <Compass size={26} color="currentColor" />
          <h3>Smart Crop Recommendations</h3>
          <p>Find the best crops for your soil type, region, and upcoming season.</p>
        </Link>

        <Link to="/fertilizer-assistant" className="card">
          <FlaskConical size={26} color="currentColor" />
          <h3>AI Fertilizer Assistant</h3>
          <p>Get NPK dosage and schedules customized for your crop, soil, and acreage.</p>
        </Link>

        <Link to="/chatbot" className="card">
          <MessageSquare size={26} color="currentColor" />
          <h3>Multilingual AI Chatbot</h3>
          <p>Ask farming questions in Kannada, English, Hindi, or Telugu.</p>
        </Link>

        <Link to="/price-comparison" className="card">
          <TrendingUp size={26} color="currentColor" />
          <h3>Crop Price &amp; Market AI</h3>
          <p>Compare your selling prices with benchmark market rates and ask Market AI.</p>
        </Link>

        <Link to="/messages" className="card">
          <MessageCircle size={26} color="currentColor" />
          <h3>Buyer Inquiries</h3>
          <p>Reply directly to buyers interested in purchasing your harvest.</p>
        </Link>
      </section>
    </main>
  );
}
