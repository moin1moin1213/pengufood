import { Router, type Request, type Response } from 'express';
import {
  addSupportMessage,
  deleteSupportConversation,
  deleteSupportMessage,
  getAllConversations,
  getConversationByRoomId,
  markConversationRead,
  registerSseListener,
  setConversationStatus,
  syncSupportFromSupabase,
  type SupportSenderRole,
} from '../services/supportChatService.ts';

export const supportRouter = Router();

// GET /api/support/conversations?roomId=...
supportRouter.get('/conversations', async (req: Request, res: Response) => {
  await syncSupportFromSupabase();
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId.trim() : '';

  if (roomId) {
    res.json({
      success: true,
      conversation: getConversationByRoomId(roomId),
    });
    return;
  }

  res.json({
    success: true,
    conversations: getAllConversations(),
  });
});

// POST /api/support/messages
supportRouter.post('/messages', async (req: Request, res: Response) => {
  const { id, roomId, senderRole, senderName, customerPhone, text } = req.body || {};

  if (!roomId || typeof roomId !== 'string' || !roomId.trim()) {
    res.status(400).json({ success: false, message: 'Missing roomId' });
    return;
  }
  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ success: false, message: 'Message cannot be empty' });
    return;
  }

  const role: SupportSenderRole = senderRole === 'admin' ? 'admin' : 'customer';
  const result = await addSupportMessage({
    id,
    roomId: roomId.trim(),
    senderRole: role,
    senderName,
    customerPhone,
    text: text.trim(),
  });

  res.json({
    success: true,
    ...result,
  });
});

// POST /api/support/read
supportRouter.post('/read', async (req: Request, res: Response) => {
  const { roomId, readerRole } = req.body || {};
  if (!roomId || typeof roomId !== 'string') {
    res.status(400).json({ success: false, message: 'Missing roomId' });
    return;
  }
  const role: SupportSenderRole = readerRole === 'admin' ? 'admin' : 'customer';
  const conv = await markConversationRead(roomId.trim(), role);
  res.json({ success: true, conversation: conv });
});

// POST /api/support/status
supportRouter.post('/status', async (req: Request, res: Response) => {
  const { roomId, status } = req.body || {};
  if (!roomId || typeof roomId !== 'string') {
    res.status(400).json({ success: false, message: 'Missing roomId' });
    return;
  }
  const nextStatus = status === 'resolved' ? 'resolved' : 'open';
  const conv = await setConversationStatus(roomId.trim(), nextStatus);
  res.json({ success: true, conversation: conv });
});

// POST /api/support/delete
supportRouter.post('/delete', async (req: Request, res: Response) => {
  const { roomId, messageId } = req.body || {};
  if (!roomId || typeof roomId !== 'string') {
    res.status(400).json({ success: false, message: 'Missing roomId' });
    return;
  }
  if (messageId && typeof messageId === 'string') {
    const conv = await deleteSupportMessage(roomId.trim(), messageId.trim());
    res.json({ success: true, roomId: roomId.trim(), messageId: messageId.trim(), conversation: conv });
    return;
  }
  await deleteSupportConversation(roomId.trim());
  res.json({ success: true, roomId: roomId.trim(), deleted: true });
});

// GET /api/support/stream (SSE fallback for environments without WebSocket upgrade)
supportRouter.get('/stream', async (req: Request, res: Response) => {
  const role: SupportSenderRole = req.query.role === 'admin' ? 'admin' : 'customer';
  const roomId = typeof req.query.roomId === 'string' ? req.query.roomId.trim() : '';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  await syncSupportFromSupabase();

  const sendEvent = (eventType: string, payload: unknown) => {
    res.write(`data: ${JSON.stringify({ type: eventType, ...(payload as object) })}\n\n`);
  };

  if (role === 'admin') {
    sendEvent('init_all', { conversations: getAllConversations() });
  } else if (roomId) {
    sendEvent('init', { roomId, conversation: getConversationByRoomId(roomId) });
  }

  const unregister = registerSseListener(role, roomId, sendEvent);
  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      // ignore
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unregister();
  });
});
