import { useState } from "react";
import Modal from "../common/Modal.jsx";

const STATUS_LABEL = { VERIFYING: "CHECK PAYMENT" };

export default function OwnerOrderCard({ order, onPaymentChecked, onReady, onCollected }) {
  const [cancelling, setCancelling] = useState(false);

  return (
    <div className={`owner-card ${order.status === "READY" ? "is-ready" : ""}`}>
      <div className="card-top">
        <h3>
          {order.customer.name} <small>({order.customer.email})</small>
          {order.source === "FLASH_SALE" && <span className="flash-badge"> FLASH</span>}
        </h3>
        <span className="status-badge">{STATUS_LABEL[order.status] ?? order.status}</span>
      </div>
      <p>{order.customer.phone} · {order.orderNo}</p>
      <p className="items-list">{order.items.map((i) => `${i.qty} x ${i.name}`).join(", ")}</p>
      <p className="total">Total: ₹{order.total}</p>
      {order.status === "VERIFYING" && (
        <>
          <button className="btn btn-success btn-block" onClick={() => onPaymentChecked(true)}>
            Payment received
          </button>
          <button className="btn btn-danger btn-block" onClick={() => setCancelling(true)}>
            Not received
          </button>
        </>
      )}
      {order.status === "PREPARING" && (
        <button className="btn btn-success btn-block" onClick={onReady}>
          Mark as Ready
        </button>
      )}
      {order.status === "READY" && (
        <button className="btn btn-success btn-block" onClick={onCollected}>
          Mark as Collected
        </button>
      )}

      {cancelling && order.status === "VERIFYING" && (
        <Modal
          tone="error"
          title={`Cancel ${order.orderNo}?`}
          actions={
            <>
              <button className="btn btn-danger btn-block" onClick={() => onPaymentChecked(false)}>
                Yes, cancel order
              </button>
              <button className="btn btn-block" onClick={() => setCancelling(false)}>
                Go back
              </button>
            </>
          }
        >
          <p>₹{order.total} was not received. This can't be undone.</p>
        </Modal>
      )}
    </div>
  );
}
