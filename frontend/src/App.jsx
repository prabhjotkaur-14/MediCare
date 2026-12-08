
import { useState, useEffect } from "react";
import "./App.css";
import Pharmacist from "./Pharmacist";
import UpiPayment from "./UpiPayment";

function App() {
  const [page, setPage] = useState("customer");

  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("mediqueueCart")) || [];
    } catch {
      return [];
    }
  });

  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortBy, setSortBy] = useState("default");

  const [showCheckout, setShowCheckout] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");

  const [showMyOrders, setShowMyOrders] = useState(false);
  const [trackOrderId, setTrackOrderId] = useState("");
  const [trackPhone, setTrackPhone] = useState("");
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState("");

  // Save cart whenever it changes
  useEffect(() => {
    localStorage.setItem("mediqueueCart", JSON.stringify(cart));
  }, [cart]);

  // Fetch medicines
  async function fetchMedicines() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "http://localhost:5000/api/medicines"
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load medicines.");
      }

      setMedicines(data.medicines || []);
    } catch (err) {
      setError("Could not connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMedicines();
  }, []);

  // Get unique categories
  const categories = [
    "All",
    ...new Set(medicines.map((medicine) => medicine.category)),
  ];

  // Search, filter and sort medicines
  const filteredMedicines = medicines
    .filter((medicine) => {
      const matchesSearch =
        medicine.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        medicine.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        medicine.description.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCategory =
        selectedCategory === "All" ||
        medicine.category === selectedCategory;

      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === "low") return a.price - b.price;
      if (sortBy === "high") return b.price - a.price;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return 0;
    });

  // Clear search and filters
  function clearFilters() {
    setSearchTerm("");
    setSelectedCategory("All");
    setSortBy("default");
  }

  // Add to cart
  function addToCart(medicine) {
    if (medicine.stock <= 0 || !medicine.isAvailable) {
      alert("This product is currently unavailable.");
      return;
    }

    setCart((previousCart) => {
      const existing = previousCart.find(
        (item) => item._id === medicine._id
      );

      if (existing) {
        if (existing.quantity >= medicine.stock) {
          alert("Maximum available stock reached.");
          return previousCart;
        }

        return previousCart.map((item) =>
          item._id === medicine._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...previousCart, { ...medicine, quantity: 1 }];
    });
  }

  // Remove from cart
  function removeFromCart(id) {
    setCart((previousCart) =>
      previousCart.filter((item) => item._id !== id)
    );
  }

  // Change quantity
  function changeQuantity(id, amount) {
    setCart((previousCart) =>
      previousCart
        .map((item) => {
          if (item._id === id) {
            const newQuantity = item.quantity + amount;

            if (newQuantity > item.stock) {
              alert("Maximum available stock reached.");
              return item;
            }

            return { ...item, quantity: newQuantity };
          }

          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  }

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const totalAmount = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  // Place order
  async function placeOrder(event) {
    event.preventDefault();

    if (!customerName.trim() || !customerPhone.trim()) {
      alert("Please enter your name and phone number.");
      return;
    }

    if (!/^[0-9]{10}$/.test(customerPhone.trim())) {
      alert("Please enter a valid 10-digit phone number.");
      return;
    }

    if (cart.length === 0) {
      alert("Your cart is empty.");
      return;
    }

    setPlacingOrder(true);
    setOrderMessage("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/orders",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            items: cart.map((item) => ({
              medicineId: item._id,
              quantity: item.quantity,
            })),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Order could not be placed.");
      }

      setOrderMessage(
        `Your order was placed successfully! Order ID: ${data.order._id}`
      );

      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setShowCheckout(false);

      await fetchMedicines();
    } catch (err) {
      alert(err.message);
    } finally {
      setPlacingOrder(false);
    }
  }

  // Track order
  async function trackOrder(event) {
    event.preventDefault();

    setTrackingLoading(true);
    setTrackingError("");
    setTrackedOrder(null);

    try {
      const response = await fetch(
        "http://localhost:5000/api/orders/track",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            orderId: trackOrderId.trim(),
            customerPhone: trackPhone.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to find your order.");
      }

      setTrackedOrder(data.order);
    } catch (err) {
      setTrackingError(err.message);
    } finally {
      setTrackingLoading(false);
    }
  }

  // Pharmacist page
  if (page === "pharmacist") {
    return (
      <div>
        <button
          onClick={() => setPage("customer")}
          style={{ margin: "15px", padding: "10px 18px" }}
        >
          ← Back to Customer Website
        </button>

        <Pharmacist />
      </div>
    );
  }

  return (
    <div className="app">

      {/* NAVBAR */}
      <nav className="navbar">
        <h2
          className="logo"
          onClick={() => window.location.hash = "home"}
          style={{ cursor: "pointer" }}
        >
          MediQueue.
        </h2>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#prescription-reader">AI Reader</a>
          <a href="#medicines">Medicines</a>
          <a href="#categories">Categories</a>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            onClick={() => {
              setShowMyOrders(!showMyOrders);
              setTrackedOrder(null);
              setTrackingError("");
            }}
          >
            My Orders
          </button>

          <button onClick={() => setPage("pharmacist")}>
            Pharmacist
          </button>

          <a href="#cart" className="cart-btn">
            My Cart ({cartCount})
          </a>
        </div>
      </nav>

      {/* HERO */}
      <section className="hero" id="home">
        <p className="tagline">YOUR HEALTH, OUR PRIORITY</p>

        <h1>
          Your medicines.
          <br />
          Just a click away.
        </h1>

        <p className="hero-text">
          Browse medicines, place your order and collect
          them once they are ready.
        </p>

        <a href="#medicines" className="shop-btn">
          Explore Medicines →
        </a>
      </section>

      {/* MY ORDERS */}
      {showMyOrders && (
        <section className="my-orders-section">
          <h2>Track Your Order</h2>

          <p>Enter your Order ID and registered phone number.</p>

          <form onSubmit={trackOrder}>
            <label>Order ID</label>

            <input
              type="text"
              placeholder="Enter your Order ID"
              value={trackOrderId}
              onChange={(e) => setTrackOrderId(e.target.value)}
              required
            />

            <label>Phone Number</label>

            <input
              type="tel"
              placeholder="Enter your 10-digit phone number"
              value={trackPhone}
              onChange={(e) => setTrackPhone(e.target.value)}
              maxLength={10}
              required
            />

            <button type="submit" disabled={trackingLoading}>
              {trackingLoading ? "Searching..." : "Track Order"}
            </button>
          </form>

          {trackingError && (
            <p style={{ color: "#ff7777" }}>{trackingError}</p>
          )}

          {trackedOrder && (
            <div className="tracked-order">
              <h3>Order Details</h3>
              <p><strong>Order ID:</strong> {trackedOrder._id}</p>
              <p><strong>Name:</strong> {trackedOrder.customerName}</p>
              <p><strong>Status:</strong> {trackedOrder.status}</p>
              <p><strong>Total:</strong> ₹{trackedOrder.totalAmount}</p>

              <h4>Medicines</h4>

              {trackedOrder.items.map((item, index) => (
                <p key={index}>
                  {item.medicineName} × {item.quantity}
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {/* AI PRESCRIPTION READER */}
      <section className="prescription-section" id="prescription-reader">
        <p className="tagline">MEDIQUEUE AI</p>

        <h2>Can't read your prescription?</h2>

        <p>
          Our experimental AI can help transcribe handwritten
          prescription text for pharmacist review.
        </p>

        <div className="prescription-demo">
          <div className="prescription-icon">✚</div>

          <h3>AI Prescription Reader</h3>

          <p>
            Upload a sample prescription in our AI demonstration.
          </p>

          <a
            href="https://98a3260a503ab800fa.gradio.live"
            target="_blank"
            rel="noopener noreferrer"
            className="prescription-button"
          >
            Open AI Prescription Reader →
          </a>
        </div>

        <p className="prescription-warning">
          Important: This is an experimental demonstration.
          Do not upload real patient prescriptions. AI readings
          are unverified and must never be used to dispense
          medicines without pharmacist verification.
        </p>
      </section>

      {/* CATEGORIES */}
      <section className="categories" id="categories">
        <h2>Browse Categories</h2>

        <div className="category-list">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className="category-card"
              onClick={() => {
                setSelectedCategory(category);
                document.getElementById("medicines")?.scrollIntoView({
                  behavior: "smooth",
                });
              }}
              style={{
                border:
                  selectedCategory === category
                    ? "2px solid #35c6d4"
                    : undefined,
                cursor: "pointer",
              }}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      {/* MEDICINES */}
      <section className="medicines" id="medicines">
        <h2>Available Medicines</h2>

        <p>
          Explore our catalogue of {medicines.length} products.
        </p>

        {/* SEARCH AND FILTERS */}
        <div
          className="medicine-filters"
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            margin: "20px 0",
          }}
        >
          <input
            type="search"
            placeholder="Search medicines..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ flex: "1", minWidth: "200px" }}
          />

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {category === "All" ? "All Categories" : category}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="default">Default Sorting</option>
            <option value="low">Price: Low to High</option>
            <option value="high">Price: High to Low</option>
            <option value="name">Name: A to Z</option>
          </select>

          <button type="button" onClick={clearFilters}>
            Clear Filters
          </button>
        </div>

        <p>
          Showing {filteredMedicines.length} of {medicines.length} products
        </p>

        {loading && <p>Loading medicines...</p>}

        {error && (
          <div>
            <p>{error}</p>
            <button onClick={fetchMedicines}>Try Again</button>
          </div>
        )}

        {!loading && !error && filteredMedicines.length === 0 && (
          <p>No matching medicines found. Try another search.</p>
        )}

        <div className="medicine-list">
          {filteredMedicines.map((medicine) => (
            <div className="medicine-card" key={medicine._id}>
              <div className="medicine-icon">+</div>

              <h3>{medicine.name}</h3>
              <p>{medicine.category}</p>
              <p>{medicine.description}</p>

              <h3>₹{medicine.price}</h3>

              <p>
                {medicine.stock > 0
                  ? `Stock: ${medicine.stock}`
                  : "Out of Stock"}
              </p>

              {medicine.requiresPrescription && (
                <p>Prescription required — pharmacist verification needed</p>
              )}

              <button
                onClick={() => addToCart(medicine)}
                disabled={medicine.stock <= 0 || !medicine.isAvailable}
              >
                {medicine.stock > 0 && medicine.isAvailable
                  ? "Add to Cart"
                  : "Unavailable"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* CART */}
      <section className="cart-section" id="cart">
        <h2>Your Shopping Cart</h2>

        {cart.length === 0 ? (
          <p className="empty-cart">
            Your cart is empty. Add some products!
          </p>
        ) : (
          <>
            <div className="cart-items">
              {cart.map((item) => (
                <div className="cart-item" key={item._id}>
                  <div>
                    <h3>{item.name}</h3>
                    <p>₹{item.price} per unit</p>
                  </div>

                  <div className="quantity-controls">
                    <button onClick={() => changeQuantity(item._id, -1)}>
                      -
                    </button>

                    <span>{item.quantity}</span>

                    <button onClick={() => changeQuantity(item._id, 1)}>
                      +
                    </button>
                  </div>

                  <strong>
                    ₹{item.price * item.quantity}
                  </strong>

                  <button
                    className="remove-btn"
                    onClick={() => removeFromCart(item._id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-total">
              <h3>Total Amount: ₹{totalAmount}</h3>

              <button
                className="checkout-btn"
                onClick={() => setShowCheckout(true)}
              >
                Proceed to Checkout
              </button>
            </div>
          </>
        )}

        {/* CHECKOUT */}
        {showCheckout && (
          <div className="checkout-form">
            <h2>Complete Your Order</h2>

            <form onSubmit={placeOrder}>
              <label>Your Name</label>

              <input
                type="text"
                placeholder="Enter your full name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />

              <label>Phone Number</label>

              <input
                type="tel"
                placeholder="Enter 10-digit phone number"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                maxLength={10}
                required
              />

              <h3>Amount to Pay: ₹{totalAmount}</h3>

              <p>Payment will be made at the pharmacy.</p>

              <button type="submit" disabled={placingOrder}>
                {placingOrder ? "Placing Order..." : "Confirm Order"}
              </button>

              <button
                type="button"
                onClick={() => setShowCheckout(false)}
              >
                Cancel
              </button>
            </form>

            <UpiPayment
              customerName={customerName}
              customerPhone={customerPhone}
              cart={cart}
              onOrderCreated={() => {
                setCart([]);
                fetchMedicines();
              }}
            />
          </div>
        )}

        {orderMessage && (
          <div className="order-success">
            <h3>Order Confirmed!</h3>
            <p>{orderMessage}</p>
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer>
        <h3>MediQueue.</h3>
        <p>Your Pharmacy, Simplified.</p>
        <p>© 2026 MediQueue. All rights reserved.</p>
      </footer>

    </div>
  );
}

export default App;
