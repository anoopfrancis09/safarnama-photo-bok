import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Cart, CartAttribute } from '../types/shopify';
import { addCartLine, createCart, getCart, removeCartLine, updateCartLine } from '../lib/shopify';

const CART_STORAGE_KEY = 'safarnama_shopify_cart_id';

type CartContextValue = {
  cart: Cart | null;
  isCartLoading: boolean;
  cartError: string | null;
  addToCart: (variantId: string, quantity: number, attributes?: CartAttribute[]) => Promise<void>;
  updateQuantity: (lineId: string, quantity: number) => Promise<void>;
  removeLine: (lineId: string) => Promise<void>;
  refreshCart: () => Promise<void>;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [isCartLoading, setIsCartLoading] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);

  const setCartAndStoreId = useCallback((nextCart: Cart | null) => {
    setCart(nextCart);

    if (nextCart?.id) {
      localStorage.setItem(CART_STORAGE_KEY, nextCart.id);
    }
  }, []);

  const clearCart = useCallback(() => {
    localStorage.removeItem(CART_STORAGE_KEY);
    setCart(null);
  }, []);

  const refreshCart = useCallback(async () => {
    const cartId = localStorage.getItem(CART_STORAGE_KEY);
    if (!cartId) return;

    try {
      setIsCartLoading(true);
      setCartError(null);
      const existingCart = await getCart(cartId);

      if (!existingCart) {
        clearCart();
        return;
      }

      setCartAndStoreId(existingCart);
    } catch (error) {
      console.error(error);
      setCartError(error instanceof Error ? error.message : 'Unable to load cart.');
    } finally {
      setIsCartLoading(false);
    }
  }, [clearCart, setCartAndStoreId]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const addToCart = useCallback(
    async (variantId: string, quantity: number, attributes: CartAttribute[] = []) => {
      try {
        setIsCartLoading(true);
        setCartError(null);

        const cartId = cart?.id || localStorage.getItem(CART_STORAGE_KEY);
        const nextCart = cartId
          ? await addCartLine(cartId, variantId, quantity, attributes)
          : await createCart(variantId, quantity, attributes);

        setCartAndStoreId(nextCart);
      } catch (error) {
        console.error(error);
        setCartError(error instanceof Error ? error.message : 'Unable to add item to cart.');
        throw error;
      } finally {
        setIsCartLoading(false);
      }
    },
    [cart?.id, setCartAndStoreId]
  );

  const updateQuantity = useCallback(
    async (lineId: string, quantity: number) => {
      const cartId = cart?.id;
      if (!cartId) return;

      try {
        setIsCartLoading(true);
        setCartError(null);
        const nextCart = await updateCartLine(cartId, lineId, quantity);
        setCartAndStoreId(nextCart);
      } catch (error) {
        console.error(error);
        setCartError(error instanceof Error ? error.message : 'Unable to update item.');
        throw error;
      } finally {
        setIsCartLoading(false);
      }
    },
    [cart?.id, setCartAndStoreId]
  );

  const removeLine = useCallback(
    async (lineId: string) => {
      const cartId = cart?.id;
      if (!cartId) return;

      try {
        setIsCartLoading(true);
        setCartError(null);
        const nextCart = await removeCartLine(cartId, lineId);
        setCartAndStoreId(nextCart);
      } catch (error) {
        console.error(error);
        setCartError(error instanceof Error ? error.message : 'Unable to remove item.');
        throw error;
      } finally {
        setIsCartLoading(false);
      }
    },
    [cart?.id, setCartAndStoreId]
  );

  const value = useMemo(
    () => ({
      cart,
      isCartLoading,
      cartError,
      addToCart,
      updateQuantity,
      removeLine,
      refreshCart,
      clearCart,
    }),
    [cart, isCartLoading, cartError, addToCart, updateQuantity, removeLine, refreshCart, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used inside CartProvider.');
  }
  return context;
}
