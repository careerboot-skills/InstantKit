const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const XLSX = require('xlsx');

const app = express();
app.use(cors());
app.use(express.json());

// ==========================================
// CONFIGURATION (Update MONGO_URI in Render Env)
// ==========================================
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://YOUR_MONGODB_CONNECTION_STRING';
const ADMIN_PIN = process.env.ADMIN_PIN || '900504'; // Default Admin PIN

// ==========================================
// MONGODB CONNECTION & SCHEMAS
// ==========================================
mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ MongoDB Connected Successfully'))
  .catch(err => console.error('❌ MongoDB Connection Error:', err));

const CustomerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  address: { type: String, required: true },
  landmark: { type: String, default: '' },
  city: { type: String, default: 'Lucknow' },
  createdAt: { type: Date, default: Date.now }
});

const OrderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
  customerName: String,
  customerPhone: String,
  customerAddress: String,
  items: [{
    productId: String,
    name: String,
    weight: String,
    price: Number,
    qty: Number
  }],
  totalAmount: Number,
  paymentMethod: String, // 'UPI', 'CARD', 'COD'
  paymentStatus: { type: String, default: 'Pending' },
  orderStatus: { type: String, default: 'New Order' },
  createdAt: { type: Date, default: Date.now }
});

const Customer = mongoose.model('Customer', CustomerSchema);
const Order = mongoose.model('Order', OrderSchema);

// ==========================================
// API ROUTES
// ==========================================

// 1. Customer Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, phone, password, address, landmark } = req.body;
    const existing = await Customer.findOne({ phone });
    if (existing) return res.status(400).json({ error: 'Phone number already registered. Please login.' });

    const customer = await Customer.create({ name, phone, password, address, landmark });
    res.json({ success: true, customer });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

// 2. Customer Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    const customer = await Customer.findOne({ phone, password });
    if (!customer) return res.status(401).json({ error: 'Invalid phone number or password' });
    res.json({ success: true, customer });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Place Order
app.post('/api/orders', async (req, res) => {
  try {
    const { customerId, customerName, customerPhone, customerAddress, items, totalAmount, paymentMethod } = req.body;
    const orderId = 'BCG-' + Math.floor(100000 + Math.random() * 900000);
    const paymentStatus = paymentMethod === 'COD' ? 'Cash on Delivery' : 'Initiated (' + paymentMethod + ')';

    const order = await Order.create({
      orderId,
      customerId,
      customerName,
      customerPhone,
      customerAddress,
      items,
      totalAmount,
      paymentMethod,
      paymentStatus
    });

    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ error: 'Order failed: ' + err.message });
  }
});

