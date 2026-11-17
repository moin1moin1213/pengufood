import { Order, Restaurant } from '../types';

export interface PosPrintOptions {
  paperWidth?: '58mm' | '80mm';
  filterMyItemsOnly?: boolean;
}

/**
 * Formats a date into a clean 12-hour local time format with date.
 */
function formatReceiptDate(dateStr: string): { date: string; time: string } {
  try {
    const d = new Date(dateStr);
    const date = d.toLocaleDateString('bn-BD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const time = d.toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return { date, time };
  } catch {
    return { date: dateStr, time: '' };
  }
}

/**
 * Generates thermal-printer-optimized HTML for a 58mm or 80mm POS slip.
 */
export function generatePosReceiptHtml(
  order: Order,
  restaurant?: Restaurant | null,
  options?: PosPrintOptions
): string {
  const paperWidth = options?.paperWidth || '80mm';
  const widthPx = paperWidth === '58mm' ? '210px' : '300px';
  const { date, time } = formatReceiptDate(order.created_at);

  const restName =
    restaurant?.name_bn ||
    restaurant?.name ||
    order.restaurant_name ||
    order.items[0]?.restaurant_name ||
    'PenguFood Restaurant';

  const restPhone = restaurant?.account_phone || restaurant?.alternative_phone || '';
  const restAddress = restaurant?.address_bn || restaurant?.address || '';

  const relevantItems =
    options?.filterMyItemsOnly && restaurant?.id
      ? order.items.filter((it) => !it.restaurant_id || it.restaurant_id === restaurant.id)
      : order.items;

  const itemsToPrint = relevantItems.length > 0 ? relevantItems : order.items;
  const itemsSubtotal = itemsToPrint.reduce((acc, it) => acc + it.unit_price * it.quantity, 0);

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>POS Receipt #${order.order_code || order.id.slice(-6)}</title>
  <style>
    @page {
      size: ${paperWidth} auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Courier New', Courier, 'Hind Siliguri', monospace;
      font-size: ${paperWidth === '58mm' ? '11px' : '12px'};
      line-height: 1.35;
      color: #000000;
      background: #FFFFFF;
      width: ${widthPx};
      padding: 8px 6px;
      margin: 0 auto;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .center {
      text-align: center;
    }
    .right {
      text-align: right;
    }
    .bold {
      font-weight: bold;
    }
    .token-box {
      border: 2px solid #000;
      padding: 4px 0;
      margin: 6px 0;
      text-align: center;
    }
    .token-num {
      font-size: ${paperWidth === '58mm' ? '18px' : '22px'};
      font-weight: 900;
      letter-spacing: 1px;
    }
    .divider {
      border-top: 1px dashed #000;
      margin: 5px 0;
    }
    .double-divider {
      border-top: 2px double #000;
      margin: 6px 0;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    .items-table th {
      border-bottom: 1px solid #000;
      padding: 3px 0;
      font-size: ${paperWidth === '58mm' ? '10px' : '11px'};
    }
    .items-table td {
      padding: 3px 0;
      vertical-align: top;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 1.5px 0;
    }
    .total-row {
      font-size: ${paperWidth === '58mm' ? '13px' : '15px'};
      font-weight: 900;
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
      padding: 4px 0;
      margin-top: 4px;
    }
    .note-tag {
      font-size: 10px;
      padding-left: 12px;
      font-style: italic;
    }
    .barcode {
      font-family: 'Libre Barcode 39', 'Courier New', monospace;
      font-size: 26px;
      letter-spacing: 3px;
      margin: 4px 0;
    }
    @media print {
      body {
        width: 100%;
        padding: 4px;
      }
    }
  </style>
</head>
<body>
  <!-- Brand Header -->
  <div class="center">
    <div style="font-size: 10px; letter-spacing: 2px; font-weight: bold;">*** PENGUFOOD PARTNER ***</div>
    <div style="font-size: ${paperWidth === '58mm' ? '14px' : '16px'}; font-weight: 900; margin-top: 2px;">
      ${restName}
    </div>
    ${restAddress ? `<div style="font-size: 10px;">${restAddress}</div>` : ''}
    ${restPhone ? `<div style="font-size: 10px;">মোবাইল: ${restPhone}</div>` : ''}
  </div>

  <!-- Big Order Token Box -->
  <div class="token-box">
    <div style="font-size: 10px; font-weight: bold; text-transform: uppercase;">KITCHEN TOKEN / অর্ডার নং</div>
    <div class="token-num">#${order.order_code || order.id.slice(-6).toUpperCase()}</div>
    <div style="font-size: 10px; font-weight: bold;">ডেলিভারি মেমো (HOME DELIVERY)</div>
  </div>

  <!-- Meta Info -->
  <div style="font-size: 10px;">
    <div>তারিখ: ${date} • ${time}</div>
    <div>অর্ডার স্ট্যাটাস: ${order.status.toUpperCase()}</div>
    ${order.distance_km ? `<div>দূরত্ব: ${order.distance_km} কিমি</div>` : ''}
  </div>

  <div class="divider"></div>

  <!-- Customer & Delivery Address -->
  <div style="font-size: 11px;">
    <div class="bold">গ্রাহক: ${order.customer_name}</div>
    <div>মোবাইল: <span class="bold">${order.customer_phone}</span></div>
    <div>ঠিকানা: ${order.delivery_area ? `<b>${order.delivery_area}</b>, ` : ''}${order.delivery_address}</div>
    ${
      order.special_instructions
        ? `<div style="margin-top: 2px; font-size: 10px; font-style: italic; background: #EEE; padding: 2px;">নোট: "${order.special_instructions}"</div>`
        : ''
    }
  </div>

  ${
    order.assigned_rider_name
      ? `
  <div class="divider"></div>
  <div style="font-size: 10px;">
    <span class="bold">রাইডার:</span> ${order.assigned_rider_name}
    ${order.assigned_rider_phone ? `(${order.assigned_rider_phone})` : ''}
  </div>
  `
      : ''
  }

  <div class="double-divider"></div>

  <!-- Items Table -->
  <div class="bold center" style="font-size: 11px; margin-bottom: 2px;">খাবারের তালিকা (ITEMS)</div>
  <table class="items-table">
    <thead>
      <tr>
        <th align="left" style="width: 60%;">খাবার</th>
        <th align="center" style="width: 15%;">পরিমাণ</th>
        <th align="right" style="width: 25%;">মূল্য</th>
      </tr>
    </thead>
    <tbody>
      ${itemsToPrint
        .map(
          (item) => `
        <tr>
          <td>
            <div class="bold">${item.food_name_bn || item.food_name}</div>
            ${item.portion_size ? `<div class="note-tag">সাইজ: ${item.portion_size}</div>` : ''}
            ${item.special_note ? `<div class="note-tag">নোট: "${item.special_note}"</div>` : ''}
          </td>
          <td align="center" class="bold" style="font-size: 13px;">${item.quantity}</td>
          <td align="right" class="bold">৳${item.unit_price * item.quantity}</td>
        </tr>
      `
        )
        .join('')}
    </tbody>
  </table>

  <div class="divider"></div>

  <!-- Financial Breakdown -->
  <div style="font-size: 11px;">
    <div class="summary-row">
      <span>সাবটোটাল:</span>
      <span class="bold">৳${itemsSubtotal}</span>
    </div>
    ${
      order.delivery_charge !== undefined
        ? `
    <div class="summary-row">
      <span>ডেলিভারি চার্জ:</span>
      <span>৳${order.delivery_charge}</span>
    </div>
    `
        : ''
    }
    ${
      order.discount_amount
        ? `
    <div class="summary-row" style="color: #000;">
      <span>ডিসকাউন্ট:</span>
      <span>-৳${order.discount_amount}</span>
    </div>
    `
        : ''
    }
    <div class="summary-row total-row">
      <span>সর্বমোট বিল:</span>
      <span>৳${order.total_amount}</span>
    </div>
    <div class="summary-row" style="margin-top: 3px; font-size: 10px;">
      <span>পেমেন্ট পদ্ধতি:</span>
      <span class="bold">${order.payment_method === 'cod' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'অনলাইন পেইড'}</span>
    </div>
  </div>

  <div class="divider"></div>

  <!-- Footer -->
  <div class="center" style="font-size: 9px; margin-top: 6px;">
    <div>* খাবার দ্রুত ও গরম গরম প্রস্তুত করুন *</div>
    <div style="margin-top: 2px; font-weight: bold;">PenguFood Hotline: 01813097020</div>
    <div style="margin-top: 1px;">www.pengufood.com</div>
    <div style="margin-top: 4px; font-size: 8px;">*** THANK YOU ***</div>
  </div>
</body>
</html>
  `;
}

/**
 * 1-Click Direct Print to Connected POS Thermal Printer via invisible iframe.
 */
export function printPosReceipt(
  order: Order,
  restaurant?: Restaurant | null,
  options?: PosPrintOptions
): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    try {
      const html = generatePosReceiptHtml(order, restaurant, options);

      // Create hidden iframe for completely isolated and clean print execution
      let printFrame = document.getElementById('pengufood-pos-print-frame') as HTMLIFrameElement | null;
      if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'pengufood-pos-print-frame';
        printFrame.style.position = 'fixed';
        printFrame.style.right = '0';
        printFrame.style.bottom = '0';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.style.visibility = 'hidden';
        document.body.appendChild(printFrame);
      }

      const frameDoc = printFrame.contentWindow?.document;
      if (!frameDoc) {
        try {
          let fallbackBox = document.getElementById('pengufood-pos-print-fallback');
          if (!fallbackBox) {
            fallbackBox = document.createElement('div');
            fallbackBox.id = 'pengufood-pos-print-fallback';
            fallbackBox.style.position = 'fixed';
            fallbackBox.style.inset = '0';
            fallbackBox.style.zIndex = '999999';
            fallbackBox.style.background = '#ffffff';
            fallbackBox.style.overflow = 'auto';
            document.body.appendChild(fallbackBox);
          }
          fallbackBox.innerHTML = html;
          window.print();
          setTimeout(() => fallbackBox?.remove(), 500);
          resolve(true);
        } catch {
          resolve(false);
        }
        return;
      }

      frameDoc.open();
      frameDoc.write(html);
      frameDoc.close();

      setTimeout(() => {
        try {
          printFrame?.contentWindow?.focus();
          printFrame?.contentWindow?.print();
          resolve(true);
        } catch {
          resolve(false);
        }
      }, 300);
    } catch (e) {
      console.error('POS Print Error:', e);
      resolve(false);
    }
  });
}

/**
 * Generates clean text receipt for ESC/POS Bluetooth thermal printers or WhatsApp copy.
 */
export function generatePosPlainText(order: Order, restaurant?: Restaurant | null): string {
  const { date, time } = formatReceiptDate(order.created_at);
  const restName =
    restaurant?.name_bn || restaurant?.name || order.restaurant_name || 'PenguFood Restaurant';
  const divider = '--------------------------------';
  const doubleDivider = '================================';

  let text = `*** PENGUFOOD PARTNER POS ***\n`;
  text += `${restName}\n`;
  const rPhone = restaurant?.account_phone || restaurant?.alternative_phone;
  if (rPhone) text += `মোবাইল: ${rPhone}\n`;
  text += `${doubleDivider}\n`;
  text += `অর্ডার নং: #${order.order_code || order.id.slice(-6).toUpperCase()}\n`;
  text += `তারিখ: ${date} ${time}\n`;
  text += `${divider}\n`;
  text += `গ্রাহক: ${order.customer_name}\n`;
  text += `মোবাইল: ${order.customer_phone}\n`;
  text += `ঠিকানা: ${order.delivery_area ? order.delivery_area + ', ' : ''}${order.delivery_address}\n`;
  if (order.special_instructions) {
    text += `নোট: ${order.special_instructions}\n`;
  }
  if (order.assigned_rider_name) {
    text += `রাইডার: ${order.assigned_rider_name} (${order.assigned_rider_phone || ''})\n`;
  }
  text += `${doubleDivider}\n`;
  text += `খাবারের তালিকা (ITEMS):\n`;

  for (const item of order.items) {
    const itemName = item.food_name_bn || item.food_name;
    const qty = `${item.quantity}x`.padEnd(4, ' ');
    const price = `৳${item.unit_price * item.quantity}`.padStart(8, ' ');
    text += `${qty} ${itemName} ${price}\n`;
    if (item.portion_size) text += `   [${item.portion_size}]\n`;
    if (item.special_note) text += `   (নোট: ${item.special_note})\n`;
  }

  text += `${divider}\n`;
  text += `সাবটোটাল: ৳${order.subtotal}\n`;
  if (order.delivery_charge) text += `ডেলিভারি চার্জ: ৳${order.delivery_charge}\n`;
  if (order.discount_amount) text += `ডিসকাউন্ট: -৳${order.discount_amount}\n`;
  text += `সর্বমোট বিল: ৳${order.total_amount} (COD)\n`;
  text += `${doubleDivider}\n`;
  text += `* খাবার দ্রুত ও গরম গরম প্রস্তুত করুন *\n`;
  text += `Hotline: 01813097020\n`;
  text += `*** THANK YOU ***\n`;

  return text;
}
