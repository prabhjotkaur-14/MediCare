import { useCallback, useEffect, useState } from "react";

const API = "http://localhost:5000/api";

// UPI payment history for the pharmacist dashboard
function PharmacistPayments({ token }) {
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const response = await fetch(`${API}/payments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to load payments.");
      setPayments(data.payments || []);
    } catch (err) {
      setError(err.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id, action) {
    try {
      setError("");
      const response = await fetch(`${API}/payments/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Update failed.");
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h2>UPI Payments</h2>
      <p>Check the UTR in your bank / Google Pay history, then verify or reject.</p>
      <button onClick={load}>Refresh</button>
      {error && <p style={{ color: "#ff7777" }}>{error}</p>}
      {payments.length === 0 && <p>No UPI payments yet.</p>}

      {payments.map((p) => (
        <div key={p._id} style={{ border: "1px solid #444", borderRadius: "10px", padding: "14px", margin: "12px 0" }}>
          <p><strong>Order:</strong> {String(p.order)}</p>
          <p><strong>Phone:</strong> {p.customerPhone}</p>
          <p><strong>Amount:</strong> ₹{p.amount}</p>
          <p><strong>Status:</strong> {p.status} ({p.verification})</p>
          <p><strong>Reference:</strong> {p.transactionRef}</p>
          {p.utr && <p><strong>UTR:</strong> {p.utr}</p>}
          {p.failureReason && <p><strong>Reason:</strong> {p.failureReason}</p>}
          <p><small>{new Date(p.createdAt).toLocaleString()}</small></p>

          {p.status === "Success" && p.verification === "Unverified" && (
            <div style={{ display: "flex", gap: "10px" }}>
              <button onClick={() => act(p._id, "verify")}>Money received ✔</button>
              <button onClick={() => act(p._id, "reject")}>Not received ✘</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export default PharmacistPayments;
