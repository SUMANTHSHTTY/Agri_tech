const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const DEFAULT_AI_TIMEOUT_MS = 25000;

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_AI_TIMEOUT_MS) {
  const controller = new AbortController();
  const externalSignal = options.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new Error("Request timed out. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function consumeSseResponse(response, onChunk, fallbackError) {
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    let message = fallbackError;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }

  // Fallback if backend returned a plain JSON response
  if (!contentType.includes("text/event-stream") || !response.body) {
    const data = await response.json();
    if (data?.reply && onChunk) onChunk(data.reply);
    return data;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullReply = "";
  let meta = { language: "en", mode: "gemini" };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const rawEvent of events) {
      for (const line of rawEvent.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        const payloadText = line.slice(6).trim();
        if (!payloadText) continue;

        const payload = JSON.parse(payloadText);
        if (payload.error) {
          throw new Error(payload.error);
        }
        if (payload.chunk) {
          fullReply += payload.chunk;
          if (onChunk) onChunk(payload.chunk, fullReply);
        }
        if (payload.done) {
          meta = {
            language: payload.language || meta.language,
            mode: payload.mode || meta.mode,
          };
        }
      }
    }
  }

  return { reply: fullReply, ...meta };
}

/**
 * Calls the Flask backend /api/health endpoint to confirm connectivity.
 */
export async function checkBackendHealth() {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/health`, {}, 8000);
  if (!response.ok) {
    throw new Error(`Backend responded with status ${response.status}`);
  }
  return response.json();
}

export async function detectCropDisease({ file, cropName, language, token, signal }) {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("cropName", cropName || "");
  formData.append("language", language || "en");

  const response = await fetchWithTimeout(
    `${API_BASE_URL}/api/disease-detect`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      signal,
    },
    30000
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Disease analysis failed.");
  }
  return data;
}

export async function getFertilizerAdvice({ crop, soilType, growthStage, areaAcres, language, token, signal }) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/fertilizer-advice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ crop, soilType, growthStage, areaAcres, language }),
    signal,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Fertilizer request failed.");
  }
  return data;
}

export async function sendChatMessage({ message, history, language, token, signal }) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, history, language }),
    signal,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Chat request failed.");
  }
  return data;
}

export async function streamChatMessage({ message, history, language, token, onChunk, signal }) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, history, language }),
    signal,
  });

  return consumeSseResponse(response, onChunk, "Chat request failed.");
}

export async function fetchPriceComparison(crop = "") {
  const query = crop ? `?crop=${encodeURIComponent(crop)}` : "";
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/price-comparison${query}`, {}, 10000);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Could not load price comparison.");
  }
  return data;
}

export async function getCropRecommendations({
  soilType,
  location,
  season,
  waterAvailability,
  availableLand,
  language,
  token,
  signal,
}) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/crop-recommendations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      soilType,
      location,
      season,
      waterAvailability,
      availableLand,
      language,
    }),
    signal,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Could not fetch crop recommendations.");
  }
  return data;
}

export async function askMarketAssistant({ question, listings, language, token, signal }) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/market-assistant`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ question, listings, language }),
    signal,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Market assistant request failed.");
  }
  return data;
}

export async function streamMarketAssistant({ question, listings, language, token, onChunk, signal }) {
  const response = await fetchWithTimeout(`${API_BASE_URL}/api/market-assistant/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ question, listings, language }),
    signal,
  });

  return consumeSseResponse(response, onChunk, "Market assistant request failed.");
}

export async function uploadProductImageToBackend({ file, token }) {
  const formData = new FormData();
  formData.append("image", file);

  const response = await fetch(`${API_BASE_URL}/api/products/upload-image`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Image upload failed.");
  }
  return data;
}
