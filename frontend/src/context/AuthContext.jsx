import { createContext, useContext, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "../firebase/config";
import { SEED_USERS } from "../data/seedData";

const AuthContext = createContext(null);

const USERS_STORAGE_KEY = "agriconnect_users";
const SESSION_STORAGE_KEY = "agriconnect_session";

function getLocalUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(SEED_USERS));
      return SEED_USERS;
    }
    return JSON.parse(raw);
  } catch {
    return SEED_USERS;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFirebaseConfigured && auth && db) {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!firebaseUser) {
          setUser(null);
          setLoading(false);
          return;
        }
        try {
          const userSnap = await getDoc(doc(db, "users", firebaseUser.uid));
          const profile = userSnap.exists() ? userSnap.data() : {};
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            name: profile.name || firebaseUser.email?.split("@")[0] || "User",
            role: profile.role || "farmer",
            location: profile.location || "",
            phone: profile.phone || "",
            preferredLanguage: profile.preferredLanguage || "en",
          });
        } catch {
          setUser(null);
        } finally {
          setLoading(false);
        }
      });
      return () => unsubscribe();
    }

    // Local Demo Mode session restoration
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        setUser(JSON.parse(saved));
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  async function register({ name, email, password, role, location, phone, preferredLanguage }) {
    if (isFirebaseConfigured && auth && db) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const profile = {
        name,
        email,
        role,
        location,
        phone,
        preferredLanguage: preferredLanguage || "en",
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "users", cred.user.uid), profile);
      const fullUser = { uid: cred.user.uid, ...profile };
      setUser(fullUser);
      return fullUser;
    }

    // Local Demo Mode registration
    const users = getLocalUsers();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      throw new Error("An account with this email already exists.");
    }
    const newUser = {
      uid: `${role}-${Date.now()}`,
      name,
      email,
      password,
      role,
      location,
      phone,
      preferredLanguage: preferredLanguage || "en",
    };
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify([...users, newUser]));
    const { password: _pwd, ...safeUser } = newUser;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeUser));
    setUser(safeUser);
    return safeUser;
  }

  async function login({ email, password }) {
    if (isFirebaseConfigured && auth && db) {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const userSnap = await getDoc(doc(db, "users", cred.user.uid));
      const profile = userSnap.exists() ? userSnap.data() : {};
      const fullUser = {
        uid: cred.user.uid,
        email: cred.user.email,
        name: profile.name || "User",
        role: profile.role || "farmer",
        location: profile.location || "",
        phone: profile.phone || "",
        preferredLanguage: profile.preferredLanguage || "en",
      };
      setUser(fullUser);
      return fullUser;
    }

    // Local Demo Mode login
    const users = getLocalUsers();
    const matched = users.find(
      (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password
    );
    if (!matched) {
      throw new Error("Invalid email or password.");
    }
    const { password: _pwd, ...safeUser } = matched;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeUser));
    setUser(safeUser);
    return safeUser;
  }

  async function logout() {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
    setUser(null);
  }

  async function getAuthToken() {
    if (isFirebaseConfigured && auth?.currentUser) {
      return auth.currentUser.getIdToken();
    }
    if (!user) return "";
    return `demo-token:${user.uid}:${user.role}:${user.name}`;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseConfigured,
        register,
        login,
        logout,
        getAuthToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
