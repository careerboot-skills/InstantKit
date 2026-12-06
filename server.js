const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cafe_ledger';

app.use(express.json());

// MongoDB Connection
mongoose.connect(MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Ledger Schema
const ledgerEntrySchema = new mongoose.Schema({
  items: [
    {
      name: { type: String, required: true },
      price: { type: Number, required: true },
      qty: { type: Number, required: true },
      subtotal: { type: Number, required: true }
    }
  ],
  totalAmount: { type: Number, required: true },
  totalQty: { type: Number, required: true },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema);

function getISTDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

// Save Cart to Ledger
app.post('/api/ledger', async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    let totalAmount = 0;
    let totalQty = 0;
    const formattedItems = items.map(item => {
      const subtotal = Number(item.price) * Number(item.qty);
      totalAmount += subtotal;
      totalQty += Number(item.qty);
      return {
        name: String(item.name),
        price: Number(item.price),
        qty: Number(item.qty),
        subtotal
      };
    });

    const entry = new LedgerEntry({
      items: formattedItems,
      totalAmount,
      totalQty,
      dateStr: getISTDateString()
    });

    await entry.save();
    res.status(201).json({ success: true, entry });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save ledger entry' });
  }
});

// Get Ledger Entries
app.get('/api/ledger', async (req, res) => {
  try {
    const filter = {};
    if (req.query.date) {
      filter.dateStr = req.query.date;
    }
    const entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(500);
    res.json({ entries });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch ledger' });
  }
});

// Delete Entry
app.delete('/api/ledger/:id', async (req, res) => {
  try {
    await LedgerEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete entry' });
  }
});

