import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as invoiceService from '../services/invoice.service';
import * as orderService from '../services/order.service';
import { sendSuccess } from '../utils/apiResponse';

export async function createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await orderService.createOrder(req.body, req.user);
  sendSuccess(res, result, 201, 'Order created successfully');
}

export async function getMyOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await orderService.listCustomerOrders(req.user!.id);
  sendSuccess(res, { orders });
}

export async function trackGuestOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const order = await orderService.trackGuestOrder({
    orderNumber: String(req.query.orderNumber),
    token: String(req.query.token),
  });
  sendSuccess(res, { order });
}

export async function getOrderById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const guestToken =
    typeof req.query.token === 'string'
      ? req.query.token
      : req.get('x-order-token');
  const order = await orderService.getAuthorizedOrder(req.params.id, req.user, guestToken);
  sendSuccess(res, { order });
}

export async function getOrderInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
  const guestToken =
    typeof req.query.token === 'string'
      ? req.query.token
      : req.get('x-order-token');
  const html = await invoiceService.generateOrderInvoiceHtml({
    orderId: req.params.id,
    user: req.user,
    guestToken,
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
}

export async function cancelOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const order = await orderService.cancelCustomerOrder({
    orderId: req.params.id,
    user: req.user,
    guestToken,
    reason: req.body.reason,
  });
  sendSuccess(res, { order }, 200, 'Order cancelled and stock restored');
}

export async function returnOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const order = await orderService.requestOrderReturn({
    orderId: req.params.id,
    user: req.user,
    guestToken,
    reason: req.body.reason,
  });
  sendSuccess(res, { order }, 200, 'Return request submitted');
}

// ---------------- Admin Order Handlers ----------------

export async function getAdminOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await orderService.listAdminOrders({
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  sendSuccess(res, { orders });
}

export async function updateAdminOrderStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const order = await orderService.adminUpdateOrderStatus({
    orderId: req.params.id,
    status: req.body.status,
    note: req.body.note,
    actor: req.user!,
  });
  sendSuccess(res, { order }, 200, `Order updated to ${order.status}`);
}

export async function updateAdminOrderMeta(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const order = await orderService.adminUpdateOrderMeta({
    orderId: req.params.id,
    ...req.body,
  });
  sendSuccess(res, { order }, 200, 'Order fulfillment details updated');
}

export async function getAdminOrderPackingSlip(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const html = await invoiceService.generateOrderPackingSlipHtml({
    orderId: req.params.id,
    user: req.user!,
  });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
}
