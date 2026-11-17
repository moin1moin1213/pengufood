import { Router, type Request, type Response } from 'express';
import {
  adminManageSubscription,
  confirmQrCashAtCounterPayment,
  createCustomerQrOrder,
  getAdminQrPremiumOverview,
  getRestaurantAndMenuForQrResolve,
  getRestaurantQrBundle,
  hydrateQrStoreFromSupabase,
  initiateQrSubscriptionZiniPay,
  manageRestaurantStaff,
  manageRestaurantTable,
  resolveQrPlanSpec,
  resolveQrScanToken,
  reviewSubscriptionPayment,
  sendAdminExpiryReminder,
  setNationwideQrStatus,
  submitSubscriptionPayment,
  updateQrOrderPreparationStatus,
  verifyQrSubscriptionZiniPay,
} from '../services/qrPremiumService.ts';

export const qrPremiumRouter = Router();

function getQrOrigin(req: Request): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.startsWith('http')) {
    return originHeader.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`.replace(/\/$/, '');
}

// 1. Restaurant Bundle: Subscription, Tables, QR Orders, Kitchen Events, Staff, Audit Logs
qrPremiumRouter.get('/restaurant/:restaurantId', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const restaurantId = String(req.params.restaurantId || '').trim();
  const restaurantName = String(req.query.name || '').trim() || undefined;
  const bundle = getRestaurantQrBundle(restaurantId, restaurantName, getQrOrigin(req));
  res.json({ success: true, ...bundle });
});

// 2. Resolve Customer QR Scan Token (returns table + subscription + restaurant details + foods + categories)
qrPremiumRouter.get('/resolve/:token', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const token = String(req.params.token || '').trim();
  const tableLabel = String(req.query.table || '').trim() || undefined;
  const preResolvedMenu = await getRestaurantAndMenuForQrResolve(token);
  const knownRestName = preResolvedMenu.restaurant
    ? String(preResolvedMenu.restaurant.name_bn || preResolvedMenu.restaurant.name || '')
    : undefined;
  const result = resolveQrScanToken(token, tableLabel, knownRestName);
  const orders = result.restaurantId
    ? getRestaurantQrBundle(result.restaurantId).qrOrders
    : [];
  const resolvedMenu =
    result.restaurantId && result.restaurantId === token
      ? preResolvedMenu
      : await getRestaurantAndMenuForQrResolve(result.restaurantId);
  res.json({
    ...result,
    restaurant: resolvedMenu.restaurant,
    foods: resolvedMenu.foods,
    categories: resolvedMenu.categories,
    recentOrders: orders.slice(0, 20),
  });
});

// 3A. Create Live ZiniPay Checkout Session for QR Premium (1 Month 250 / 6 Months 1200 / 1 Year 2100)
qrPremiumRouter.post('/subscription/zinipay/create', async (req: Request, res: Response) => {
  try {
    await hydrateQrStoreFromSupabase();
    const body = req.body || {};
    const plan = resolveQrPlanSpec(body.planId || body.plan_id, Number(body.amount) || undefined);
    const result = await initiateQrSubscriptionZiniPay({
      restaurantId: String(body.restaurantId || body.restaurant_id || '').trim(),
      restaurantName: String(body.restaurantName || body.restaurant_name || 'Restaurant Partner').trim(),
      restaurantPhone: body.restaurantPhone ? String(body.restaurantPhone) : undefined,
      district: body.district ? String(body.district) : undefined,
      upazila: body.upazila ? String(body.upazila) : undefined,
      planId: plan.id,
      originUrl: getQrOrigin(req),
    });
    res.status(result.success ? 200 : 400).json(result);
  } catch (err: any) {
    res.status(500).json({
      success: false,
      messageBn: 'ZiniPay সেশন তৈরি করা যায়নি।',
      messageEn: err?.message || 'ZiniPay session creation failed.',
    });
  }
});

// 3B. Verify ZiniPay Subscription Payment & Auto-Activate QR Premium
qrPremiumRouter.post('/subscription/zinipay/verify', async (req: Request, res: Response) => {
  try {
    await hydrateQrStoreFromSupabase();
    const body = req.body || {};
    const result = await verifyQrSubscriptionZiniPay({
      invoiceId: body.invoiceId || body.invoice_id ? String(body.invoiceId || body.invoice_id).trim() : undefined,
      paymentId: body.paymentId || body.payment_id ? String(body.paymentId || body.payment_id).trim() : undefined,
      restaurantId: body.restaurantId || body.restaurant_id ? String(body.restaurantId || body.restaurant_id).trim() : undefined,
      actor: body.actor === 'admin' ? 'admin' : 'customer',
      adminActor: body.adminActor ? String(body.adminActor) : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({
      success: false,
      paid: false,
      status: 'pending',
      messageBn: 'পেমেন্ট ভেরিফিকেশনে ত্রুটি হয়েছে।',
      messageEn: err?.message || 'Verification failed',
    });
  }
});

// 3C. Submit Manual Subscription Payment (Fallback / Legacy)
qrPremiumRouter.post('/subscription/pay', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = submitSubscriptionPayment({
    restaurantId: String(body.restaurantId || ''),
    restaurantName: String(body.restaurantName || 'Restaurant Partner'),
    restaurantPhone: body.restaurantPhone ? String(body.restaurantPhone) : undefined,
    district: body.district ? String(body.district) : undefined,
    upazila: body.upazila ? String(body.upazila) : undefined,
    planId: body.planId,
    senderNumber: String(body.senderNumber || ''),
    transactionId: String(body.transactionId || ''),
    amount: Number(body.amount) || 250,
    paymentDatetime: body.paymentDatetime ? String(body.paymentDatetime) : undefined,
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 4. Table Management (Add, Edit, Delete, Regenerate QR, Toggle Active)
qrPremiumRouter.post('/tables/manage', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = manageRestaurantTable({
    restaurantId: String(body.restaurantId || ''),
    action: body.action,
    tableId: body.tableId ? String(body.tableId) : undefined,
    tableNumber: body.tableNumber ? String(body.tableNumber) : undefined,
    capacity: body.capacity ? Number(body.capacity) : undefined,
    originUrl: getQrOrigin(req),
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 5. Place Customer QR Order (Dine-in or Takeaway, Cash at Counter or Online bKash)
qrPremiumRouter.post('/orders/create', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = createCustomerQrOrder({
    restaurantId: String(body.restaurantId || ''),
    restaurantName: String(body.restaurantName || 'Restaurant'),
    qrToken: body.qrToken ? String(body.qrToken) : undefined,
    tableId: body.tableId ? String(body.tableId) : undefined,
    tableNumber: body.tableNumber ? String(body.tableNumber) : undefined,
    orderType: body.orderType === 'takeaway' ? 'takeaway' : 'dine_in',
    customerName: body.customerName ? String(body.customerName) : undefined,
    customerPhone: body.customerPhone ? String(body.customerPhone) : undefined,
    specialInstructions: body.specialInstructions ? String(body.specialInstructions) : undefined,
    paymentMethod:
      body.paymentMethod === 'bkash_online' ? 'bkash_online' : 'cash_at_counter',
    bkashSenderNumber: body.bkashSenderNumber ? String(body.bkashSenderNumber) : undefined,
    bkashTrxId: body.bkashTrxId ? String(body.bkashTrxId) : undefined,
    items: Array.isArray(body.items) ? body.items : [],
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 6. Confirm Cash at Counter Payment (Authorized Staff Only: Owner / Manager)
qrPremiumRouter.post('/orders/confirm-cash', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = confirmQrCashAtCounterPayment({
    orderId: String(body.orderId || ''),
    restaurantId: String(body.restaurantId || ''),
    actorRole: body.actorRole || 'owner',
    actorName: String(body.actorName || 'Restaurant Staff'),
  });
  res.status(result.success ? 200 : 403).json(result);
});

// 7. Update Kitchen Preparation Status (New -> Accepted -> Preparing -> Ready -> Completed)
qrPremiumRouter.post('/orders/status', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = updateQrOrderPreparationStatus({
    orderId: String(body.orderId || ''),
    restaurantId: String(body.restaurantId || ''),
    newStatus: body.newStatus,
    actorRole: body.actorRole || 'kitchen_staff',
    actorName: String(body.actorName || 'Kitchen Staff'),
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 8. Manage Restaurant Staff & Roles (Owner Only)
qrPremiumRouter.post('/staff/manage', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = manageRestaurantStaff({
    restaurantId: String(body.restaurantId || ''),
    actorRole: body.actorRole || 'owner',
    action: body.action,
    staffId: body.staffId ? String(body.staffId) : undefined,
    name: body.name ? String(body.name) : undefined,
    phone: body.phone ? String(body.phone) : undefined,
    pinCode: body.pinCode ? String(body.pinCode) : undefined,
    role: body.role,
    canManageTables: body.canManageTables,
  });
  res.status(result.success ? 200 : 403).json(result);
});

// 9. Admin Overview & Analytics
qrPremiumRouter.get('/admin/overview', async (_req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  res.json({
    success: true,
    ...getAdminQrPremiumOverview(),
  });
});

// 10. Admin Approve / Reject Subscription Payment
qrPremiumRouter.post('/admin/review-payment', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = reviewSubscriptionPayment({
    paymentId: String(body.paymentId || ''),
    action: body.action === 'reject' ? 'reject' : 'approve',
    adminActor: String(body.adminActor || 'PenguFood Admin'),
    rejectionReason: body.rejectionReason ? String(body.rejectionReason) : undefined,
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 10B. Admin Live-Verify ZiniPay Payment & Activate
qrPremiumRouter.post('/admin/verify-payment', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const result = await verifyQrSubscriptionZiniPay({
    paymentId: body.paymentId ? String(body.paymentId) : undefined,
    invoiceId: body.invoiceId ? String(body.invoiceId) : undefined,
    restaurantId: body.restaurantId ? String(body.restaurantId) : undefined,
    actor: 'admin',
    adminActor: String(body.adminActor || 'PenguFood Admin'),
  });
  res.json(result);
});

// 11. Admin Activate / Deactivate / Extend / Expire Subscription
qrPremiumRouter.post('/admin/manage-subscription', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const subscription = adminManageSubscription({
    restaurantId: String(body.restaurantId || ''),
    restaurantName: String(body.restaurantName || 'Restaurant'),
    action: body.action,
    adminActor: String(body.adminActor || 'PenguFood Admin'),
  });
  res.json({
    success: true,
    messageBn: `${subscription.restaurant_name}-এর QR Premium স্ট্যাটাস আপডেট হয়েছে।`,
    messageEn: `Updated QR Premium status for ${subscription.restaurant_name}.`,
    subscription,
  });
});

// 12. Admin Toggle Nationwide QR Availability & Send Expiry Reminder
qrPremiumRouter.post('/admin/nationwide-toggle', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const enabled = setNationwideQrStatus(Boolean(body.enabled), String(body.adminActor || 'Admin'));
  res.json({
    success: true,
    nationwideQrEnabled: enabled,
    messageBn: enabled ? 'সারাদেশে QR Premium চালু করা হয়েছে।' : 'সারাদেশে QR Premium বন্ধ করা হয়েছে।',
    messageEn: enabled ? 'Nationwide QR Premium ENABLED.' : 'Nationwide QR Premium PAUSED.',
  });
});

qrPremiumRouter.post('/admin/send-reminder', async (req: Request, res: Response) => {
  await hydrateQrStoreFromSupabase();
  const body = req.body || {};
  const log = sendAdminExpiryReminder(
    String(body.restaurantId || ''),
    String(body.adminActor || 'PenguFood Admin')
  );
  res.json({
    success: true,
    messageBn: 'রিনিউ রিমাইন্ডার পাঠানো হয়েছে।',
    messageEn: 'Renewal reminder sent.',
    log,
  });
});

