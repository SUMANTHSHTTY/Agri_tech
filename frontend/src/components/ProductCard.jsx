import { useState } from "react";
import { MapPin, MessageCircle } from "lucide-react";

const FALLBACK_CROP_IMAGE = "/images/crop-placeholder.jpg";

const LEGACY_SVG_TO_PHOTO = {
  "/images/crop-tomato.svg": "/images/crop-tomato.jpg",
  "/images/crop-rice.svg": "/images/crop-rice.jpg",
  "/images/crop-onion.svg": "/images/crop-onion.jpg",
  "/images/crop-chilli.svg": "/images/crop-chilli.jpg",
  "/images/crop-banana.svg": "/images/crop-banana.jpg",
  "/images/crop-turmeric.svg": "/images/crop-turmeric.jpg",
  "/images/crop-placeholder.svg": FALLBACK_CROP_IMAGE,
};

export default function ProductCard({
  product,
  onMessageFarmer,
  onEdit,
  onDelete,
  isOwner = false,
}) {
  const [imgError, setImgError] = useState(false);
  const rawUrl = LEGACY_SVG_TO_PHOTO[product.imageUrl] || product.imageUrl;
  const displayImage = !imgError && rawUrl ? rawUrl : FALLBACK_CROP_IMAGE;

  return (
    <article className="product-card">
      <div className="product-thumb">
        <img
          src={displayImage}
          alt={`${product.cropName} from ${product.location || "local farm"}`}
          loading="lazy"
          onError={() => setImgError(true)}
        />
      </div>

      <div className="product-body">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
          <h3 style={{ margin: 0 }}>{product.cropName}</h3>
          <span className="badge">{product.category}</span>
        </div>

        <div className="product-price">
          ₹{product.pricePerKg} <span style={{ fontSize: "0.85rem", fontWeight: 500 }}>/ kg</span>
        </div>

        <div className="product-meta">
          Available: <strong>{product.quantityKg} kg</strong> • Seller:{" "}
          <strong>{product.farmerName}</strong>
        </div>

        <div className="product-meta" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <MapPin size={14} />
          <span>{product.location}</span>
        </div>

        {product.description && (
          <p style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>{product.description}</p>
        )}

        <div className="product-actions">
          {isOwner ? (
            <>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(product)}>
                Edit
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => onDelete(product.id)}
              >
                Delete
              </button>
            </>
          ) : (
            onMessageFarmer && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: "100%" }}
                onClick={() => onMessageFarmer(product)}
              >
                <MessageCircle size={15} />
                Message Farmer
              </button>
            )
          )}
        </div>
      </div>
    </article>
  );
}
