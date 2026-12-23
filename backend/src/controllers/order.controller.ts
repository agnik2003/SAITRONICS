import crypto from 'crypto';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as invoiceService from '../services/invoice.service';
import * as orderService from '../services/order.service';
import * as paymentService from '../services/payment.service';
import { sendSuccess } from '../utils/apiResponse';

export async function requestConfirmationOtp(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await orderService.requestOrderConfirmationOtp(req.body, req.user!);
  sendSuccess(
    res,
    result,
    200,
    `Order confirmation OTP sent to ${result.maskedEmail}`
  );
}

export async function resendConfirmationOtp(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await orderService.resendOrderConfirmationOtp({
    confirmationId: req.body.confirmationId,
    user: req.user!,
  });
  sendSuccess(
    res,
    result,
    200,
    `Order confirmation OTP resent to ${result.maskedEmail}`
  );
}

export async function confirmOrder(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await orderService.confirmOrderWithOtp({
    confirmationId: req.body.confirmationId,
    otp: req.body.otp,
    user: req.user!,
  });
  sendSuccess(res, result, 201, 'Order verified and confirmed successfully');
}

export async function createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await orderService.confirmOrderWithOtp({
    confirmationId: req.body.confirmationId,
    otp: req.body.otp,
    user: req.user!,
  });
  sendSuccess(res, result, 201, 'Order created successfully');
}

export async function createDirectOnlineOrder(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await orderService.createDirectOnlineOrder(req.body, req.user!);
  let razorpay: Awaited<ReturnType<typeof paymentService.createRazorpayOrder>> | null = null;

  if (result.order.status === 'pending_payment') {
    try {
      razorpay = await paymentService.createRazorpayOrder({
        orderId: result.order.id,
        user: req.user!,
      });
    } catch (err) {
      if (!result.reused || !result.order.razorpayOrderId) {
        const message =
          err instanceof Error ? err.message : 'Failed to initialize Razorpay order';
        await orderService.rollbackFailedRazorpayOrderInit(result.order.id, message).catch(() => {});
      }
      throw err;
    }
  }

  sendSuccess(
    res,
    {
      ...result,
      razorpay,
    },
    result.reused ? 200 : 201,
    result.reused
      ? 'Resumed existing pending order for Razorpay payment'
      : 'Order initialized for Razorpay payment'
  );
}

export async function getMyOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await orderService.listCustomerOrders(req.user!.id);
  sendSuccess(res, { orders });
}

export async function getOrderById(req: AuthenticatedRequest, res: Response): Promise<void> {
  const order = await orderService.getAuthorizedOrder(req.params.id, req.user);
  sendSuccess(res, { order });
}

export async function getOrderInvoice(req: AuthenticatedRequest, res: Response): Promise<void> {
  const scriptNonce = crypto.randomBytes(16).toString('base64');
  const html = await invoiceService.generateOrderInvoiceHtml({
    orderId: req.params.id,
    user: req.user,
    scriptNonce,
  });
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: https:; script-src 'nonce-${scriptNonce}'`
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
}

export async function cancelOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const order = await orderService.cancelCustomerOrder({
    orderId: req.params.id,
    user: req.user,
    reason: req.body.reason,
  });
  sendSuccess(res, { order }, 200, 'Order cancelled and stock restored');
}

export async function returnOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  const order = await orderService.requestOrderReturn({
    orderId: req.params.id,
    user: req.user,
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
    cancellationReason: req.body.cancellationReason,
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
  const scriptNonce = crypto.randomBytes(16).toString('base64');
  const html = await invoiceService.generateOrderPackingSlipHtml({
    orderId: req.params.id,
    user: req.user!,
    scriptNonce,
  });
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: https:; script-src 'nonce-${scriptNonce}'`
  );
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(html);
}
