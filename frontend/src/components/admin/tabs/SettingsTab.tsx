import React, { useEffect, useState } from 'react';
import {
  Settings,
  Store,
  RotateCcw,
  Download,
  Upload,
  Trash2,
  Save,
  AlertTriangle
} from 'lucide-react';
import { useStoreSettingsStore } from '@/store/storeSettingsStore';
import { useOrderStore } from '@/store/orderStore';
import {
  seedOrders,
  seedCoupons,
  seedReviews,
  seedCustomers,
} from '@/data/seedData';
import toast from 'react-hot-toast';

export default function SettingsTab() {
  const { settings, updateSettings } = useStoreSettingsStore();
  const { clearOrders } = useOrderStore();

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

  const handleFullReset = () => {
    try {
      localStorage.setItem('saitronics-orders', JSON.stringify({ state: { orders: seedOrders }, version: 1 }));
      localStorage.setItem('saitronics-coupons', JSON.stringify({ state: { coupons: seedCoupons }, version: 1 }));
      localStorage.setItem('saitronics-reviews', JSON.stringify({ state: { reviews: seedReviews }, version: 1 }));
      localStorage.setItem('saitronics-customers', JSON.stringify({ state: { customers: seedCustomers }, version: 1 }));
      toast.success('Demo order/review data restored cleanly. Refreshing...');
      setTimeout(() => window.location.reload(), 900);
    } catch {
      toast.error('Failed to reset local storage');
    }
  };

  const handleExportJSON = () => {
    const snapshot: Record<string, any> = {};
    const keys = [
      'saitronics-admin-products',
      'saitronics-orders',
      'saitronics-taxonomy',
      'saitronics-coupons',
      'saitronics-reviews',
      'saitronics-customers',
      'saitronics-site-content',
      'saitronics-store-settings'
    ];
    keys.forEach((k) => {
      const raw = localStorage.getItem(k);
      if (raw) {
        try {
          snapshot[k] = JSON.parse(raw);
        } catch {
          snapshot[k] = raw;
        }
      }
    });

    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `saitronics_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Full store backup exported as JSON');
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        Object.keys(parsed).forEach((k) => {
          if (k.startsWith('saitronics-')) {
            localStorage.setItem(k, JSON.stringify(parsed[k]));
          }
        });
        toast.success('Backup restored cleanly. Reloading...');
        setTimeout(() => window.location.reload(), 900);
      } catch {
        toast.error('Invalid JSON backup file');
      }
    };
    reader.readAsText(file);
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
              disabled={saving}
              className="w-full py-2.5 rounded-[8px] bg-[#B5122A] hover:bg-[#8F1024] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save All Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Backup & Data Maintenance */}
      <div className="p-5 rounded-[10px] bg-white border border-[#E9E9E9] space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#B7791F]" />
          <h2 className="text-sm font-bold text-[#252525]">Database Snapshot &amp; Maintenance</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={handleExportJSON}
            className="p-3.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E9E9E9] text-left transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#252525]">
              <Download className="w-4 h-4 text-[#2874A6]" />
              Export Backup JSON
            </div>
            <p className="text-[11px] text-[#666666] mt-1">Download all catalog &amp; order data</p>
          </button>

          <label className="p-3.5 rounded-[8px] bg-[#F7F7F7] hover:bg-[#EFEFEF] border border-[#E9E9E9] text-left transition-colors cursor-pointer">
            <div className="flex items-center gap-2 text-xs font-bold text-[#252525]">
              <Upload className="w-4 h-4 text-[#198754]" />
              Restore from JSON
            </div>
            <p className="text-[11px] text-[#666666] mt-1">Import a previously saved backup</p>
            <input type="file" accept="application/json" onChange={handleImportJSON} className="hidden" />
          </label>

          <button
            type="button"
            onClick={handleFullReset}
            className="p-3.5 rounded-[8px] bg-[#FFF6E5] hover:bg-[#FCEBD0] border border-[#B7791F]/25 text-left transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#B7791F]">
              <RotateCcw className="w-4 h-4" />
              Factory Seed Reset
            </div>
            <p className="text-[11px] text-[#8A5A12] mt-1">Restore default products &amp; slides</p>
          </button>

          <button
            type="button"
            onClick={() => {
              clearOrders();
              toast.success('All orders cleared');
            }}
            className="p-3.5 rounded-[8px] bg-[#FDECEC] hover:bg-[#FADADA] border border-[#C62828]/20 text-left transition-colors"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#C62828]">
              <Trash2 className="w-4 h-4" />
              Clear Orders Queue
            </div>
            <p className="text-[11px] text-[#A11D1D] mt-1">Empty order log for fresh testing</p>
          </button>
        </div>
      </div>
    </div>
  );
}
