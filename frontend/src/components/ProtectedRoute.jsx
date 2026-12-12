import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Restricts access to authenticated users and optionally checks user role.
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="container page-section">
        <p>Loading your account...</p>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback = user.role === "farmer" ? "/farmer-dashboard" : "/buyer-dashboard";
    return <Navigate to={fallback} replace />;
  }

  return children;
}