// 4. Customer Order History
app.get('/api/orders/customer/:phone', async (req, res) => {
  try {
    const orders = await Order.find({ customerPhone: req.params.phone }).sort({ createdAt: -1 });
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Admin Verification & Dashboard Data
app.post('/api/admin/data', async (req, res) => {
  try {
    const { pin } = req.body;
    if (pin !== ADMIN_PIN) return res.status(403).json({ error: 'Invalid Admin PIN' });

    const customers = await Customer.find().sort({ createdAt: -1 });
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json({ success: true, customers, orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Admin Update Order Status
app.patch('/api/admin/orders/:id', async (req, res) => {
  try {
    const { pin, orderStatus, paymentStatus } = req.body;
    if (pin !== ADMIN_PIN) return res.status(403).json({ error: 'Unauthorized' });

    const updated = await Order.findByIdAndUpdate(
      req.params.id,
      { ...(orderStatus && { orderStatus }), ...(paymentStatus && { paymentStatus }) },
      { new: true }
    );
    res.json({ success: true, order: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Realistic Multi-Sheet Excel Business Analytics Export
app.get('/api/admin/export-excel', async (req, res) => {
  try {
    const { pin } = req.query;
    if (pin !== ADMIN_PIN) return res.status(403).send('Unauthorized');

    const orders = await Order.find().sort({ createdAt: -1 });
    const customers = await Customer.find().sort({ createdAt: -1 });

    // Helper functions for grouping
    const getWeekKey = (d) => {
      const date = new Date(d);
      const onejan = new Date(date.getFullYear(), 0, 1);
      const week = Math.ceil((((date - onejan) / 86400000) + onejan.getDay() + 1) / 7);
      return `${date.getFullYear()}-W${String(week).padStart(2, '0')}`;
    };

    const dailyMap = {}, weeklyMap = {}, monthlyMap = {}, yearlyMap = {};

    const addMetric = (map, key, order) => {
      if (!map[key]) {
        map[key] = { Period: key, Total_Orders: 0, Gross_Revenue_INR: 0, Pack_100g_Sold: 0, Pack_200g_Sold: 0, Online_Payments: 0, COD_Orders: 0 };
      }
      map[key].Total_Orders += 1;
      map[key].Gross_Revenue_INR += order.totalAmount || 0;
      if (order.paymentMethod === 'COD') map[key].COD_Orders += 1;
      else map[key].Online_Payments += 1;

      (order.items || []).forEach(item => {
        if (item.weight === '100g') map[key].Pack_100g_Sold += item.qty;
        if (item.weight === '200g') map[key].Pack_200g_Sold += item.qty;
      });
    };

    orders.forEach(o => {
      const dt = new Date(o.createdAt);
      const dayKey = dt.toISOString().split('T')[0];
      const weekKey = getWeekKey(dt);
      const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const yearKey = `${dt.getFullYear()}`;

      addMetric(dailyMap, dayKey, o);
      addMetric(weeklyMap, weekKey, o);
      addMetric(monthlyMap, monthKey, o);
      addMetric(yearlyMap, yearKey, o);
    });

    const finalizeRows = (map) => Object.values(map).map(r => ({
      ...r,
      Avg_Order_Value_INR: r.Total_Orders ? Math.round(r.Gross_Revenue_INR / r.Total_Orders) : 0
    }));

    // Sheet 1: Executive Summary
    const totalRev = orders.reduce((s, o) => s + (o.totalAmount || 0), 0);
    const summaryData = [
      { Metric: 'Business Name', Value: 'Bina Chilka Garlic - Ready-to-Cook Freshness' },
      { Metric: 'Report Generated On', Value: new Date().toLocaleString('en-IN') },
      { Metric: 'Total Registered Customers', Value: customers.length },
      { Metric: 'Total Orders Received', Value: orders.length },
      { Metric: 'Total Gross Revenue (INR)', Value: totalRev },
      { Metric: 'Average Order Value (INR)', Value: orders.length ? Math.round(totalRev / orders.length) : 0 }
    ];

    // Sheet 6: All Orders Detailed
    const allOrdersData = orders.map(o => ({
      Order_ID: o.orderId,
      Date: new Date(o.createdAt).toLocaleString('en-IN'),
      Customer_Name: o.customerName,
      Phone: o.customerPhone,
      Address: o.customerAddress,
      Items: (o.items || []).map(i => `${i.name} (${i.weight}) x${i.qty}`).join(', '),
      Total_INR: o.totalAmount,
      Payment_Mode: o.paymentMethod,
      Payment_Status: o.paymentStatus,
      Order_Status: o.orderStatus
    }));

    // Sheet 7: Registered Customers
    const customerData = customers.map(c => ({
      Customer_Name: c.name,
      Phone: c.phone,
      Address: c.address,
      Landmark: c.landmark || '-',
      City: c.city,
      Joined_Date: new Date(c.createdAt).toLocaleDateString('en-IN')
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryData), 'Executive_Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(finalizeRows(dailyMap)), 'Day_Wise_Analysis');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(finalizeRows(weeklyMap)), 'Week_Wise_Analysis');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(finalizeRows(monthlyMap)), 'Month_Wise_Analysis');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(finalizeRows(yearlyMap)), 'Year_Wise_Analysis');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allOrdersData), 'All_Orders_Log');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(customerData), 'Registered_Customers');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', `attachment; filename="BinaChilka_Business_Analytics_${Date.now()}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    res.status(500).send('Excel Export Failed: ' + err.message);
  }
});

// ==========================================
// FRONTEND SINGLE-PAGE APPLICATION
// ==========================================
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bina Chilka Garlic | 100% Fresh Hand-Peeled Ready-to-Cook</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Playfair+Display:wght@700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-cream: #FBFDF9;
      --emerald-deep: #0B3B28;
      --emerald-mid: #155E42;
      --leaf-fresh: #22C55E;
      --gold-accent: #D97706;
      --gold-light: #FEF3C7;
      --card-glass: rgba(255, 255, 255, 0.88);
      --text-dark: #112A20;
      --text-muted: #526D62;
      --shadow-premium: 0 20px 40px -15px rgba(11, 59, 40, 0.14);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', sans-serif; }
    body { background: var(--bg-cream); color: var(--text-dark); overflow-x: hidden; }

    /* Premium Floating Animations */
    @keyframes floatSlow {
      0%, 100% { transform: translateY(0px) rotate(0deg); }
      50% { transform: translateY(-14px) rotate(4deg); }
    }
    @keyframes pulseGlow {
      0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.45); }
      50% { box-shadow: 0 0 0 14px rgba(34, 197, 94, 0); }
    }
    @keyframes shimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    @keyframes slideUp {
      from { opacity: 0; transform: translateY(25px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .animate-float { animation: floatSlow 5s ease-in-out infinite; }
    .animate-float-delay { animation: floatSlow 6s ease-in-out 1.5s infinite; }
    .reveal { animation: slideUp 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

    /* Navbar */
    nav {
      position: sticky; top: 0; z-index: 100;
      background: rgba(251, 253, 249, 0.85);
      backdrop-filter: blur(16px);
      border-bottom: 1px solid rgba(11, 59, 40, 0.08);
      padding: 14px 5%;
      display: flex; justify-content: space-between; align-items: center;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 1.25rem; color: var(--emerald-deep); }
    .brand span { color: var(--gold-accent); }
    .nav-actions { display: flex; gap: 10px; align-items: center; }

    .btn {
      border: none; border-radius: 12px; padding: 10px 18px; font-weight: 700; cursor: pointer;
      transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1); display: inline-flex; align-items: center; gap: 8px; font-size: 0.9rem;
    }
    .btn:active { transform: scale(0.96); }
    .btn-primary {
      background: linear-gradient(135deg, var(--emerald-deep), var(--emerald-mid));
      color: #fff; box-shadow: 0 8px 20px rgba(11, 59, 40, 0.22);
    }
    .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 12px 24px rgba(11, 59, 40, 0.3); }
    .btn-gold {
      background: linear-gradient(135deg, #F59E0B, #D97706); color: #fff;
    }
    .btn-outline {
      background: #fff; color: var(--emerald-deep); border: 1.5px solid rgba(11, 59, 40, 0.18);
    }

    /* Hero Section */
    .hero {
      position: relative; padding: 60px 5% 50px;
      background: radial-gradient(circle at top right, #E6F7ED 0%, #FBFDF9 55%, #FEF9EC 100%);
      display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 40px; align-items: center;
      overflow: hidden;
    }
    .badge-fresh {
      display: inline-flex; align-items: center; gap: 8px;
      background: #DCFCE7; color: #166534; padding: 7px 14px; border-radius: 99px;
      font-weight: 700; font-size: 0.8rem; margin-bottom: 18px;
      border: 1px solid rgba(22, 101, 52, 0.15);
    }
    .hero h1 {
      font-family: 'Playfair Display', serif; font-size: clamp(2.2rem, 4.5vw, 3.6rem);
      line-height: 1.12; color: var(--emerald-deep); margin-bottom: 18px;
    }
    .hero p { font-size: 1.05rem; color: var(--text-muted); line-height: 1.65; margin-bottom: 28px; max-width: 540px; }

    .hero-visual {
      position: relative; display: flex; justify-content: center; align-items: center;
    }
    .hero-card {
      background: var(--card-glass); backdrop-filter: blur(20px);
      border: 1px solid rgba(255,255,255,0.9); border-radius: 28px; padding: 30px;
      box-shadow: var(--shadow-premium); text-align: center; width: 100%; max-width: 380px;
    }

    /* Section Containers */
    .section { padding: 55px 5%; max-width: 1200px; margin: 0 auto; }
    .section-header { text-align: center; margin-bottom: 40px; }
    .section-header h2 { font-family: 'Playfair Display', serif; font-size: 2.1rem; color: var(--emerald-deep); }
    .section-header p { color: var(--text-muted); margin-top: 8px; }

    /* Product Cards */
    .products-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 26px; }
    .product-card {
      background: #fff; border-radius: 24px; padding: 26px;
      border: 1px solid rgba(11, 59, 40, 0.08);
      box-shadow: var(--shadow-premium); position: relative; transition: all 0.35s ease;
    }
    .product-card:hover { transform: translateY(-6px); border-color: var(--leaf-fresh); }
    .tag-popular {
      position: absolute; top: 18px; right: 18px;
      background: linear-gradient(90deg, #F59E0B, #D97706); color: #fff;
      font-size: 0.72rem; font-weight: 800; padding: 5px 12px; border-radius: 99px;
    }
    .price-row { display: flex; align-items: baseline; gap: 10px; margin: 16px 0; }
    .price-now { font-size: 1.9rem; font-weight: 800; color: var(--emerald-deep); }
    .price-mrp { text-decoration: line-through; color: #94A3B8; font-size: 1rem; }

    /* Future Ready-to-Use Roadmap */
    .upcoming-strip {
      background: linear-gradient(135deg, #0B3B28, #14533B);
      border-radius: 26px; padding: 36px; color: #fff; margin-top: 40px;
    }
    .upcoming-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-top: 22px; }
    .upcoming-item {
      background: rgba(255,255,255,0.09); border: 1px solid rgba(255,255,255,0.14);
      padding: 16px; border-radius: 16px; text-align: center;
    }

    /* Modals & Drawers */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(11, 59, 40, 0.55); backdrop-filter: blur(6px);
      display: none; justify-content: center; align-items: center; z-index: 999; padding: 16px;
    }
    .modal-backdrop.active { display: flex; }
    .modal-box {
      background: #fff; border-radius: 24px; width: 100%; max-width: 460px; max-height: 90vh;
      overflow-y: auto; padding: 28px; box-shadow: 0 25px 50px rgba(0,0,0,0.25);
      animation: slideUp 0.3s ease;
    }
    .form-group { margin-bottom: 14px; }
    .form-group label { display: block; font-size: 0.84rem; font-weight: 700; margin-bottom: 6px; color: var(--emerald-deep); }
    .form-group input, .form-group textarea, .form-group select {
      width: 100%; padding: 12px 14px; border-radius: 12px; border: 1.5px solid #CBD5E1;
      font-size: 0.95rem; outline: none; transition: border-color 0.2s;
    }
    .form-group input:focus, .form-group textarea:focus { border-color: var(--emerald-mid); }

    /* Payment Options */
    .pay-option {
      border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 13px; margin-bottom: 10px;
      display: flex; align-items: center; gap: 12px; cursor: pointer; transition: 0.2s;
    }
    .pay-option.selected { border-color: var(--emerald-deep); background: #F0FDF4; }

    /* Floating WhatsApp Button */
    .whatsapp-float {
      position: fixed; bottom: 22px; right: 22px; z-index: 900;
      background: #25D366; color: #fff; width: 60px; height: 60px; border-radius: 50%;
      display: flex; justify-content: center; align-items: center; text-decoration: none;
      box-shadow: 0 10px 25px rgba(37, 211, 102, 0.45);
      animation: pulseGlow 2.2s infinite;
    }

    /* Admin Panel Overlay */
    #adminPanel {
      display: none; position: fixed; inset: 0; background: #F1F5F9; z-index: 1200;
      overflow-y: auto; padding: 24px 5%;
    }
    #adminPanel.active { display: block; }
    .stat-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin: 20px 0; }
    .stat-card { background: #fff; padding: 20px; border-radius: 18px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); }
    .data-table-wrap { background: #fff; border-radius: 18px; padding: 18px; overflow-x: auto; margin-bottom: 24px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #E2E8F0; }
    th { background: #F8FAFC; font-weight: 700; color: var(--emerald-deep); }

    @media (max-width: 768px) {
      .hero { grid-template-columns: 1fr; text-align: center; padding-top: 36px; }
      .hero p { margin: 0 auto 24px; }
      .nav-actions .btn span.hide-mobile { display: none; }
    }
  </style>
</head>
<body>

  <!-- NAVBAR -->
  <nav>
    <div class="brand">
      <svg width="32" height="32" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="30" fill="#DCFCE7"/>
        <path d="M32 12C32 12 20 26 20 38C20 45.732 25.3726 52 32 52C38.6274 52 44 45.732 44 38C44 26 32 12 32 12Z" fill="#FEF3C7" stroke="#155E42" stroke-width="3"/>
        <path d="M32 12C29 24 28 38 32 52M32 12C35 24 36 38 32 52" stroke="#D97706" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <div>BinaChilka<span>.fresh</span></div>
    </div>

    <div class="nav-actions">
      <button class="btn btn-outline" id="userBtn" onclick="openAuthModal()">
        👤 <span id="userBtnText">Login / Register</span>
      </button>
      <button class="btn btn-primary" onclick="openCartModal()">
        🛒 <span class="hide-mobile">Cart</span> (<span id="cartCount">0</span>)
      </button>
      <button class="btn btn-outline" onclick="openAdminLogin()" title="Admin Dashboard">⚙️</button>
    </div>
  </nav>

  <!-- HERO SECTION -->
  <section class="hero">
    <div class="reveal">
      <div class="badge-fresh">🌿 100% Hygienic • Zero Peeling Hassle • Farm Fresh</div>
      <h1>Skip the Peeling. Cook with Pure Freshness.</h1>
      <p>
        Hand-selected, hygienically peeled <strong>Bina Chilka Garlic (लहसुन)</strong> delivered fresh to your kitchen. Save 30 minutes every day—ready straight from pack to pan!
      </p>
      <div style="display:flex; gap:12px; flex-wrap:wrap; justify-content: inherit;">
        <a href="#products" class="btn btn-primary" style="padding:14px 26px; font-size:1rem;">Order Fresh Garlic Now →</a>
        <button class="btn btn-outline" onclick="openMyOrders()">📦 Track My Orders</button>
      </div>
    </div>

    <div class="hero-visual">
      <div class="hero-card animate-float">
        <svg width="120" height="120" viewBox="0 0 120 120" fill="none" style="margin:0 auto 12px;">
          <circle cx="60" cy="60" r="54" fill="#ECFDF5"/>
          <path d="M52 28C40 42 32 58 36 74C40 88 55 92 64 84C72 76 70 50 52 28Z" fill="#FFFBEB" stroke="#155E42" stroke-width="3.5"/>
          <path d="M72 34C64 48 62 66 70 80C76 90 88 88 90 76C92 62 84 46 72 34Z" fill="#FEF3C7" stroke="#D97706" stroke-width="3.5"/>
          <path d="M35 30L42 37M85 26L79 33M92 52H84" stroke="#22C55E" stroke-width="3" stroke-linecap="round"/>
        </svg>
        <h3 style="color:var(--emerald-deep); font-size:1.3rem;">100% Ready-to-Use Cloves</h3>
        <p style="font-size:0.88rem; color:var(--text-muted); margin-top:6px;">
          No preservatives • Vacuum-fresh hygiene • Zero kitchen waste
        </p>
        <div style="margin-top:16px; display:flex; justify-content:center; gap:10px;">
          <span style="background:#FEF3C7; color:#92400E; padding:6px 12px; border-radius:10px; font-weight:800; font-size:0.85rem;">100g @ ₹45</span>
          <span style="background:#DCFCE7; color:#166534; padding:6px 12px; border-radius:10px; font-weight:800; font-size:0.85rem;">200g @ ₹80</span>
        </div>
      </div>
    </div>
  </section>

  <!-- PRODUCTS SECTION -->
  <section class="section" id="products">
    <div class="section-header">
      <h2>Freshly Peeled Garlic Packs</h2>
      <p>Choose your daily cooking pack. Hygienically packed on order.</p>
    </div>

    <div class="products-grid">
      <!-- 100g Pack -->
      <div class="product-card reveal">
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="background:#ECFDF5; padding:14px; border-radius:18px;">
            <svg width="44" height="44" viewBox="0 0 64 64" fill="none">
              <path d="M32 10C22 24 18 38 22 48C26 56 38 56 42 48C46 38 42 24 32 10Z" fill="#FFFBEB" stroke="#155E42" stroke-width="3"/>
            </svg>
          </div>
          <div>
            <h3 style="color:var(--emerald-deep); font-size:1.25rem;">Bina Chilka Garlic</h3>
            <span style="color:var(--text-muted); font-weight:600; font-size:0.9rem;">Net Weight: 100g Pouch</span>
          </div>
        </div>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-top:14px; line-height:1.5;">
          Ideal for nuclear families & 3–4 days of fresh tadka, sabzi, and dal preparation.
        </p>
        <div class="price-row">
          <span class="price-now">₹45</span>
          <span class="price-mrp">₹60</span>
          <span style="color:#16A34A; font-weight:700; font-size:0.82rem;">25% OFF</span>
        </div>
        <button class="btn btn-primary" style="width:100%; justify-content:center; padding:13px;" onclick="addToCart('garlic-100', 'Bina Chilka Garlic', '100g', 45)">
          + Add 100g Pack to Cart
        </button>
      </div>

      <!-- 200g Pack -->
      <div class="product-card reveal">
        <div class="tag-popular">BEST VALUE • SAVE ₹10</div>
        <div style="display:flex; align-items:center; gap:14px;">
          <div style="background:#FEF3C7; padding:14px; border-radius:18px;">
            <svg width="44" height="44" viewBox="0 0 64 64" fill="none">
              <path d="M26 12C16 24 14 38 18 48C22 55 32 55 36 48C40 38 36 24 26 12Z" fill="#FFFBEB" stroke="#155E42" stroke-width="3"/>
              <path d="M40 16C33 26 32 38 36 47C40 53 48 52 50 45C52 36 48 25 40 16Z" fill="#FDE68A" stroke="#D97706" stroke-width="3"/>
            </svg>
          </div>
          <div>
            <h3 style="color:var(--emerald-deep); font-size:1.25rem;">Bina Chilka Garlic</h3>
            <span style="color:var(--text-muted); font-weight:600; font-size:0.9rem;">Net Weight: 200g Family Pack</span>
          </div>
        </div>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-top:14px; line-height:1.5;">
          Best for weekly meal prep, ginger-garlic paste, pickles & multi-dish cooking.
        </p>
        <div class="price-row">
          <span class="price-now">₹80</span>
          <span class="price-mrp">₹110</span>
          <span style="color:#16A34A; font-weight:700; font-size:0.82rem;">MOST ORDERED</span>
        </div>
        <button class="btn btn-gold" style="width:100%; justify-content:center; padding:13px;" onclick="addToCart('garlic-200', 'Bina Chilka Garlic', '200g', 80)">
          + Add 200g Pack to Cart
        </button>
      </div>
    </div>

    <!-- Future Ready-To-Use Kitchen Ecosystem -->
    <div class="upcoming-strip reveal">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div>
          <span style="background:rgba(255,255,255,0.16); padding:5px 12px; border-radius:99px; font-size:0.75rem; font-weight:700;">EXPANDING SOON</span>
          <h3 style="font-family:'Playfair Display', serif; font-size:1.6rem; margin-top:8px;">Your Complete Ready-to-Cook Kitchen Partner</h3>
          <p style="opacity:0.85; font-size:0.92rem; margin-top:4px;">Starting with Bina Chilka Garlic—soon launching an entire range of zero-prep essentials:</p>
        </div>
      </div>
      <div class="upcoming-grid">
        <div class="upcoming-item">🧅 <strong>Peeled Shallots & Onions</strong><br><small style="opacity:0.75;">Tear-free ready packs</small></div>
        <div class="upcoming-item">🫚 <strong>Peeled Fresh Ginger</strong><br><small style="opacity:0.75;">Washed & skin-free</small></div>
        <div class="upcoming-item">🫛 <strong>Fresh Shelled Green Peas</strong><br><small style="opacity:0.75;">Zero pod waste</small></div>
        <div class="upcoming-item">🥗 <strong>Chopped Tadka Mix</strong><br><small style="opacity:0.75;">5-min gravy base</small></div>
      </div>
    </div>
  </section>

  <!-- CUSTOMER AUTH MODAL -->
  <div class="modal-backdrop" id="authModal">
    <div class="modal-box">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <h3 id="authTitle" style="color:var(--emerald-deep);">Create Customer Account</h3>
        <button onclick="closeModals()" style="border:none; background:none; font-size:1.4rem; cursor:pointer;">✕</button>
      </div>

      <div id="loggedInProfile" style="display:none;">
        <div style="background:#F0FDF4; padding:16px; border-radius:16px; margin-bottom:16px;">
          <p style="font-weight:800; color:var(--emerald-deep);" id="profName"></p>
          <p style="font-size:0.88rem; color:var(--text-muted);" id="profPhone"></p>
          <p style="font-size:0.88rem; color:var(--text-muted); margin-top:4px;" id="profAddr"></p>
        </div>
        <button class="btn btn-outline" style="width:100%; justify-content:center; color:#DC2626;" onclick="logoutUser()">Logout</button>
      </div>

      <form id="authForm" onsubmit="handleAuthSubmit(event)">
        <div id="registerFields">
          <div class="form-group">
            <label>Full Name *</label>
            <input type="text" id="regName" placeholder="Enter your full name" />
          </div>
          <div class="form-group">
            <label>Delivery Address *</label>
            <textarea id="regAddress" rows="2" placeholder="House/Flat No., Street, Area"></textarea>
          </div>
          <div class="form-group">
            <label>Landmark (Optional)</label>
            <input type="text" id="regLandmark" placeholder="Near temple, park, etc." />
          </div>
        </div>
        <div class="form-group">
          <label>Mobile Number *</label>
          <input type="tel" id="authPhone" required placeholder="10-digit mobile number" />
        </div>
        <div class="form-group">
          <label>Password *</label>
          <input type="password" id="authPass" required placeholder="Create or enter password" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%; justify-content:center; padding:13px;" id="authSubmitBtn">
          Create Account & Continue
        </button>
        <p style="text-align:center; margin-top:14px; font-size:0.86rem; color:var(--text-muted);">
          <span id="authSwitchText">Already have an account?</span>
          <a href="javascript:void(0)" onclick="toggleAuthMode()" style="color:var(--emerald-deep); font-weight:700;" id="authSwitchLink">Login Here</a>
        </p>
      </form>
    </div>
  </div>

  <!-- CART & CHECKOUT MODAL -->
  <div class="modal-backdrop" id="cartModal">
    <div class="modal-box">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <h3 style="color:var(--emerald-deep);">Your Fresh Basket</h3>
        <button onclick="closeModals()" style="border:none; background:none; font-size:1.4rem; cursor:pointer;">✕</button>
      </div>

      <div id="cartItemsList"></div>

      <div id="checkoutSection" style="display:none; margin-top:18px; border-top:1px solid #E2E8F0; padding-top:16px;">
        <div style="display:flex; justify-content:space-between; font-weight:800; font-size:1.15rem; margin-bottom:16px;">
          <span>Total Payable:</span>
          <span style="color:var(--emerald-deep);" id="cartTotal">₹0</span>
        </div>

        <label style="display:block; font-size:0.85rem; font-weight:700; margin-bottom:8px;">Select Payment Method:</label>
        
        <div class="pay-option selected" onclick="selectPayment('UPI', this)">
          <input type="radio" name="payMode" checked />
          <div>
            <strong>Pay via UPI App</strong>
            <div style="font-size:0.78rem; color:var(--text-muted);">Instant redirect to GPay, PhonePe, Paytm or BHIM</div>
          </div>
        </div>

        <div class="pay-option" onclick="selectPayment('CARD', this)">
          <input type="radio" name="payMode" />
          <div>
            <strong>Debit / Credit Card</strong>
            <div style="font-size:0.78rem; color:var(--text-muted);">Visa, Mastercard, RuPay secure checkout</div>
          </div>
        </div>

        <div id="cardFields" style="display:none; background:#F8FAFC; padding:12px; border-radius:12px; margin-bottom:10px;">
          <input type="text" id="cardNum" placeholder="Card Number (16 digits)" maxlength="19" style="width:100%; padding:10px; border-radius:8px; border:1px solid #CBD5E1; margin-bottom:8px;" />
          <div style="display:flex; gap:8px;">
            <input type="text" id="cardExp" placeholder="MM/YY" maxlength="5" style="width:50%; padding:10px; border-radius:8px; border:1px solid #CBD5E1;" />
            <input type="password" id="cardCvv" placeholder="CVV" maxlength="3" style="width:50%; padding:10px; border-radius:8px; border:1px solid #CBD5E1;" />
          </div>
        </div>

        <div class="pay-option" onclick="selectPayment('COD', this)">
          <input type="radio" name="payMode" />
          <div>
            <strong>Cash on Delivery (COD)</strong>
            <div style="font-size:0.78rem; color:var(--text-muted);">Pay cash when fresh garlic arrives at your door</div>
          </div>
        </div>

        <button class="btn btn-primary" style="width:100%; justify-content:center; padding:14px; font-size:1rem; margin-top:10px;" onclick="placeOrder()">
          Confirm & Place Order →
        </button>
      </div>
    </div>
  </div>

  <!-- CUSTOMER ORDERS MODAL -->
  <div class="modal-backdrop" id="ordersModal">
    <div class="modal-box">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
        <h3 style="color:var(--emerald-deep);">My Order History</h3>
        <button onclick="closeModals()" style="border:none; background:none; font-size:1.4rem; cursor:pointer;">✕</button>
      </div>
      <div id="customerOrdersList"></div>
    </div>
  </div>

  <!-- ADMIN DASHBOARD OVERLAY -->
  <div id="adminPanel">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; background:#fff; padding:18px 24px; border-radius:20px; box-shadow:0 4px 15px rgba(0,0,0,0.05);">
      <div>
        <h2 style="color:var(--emerald-deep);">🛡️ BinaChilka Admin Command Center</h2>
        <p style="font-size:0.85rem; color:var(--text-muted);">Live order monitoring with high-frequency audio alerts & Excel analytics</p>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn btn-outline" onclick="testHighFreqAlert()">🔔 Test Alert Sound</button>
        <button class="btn btn-gold" onclick="downloadBusinessExcel()">📊 Export Excel Analytics (Day/Week/Month/Year)</button>
        <button class="btn btn-primary" onclick="closeAdmin()">Exit Admin</button>
      </div>
    </div>

    <div class="stat-cards">
      <div class="stat-card"><small>Total Revenue</small><h2 id="admRev" style="color:var(--emerald-deep);">₹0</h2></div>
      <div class="stat-card"><small>Total Orders</small><h2 id="admOrdCount">0</h2></div>
      <div class="stat-card"><small>Registered Customers</small><h2 id="admCustCount">0</h2></div>
      <div class="stat-card"><small>Live Sound Monitor</small><h2 style="color:#16A34A; font-size:1.1rem; margin-top:6px;">● ACTIVE (5s Poll)</h2></div>
    </div>

    <div class="data-table-wrap">
      <h3 style="margin-bottom:12px; color:var(--emerald-deep);">📦 Live Orders</h3>
      <table>
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer & Phone</th>
            <th>Address</th>
            <th>Items</th>
            <th>Amount</th>
            <th>Payment</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody id="admOrdersTable"></tbody>
      </table>
    </div>

    <div class="data-table-wrap">
      <h3 style="margin-bottom:12px; color:var(--emerald-deep);">👥 Registered Customers (MongoDB Records)</h3>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Contact</th>
            <th>Address</th>
            <th>Landmark</th>
            <th>Joined On</th>
          </tr>
        </thead>
        <tbody id="admCustomersTable"></tbody>
      </table>
    </div>
  </div>

  <!-- FLOATING WHATSAPP BUTTON -->
  <a href="https://wa.me/919005041462?text=Hi%2C%20I%20want%20to%20order%20fresh%20Bina%20Chilka%20Garlic!" target="_blank" class="whatsapp-float" title="Chat on WhatsApp">
    <svg width="32" height="32" viewBox="0 0 32 32" fill="white">
      <path d="M16.004 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.256.59 4.46 1.71 6.404L3.2 28.8l6.564-1.72a12.74 12.74 0 0 0 6.24 1.632h.006c7.058 0 12.796-5.74 12.796-12.8 0-3.42-1.332-6.636-3.75-9.054A12.716 12.716 0 0 0 16.004 3.2zm0 23.36h-.004a10.58 10.58 0 0 1-5.394-1.476l-.386-.23-3.896 1.022 1.04-3.798-.252-.4a10.556 10.556 0 0 1-1.622-5.678c0-5.834 4.748-10.582 10.586-10.582 2.826 0 5.482 1.102 7.48 3.1a10.512 10.512 0 0 1 3.096 7.484c0 5.836-4.748 10.558-10.648 10.558zm5.804-7.926c-.318-.16-1.882-.928-2.174-1.034-.292-.106-.504-.16-.716.16-.212.318-.822 1.034-1.008 1.246-.186.212-.372.238-.69.08-.318-.16-1.344-.496-2.56-1.58-.946-.844-1.584-1.886-1.77-2.204-.186-.318-.02-.49.14-.648.144-.142.318-.372.478-.558.16-.186.212-.318.318-.53.106-.212.054-.398-.026-.558-.08-.16-.716-1.726-.982-2.364-.258-.62-.52-.536-.716-.546l-.61-.01c-.212 0-.558.08-.85.398-.292.318-1.114 1.088-1.114 2.654 0 1.566 1.14 3.078 1.3 3.29.16.212 2.244 3.426 5.436 4.804.76.328 1.352.524 1.814.67.762.242 1.456.208 2.004.126.612-.092 1.882-.77 2.148-1.512.266-.742.266-1.378.186-1.512-.08-.132-.292-.212-.61-.372z"/>
    </svg>
  </a>

  <script>
    // ==========================================
    // STATE MANAGEMENT
    // ==========================================
    let currentUser = JSON.parse(localStorage.getItem('bcg_user') || 'null');
    let cart = JSON.parse(localStorage.getItem('bcg_cart') || '[]');
    let isRegisterMode = true;
    let selectedPayment = 'UPI';
    let adminPin = '';
    let lastKnownOrderCount = null;
    let adminPollInterval = null;

    // Initialize UI
    updateUserUI();
    updateCartUI();

    function updateUserUI() {
      const btnText = document.getElementById('userBtnText');
      if (currentUser) {
        btnText.innerText = currentUser.name.split(' ')[0];
      } else {
        btnText.innerText = 'Login / Register';
      }
    }

    function updateCartUI() {
      const count = cart.reduce((sum, item) => sum + item.qty, 0);
      document.getElementById('cartCount').innerText = count;
      localStorage.setItem('bcg_cart', JSON.stringify(cart));
    }

    // ==========================================
    // CART LOGIC
    // ==========================================
    function addToCart(productId, name, weight, price) {
      const existing = cart.find(i => i.productId === productId);
      if (existing) existing.qty += 1;
      else cart.push({ productId, name, weight, price, qty: 1 });
      updateCartUI();
      openCartModal();
    }

    function changeQty(idx, delta) {
      cart[idx].qty += delta;
      if (cart[idx].qty <= 0) cart.splice(idx, 1);
      updateCartUI();
      renderCartItems();
    }

    function renderCartItems() {
      const list = document.getElementById('cartItemsList');
      const checkoutSec = document.getElementById('checkoutSection');
      if (cart.length === 0) {
        list.innerHTML = '<p style="text-align:center; color:#64748B; padding:24px 0;">Your basket is empty. Add fresh garlic packs!</p>';
        checkoutSec.style.display = 'none';
        return;
      }

      let total = 0;
      list.innerHTML = cart.map((item, idx) => {
        total += item.price * item.qty;
        return \`
          <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid #F1F5F9;">
            <div>
              <strong>\${item.name} (\${item.weight})</strong>
              <div style="font-size:0.84rem; color:#64748B;">₹\${item.price} x \${item.qty}</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button class="btn btn-outline" style="padding:4px 10px;" onclick="changeQty(\${idx}, -1)">-</button>
              <strong>\${item.qty}</strong>
              <button class="btn btn-outline" style="padding:4px 10px;" onclick="changeQty(\${idx}, 1)">+</button>
            </div>
          </div>
        \`;
      }).join('');

      document.getElementById('cartTotal').innerText = '₹' + total;
      checkoutSec.style.display = 'block';
    }

    function selectPayment(mode, el) {
      selectedPayment = mode;
      document.querySelectorAll('.pay-option').forEach(opt => {
        opt.classList.remove('selected');
        opt.querySelector('input').checked = false;
      });
      el.classList.add('selected');
      el.querySelector('input').checked = true;
      document.getElementById('cardFields').style.display = mode === 'CARD' ? 'block' : 'none';
    }

    // ==========================================
    // AUTHENTICATION (REGISTER / LOGIN)
    // ==========================================
    function toggleAuthMode() {
      isRegisterMode = !isRegisterMode;
      document.getElementById('registerFields').style.display = isRegisterMode ? 'block' : 'none';
      document.getElementById('authTitle').innerText = isRegisterMode ? 'Create Customer Account' : 'Customer Login';
      document.getElementById('authSubmitBtn').innerText = isRegisterMode ? 'Create Account & Continue' : 'Login Now';
      document.getElementById('authSwitchText').innerText = isRegisterMode ? 'Already have an account?' : 'New customer?';
      document.getElementById('authSwitchLink').innerText = isRegisterMode ? 'Login Here' : 'Register Here';
    }

    async function handleAuthSubmit(e) {
      e.preventDefault();
      const phone = document.getElementById('authPhone').value.trim();
      const password = document.getElementById('authPass').value.trim();

      if (isRegisterMode) {
        const name = document.getElementById('regName').value.trim();
        const address = document.getElementById('regAddress').value.trim();
        const landmark = document.getElementById('regLandmark').value.trim();
        if (!name || !address) return alert('Please fill your Name and Delivery Address');

        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, phone, password, address, landmark })
        });
        const data = await res.json();
        if (!data.success) return alert(data.error);
        currentUser = data.customer;
      } else {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, password })
        });
        const data = await res.json();
        if (!data.success) return alert(data.error);
        currentUser = data.customer;
      }

      localStorage.setItem('bcg_user', JSON.stringify(currentUser));
      updateUserUI();
      closeModals();
      if (cart.length > 0) openCartModal();
    }

    function logoutUser() {
      currentUser = null;
      localStorage.removeItem('bcg_user');
      updateUserUI();
      closeModals();
    }

    // ==========================================
    // ORDER PLACEMENT & SILENT UPI REDIRECT
    // ==========================================
    async function placeOrder() {
      if (!currentUser) {
        closeModals();
        openAuthModal();
        return alert('Please create an account or login first to place your order!');
      }

      if (selectedPayment === 'CARD') {
        const cNum = document.getElementById('cardNum').value.trim();
        if (cNum.length < 12) return alert('Please enter valid Debit/Credit card details.');
      }

      const totalAmount = cart.reduce((sum, i) => sum + (i.price * i.qty), 0);
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser._id,
          customerName: currentUser.name,
          customerPhone: currentUser.phone,
          customerAddress: currentUser.address + (currentUser.landmark ? ' (' + currentUser.landmark + ')' : ''),
          items: cart,
          totalAmount,
          paymentMethod: selectedPayment
        })
      });

      const data = await res.json();
      if (!data.success) return alert(data.error);

      // Clear cart
      cart = [];
      updateCartUI();
      closeModals();

      // If UPI selected: directly launch customer's installed UPI App without displaying UPI details on UI
      if (selectedPayment === 'UPI') {
        const upiDeepLink = \`upi://pay?pa=9005041462@upi&pn=Suraj%20Tripathi&am=\${totalAmount}&cu=INR&tn=Order%20\${data.order.orderId}\`;
        window.location.href = upiDeepLink;
        setTimeout(() => {
          alert(\`Order \${data.order.orderId} Placed! Complete payment in your UPI app if not redirected automatically.\`);
        }, 1200);
      } else {
        alert(\`🎉 Order Confirmed! Order ID: \${data.order.orderId}. We are packing your fresh Bina Chilka Garlic!\`);
      }
    }

    async function openMyOrders() {
      if (!currentUser) return openAuthModal();
      const res = await fetch('/api/orders/customer/' + currentUser.phone);
      const data = await res.json();
      const box = document.getElementById('customerOrdersList');
      if (!data.orders || data.orders.length === 0) {
        box.innerHTML = '<p style="text-align:center; color:#64748B; padding:20px;">No orders found yet.</p>';
      } else {
        box.innerHTML = data.orders.map(o => \`
          <div style="border:1px solid #E2E8F0; border-radius:14px; padding:14px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between;">
              <strong>\${o.orderId}</strong>
              <span style="background:#DCFCE7; color:#166534; padding:2px 10px; border-radius:99px; font-size:0.78rem; font-weight:700;">\${o.orderStatus}</span>
            </div>
            <div style="font-size:0.85rem; color:#475569; margin:6px 0;">
              \${o.items.map(i => \`\${i.name} (\${i.weight}) x\${i.qty}\`).join(', ')}
            </div>
            <div style="display:flex; justify-content:space-between; font-size:0.85rem; font-weight:700;">
              <span>Total: ₹\${o.totalAmount}</span>
              <span>\${o.paymentMethod}</span>
            </div>
          </div>
        \`).join('');
      }
      document.getElementById('ordersModal').classList.add('active');
    }

    // ==========================================
    // MODAL HELPERS
    // ==========================================
    function openAuthModal() {
      closeModals();
      if (currentUser) {
        document.getElementById('authForm').style.display = 'none';
        document.getElementById('loggedInProfile').style.display = 'block';
        document.getElementById('authTitle').innerText = 'My Profile';
        document.getElementById('profName').innerText = currentUser.name;
        document.getElementById('profPhone').innerText = '📞 ' + currentUser.phone;
        document.getElementById('profAddr').innerText = '📍 ' + currentUser.address;
      } else {
        document.getElementById('authForm').style.display = 'block';
        document.getElementById('loggedInProfile').style.display = 'none';
      }
      document.getElementById('authModal').classList.add('active');
    }

    function openCartModal() {
      closeModals();
      renderCartItems();
      document.getElementById('cartModal').classList.add('active');
    }

    function closeModals() {
      document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('active'));
    }

    // ==========================================
    // ADMIN DASHBOARD & HIGH-FREQUENCY AUDIO ALERT
    // ==========================================
    function testHighFreqAlert() {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const now = ctx.currentTime;
        // High-frequency piercing dual-tone chime (2800Hz -> 3600Hz -> 4200Hz)
        [2800, 3600, 4200, 3600, 4400].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.14);
          gain.gain.setValueAtTime(0.35, now + idx * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.14);
          osc.stop(now + idx * 0.14 + 0.14);
        });
      } catch (e) { console.log('Audio alert blocked until user interaction'); }
    }

    async function openAdminLogin() {
      const pin = prompt('Enter Admin Security PIN (Default: 900504):');
      if (!pin) return;
      adminPin = pin;
      const ok = await fetchAdminData(true);
      if (ok) {
        document.getElementById('adminPanel').classList.add('active');
        adminPollInterval = setInterval(() => fetchAdminData(false), 5000);
      }
    }

    function closeAdmin() {
      document.getElementById('adminPanel').classList.remove('active');
      clearInterval(adminPollInterval);
    }

    async function fetchAdminData(isInitial) {
      const res = await fetch('/api/admin/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: adminPin })
      });
      const data = await res.json();
      if (!data.success) {
        if (isInitial) alert(data.error);
        return false;
      }

      // Trigger high-frequency notification if new order arrived
      if (lastKnownOrderCount !== null && data.orders.length > lastKnownOrderCount) {
        testHighFreqAlert();
      }
      lastKnownOrderCount = data.orders.length;

      const rev = data.orders.reduce((s, o) => s + (o.totalAmount || 0), 0);
      document.getElementById('admRev').innerText = '₹' + rev;
      document.getElementById('admOrdCount').innerText = data.orders.length;
      document.getElementById('admCustCount').innerText = data.customers.length;

      document.getElementById('admOrdersTable').innerHTML = data.orders.map(o => \`
        <tr>
          <td><strong>\${o.orderId}</strong><br><small>\${new Date(o.createdAt).toLocaleString('en-IN')}</small></td>
          <td><strong>\${o.customerName}</strong><br>\${o.customerPhone}</td>
          <td>\${o.customerAddress}</td>
          <td>\${o.items.map(i => \`\${i.weight} x\${i.qty}\`).join(', ')}</td>
          <td><strong>₹\${o.totalAmount}</strong></td>
          <td>\${o.paymentMethod}<br><small>\${o.paymentStatus}</small></td>
          <td>
            <select onchange="updateOrderStatus('\${o._id}', this.value)" style="padding:6px; border-radius:8px;">
              <option \${o.orderStatus==='New Order'?'selected':''}>New Order</option>
              <option \${o.orderStatus==='Packing Fresh'?'selected':''}>Packing Fresh</option>
              <option \${o.orderStatus==='Out for Delivery'?'selected':''}>Out for Delivery</option>
              <option \${o.orderStatus==='Delivered'?'selected':''}>Delivered</option>
            </select>
          </td>
        </tr>
      \`).join('');

      document.getElementById('admCustomersTable').innerHTML = data.customers.map(c => \`
        <tr>
          <td><strong>\${c.name}</strong></td>
          <td>\${c.phone}</td>
          <td>\${c.address}</td>
          <td>\${c.landmark || '-'}</td>
          <td>\${new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
        </tr>
      \`).join('');

      return true;
    }

    async function updateOrderStatus(id, orderStatus) {
      await fetch('/api/admin/orders/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: adminPin, orderStatus })
      });
    }

    function downloadBusinessExcel() {
      window.location.href = '/api/admin/export-excel?pin=' + encodeURIComponent(adminPin);
    }
  </script>
</body>
</html>`);
});

app.listen(PORT, () => console.log(\`🚀 Bina Chilka Garlic Server running on port \${PORT}\`));
