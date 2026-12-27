import { useState } from "react";
import { useAuth } from "../context/auth-context.js";
import { useAllOrders } from "../hooks/useAllOrders.js";
import CategoryTabs from "../components/menu/CategoryTabs.jsx";
import FlashSalePanel from "../components/owner/FlashSalePanel.jsx";
import MenuPanel from "../components/owner/MenuPanel.jsx";
import OwnerOrderCard from "../components/owner/OwnerOrderCard.jsx";

// Which orders each tab shows. Cancelled orders are in neither.
const LISTS = {
  "Live Orders": {
    statuses: ["VERIFYING", "PREPARING", "READY"],
    empty: "No live orders right now.",
  },
  "Collected Orders": {
    statuses: ["COLLECTED"],
    empty: "No orders collected yet.",
  },
};

export default function OwnerDashboardPage() {
  const { logout } = useAuth();
  const { orders, checkPayment, markReady, markCollected } = useAllOrders();
  const [list, setList] = useState("Live Orders");

  const visibleOrders = orders.filter((order) => LISTS[list].statuses.includes(order.status));

  return (
    <div className="owner-dashboard">
      <header className="owner-header">
        <h2>Owner Dashboard</h2>
        <button className="btn-ghost" onClick={logout}>Logout</button>
      </header>

      <FlashSalePanel />
      <MenuPanel />

      <section className="orders-list">
        <CategoryTabs categories={Object.keys(LISTS)} active={list} onSelect={setList} />
        {visibleOrders.length === 0 && <p className="empty-note">{LISTS[list].empty}</p>}
        {visibleOrders.map((order) => (
          <OwnerOrderCard
            key={order.id}
            order={order}
            onPaymentChecked={(received) => checkPayment(order.id, received)}
            onReady={() => markReady(order.id)}
            onCollected={() => markCollected(order.id)}
          />
        ))}
      </section>
    </div>
  );
}