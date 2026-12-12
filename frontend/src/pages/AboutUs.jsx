import { Link } from "react-router-dom";
import { Globe, HeartHandshake, Leaf, ShieldCheck } from "lucide-react";

export default function AboutUs() {
  return (
    <main className="container page-section">
      <section className="page-hero-banner">
        <img
          src="/images/photo-rice-wheat.jpg"
          alt="Lush rice paddy and golden wheat fields across rural India"
          className="page-hero-bg"
        />
        <div className="page-hero-scrim">
          <div>
            <h1>About AgriConnect AI</h1>
            <p className="page-subtitle">
              Empowering small-scale farmers with direct market access and multilingual AI guidance.
            </p>
          </div>
          <Link to="/marketplace" className="btn btn-primary">
            Explore Marketplace
          </Link>
        </div>
      </section>

      <section className="two-col-grid" style={{ marginBottom: "36px" }}>
        <article className="card">
          <div className="media-frame">
            <img
              src="/images/photo-organic-farm.jpg"
              alt="Sustainable organic agriculture crop beds with lush greenery"
              loading="lazy"
            />
          </div>
          <h3>Our Mission &amp; Team</h3>
          <p>
            Built for small and marginal farmers, AgriConnect AI brings together agronomists,
            student engineers, and local farming cooperatives to eliminate middlemen and put
            practical crop intelligence directly into farmers&apos; hands.
          </p>
        </article>

        <article className="card">
          <div className="media-frame">
            <img
              src="/images/farmers-working.jpg"
              alt="Indian farmers inspecting healthy green crops together in the field"
              loading="lazy"
            />
          </div>
          <h3>Our Farming Community</h3>
          <p>
            From Mandya and Mysuru to Hubballi and Guntur, farmers connect directly with local
            retailers, wholesalers, and families—negotiating transparent prices and sharing
            fresh produce faster.
          </p>
        </article>
      </section>

      <section className="features-grid" style={{ paddingTop: 0 }}>
        <article className="card">
          <HeartHandshake size={26} color="currentColor" />
          <h3>Direct Farmer-Buyer Trust</h3>
          <p>Zero hidden commissions—farmers set fair rates and chat directly with buyers.</p>
        </article>

        <article className="card">
          <Leaf size={26} color="currentColor" />
          <h3>Practical Crop Science</h3>
          <p>Gemini-powered leaf disease checks, fertilizer plans, and seasonal crop selection.</p>
        </article>

        <article className="card">
          <Globe size={26} color="currentColor" />
          <h3>Regional Languages</h3>
          <p>Supports Kannada, English, Hindi, and Telugu so every farmer feels at home.</p>
        </article>

        <article className="card">
          <ShieldCheck size={26} color="currentColor" />
          <h3>Honest &amp; Grounded Data</h3>
          <p>Market insights rely strictly on real platform listings and benchmark ranges.</p>
        </article>
      </section>
    </main>
  );
}
