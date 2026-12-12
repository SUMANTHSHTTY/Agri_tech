import { BrowserRouter, Route, Routes } from "react-router-dom";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import AboutUs from "./pages/AboutUs";
import BuyerDashboard from "./pages/BuyerDashboard";
import Chatbot from "./pages/Chatbot";
import CropRecommendations from "./pages/CropRecommendations";
import DiseaseDetector from "./pages/DiseaseDetector";
import FarmerDashboard from "./pages/FarmerDashboard";
import FertilizerAssistant from "./pages/FertilizerAssistant";
import Home from "./pages/Home";
import Login from "./pages/Login";
import ManageListings from "./pages/ManageListings";
import Marketplace from "./pages/Marketplace";
import Messages from "./pages/Messages";
import PriceComparison from "./pages/PriceComparison";
import Register from "./pages/Register";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<AboutUs />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/price-comparison" element={<PriceComparison />} />

          <Route
            path="/farmer-dashboard"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <FarmerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manage-listings"
            element={
              <ProtectedRoute allowedRoles={["farmer"]}>
                <ManageListings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/buyer-dashboard"
            element={
              <ProtectedRoute allowedRoles={["buyer"]}>
                <BuyerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crop-recommendations"
            element={
              <ProtectedRoute>
                <CropRecommendations />
              </ProtectedRoute>
            }
          />
          <Route
            path="/disease-detector"
            element={
              <ProtectedRoute>
                <DiseaseDetector />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fertilizer-assistant"
            element={
              <ProtectedRoute>
                <FertilizerAssistant />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chatbot"
            element={
              <ProtectedRoute>
                <Chatbot />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <Messages />
              </ProtectedRoute>
            }
          />
        </Routes>
        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}
