import { Response } from 'express';
import { RequestWithRawBody } from '../app';
import { AuthenticatedRequest } from '../middleware/auth';
import * as paymentService from '../services/payment.service';
import { sendSuccess } from '../utils/apiResponse';

export async function createRazorpayOrder(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const result = await paymentService.createRazorpayOrder({
    orderId: req.body.orderId,
    user: req.user,
    guestToken,
  });
  sendSuccess(res, result, 201, 'Payment order initialized');
}

export async function verifyRazorpayPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const result = await paymentService.verifyClientRazorpayPayment({
    orderId: req.body.orderId,
    razorpayOrderId: req.body.razorpayOrderId,
    razorpayPaymentId: req.body.razorpayPaymentId,
    razorpaySignature: req.body.razorpaySignature,
    method: req.body.method,
    user: req.user,
    guestToken,
  });
  sendSuccess(res, result, 200, 'Payment verified successfully');
}

export async function completeMockPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const result = await paymentService.completeMockPayment({
    orderId: req.body.orderId,
    method: req.body.method,
    user: req.user,
    guestToken,
  });
  sendSuccess(res, result, 200, 'Test mock payment verified');
}

export async function failPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
  const guestToken = req.body.guestToken || req.get('x-order-token');
  const order = await paymentService.recordPaymentFailure({
    orderId: req.body.orderId,
    reason: req.body.reason,
    user: req.user,
    guestToken,
  });
  sendSuccess(res, { order }, 200, 'Payment failure recorded and stock released');
}

export async function razorpayWebhook(req: RequestWithRawBody, res: Response): Promise<void> {
  const result = await paymentService.processRazorpayWebhook({
    rawBody: req.rawBody,
    signatureHeader: req.get('x-razorpay-signature'),
    eventIdHeader: req.get('x-razorpay-event-id'),
  });
  sendSuccess(res, result, 200);
}
