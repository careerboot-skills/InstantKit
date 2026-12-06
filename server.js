const express = require('express');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cafe_ledger';

app.use(express.json());

mongoose.connect(MONGODB_URI)
  .then(function() {
    console.log('Connected to MongoDB');
  })
  .catch(function(err) {
    console.error('MongoDB connection error:', err);
  });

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

function getISTDateString(date) {
  var d = date || new Date();
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(0, 10);
}

app.post('/api/ledger', async function(req, res) {
  try {
    var items = req.body && req.body.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    var totalAmount = 0;
    var totalQty = 0;
    var formattedItems = items.map(function(item) {
      var price = Number(item.price);
      var qty = Number(item.qty);
      var subtotal = price * qty;
      totalAmount += subtotal;
      totalQty += qty;
      return {
        name: String(item.name),
        price: price,
        qty: qty,
        subtotal: subtotal
      };
    });

    var entry = new LedgerEntry({
      items: formattedItems,
      totalAmount: totalAmount,
      totalQty: totalQty,
      dateStr: getISTDateString()
    });

    await entry.save();
    res.status(201).json({ success: true, entry: entry });
  } catch (err) {
    console.error('Save error:', err);
    res.status(500).json({ error: 'Failed to save ledger entry' });
  }
});

app.get('/api/ledger', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) {
      filter.dateStr = String(req.query.date);
    }
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(500);
    res.json({ entries: entries });
  } catch (err) {
    console.error('Fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch ledger' });
  }
});

app.delete('/api/ledger/:id', async function(req, res) {
  try {
    await LedgerEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete error:', err);
    res.status(500).json({ error: 'Failed to delete entry' });
  }
});

