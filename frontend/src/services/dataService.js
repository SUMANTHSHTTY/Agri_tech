import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, isFirebaseConfigured, storage } from "../firebase/config";
import { SEED_CONVERSATIONS, SEED_PRODUCTS } from "../data/seedData";
import { uploadProductImageToBackend } from "./api";

const PRODUCTS_STORAGE_KEY = "agriconnect_products";
const CONVERSATIONS_STORAGE_KEY = "agriconnect_conversations";
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * Validate and upload a product image to Firebase Storage (when configured)
 * or securely to the Python Flask backend upload endpoint.
 */
export async function uploadProductImage(file, farmerId, token = "") {
  if (!file) return "";

  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    throw new Error("Unsupported format. Please upload a JPG, JPEG, PNG, or WebP image.");
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("Image file is too large. Maximum allowed size is 5 MB.");
  }

  if (isFirebaseConfigured && storage) {
    const safeName = `${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
    const storageRef = ref(storage, `products/${farmerId}/${safeName}`);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  }

  const uploaded = await uploadProductImageToBackend({ file, token });
  return uploaded.imageUrl;
}

/**
 * Fetch all crop listings (Firestore when configured, localStorage otherwise).
 */
export async function listProducts() {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, "products"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const items = readLocal(PRODUCTS_STORAGE_KEY, SEED_PRODUCTS);
  // Ensure existing localStorage seed items pick up their default unique crop images
  const seedImageMap = new Map(SEED_PRODUCTS.map((s) => [s.id, s.imageUrl]));
  const hydrated = items.map((item) =>
    !item.imageUrl && seedImageMap.get(item.id)
      ? { ...item, imageUrl: seedImageMap.get(item.id) }
      : item
  );
  return [...hydrated].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createProduct(productData) {
  if (isFirebaseConfigured && db) {
    const docRef = await addDoc(collection(db, "products"), {
      ...productData,
      createdAt: new Date().toISOString(),
      serverCreatedAt: serverTimestamp(),
    });
    return { id: docRef.id, ...productData };
  }

  const items = readLocal(PRODUCTS_STORAGE_KEY, SEED_PRODUCTS);
  const newProduct = {
    ...productData,
    id: `prod-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  writeLocal(PRODUCTS_STORAGE_KEY, [newProduct, ...items]);
  return newProduct;
}

export async function updateProduct(productId, updates) {
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, "products", productId), updates);
    return { id: productId, ...updates };
  }

  const items = readLocal(PRODUCTS_STORAGE_KEY, SEED_PRODUCTS);
  const updated = items.map((item) =>
    item.id === productId ? { ...item, ...updates } : item
  );
  writeLocal(PRODUCTS_STORAGE_KEY, updated);
  return updated.find((item) => item.id === productId);
}

export async function deleteProduct(productId) {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, "products", productId));
    return;
  }

  const items = readLocal(PRODUCTS_STORAGE_KEY, SEED_PRODUCTS);
  writeLocal(
    PRODUCTS_STORAGE_KEY,
    items.filter((item) => item.id !== productId)
  );
}

/**
 * Find or create a conversation between a buyer and farmer for a specific crop listing.
 */
export async function startOrGetConversation({ product, buyer }) {
  const convId = `conv-${product.id}-${buyer.uid}`;

  if (isFirebaseConfigured && db) {
    const convRef = doc(db, "conversations", convId);
    await setDoc(
      convRef,
      {
        productId: product.id,
        cropName: product.cropName,
        farmerId: product.farmerId,
        farmerName: product.farmerName,
        buyerId: buyer.uid,
        buyerName: buyer.name,
        participants: [product.farmerId, buyer.uid],
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return convId;
  }

  const conversations = readLocal(CONVERSATIONS_STORAGE_KEY, SEED_CONVERSATIONS);
  const existing = conversations.find((c) => c.id === convId);
  if (!existing) {
    const newConv = {
      id: convId,
      productId: product.id,
      cropName: product.cropName,
      farmerId: product.farmerId,
      farmerName: product.farmerName,
      buyerId: buyer.uid,
      buyerName: buyer.name,
      lastMessage: "Started conversation",
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    writeLocal(CONVERSATIONS_STORAGE_KEY, [newConv, ...conversations]);
  }
  return convId;
}

export async function listUserConversations(userId) {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, "conversations"),
      where("participants", "array-contains", userId)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  }

  const conversations = readLocal(CONVERSATIONS_STORAGE_KEY, SEED_CONVERSATIONS);
  return conversations
    .filter((c) => c.farmerId === userId || c.buyerId === userId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export function subscribeToMessages(conversationId, onMessages) {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, "conversations", conversationId, "messages"),
      orderBy("createdAt", "asc")
    );
    return onSnapshot(q, (snapshot) => {
      onMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }

  const conversations = readLocal(CONVERSATIONS_STORAGE_KEY, SEED_CONVERSATIONS);
  const conv = conversations.find((c) => c.id === conversationId);
  onMessages(conv ? conv.messages || [] : []);
  return () => {};
}

export async function sendDirectMessage({ conversationId, sender, text }) {
  const createdAt = new Date().toISOString();

  if (isFirebaseConfigured && db) {
    await addDoc(collection(db, "conversations", conversationId, "messages"), {
      senderId: sender.uid,
      senderName: sender.name,
      text,
      createdAt,
    });
    await updateDoc(doc(db, "conversations", conversationId), {
      lastMessage: text,
      updatedAt: createdAt,
    });
    return;
  }

  const conversations = readLocal(CONVERSATIONS_STORAGE_KEY, SEED_CONVERSATIONS);
  const updated = conversations.map((c) => {
    if (c.id !== conversationId) return c;
    const msg = {
      id: `msg-${Date.now()}`,
      senderId: sender.uid,
      senderName: sender.name,
      text,
      createdAt,
    };
    return {
      ...c,
      lastMessage: text,
      updatedAt: createdAt,
      messages: [...(c.messages || []), msg],
    };
  });
  writeLocal(CONVERSATIONS_STORAGE_KEY, updated);
}
