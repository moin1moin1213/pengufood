import {
  CheckCheck,
  Headphones,
  MessageCircle,
  Phone,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import {
  fetchSupportConversation,
  getOrCreateSupportRoomId,
  markSupportReadHttp,
  mergeSupportMessages,
  resolveSupportWebSocketUrl,
  sendSupportMessageHttp,
  type SupportConversation,
  type SupportMessage,
} from '../../services/supportChatClient';

export const LIVE_SUPPORT_OPEN_EVENT = 'pengufood:open-live-support';

export function openLiveSupportChat() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LIVE_SUPPORT_OPEN_EVENT));
  }
}

export const LiveSupportWidget: React.FC = () => {
  const { lang } = useLanguage();
  const { currentUser } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [guestName, setGuestName] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('pengufood_support_name') || '';
  });
  const [guestPhone, setGuestPhone] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('pengufood_support_phone') || '';
  });

  const roomId = getOrCreateSupportRoomId(
    currentUser?.phone || guestPhone,
    currentUser?.id
  );
  const customerName =
    currentUser?.full_name || guestName.trim() || (lang === 'bn' ? 'গ্রাহক' : 'Customer');
  const customerPhone = currentUser?.phone || guestPhone.trim();

  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const siteSettings = Store.getSiteSettings();
  const hotlineNumber = siteSettings.hotline_number || siteSettings.contact_number || '01813097020';
  const whatsappNumber = siteSettings.whatsapp_number || '01813097020';

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [isOpen, messages.length]);

  useEffect(() => {
    const handleOpenEvent = () => setIsOpen(true);
    window.addEventListener(LIVE_SUPPORT_OPEN_EVENT, handleOpenEvent);
    return () => window.removeEventListener(LIVE_SUPPORT_OPEN_EVENT, handleOpenEvent);
  }, []);

  // Mark messages read when customer opens chat drawer
  useEffect(() => {
    if (isOpen && unreadCount > 0) {
      setUnreadCount(0);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'conversation:mark_read', roomId }));
      } else {
        markSupportReadHttp(roomId, 'customer');
      }
    }
  }, [isOpen, unreadCount, roomId]);

  // Real-time WebSocket + SSE fallback connection
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let wsFailedCount = 0;

    const applyIncomingConversation = (conv: SupportConversation | null) => {
      if (!conv) return;
      setConversation(conv);
      setMessages((prev) => mergeSupportMessages(prev, conv.messages || []));
      if (!isOpenRef.current && typeof conv.unreadCustomer === 'number') {
        setUnreadCount(conv.unreadCustomer);
      }
    };

    const applyIncomingMessage = (msg: SupportMessage, conv?: SupportConversation) => {
      if (!msg?.id) return;
      setMessages((prev) => mergeSupportMessages(prev, [msg]));
      if (conv) setConversation(conv);
      if (msg.senderRole === 'admin') {
        if (isOpenRef.current) {
          markSupportReadHttp(roomId, 'customer');
          setUnreadCount(0);
        } else {
          setUnreadCount((c) => c + 1);
        }
      }
    };

    // Initial authoritative load
    fetchSupportConversation(roomId).then((conv) => {
      if (!closedByCleanup && conv) {
        applyIncomingConversation(conv);
      }
    });

    const connectSseFallback = () => {
      if (closedByCleanup || typeof EventSource === 'undefined') return;
      if (sseRef.current) sseRef.current.close();
      const es = new EventSource(
        `/api/support/stream?role=customer&roomId=${encodeURIComponent(roomId)}`
      );
      sseRef.current = es;
      es.onopen = () => {
        if (!closedByCleanup) setIsConnected(true);
      };
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'init') {
            applyIncomingConversation(data.conversation);
          } else if (data.type === 'message:created' && data.message) {
            applyIncomingMessage(data.message, data.conversation);
          } else if (data.type === 'conversation:updated' && data.conversation) {
            applyIncomingConversation(data.conversation);
          }
        } catch {
          // ignore
        }
      };
      es.onerror = () => {
        if (!closedByCleanup) setIsConnected(false);
      };
    };

    const connectWebSocket = () => {
      if (closedByCleanup) return;
      const wsUrl = resolveSupportWebSocketUrl('customer', roomId);
      if (!wsUrl) {
        connectSseFallback();
        return;
      }

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (closedByCleanup) return;
          wsFailedCount = 0;
          setIsConnected(true);
          if (sseRef.current) {
            sseRef.current.close();
            sseRef.current = null;
          }
          if (isOpenRef.current) {
            ws.send(JSON.stringify({ type: 'conversation:mark_read', roomId }));
          }
        };

        ws.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (data.type === 'init') {
              applyIncomingConversation(data.conversation);
            } else if (data.type === 'message:created' && data.message) {
              applyIncomingMessage(data.message, data.conversation);
            } else if (data.type === 'conversation:updated' && data.conversation) {
              applyIncomingConversation(data.conversation);
            }
          } catch {
            // ignore
          }
        };

        ws.onerror = () => {
          wsFailedCount += 1;
        };

        ws.onclose = () => {
          if (closedByCleanup) return;
          setIsConnected(false);
          wsRef.current = null;
          if (wsFailedCount >= 2) {
            connectSseFallback();
          } else {
            reconnectTimer = setTimeout(connectWebSocket, 2500);
          }
        };
      } catch {
        connectSseFallback();
      }
    };

    connectWebSocket();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (sseRef.current) {
        sseRef.current.close();
        sseRef.current = null;
      }
    };
  }, [roomId]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? inputText).trim();
    if (!text || isSending) return;

    if (!currentUser) {
      if (guestName.trim()) localStorage.setItem('pengufood_support_name', guestName.trim());
      if (guestPhone.trim()) localStorage.setItem('pengufood_support_phone', guestPhone.trim());
    }

    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: SupportMessage = {
      id: msgId,
      roomId,
      senderRole: 'customer',
      senderName: customerName,
      text,
      createdAt: new Date().toISOString(),
    };

    if (!customText) setInputText('');
    setMessages((prev) => mergeSupportMessages(prev, [optimisticMsg]));
    scrollToBottom();

    setIsSending(true);
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'message:send',
            id: msgId,
            roomId,
            senderName: customerName,
            customerPhone,
            text,
          })
        );
      } else {
        const res = await sendSupportMessageHttp({
          id: msgId,
          roomId,
          senderRole: 'customer',
          senderName: customerName,
          customerPhone,
          text,
        });
        if (res?.conversation) {
          setConversation(res.conversation);
          setMessages((prev) => mergeSupportMessages(prev, res.conversation?.messages || []));
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const quickPrompts =
    lang === 'bn'
      ? [
          'আমার অর্ডারের অবস্থান জানতে চাই',
          'রেস্তোরাঁ পার্টনার হতে চাই',
          'ডেলিভারি চার্জ ও সময় কত?',
        ]
      : [
          'Where is my order?',
          'I want to become a restaurant partner',
          'What is the delivery fee & time?',
        ];

  return (
    <>
      {/* Live Support Floating Button */}
      <aside
        aria-label="Live Support"
        className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40"
      >
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-label={lang === 'bn' ? 'লাইভ সাপোর্ট চালু করুন' : 'Open Live Support'}
          className="relative flex items-center gap-2 px-3.5 py-2.5 bg-[#FF6B1A] hover:bg-[#e55a0d] text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A] focus:ring-offset-2"
        >
          <Headphones className="w-5 h-5 shrink-0" />
          <span className="hidden sm:inline text-xs font-bold tracking-tight">
            {lang === 'bn' ? 'লাইভ সাপোর্ট' : 'Live Support'}
          </span>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isConnected ? 'bg-emerald-300 animate-pulse' : 'bg-white/70'
            }`}
          />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-extrabold flex items-center justify-center border-2 border-white shadow-sm">
              {unreadCount}
            </span>
          )}
        </button>
      </aside>

      {/* Live Support Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="PenguFood Live Support"
          className="fixed bottom-20 md:bottom-20 right-3 sm:right-6 left-3 sm:left-auto sm:w-[370px] max-h-[75vh] h-[500px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#FF6B1A] to-orange-500 text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold leading-tight truncate">
                  {lang === 'bn' ? 'পেঙ্গুফুড লাইভ সাপোর্ট' : 'PenguFood Live Support'}
                </h3>
                <p className="text-[11px] text-orange-50 flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isConnected ? 'bg-emerald-300' : 'bg-amber-200'
                    }`}
                  />
                  <span>
                    {isConnected
                      ? lang === 'bn'
                        ? 'সাপোর্ট ডেস্ক সরাসরি যুক্ত'
                        : 'Live connected'
                      : lang === 'bn'
                      ? 'সার্ভার সংযুক্ত'
                      : 'Support Ready'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={`tel:${hotlineNumber}`}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                title={`Call ${hotlineNumber}`}
              >
                <Phone className="w-4 h-4" />
              </a>
              <a
                href={`https://wa.me/88${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
                  'Hello PenguFood Support'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-8 h-8 rounded-lg bg-emerald-500/90 hover:bg-emerald-500 flex items-center justify-center transition-colors"
                title={`WhatsApp ${whatsappNumber}`}
              >
                <MessageCircle className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close Live Support"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Guest Quick Identity Bar (if not logged in) */}
          {!currentUser && (
            <div className="px-3 py-2 bg-orange-50/70 border-b border-orange-100 grid grid-cols-2 gap-2 shrink-0">
              <div className="relative">
                <User className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                  className="w-full pl-7 pr-2 py-1.5 text-[11px] rounded-lg border border-orange-200 bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>
              <div className="relative">
                <Phone className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder={lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile No.'}
                  className="w-full pl-7 pr-2 py-1.5 text-[11px] font-mono rounded-lg border border-orange-200 bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50">
            {messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="bg-white p-3.5 rounded-2xl rounded-tl-xs border border-slate-200/80 shadow-2xs space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF6B1A]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'স্বাগতম! কীভাবে সাহায্য করতে পারি?'
                        : 'Welcome! How can we help?'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {lang === 'bn'
                      ? 'অর্ডার, ডেলিভারি বা পার্টনার অ্যাকাউন্ট সংক্রান্ত যেকোনো প্রশ্ন নিচে লিখে পাঠান। আমাদের সাপোর্ট টিম সরাসরি উত্তর দেবেন।'
                      : 'Send any question about orders, delivery, or partner accounts below. Our support team will reply live.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                    {lang === 'bn' ? 'দ্রুত প্রশ্ন করুন' : 'Quick Questions'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPrompts.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSend(q)}
                        className="text-left text-[11px] font-semibold text-slate-700 bg-white hover:bg-orange-50 hover:text-[#FF6B1A] hover:border-orange-200 border border-slate-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isCustomer = msg.senderRole === 'customer';
                const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
                  >
                    {!isCustomer && (
                      <span className="text-[10px] font-bold text-slate-500 mb-0.5 px-1">
                        {msg.senderName || 'PenguFood Support'}
                      </span>
                    )}
                    <div
                      className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                        isCustomer
                          ? 'bg-[#FF6B1A] text-white rounded-br-xs'
                          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-xs'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5 px-1 text-[9px] text-slate-400 font-mono">
                      <span>{timeStr}</span>
                      {isCustomer && <CheckCheck className="w-3 h-3 text-emerald-500" />}
                    </div>
                  </div>
                );
              })
            )}

            {conversation?.status === 'resolved' && messages.length > 0 && (
              <div className="text-center py-1">
                <span className="inline-block px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                  {lang === 'bn'
                    ? 'সাপোর্ট সেশন সম্পন্ন হয়েছে — নতুন প্রশ্ন করতে নিচে লিখুন'
                    : 'Ticket resolved — type below to reopen'}
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Message Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                lang === 'bn' ? 'আপনার মেসেজ লিখুন...' : 'Type your message...'
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-100 border border-transparent focus:bg-white focus:border-[#FF6B1A] text-xs focus:outline-hidden transition-colors"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="w-10 h-10 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0d] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
