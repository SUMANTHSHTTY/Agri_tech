import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, MessageSquare, ShoppingBasket, TrendingUp } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { listProducts, listUserConversations } from "../services/dataService";

const CATEGORY_CARDS = [
  {
    title: "Fresh Vegetables",
    image: "/images/photo-vegetables.jpg",
    alt: "Fresh farm vegetables including tomatoes, leafy greens, and onions in woven baskets",
    desc: "Tomatoes, onions, and crisp farm-picked greens.",
  },
  {
    title: "Fresh Fruits",
    image: "/images/photo-fruits.jpg",
    alt: "Naturally ripened bananas, mangoes, and orchard fruits in baskets",
    desc: "Naturally ripened bananas and seasonal orchard produce.",
  },
  {
    title: "Grains & Cereals",
    image: "/images/photo-rice-wheat.jpg",
    alt: "Lush green rice paddy and golden wheat fields in rural India",
    desc: "Cleaned Sona Masoori rice, paddy, and staple grains.",
  },
  {
    title: "Spices & Produce",
    image: "/images/photo-spices.jpg",
    alt: "Fresh green chillies and golden turmeric roots in rustic burlap sacks",
    desc: "Green chillies, sun-dried turmeric, and regional spices.",
  },
];

export default function BuyerDashboard() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [conversations, setConversations] = useState([]);

  useEffect(() => {
    async function loadBuyerData() {
      const [allProducts, userConvs] = await Promise.all([
        listProducts(),
        listUserConversations(user.uid),
      ]);
      setProducts(allProducts);
      setConversations(userConvs);
    }
    loadBuyerData();
  }, [user.uid]);

  return (
    <main className="container page-section">
      <section className="page-hero-banner">
        <img
          src="/images/photo-rural-market.jpg"
          alt="Fresh farm harvest produce displayed beside green crop fields"
          className="page-hero-bg"
        />
        <div className="page-hero-scrim">
          <div>
            <h1>Buyer Dashboard</h1>
            <p className="page-subtitle">
              Welcome, <strong>{user.name}</strong> ({user.location || "India"})
            </p>
          </div>
          <Link to="/marketplace" className="btn btn-primary">
            <ShoppingBasket size={18} />
            Browse Marketplace
          </Link>
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Available Farm Listings</div>
          <div className="stat-value">{products.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Farmer Chats</div>
          <div className="stat-value">{conversations.length}</div>
        </div>
      </section>

      <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
        Explore Fresh Farm Categories
      </h2>
      <section className="features-grid" style={{ paddingTop: 0, marginBottom: "12px" }}>
        {CATEGORY_CARDS.map((cat) => (
          <Link key={cat.title} to="/marketplace" className="card">
            <div className="media-frame">
              <img src={cat.image} alt={cat.alt} loading="lazy" />
            </div>
            <h3>{cat.title}</h3>
            <p>{cat.desc}</p>
          </Link>
        ))}
      </section>

      <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
        Featured Agricultural Products
      </h2>
      <section className="features-grid" style={{ paddingTop: 0, marginBottom: "16px" }}>
        {products.slice(0, 4).map((item) => (
          <Link key={item.id} to="/marketplace" className="card">
            <div className="media-frame">
              <img
                src={(item.imageUrl || "/images/crop-placeholder.jpg").replace(".svg", ".jpg")}
                alt={`${item.cropName} listed by ${item.farmerName}`}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.src = "/images/crop-placeholder.jpg";
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>{item.cropName}</h3>
              <span className="badge">₹{item.pricePerKg}/kg</span>
            </div>
            <p style={{ marginTop: "6px" }}>
              {item.quantityKg} kg • {item.location}
            </p>
          </Link>
        ))}
      </section>

      <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>Quick Actions</h2>
      <section className="features-grid" style={{ paddingTop: 0 }}>
        <Link to="/marketplace" className="card">
          <ShoppingBasket size={26} color="currentColor" />
          <h3>Agricultural Marketplace</h3>
          <p>Search fresh crops by category, location, and direct farmer pricing.</p>
        </Link>

        <Link to="/price-comparison" className="card">
          <TrendingUp size={26} color="currentColor" />
          <h3>Crop Price &amp; Market AI</h3>
          <p>Check farmer offers against regional mandi price benchmarks.</p>
        </Link>

        <Link to="/messages" className="card">
          <MessageCircle size={26} color="currentColor" />
          <h3>Direct Farmer Messages</h3>
          <p>Negotiate quantity, pickup dates, and pricing directly with farmers.</p>
        </Link>

        <Link to="/chatbot" className="card">
          <MessageSquare size={26} color="currentColor" />
          <h3>Multilingual AI Assistant</h3>
          <p>Ask crop quality or storage questions in Kannada, English, Hindi, or Telugu.</p>
        </Link>
      </section>
    </main>
  );
}
