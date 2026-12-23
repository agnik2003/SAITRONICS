import React, { useEffect, useState, useCallback } from 'react';
import { ShieldCheck, UserPlus, RefreshCw, CheckCircle2, Ban } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthUser } from '@/types';
import { apiRequest } from '@/lib/api';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { subscribeRealtimeInvalidation } from '@/store/syncEngine';

export default function StaffTab() {
  const currentUser = useAdminSessionStore((state) => state.user);
  const [staff, setStaff] = useState<AuthUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'manager' | 'order_staff'>('order_staff');

  const loadStaff = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data } = await apiRequest<{ staff: AuthUser[] }>('/admin/staff');
      setStaff(data.staff);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load staff accounts');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
    return subscribeRealtimeInvalidation((event) => {
      if (event.domain === 'staff') {
        void loadStaff();
      }
    });
  }, [loadStaff]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const { data } = await apiRequest<{ staff: AuthUser }>('/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
          role,
        }),
      });
      setStaff((prev) => [data.staff, ...prev]);
      setName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setRole('order_staff');
      toast.success('Staff member created');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create staff account');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRoleChange = async (member: AuthUser, nextRole: 'manager' | 'order_staff') => {
    try {
      const { data } = await apiRequest<{ staff: AuthUser }>(`/admin/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setStaff((prev) => prev.map((s) => (s.id === member.id ? data.staff : s)));
      toast.success(`Updated ${member.name}'s role`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleToggleActive = async (member: AuthUser) => {
    try {
      const { data } = await apiRequest<{ staff: AuthUser }>(`/admin/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      setStaff((prev) => prev.map((s) => (s.id === member.id ? data.staff : s)));
      toast.success(`${member.name} ${data.staff.isActive ? 'enabled' : 'disabled'}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-[10px] bg-white border border-[#E9E9E9]">
        <div>
          <h2 className="text-base font-bold text-[#252525] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#B5122A]" />
            Staff &amp; Role Management
          </h2>
          <p className="text-xs text-[#666666] mt-0.5">
            Create Manager and Order Staff accounts or revoke access immediately.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStaff()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-xs font-semibold text-[#252525] hover:text-[#B5122A] transition-colors self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Create Staff Form */}
      <form
        onSubmit={handleCreate}
        className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
          <UserPlus className="w-4 h-4 text-[#B5122A]" />
          <h3 className="text-sm font-bold text-[#252525]">Add New Staff Member</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            minLength={2}
            placeholder="Full Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
          <input
            type="email"
            required
            placeholder="Staff Email *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
          <input
            type="tel"
            placeholder="Phone (optional)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars) *"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-3 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'manager' | 'order_staff')}
              className="flex-1 px-3 py-2.5 bg-[#FAFAFA] border border-[#E9E9E9] rounded-[6px] text-xs font-semibold text-[#252525] focus:bg-white focus:outline-none focus:border-[#B5122A]"
            >
              <option value="order_staff">Order Staff</option>
              <option value="manager">Manager</option>
            </select>
            <button
              type="submit"
              disabled={isCreating}
              className="px-4 py-2.5 rounded-[6px] bg-[#B5122A] hover:bg-[#8F1024] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {isCreating ? 'Saving...' : 'Add'}
            </button>
          </div>
        </div>
      </form>

      {/* Mobile Staff Cards (< 768px) */}
      <div className="space-y-3 md:hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-[#666666] bg-white rounded-[10px] border border-[#E9E9E9]">
            Loading staff directory...
          </div>
        ) : staff.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#666666] bg-white rounded-[10px] border border-[#E9E9E9]">
            No staff accounts found.
          </div>
        ) : (
          staff.map((member) => {
            const isSelf = member.id === currentUser?.id;
            const isOwner = member.role === 'owner';
            return (
              <div key={member.id} className="p-4 rounded-[10px] bg-white border border-[#E9E9E9] space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#252525] truncate">
                      {member.name} {isSelf && <span className="text-xs text-[#B5122A]">(You)</span>}
                    </p>
                    <p className="text-xs text-[#666666] break-all">{member.email}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border shrink-0 ${
                      member.isActive
                        ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                        : 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20'
                    }`}
                  >
                    {member.isActive ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F1F1]">
                  {isOwner ? (
                    <span className="px-2.5 py-1 rounded-[5px] text-[10px] font-bold uppercase bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
                      Owner
                    </span>
                  ) : (
                    <select
                      value={member.role}
                      onChange={(e) =>
                        void handleRoleChange(member, e.target.value as 'manager' | 'order_staff')
                      }
                      className="px-3 py-1.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs font-bold text-[#252525]"
                    >
                      <option value="order_staff">Order Staff</option>
                      <option value="manager">Manager</option>
                    </select>
                  )}
                  {!isOwner && !isSelf && (
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(member)}
                      className={`px-3.5 py-1.5 rounded-[6px] text-xs font-bold border cursor-pointer ${
                        member.isActive
                          ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20'
                          : 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                      }`}
                    >
                      {member.isActive ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Staff Directory Table (>= 768px) */}
      <div className="hidden md:block rounded-[10px] bg-white border border-[#E9E9E9] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F7F7F7] border-b border-[#E9E9E9] text-[10px] font-bold uppercase tracking-wider text-[#666666]">
                <th className="py-3.5 px-4">Staff Name</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#666666]">
                    Loading staff directory...
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#666666]">
                    No staff accounts found.
                  </td>
                </tr>
              ) : (
                staff.map((member) => {
                  const isSelf = member.id === currentUser?.id;
                  const isOwner = member.role === 'owner';

                  return (
                    <tr key={member.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-bold text-[#252525]">
                        {member.name}{' '}
                        {isSelf && (
                          <span className="text-[10px] font-semibold text-[#B5122A] ml-1">(You)</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#666666]">{member.email}</td>
                      <td className="py-3 px-4">
                        {isOwner ? (
                          <span className="px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase bg-[#FFF1F2] text-[#B5122A] border border-[#B5122A]/20">
                            Owner
                          </span>
                        ) : (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(member, e.target.value as 'manager' | 'order_staff')
                            }
                            className="px-2.5 py-1 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[6px] text-xs font-semibold text-[#252525]"
                          >
                            <option value="order_staff">Order Staff</option>
                            <option value="manager">Manager</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10px] font-bold uppercase border ${
                            member.isActive
                              ? 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20'
                              : 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20'
                          }`}
                        >
                          {member.isActive ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Ban className="w-3 h-3" />
                          )}
                          {member.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!isOwner && !isSelf && (
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(member)}
                            className={`px-3 py-1 rounded-[6px] text-[11px] font-semibold border cursor-pointer transition-colors ${
                              member.isActive
                                ? 'bg-[#FDECEC] text-[#C62828] border-[#C62828]/20 hover:bg-[#FADADA]'
                                : 'bg-[#E8F5EC] text-[#198754] border-[#198754]/20 hover:bg-[#D5ECDC]'
                            }`}
                          >
                            {member.isActive ? 'Disable' : 'Enable'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
