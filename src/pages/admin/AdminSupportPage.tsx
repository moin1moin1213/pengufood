import {
  CheckCircle2,
  Headphones,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  deleteSupportConversationHttp,
  deleteSupportMessageHttp,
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
      setConversations(list);
      if (list.length > 0 && (!selectedRoomRef.current || !list.some((c) => c.roomId === selectedRoomRef.current))) {
        setSelectedRoomId(list[0].roomId);
      } else if (list.length === 0) {
        setSelectedRoomId(null);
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
        if (closedByCleanup) return;
        setConversations(list);
        if (list.length > 0 && (!selectedRoomRef.current || !list.some((c) => c.roomId === selectedRoomRef.current))) {
          setSelectedRoomId(list[0].roomId);
        } else if (list.length === 0) {
          setSelectedRoomId(null);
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
      } else if (data.type === 'conversation:deleted' && data.roomId) {
        setConversations((prev) => {
          const filtered = prev.filter((c) => c.roomId !== data.roomId);
          if (selectedRoomRef.current === data.roomId) {
            setSelectedRoomId(filtered[0]?.roomId || null);
          }
          return filtered;
        });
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

  const handleDeleteConversation = async (roomId: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.roomId !== roomId);
      if (selectedRoomRef.current === roomId) {
        setSelectedRoomId(next[0]?.roomId || null);
      }
      return next;
    });
    await deleteSupportConversationHttp(roomId);
    window.dispatchEvent(new CustomEvent('pengufood:support-updated'));
  };

  const handleDeleteMessage = async (roomId: string, messageId: string) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.roomId === roomId
          ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) }
          : c
      )
    );
    await deleteSupportMessageHttp(roomId, messageId);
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
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight flex items-center gap-2.5">
            <span>{lang === 'bn' ? 'লাইভ কাস্টমার সাপোর্ট' : 'Live Customer Support'}</span>
            {totalUnread > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FF6B1A] text-white text-xs font-mono font-bold">
                {totalUnread}
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'গ্রাহকদের পাঠানো লাইভ মেসেজের তাৎক্ষণিক উত্তর দিন'
              : 'Reply to incoming customer support messages in real time'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => syncConversationsHttp(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </div>

      {/* Inbox Grid (Screen 13 Mockup) */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px] max-h-[75vh]">
        {/* Left: Conversation List */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-100 flex flex-col min-h-0">
          <div className="p-3.5 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'নাম বা ফোন দিয়ে খুঁজুন...' : 'Search conversations...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F6F7FB] border border-slate-200/80 text-xs focus:bg-white focus:border-[#FF6B1A] focus:outline-hidden"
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
                    className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-center gap-3 ${
                      isSelected ? 'bg-[#F8F9FB]' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center font-extrabold text-sm shrink-0">
                      {(conv.customerName || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#1E2026] truncate">
                          {conv.customerName || 'গ্রাহক'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {new Date(conv.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-[11px] text-slate-500 truncate">
                          {lastMsg ? lastMsg.text : conv.customerPhone || '...'}
                        </p>
                        {conv.unreadAdmin > 0 ? (
                          <span className="w-5 h-5 rounded-full bg-[#FF6B1A] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                            {conv.unreadAdmin}
                          </span>
                        ) : conv.status === 'resolved' ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[9px] font-bold shrink-0">
                            Resolved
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
        <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#F8F9FB]">
          {selectedConversation ? (
            <>
              {/* Chat Header */}
              <div className="px-5 py-3.5 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center font-extrabold text-sm">
                    {(selectedConversation.customerName || 'C').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1E2026]">
                      {selectedConversation.customerName || 'গ্রাহক'}
                    </h2>
                    <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Online</span>
                      {selectedConversation.customerPhone && (
                        <span className="text-slate-400 font-mono">
                          • {selectedConversation.customerPhone}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {selectedConversation.customerPhone && (
                    <>
                      <a
                        href={`tel:${selectedConversation.customerPhone}`}
                        className="p-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors"
                        title="Call Customer"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <a
                        href={`https://wa.me/88${selectedConversation.customerPhone.replace(/\D/g, '').slice(-11)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors"
                        title="WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleStatus}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      selectedConversation.status === 'resolved'
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    {selectedConversation.status === 'resolved' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reopen</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolve</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(selectedConversation.roomId)}
                    className="p-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors cursor-pointer"
                    title="এই চ্যাট মুছে ফেলুন (Delete Conversation)"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {selectedConversation.messages.map((msg) => {
                  const isAdmin = msg.senderRole === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`group flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 max-w-[82%]">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(selectedConversation.roomId, msg.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                            title="মেসেজ মুছুন"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <div
                          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed shadow-2xs ${
                            isAdmin
                              ? 'bg-[#FF6B1A] text-white rounded-br-xs'
                              : 'bg-white text-[#1E2026] border border-slate-100 rounded-bl-xs'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        </div>
                        {!isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(selectedConversation.roomId, msg.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                            title="মেসেজ মুছুন"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono mt-1 px-1 tabular-nums">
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
                className="p-3.5 bg-white border-t border-slate-100 flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={lang === 'bn' ? 'মেসেজ লিখুন...' : 'Type a message...'}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#F6F7FB] border border-slate-200/80 focus:bg-white focus:border-[#FF6B1A] text-xs sm:text-sm focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || isSending}
                  className="w-10 h-10 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0 shadow-xs"
                  title="Send"
                >
                  <Send className="w-4 h-4" />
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
