import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as inquiryService from '../services/inquiry.service';
import { AppError } from '../utils/appError';
import { sendSuccess } from '../utils/apiResponse';

export async function submitInquiry(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await inquiryService.createInquiry({
    input: req.body,
    user: req.user,
    ipAddress: req.ip || req.socket.remoteAddress,
    userAgent: req.get('user-agent')?.slice(0, 300),
  });
  sendSuccess(res, result, 201, `Inquiry submitted successfully (Ref: ${result.referenceNumber})`);
}

export async function getAdminInquiries(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await inquiryService.listAdminInquiries(
    req.query as unknown as inquiryService.InquiryListQuery
  );
  sendSuccess(res, result);
}

export async function getAdminInquiryCounts(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const counts = await inquiryService.getAdminInquiryCounts();
  sendSuccess(res, { counts });
}

export async function getAdminInquiryStaff(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const staff = await inquiryService.listAssignableStaff();
  sendSuccess(res, { staff });
}

export async function getAdminInquiryDetail(req: AuthenticatedRequest, res: Response): Promise<void> {
  const inquiry = await inquiryService.getAdminInquiryById(req.params.id, req.user!, true);
  sendSuccess(res, { inquiry });
}

export async function patchAdminInquiry(req: AuthenticatedRequest, res: Response): Promise<void> {
  const inquiry = await inquiryService.updateAdminInquiry({
    id: req.params.id,
    actor: req.user!,
    updates: req.body,
  });
  sendSuccess(res, { inquiry }, 200, 'Inquiry updated');
}

export async function postAdminInquiryNote(req: AuthenticatedRequest, res: Response): Promise<void> {
  const inquiry = await inquiryService.addAdminInquiryNote({
    id: req.params.id,
    actor: req.user!,
    content: req.body.content,
  });
  sendSuccess(res, { inquiry }, 201, 'Internal note added');
}

export async function postResendInquiryEmail(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await inquiryService.resendInquiryAdminEmail({
    id: req.params.id,
    actor: req.user!,
  });
  const anyDelivered = result.results.some((r) => r.delivered);
  sendSuccess(
    res,
    result,
    anyDelivered ? 200 : 502,
    anyDelivered
      ? 'Admin notification email resent'
      : 'Failed to resend admin notification email'
  );
}

export async function exportAdminInquiriesCsv(req: AuthenticatedRequest, res: Response): Promise<void> {
  const csv = await inquiryService.exportInquiriesCsv(
    req.query as unknown as Partial<inquiryService.InquiryListQuery>
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="saitronics-inquiries.csv"');
  res.status(200).send(csv);
}

export async function archiveAdminInquiry(req: AuthenticatedRequest, res: Response): Promise<void> {
  const inquiry = await inquiryService.archiveAdminInquiry({
    id: req.params.id,
    actor: req.user!,
  });
  sendSuccess(res, { inquiry }, 200, 'Inquiry archived');
}

export async function postAdminTestInquiryEmail(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await inquiryService.sendAdminTestInquiryEmail();
  if (result.recipients.length === 0) {
    throw new AppError(
      'No admin inquiry email recipients configured. Set ADMIN_INQUIRY_EMAILS, ADMIN_ORDER_EMAILS, or SUPER_ADMIN_EMAIL.',
      400,
      'ADMIN_EMAIL_NOT_CONFIGURED'
    );
  }
  const allDelivered = result.results.every((r) => r.delivered);
  sendSuccess(
    res,
    result,
    allDelivered ? 200 : 502,
    allDelivered
      ? `Test inquiry email sent to ${result.recipients.length} recipient(s)`
      : 'One or more test inquiry email deliveries failed'
  );
}
