import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { CROP_CATEGORIES } from "../data/seedData";
import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  uploadProductImage,
} from "../services/dataService";

const EMPTY_FORM = {
  cropName: "",
  category: "Vegetables",
  pricePerKg: "",
  quantityKg: "",
  location: "",
  description: "",
  imageUrl: "",
};

export default function ManageListings() {
  const { user, getAuthToken } = useAuth();

  const [myProducts, setMyProducts] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM, location: user.location || "" });
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function refreshListings() {
    const all = await listProducts();
    setMyProducts(all.filter((p) => p.farmerId === user.uid));
  }

  useEffect(() => {
    refreshListings();
  }, [user.uid]);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleImageSelect(e) {
    const file = e.target.files?.[0];
    setError("");
    if (!file) {
      return;
    }

    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setError("Please select a JPG, JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be 5 MB or less.");
      return;
    }

    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function clearSelectedImage() {
    setImageFile(null);
    setPreviewUrl("");
    handleChange("imageUrl", "");
  }

  function startEdit(product) {
    setEditingId(product.id);
    setForm({
      cropName: product.cropName,
      category: product.category,
      pricePerKg: String(product.pricePerKg),
      quantityKg: String(product.quantityKg),
      location: product.location,
      description: product.description || "",
      imageUrl: product.imageUrl || "",
    });
    setImageFile(null);
    setPreviewUrl(product.imageUrl || "");
    setStatusMsg("");
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, location: user.location || "" });
    setImageFile(null);
    setPreviewUrl("");
  }

  async function handleDelete(productId) {
    await deleteProduct(productId);
    setStatusMsg("Listing deleted.");
    await refreshListings();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setStatusMsg("");
    setSaving(true);

    try {
      let finalImageUrl = form.imageUrl;
      if (imageFile) {
        const token = await getAuthToken();
        finalImageUrl = await uploadProductImage(imageFile, user.uid, token);
      }

      const payload = {
        cropName: form.cropName.trim(),
        category: form.category,
        pricePerKg: Number(form.pricePerKg),
        quantityKg: Number(form.quantityKg),
        location: form.location.trim(),
        description: form.description.trim(),
        imageUrl: finalImageUrl,
        farmerId: user.uid,
        farmerName: user.name,
      };

      if (editingId) {
        await updateProduct(editingId, payload);
        setStatusMsg("Crop listing and photo updated!");
      } else {
        await createProduct(payload);
        setStatusMsg("New crop listing added to the marketplace!");
      }

      cancelEdit();
      await refreshListings();
    } catch (err) {
      setError(err.message || "Could not save listing.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>Manage My Crop Listings</h1>
          <p className="page-subtitle">
            Add, update, or remove crops you are selling directly, with real product photos.
          </p>
        </div>
      </div>

      <div className="two-col-grid">
        <section className="card">
          <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
            {editingId ? "Edit Crop Listing" : "Add New Crop Listing"}
          </h2>

          {error && <div className="alert-error">{error}</div>}
          {statusMsg && <div className="alert-success">{statusMsg}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="crop-name">Crop Name</label>
              <input
                id="crop-name"
                type="text"
                className="form-control"
                value={form.cropName}
                onChange={(e) => handleChange("cropName", e.target.value)}
                placeholder="e.g. Tomato, Rice (Paddy), Onion"
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="crop-category">Category</label>
                <select
                  id="crop-category"
                  className="form-control"
                  value={form.category}
                  onChange={(e) => handleChange("category", e.target.value)}
                >
                  {CROP_CATEGORIES.filter((c) => c !== "All").map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="crop-location">Location</label>
                <input
                  id="crop-location"
                  type="text"
                  className="form-control"
                  value={form.location}
                  onChange={(e) => handleChange("location", e.target.value)}
                  placeholder="Village / District"
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="crop-price">Price (₹ per kg)</label>
                <input
                  id="crop-price"
                  type="number"
                  min="1"
                  className="form-control"
                  value={form.pricePerKg}
                  onChange={(e) => handleChange("pricePerKg", e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="crop-qty">Quantity (kg)</label>
                <input
                  id="crop-qty"
                  type="number"
                  min="1"
                  className="form-control"
                  value={form.quantityKg}
                  onChange={(e) => handleChange("quantityKg", e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="crop-desc">Description</label>
              <textarea
                id="crop-desc"
                rows="3"
                className="form-control"
                value={form.description}
                onChange={(e) => handleChange("description", e.target.value)}
                placeholder="Quality grade, harvest date, packaging details..."
              />
            </div>

            <div className="form-group">
              <label htmlFor="crop-image">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <ImagePlus size={16} />
                  Crop Photo (JPG, PNG, WebP • Max 5 MB)
                </span>
              </label>
              <input
                id="crop-image"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="form-control"
                onChange={handleImageSelect}
              />
            </div>

            {previewUrl && (
              <div className="upload-preview-box">
                <img
                  src={previewUrl}
                  alt="Product preview before upload"
                  loading="lazy"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={clearSelectedImage}
                  style={{ marginTop: "8px" }}
                >
                  <X size={14} />
                  Remove Image
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Uploading & Saving..." : editingId ? "Update Listing" : "Publish Listing"}
              </button>
              {editingId && (
                <button type="button" className="btn btn-outline" onClick={cancelEdit}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section>
          <h2 style={{ marginBottom: "14px", color: "var(--primary-green-dark)" }}>
            My Published Crops ({myProducts.length})
          </h2>

          {myProducts.length === 0 ? (
            <div className="card">
              <p>You haven&apos;t added any crops yet. Use the form to publish your first listing.</p>
            </div>
          ) : (
            <div className="products-grid">
              {myProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isOwner
                  onEdit={startEdit}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
