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
      <div className="page-header">
        <div>
          <h1>Agricultural Product Marketplace</h1>
          <p className="page-subtitle">
            Browse farm-fresh produce listed directly by local farmers.
          </p>
        </div>
      </div>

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
