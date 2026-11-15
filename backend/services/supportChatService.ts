import crypto from 'crypto';
import fs from 'fs';
import type { Server as HttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { serverSupabase } from '../config/supabaseServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const SUPPORT_DB_FILE = path.join(DATA_DIR, 'pengufood_support_chats.json');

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

interface SupportClientMeta {
  ws: WebSocket;
  role: SupportSenderRole;
  roomId: string;
}

type SseListener = (event: string, payload: unknown) => void;

const conversationsMap = new Map<string, SupportConversation>();
const deletedRoomIds = new Set<string>();
const deletedMessageIds = new Set<string>();
const wsClients = new Set<SupportClientMeta>();
const sseListeners = new Set<{ role: SupportSenderRole; roomId: string; send: SseListener }>();

let lastSupabaseSyncAt = 0;

function loadSupportFromDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SUPPORT_DB_FILE)) {
      const raw = fs.readFileSync(SUPPORT_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.conversations)
        ? parsed.conversations
        : [];
      if (parsed && Array.isArray(parsed.deletedRoomIds)) {
        parsed.deletedRoomIds.forEach((id: string) => {
          if (id) deletedRoomIds.add(String(id));
        });
      }
      if (parsed && Array.isArray(parsed.deletedMessageIds)) {
        parsed.deletedMessageIds.forEach((id: string) => {
          if (id) deletedMessageIds.add(String(id));
        });
      }
      for (const conv of list) {
        if (conv && conv.roomId && !deletedRoomIds.has(String(conv.roomId))) {
          conv.messages = Array.isArray(conv.messages)
            ? conv.messages.filter((m: SupportMessage) => m && !deletedMessageIds.has(m.id))
            : [];
          conversationsMap.set(String(conv.roomId), conv);
        }
      }
    }
  } catch (err) {
    console.warn('Failed to load support chats from disk:', err);
  }
}

function saveSupportToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(
      SUPPORT_DB_FILE,
      JSON.stringify({
        conversations: Array.from(conversationsMap.values()),
        deletedRoomIds: Array.from(deletedRoomIds),
        deletedMessageIds: Array.from(deletedMessageIds),
      }),
      'utf-8'
    );
  } catch (err) {
    console.warn('Failed to persist support chats to disk:', err);
  }
}

loadSupportFromDisk();

function mergeConversationLists(incoming: SupportConversation[]): void {
  for (const conv of incoming) {
    if (!conv || !conv.roomId || deletedRoomIds.has(String(conv.roomId))) continue;
    const existing = conversationsMap.get(conv.roomId);
    if (!existing) {
      conversationsMap.set(conv.roomId, {
        ...conv,
        messages: (conv.messages || []).filter((m) => m && !deletedMessageIds.has(m.id)),
      });
      continue;
    }
    const msgMap = new Map<string, SupportMessage>();
    for (const m of existing.messages || []) {
      if (m?.id && !deletedMessageIds.has(m.id)) msgMap.set(m.id, m);
    }
    for (const m of conv.messages || []) {
      if (m?.id && !deletedMessageIds.has(m.id)) msgMap.set(m.id, m);
    }
    const mergedMessages = Array.from(msgMap.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const existingUpdated = new Date(existing.updatedAt || 0).getTime();
    const incomingUpdated = new Date(conv.updatedAt || 0).getTime();
    const latest = incomingUpdated >= existingUpdated ? conv : existing;
    conversationsMap.set(conv.roomId, {
      ...existing,
      ...latest,
      messages: mergedMessages,
    });
  }
}

export async function syncSupportFromSupabase(force = false): Promise<void> {
  if (!serverSupabase) return;
  const now = Date.now();
  if (!force && now - lastSupabaseSyncAt < 3000) return;
  lastSupabaseSyncAt = now;

  try {
    const { data: vaultRow } = await serverSupabase
      .from('admin_security_vault')
      .select('password_hash, updated_at')
      .eq('id', 'support_live_chats')
      .maybeSingle();

    if (vaultRow?.password_hash) {
      const parsed = JSON.parse(vaultRow.password_hash);
      if (Array.isArray(parsed)) {
        mergeConversationLists(parsed);
        saveSupportToDisk();
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.deletedRoomIds)) {
          parsed.deletedRoomIds.forEach((id: string) => {
            if (id) {
              deletedRoomIds.add(String(id));
              conversationsMap.delete(String(id));
            }
          });
        }
        if (Array.isArray(parsed.deletedMessageIds)) {
          parsed.deletedMessageIds.forEach((id: string) => {
            if (id) deletedMessageIds.add(String(id));
          });
        }
        if (Array.isArray(parsed.conversations)) {
          mergeConversationLists(parsed.conversations);
        }
        saveSupportToDisk();
      }
    }
  } catch {
    // ignore transient read errors
  }
}

