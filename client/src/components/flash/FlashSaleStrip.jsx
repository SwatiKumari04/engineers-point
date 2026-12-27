import { useState } from "react";
import { useFlashSales } from "../../hooks/useFlashSales.js";
import Modal from "../common/Modal.jsx";
import CheckoutModal from "../menu/CheckoutModal.jsx";
import FlashSaleCard from "./FlashSaleCard.jsx";

export default function FlashSaleStrip() {
  const { sales, claim, confirm, release } = useFlashSales();
  const [claimingId, setClaimingId] = useState(null);
  const [paying, setPaying] = useState(null); // { sale, reservedUntil } awaiting payment
  const [result, setResult] = useState(null);

  // The last sale can end while a student is paying. Their reservation is still
  // honoured, so the payment screen and its result must stay visible.
  if (sales.length === 0 && !paying && !result) return null;

  // Grab reserves one unit; the order is only placed after PAID.
  const handleGrab = async (sale) => {
    setClaimingId(sale.id);
    try {
      const { reservedUntil } = await claim(sale.id);
      setPaying({ sale, reservedUntil });
    } catch (err) {
      setResult({
        tone: "error",
        title: err.code === "SOLD_OUT" ? "Out of stock" : "Could not claim",
        message: err.message,
      });
    } finally {
      setClaimingId(null);
    }
  };

  const handlePaid = async () => {
    const { sale } = paying;
    setPaying(null);
    try {
      const { order } = await confirm(sale.id);
      setResult({
        tone: "success",
        title: "Deal grabbed",
        message: `${sale.itemName} is yours for ₹${sale.salePrice}. The canteen is checking your payment for order ${order.orderNo}.`,
      });
    } catch (err) {
      setResult({ tone: "error", title: "Could not place order", message: err.message });
    }
  };

  // CANCEL returns the reserved unit to the sale; nothing is placed.
  const handleCancel = async () => {
    const { sale } = paying;
    setPaying(null);
    try {
      await release(sale.id);
    } catch {
      // The unit could not be returned (e.g. the sale ended); nothing to show.
    }
  };

  return (
    <section className="flash-strip">
      {sales.map((sale) => (
        <FlashSaleCard
          key={sale.id}
          sale={sale}
          claiming={claimingId === sale.id}
          onGrab={() => handleGrab(sale)}
        />
      ))}
      {paying && (
        <CheckoutModal
          total={paying.sale.salePrice}
          reference={`Flash ${paying.sale.itemName}`}
          reservedUntil={paying.reservedUntil}
          payLabel="PAY"
          onConfirm={handlePaid}
          onClose={handleCancel}
        />
      )}
      {result && (
        <Modal tone={result.tone} title={result.title} onClose={() => setResult(null)}>
          <p>{result.message}</p>
        </Modal>
      )}
    </section>
  );
}
