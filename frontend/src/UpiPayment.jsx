import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";

const API = "http://localhost:5000/api";

async function post(url, body) {
  const response = await fetch(`${API}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || "Something went wrong.");
  }
  return data;
}

// "Pay with UPI" for the checkout form. Creates the order with the existing
// /api/orders endpoint, then records the UPI payment in /api/payments.
function UpiPayment({ customerName, customerPhone, cart, onOrderCreated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [orderId, setOrderId] = useState(null);
  const [payment, setPayment] = useState(null);
  const [upiLink, setUpiLink] = useState("");
  const [utr, setUtr] = useState("");
  const [result, setResult] = useState(null); // "submitted" | "failed"

  async function startPayment() {
    setError("");

    if (!customerName.trim() || !/^[0-9]{10}$/.test(customerPhone.trim())) {
      setError("Enter your name and a valid 10-digit phone number first.");
      return;
    }

    if (!orderId && cart.length === 0) {
      setError("Your cart is empty.");
      return;
    }

    setBusy(true);

    try {
      let id = orderId;

      if (!id) {
        const orderData = await post("/orders", {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          items: cart.map((item) => ({ medicineId: item._id, quantity: item.quantity })),
        });
        id = orderData.order._id;
        setOrderId(id);
        onOrderCreated?.(orderData.order);
      }

      const data = await post("/payments/initiate", {
        orderId: id,
        customerPhone: customerPhone.trim(),
      });

      setPayment(data.payment);
      setUpiLink(data.upiLink);
      setResult(null);
      setUtr("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmPaid() {
    setError("");
    setBusy(true);
    try {
      await post(`/payments/${payment._id}/confirm`, {
        customerPhone: customerPhone.trim(),
        utr: utr.trim(),
      });
      setResult("submitted");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function markFailed() {
    setError("");
    setBusy(true);
    try {
      await post(`/payments/${payment._id}/fail`, {
        customerPhone: customerPhone.trim(),
        reason: "Payment failed or cancelled by customer",
      });
      setResult("failed");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const box = { marginTop: "18px", padding: "16px", border: "1px solid #35c6d4", borderRadius: "10px" };

  if (result === "submitted") {
    return (
      <div style={box}>
        <h3>Payment submitted ✔</h3>
        <p>
          Order ID: <strong>{orderId}</strong>
        </p>
        <p>Your UPI payment of ₹{payment.amount} is recorded. The pharmacist will verify it against the bank account.</p>
      </div>
    );
  }

  if (!payment || result === "failed") {
    return (
      <div style={box}>
        <h3>Or pay now with UPI</h3>
        {result === "failed" && (
          <p style={{ color: "#ff7777" }}>
            Payment failed — it has been recorded. You can try again or pay at the pharmacy.
          </p>
        )}
        <button type="button" onClick={startPayment} disabled={busy}>
          {busy ? "Please wait..." : result === "failed" ? "Retry UPI Payment" : "Pay with UPI"}
        </button>
        {error && <p style={{ color: "#ff7777" }}>{error}</p>}
      </div>
    );
  }

  return (
    <div style={box}>
      <h3>Pay ₹{payment.amount} via UPI</h3>
      <p>
        Paying to <strong>{payment.payeeName}</strong> ({payment.upiId})
      </p>

      <div style={{ background: "#fff", padding: "12px", display: "inline-block", borderRadius: "8px" }}>
        <QRCodeSVG value={upiLink} size={190} />
      </div>

      <p>
        <a href={upiLink}>Open in UPI app (mobile)</a>
      </p>

      <p>After paying, enter the 12-digit UPI transaction / UTR number from your payment app:</p>

      <input
        type="text"
        inputMode="numeric"
        placeholder="12-digit UTR number"
        value={utr}
        onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
      />

      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "10px" }}>
        <button type="button" onClick={confirmPaid} disabled={busy || utr.length !== 12}>
          I have paid
        </button>
        <button type="button" onClick={markFailed} disabled={busy}>
          Payment failed / cancel
        </button>
      </div>

      {error && <p style={{ color: "#ff7777" }}>{error}</p>}
    </div>
  );
}

export default UpiPayment;