// Serve Frontend
app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Daily Sales Ledger</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --surface-light: #334155;
      --border: rgba(255, 255, 255, 0.1);
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --accent: #f59e0b;
      --success: #10b981;
      --danger: #ef4444;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-tap-highlight-color: transparent;
    }

    body {
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }

    header {
      background: rgba(30, 41, 59, 0.92);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
      padding: 12px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      position: sticky;
      top: 0;
      z-index: 50;
    }

    .brand {
      font-size: 1.1rem;
      font-weight: 700;
      color: var(--accent);
    }

    .tabs {
      display: flex;
      gap: 6px;
      background: var(--bg);
      padding: 4px;
      border-radius: 10px;
      border: 1px solid var(--border);
    }

    .tab-btn {
      background: transparent;
      color: var(--text-muted);
      border: none;
      padding: 8px 14px;
      border-radius: 7px;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
    }

    .tab-btn.active {
      background: var(--accent);
      color: #000;
    }

    main {
      flex: 1;
      padding: 16px;
      max-width: 1100px;
      width: 100%;
      margin: 0 auto;
    }

    .view {
      display: none;
    }

    .view.active {
      display: block;
    }

    .pos-layout {
      display: grid;
      grid-template-columns: 1fr 360px;
      gap: 20px;
      align-items: start;
    }

    @media (max-width: 820px) {
      .pos-layout {
        grid-template-columns: 1fr;
      }
    }

    .menu-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: 12px;
    }

    .item-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 12px;
      color: var(--text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      user-select: none;
    }

    .item-btn:active {
      transform: scale(0.96);
      background: var(--surface-light);
    }

    .item-name {
      font-size: 1.05rem;
      font-weight: 600;
    }

    .item-price {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--accent);
    }

    .cart-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
      position: sticky;
      top: 76px;
    }

    .cart-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 12px;
    }

    .cart-header h2 {
      font-size: 1.1rem;
    }

    .clear-btn {
      background: transparent;
      border: 1px solid var(--danger);
      color: var(--danger);
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 0.8rem;
      cursor: pointer;
    }

    .cart-items {
      max-height: 320px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-bottom: 16px;
    }

    .cart-empty {
      text-align: center;
      color: var(--text-muted);
      padding: 24px 0;
      font-size: 0.95rem;
    }

    .cart-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--bg);
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }

    .cart-row-info {
      display: flex;
      flex-direction: column;
    }

    .cart-row-title {
      font-weight: 600;
      font-size: 0.95rem;
    }

    .cart-row-sub {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .qty-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .qty-btn {
      width: 28px;
      height: 28px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--surface-light);
      color: var(--text);
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .qty-val {
      min-width: 20px;
      text-align: center;
      font-weight: 600;
    }

    .cart-summary {
      border-top: 1px solid var(--border);
      padding-top: 12px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      font-size: 1.15rem;
      font-weight: 700;
    }

    .save-btn {
      width: 100%;
      background: var(--success);
      color: #000;
      border: none;
      padding: 14px;
      border-radius: 10px;
      font-size: 1rem;
      font-weight: 700;
      cursor: pointer;
    }

    .save-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .ledger-controls {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      background: var(--surface);
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
    }

    .date-filter {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    input[type="date"] {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 0.9rem;
    }

    .ledger-stats {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }

    .stat-box {
      background: var(--bg);
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }

    .stat-label {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
    }

    .stat-value {
      font-size: 1.1rem;
      font-weight: 700;
      color: var(--accent);
    }

    .ledger-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 580px;
    }

    th, td {
      padding: 12px 14px;
      text-align: left;
      border-bottom: 1px solid var(--border);
      font-size: 0.9rem;
    }

    th {
      background: rgba(15, 23, 42, 0.6);
      color: var(--text-muted);
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.75rem;
    }

    tr:last-child td {
      border-bottom: none;
    }

    .item-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .pill {
      background: var(--bg);
      border: 1px solid var(--border);
      padding: 3px 8px;
      border-radius: 6px;
      font-size: 0.8rem;
    }

    .del-btn {
      background: transparent;
      border: none;
      color: var(--danger);
      cursor: pointer;
      font-size: 0.85rem;
      padding: 4px 8px;
    }

    .toast {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: var(--success);
      color: #000;
      padding: 10px 20px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.9rem;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.25s;
      z-index: 100;
    }

    .toast.show {
      opacity: 1;
    }
  </style>
</head>
<body>

  <header>
    <div class="brand">Daily Sales Ledger</div>
    <div class="tabs">
      <button class="tab-btn active" onclick="switchTab('pos')">POS</button>
      <button class="tab-btn" onclick="switchTab('ledger')">Ledger</button>
    </div>
  </header>

  <main>
    <section id="pos-view" class="view active">
      <div class="pos-layout">
        <div class="menu-grid" id="menu-grid"></div>

        <div class="cart-panel">
          <div class="cart-header">
            <h2>Current Cart</h2>
            <button class="clear-btn" onclick="clearCart()">Clear</button>
          </div>
          <div class="cart-items" id="cart-items">
            <div class="cart-empty">Tap any item to add</div>
          </div>
          <div class="cart-summary">
            <span>Total (<span id="cart-qty">0</span>)</span>
            <span>₹<span id="cart-total">0</span></span>
          </div>
          <button class="save-btn" id="save-btn" onclick="saveToLedger()" disabled>Save to Ledger</button>
        </div>
      </div>
    </section>

    <section id="ledger-view" class="view">
      <div class="ledger-controls">
        <div class="date-filter">
          <label for="filter-date" style="font-size:0.9rem;color:var(--text-muted);">Date:</label>
          <input type="date" id="filter-date" onchange="loadLedger()" />
          <button class="tab-btn" style="background:var(--surface-light);color:var(--text);" onclick="resetDateFilter()">All</button>
        </div>
        <div class="ledger-stats">
          <div class="stat-box">
            <div class="stat-label">Entries</div>
            <div class="stat-value" id="stat-entries">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Items Sold</div>
            <div class="stat-value" id="stat-qty">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Revenue</div>
            <div class="stat-value">₹<span id="stat-revenue">0</span></div>
          </div>
        </div>
      </div>

      <div class="ledger-card">
        <table>
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Sold Items</th>
              <th>Qty</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="ledger-body">
            <tr><td colspan="5" style="text-align:center;color:var(--text-muted);">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>

  <div class="toast" id="toast">Saved to Ledger!</div>

  <script>
    var MENU_ITEMS = [
      { id: 'chai-12', name: 'Chai', price: 12 },
      { id: 'chai-5', name: 'Chai', price: 5 },
      { id: 'chai-15', name: 'Chai', price: 15 },
      { id: 'chai-18', name: 'Chai', price: 18 },
      { id: 'momo-30', name: 'Momo', price: 30 },
      { id: 'momo-45', name: 'Momo', price: 45 },
      { id: 'momo-40', name: 'Momo', price: 40 },
      { id: 'momo-50', name: 'Momo', price: 50 },
      { id: 'cookie-5', name: 'Cookie', price: 5 },
      { id: 'bun-30', name: 'Bun', price: 30 }
    ];

    var cart = {};

    var menuGrid = document.getElementById('menu-grid');
    MENU_ITEMS.forEach(function(item) {
      var btn = document.createElement('button');
      btn.className = 'item-btn';
      btn.innerHTML = '<span class="item-name">' + item.name + '</span><span class="item-price">₹' + item.price + '</span>';
      btn.onclick = function() { addToCart(item); };
      menuGrid.appendChild(btn);
    });

    function addToCart(item) {
      if (cart[item.id]) {
        cart[item.id].qty += 1;
      } else {
        cart[item.id] = { id: item.id, name: item.name, price: item.price, qty: 1 };
      }
      renderCart();
    }

    function updateQty(id, delta) {
      if (!cart[id]) return;
      cart[id].qty += delta;
      if (cart[id].qty <= 0) {
        delete cart[id];
      }
      renderCart();
    }

    function clearCart() {
      cart = {};
      renderCart();
    }

    function renderCart() {
      var container = document.getElementById('cart-items');
      var entries = Object.keys(cart).map(function(k) { return cart[k]; });
      var saveBtn = document.getElementById('save-btn');

      if (entries.length === 0) {
        container.innerHTML = '<div class="cart-empty">Tap any item to add</div>';
        document.getElementById('cart-qty').textContent = '0';
        document.getElementById('cart-total').textContent = '0';
        saveBtn.disabled = true;
        return;
      }

      var totalQty = 0;
      var totalAmount = 0;

      container.innerHTML = entries.map(function(item) {
        var sub = item.price * item.qty;
        totalQty += item.qty;
        totalAmount += sub;
        return (
          '<div class="cart-row">' +
            '<div class="cart-row-info">' +
              '<span class="cart-row-title">' + item.name + ' ₹' + item.price + '</span>' +
              '<span class="cart-row-sub">Subtotal: ₹' + sub + '</span>' +
            '</div>' +
            '<div class="qty-controls">' +
              '<button class="qty-btn" onclick="updateQty(\'' + item.id + '\', -1)">-</button>' +
              '<span class="qty-val">' + item.qty + '</span>' +
              '<button class="qty-btn" onclick="updateQty(\'' + item.id + '\', 1)">+</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      document.getElementById('cart-qty').textContent = totalQty;
      document.getElementById('cart-total').textContent = totalAmount;
      saveBtn.disabled = false;
    }

    function saveToLedger() {
      var items = Object.keys(cart).map(function(k) { return cart[k]; });
      if (items.length === 0) return;

      var saveBtn = document.getElementById('save-btn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      fetch('/api/ledger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items })
      })
      .then(function(res) {
        if (!res.ok) throw new Error('Save failed');
        return res.json();
      })
      .then(function() {
        clearCart();
        showToast('Saved to Ledger!');
      })
      .catch(function() {
        alert('Error saving to ledger. Please check connection.');
      })
      .finally(function() {
        saveBtn.textContent = 'Save to Ledger';
        saveBtn.disabled = Object.keys(cart).length === 0;
      });
    }

    function switchTab(tab) {
      var tabBtns = document.querySelectorAll('.tab-btn');
      tabBtns[0].classList.remove('active');
      tabBtns[1].classList.remove('active');
      document.getElementById('pos-view').classList.remove('active');
      document.getElementById('ledger-view').classList.remove('active');

      if (tab === 'pos') {
        tabBtns[0].classList.add('active');
        document.getElementById('pos-view').classList.add('active');
      } else {
        tabBtns[1].classList.add('active');
        document.getElementById('ledger-view').classList.add('active');
        loadLedger();
      }
    }

    var todayIST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    document.getElementById('filter-date').value = todayIST;

    function resetDateFilter() {
      document.getElementById('filter-date').value = '';
      loadLedger();
    }

    function loadLedger() {
      var dateVal = document.getElementById('filter-date').value;
      var url = dateVal ? '/api/ledger?date=' + encodeURIComponent(dateVal) : '/api/ledger';

      fetch(url)
        .then(function(res) { return res.json(); })
        .then(function(data) {
          var entries = data.entries || [];
          var totalRevenue = 0;
          var totalQty = 0;
          var tbody = document.getElementById('ledger-body');

          if (entries.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No entries found for this date.</td></tr>';
          } else {
            tbody.innerHTML = entries.map(function(entry) {
              totalRevenue += entry.totalAmount;
              totalQty += entry.totalQty;

              var timeStr = new Date(entry.createdAt).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
              });

              var pills = entry.items.map(function(i) {
                return '<span class="pill">' + i.name + ' ₹' + i.price + ' × ' + i.qty + ' = ₹' + i.subtotal + '</span>';
              }).join('');

              return (
                '<tr>' +
                  '<td style="white-space:nowrap;">' + timeStr + '</td>' +
                  '<td><div class="item-pills">' + pills + '</div></td>' +
                  '<td><strong>' + entry.totalQty + '</strong></td>' +
                  '<td style="color:var(--accent);font-weight:700;">₹' + entry.totalAmount + '</td>' +
                  '<td><button class="del-btn" onclick="deleteEntry(\'' + entry._id + '\')">Delete</button></td>' +
                '</tr>'
              );
            }).join('');
          }

          document.getElementById('stat-entries').textContent = entries.length;
          document.getElementById('stat-qty').textContent = totalQty;
          document.getElementById('stat-revenue').textContent = totalRevenue;
        })
        .catch(function(err) {
          console.error(err);
        });
    }

    function deleteEntry(id) {
      if (!confirm('Delete this ledger entry?')) return;
      fetch('/api/ledger/' + id, { method: 'DELETE' })
        .then(function() { loadLedger(); });
    }

    function showToast(msg) {
      var toast = document.getElementById('toast');
      toast.textContent = msg;
      toast.classList.add('show');
      setTimeout(function() { toast.classList.remove('show'); }, 2000);
    }
  </script>
</body>
</html>`);
});

app.listen(PORT, function() {
  console.log('Server running on port ' + PORT);
});
