import { useState } from "react";
import { confirmOrder, placeOrder } from "../api/orders.api.js";
import { useCart } from "../hooks/useCart.js";
import { useMenu } from "../hooks/useMenu.js";
import Modal from "../components/common/Modal.jsx";
import FlashSaleStrip from "../components/flash/FlashSaleStrip.jsx";
import CartBar from "../components/menu/CartBar.jsx";
import CategoryTabs from "../components/menu/CategoryTabs.jsx";
import CheckoutModal from "../components/menu/CheckoutModal.jsx";
import MenuGrid from "../components/menu/MenuGrid.jsx";

export default function MenuPage({ onOrderPlaced }) {
  const { menu, categories } = useMenu();
  const cart = useCart(menu);

  const [activeCategory, setActiveCategory] = useState("All");
  const [starting, setStarting] = useState(false);
  const [checkout, setCheckout] = useState(null); // { order, droppedItems } awaiting payment
  const [placed, setPlaced] = useState(false);
  const [orderError, setOrderError] = useState("");

  const inCategory =
    activeCategory === "All" ? menu : menu.filter((item) => item.category === activeCategory);
  // Available items first; out-of-stock ones sink below them in the grid.
  const visibleItems = [...inCategory].sort((a, b) => Number(b.available) - Number(a.available));
  
  // The server fixes the order and its total before the QR appears, so the
  // student pays exactly what the order costs.
  const handleCheckout = async () => {
    setStarting(true);
    try {
      setCheckout(await placeOrder(cart.toOrderItems()));
    } catch (err) {
      setOrderError(err.message);
    } finally {
      setStarting(false);
    }
  };

  const handlePaid = async () => {
    try {
      await confirmOrder(checkout.order.id);
      cart.clear();
      setCheckout(null);
      setPlaced(true);
    } catch (err) {
      setOrderError(err.message); // checkout stays open, so PAID can be pressed again
    }
  };

  return (
    <main className="menu-view">
      <FlashSaleStrip />
      <CategoryTabs categories={categories} active={activeCategory} onSelect={setActiveCategory} />
      <MenuGrid items={visibleItems} getQty={cart.getQty} onChangeQty={cart.updateQty} />

      {cart.count > 0 && (
        <CartBar count={cart.count} total={cart.total} busy={starting} onCheckout={handleCheckout} />
      )}

      {checkout && (
        <CheckoutModal
          total={checkout.order.total}
          reference={checkout.order.orderNo}
          note={
            checkout.droppedItems.length > 0 &&
            `Not included (out of stock): ${checkout.droppedItems.join(", ")}`
          }
          onConfirm={handlePaid}
          onClose={() => setCheckout(null)}
        />
      )}

      {placed && (
        <Modal
          tone="success"
          title="Order placed"
          actions={
            <button className="btn btn-success btn-block" onClick={onOrderPlaced}>
              Track Order
            </button>
          }
        >
          <p>The canteen is checking your payment. They start cooking once it is confirmed.</p>
        </Modal>
      )}

      {orderError && (
        <Modal tone="error" title="Order not placed" onClose={() => setOrderError("")}>
          <p>{orderError}</p>
        </Modal>
      )}
    </main>
  );
}
