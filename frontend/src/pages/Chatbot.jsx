import { useEffect, useRef, useState } from "react";
import { Send, Trash2 } from "lucide-react";
import LanguageSelector from "../components/LanguageSelector";
import { useAuth } from "../context/AuthContext";
import { streamChatMessage } from "../services/api";

const STARTER_PROMPTS = {
  en: [
    "How do I control whiteflies on tomato naturally?",
    "Best fertilizer and irrigation schedule for paddy?",
    "Seasonal farming tips for Kharif vegetables?",
  ],
  kn: [
    "ಟೊಮೆಟೊ ಬೆಳೆಯಲ್ಲಿ ಕೀಟ ನಿಯಂತ್ರಣ ಹೇಗೆ ಮಾಡುವುದು?",
    "ಭತ್ತದ ಬೆಳೆಗೆ ಉತ್ತಮ ನೀರಾವರಿ ಮತ್ತು ಗೊಬ್ಬರ ಸಮಯ ಯಾವುದು?",
    "ಮುಂಗಾರು ಹಂಗಾಮಿನ ತರಕಾರಿ ಬೇಸಾಯ ಸಲಹೆಗಳು?",
  ],
  hi: [
    "टमाटर की फसल में कीट नियंत्रण कैसे करें?",
    "धान की सिंचाई और खाद का सही समय क्या है?",
    "खरीफ मौसम में सब्जियों की खेती के सुझाव?",
  ],
  te: [
    "టమోటా పంటలో పురుగుల నివారణ ఎలా చేయాలి?",
    "వరి పంటకు నీరు మరియు ఎరువులు వేయడానికి సరైన సమయం ఏది?",
    "ఖరీఫ్ సీజన్‌లో కూరగాయల సాగు సూచనలు?",
  ],
};

const WELCOME_MESSAGE = {
  id: "welcome",
  sender: "ai",
  text: "Namaste! Ask me about crop growing, fertilizer & irrigation practices, or seasonal farming in English, Kannada, Hindi, or Telugu.",
};

const MAX_CONTEXT_TURNS = 4;
const MAX_CONTEXT_CHARS = 300;

function buildCompactHistory(messagesList) {
  return messagesList
    .filter((m) => m.id !== "welcome" && m.text && m.text.trim())
    .slice(-MAX_CONTEXT_TURNS)
    .map((m) => ({
      sender: m.sender,
      text:
        m.text.length > MAX_CONTEXT_CHARS
          ? `${m.text.slice(0, MAX_CONTEXT_CHARS)}...`
          : m.text,
    }));
}

export default function Chatbot() {
  const { user, getAuthToken } = useAuth();
  const historyKey = `agriconnect_ai_chat_history_${user?.uid || "guest"}`;

  const [language, setLanguage] = useState(user?.preferredLanguage || "en");
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(historyKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore invalid local storage state
    }
    return [WELCOME_MESSAGE];
  });
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [waitingFirstChunk, setWaitingFirstChunk] = useState(false);
  const [error, setError] = useState("");

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const chatMessagesRef = useRef(null);

  useEffect(() => {
    try {
      const completed = messages.filter((m) => !m.streaming);
      localStorage.setItem(historyKey, JSON.stringify(completed.slice(-30)));
    } catch {
      // Ignore quota errors
    }
  }, [historyKey, messages]);

  useEffect(() => {
    const container = chatMessagesRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, waitingFirstChunk]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  function handleClearHistory() {
    abortControllerRef.current?.abort();
    inFlightRef.current = false;
    setSending(false);
    setWaitingFirstChunk(false);
    setError("");
    setMessages([WELCOME_MESSAGE]);
    localStorage.removeItem(historyKey);
  }

  async function submitMessage(textToSend) {
    const trimmed = textToSend.trim();
    if (!trimmed || inFlightRef.current) return;

    inFlightRef.current = true;
    setError("");
    setSending(true);
    setWaitingFirstChunk(true);

    const now = Date.now();
    const userMsg = { id: `u-${now}`, sender: "user", text: trimmed };
    const aiMsgId = `a-${now + 1}`;
    const compactHistory = buildCompactHistory(messages);

    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let streamStarted = false;

    try {
      const token = await getAuthToken();
      await streamChatMessage({
        message: trimmed,
        history: compactHistory,
        language,
        token,
        signal: controller.signal,
        onChunk: (_chunk, accumulated) => {
          if (!streamStarted) {
            streamStarted = true;
            setWaitingFirstChunk(false);
            setMessages((prev) => [
              ...prev,
              { id: aiMsgId, sender: "ai", text: accumulated, streaming: true },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId ? { ...m, text: accumulated } : m
              )
            );
          }
        },
      });

      if (streamStarted) {
        setMessages((prev) =>
          prev.map((m) => (m.id === aiMsgId ? { ...m, streaming: false } : m))
        );
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        setError(err.message || "Could not get reply from AI assistant.");
      }
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
      setWaitingFirstChunk(false);
      setSending(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitMessage(input);
  }

  const prompts = STARTER_PROMPTS[language] || STARTER_PROMPTS.en;

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>AI Farming Assistant</h1>
          <p className="page-subtitle">
            Crop-growing, fertilizer, irrigation, and seasonal guidance in Kannada, English, Hindi, and Telugu.
          </p>
        </div>
        <LanguageSelector value={language} onChange={setLanguage} id="chatbot-lang" />
      </div>

      <div className="ai-hero-strip">
        <img
          src="/images/farmers-working.jpg"
          alt="Indian farmers inspecting healthy crops in the field"
          loading="lazy"
        />
        <div>
          <strong style={{ color: "var(--primary-green-dark)", fontSize: "1.05rem" }}>
            24/7 Multilingual Farming Advisor
          </strong>
          <p className="page-subtitle" style={{ marginTop: "4px" }}>
            Tap a starter question below or type your own question about soil, watering, pests, or seasonal planting.
          </p>
        </div>
      </div>

      <div className="chip-row">
        {prompts.map((promptText, idx) => (
          <button
            key={idx}
            type="button"
            className="chip-btn"
            disabled={sending}
            onClick={() => submitMessage(promptText)}
          >
            {promptText}
          </button>
        ))}
      </div>

      {error && <div className="alert-error">{error}</div>}

      <section className="chat-window" style={{ height: "500px" }}>
        <div className="chat-header">
          <strong>AgriConnect AI Advisor</strong>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="badge">Language: {language.toUpperCase()}</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleClearHistory}>
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>

        <div className="chat-messages" ref={chatMessagesRef}>
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-bubble ${msg.sender === "user" ? "mine" : "theirs"}`}
            >
              {msg.text}
            </div>
          ))}
          {waitingFirstChunk && (
            <div className="chat-bubble theirs" style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <span className="spinner" />
              <span>AgriConnect AI is thinking...</span>
            </div>
          )}
        </div>

        <form className="chat-input-bar" onSubmit={handleFormSubmit}>
          <input
            type="text"
            className="form-control"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your farming question..."
          />
          <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
            {sending ? <span className="spinner" /> : <Send size={16} />}
            Send
          </button>
        </form>
      </section>
    </main>
  );
}
