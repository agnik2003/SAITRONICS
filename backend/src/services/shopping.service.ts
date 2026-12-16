import mongoose from 'mongoose';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { Wishlist } from '../models/Wishlist';
import { toProductDto } from './catalog.service';

export interface SyncCartItemInput {
  productId: string;
  variantId?: string;
  selectedColor?: string;
  selectedStorage?: string;
  quantity: number;
}

export async function getUserCart(userId: string) {
  const cart = await Cart.findOne({ userId });
  if (!cart || cart.items.length === 0) {
    return { items: [] };
  }

  const productIds = cart.items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds }, status: 'published' });
  const productMap = new Map(products.map((p) => [p._id.toString(), toProductDto(p)]));

  const items = cart.items
    .map((item) => {
      const product = productMap.get(item.productId.toString());
      if (!product) return null;
      return {
        product,
        quantity: item.quantity,
        selectedColor: item.selectedColor,
        selectedStorage: item.selectedStorage,
        variantId: item.variantId,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  return { items };
}

export async function replaceUserCart(userId: string, items: SyncCartItemInput[]) {
  const validItems = items
    .filter((it) => mongoose.isValidObjectId(it.productId) && it.quantity > 0)
    .map((it) => ({
      productId: new mongoose.Types.ObjectId(it.productId),
      variantId: it.variantId,
      selectedColor: it.selectedColor,
      selectedStorage: it.selectedStorage,
      quantity: Math.min(20, Math.floor(it.quantity)),
    }));

  await Cart.findOneAndUpdate(
    { userId },
    { $set: { items: validItems } },
    { upsert: true, new: true }
  );

  return getUserCart(userId);
}

export async function clearUserCart(userId: string): Promise<void> {
  await Cart.findOneAndUpdate({ userId }, { $set: { items: [] } });
}

export async function getUserWishlist(userId: string) {
  const doc = await Wishlist.findOne({ userId });
  if (!doc || doc.productIds.length === 0) {
    return { items: [] };
  }

  const products = await Product.find({
    _id: { $in: doc.productIds },
    status: 'published',
  });
  return { items: products.map((p) => toProductDto(p)) };
}

export async function toggleWishlistProduct(userId: string, productId: string) {
  let doc = await Wishlist.findOne({ userId });
  if (!doc) {
    doc = await Wishlist.create({ userId, productIds: [] });
  }

  const targetStr = productId;
  const exists = doc.productIds.some((id) => id.toString() === targetStr);
  if (exists) {
    doc.productIds = doc.productIds.filter((id) => id.toString() !== targetStr);
  } else {
    doc.productIds.push(new mongoose.Types.ObjectId(targetStr));
  }
  await doc.save();

  const updated = await getUserWishlist(userId);
  return {
    added: !exists,
    items: updated.items,
  };
}

export async function clearUserWishlist(userId: string): Promise<void> {
  await Wishlist.findOneAndUpdate({ userId }, { $set: { productIds: [] } });
}
