import { STAFF_ROLES, User } from '../models/User';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../utils/appError';
import { hashPassword, SafeUserDto, toSafeUser } from './auth.service';

export async function listStaffUsers(): Promise<SafeUserDto[]> {
  const staff = await User.find({ role: { $in: STAFF_ROLES } }).sort({ createdAt: -1 });
  return staff.map(toSafeUser);
}

export async function createStaffUser(params: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: 'manager' | 'order_staff';
  actorId: string;
}): Promise<SafeUserDto> {
  const existing = await User.findOne({ email: params.email.toLowerCase() });
  if (existing) {
    throw new ConflictError('A user with this email already exists', 'EMAIL_IN_USE');
  }

  const passwordHash = await hashPassword(params.password);
  const created = await User.create({
    name: params.name,
    email: params.email.toLowerCase(),
    phone: params.phone,
    passwordHash,
    role: params.role,
    isActive: true,
    createdBy: params.actorId,
  });

  broadcastRealtimeEvent({
    domain: 'staff',
    action: 'created',
    scope: 'admin',
    entityId: created._id.toString(),
  });
  return toSafeUser(created);
}

export async function updateStaffUser(params: {
  targetId: string;
  actorId: string;
  updates: {
    name?: string;
    phone?: string;
    role?: 'manager' | 'order_staff';
    isActive?: boolean;
  };
}): Promise<SafeUserDto> {
  const staff = await User.findById(params.targetId);
  if (!staff || !STAFF_ROLES.includes(staff.role)) {
    throw new NotFoundError('Staff member not found');
  }

  if (staff._id.toString() === params.actorId) {
    if (params.updates.isActive === false) {
      throw new BadRequestError('Owner cannot disable their own account');
    }
    if (params.updates.role) {
      throw new BadRequestError('Owner cannot demote their own role');
    }
  }

  if (staff.role === 'owner' && params.updates.role) {
    throw new BadRequestError('Owner role cannot be reassigned');
  }

  if (params.updates.name !== undefined) staff.name = params.updates.name;
  if (params.updates.phone !== undefined) staff.phone = params.updates.phone;
  if (params.updates.role !== undefined && staff.role !== 'owner') {
    staff.role = params.updates.role;
  }
  if (params.updates.isActive !== undefined) staff.isActive = params.updates.isActive;

  await staff.save();
  broadcastRealtimeEvent({
    domain: 'staff',
    action: 'updated',
    scope: 'admin',
    entityId: staff._id.toString(),
  });
  return toSafeUser(staff);
}
