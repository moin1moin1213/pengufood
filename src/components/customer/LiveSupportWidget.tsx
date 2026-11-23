import {
  CheckCheck,
  Download,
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
import { usePWAInstall } from '../../hooks/usePWAInstall';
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
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const siteSettings = Store.getSiteSettings();
    const whatsappNum = siteSettings.whatsapp_number || '01813097020';
    const digits = whatsappNum.replace(/\D/g, '');
    const normalizedPhone = digits.startsWith('880')
      ? digits
      : digits.startsWith('0')
      ? `88${digits}`
      : `880${digits}`;
    const url = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
      'Hello PenguFood Support, I need assistance.'
    )}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

export const LiveSupportWidget: React.FC = () => {
  const { lang } = useLanguage();
  const { currentUser } = useAuth();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [isOpen, setIsOpen] = useState(false);
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const [guestName, setGuestName] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('pengufood_support_name') || '';
  });
  const [guestPhone, setGuestPhone] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('pengufood_support_phone') || '';
  });

  const roomId = getOrCreateSupportRoomId(currentUser?.phone, currentUser?.id);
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

    // Initial authoritative load & HTTP polling fallback for serverless deployments
    const syncViaHttp = () => {
      fetchSupportConversation(roomId).then((conv) => {
        if (!closedByCleanup && conv) {
          applyIncomingConversation(conv);
        }
      });
    };

    syncViaHttp();
    const pollTimer = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      syncViaHttp();
    }, 3000);

    const connectWebSocket = () => {
      if (closedByCleanup) return;
      const wsUrl = resolveSupportWebSocketUrl('customer', roomId);
      if (!wsUrl) return;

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
          if (wsFailedCount < 2) {
            reconnectTimer = setTimeout(connectWebSocket, 3000);
          }
        };
      } catch {
        // HTTP polling fallback handles synchronization cleanly
      }
    };

    connectWebSocket();

    return () => {
      closedByCleanup = true;
      clearInterval(pollTimer);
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
    setSendError('');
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
        } else {
          setSendError(
            lang === 'bn'
              ? 'সার্ভারে মেসেজ পৌঁছাতে সমস্যা হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Failed to send message to server. Please try again.'
          );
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
      {/* Live Support & Compact Install Floating Dock */}
      <aside
        aria-label="Live Support"
        className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 flex flex-col items-end gap-2"
      >
        {isInstallable && !isInstalled && !isOpen && (
          <button
            type="button"
            onClick={install}
            aria-label={lang === 'bn' ? 'অ্যাপ ইনস্টল করুন' : 'Install App'}
            title={lang === 'bn' ? 'অ্যাপ ইনস্টল করুন' : 'Install App'}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md text-slate-800 border border-slate-200/80 shadow-md hover:shadow-lg hover:bg-orange-50 hover:text-[#FF6B1A] text-[11px] font-bold transition-all cursor-pointer active:scale-95"
          >
            <Download className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
            <span>{lang === 'bn' ? 'ইনস্টল' : 'Install'}</span>
          </button>
        )}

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
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-mono font-extrabold flex items-center justify-center border-2 border-white shadow-sm">
              {unreadCount}
            </span>
          )}
        </button>
      </aside>

      {/* Live Support Chat Window (Screen #17) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="PenguFood Live Support"
          className="fixed bottom-20 md:bottom-20 right-3 sm:right-6 left-3 sm:left-auto sm:w-[376px] max-h-[78vh] h-[520px] bg-white rounded-3xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] z-50 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#E64900] via-[#F25C05] to-[#FF6B1A] text-white px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                <Headphones className="w-4.5 h-4.5 text-white" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold leading-tight truncate">
                  {lang === 'bn' ? 'লাইভ সাপোর্ট' : 'Live Support'}
                </h3>
                <p className="text-[11px] text-orange-50 truncate">
                  {isConnected
                    ? lang === 'bn'
                      ? 'কাস্টমার কেয়ার অনলাইন'
                      : 'Customer Care Online'
                    : lang === 'bn'
                    ? 'কাস্টমার কেয়ার ও সহায়তা'
                    : 'Customer Care & Help'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Close Live Support"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Guest Quick Identity Bar (if not logged in) */}
          {!currentUser && (
            <div className="px-3.5 py-2.5 bg-[#FFF7F2] border-b border-orange-100/80 grid grid-cols-2 gap-2 shrink-0">
              <div className="relative">
                <User className="w-3 h-3 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                  className="w-full pl-7.5 pr-2.5 py-1.5 text-[11px] rounded-full bg-white shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/25"
                />
              </div>
              <div className="relative">
                <Phone className="w-3 h-3 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder={lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile No.'}
                  className="w-full pl-7.5 pr-2.5 py-1.5 text-[11px] font-mono rounded-full bg-white shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/25"
                />
              </div>
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAFAFC]">
            {messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="flex items-start gap-2">
                  <img
                    src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
                    alt="PenguFood Support"
                    className="w-7 h-7 rounded-full object-cover bg-white shadow-2xs shrink-0 mt-0.5"
                  />
                  <div className="bg-white p-3.5 rounded-2xl rounded-tl-xs shadow-[0_4px_14px_-4px_rgba(15,23,42,0.06)] space-y-1.5 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF6B1A]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn'
                          ? 'হ্যালো! কীভাবে সাহায্য করতে পারি?'
                          : 'Hello! How can we help?'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {lang === 'bn'
                        ? 'অর্ডার, ডেলিভারি বা পার্টনার অ্যাকাউন্ট সংক্রান্ত যেকোনো প্রশ্ন নিচে লিখে পাঠান। আমাদের সাপোর্ট টিম সরাসরি উত্তর দেবেন।'
                        : 'Send any question about orders, delivery, or partner accounts below. Our support team will reply live.'}
                    </p>
                  </div>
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
                        className="text-left text-[11px] font-semibold text-slate-700 bg-white hover:bg-[#FFF0E6] hover:text-[#FF6B1A] shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] px-3 py-1.5 rounded-full transition-colors cursor-pointer"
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
                      <span className="text-[10px] font-bold text-slate-500 mb-0.5 pl-9">
                        {msg.senderName || 'PenguFood Support'}
                      </span>
                    )}
                    <div
                      className={`flex items-end gap-2 max-w-[88%] ${
                        isCustomer ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      {!isCustomer && (
                        <img
                          src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
                          alt="PenguFood Support"
                          className="w-7 h-7 rounded-full object-cover bg-white shadow-2xs shrink-0"
                        />
                      )}
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                          isCustomer
                            ? 'bg-[#FF6B1A] text-white rounded-br-xs shadow-[0_4px_14px_-4px_rgba(255,107,26,0.45)]'
                            : 'bg-white text-slate-800 rounded-bl-xs shadow-[0_4px_14px_-4px_rgba(15,23,42,0.07)]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                    </div>
                    <div
                      className={`flex items-center gap-1 mt-0.5 text-[9px] text-slate-400 font-mono ${
                        isCustomer ? 'px-1' : 'pl-9'
                      }`}
                    >
                      <span>{timeStr}</span>
                      {isCustomer && <CheckCheck className="w-3 h-3 text-emerald-500" />}
                    </div>
                  </div>
                );
              })
            )}

            {conversation?.status === 'resolved' && messages.length > 0 && (
              <div className="text-center py-1">
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  {lang === 'bn'
                    ? 'সাপোর্ট সেশন সম্পন্ন হয়েছে — নতুন প্রশ্ন করতে নিচে লিখুন'
                    : 'Ticket resolved — type below to reopen'}
                </span>
              </div>
            )}

            {sendError && (
              <div className="px-3 py-2 rounded-2xl bg-rose-50 text-rose-700 text-[11px] font-semibold">
                {sendError}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Message Pill Input Bar + Call & WhatsApp Bottom Row (Matching Screen #17) */}
          <div className="p-3 bg-white border-t border-slate-100 space-y-2.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'মেসেজ লিখুন...' : 'Type a message...'
                }
                className="flex-1 px-4 py-2.5 rounded-full bg-slate-100 focus:bg-white focus:ring-2 focus:ring-[#FF6B1A]/25 text-xs focus:outline-hidden transition-all"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isSending}
                className="w-10 h-10 rounded-full bg-[#FF6B1A] hover:bg-[#e55a0d] disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-[0_4px_12px_-3px_rgba(255,107,26,0.45)]"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`tel:${hotlineNumber}`}
                className="py-2 px-3 rounded-full bg-[#FFF0E6] hover:bg-orange-100 text-[#FF6B1A] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'কল করুন' : 'Call'}</span>
              </a>
              <a
                href={`https://wa.me/88${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
                  'Hello PenguFood Support'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 px-3 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
