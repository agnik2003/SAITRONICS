import mongoose from 'mongoose';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { NotFoundError } from '../utils/appError';
import { toOrderDto } from './order.service';

export interface CustomerDirectoryDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  isRegistered: boolean;
  isActive: boolean;
  totalOrders: number;
  totalSpend: number;
  lastOrderDate?: string;
  lastOrderAt?: string;
  createdAt: string;
}

/**
 * Escapes CSV cells and neutralizes leading formula characters (=, +, -, @) for Excel safety.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function encodeGuestCustomerId(email: string): string {
  return `guest_${Buffer.from(email.toLowerCase(), 'utf8').toString('base64url')}`;
}

export function decodeGuestCustomerId(id: string): string | null {
  if (!id.startsWith('guest_')) return null;
  try {
    return Buffer.from(id.slice('guest_'.length), 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

export async function listCustomerDirectory(search?: string): Promise<CustomerDirectoryDto[]> {
  const [users, orders] = await Promise.all([
    User.find({ role: 'customer' })
      .select('name email phone isActive createdAt')
      .sort({ createdAt: -1 }),
    Order.find({ status: { $nin: ['cancelled', 'delivery_rejected'] } })
      .select('userId customerName customerEmail customerPhone shippingAddress grandTotal createdAt')
      .sort({ createdAt: -1 }),
  ]);

  const byEmail = new Map<string, CustomerDirectoryDto>();
  const userIdToEmail = new Map<string, string>();

  for (const user of users) {
    const emailKey = user.email.toLowerCase();
    userIdToEmail.set(user._id.toString(), emailKey);
    byEmail.set(emailKey, {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone || '—',
      isRegistered: true,
      isActive: user.isActive,
      totalOrders: 0,
      totalSpend: 0,
      createdAt: user.createdAt.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    });
  }

  for (const order of orders) {
    const mappedEmail = order.userId ? userIdToEmail.get(order.userId.toString()) : undefined;
    const emailKey = (mappedEmail || order.customerEmail || '').toLowerCase();
    if (!emailKey) continue;

    const existing = byEmail.get(emailKey);
    const formattedDate = order.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    if (existing) {
      existing.totalOrders += 1;
      existing.totalSpend += order.grandTotal;
      if (!existing.address && order.shippingAddress) {
        existing.address = order.shippingAddress;
      }
      if (!existing.phone || existing.phone === '—') {
        existing.phone = order.customerPhone || '—';
      }
      if (!existing.lastOrderAt || order.createdAt.toISOString() > existing.lastOrderAt) {
        existing.lastOrderAt = order.createdAt.toISOString();
        existing.lastOrderDate = formattedDate;
      }
    } else {
      byEmail.set(emailKey, {
        id: encodeGuestCustomerId(emailKey),
        name: order.customerName,
        email: order.customerEmail,
        phone: order.customerPhone || '—',
        address: order.shippingAddress,
        isRegistered: false,
        isActive: true,
        totalOrders: 1,
        totalSpend: order.grandTotal,
        lastOrderDate: formattedDate,
        lastOrderAt: order.createdAt.toISOString(),
        createdAt: formattedDate,
      });
    }
  }

  let results = Array.from(byEmail.values()).sort((a, b) => {
    if (b.totalSpend !== a.totalSpend) return b.totalSpend - a.totalSpend;
    return a.name.localeCompare(b.name);
  });

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    results = results.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }

  return results;
}

export async function getCustomerDetail(id: string) {
  const guestEmail = decodeGuestCustomerId(id);

  if (guestEmail) {
    const orders = await Order.find({ customerEmail: guestEmail.toLowerCase() })
      .sort({ createdAt: -1 })
      .limit(100);
    if (orders.length === 0) {
      throw new NotFoundError('Customer profile not found');
    }
    const validOrders = orders.filter(
      (o) => !['cancelled', 'delivery_rejected'].includes(o.status)
    );
    const totalSpend = validOrders.reduce((sum, o) => sum + o.grandTotal, 0);
    const latest = orders[0];
    const formattedLastDate = latest.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const customer: CustomerDirectoryDto = {
      id,
      name: latest.customerName,
      email: latest.customerEmail,
      phone: latest.customerPhone || '—',
      address: latest.shippingAddress,
      isRegistered: false,
      isActive: true,
      totalOrders: validOrders.length,
      totalSpend,
      lastOrderDate: formattedLastDate,
      lastOrderAt: latest.createdAt.toISOString(),
      createdAt: formattedLastDate,
    };

    return {
      customer,
      orders: orders.map(toOrderDto),
    };
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Customer profile not found');
  }

  const user = await User.findOne({ _id: id, role: 'customer' }).select(
    'name email phone isActive createdAt'
  );
  if (!user) {
    throw new NotFoundError('Customer profile not found');
  }

  const orders = await Order.find({
    $or: [{ userId: user._id }, { customerEmail: user.email.toLowerCase() }],
  })
    .sort({ createdAt: -1 })
    .limit(100);

  const validOrders = orders.filter(
    (o) => !['cancelled', 'delivery_rejected'].includes(o.status)
  );
  const latestValid = validOrders[0];

  const customer: CustomerDirectoryDto = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone || latestValid?.customerPhone || '—',
    address: latestValid?.shippingAddress,
    isRegistered: true,
    isActive: user.isActive,
    totalOrders: validOrders.length,
    totalSpend: validOrders.reduce((sum, o) => sum + o.grandTotal, 0),
    lastOrderDate: latestValid
      ? latestValid.createdAt.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : undefined,
    lastOrderAt: latestValid ? latestValid.createdAt.toISOString() : undefined,
    createdAt: user.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  };

  return {
    customer,
    orders: orders.map(toOrderDto),
  };
}

export async function buildCustomersCsv(): Promise<string> {
  const customers = await listCustomerDirectory();
  const header = [
    'Customer ID',
    'Name',
    'Email',
    'Phone',
    'Account Type',
    'Status',
    'Total Orders',
    'Lifetime Spend (INR)',
    'Last Order Date',
    'Created At',
  ].join(',');

  const rows = customers.map((c) =>
    [
      csvCell(c.id),
      csvCell(c.name),
      csvCell(c.email),
      csvCell(c.phone),
      csvCell(c.isRegistered ? 'Registered' : 'Guest Checkout'),
      csvCell(c.isActive ? 'active' : 'disabled'),
      c.totalOrders,
      Math.round(c.totalSpend),
      csvCell(c.lastOrderDate || 'N/A'),
      csvCell(c.createdAt),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export async function getSalesAndStockReport() {
  const [orders, products, categories, brands] = await Promise.all([
    Order.find({ status: { $nin: ['cancelled', 'delivery_rejected'] } }),
    Product.find({ status: { $ne: 'archived' } }).sort({ name: 1 }),
    Category.find().sort({ order: 1 }),
    Brand.find().sort({ order: 1 }),
  ]);

  const productById = new Map(products.map((p) => [p._id.toString(), p]));
  const categoryNameBySlug = new Map(categories.map((c) => [c.slug, c.name]));

  const totalRevenue = orders.reduce((sum, o) => sum + o.grandTotal, 0);
  const validOrdersCount = orders.length;
  const avgOrderValue = validOrdersCount > 0 ? Math.round(totalRevenue / validOrdersCount) : 0;
  let totalUnitsSold = 0;

  const categoryTotals: Record<string, { slug: string; name: string; revenue: number; units: number }> = {};
  for (const cat of categories) {
    categoryTotals[cat.slug] = { slug: cat.slug, name: cat.name, revenue: 0, units: 0 };
  }

  const brandTotals: Record<string, { name: string; revenue: number; units: number }> = {};
  for (const brand of brands) {
    brandTotals[brand.name] = { name: brand.name, revenue: 0, units: 0 };
  }

  const productPerf: Record<
    string,
    {
      id: string;
      name: string;
      slug: string;
      brand: string;
      category: string;
      sku: string;
      unitsSold: number;
      revenue: number;
      stockCount: number;
      reservedCount: number;
      lowStockThreshold: number;
    }
  > = {};

  for (const prod of products) {
    const pid = prod._id.toString();
    productPerf[pid] = {
      id: pid,
      name: prod.name,
      slug: prod.slug,
      brand: prod.brand,
      category: categoryNameBySlug.get(prod.category) || prod.category,
      sku: prod.variants?.[0]?.sku || prod.slug.toUpperCase(),
      unitsSold: 0,
      revenue: 0,
      stockCount: prod.stockCount,
      reservedCount: prod.reservedCount || 0,
      lowStockThreshold: prod.lowStockThreshold || 5,
    };
  }

  for (const order of orders) {
    for (const item of order.items) {
      totalUnitsSold += item.quantity;
      const pid = item.productId.toString();
      const prodDoc = productById.get(pid);
      const catSlug = prodDoc?.category || 'other';
      const catLabel = categoryNameBySlug.get(catSlug) || catSlug;
      const brandLabel = item.brand || prodDoc?.brand || 'Other';

      if (!categoryTotals[catSlug]) {
        categoryTotals[catSlug] = { slug: catSlug, name: catLabel, revenue: 0, units: 0 };
      }
      categoryTotals[catSlug].revenue += item.lineTotal;
      categoryTotals[catSlug].units += item.quantity;

      if (!brandTotals[brandLabel]) {
        brandTotals[brandLabel] = { name: brandLabel, revenue: 0, units: 0 };
      }
      brandTotals[brandLabel].revenue += item.lineTotal;
      brandTotals[brandLabel].units += item.quantity;

      if (!productPerf[pid]) {
        productPerf[pid] = {
          id: pid,
          name: item.name,
          slug: item.slug,
          brand: brandLabel,
          category: catLabel,
          sku: item.sku || item.slug.toUpperCase(),
          unitsSold: 0,
          revenue: 0,
          stockCount: prodDoc?.stockCount ?? 0,
          reservedCount: prodDoc?.reservedCount ?? 0,
          lowStockThreshold: prodDoc?.lowStockThreshold ?? 5,
        };
      }
      productPerf[pid].unitsSold += item.quantity;
      productPerf[pid].revenue += item.lineTotal;
    }
  }

  const totalItemRevenue = Object.values(categoryTotals).reduce((s, r) => s + r.revenue, 0);
  const categoryRows = Object.values(categoryTotals)
    .sort((a, b) => b.revenue - a.revenue)
    .map((r) => ({
      ...r,
      percent: totalItemRevenue > 0 ? Math.round((r.revenue / totalItemRevenue) * 100) : 0,
    }));

  const brandRows = Object.values(brandTotals)
    .filter((b) => b.revenue > 0 || b.units > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .map((r) => ({
      ...r,
      percent: totalItemRevenue > 0 ? Math.round((r.revenue / totalItemRevenue) * 100) : 0,
    }));

  const topProducts = Object.values(productPerf).sort(
    (a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold
  );

  let inventoryValuation = 0;
  let totalStockUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const stockRows = products.map((p) => {
    const threshold = p.lowStockThreshold || 5;
    const stockValue = (p.price || 0) * (p.stockCount || 0);
    inventoryValuation += stockValue;
    totalStockUnits += p.stockCount || 0;

    let stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock' = 'in_stock';
    if (p.stockCount <= 0) {
      stockStatus = 'out_of_stock';
      outOfStockCount += 1;
    } else if (p.stockCount <= threshold) {
      stockStatus = 'low_stock';
      lowStockCount += 1;
    }

    return {
      id: p._id.toString(),
      name: p.name,
      slug: p.slug,
      brand: p.brand,
      category: categoryNameBySlug.get(p.category) || p.category,
      sku: p.variants?.[0]?.sku || p.slug.toUpperCase(),
      price: p.price,
      stockCount: p.stockCount,
      reservedCount: p.reservedCount || 0,
      lowStockThreshold: threshold,
      stockValue,
      stockStatus,
      variants: (p.variants || []).map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        price: v.price,
        stockCount: v.stockCount,
        reservedCount: v.reservedCount || 0,
      })),
    };
  });

  return {
    summary: {
      totalRevenue,
      validOrdersCount,
      avgOrderValue,
      totalUnitsSold,
      inventoryValuation,
      totalStockUnits,
      lowStockCount,
      outOfStockCount,
    },
    categoryRows,
    brandRows,
    topProducts,
    stockRows,
  };
}

export async function buildSalesReportCsv(): Promise<string> {
  const report = await getSalesAndStockReport();
  const header = [
    'Product',
    'Brand',
    'Category',
    'SKU',
    'Units Sold',
    'Revenue (INR)',
    'Remaining Stock',
    'Reserved Stock',
  ].join(',');

  const rows = report.topProducts.map((item) =>
    [
      csvCell(item.name),
      csvCell(item.brand),
      csvCell(item.category),
      csvCell(item.sku),
      item.unitsSold,
      Math.round(item.revenue),
      item.stockCount,
      item.reservedCount,
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export async function buildStockReportCsv(): Promise<string> {
  const report = await getSalesAndStockReport();
  const header = [
    'Product',
    'Brand',
    'Category',
    'Variant',
    'SKU',
    'Unit Price (INR)',
    'Available Stock',
    'Reserved Stock',
    'Low Stock Threshold',
    'Status',
    'Stock Valuation (INR)',
  ].join(',');

  const rows: string[] = [];
  for (const row of report.stockRows) {
    if (row.variants.length > 0) {
      for (const v of row.variants) {
        const vStatus =
          v.stockCount <= 0
            ? 'out_of_stock'
            : v.stockCount <= row.lowStockThreshold
            ? 'low_stock'
            : 'in_stock';
        rows.push(
          [
            csvCell(row.name),
            csvCell(row.brand),
            csvCell(row.category),
            csvCell(v.name),
            csvCell(v.sku),
            Math.round(v.price),
            v.stockCount,
            v.reservedCount,
            row.lowStockThreshold,
            csvCell(vStatus),
            Math.round(v.price * v.stockCount),
          ].join(',')
        );
      }
    } else {
      rows.push(
        [
          csvCell(row.name),
          csvCell(row.brand),
          csvCell(row.category),
          csvCell('Standard'),
          csvCell(row.sku),
          Math.round(row.price),
          row.stockCount,
          row.reservedCount,
          row.lowStockThreshold,
          csvCell(row.stockStatus),
          Math.round(row.stockValue),
        ].join(',')
      );
    }
  }

  return [header, ...rows].join('\n');
}
