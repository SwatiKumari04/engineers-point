import { useMemo, useState } from "react";

const MAX_QTY_PER_ITEM = 15;

export function useCart(menu) {
  const [cart, setCart] = useState({}); // { itemId: qty }

  const getQty = (itemId) => cart[itemId] ?? 0;

  const updateQty = (itemId, delta) =>
    setCart((prev) => {
      const qty = (prev[itemId] ?? 0) + delta;
      if (qty < 0 || qty > MAX_QTY_PER_ITEM) return prev;
      const next = { ...prev };
      if (qty === 0) delete next[itemId];
      else next[itemId] = qty;
      return next;
    });

  const clear = () => setCart({});

  // Items that went out of stock after being added don't count towards the cart.
  const { total, count } = useMemo(() => {
    const lines = menu.filter((item) => item.available && cart[item.id]);
    return {
      total: lines.reduce((sum, item) => sum + item.price * cart[item.id], 0),
      count: lines.length,
    };
  }, [cart, menu]);

  const toOrderItems = () => Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty }));

  return { getQty, updateQty, clear, total, count, toOrderItems };
}
