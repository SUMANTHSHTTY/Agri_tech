import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Send } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  listUserConversations,
  sendDirectMessage,
  subscribeToMessages,
} from "../services/dataService";

export default function Messages() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialConvId = searchParams.get("conv");

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(initialConvId || "");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    async function loadConversations() {
      const list = await listUserConversations(user.uid);
      setConversations(list);
      if (!activeConvId && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    }
    loadConversations();
  }, [user.uid, refreshTick]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const unsubscribe = subscribeToMessages(activeConvId, setMessages);
    return () => unsubscribe();
  }, [activeConvId, refreshTick]);

  const activeConv = conversations.find((c) => c.id === activeConvId);

  async function handleSend(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeConvId) return;

    setDraft("");
    await sendDirectMessage({
      conversationId: activeConvId,
      sender: user,
      text,
    });
    setRefreshTick((t) => t + 1);
  }

  return (
    <main className="container page-section">
      <div className="page-header">
        <div>
          <h1>Direct Farmer–Buyer Messages</h1>
          <p className="page-subtitle">
            Discuss crop quality, bulk pricing, and pickup directly without middlemen.
          </p>
        </div>
      </div>

      <div className="chat-layout">
        <aside className="chat-sidebar">
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border-light)", fontWeight: 700 }}>
            Conversations ({conversations.length})
          </div>

          {conversations.length === 0 ? (
            <p style={{ padding: "16px", color: "var(--text-muted)", fontSize: "0.9rem" }}>
              No messages yet. Visit the Marketplace and click &quot;Message Farmer&quot; on any crop.
            </p>
          ) : (
            conversations.map((conv) => {
              const otherName = user.uid === conv.farmerId ? conv.buyerName : conv.farmerName;
              return (
                <div
                  key={conv.id}
                  className={`chat-thread-item ${conv.id === activeConvId ? "active" : ""}`}
                  onClick={() => setActiveConvId(conv.id)}
                >
                  <div style={{ fontWeight: 700 }}>{otherName}</div>
                  <div style={{ fontSize: "0.82rem", color: "var(--primary-green-dark)" }}>
                    Crop: {conv.cropName}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {conv.lastMessage}
                  </div>
                </div>
              );
            })
          )}
        </aside>

        <section className="chat-window">
          {activeConv ? (
            <>
              <div className="chat-header">
                <div>
                  <strong>
                    {user.uid === activeConv.farmerId ? activeConv.buyerName : activeConv.farmerName}
                  </strong>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                    Discussing: {activeConv.cropName}
                  </div>
                </div>
                <span className="badge">Direct Chat</span>
              </div>

              <div className="chat-messages">
                {messages.length === 0 ? (
                  <p style={{ color: "var(--text-muted)", textAlign: "center", marginTop: "40px" }}>
                    Say hello to start negotiating!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === user.uid;
                    return (
                      <div key={msg.id} className={`chat-bubble ${isMine ? "mine" : "theirs"}`}>
                        <div style={{ fontSize: "0.72rem", opacity: 0.8, marginBottom: "2px" }}>
                          {msg.senderName}
                        </div>
                        {msg.text}
                      </div>
                    );
                  })
                )}
              </div>

              <form className="chat-input-bar" onSubmit={handleSend}>
                <input
                  type="text"
                  className="form-control"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write your message..."
                />
                <button type="submit" className="btn btn-primary">
                  <Send size={16} />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div style={{ margin: "auto", color: "var(--text-muted)", padding: "24px" }}>
              Select a conversation on the left to view messages.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
