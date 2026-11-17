import { Router, type Request, type Response } from 'express';
import {
  adminManageSubscription,
  confirmQrCashAtCounterPayment,
  createCustomerQrOrder,
  getAdminQrPremiumOverview,
  getRestaurantQrBundle,
  manageRestaurantStaff,
  manageRestaurantTable,
  resolveQrScanToken,
   reviewSubscriptionPayment,
  sendAdminExpiryReminder,
  setNationwideQrStatus,
  submitSubscriptionPayment,
  updateQrOrderPreparationStatus,
} from '../services/qrPremiumService.ts';

export const qrPremiumRouter = Router();

// 1. Restaurant Bundle: Subscription, Tables, QR Orders, Kitchen Events, Staff, Audit Logs
qrPremiumRouter.get('/restaurant/:restaurantId', (req: Request, res: Response) => {
  const restaurantId = String(req.params.restaurantId || '').trim();
  const restaurantName = String(req.query.name || '').trim() || undefined;
  const originUrl = `${req.protocol}://${req.get('host')}`;
  const bundle = getRestaurantQrBundle(restaurantId, restaurantName, originUrl);
  res.json({ success: true, ...bundle });
});

// 2. Resolve Customer QR Scan Token
qrPremiumRouter.get('/resolve/:token', (req: Request, res: Response) => {
  const token = String(req.params.token || '').trim();
  const result = resolveQrScanToken(token);
  const orders = result.restaurantId
    ? getRestaurantQrBundle(result.restaurantId).qrOrders
    : [];
  res.json({
    ...result,
    recentOrders: orders.slice(0, 20),
  });
});

// 3. Submit ৳250 bKash Subscription Payment (Restaurant Owner)
qrPremiumRouter.post('/subscription/pay', (req: Request, res: Response) => {
  const body = req.body || {};
  const result = submitSubscriptionPayment({
    restaurantId: String(body.restaurantId || ''),
    restaurantName: String(body.restaurantName || 'Restaurant Partner'),
    restaurantPhone: body.restaurantPhone ? String(body.restaurantPhone) : undefined,
    district: body.district ? String(body.district) : undefined,
    upazila: body.upazila ? String(body.upazila) : undefined,
    senderNumber: String(body.senderNumber || ''),
    transactionId: String(body.transactionId || ''),
    amount: Number(body.amount) || 250,
    paymentDatetime: body.paymentDatetime ? String(body.paymentDatetime) : undefined,
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 4. Table Management (Add, Edit, Delete, Regenerate QR, Toggle Active)
qrPremiumRouter.post('/tables/manage', (req: Request, res: Response) => {
  const body = req.body || {};
  const originUrl = `${req.protocol}://${req.get('host')}`;
  const result = manageRestaurantTable({
    restaurantId: String(body.restaurantId || ''),
    action: body.action,
    tableId: body.tableId ? String(body.tableId) : undefined,
    tableNumber: body.tableNumber ? String(body.tableNumber) : undefined,
    capacity: body.capacity ? Number(body.capacity) : undefined,
    originUrl,
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 5. Place Customer QR Order (Dine-in or Takeaway, Cash at Counter or Online bKash)
qrPremiumRouter.post('/orders/create', (req: Request, res: Response) => {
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
qrPremiumRouter.post('/orders/confirm-cash', (req: Request, res: Response) => {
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
qrPremiumRouter.post('/orders/status', (req: Request, res: Response) => {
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
qrPremiumRouter.post('/staff/manage', (req: Request, res: Response) => {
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
qrPremiumRouter.get('/admin/overview', (_req: Request, res: Response) => {
  res.json({
    success: true,
    ...getAdminQrPremiumOverview(),
  });
});

// 10. Admin Approve / Reject bKash Subscription Payment
qrPremiumRouter.post('/admin/review-payment', (req: Request, res: Response) => {
  const body = req.body || {};
  const result = reviewSubscriptionPayment({
    paymentId: String(body.paymentId || ''),
    action: body.action === 'reject' ? 'reject' : 'approve',
    adminActor: String(body.adminActor || 'PenguFood Admin'),
    rejectionReason: body.rejectionReason ? String(body.rejectionReason) : undefined,
  });
  res.status(result.success ? 200 : 400).json(result);
});

// 11. Admin Activate / Deactivate / Extend / Expire Subscription
qrPremiumRouter.post('/admin/manage-subscription', (req: Request, res: Response) => {
  const body = req.body || {};
  const subscription = adminManageSubscription({
    restaurantId: String(body.restaurantId || ''),
    restaurantName: String(body.restaurantName || 'Restaurant'),
    action: body.action,
    adminActor: String(body.adminActor || 'PenguFood Admin'),
  });
  res.json({ success: true, subscription });
});

// 12. Admin Toggle Nationwide QR Availability & Send Expiry Reminder
qrPremiumRouter.post('/admin/nationwide-toggle', (req: Request, res: Response) => {
  const body = req.body || {};
  const enabled = setNationwideQrStatus(Boolean(body.enabled), String(body.adminActor || 'Admin'));
  res.json({ success: true, nationwideQrEnabled: enabled });
});

qrPremiumRouter.post('/admin/send-reminder', (req: Request, res: Response) => {
  const body = req.body || {};
  const log = sendAdminExpiryReminder(
    String(body.restaurantId || ''),
    String(body.adminActor || 'PenguFood Admin')
  );
  res.json({ success: true, log });
});
