
import { useEffect, useState, useCallback } from "react";
import PharmacistPayments from "./PharmacistPayments";

const API = "http://localhost:5000/api";

function Pharmacist() {
  const [token, setToken] = useState(
    sessionStorage.getItem("pharmacistToken") || ""
  );

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [orders, setOrders] = useState([]);
  const [medicines, setMedicines] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("orders");

  const [orderSearch, setOrderSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState("All");

  const emptyMedicine = {
    name: "",
    category: "",
    description: "",
    price: "",
    stock: "",
    image: "",
    requiresPrescription: false,
  };

  const [medicine, setMedicine] = useState(emptyMedicine);
  const [editingId, setEditingId] = useState(null);
  const [savingMedicine, setSavingMedicine] = useState(false);
  const [medicineMessage, setMedicineMessage] = useState("");
  const [medicineError, setMedicineError] = useState("");
  const [medicineSearch, setMedicineSearch] = useState("");

  const logout = useCallback(() => {
    sessionStorage.removeItem("pharmacistToken");
    setToken("");
    setOrders([]);
    setMedicines([]);
    setPassword("");
  }, []);

  const request = useCallback(async (url, options = {}) => {
    const response = await fetch(`${API}${url}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json();

    if (response.status === 401 || response.status === 403) {
      logout();
      throw new Error("Session expired. Please login again.");
    }

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Something went wrong.");
    }

    return data;
  }, [token, logout]);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoggingIn(true);
    setLoginError("");

    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Login failed.");
      }

      sessionStorage.setItem("pharmacistToken", data.token);
      setToken(data.token);
      setPassword("");
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await request("/orders");
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [request]);

  const fetchMedicines = useCallback(async () => {
    try {
      const data = await request("/medicines");
      setMedicines(data.medicines || []);
    } catch (err) {
      setError(err.message);
    }
  }, [request]);

  useEffect(() => {
    if (token) {
      fetchOrders();
      fetchMedicines();
    }
  }, [token, fetchOrders, fetchMedicines]);

  const resetMedicineForm = () => {
    setMedicine(emptyMedicine);
    setEditingId(null);
    setMedicineMessage("");
    setMedicineError("");
  };

  const handleSaveMedicine = async (event) => {
    event.preventDefault();
    setSavingMedicine(true);
    setMedicineMessage("");
    setMedicineError("");

    try {
      const payload = {
        ...medicine,
        price: Number(medicine.price),
        stock: Number(medicine.stock),
      };

      const url = editingId
        ? `/medicines/${editingId}`
        : "/medicines";

      const data = await request(url, {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      setMedicineMessage(data.message);
      resetMedicineForm();
      await fetchMedicines();
    } catch (err) {
      setMedicineError(err.message);
    } finally {
      setSavingMedicine(false);
    }
  };

  const startEditing = (item) => {
    setEditingId(item._id);
    setMedicine({
      name: item.name || "",
      category: item.category || "",
      description: item.description || "",
      price: String(item.price),
      stock: String(item.stock),
      image: item.image || "",
      requiresPrescription: Boolean(item.requiresPrescription),
    });

    setMedicineMessage("");
    setMedicineError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deactivateMedicine = async (id) => {
    if (!window.confirm("Remove this medicine from the customer catalogue?")) {
      return;
    }

    try {
      await request(`/medicines/${id}`, { method: "DELETE" });
      setMedicineMessage("Medicine deactivated successfully.");
      await fetchMedicines();
    } catch (err) {
      setMedicineError(err.message);
    }
  };

  const updateStatus = async (orderId, newStatus) => {
    try {
      await request(`/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      await fetchOrders();
      await fetchMedicines();
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const matchesStatus =
      orderFilter === "All" || order.status === orderFilter;

    const search = orderSearch.toLowerCase();

    const matchesSearch =
      order.customerName?.toLowerCase().includes(search) ||
      order.customerPhone?.includes(search) ||
      order._id?.toLowerCase().includes(search);

    return matchesStatus && matchesSearch;
  });

  const filteredMedicines = medicines.filter((item) => {
    const search = medicineSearch.toLowerCase();

    return (
      item.name?.toLowerCase().includes(search) ||
      item.category?.toLowerCase().includes(search)
    );
  });

  if (!token) {
    return (
      <div style={styles.page}>
        <div style={styles.loginCard}>
          <h1>MediQueue.</h1>
          <h2>Pharmacist Login</h2>
          <p>Sign in to manage pharmacy operations.</p>

          <form onSubmit={handleLogin}>
            <label>Username</label>
            <input
              style={styles.input}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              required
            />

            <label>Password</label>
            <input
              style={styles.input}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
            />

            {loginError && <p style={styles.error}>{loginError}</p>}

            <button style={styles.primaryButton} disabled={loggingIn}>
              {loggingIn ? "Logging in..." : "Login"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1>MediQueue.</h1>
          <p>Pharmacist Management Dashboard</p>
        </div>

        <button style={styles.secondaryButton} onClick={logout}>
          Logout
        </button>
      </header>

      <main style={styles.container}>
        <div style={styles.stats}>
          <div style={styles.statCard}>
            <span>Total Orders</span>
            <h2>{orders.length}</h2>
          </div>
          <div style={styles.statCard}>
            <span>Pending Orders</span>
            <h2>{orders.filter(o => o.status === "Placed").length}</h2>
          </div>
          <div style={styles.statCard}>
            <span>Packed Orders</span>
            <h2>{orders.filter(o => o.status === "Packed").length}</h2>
          </div>
          <div style={styles.statCard}>
            <span>Active Medicines</span>
            <h2>{medicines.length}</h2>
          </div>
        </div>

        <div style={styles.tabs}>
          <button
            style={activeTab === "orders" ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab("orders")}
          >
            Customer Orders
          </button>

          <button
            style={activeTab === "medicines" ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab("medicines")}
          >
            Manage Medicines
          </button>

          <button
            style={activeTab === "payments" ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab("payments")}
          >
            UPI Payments
          </button>
        </div>

        {error && <p style={styles.error}>{error}</p>}

        {activeTab === "payments" && <PharmacistPayments token={token} />}

        {activeTab === "orders" && (
          <section>
            <div style={styles.heading}>
              <div>
                <h2>Customer Orders</h2>
                <p>Review and process customer orders.</p>
              </div>
              <button style={styles.secondaryButton} onClick={fetchOrders}>
                Refresh
              </button>
            </div>

            <input
              style={styles.input}
              placeholder="Search by customer, phone or order ID"
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
            />

            <select
              style={styles.input}
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
            >
              {["All", "Placed", "Packed", "Collected", "Cancelled"].map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>

            {loading && <p>Loading orders...</p>}

            {!loading && filteredOrders.length === 0 && (
              <p>No matching orders found.</p>
            )}

            {filteredOrders.map(order => (
              <div key={order._id} style={styles.card}>
                <div style={styles.orderTop}>
                  <div>
                    <h3>Order #{order._id.slice(-6)}</h3>
                    <p style={styles.muted}>
                      {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <strong>{order.status}</strong>
                </div>

                <p><strong>Customer:</strong> {order.customerName}</p>
                <p><strong>Phone:</strong> {order.customerPhone}</p>

                <h4>Medicines</h4>

                {order.items.map((item, index) => (
                  <div key={item._id || index} style={styles.item}>
                    <span>{item.medicineName} × {item.quantity}</span>
                    <span>₹{item.price * item.quantity}</span>
                  </div>
                ))}

                <p style={styles.total}>Total: ₹{order.totalAmount}</p>

                <p>
                  <strong>Payment:</strong> {order.paymentMethod || "Pay at Pharmacy"}
                  {" — "}
                  {order.paymentStatus || "Pending"}
                </p>

                <div style={styles.actions}>
                  {order.status === "Placed" && (
                    <>
                      <button
                        style={styles.primaryButton}
                        onClick={() => updateStatus(order._id, "Packed")}
                      >
                        Mark as Packed
                      </button>
                      <button
                        style={styles.dangerButton}
                        onClick={() => updateStatus(order._id, "Cancelled")}
                      >
                        Cancel Order
                      </button>
                    </>
                  )}

                  {order.status === "Packed" && (
                    <>
                      <button
                        style={styles.primaryButton}
                        onClick={() => updateStatus(order._id, "Collected")}
                      >
                        Mark as Collected
                      </button>
                      <button
                        style={styles.dangerButton}
                        onClick={() => updateStatus(order._id, "Cancelled")}
                      >
                        Cancel Order
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </section>
        )}

        {activeTab === "medicines" && (
          <section>
            <h2>{editingId ? "Edit Medicine" : "Add New Medicine"}</h2>
            <p>Add new products or update existing catalogue items.</p>

            <form onSubmit={handleSaveMedicine} style={styles.form}>
              <label>Medicine Name</label>
              <input
                style={styles.input}
                value={medicine.name}
                onChange={e => setMedicine({ ...medicine, name: e.target.value })}
                required
              />

              <label>Category</label>
              <input
                style={styles.input}
                value={medicine.category}
                onChange={e => setMedicine({ ...medicine, category: e.target.value })}
                required
              />

              <label>Description</label>
              <textarea
                style={styles.input}
                value={medicine.description}
                onChange={e => setMedicine({ ...medicine, description: e.target.value })}
              />

              <label>Price (₹)</label>
              <input
                style={styles.input}
                type="number"
                min="0"
                step="0.01"
                value={medicine.price}
                onChange={e => setMedicine({ ...medicine, price: e.target.value })}
                required
              />

              <label>Stock</label>
              <input
                style={styles.input}
                type="number"
                min="0"
                step="1"
                value={medicine.stock}
                onChange={e => setMedicine({ ...medicine, stock: e.target.value })}
                required
              />

              <label>Image URL</label>
              <input
                style={styles.input}
                type="url"
                value={medicine.image}
                onChange={e => setMedicine({ ...medicine, image: e.target.value })}
              />

              <label style={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={medicine.requiresPrescription}
                  onChange={e => setMedicine({
                    ...medicine,
                    requiresPrescription: e.target.checked,
                  })}
                />
                Prescription required
              </label>

              {medicineMessage && <p style={styles.success}>{medicineMessage}</p>}
              {medicineError && <p style={styles.error}>{medicineError}</p>}

              <button style={styles.primaryButton} disabled={savingMedicine}>
                {savingMedicine ? "Saving..." : editingId ? "Update Medicine" : "Add Medicine"}
              </button>

              {editingId && (
                <button
                  type="button"
                  style={styles.secondaryButton}
                  onClick={resetMedicineForm}
                >
                  Stop Editing
                </button>
              )}
            </form>

            <hr style={styles.divider} />

            <h2>Medicine Inventory</h2>

            <input
              style={styles.input}
              placeholder="Search medicines..."
              value={medicineSearch}
              onChange={e => setMedicineSearch(e.target.value)}
            />

            {filteredMedicines.map(item => (
              <div key={item._id} style={styles.card}>
                <div style={styles.orderTop}>
                  <div>
                    <h3>{item.name}</h3>
                    <p style={styles.muted}>{item.category}</p>
                  </div>
                  <strong>₹{item.price}</strong>
                </div>

                <p>{item.description}</p>
                <p>
                  Stock: <strong>{item.stock}</strong>
                  {item.stock === 0 && " — Out of stock"}
                </p>
                <p>
                  {item.requiresPrescription
                    ? "Prescription required"
                    : "No prescription flag"}
                </p>

                <div style={styles.actions}>
                  <button
                    style={styles.secondaryButton}
                    onClick={() => startEditing(item)}
                  >
                    Edit / Update Stock
                  </button>

                  <button
                    style={styles.dangerButton}
                    onClick={() => deactivateMedicine(item._id)}
                  >
                    Deactivate
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#050b18",
    color: "#f4f7ff",
    fontFamily: "Arial, sans-serif",
  },
  loginCard: {
    width: "90%",
    maxWidth: "400px",
    margin: "80px auto",
    padding: "30px",
    background: "#101b30",
    border: "1px solid #263954",
    borderRadius: "14px",
    boxSizing: "border-box",
  },
  header: {
    padding: "20px 6%",
    borderBottom: "1px solid #263954",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "15px",
  },
  container: {
    maxWidth: "1100px",
    margin: "35px auto",
    padding: "0 20px 50px",
  },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "15px",
    marginBottom: "30px",
  },
  statCard: {
    background: "#101b30",
    border: "1px solid #263954",
    padding: "20px",
    borderRadius: "12px",
  },
  tabs: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    marginBottom: "30px",
  },
  tab: {
    padding: "12px 20px",
    background: "#101b30",
    color: "#fff",
    border: "1px solid #263954",
    cursor: "pointer",
  },
  activeTab: {
    padding: "12px 20px",
    background: "#2864e8",
    color: "#fff",
    border: "1px solid #2864e8",
    cursor: "pointer",
  },
  heading: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    marginBottom: "20px",
  },
  card: {
    background: "#101b30",
    border: "1px solid #263954",
    borderRadius: "12px",
    padding: "22px",
    marginTop: "18px",
  },
  orderTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "10px",
  },
  item: {
    display: "flex",
    justifyContent: "space-between",
    padding: "9px 0",
    borderBottom: "1px solid #263954",
  },
  total: {
    textAlign: "right",
    fontWeight: "bold",
    marginTop: "15px",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "15px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    maxWidth: "650px",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "12px",
    margin: "7px 0 15px",
    background: "#0a1425",
    color: "#fff",
    border: "1px solid #344967",
    borderRadius: "7px",
  },
  primaryButton: {
    background: "#2864e8",
    color: "#fff",
    border: "none",
    padding: "12px 20px",
    borderRadius: "7px",
    cursor: "pointer",
  },
  secondaryButton: {
    background: "transparent",
    color: "#fff",
    border: "1px solid #60738f",
    padding: "10px 16px",
    borderRadius: "7px",
    cursor: "pointer",
  },
  dangerButton: {
    background: "#8f2638",
    color: "#fff",
    border: "none",
    padding: "12px 16px",
    borderRadius: "7px",
    cursor: "pointer",
  },
  checkboxLabel: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    margin: "10px 0",
  },
  muted: {
    color: "#9aabc4",
    fontSize: "13px",
  },
  error: {
    color: "#ff7788",
  },
  success: {
    color: "#65d99a",
  },
  divider: {
    border: "none",
    borderTop: "1px solid #263954",
    margin: "35px 0",
  },
};

export default Pharmacist;
