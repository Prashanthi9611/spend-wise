import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, Sparkles, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { generateAssistantReply } from '../services/aiAssistantService';

const QUICK_PROMPTS = [
  'Check my budget status',
  'Where did I spend most?',
  'How do email alerts work?',
  'Help with SMS / CSV import',
  'Give me savings tips',
];

function renderFormattedText(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function AiChatbot() {
  const { user, transactions, budgets, settings } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: `Hi ${
        user?.name?.split(' ')[0] || 'there'
      }! I'm **SpendWise AI**. Ask me anything about your budgets, top expenses, email alerts, or SMS/CSV import issues.`,
      actions: [],
    },
  ]);

  const listRef = useRef(null);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isTyping, isOpen]);

  const sendMessage = async (textToSend) => {
    const trimmed = String(textToSend || '').trim();
    if (!trimmed || isTyping) return;

    const userMsg = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const reply = await generateAssistantReply({
        question: trimmed,
        user,
        transactions,
        budgets,
        settings,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          sender: 'bot',
          text: reply.text,
          actions: reply.actions || [],
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="chatbot-root">
      {isOpen && (
        <section
          className="chatbot-panel"
          aria-label="SpendWise AI Assistant"
          role="dialog"
        >
          <header className="chatbot-header">
            <div className="chatbot-header__title">
              <div className="chatbot-avatar">
                <Bot size={18} />
              </div>
              <div>
                <h3>SpendWise AI Assistant</h3>
                <span>
                  {settings?.geminiApiKey?.trim()
                    ? 'Live Gemini AI + Local Data'
                    : 'Smart Budget & Support Helper'}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn chatbot-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI Assistant"
            >
              <X size={18} />
            </button>
          </header>

          <div className="chatbot-messages" ref={listRef}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chat-msg ${msg.sender === 'user' ? 'chat-msg--user' : 'chat-msg--bot'}`}
              >
                <div className="chat-msg__icon">
                  {msg.sender === 'user' ? <User size={13} /> : <Sparkles size={13} />}
                </div>
                <div className="chat-msg__bubble">
                  <p>{renderFormattedText(msg.text)}</p>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="chat-msg__actions">
                      {msg.actions.map((act) => (
                        <button
                          key={act.to}
                          type="button"
                          className="chat-action-chip"
                          onClick={() => {
                            navigate(act.to);
                            setIsOpen(false);
                          }}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="chat-msg chat-msg--bot">
                <div className="chat-msg__icon">
                  <Sparkles size={13} />
                </div>
                <div className="chat-msg__bubble chat-msg__typing">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <div className="chatbot-quick-prompts">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="quick-prompt-chip"
                onClick={() => sendMessage(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          <form className="chatbot-input-row" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question or paste an SMS..."
              aria-label="Ask SpendWise AI"
            />
            <button
              type="submit"
              className="btn btn--primary chatbot-send-btn"
              disabled={!input.trim() || isTyping}
              aria-label="Send message"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`chatbot-fab ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close AI Assistant' : 'Open SpendWise AI Assistant'}
      >
        {isOpen ? <X size={22} /> : <Bot size={22} />}
        {!isOpen && <span>AI Help</span>}
      </button>
    </div>
  );
}