app.get('/app.js', function(req, res) {
  res.type('application/javascript');
  res.send(`
var MENU_ITEMS = [
  { id: 'chai-6', name: 'Chai', price: 6 },
  { id: 'chai-10', name: 'Chai', price: 10 },
  { id: 'chai-12', name: 'Chai', price: 12 },
  { id: 'chai-15', name: 'Chai', price: 15 },
  { id: 'chai-18', name: 'Chai', price: 18 },
  { id: 'momo-10', name: 'Momo', price: 10 },
  { id: 'momo-20', name: 'Momo', price: 20 },
  { id: 'momo-30', name: 'Momo', price: 30 },
  { id: 'momo-40', name: 'Momo', price: 40 },
  { id: 'momo-45', name: 'Momo', price: 45 },
  { id: 'momo-50', name: 'Momo', price: 50 },
  { id: 'cookie-5', name: 'Cookie', price: 5 },
  { id: 'bun-30', name: 'Bun', price: 30 },
  { id: 'cigarette-10', name: 'Cigarette', price: 10 },
  { id: 'cigarette-15', name: 'Cigarette', price: 15 }
];

var STORAGE_KEY = 'cafe_ledger_backup_v1';
var cart = {};

function getTodayIST() {
  var now = new Date();
  var ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
}

function getLocalEntries() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalEntry(items) {
  var entries = getLocalEntries();
  var totalAmount = 0;
  var totalQty = 0;
  var formattedItems = items.map(function(item) {
    var price = Number(item.price);
    var qty = Number(item.qty);
    var subtotal = price * qty;
    totalAmount += subtotal;
    totalQty += qty;
    return {
      name: String(item.name),
      price: price,
      qty: qty,
      subtotal: subtotal
    };
  });

  var newEntry = {
    _id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    items: formattedItems,
    totalAmount: totalAmount,
    totalQty: totalQty,
    dateStr: getTodayIST(),
    createdAt: new Date().toISOString()
  };

  entries.unshift(newEntry);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (e) {}
  return newEntry;
}

function deleteLocalEntry(id) {
  var entries = getLocalEntries().filter(function(e) { return e._id !== id; });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (e) {}
}

function renderMenu() {
  var menuGrid = document.getElementById('menu-grid');
  if (!menuGrid) return;
  menuGrid.innerHTML = '';

  MENU_ITEMS.forEach(function(item) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-btn';
    btn.innerHTML = '<span class="item-name">' + item.name + '</span><span class="item-price">₹' + item.price + '</span>';
    btn.addEventListener('click', function() {
      addToCart(item);
    });
    menuGrid.appendChild(btn);
  });
}

function addToCart(item) {
  if (cart[item.id]) {
    cart[item.id].qty += 1;
  } else {
    cart[item.id] = {
      id: item.id,
      name: item.name,
      price: item.price,
      qty: 1
    };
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
  var saveBtn = document.getElementById('save-btn');
  var keys = Object.keys(cart);

  if (keys.length === 0) {
    container.innerHTML = '<div class="cart-empty">Tap any item to add</div>';
    document.getElementById('cart-qty').textContent = '0';
    document.getElementById('cart-total').textContent = '0';
    saveBtn.disabled = true;
    return;
  }

  var totalQty = 0;
  var totalAmount = 0;
  var html = '';

  keys.forEach(function(k) {
    var item = cart[k];
    var sub = item.price * item.qty;
    totalQty += item.qty;
    totalAmount += sub;

    html += '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + item.name + ' ₹' + item.price + '</span>' +
        '<span class="cart-row-sub">Subtotal: ₹' + sub + '</span>' +
      '</div>' +
      '<div class="qty-controls">' +
        '<button type="button" class="qty-btn" data-action="dec" data-id="' + item.id + '">-</button>' +
        '<span class="qty-val">' + item.qty + '</span>' +
        '<button type="button" class="qty-btn" data-action="inc" data-id="' + item.id + '">+</button>' +
      '</div>' +
    '</div>';
  });

  container.innerHTML = html;
  document.getElementById('cart-qty').textContent = String(totalQty);
  document.getElementById('cart-total').textContent = String(totalAmount);
  saveBtn.disabled = false;
}

function saveToLedger() {
  var keys = Object.keys(cart);
  if (keys.length === 0) return;

  var items = keys.map(function(k) { return cart[k]; });
  var saveBtn = document.getElementById('save-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';

  fetch('/api/ledger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items })
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Server save failed');
    return res.json();
  })
  .then(function() {
    clearCart();
    showToast('Saved to Ledger!');
  })
  .catch(function() {
    saveLocalEntry(items);
    clearCart();
    showToast('Saved locally (DB offline)');
  })
  .finally(function() {
    saveBtn.textContent = 'Save to Ledger';
    saveBtn.disabled = Object.keys(cart).length === 0;
  });
}

function switchTab(tab) {
  var posBtn = document.getElementById('tab-pos');
  var ledgerBtn = document.getElementById('tab-ledger');
  var posView = document.getElementById('pos-view');
  var ledgerView = document.getElementById('ledger-view');

  if (tab === 'pos') {
    posBtn.classList.add('active');
    ledgerBtn.classList.remove('active');
    posView.classList.add('active');
    ledgerView.classList.remove('active');
  } else {
    ledgerBtn.classList.add('active');
    posBtn.classList.remove('active');
    ledgerView.classList.add('active');
    posView.classList.remove('active');
    loadLedger();
  }
}

function resetDateFilter() {
  document.getElementById('filter-date').value = '';
  loadLedger();
}

function renderLedgerRows(entries) {
  var totalRevenue = 0;
  var totalQty = 0;
  var tbody = document.getElementById('ledger-body');

  if (!entries || entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:24px;">No entries found for this date.</td></tr>';
  } else {
    tbody.innerHTML = entries.map(function(entry) {
      totalRevenue += Number(entry.totalAmount || 0);
      totalQty += Number(entry.totalQty || 0);

      var timeStr = new Date(entry.createdAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });

      var pills = (entry.items || []).map(function(i) {
        return '<span class="pill">' + i.name + ' ₹' + i.price + ' × ' + i.qty + ' = ₹' + i.subtotal + '</span>';
      }).join('');

      return '<tr>' +
        '<td style="white-space:nowrap;">' + timeStr + '</td>' +
        '<td><div class="item-pills">' + pills + '</div></td>' +
        '<td><strong>' + entry.totalQty + '</strong></td>' +
        '<td style="color:#f59e0b;font-weight:700;">₹' + entry.totalAmount + '</td>' +
        '<td><button type="button" class="del-btn" data-id="' + entry._id + '">Delete</button></td>' +
      '</tr>';
    }).join('');
  }

  document.getElementById('stat-entries').textContent = String(entries ? entries.length : 0);
  document.getElementById('stat-qty').textContent = String(totalQty);
  document.getElementById('stat-revenue').textContent = String(totalRevenue);
}

function loadLedger() {
  var dateVal = document.getElementById('filter-date').value;
  var url = dateVal ? '/api/ledger?date=' + encodeURIComponent(dateVal) : '/api/ledger';

  var localEntries = getLocalEntries().filter(function(e) {
    return !dateVal || e.dateStr === dateVal;
  });

  fetch(url)
    .then(function(res) {
      if (!res.ok) throw new Error('Fetch failed');
      return res.json();
    })
    .then(function(data) {
      var serverEntries = data.entries || [];
      var combined = serverEntries.concat(localEntries);
      combined.sort(function(a, b) {
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
      renderLedgerRows(combined);
    })
    .catch(function() {
      renderLedgerRows(localEntries);
    });
}

function showToast(msg) {
  var toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(function() {
    toast.classList.remove('show');
  }, 2000);
}

document.addEventListener('DOMContentLoaded', function() {
  document.getElementById('filter-date').value = getTodayIST();
  renderMenu();
  renderCart();

  document.getElementById('tab-pos').addEventListener('click', function() { switchTab('pos'); });
  document.getElementById('tab-ledger').addEventListener('click', function() { switchTab('ledger'); });
  document.getElementById('clear-btn').addEventListener('click', clearCart);
  document.getElementById('save-btn').addEventListener('click', saveToLedger);
  document.getElementById('filter-date').addEventListener('change', loadLedger);
  document.getElementById('reset-date-btn').addEventListener('click', resetDateFilter);

  document.getElementById('cart-items').addEventListener('click', function(e) {
    var btn = e.target.closest('.qty-btn');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    var delta = btn.getAttribute('data-action') === 'inc' ? 1 : -1;
    updateQty(id, delta);
  });

  document.getElementById('ledger-body').addEventListener('click', function(e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    if (!confirm('Delete this ledger entry?')) return;

    if (String(id).indexOf('local_') === 0) {
      deleteLocalEntry(id);
      loadLedger();
      return;
    }

    fetch('/api/ledger/' + id, { method: 'DELETE' }).then(function() {
      loadLedger();
    });
  });
});
  `);
});

