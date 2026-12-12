import { Link, useNavigate } from "react-router-dom";
import { LogOut, Sprout } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { user, logout, isFirebaseConfigured } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  const dashboardPath = user?.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard";

  return (
    <>
      {!isFirebaseConfigured && (
        <div className="mode-banner">
          Running in <strong>Local Demo Mode</strong> (mock/localStorage data). Add Firebase keys in{" "}
          <code>frontend/.env</code> anytime to switch to live Cloud Firestore &amp; Auth.
        </div>
      )}

      <header className="navbar">
        <div className="container navbar-content">
          <Link to="/" className="brand">
            <Sprout size={26} />
            <span>AgriConnect AI</span>
          </Link>

          <nav className="nav-links">
            <Link to="/marketplace">Marketplace</Link>
            <Link to="/price-comparison">Prices &amp; Market AI</Link>
            <Link to="/about">About Us</Link>

            {user ? (
              <>
                <Link to={dashboardPath}>Dashboard</Link>
                {user.role === "farmer" && <Link to="/manage-listings">My Crops</Link>}
                <Link to="/crop-recommendations">Crop AI</Link>
                <Link to="/disease-detector">Disease AI</Link>
                <Link to="/fertilizer-assistant">Fertilizer AI</Link>
                <Link to="/chatbot">Chatbot</Link>
                <Link to="/messages">Messages</Link>

                <span className="badge" style={{ textTransform: "capitalize" }}>
                  {user.name} ({user.role})
                </span>

                <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                  <LogOut size={14} />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm">
                  Login
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}
