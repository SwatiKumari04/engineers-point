import { useState } from "react";
import { useCountdown } from "../../hooks/useCountdown.js";

// `reference` shows up in the owner's UPI app, so they can match money to orders.
const upiQrUrl = (amount, reference) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
    `upi://pay?pa=nightcanteen@nitjsr&am=${amount}&tn=${encodeURIComponent(reference)}`,
  )}`;

function ReservationTimer({ reservedUntil }) {
  const timeLeft = useCountdown(reservedUntil);
  return <p className="checkout-note">Reserved for you for {timeLeft}. Pay before it runs out.</p>;
}

export default function CheckoutModal({
  total,
  reference,
  note,
  reservedUntil,
  onConfirm,
  onClose,
  payLabel = "Pay via UPI",
}) {
  const [step, setStep] = useState("select");
  const [placing, setPlacing] = useState(false);

  // PAID sends the order to the owner to check the payment; CANCEL places nothing.
  const handlePaid = async () => {
    setPlacing(true);
    try {
      await onConfirm();
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-card">
        {step === "select" ? (
          <>
            <h3>Payment Mode</h3>
            <p className="checkout-total">₹{total}</p>
            <button className="btn btn-upi btn-block" onClick={() => setStep("upi")}>
              {payLabel}
            </button>
          </>
        ) : (
          <>
            <h3 className="upi-title">NIT JAMSHEDPUR NIGHT CANTEEN</h3>
            <div className="qr-box">
              <img src={upiQrUrl(total, reference)} alt="UPI payment QR code" />
            </div>
            <button className="btn btn-success btn-block" disabled={placing} onClick={handlePaid}>
              {placing ? "Placing order..." : "PAID"}
            </button>
          </>
        )}
        {note && <p className="checkout-note">{note}</p>}
        {reservedUntil && <ReservationTimer reservedUntil={reservedUntil} />}
        <button className="btn btn-danger btn-block" onClick={onClose}>CANCEL</button>
      </div>
    </div>
  );
}
