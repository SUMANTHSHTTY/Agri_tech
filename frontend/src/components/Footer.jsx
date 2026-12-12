import { Link } from "react-router-dom";
import { Sprout } from "lucide-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-content">
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 600, color: "var(--primary-green-dark)" }}>
          <Sprout size={18} />
          <span>AgriConnect AI — Direct Farm Marketplace &amp; Crop Intelligence</span>
        </div>

        <div className="footer-links">
          <Link to="/">Home</Link>
          <Link to="/marketplace">Marketplace</Link>
          <Link to="/price-comparison">Prices &amp; Market AI</Link>
          <Link to="/about">About Us</Link>
        </div>
      </div>
    </footer>
  );
}
