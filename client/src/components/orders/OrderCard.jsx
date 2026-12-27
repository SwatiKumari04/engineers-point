const STATUS = {
  VERIFYING: { label: "Checking payment..." },
  PREPARING: { label: "Preparing..." },
  READY: { label: "READY TO PICK UP", className: "ready-green" },
  COLLECTED: { label: "Collected" },
  CANCELLED: { label: "Cancelled: payment not received", className: "cancelled" },
};

export default function OrderCard({ order }) {
  const { label, className = "" } = STATUS[order.status];

  return (
    <article className="order-card">
      <div className="order-header">
        <span>
          {order.orderNo}
          {order.source === "FLASH_SALE" && <span className="flash-badge"> FLASH</span>}
        </span>
        <span className={`status ${className}`}>{label}</span>
      </div>
      <p className="order-items">{order.items.map((i) => `${i.qty} x ${i.name}`).join(", ")}</p>
      <p className="order-total">Total: ₹{order.total}</p>
    </article>
  );
}