async function persistSupportToSupabase(): Promise<void> {
  saveSupportToDisk();
  if (!serverSupabase) return;
  try {
    await serverSupabase.from('admin_security_vault').upsert(
      {
        id: 'support_live_chats',
        password_salt: String(Date.now()),
        password_hash: JSON.stringify({
          conversations: getAllConversations(),
          deletedRoomIds: Array.from(deletedRoomIds),
          deletedMessageIds: Array.from(deletedMessageIds),
        }),
        algorithm: 'json-support-v2',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch {
    // ignore
  }
}

export async function deleteSupportConversation(roomId: string): Promise<boolean> {
  const cleanRoomId = String(roomId || '').trim();
  if (!cleanRoomId) return false;
  deletedRoomIds.add(cleanRoomId);
  conversationsMap.delete(cleanRoomId);
  await persistSupportToSupabase();
  broadcastEvent(cleanRoomId, 'conversation:deleted', { roomId: cleanRoomId });
  return true;
}

export async function deleteSupportMessage(
  roomId: string,
  messageId: string
): Promise<SupportConversation | null> {
  const cleanRoomId = String(roomId || '').trim();
  const cleanMsgId = String(messageId || '').trim();
  if (!cleanRoomId || !cleanMsgId) return null;
  deletedMessageIds.add(cleanMsgId);
  const conv = conversationsMap.get(cleanRoomId);
  if (conv) {
    conv.messages = (conv.messages || []).filter((m) => m.id !== cleanMsgId);
    conv.updatedAt = new Date().toISOString();
    conversationsMap.set(cleanRoomId, conv);
  }
  await persistSupportToSupabase();
  if (conv) {
    broadcastEvent(cleanRoomId, 'conversation:updated', { roomId: cleanRoomId, conversation: conv });
  }
  return conv || null;
}

export function getAllConversations(): SupportConversation[] {
  return Array.from(conversationsMap.values())
    .filter((c) => c && !deletedRoomIds.has(c.roomId))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function getConversationByRoomId(roomId: string): SupportConversation | null {
  return conversationsMap.get(roomId) || null;
}

function broadcastEvent(roomId: string, eventType: string, payload: unknown): void {
  const frame = JSON.stringify({ type: eventType, ...(payload as object) });

  for (const client of wsClients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'admin' || client.roomId === roomId) {
      try {
        client.ws.send(frame);
      } catch {
        // ignore closed socket
      }
    }
  }

  for (const listener of sseListeners) {
    if (listener.role === 'admin' || listener.roomId === roomId) {
      try {
        listener.send(eventType, payload);
      } catch {
        // ignore
      }
    }
  }
}

export async function addSupportMessage(params: {
  id?: string;
  roomId: string;
  senderRole: SupportSenderRole;
  senderName?: string;
  customerPhone?: string;
  text: string;
}): Promise<{ conversation: SupportConversation; message: SupportMessage; duplicate: boolean }> {
  await syncSupportFromSupabase();

  const roomId = String(params.roomId || '').trim();
  deletedRoomIds.delete(roomId);
  const text = String(params.text || '').trim();
  const senderRole: SupportSenderRole = params.senderRole === 'admin' ? 'admin' : 'customer';
  const nowIso = new Date().toISOString();
  const msgId =
    params.id && String(params.id).trim()
      ? String(params.id).trim()
      : `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  let conv = conversationsMap.get(roomId);
  if (!conv) {
    conv = {
      roomId,
      customerName:
        senderRole === 'customer'
          ? String(params.senderName || 'গ্রাহক').trim() || 'গ্রাহক'
          : 'গ্রাহক',
      customerPhone: String(params.customerPhone || '').trim(),
      status: 'open',
      unreadAdmin: 0,
      unreadCustomer: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [],
    };
  }

  // Idempotency guard: prevent duplicate broadcast/insert if message ID already exists
  const existingMsg = conv.messages.find((m) => m.id === msgId);
  if (existingMsg) {
    return { conversation: conv, message: existingMsg, duplicate: true };
  }

  if (senderRole === 'customer') {
    if (params.senderName && params.senderName.trim()) {
      conv.customerName = params.senderName.trim();
    }
    if (params.customerPhone && params.customerPhone.trim()) {
      conv.customerPhone = params.customerPhone.trim();
    }
  }

  const newMessage: SupportMessage = {
    id: msgId,
    roomId,
    senderRole,
    senderName:
      senderRole === 'admin'
        ? params.senderName?.trim() || 'PenguFood Support'
        : conv.customerName,
    text,
    createdAt: nowIso,
  };

  conv.messages = [...conv.messages, newMessage];
  conv.updatedAt = nowIso;
  conv.status = 'open';
  if (senderRole === 'customer') {
    conv.unreadAdmin = (conv.unreadAdmin || 0) + 1;
  } else {
    conv.unreadCustomer = (conv.unreadCustomer || 0) + 1;
  }

  conversationsMap.set(roomId, conv);
  await persistSupportToSupabase();

  broadcastEvent(roomId, 'message:created', {
    roomId,
    message: newMessage,
    conversation: conv,
  });

  return { conversation: conv, message: newMessage, duplicate: false };
}

export async function markConversationRead(
  roomId: string,
  readerRole: SupportSenderRole
): Promise<SupportConversation | null> {
  await syncSupportFromSupabase();
  const conv = conversationsMap.get(roomId);
  if (!conv) return null;

  if (readerRole === 'admin') {
    conv.unreadAdmin = 0;
  } else {
    conv.unreadCustomer = 0;
  }
  conversationsMap.set(roomId, conv);
  await persistSupportToSupabase();

  broadcastEvent(roomId, 'conversation:updated', { roomId, conversation: conv });
  return conv;
}

export async function setConversationStatus(
  roomId: string,
  status: 'open' | 'resolved'
): Promise<SupportConversation | null> {
  await syncSupportFromSupabase();
  const conv = conversationsMap.get(roomId);
  if (!conv) return null;

  conv.status = status;
  conv.updatedAt = new Date().toISOString();
  conversationsMap.set(roomId, conv);
  await persistSupportToSupabase();

  broadcastEvent(roomId, 'conversation:updated', { roomId, conversation: conv });
  return conv;
}

export function registerSseListener(
  role: SupportSenderRole,
  roomId: string,
  send: SseListener
): () => void {
  const entry = { role, roomId, send };
  sseListeners.add(entry);
  return () => {
    sseListeners.delete(entry);
  };
}

export function attachSupportWebSocketServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/support' });

  wss.on('connection', async (ws, req) => {
    const reqUrl = new URL(req.url || '/ws/support', 'http://localhost');
    const role: SupportSenderRole =
      reqUrl.searchParams.get('role') === 'admin' ? 'admin' : 'customer';
    const roomId = (reqUrl.searchParams.get('roomId') || '').trim();

    const meta: SupportClientMeta = { ws, role, roomId };
    wsClients.add(meta);

    await syncSupportFromSupabase();

    try {
      if (role === 'admin') {
        ws.send(
          JSON.stringify({
            type: 'init_all',
            conversations: getAllConversations(),
          })
        );
      } else if (roomId) {
        ws.send(
          JSON.stringify({
            type: 'init',
            roomId,
            conversation: getConversationByRoomId(roomId),
          })
        );
      }
    } catch {
      // ignore send errors
    }

    ws.on('message', async (rawData) => {
      try {
        const msg = JSON.parse(String(rawData || '{}'));
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'message:send') {
          const targetRoom = String(msg.roomId || roomId || '').trim();
          const text = String(msg.text || '').trim();
          if (!targetRoom || !text) return;
          await addSupportMessage({
            id: msg.id,
            roomId: targetRoom,
            senderRole: role,
            senderName: msg.senderName,
            customerPhone: msg.customerPhone,
            text,
          });
        } else if (msg.type === 'conversation:mark_read') {
          const targetRoom = String(msg.roomId || roomId || '').trim();
          if (targetRoom) {
            await markConversationRead(targetRoom, role);
          }
        } else if (msg.type === 'conversation:status' && role === 'admin') {
          const targetRoom = String(msg.roomId || '').trim();
          const nextStatus = msg.status === 'resolved' ? 'resolved' : 'open';
          if (targetRoom) {
            await setConversationStatus(targetRoom, nextStatus);
          }
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(meta);
    });
  });

  return wss;
}
