import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { CROP_CATEGORIES } from "../data/seedData";
import { listProducts, startOrGetConversation } from "../services/dataService";

export default function Marketplace() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listProducts()
      .then(setProducts)
      .finally(() => setLoading(false));
  }, []);

  async function handleMessageFarmer(product) {
    if (!user) {
      navigate("/login");
      return;
    }
    const convId = await startOrGetConversation({ product, buyer: user });
    navigate(`/messages?conv=${encodeURIComponent(convId)}`);
  }

  const filtered = products
    .filter((item) => {
      const matchesCategory = category === "All" || item.category === category;
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.cropName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.farmerName.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === "price-asc") return Number(a.pricePerKg) - Number(b.pricePerKg);
      if (sortBy === "price-desc") return Number(b.pricePerKg) - Number(a.pricePerKg);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  return (
    <main className="container page-section">
      <section className="page-hero-banner">
        <img
          src="/images/photo-rural-market.jpg"
          alt="Freshly harvested farm produce and green crops in rural India"
          className="page-hero-bg"
        />
        <div className="page-hero-scrim">
          <div>
            <h1>Agricultural Product Marketplace</h1>
            <p className="page-subtitle">
              Browse farm-fresh produce listed directly by local farmers across Indian villages.
            </p>
          </div>
        </div>
      </section>

      <section className="rural-showcase-band" aria-label="Village Farmers and Wholesale Produce">
        <div className="gallery-grid" style={{ margin: 0 }}>
          <article className="card">
            <div className="media-frame">
              <img
                src="/images/farmers-working.jpg"
                alt="Indian farmers inspecting fresh crops in village farmland"
                loading="lazy"
              />
            </div>
            <h3>Direct from Indian Villages</h3>
            <p>Verified harvests grown by local smallholder farmers across rural districts.</p>
          </article>

          <article className="card">
            <div className="media-frame">
              <img
                src="/images/photo-tractor.jpg"
                alt="Tractor preparing rural farmland for fresh seasonal planting"
                loading="lazy"
              />
            </div>
            <h3>Farm-to-Crate Freshness</h3>
            <p>Sorted, graded, and packed directly at the farm for reliable wholesale quality.</p>
          </article>

          <article className="card">
            <div className="media-frame">
              <img
                src="/images/photo-rice-wheat.jpg"
                alt="Lush green paddy and golden grain fields ready for bulk procurement"
                loading="lazy"
              />
            </div>
            <h3>Bulk Buyer Ready</h3>
            <p>Message farmers directly to inspect stock quantities and arrange direct pickup.</p>
          </article>
        </div>
      </section>

      <div className="filter-bar">
        <input
          type="text"
          className="form-control"
          placeholder="Search crop, city, or farmer..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />

        <select
          className="form-control"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {CROP_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              Category: {cat}
            </option>
          ))}
        </select>

        <select className="form-control" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Sort: Newest</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
        </select>
      </div>

      {loading ? (
        <p>Loading crop listings...</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <p>No crop listings match your search filters.</p>
        </div>
      ) : (
        <div className="products-grid">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isOwner={user?.uid === product.farmerId}
              onMessageFarmer={handleMessageFarmer}
            />
          ))}
        </div>
      )}
    </main>
  );
}