app.get('/', function(req, res) {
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
      margin-bottom: 16px;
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
      <button type="button" id="tab-pos" class="tab-btn active">POS</button>
      <button type="button" id="tab-ledger" class="tab-btn">Ledger</button>
    </div>
  </header>

  <main>
    <section id="pos-view" class="view active">
      <div class="pos-layout">
        <div class="menu-grid" id="menu-grid"></div>

        <div class="cart-panel">
          <div class="cart-header">
            <h2>Current Cart</h2>
            <button type="button" id="clear-btn" class="clear-btn">Clear</button>
          </div>
          <div class="cart-items" id="cart-items">
            <div class="cart-empty">Tap any item to add</div>
          </div>
          <div class="cart-summary">
            <span>Total (<span id="cart-qty">0</span>)</span>
            <span>₹<span id="cart-total">0</span></span>
          </div>
          <button type="button" class="save-btn" id="save-btn" disabled>Save to Ledger</button>
        </div>
      </div>
    </section>

    <section id="ledger-view" class="view">
      <div class="ledger-controls">
        <div class="date-filter">
          <label for="filter-date" style="font-size:0.9rem;color:var(--text-muted);">Date:</label>
          <input type="date" id="filter-date" />
          <button type="button" id="reset-date-btn" class="tab-btn" style="background:var(--surface-light);color:var(--text);">All</button>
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
            <tr><td colspan="5" style="text-align:center;color:#94a3b8;">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>

  <div class="toast" id="toast">Saved to Ledger!</div>

  <script src="/app.js"></script>
</body>
</html>`);
});

app.listen(PORT, function() {
  console.log('Server running on port ' + PORT);
});
