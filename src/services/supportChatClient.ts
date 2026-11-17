import { CENTRAL_BACKEND_URL } from './apiBase';
import { safeResponseJson } from '../utils/safeFetch';

export type SupportSenderRole = 'customer' | 'admin';

export interface SupportMessage {
  id: string;
  roomId: string;
  senderRole: SupportSenderRole;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportConversation {
  roomId: string;
  customerName: string;
  customerPhone: string;
  status: 'open' | 'resolved';
  unreadAdmin: number;
  unreadCustomer: number;
  createdAt: string;
  updatedAt: string;
  messages: SupportMessage[];
}

export function getOrCreateSupportRoomId(userPhone?: string, userId?: string): string {
  if (typeof window === 'undefined') return 'guest-room';
  if (userId && userId.trim()) {
    return `user-${userId.trim()}`;
  }
  if (userPhone && userPhone.trim()) {
    const digits = userPhone.replace(/\D/g, '').slice(-11);
    if (digits.length >= 10) return `phone-${digits}`;
  }
  const STORAGE_KEY = 'pengufood_support_room_id_v1';
  let existing = localStorage.getItem(STORAGE_KEY);
  if (!existing) {
    existing = `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(STORAGE_KEY, existing);
  }
  return existing;
}

export function resolveSupportWebSocketUrl(role: SupportSenderRole, roomId = ''): string {
  if (typeof window === 'undefined') return '';
  const baseHttp = CENTRAL_BACKEND_URL || window.location.origin;
  const wsBase = baseHttp.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
  const qs = new URLSearchParams({ role });
  if (roomId) qs.set('roomId', roomId);
  return `${wsBase}/ws/support?${qs.toString()}`;
}

export function mergeSupportMessages(
  existing: SupportMessage[],
  incoming: SupportMessage[]
): SupportMessage[] {
  const map = new Map<string, SupportMessage>();
  for (const m of existing) {
    if (m?.id) map.set(m.id, m);
  }
  for (const m of incoming) {
    if (m?.id && !map.has(m.id)) {
      map.set(m.id, m);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export async function fetchSupportConversation(roomId: string): Promise<SupportConversation | null> {
  try {
    const res = await fetch(`/api/support/conversations?roomId=${encodeURIComponent(roomId)}`);
    if (!res.ok) return null;
    const { data: json } = await safeResponseJson(res);
    return json?.conversation || null;
  } catch {
    return null;
  }
}

export async function fetchAllSupportConversations(): Promise<SupportConversation[]> {
  try {
    const res = await fetch('/api/support/conversations');
    if (!res.ok) return [];
    const { data: json } = await safeResponseJson(res);
    return Array.isArray(json?.conversations) ? json.conversations : [];
  } catch {
    return [];
  }
}

export async function sendSupportMessageHttp(params: {
  id: string;
  roomId: string;
  senderRole: SupportSenderRole;
  senderName?: string;
  customerPhone?: string;
  text: string;
}): Promise<{ conversation?: SupportConversation; message?: SupportMessage } | null> {
  try {
    const res = await fetch('/api/support/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    return (await safeResponseJson<{ conversation?: SupportConversation; message?: SupportMessage }>(res)).data;
  } catch {
    return null;
  }
}

export async function markSupportReadHttp(
  roomId: string,
  readerRole: SupportSenderRole
): Promise<SupportConversation | null> {
  try {
    const res = await fetch('/api/support/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, readerRole }),
    });
    if (!res.ok) return null;
    const { data: json } = await safeResponseJson(res);
    return json?.conversation || null;
  } catch {
    return null;
  }
}

export async function setSupportStatusHttp(
  roomId: string,
  status: 'open' | 'resolved'
): Promise<SupportConversation | null> {
  try {
    const res = await fetch('/api/support/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, status }),
    });
    if (!res.ok) return null;
    const { data: json } = await safeResponseJson(res);
    return json?.conversation || null;
  } catch {
    return null;
  }
}

export async function deleteSupportConversationHttp(roomId: string): Promise<boolean> {
  try {
    const res = await fetch('/api/support/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteSupportMessageHttp(
  roomId: string,
  messageId: string
): Promise<SupportConversation | null> {
  try {
    const res = await fetch('/api/support/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, messageId }),
    });
    if (!res.ok) return null;
    const { data: json } = await safeResponseJson(res);
    return json?.conversation || null;
  } catch {
    return null;
  }
}
