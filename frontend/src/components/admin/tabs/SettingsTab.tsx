import React, { useEffect, useState } from 'react';
import {
  Settings,
  Store,
  Download,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useAdminSessionStore } from '@/store/adminSessionStore';
import { downloadApiFile } from '@/lib/api';
import toast from 'react-hot-toast';

export default function SettingsTab() {
  const { settings, updateSettings } = useStoreSettingsStore();
  const staffUser = useAdminSessionStore((state) => state.user);
  const canManageSettings =
    staffUser?.role === 'owner' || staffUser?.role === 'manager';

  const [storeName, setStoreName] = useState(settings.storeName);
  const [tagline, setTagline] = useState(settings.tagline);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [address, setAddress] = useState(settings.address);
  const [city, setCity] = useState(settings.city);
  const [stateName, setStateName] = useState(settings.state);
  const [pincode, setPincode] = useState(settings.pincode);
  const [hours, setHours] = useState(settings.hours);
  const [mapsDirectionsUrl, setMapsDirectionsUrl] = useState(settings.mapsDirectionsUrl);
  const [showroomLat, setShowroomLat] = useState(settings.showroomLat);
  const [showroomLng, setShowroomLng] = useState(settings.showroomLng);
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(settings.deliveryRadiusKm);
  const [gstEnabled, setGstEnabled] = useState(settings.gst?.enabled ?? true);
  const [gstRatePercent, setGstRatePercent] = useState(settings.gst?.ratePercent ?? 18);
  const [gstin, setGstin] = useState(settings.gst?.gstin || '');
  const [gstInclusive, setGstInclusive] = useState(settings.gst?.priceInclusive ?? true);
  const [orderIdPrefix, setOrderIdPrefix] = useState(settings.orderIdPrefix);
  const [lowStockThreshold, setLowStockThreshold] = useState(settings.defaultLowStockThreshold);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName || '');
    setTagline(settings.tagline || '');
    setPhone(settings.phone || '');
    setEmail(settings.email || '');
    setAddress(settings.address || '');
    setCity(settings.city || '');
    setStateName(settings.state || '');
    setPincode(settings.pincode || '');
    setHours(settings.hours || '');
    setMapsDirectionsUrl(settings.mapsDirectionsUrl || '');
    setShowroomLat(settings.showroomLat ?? 22.656358);
    setShowroomLng(settings.showroomLng ?? 88.3483971);
    setDeliveryRadiusKm(settings.deliveryRadiusKm ?? 10);
    setGstEnabled(settings.gst?.enabled ?? true);
    setGstRatePercent(settings.gst?.ratePercent ?? 18);
    setGstin(settings.gst?.gstin || '');
    setGstInclusive(settings.gst?.priceInclusive ?? true);
    setOrderIdPrefix(settings.orderIdPrefix || 'ST-');
    setLowStockThreshold(settings.defaultLowStockThreshold ?? 5);
  }, [settings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings({
        storeName: storeName.trim(),
        tagline: tagline.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        hours: hours.trim(),
        mapsDirectionsUrl: mapsDirectionsUrl.trim(),
        showroomLat: Number(showroomLat),
        showroomLng: Number(showroomLng),
        deliveryRadiusKm: Math.max(1, Number(deliveryRadiusKm) || 10),
        gst: {
          enabled: gstEnabled,
          ratePercent: Math.max(0, Number(gstRatePercent) || 0),
          gstin: gstin.trim(),
          priceInclusive: gstInclusive,
        },
        orderIdPrefix: orderIdPrefix.trim() || 'ST-',
        defaultLowStockThreshold: Math.max(0, Number(lowStockThreshold) || 5),
      });
      toast.success('Showroom & portal settings saved to database');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-display font-bold text-[#252525] flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-[#B5122A]" />
          Showroom &amp; System Settings
        </h1>
        <p className="text-xs text-[#666666] mt-0.5">
          Configure retail profile, admin portal credentials, and demo database backups.
        </p>
      </div>

      {/* Storefront & Admin Form */}
      <form onSubmit={handleSaveProfile} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#EEEEEE]">
            <Store className="w-4 h-4 text-[#B5122A]" />
            <h2 className="text-sm font-bold text-[#252525]">Showroom Identity &amp; Contact</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Store Name</label>
              <input type="text" value={storeName} onChange={(e) => setStoreName(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Tagline</label>
              <input type="text" value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Contact Phone</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Support Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Showroom Address</label>
              <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">City</label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">State &amp; Pincode</label>
              <div className="flex gap-2">
                <input type="text" value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" className="w-2/3 px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
                <input type="text" value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="712258" className="w-1/3 px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Showroom Hours</label>
              <input type="text" value={hours} onChange={(e) => setHours(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Google Maps URL</label>
              <input type="text" value={mapsDirectionsUrl} onChange={(e) => setMapsDirectionsUrl(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Delivery Radius (km)</label>
              <input type="number" min={1} max={500} value={deliveryRadiusKm} onChange={(e) => setDeliveryRadiusKm(Number(e.target.value))} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Showroom Coordinates (Lat / Lng)</label>
              <div className="flex gap-2">
                <input type="number" step="0.000001" value={showroomLat} onChange={(e) => setShowroomLat(Number(e.target.value))} className="w-1/2 px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
                <input type="number" step="0.000001" value={showroomLng} onChange={(e) => setShowroomLng(Number(e.target.value))} className="w-1/2 px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-xs text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">GST Rate (%) &amp; GSTIN</label>
              <div className="flex gap-2">
                <input type="number" min={0} max={50} value={gstRatePercent} onChange={(e) => setGstRatePercent(Number(e.target.value))} className="w-1/3 px-3 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
                <input type="text" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="GSTIN (optional)" className="w-2/3 px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
              </div>
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#252525] cursor-pointer">
                <input type="checkbox" checked={gstEnabled} onChange={(e) => setGstEnabled(e.target.checked)} className="w-4 h-4 accent-[#B5122A]" />
                GST Billing Enabled
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#252525] cursor-pointer">
                <input type="checkbox" checked={gstInclusive} onChange={(e) => setGstInclusive(e.target.checked)} className="w-4 h-4 accent-[#B5122A]" />
                Catalog Prices Inclusive of GST
              </label>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Order ID Prefix</label>
              <input type="text" value={orderIdPrefix} onChange={(e) => setOrderIdPrefix(e.target.value)} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#666666] mb-1">Low Stock Alert Threshold</label>
              <input type="number" min={1} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(Number(e.target.value))} className="w-full px-3.5 py-2.5 bg-[#F7F7F7] border border-[#E9E9E9] rounded-[8px] text-sm text-[#252525] focus:outline-none focus:border-[#B5122A] focus:bg-white" />
            </div>
          </div>
        </div>

        {/* Save Settings Card */}
        <div className="space-y-4">
          <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
            <h2 className="text-sm font-bold text-[#252525] pb-3 border-b border-[#EEEEEE]">
              Publish Configuration
            </h2>
            <p className="text-xs text-[#666666] leading-relaxed">
              Staff accounts and roles are managed by the Owner under the <strong>Staff &amp; Roles</strong> tab.
            </p>
            <button
              type="submit"
              disabled={saving || !canManageSettings}
              className="w-full py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save All Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Server Data Exports (Owner & Manager) */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#B5122A]" />
          <h2 className="text-sm font-bold text-[#252525]">Database Exports &amp; Compliance</h2>
        </div>

        {canManageSettings ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                void downloadApiFile(
                  '/admin/reports/sales/export',
                  `Saitronics_Sales_${new Date().toISOString().slice(0, 10)}.csv`
                )
                  .then(() => toast.success('Sales report exported'))
                  .catch((err) => toast.error(err instanceof Error ? err.message : 'Export failed'));
              }}
              className="p-3.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#252525]">
                <Download className="w-4 h-4 text-[#B5122A]" />
                Export Sales CSV
              </div>
              <p className="text-[11px] text-[#666666] mt-1">SKU units sold &amp; net revenue</p>
            </button>

            <button
              type="button"
              onClick={() => {
                void downloadApiFile(
                  '/admin/reports/stock/export',
                  `Saitronics_Stock_${new Date().toISOString().slice(0, 10)}.csv`
                )
                  .then(() => toast.success('Stock valuation report exported'))
                  .catch((err) => toast.error(err instanceof Error ? err.message : 'Export failed'));
              }}
              className="p-3.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#252525]">
                <Download className="w-4 h-4 text-[#2874A6]" />
                Export Stock CSV
              </div>
              <p className="text-[11px] text-[#666666] mt-1">Variant stock levels &amp; valuation</p>
            </button>

            <button
              type="button"
              onClick={() => {
                void downloadApiFile(
                  '/admin/customers/export',
                  `Saitronics_Customers_${new Date().toISOString().slice(0, 10)}.csv`
                )
                  .then(() => toast.success('Customer directory exported'))
                  .catch((err) => toast.error(err instanceof Error ? err.message : 'Export failed'));
              }}
              className="p-3.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#FFF1F2] border border-[#E9E9E9] text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#252525]">
                <Download className="w-4 h-4 text-[#198754]" />
                Export Customers CSV
              </div>
              <p className="text-[11px] text-[#666666] mt-1">Owner &amp; Manager authorized export</p>
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#666666]">
            Settings updates and CSV data exports are restricted to Owner and Manager roles.
          </p>
        )}
      </div>
    </div>
  );
}
