import {
  OrderType,
  PaymentAuditLog,
  PaymentMethod,
  PaymentStatus,
  PaymentTransaction,
  ZiniPayChannel,
} from '../types';
import { safeResponseJson } from '../utils/safeFetch';
import {
  PRODUCTION_API_ORIGIN,
  resilientFetch,
  shouldAllowProdFailover,
} from './apiBase';
import { Store } from './store';

export interface PreorderSlotAvailability {
  id: string;
  labelEn: string;
  labelBn: string;
  capacity: number;
  slot_key: string;
  preorder_date: string;
  reserved_count: number;
  remaining_capacity: number;
  is_full: boolean;
}

export const PaymentClient = {
  async fetchPreorderSlots(dateStr: string): Promise<PreorderSlotAvailability[]> {
    try {
      const res = await resilientFetch(`/api/payments/slots?date=${encodeURIComponent(dateStr)}`);
      const { data } = await safeResponseJson<{ success?: boolean; slots?: PreorderSlotAvailability[] }>(res);
      if (data?.success && Array.isArray(data.slots)) {
        return data.slots;
      }
    } catch (err) {
      console.warn('Could not fetch preorder slots:', err);
    }
    return [
      {
        id: 'slot-12-13',
        labelEn: '12:00 PM - 01:00 PM',
        labelBn: 'দুপুর ১২:০০ - ০১:০০',
        capacity: 8,
        slot_key: `${dateStr}__slot-12-13`,
        preorder_date: dateStr,
        reserved_count: 0,
        remaining_capacity: 8,
        is_full: false,
      },
      {
        id: 'slot-13-14',
        labelEn: '01:00 PM - 02:00 PM',
        labelBn: 'দুপুর ০১:০০ - ০২:০০',
        capacity: 8,
        slot_key: `${dateStr}__slot-13-14`,
        preorder_date: dateStr,
        reserved_count: 0,
        remaining_capacity: 8,
        is_full: false,
      },
      {
        id: 'slot-18-19',
        labelEn: '06:00 PM - 07:00 PM',
        labelBn: 'সন্ধ্যা ০৬:০০ - ০৭:০০',
        capacity: 8,
        slot_key: `${dateStr}__slot-18-19`,
        preorder_date: dateStr,
        reserved_count: 0,
        remaining_capacity: 8,
        is_full: false,
      },
      {
        id: 'slot-20-21',
        labelEn: '08:00 PM - 09:00 PM',
        labelBn: 'রাত ০৮:০০ - ০৯:০০',
        capacity: 8,
        slot_key: `${dateStr}__slot-20-21`,
        preorder_date: dateStr,
        reserved_count: 0,
        remaining_capacity: 8,
        is_full: false,
      },
    ];
  },

  async initiateZiniPaySession(params: {
    orderId: string;
    orderCode: string;
    orderType: OrderType;
    paymentMethod: PaymentMethod;
    preferredChannel?: ZiniPayChannel;
    amount: number;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    preorderDate?: string;
    preorderSlotId?: string;
    preorderSlotLabel?: string;
  }): Promise<{
    success: boolean;
    message?: string;
    invoiceId?: string;
    paymentUrl?: string;
    transaction?: PaymentTransaction;
  }> {
    let lastErrorMessage =
      'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';

    const requestInit: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(params),
    };

    const parseCreateResponse = async (res: Response) => {
      const { data, isHtml } = await safeResponseJson<{
        success?: boolean;
        message?: string;
        invoiceId?: string;
        paymentUrl?: string;
        transaction?: PaymentTransaction;
      }>(res);
      return { res, data, isHtml };
    };

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        let { res, data, isHtml } = await parseCreateResponse(
          await resilientFetch('/api/payments/zinipay/create', requestInit)
        );

        if ((!data || isHtml || res.status === 502 || res.status === 503 || res.status === 504) && shouldAllowProdFailover()) {
          try {
            const prodRes = await fetch(`${PRODUCTION_API_ORIGIN}/api/payments/zinipay/create`, {
              ...requestInit,
              credentials: 'omit',
            });
            ({ res, data, isHtml } = await parseCreateResponse(prodRes));
          } catch {
            // fall through to retry logic
          }
        }

        if ((res.status === 502 || res.status === 503 || res.status === 504 || isHtml) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }

        if (!data || isHtml) {
          return {
            success: false,
            message:
              'অনলাইন পেমেন্ট গেটওয়ে এই মুহূর্তে পাওয়া যাচ্ছে না। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন অথবা ক্যাশ অন ডেলিভারি (COD) নির্বাচন করুন।',
          };
        }

        if (!res.ok || !data.success) {
          return {
            success: false,
            message: data.message || 'পেমেন্ট সেশন তৈরি করা সম্ভব হয়নি।',
          };
        }

        if (data.transaction) {
          Store.applyVerifiedPaymentToOrder(params.orderCode, {
            payment_status: data.transaction.status as PaymentStatus,
            invoice_id: data.invoiceId,
            payment_gateway_method: data.transaction.payment_method,
          });
        }

        return {
          success: true,
          invoiceId: data.invoiceId,
          paymentUrl: data.paymentUrl,
          transaction: data.transaction,
        };
      } catch (err: any) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          lastErrorMessage =
            'আপনার ডিভাইসে ইন্টারনেট সংযোগ নেই। ইন্টারনেট চালু করে আবার চেষ্টা করুন।';
          break;
        }
        if (shouldAllowProdFailover()) {
          try {
            const prodRes = await fetch(`${PRODUCTION_API_ORIGIN}/api/payments/zinipay/create`, {
              ...requestInit,
              credentials: 'omit',
            });
            const { res, data, isHtml } = await parseCreateResponse(prodRes);
            if (data && !isHtml) {
              if (!res.ok || !data.success) {
                return {
                  success: false,
                  message: data.message || 'পেমেন্ট সেশন তৈরি করা সম্ভব হয়নি।',
                };
              }
              if (data.transaction) {
                Store.applyVerifiedPaymentToOrder(params.orderCode, {
                  payment_status: data.transaction.status as PaymentStatus,
                  invoice_id: data.invoiceId,
                  payment_gateway_method: data.transaction.payment_method,
                });
              }
              return {
                success: true,
                invoiceId: data.invoiceId,
                paymentUrl: data.paymentUrl,
                transaction: data.transaction,
              };
            }
          } catch {
            // fall through to retry logic
          }
        }
        if (err?.message && !/failed to fetch|networkerror|load failed/i.test(String(err.message))) {
          lastErrorMessage = `সার্ভারের সাথে সংযোগে সমস্যা হয়েছে (${err.message})। অনুগ্রহ করে আবার চেষ্টা করুন।`;
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          continue;
        }
      }
    }

    return {
      success: false,
      message: lastErrorMessage,
    };
  },

  async recordCodOrderTransaction(params: {
    orderId: string;
    orderCode: string;
    amount: number;
    customerName: string;
    customerPhone: string;
  }): Promise<{
    success: boolean;
    invoiceId?: string;
    transaction?: PaymentTransaction;
  }> {
    try {
      const res = await resilientFetch('/api/payments/zinipay/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          orderId: params.orderId,
          orderCode: params.orderCode,
          orderType: 'regular',
          paymentMethod: 'cod',
          preferredChannel: 'cod',
          amount: params.amount,
          customerName: params.customerName,
          customerPhone: params.customerPhone,
        }),
      });
      const { data } = await safeResponseJson<{
        success?: boolean;
        invoiceId?: string;
        transaction?: PaymentTransaction;
      }>(res);

      Store.applyVerifiedPaymentToOrder(params.orderCode, {
        payment_status: 'unpaid',
        invoice_id: data?.invoiceId || `COD-${params.orderCode}`,
        payment_gateway_method: 'cod',
      });
      return {
        success: Boolean(res.ok && data?.success),
        invoiceId: data?.invoiceId || `COD-${params.orderCode}`,
        transaction: data?.transaction,
      };
    } catch {
      Store.applyVerifiedPaymentToOrder(params.orderCode, {
        payment_status: 'unpaid',
        invoice_id: `COD-${params.orderCode}`,
        payment_gateway_method: 'cod',
      });
      return {
        success: true,
        invoiceId: `COD-${params.orderCode}`,
      };
    }
  },

  async getInvoiceDetails(invoiceId: string): Promise<{
    success: boolean;
    liveApiConfigured?: boolean;
    transaction?: PaymentTransaction;
    message?: string;
  }> {
    const path = `/api/payments/invoice/${encodeURIComponent(invoiceId)}`;
    const fetchInvoiceFrom = async (url: string, omitCreds = false) => {
      const res = omitCreds
        ? await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit' })
        : await resilientFetch(url, { headers: { Accept: 'application/json' } });
      const { data, isHtml } = await safeResponseJson<{
        success?: boolean;
        liveApiConfigured?: boolean;
        transaction?: PaymentTransaction;
        message?: string;
      }>(res);
      return { res, data, isHtml };
    };

    try {
      let { res, data, isHtml } = await fetchInvoiceFrom(path);

      if ((!data || isHtml || !res.ok || !data.success) && shouldAllowProdFailover()) {
        try {
          ({ res, data, isHtml } = await fetchInvoiceFrom(`${PRODUCTION_API_ORIGIN}${path}`, true));
        } catch {
          // keep original result
        }
      }

      if (!data || isHtml || !res.ok || !data.success) {
        return { success: false, message: data?.message || 'ইনভয়েস পাওয়া যায়নি।' };
      }
      return {
        success: true,
        liveApiConfigured: data.liveApiConfigured,
        transaction: data.transaction,
        message: data.message,
      };
    } catch {
      if (shouldAllowProdFailover()) {
        try {
          const { res, data, isHtml } = await fetchInvoiceFrom(`${PRODUCTION_API_ORIGIN}${path}`, true);
          if (data && !isHtml && res.ok && data.success) {
            return {
              success: true,
              liveApiConfigured: data.liveApiConfigured,
              transaction: data.transaction,
              message: data.message,
            };
          }
        } catch {
          // ignore
        }
      }
      return { success: false, message: 'ইনভয়েস তথ্য লোড করতে সমস্যা হয়েছে।' };
    }
  },

  async verifyPaymentServerSide(params: {
    invoiceId?: string;
    orderCode?: string;
    transactionId?: string;
    simulatedOutcome?: 'paid' | 'failed' | 'pending' | 'cancelled' | 'duplicate';
    selectedChannel?: ZiniPayChannel;
    actor?: 'customer' | 'admin' | 'system';
  }): Promise<{
    success: boolean;
    alreadyPaid?: boolean;
    duplicatePrevented?: boolean;
    status: PaymentStatus;
    orderStatusShouldBe?: 'confirmed' | 'pending' | 'cancelled';
    messageBn: string;
    messageEn: string;
    transaction?: PaymentTransaction;
  }> {
    const requestInit: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(params),
    };

    const applyVerifyPayload = (data: Record<string, any>) => {
      if (data.transaction) {
        Store.applyVerifiedPaymentToOrder(data.transaction.order_code, {
          payment_status: data.status as PaymentStatus,
          order_status: data.orderStatusShouldBe === 'confirmed' ? 'confirmed' : undefined,
          invoice_id: data.transaction.invoice_id,
          transaction_id: data.transaction.transaction_id,
          payment_gateway_method: data.transaction.payment_method,
          payment_verified_by:
            data.transaction.verified_by ||
            (data.status === 'paid' ? 'manual' : undefined),
          payment_failure_reason: data.transaction.failure_reason,
          paid_amount: data.status === 'paid' ? data.transaction.amount : undefined,
          paid_at: data.transaction.verified_at,
        });
      }

      return {
        success: Boolean(data.success),
        alreadyPaid: data.alreadyPaid,
        duplicatePrevented: data.duplicatePrevented,
        status: (data.status as PaymentStatus) || 'unpaid',
        orderStatusShouldBe: data.orderStatusShouldBe,
        messageBn: data.messageBn || 'পেমেন্ট যাচাই সম্পন্ন।',
        messageEn: data.messageEn || 'Payment verification completed.',
        transaction: data.transaction,
      };
    };

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        let res = await resilientFetch('/api/payments/zinipay/verify', requestInit);
        let { data, isHtml } = await safeResponseJson<Record<string, any>>(res);

        const isInvoiceMissingLocally =
          res.status === 404 ||
          (!data?.success && /not found|পাওয়া যায়নি/i.test(String(data?.messageEn || data?.messageBn || '')));

        if (
          (!data || isHtml || res.status === 502 || res.status === 503 || res.status === 504 || isInvoiceMissingLocally) &&
          shouldAllowProdFailover()
        ) {
          try {
            const prodRes = await fetch(`${PRODUCTION_API_ORIGIN}/api/payments/zinipay/verify`, {
              ...requestInit,
              credentials: 'omit',
            });
            const prodParsed = await safeResponseJson<Record<string, any>>(prodRes);
            if (prodParsed.data && !prodParsed.isHtml) {
              res = prodRes;
              data = prodParsed.data;
              isHtml = prodParsed.isHtml;
            }
          } catch {
            // keep local result
          }
        }

        if ((res.status === 502 || res.status === 503 || res.status === 504 || isHtml) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }

        if (!data || isHtml) {
          return {
            success: false,
            status: 'pending',
            messageBn: 'পেমেন্ট সার্ভারের সাথে সংযোগ স্থাপন করা যাচ্ছে না। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
            messageEn: 'Payment verification server is temporarily unreachable.',
          };
        }

        return applyVerifyPayload(data);
      } catch {
        if (shouldAllowProdFailover()) {
          try {
            const prodRes = await fetch(`${PRODUCTION_API_ORIGIN}/api/payments/zinipay/verify`, {
              ...requestInit,
              credentials: 'omit',
            });
            const { data, isHtml } = await safeResponseJson<Record<string, any>>(prodRes);
            if (data && !isHtml) {
              return applyVerifyPayload(data);
            }
          } catch {
            // fall through
          }
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
      }
    }

    return {
      success: false,
      status: 'unpaid',
      messageBn: 'পেমেন্ট যাচাই করতে সার্ভার ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      messageEn: 'Server verification error',
    };
  },

  async refundPayment(params: {
    invoiceId?: string;
    orderCode?: string;
    reason: string;
  }): Promise<{
    success: boolean;
    messageBn: string;
    messageEn: string;
    transaction?: PaymentTransaction;
  }> {
    try {
      let res = await resilientFetch('/api/payments/zinipay/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(params),
      });
      let { data, isHtml } = await safeResponseJson<Record<string, any>>(res);
      if ((!data || isHtml || res.status === 404) && shouldAllowProdFailover()) {
        try {
          const prodRes = await fetch(`${PRODUCTION_API_ORIGIN}/api/payments/zinipay/refund`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(params),
            credentials: 'omit',
          });
          const prodParsed = await safeResponseJson<Record<string, any>>(prodRes);
          if (prodParsed.data && !prodParsed.isHtml) {
            res = prodRes;
            data = prodParsed.data;
            isHtml = prodParsed.isHtml;
          }
        } catch {
          // ignore
        }
      }
      if (!data || isHtml) {
        return {
          success: false,
          messageBn: 'রিফান্ড সার্ভার এই মুহূর্তে সাড়া দিচ্ছে না।',
          messageEn: 'Refund endpoint unavailable.',
        };
      }

      if (data.success && data.transaction) {
        Store.applyVerifiedPaymentToOrder(data.transaction.order_code, {
          payment_status: 'refunded',
          invoice_id: data.transaction.invoice_id,
          transaction_id: data.transaction.transaction_id,
          refunded_at: data.transaction.refunded_at,
          refund_reason: data.transaction.refund_reason,
        });
      }
      return {
        success: Boolean(data.success),
        messageBn: data.messageBn || 'রিফান্ড স্ট্যাটাস আপডেট হয়েছে।',
        messageEn: data.messageEn || 'Refund status updated.',
        transaction: data.transaction,
      };
    } catch {
      return {
        success: false,
        messageBn: 'রিফান্ড সম্পন্ন করা যায়নি।',
        messageEn: 'Refund failed',
      };
    }
  },

  async fetchAdminPaymentLedger(): Promise<{
    liveApiConfigured: boolean;
    transactions: PaymentTransaction[];
    auditLogs: PaymentAuditLog[];
  }> {
    try {
      const res = await resilientFetch('/api/payments/transactions', {
        headers: { Accept: 'application/json' },
      });
      const { data } = await safeResponseJson<{
        success?: boolean;
        liveApiConfigured?: boolean;
        transactions?: PaymentTransaction[];
        auditLogs?: PaymentAuditLog[];
      }>(res);
      if (data?.success) {
        return {
          liveApiConfigured: Boolean(data.liveApiConfigured),
          transactions: Array.isArray(data.transactions) ? data.transactions : [],
          auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
        };
      }
    } catch {
      // ignore
    }
    return { liveApiConfigured: false, transactions: [], auditLogs: [] };
  },
};
