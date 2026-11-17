import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { ENV } from '../config/env.ts';
import {
  getAllPaymentAuditLogs,
  getAllPaymentTransactions,
  getPreorderSlotsAvailability,
  getTransactionByInvoiceOrOrder,
  hydratePaymentStoreFromSupabase,
  initiateOrderPayment,
  isRealZiniPayKeyConfigured,
  recordPaymentAuditLog,
  refundPaymentTransaction,
  verifyAndFinalizePayment,
  type PaymentOrderType,
  type ZiniPayMethodChannel,
} from '../services/zinipayService.ts';
import { updateHubOrderPaymentState } from './hubRoutes.ts';
import {
  hydrateQrStoreFromSupabase,
  verifyQrSubscriptionZiniPay,
} from '../services/qrPremiumService.ts';

export const paymentRouter = Router();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress || '127.0.0.1';
}

function getRequestOrigin(req: Request): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    return originHeader.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`.replace(/\/$/, '');
}

/**
 * 1. GET /api/payments/slots?date=YYYY-MM-DD
 * Returns real-time pre-order delivery slot availability with overbooking protection.
 */
paymentRouter.get('/slots', (req: Request, res: Response) => {
  const dateParam =
    typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : new Date().toISOString().slice(0, 10);

  const slots = getPreorderSlotsAvailability(dateParam);
  res.json({
    success: true,
    date: dateParam,
    slots,
  });
});

/**
 * 2. POST /api/payments/zinipay/create
 * Initiates a ZiniPay online payment session (or records a COD transaction for Regular orders).
 * Strictly enforces:
 * - Pre-orders MUST use ZiniPay (100% online advance payment) and NEVER COD.
 * - Pre-order delivery slot reservation with capacity limits.
 * - Duplicate payment prevention if order is already paid.
 */
paymentRouter.post(['/zinipay/create', '/create'], async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const orderId = String(body.orderId || body.order_id || '').trim();
    const orderCode = String(body.orderCode || body.order_code || '').trim();
    const orderType: PaymentOrderType =
      body.orderType === 'preorder' || body.order_type === 'preorder' ? 'preorder' : 'regular';
    const paymentMethod: 'cod' | 'zinipay' =
      body.paymentMethod === 'cod' || body.payment_method === 'cod' ? 'cod' : 'zinipay';
    const preferredChannel = (body.preferredChannel ||
      body.payment_gateway_method ||
      'zinipay') as ZiniPayMethodChannel;
    const amount = Number(body.amount || body.total_amount || 0);
    const customerName = String(body.customerName || body.customer_name || 'Customer').trim();
    const customerPhone = String(body.customerPhone || body.customer_phone || '').trim();
    const customerEmail = body.customerEmail ? String(body.customerEmail).trim() : undefined;
    const customerTelegram =
      body.cus_telegram ?? body.customerTelegram ?? body.customer_telegram;
    const preorderDate = body.preorderDate || body.preorder_date;
    const preorderSlotId = body.preorderSlotId || body.preorder_slot_id;
    const preorderSlotLabel = body.preorderSlotLabel || body.preorder_slot;

    if (!orderCode || !amount || amount <= 0) {
      res.status(400).json({
        success: false,
        message: 'অর্ডার কোড এবং সঠিক পেমেন্ট পরিমাণ আবশ্যক। (Missing orderCode or valid amount)',
      });
      return;
    }

    // Enforce server-side rule: Pre-orders cannot use COD
    if (orderType === 'preorder' && paymentMethod === 'cod') {
      res.status(400).json({
        success: false,
        message:
          'প্রি-অর্ডারের জন্য ক্যাশ অন ডেলিভারি (COD) অনুমোদিত নয়। ১০০% অনলাইন অগ্রিম পেমেন্ট আবশ্যক। (COD is never allowed for pre-orders)',
      });
      return;
    }

    const result = await initiateOrderPayment({
      orderId: orderId || orderCode,
      orderCode,
      orderType,
      paymentMethod,
      preferredChannel,
      amount,
      customerName,
      customerPhone,
      customerEmail,
      customerTelegram,
      preorderDate,
      preorderSlotId,
      preorderSlotLabel,
      originUrl: getRequestOrigin(req),
      ipAddress: getClientIp(req),
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    if (result.transaction) {
      await updateHubOrderPaymentState({
        orderId: result.transaction.order_id,
        orderCode: result.transaction.order_code,
        paymentStatus: result.transaction.status,
        invoiceId: result.transaction.invoice_id,
        paymentGatewayMethod: result.transaction.payment_method,
      });
    }

    res.json({
      success: true,
      mode: isRealZiniPayKeyConfigured() ? 'live_api' : 'hosted_gateway',
      invoiceId: result.invoiceId,
      paymentUrl: result.paymentUrl,
      transaction: result.transaction,
      slotRemaining: result.slotRemaining,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'ZiniPay payment initiation failed',
    });
  }
});

/**
 * 3. GET /api/payments/invoice/:invoiceId
 * Returns invoice details for the ZiniPay checkout/verification screen (never exposes API keys).
 */
paymentRouter.get('/invoice/:invoiceId', async (req: Request, res: Response) => {
  await hydratePaymentStoreFromSupabase();
  const invoiceId = String(req.params.invoiceId || '').trim();
  const tx = getTransactionByInvoiceOrOrder(invoiceId);
  if (!tx) {
    res.status(404).json({
      success: false,
      message: 'ইনভয়েস খুঁজে পাওয়া যায়নি। (Invoice not found)',
    });
    return;
  }

  res.json({
    success: true,
    liveApiConfigured: isRealZiniPayKeyConfigured(),
    transaction: {
      id: tx.id,
      order_id: tx.order_id,
      order_code: tx.order_code,
      order_type: tx.order_type,
      invoice_id: tx.invoice_id,
      transaction_id: tx.transaction_id,
      provider: tx.provider,
      payment_method: tx.payment_method,
      amount: tx.amount,
      currency: tx.currency,
      status: tx.status,
      customer_name: tx.customer_name,
      customer_phone: tx.customer_phone,
      preorder_date: tx.preorder_date,
      preorder_slot: tx.preorder_slot,
      preorder_slot_id: tx.preorder_slot_id,
      payment_url: tx.payment_url,
      verified_at: tx.verified_at,
      verified_by: tx.verified_by,
      failure_reason: tx.failure_reason,
      created_at: tx.created_at,
    },
  });
});

/**
 * 4. POST /api/payments/zinipay/verify
 * Server-side payment verification endpoint.
 * Never trusts frontend redirect URLs alone—verifies invoice ID, order ID, amount, and currency (BDT),
 * prevents duplicate payments & reused TrxIDs, and transitions pre-orders to 'confirmed' ONLY when verified paid.
 */
paymentRouter.post(['/zinipay/verify', '/verify'], async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const invoiceId = body.invoiceId || body.invoice_id ? String(body.invoiceId || body.invoice_id).trim() : undefined;
    const orderCode = body.orderCode || body.order_code ? String(body.orderCode || body.order_code).trim() : undefined;
    const transactionId =
      body.transactionId || body.transaction_id
        ? String(body.transactionId || body.transaction_id).trim()
        : undefined;
    const simulatedOutcome = body.simulatedOutcome as
      | 'paid'
      | 'failed'
      | 'pending'
      | 'cancelled'
      | 'duplicate'
      | undefined;
    const selectedChannel = body.selectedChannel as ZiniPayMethodChannel | undefined;

    if (!invoiceId && !orderCode) {
      res.status(400).json({
        success: false,
        message: 'invoiceId অথবা orderCode প্রদান করা আবশ্যক।',
      });
      return;
    }

    const result = await verifyAndFinalizePayment({
      invoiceId,
      orderCode,
      transactionId,
      simulatedOutcome,
      selectedChannel,
      actor: body.actor || 'customer',
      ipAddress: getClientIp(req),
    });

    let updatedOrder = null;
    if (result.transaction) {
      updatedOrder = await updateHubOrderPaymentState({
        orderId: result.transaction.order_id,
        orderCode: result.transaction.order_code,
        paymentStatus: result.status,
        orderStatusIfPaid: result.orderStatusShouldBe === 'confirmed' ? 'confirmed' : undefined,
        invoiceId: result.transaction.invoice_id,
        transactionId: result.transaction.transaction_id,
        paymentGatewayMethod: result.transaction.payment_method,
        verifiedBy: result.transaction.verified_by,
        failureReason: result.transaction.failure_reason,
        paidAmount: result.status === 'paid' ? result.transaction.amount : undefined,
        paidAt: result.transaction.verified_at,
      });
    }

    res.json({
      ...result,
      updatedOrder,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      messageBn: 'পেমেন্ট ভেরিফিকেশনে ত্রুটি ঘটেছে।',
      messageEn: err?.message || 'Server error during payment verification',
    });
  }
});

/**
 * 5. GET & POST /api/zinipay/webhook (and /api/payments/zinipay/webhook)
 * Official ZiniPay Server-to-Server Webhook Handler.
 * Supports both query parameters (?invoice_id=INVOICE_ID&status=true) and JSON body payloads,
 * logs the webhook event, and performs server-side verification via POST /v1/payment/verify.
 */
paymentRouter.all(['/zinipay/webhook', '/webhook'], async (req: Request, res: Response) => {
  try {
    const bodyPayload = req.body && typeof req.body === 'object' ? req.body : {};
    const queryPayload = req.query && typeof req.query === 'object' ? req.query : {};
    const payload: Record<string, any> = { ...queryPayload, ...bodyPayload };

    const signatureHeader = String(
      req.headers['x-zinipay-signature'] ||
        req.headers['zini-api-key'] ||
        req.headers['x-webhook-signature'] ||
        ''
    ).trim();

    if (
      signatureHeader &&
      ENV.ZINIPAY_WEBHOOK_SECRET &&
      ENV.ZINIPAY_WEBHOOK_SECRET !== 'your-zinipay-webhook-secret'
    ) {
      const computedHmac = crypto
        .createHmac('sha256', ENV.ZINIPAY_WEBHOOK_SECRET)
        .update(JSON.stringify(bodyPayload))
        .digest('hex');

      const matchesSecret =
        signatureHeader === ENV.ZINIPAY_WEBHOOK_SECRET ||
        signatureHeader === computedHmac ||
        signatureHeader === ENV.ZINIPAY_API_KEY;

      if (!matchesSecret) {
        res.status(401).json({ success: false, message: 'Invalid ZiniPay webhook signature' });
        return;
      }
    }

    const invoiceId = String(
      payload.invoice_id ||
        payload.invoiceId ||
        payload.metadata?.invoice_id ||
        req.query?.invoice_id ||
        req.query?.invoiceId ||
        ''
    ).trim();
    const orderCode = String(
      payload.metadata?.order_code ||
        payload.order_code ||
        payload.order_id ||
        req.query?.order_code ||
        req.query?.order_id ||
        ''
    ).trim();
    const trxId = String(
      payload.transaction_id ||
        payload.transactionId ||
        payload.trx_id ||
        req.query?.transaction_id ||
        ''
    ).trim();
    const rawStatus = String(payload.status ?? req.query?.status ?? '').toUpperCase();

    recordPaymentAuditLog({
      invoice_id: invoiceId || undefined,
      transaction_id: trxId || undefined,
      order_code: orderCode || 'UNKNOWN',
      event_type: 'WEBHOOK_RECEIVED',
      actor: 'zinipay_webhook',
      new_status: rawStatus.toLowerCase() || 'received',
      amount: Number(payload.amount || 0),
      details: `ZiniPay webhook (${req.method}) received for invoice ${invoiceId || 'N/A'} with status ${rawStatus || 'N/A'}`,
      ip_address: getClientIp(req),
    });

    const outcome: 'paid' | 'failed' | 'pending' =
      rawStatus === 'COMPLETED' ||
      rawStatus === 'PAID' ||
      rawStatus === 'SUCCESS' ||
      rawStatus === 'TRUE' ||
      payload.status === true ||
      payload.status === 'true'
        ? 'paid'
        : rawStatus === 'FAILED' || rawStatus === 'CANCELLED' || rawStatus === 'FALSE'
        ? 'failed'
        : 'pending';

    const verifyRes = await verifyAndFinalizePayment({
      invoiceId: invoiceId || undefined,
      orderCode: orderCode || undefined,
      transactionId: trxId || undefined,
      simulatedOutcome: isRealZiniPayKeyConfigured() ? undefined : outcome,
      actor: 'zinipay_webhook',
      ipAddress: getClientIp(req),
    });

    if (verifyRes.transaction) {
      await updateHubOrderPaymentState({
        orderId: verifyRes.transaction.order_id,
        orderCode: verifyRes.transaction.order_code,
        paymentStatus: verifyRes.status,
        orderStatusIfPaid: verifyRes.orderStatusShouldBe === 'confirmed' ? 'confirmed' : undefined,
        invoiceId: verifyRes.transaction.invoice_id,
        transactionId: verifyRes.transaction.transaction_id,
        paymentGatewayMethod: verifyRes.transaction.payment_method,
        verifiedBy: verifyRes.transaction.verified_by || 'webhook',
        failureReason: verifyRes.transaction.failure_reason,
        paidAmount: verifyRes.status === 'paid' ? verifyRes.transaction.amount : undefined,
        paidAt: verifyRes.transaction.verified_at,
      });
    } else if (invoiceId) {
      await hydrateQrStoreFromSupabase();
      await verifyQrSubscriptionZiniPay({
        invoiceId,
        restaurantId: payload.metadata?.restaurant_id ? String(payload.metadata.restaurant_id) : undefined,
        actor: 'zinipay_webhook',
      });
    }

    res.json({
      success: true,
      status: verifyRes.status,
      duplicatePrevented: verifyRes.duplicatePrevented || false,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Webhook processing error',
    });
  }
});

/**
 * 6. POST /api/payments/zinipay/refund
 * Admin endpoint to refund a transaction and update both transaction & order payment_status to 'refunded'.
 */
paymentRouter.post(['/zinipay/refund', '/refund'], async (req: Request, res: Response) => {
  try {
    await hydratePaymentStoreFromSupabase();
    const body = req.body || {};
    const invoiceId = body.invoiceId || body.invoice_id;
    const orderCode = body.orderCode || body.order_code;
    const reason = String(body.reason || 'Admin initiated refund').trim();

    if (!invoiceId && !orderCode) {
      res.status(400).json({
        success: false,
        messageBn: 'রিফান্ডের জন্য ইনভয়েস আইডি অথবা অর্ডার কোড প্রয়োজন।',
        messageEn: 'Missing invoiceId or orderCode for refund.',
      });
      return;
    }

    const result = refundPaymentTransaction({
      invoiceId,
      orderCode,
      reason,
      ipAddress: getClientIp(req),
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    let updatedOrder = null;
    if (result.transaction) {
      updatedOrder = await updateHubOrderPaymentState({
        orderId: result.transaction.order_id,
        orderCode: result.transaction.order_code,
        paymentStatus: 'refunded',
        invoiceId: result.transaction.invoice_id,
        transactionId: result.transaction.transaction_id,
        refundedAt: result.transaction.refunded_at,
        refundReason: result.transaction.refund_reason,
      });
    }

    res.json({
      ...result,
      updatedOrder,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      messageBn: 'রিফান্ড সম্পন্ন করতে সমস্যা হয়েছে।',
      messageEn: err?.message || 'Refund failed',
    });
  }
});

/**
 * 7. GET /api/payments/transactions
 * Returns all ZiniPay & COD payment transactions and security audit logs for the Admin Dashboard.
 */
paymentRouter.get('/transactions', async (_req: Request, res: Response) => {
  await hydratePaymentStoreFromSupabase();
  const transactions = getAllPaymentTransactions();
  const auditLogs = getAllPaymentAuditLogs();

  res.json({
    success: true,
    liveApiConfigured: isRealZiniPayKeyConfigured(),
    transactions,
    auditLogs,
  });
});
