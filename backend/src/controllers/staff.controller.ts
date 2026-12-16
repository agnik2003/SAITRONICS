import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { User } from '../models/User';
import * as orderService from '../services/order.service';
import {
  createStaffUser,
  listStaffUsers,
  updateStaffUser,
} from '../services/staff.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getStaff(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const staff = await listStaffUsers();
  sendSuccess(res, { staff });
}

export async function createStaff(req: AuthenticatedRequest, res: Response): Promise<void> {
  const staff = await createStaffUser({
    ...req.body,
    actorId: req.user!.id,
  });
  sendSuccess(res, { staff }, 201, 'Staff member created');
}

export async function updateStaff(req: AuthenticatedRequest, res: Response): Promise<void> {
  const staff = await updateStaffUser({
    targetId: req.params.id,
    actorId: req.user!.id,
    updates: req.body,
  });
  sendSuccess(res, { staff }, 200, 'Staff member updated');
}

export async function decideDeliveryApproval(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const order = await orderService.decideDeliveryApproval({
    orderId: req.params.id,
    decision: req.body.decision,
    note: req.body.note,
    actor: req.user!,
  });
  sendSuccess(
    res,
    { order },
    200,
    `Out-of-radius delivery ${req.body.decision}`
  );
}

export async function exportCustomersCsv(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const customers = await User.find({ role: 'customer' })
    .select('name email phone isActive createdAt')
    .sort({ createdAt: -1 });

  const header = 'ID,Name,Email,Phone,Status,CreatedAt';
  const rows = customers.map((c) =>
    [
      `"${c._id.toString()}"`,
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.email}"`,
      `"${c.phone ?? ''}"`,
      c.isActive ? 'active' : 'disabled',
      `"${c.createdAt.toISOString()}"`,
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="saitronics-customers.csv"');
  res.status(200).send([header, ...rows].join('\n'));
}
