import {
  CheckCircle2,
  Headphones,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  User,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchAllSupportConversations,
  markSupportReadHttp,
  mergeSupportMessages,
  resolveSupportWebSocketUrl,
  sendSupportMessageHttp,
  setSupportStatusHttp,
  type SupportConversation,
  type SupportMessage,
} from '../../services/supportChatClient';

export const AdminSupportPage: React.FC = () => {
  const { lang } = useLanguage();
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const selectedRoomRef = useRef(selectedRoomId);
  selectedRoomRef.current = selectedRoomId;
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const upsertConversationInList = (
    prevList: SupportConversation[],
    incoming: SupportConversation
  ): SupportConversation[] => {
    const idx = prevList.findIndex((c) => c.roomId === incoming.roomId);
    let next: SupportConversation[];
    if (idx === -1) {
      next = [incoming, ...prevList];
    } else {
      const existing = prevList[idx];
      const mergedMsgs = mergeSupportMessages(existing.messages || [], incoming.messages || []);
      next = [...prevList];
      next[idx] = { ...existing, ...incoming, messages: mergedMsgs };
    }
    return next.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  };

  const [isRefreshing, setIsRefreshing] = useState(false);

  const syncConversationsHttp = async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const list = await fetchAllSupportConversations();
      setConversations((prev) => {
        if (list.length === 0) return prev;
        let next = [...prev];
        for (const conv of list) {
          next = upsertConversationInList(next, conv);
        }
        return next;
      });
      if (list.length > 0 && !selectedRoomRef.current) {
        setSelectedRoomId(list[0].roomId);
      }
      window.dispatchEvent(new CustomEvent('pengufood:support-updated'));
    } finally {
      if (showSpinner) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let wsFailedCount = 0;

    fetchAllSupportConversations().then((list) => {
      if (!closedByCleanup) {
        setConversations(list);
        if (list.length > 0 && !selectedRoomRef.current) {
          setSelectedRoomId(list[0].roomId);
        }
      }
    });

    const pollTimer = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      fetchAllSupportConversations().then((list) => {
        if (closedByCleanup || list.length === 0) return;
        setConversations((prev) => {
          let next = [...prev];
          for (const conv of list) {
            next = upsertConversationInList(next, conv);
          }
          return next;
        });
        if (!selectedRoomRef.current && list.length > 0) {
          setSelectedRoomId(list[0].roomId);
        }
        window.dispatchEvent(new CustomEvent('pengufood:support-updated'));
      });
    }, 2500);

    const handleFrame = (data: any) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'init_all' && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        if (data.conversations.length > 0 && !selectedRoomRef.current) {
          setSelectedRoomId(data.conversations[0].roomId);
        }
      } else if (data.type === 'message:created' && data.conversation) {
        setConversations((prev) => upsertConversationInList(prev, data.conversation));
        window.dispatchEvent(new CustomEvent('pengufood:support-updated'));
        if (
          data.message?.senderRole === 'customer' &&
          selectedRoomRef.current === data.roomId
        ) {
          markSupportReadHttp(data.roomId, 'admin');
        }
      } else if (data.type === 'conversation:updated' && data.conversation) {
        setConversations((prev) => upsertConversationInList(prev, data.conversation));
        window.dispatchEvent(new CustomEvent('pengufood:support-updated'));
      }
    };

    const connectWebSocket = () => {
      if (closedByCleanup) return;
      const wsUrl = resolveSupportWebSocketUrl('admin');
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
        };
        ws.onmessage = (ev) => {
          try {
            handleFrame(JSON.parse(ev.data));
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
  }, []);

  const selectedConversation =
    conversations.find((c) => c.roomId === selectedRoomId) || null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedRoomId, selectedConversation?.messages.length]);

  const handleSelectConversation = async (conv: SupportConversation) => {
    setSelectedRoomId(conv.roomId);
    if (conv.unreadAdmin > 0) {
      setConversations((prev) =>
        prev.map((c) => (c.roomId === conv.roomId ? { ...c, unreadAdmin: 0 } : c))
      );
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({ type: 'conversation:mark_read', roomId: conv.roomId })
        );
      } else {
        await markSupportReadHttp(conv.roomId, 'admin');
      }
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConversation || !replyText.trim() || isSending) return;

    const text = replyText.trim();
    const roomId = selectedConversation.roomId;
    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: SupportMessage = {
      id: msgId,
      roomId,
      senderRole: 'admin',
      senderName: 'PenguFood Support',
      text,
      createdAt: new Date().toISOString(),
    };

    setReplyText('');
    setConversations((prev) =>
      upsertConversationInList(prev, {
        ...selectedConversation,
        status: 'open',
        updatedAt: optimisticMsg.createdAt,
        unreadAdmin: 0,
        messages: mergeSupportMessages(selectedConversation.messages, [optimisticMsg]),
      })
    );

    setIsSending(true);
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'message:send',
            id: msgId,
            roomId,
            senderName: 'PenguFood Support',
            text,
          })
        );
      } else {
        const res = await sendSupportMessageHttp({
          id: msgId,
          roomId,
          senderRole: 'admin',
          senderName: 'PenguFood Support',
          text,
        });
        if (res?.conversation) {
          setConversations((prev) => upsertConversationInList(prev, res.conversation!));
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!selectedConversation) return;
    const nextStatus = selectedConversation.status === 'resolved' ? 'open' : 'resolved';
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'conversation:status',
          roomId: selectedConversation.roomId,
          status: nextStatus,
        })
      );
    } else {
      const updated = await setSupportStatusHttp(selectedConversation.roomId, nextStatus);
      if (updated) {
        setConversations((prev) => upsertConversationInList(prev, updated));
      }
    }
  };

  const filteredConversations = conversations.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.customerName.toLowerCase().includes(q) ||
      c.customerPhone.toLowerCase().includes(q) ||
      c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  });

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadAdmin || 0), 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2.5">
            <Headphones className="w-6 h-6 text-[#FF6B1A]" />
            <span>{lang === 'bn' ? 'লাইভ কাস্টমার সাপোর্ট ইনবক্স' : 'Live Support Inbox'}</span>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FF6B1A] text-white text-xs font-mono font-bold">
                {totalUnread} নতুন
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'গ্রাহকদের পাঠানো লাইভ মেসেজের তাৎক্ষণিক উত্তর দিন'
              : 'Reply to incoming customer support messages in real time'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
            <span>
              {isConnected
                ? lang === 'bn'
                  ? 'রিয়েল-টাইম সংযুক্ত'
                  : 'Real-time Connected'
                : lang === 'bn'
                ? 'লাইভ অটো-সিঙ্ক চালু'
                : 'Live Auto-Sync Active'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => syncConversationsHttp(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Inbox Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px] max-h-[75vh]">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'নাম বা ফোন দিয়ে খুঁজুন...' : 'Search by name or phone...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:border-[#FF6B1A] focus:outline-hidden"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <Headphones className="w-8 h-8 mx-auto text-slate-300" />
                <p>
                  {lang === 'bn'
                    ? 'এখনো কোনো সাপোর্ট চ্যাট আসেনি'
                    : 'No support conversations yet'}
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const lastMsg = conv.messages[conv.messages.length - 1];
                const isSelected = conv.roomId === selectedRoomId;
                return (
                  <button
                    key={conv.roomId}
                    type="button"
                    onClick={() => handleSelectConversation(conv)}
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                      isSelected ? 'bg-orange-50/80 border-l-4 border-[#FF6B1A]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center font-extrabold text-sm shrink-0">
                      {(conv.customerName || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {conv.customerName || 'গ্রাহক'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {new Date(conv.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {conv.customerPhone && (
                        <p className="text-[10px] font-mono text-slate-500">
                          {conv.customerPhone}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-[11px] text-slate-600 truncate">
                          {lastMsg ? lastMsg.text : '...'}
                        </p>
                        {conv.unreadAdmin > 0 ? (
                          <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-[#FF6B1A] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                            {conv.unreadAdmin}
                          </span>
                        ) : conv.status === 'resolved' ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold shrink-0">
                            সমাধান
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat Thread */}
        <div className="lg:col-span-8 flex flex-col min-h-0 bg-slate-50/70">
          {selectedConversation ? (
            <>
              {/* Chat Header */}
              <div className="p-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#FF6B1A]/10 text-[#FF6B1A] flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      {selectedConversation.customerName || 'গ্রাহক'}
                    </h2>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {selectedConversation.customerPhone || selectedConversation.roomId}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {selectedConversation.customerPhone && (
                    <>
                      <a
                        href={`tel:${selectedConversation.customerPhone}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>কল</span>
                      </a>
                      <a
                        href={`https://wa.me/88${selectedConversation.customerPhone.replace(/\D/g, '').slice(-11)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleStatus}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      selectedConversation.status === 'resolved'
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {selectedConversation.status === 'resolved' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>পুনরায় চালু করুন</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>সমাধান হয়েছে</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selectedConversation.messages.map((msg) => {
                  const isAdmin = msg.senderRole === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] font-semibold text-slate-400 mb-0.5 px-1">
                        {isAdmin ? 'আপনি (Support)' : selectedConversation.customerName}
                      </span>
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                          isAdmin
                            ? 'bg-[#202124] text-white rounded-br-xs'
                            : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                      <span className="text-[9px] text-slate-400 font-mono mt-0.5 px-1">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Input */}
              <form
                onSubmit={handleSendReply}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'গ্রাহককে উত্তর লিখুন...'
                      : 'Type your reply to the customer...'
                  }
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 border border-transparent focus:bg-white focus:border-[#FF6B1A] text-xs focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || isSending}
                  className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0d] disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'পাঠান' : 'Send'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
              <Headphones className="w-12 h-12 text-slate-300" />
              <p className="text-sm font-bold text-slate-600">
                {lang === 'bn'
                  ? 'বাম দিক থেকে একটি কাস্টমার চ্যাট নির্বাচন করুন'
                  : 'Select a customer conversation from the left'}
              </p>
              <p className="text-xs max-w-sm">
                {lang === 'bn'
                  ? 'গ্রাহকরা ওয়েবসাইটের লাইভ সাপোর্ট বাটন থেকে মেসেজ পাঠালে সাথে সাথে এখানে চলে আসবে।'
                  : 'Messages sent by customers from the website Live Support widget appear here instantly.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
