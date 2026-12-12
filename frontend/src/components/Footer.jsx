import { Link } from "react-router-dom";
import { Sprout } from "lucide-react";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-content">
        <div className="footer-brand">
          <Sprout size={19} />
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
