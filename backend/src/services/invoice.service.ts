import { AuthUser } from '../middleware/auth';
import { IOrder } from '../models/Order';
import { getStoreSettings } from './cms.service';
import { authorizeOrderAccess } from './order.service';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function baseDocumentShell(
  title: string,
  badge: string,
  bodyHtml: string,
  scriptNonce?: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 24px; background: #F7F7F7; color: #252525; font-size: 12px; }
    .sheet { max-width: 760px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E9E9E9; border-radius: 10px; padding: 28px; }
    .toolbar { max-width: 760px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; }
    .btn { background: #B5122A; color: #FFFFFF; border: 0; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #E9E9E9; padding-bottom: 18px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; }
    .brand span { color: #B5122A; }
    .badge { display: inline-block; background: #FFF1F2; color: #B5122A; border: 1px solid #F5C2C7; font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 1px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #FAFAFA; border: 1px solid #E9E9E9; border-radius: 8px; padding: 14px; margin-bottom: 18px; }
    .label { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #666666; font-weight: 700; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.6px; color: #666666; border-bottom: 1px solid #CCCCCC; padding: 8px 6px; }
    td { padding: 10px 6px; border-bottom: 1px solid #EEEEEE; vertical-align: top; }
    .right { text-align: right; }
    .center { text-align: center; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .totals { margin-left: auto; width: 280px; }
    .totals-row { display: flex; justify-content: space-between; padding: 4px 0; color: #555555; }
    .totals-grand { display: flex; justify-content: space-between; padding-top: 8px; margin-top: 6px; border-top: 2px solid #252525; font-size: 15px; font-weight: 800; color: #252525; }
    .footer { border-top: 1px solid #E9E9E9; padding-top: 14px; margin-top: 20px; font-size: 10px; color: #666666; text-align: center; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar { display: none; }
      .sheet { border: 0; border-radius: 0; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="badge">${esc(badge)}</span>
    <button class="btn" id="print-doc-btn" type="button">Print Document</button>
  </div>
  <div class="sheet">
    ${bodyHtml}
  </div>
  <script${scriptNonce ? ` nonce="${esc(scriptNonce)}"` : ''}>
    document.getElementById('print-doc-btn')?.addEventListener('click', function () {
      window.print();
    });
  </script>
</body>
</html>`;
}

function renderOrderInvoiceDocument(
  order: IOrder,
  settings: Awaited<ReturnType<typeof getStoreSettings>>,
  scriptNonce?: string
): string {
  const dateStr = order.createdAt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const rowsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${esc(item.name)}</strong>
          ${item.sku ? `<div class="mono" style="font-size:10px;color:#666;">SKU: ${esc(item.sku)}</div>` : ''}
        </td>
        <td>${esc(item.selectedStorage || 'Standard')} &bull; ${esc(item.selectedColor || 'Default')}</td>
        <td class="center mono">${item.quantity}</td>
        <td class="right mono">${inr(item.unitPrice)}</td>
        <td class="right mono"><strong>${inr(item.lineTotal)}</strong></td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="header">
      <div>
        <div class="brand">SAI<span>TRONICS</span></div>
        <div style="font-weight:700;margin-top:4px;">${esc(settings.storeName)}</div>
        <div style="color:#666;margin-top:2px;">${esc(settings.address)}, ${esc(settings.city)}, ${esc(settings.state)} - ${esc(settings.pincode)}</div>
        <div style="color:#666;">Phone: ${esc(settings.phone)} &bull; Email: ${esc(settings.email)}</div>
        ${settings.gst?.gstin ? `<div class="mono" style="color:#444;margin-top:2px;">GSTIN: ${esc(settings.gst.gstin)}</div>` : ''}
      </div>
      <div class="right">
        <div class="badge">Tax Invoice</div>
        <div class="mono" style="font-size:16px;font-weight:800;margin-top:6px;">#${esc(order.orderNumber)}</div>
        <div style="color:#666;margin-top:2px;">Date: ${esc(dateStr)}</div>
        <div style="color:#666;">Payment: ${esc(
          order.paymentMethod === 'online'
            ? order.paymentMethodDetail
              ? `ONLINE (${order.paymentMethodDetail.toUpperCase()})`
              : 'ONLINE (RAZORPAY)'
            : order.paymentMethod.replace(/_/g, ' ').toUpperCase()
        )} (${esc(order.paymentStatus.toUpperCase())})</div>
      </div>
    </div>

    <div class="grid2">
      <div>
        <div class="label">Billed &amp; Shipped To</div>
        <div style="font-weight:700;font-size:13px;">${esc(order.customerName)}</div>
        <div>${esc(order.customerPhone)} &bull; ${esc(order.customerEmail)}</div>
        <div style="margin-top:4px;color:#444;">${esc(order.shippingAddress)}</div>
      </div>
      <div>
        <div class="label">Order &amp; Fulfillment Status</div>
        <div>Status: <strong style="text-transform:uppercase;">${esc(order.status.replace(/_/g, ' '))}</strong></div>
        <div>Mode: <strong style="text-transform:uppercase;">${esc(order.fulfillmentType)}</strong></div>
        ${order.trackingNumber ? `<div class="mono">Tracking: ${esc(order.trackingNumber)} (${esc(order.courierName || 'Courier')})</div>` : ''}
        ${order.razorpayPaymentId ? `<div class="mono">Txn Ref: ${esc(order.razorpayPaymentId)}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item &amp; SKU</th>
          <th>Variant / Color</th>
          <th class="center">Qty</th>
          <th class="right">Unit Price</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="totals-row"><span>Subtotal:</span><span class="mono">${inr(order.subtotal)}</span></div>
      ${
        order.discount > 0
          ? `<div class="totals-row" style="color:#198754;"><span>Coupon (${esc(order.couponCode || 'PROMO')}):</span><span class="mono">-${inr(order.discount)}</span></div>`
          : ''
      }
      <div class="totals-row"><span>GST (${order.gstRatePercent}% ${order.gstInclusive ? 'Included' : 'Added'}):</span><span class="mono">${inr(order.gstAmount)}</span></div>
      <div class="totals-row"><span>Delivery:</span><span class="mono">${order.shipping === 0 ? 'FREE' : inr(order.shipping)}</span></div>
      <div class="totals-grand"><span>Total Amount:</span><span class="mono">${inr(order.grandTotal)}</span></div>
    </div>

    <div class="footer">
      <p>Thank you for choosing ${esc(settings.storeName)}. Official India Manufacturer Warranty applies as per device terms.</p>
      <p>Computer-generated Tax Invoice. Retained for customer service &amp; warranty verification.</p>
    </div>
  `;

  return baseDocumentShell(`Tax Invoice #${order.orderNumber}`, 'Tax Invoice', bodyHtml, scriptNonce);
}

function renderPackingSlipDocument(
  order: IOrder,
  settings: Awaited<ReturnType<typeof getStoreSettings>>,
  scriptNonce?: string
): string {
  const dateStr = order.createdAt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const rowsHtml = order.items
    .map(
      (item, index) => `
      <tr>
        <td class="mono">${index + 1}</td>
        <td><strong>${esc(item.name)}</strong><div style="font-size:10px;color:#666;">${esc(item.brand)}</div></td>
        <td class="mono">${esc(item.sku || 'N/A')}</td>
        <td>${esc(item.selectedStorage || 'Standard')} &bull; ${esc(item.selectedColor || 'Default')}</td>
        <td class="center mono" style="font-size:14px;"><strong>${item.quantity}</strong></td>
        <td class="center" style="font-size:16px;">&#9744;</td>
      </tr>`
    )
    .join('');

  const bodyHtml = `
    <div class="header">
      <div>
        <div class="brand">SAI<span>TRONICS</span></div>
        <div style="font-weight:700;margin-top:4px;">Dispatch Center &mdash; ${esc(settings.storeName)}</div>
        <div style="color:#666;">${esc(settings.address)}, ${esc(settings.city)} - ${esc(settings.pincode)}</div>
        <div style="color:#666;">Dispatch Support: ${esc(settings.phone)}</div>
      </div>
      <div class="right">
        <div class="badge">Packing Slip</div>
        <div class="mono" style="font-size:16px;font-weight:800;margin-top:6px;">#${esc(order.orderNumber)}</div>
        <div style="color:#666;">Order Date: ${esc(dateStr)}</div>
        <div style="color:#666;text-transform:uppercase;">Method: ${esc(order.fulfillmentType)}</div>
      </div>
    </div>

    <div class="grid2">
      <div>
        <div class="label">Ship / Handover To</div>
        <div style="font-weight:700;font-size:13px;">${esc(order.customerName)}</div>
        <div>Phone: ${esc(order.customerPhone)}</div>
        <div style="margin-top:4px;">${esc(order.shippingAddress)}</div>
      </div>
      <div>
        <div class="label">Dispatch Verification</div>
        <div>Total Units: <strong>${order.items.reduce((sum, it) => sum + it.quantity, 0)}</strong></div>
        <div>Courier: <strong>${esc(order.courierName || (order.fulfillmentType === 'pickup' ? 'Showroom Counter' : 'Pending Assignment'))}</strong></div>
        ${order.trackingNumber ? `<div class="mono">AWB / Ref: <strong>${esc(order.trackingNumber)}</strong></div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Product</th>
          <th>SKU</th>
          <th>Configuration</th>
          <th class="center">Qty</th>
          <th class="center">Packed</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="footer">
      <p>Verify device IMEI / serial seals before dispatch handover. Packed by showroom fulfillment desk.</p>
    </div>
  `;

  return baseDocumentShell(`Packing Slip #${order.orderNumber}`, 'Packing Slip', bodyHtml, scriptNonce);
}

export async function generateOrderInvoiceHtml(params: {
  orderId: string;
  user?: AuthUser;
  guestToken?: string;
  scriptNonce?: string;
}): Promise<string> {
  const order = await authorizeOrderAccess(params.orderId, params.user, params.guestToken);
  const settings = await getStoreSettings();
  return renderOrderInvoiceDocument(order, settings, params.scriptNonce);
}

export async function generateOrderPackingSlipHtml(params: {
  orderId: string;
  user: AuthUser;
  scriptNonce?: string;
}): Promise<string> {
  const order = await authorizeOrderAccess(params.orderId, params.user);
  const settings = await getStoreSettings();
  return renderPackingSlipDocument(order, settings, params.scriptNonce);
}
