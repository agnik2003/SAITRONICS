import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/authStore';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';

/**
 * Fetches authenticated user's cart/wishlist and replays any pending interactive action
 * (Add to Bag / Wishlist) deferred when an unauthenticated visitor was redirected to login.
 */
export async function completeAuthenticatedRedirect(
  fallbackPath: string,
  navigate: (to: string, opts?: { replace?: boolean }) => void
): Promise<void> {
  const { consumePendingAction } = useAuthStore.getState();
  const { fetchCartFromServer, addItem } = useCartStore.getState();
  const { fetchWishlistFromServer, toggle } = useWishlistStore.getState();

  const pending = consumePendingAction();
  if (!pending) {
    navigate(fallbackPath, { replace: true });
    return;
  }

  await Promise.all([
    fetchCartFromServer().catch(() => {}),
    fetchWishlistFromServer().catch(() => {}),
  ]);

  if (pending.type === 'add_to_cart') {
      const ok = addItem(
        pending.product,
        pending.selectedColor,
        pending.selectedStorage,
        pending.maxStock,
        pending.quantity,
        pending.variantId
      );
      if (ok) {
        toast.success(`${pending.product.name} added to your shopping bag`);
      }
      navigate(pending.returnTo || fallbackPath, { replace: true });
      return;
    }

    if (pending.type === 'toggle_wishlist') {
      await toggle(pending.product).catch(() => {});
      toast.success(`${pending.product.name} saved to your wishlist`);
      navigate(pending.returnTo || fallbackPath, { replace: true });
      return;
    }

  navigate(fallbackPath, { replace: true });
}
