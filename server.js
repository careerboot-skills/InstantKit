<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Daily Sales Ledger — Offline Fire POS</title>
  <style>
    :root {
      --bg: #090c14;
      --surface: #141b2d;
      --surface-2: #1f2942;
      --border: rgba(255, 255, 255, 0.12);
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #f59e0b;
      --fire: #ff5500;
      --fire-2: #ffcc00;
      --success: #10b981;
      --danger: #ef4444;
      --sky: #38bdf8;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-tap-highlight-color: transparent; }
    body { background: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; overflow-x: hidden; }

    /* Heavy screen shake on save */
    @keyframes heavyShake {
      0% { transform: translate(0, 0) rotate(0deg); }
      12% { transform: translate(-12px, 8px) rotate(-1.2deg); }
      24% { transform: translate(12px, -9px) rotate(1.2deg); }
      36% { transform: translate(-10px, -6px) rotate(-0.8deg); }
      48% { transform: translate(9px, 7px) rotate(0.8deg); }
      65% { transform: translate(-5px, 3px) rotate(-0.3deg); }
      82% { transform: translate(4px, -2px) rotate(0.2deg); }
      100% { transform: translate(0, 0) rotate(0deg); }
    }
    body.fire-shake { animation: heavyShake 0.55s cubic-bezier(.36,.07,.19,.97) both; }

    /* Fullscreen Fire Overlay */
    #fire-canvas {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 999;
      opacity: 0;
      transition: opacity 0.12s ease-out;
    }
    #fire-canvas.active { opacity: 1; }

    #fire-flash {
      position: fixed;
      inset: 0;
      background: radial-gradient(circle at center, rgba(255, 220, 90, 0.78) 0%, rgba(255, 77, 0, 0.5) 48%, rgba(120, 10, 0, 0.18) 100%);
      pointer-events: none;
      z-index: 998;
      opacity: 0;
      transition: opacity 0.35s ease-out;
    }
    #fire-flash.blast { opacity: 1; transition: none; }

    #fire-banner {
      position: fixed;
      top: 24%;
      left: 50%;
      transform: translate(-50%, -50%) scale(0.5);
      z-index: 1000;
      pointer-events: none;
      font-size: clamp(1.8rem, 7vw, 3.6rem);
      font-weight: 900;
      letter-spacing: 0.04em;
      color: #fff7ed;
      text-shadow: 0 0 18px #ff5500, 0 0 42px #ff0000, 0 4px 0 #7c2d12;
      opacity: 0;
      white-space: nowrap;
      transition: transform 0.22s cubic-bezier(0.18, 0.89, 0.32, 1.28), opacity 0.25s ease;
    }
    #fire-banner.show { opacity: 1; transform: translate(-50%, -50%) scale(1.06); }

    header {
      background: rgba(20, 27, 45, 0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      position: sticky;
      top: 0;
      z-index: 50;
    }
    .brand { font-weight: 800; font-size: 1.05rem; color: var(--accent); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .sound-toggle {
      background: var(--surface-2);
      color: var(--fire-2);
      border: 1px solid rgba(255, 140, 0, 0.5);
      padding: 6px 10px;
      border-radius: 8px;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }
    .tabs { display: flex; gap: 4px; background: var(--bg); padding: 4px; border-radius: 10px; border: 1px solid var(--border); flex-wrap: wrap; }
    .tab-btn { background: transparent; color: var(--muted); border: none; padding: 7px 11px; border-radius: 7px; font-weight: 700; font-size: 0.82rem; cursor: pointer; }
    .tab-btn.active { background: linear-gradient(135deg, #ff6a00, #f59e0b); color: #000; }

    main { flex: 1; padding: 14px; max-width: 1140px; width: 100%; margin: 0 auto; }
    .view { display: none; }
    .view.active { display: block; }

    .pos-layout { display: grid; grid-template-columns: 1fr 350px; gap: 16px; align-items: start; }
    @media (max-width: 840px) { .pos-layout { grid-template-columns: 1fr; } }

    .menu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 10px; }
    .item-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 13px 8px;
      color: var(--text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      transition: transform 0.08s ease, border-color 0.12s ease;
    }
    .item-btn:active { transform: scale(0.94); border-color: var(--fire); background: var(--surface-2); }
    .item-name { font-size: 0.92rem; font-weight: 700; text-align: center; }
    .item-price { font-size: 1.05rem; font-weight: 800; color: var(--accent); }
    .item-stock { font-size: 0.7rem; font-weight: 700; color: var(--success); }
    .item-stock.low { color: var(--accent); }
    .item-stock.out { color: var(--danger); }

    .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 14px; margin-bottom: 14px; }
    .cart-panel { position: sticky; top: 70px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid var(--border); margin-bottom: 10px; }
    .panel-head h2 { font-size: 1.05rem; color: var(--accent); }

    .cart-items { max-height: 310px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
    .cart-empty { text-align: center; color: var(--muted); padding: 22px 0; font-size: 0.9rem; }
    .cart-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; background: var(--bg); padding: 8px 10px; border-radius: 9px; border: 1px solid var(--border); }
    .cart-title { font-weight: 700; font-size: 0.88rem; }
    .cart-sub { font-size: 0.76rem; color: var(--muted); }
    .qty-box { display: flex; align-items: center; gap: 5px; }
    .qty-btn, .md-btn { border: 1px solid var(--border); background: var(--surface-2); color: var(--text); border-radius: 6px; font-weight: 700; cursor: pointer; }
    .qty-btn { width: 28px; height: 28px; }
    .md-btn { padding: 5px 7px; font-size: 0.72rem; color: var(--accent); border-color: rgba(245,158,11,0.45); }
    .md-btn.has-md { background: var(--accent); color: #000; }

    .cart-total { display: flex; justify-content: space-between; font-size: 1.15rem; font-weight: 800; padding-top: 10px; border-top: 1px solid var(--border); margin-bottom: 12px; }
    .pay-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
    .btn-cash { background: linear-gradient(135deg, #059669, #10b981); color: #000; border: none; padding: 13px; border-radius: 10px; font-weight: 900; font-size: 0.95rem; cursor: pointer; }
    .btn-online { background: linear-gradient(135deg, #0284c7, #38bdf8); color: #000; border: none; padding: 13px; border-radius: 10px; font-weight: 900; font-size: 0.95rem; cursor: pointer; }
    .btn-clear { width: 100%; background: transparent; border: 1px solid var(--danger); color: #fca5a5; padding: 9px; border-radius: 9px; font-weight: 700; cursor: pointer; }
    .btn-cash:disabled, .btn-online:disabled { opacity: 0.35; cursor: not-allowed; }

    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin-bottom: 14px; }
    .kpi { background: var(--bg); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
    .kpi-lbl { font-size: 0.72rem; color: var(--muted); text-transform: uppercase; font-weight: 700; }
    .kpi-val { font-size: 1.2rem; font-weight: 800; color: var(--accent); margin-top: 3px; }

    .form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; margin-bottom: 10px; }
    input, select { background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 9px 10px; border-radius: 8px; font-size: 0.88rem; width: 100%; }
    .btn-accent { background: var(--accent); color: #000; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 800; cursor: pointer; }
    .btn-export { background: var(--success); color: #000; border: none; padding: 9px 14px; border-radius: 8px; font-weight: 800; cursor: pointer; }
    .btn-del { background: transparent; border: 1px solid rgba(239,68,68,0.4); color: #fca5a5; padding: 4px 8px; border-radius: 6px; font-size: 0.78rem; cursor: pointer; }

    .table-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; }
    table { width: 100%; border-collapse: collapse; min-width: 580px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); text-align: left; font-size: 0.86rem; }
    th { background: rgba(9, 12, 20, 0.7); color: var(--muted); font-size: 0.73rem; text-transform: uppercase; }

    .rk-chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .rk-chip { background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 6px 12px; border-radius: 999px; font-size: 0.84rem; font-weight: 700; cursor: pointer; }
    .rk-chip.active { border-color: var(--accent); background: rgba(245,158,11,0.18); color: var(--accent); }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.75); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 500; }
    .modal-backdrop.open { display: flex; }
    .modal-card { width: 100%; max-width: 340px; background: var(--surface); border: 1px solid var(--accent); border-radius: 14px; padding: 16px; }
    .md-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 12px 0; }
    .md-num { height: 44px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <div id="fire-flash"></div>
  <canvas id="fire-canvas"></canvas>
  <div id="fire-banner">🔥 SAVED! 🔥</div>

  <header>
    <div class="brand">
      🔥 Daily Sales Ledger
      <button type="button" id="sound-btn" class="sound-toggle">🔊 Sound: ON</button>
      <button type="button" id="test-boom-btn" class="sound-toggle">💥 Test Boom</button>
    </div>
    <div class="tabs">
      <button type="button" class="tab-btn active" data-tab="pos">POS</button>
      <button type="button" class="tab-btn" data-tab="ruq">Ruq_Kar</button>
      <button type="button" class="tab-btn" data-tab="expenses">Expenses</button>
      <button type="button" class="tab-btn" data-tab="inventory">Inventory</button>
      <button type="button" class="tab-btn" data-tab="ledger">Ledger</button>
      <button type="button" class="tab-btn" data-tab="dashboard">Dashboard</button>
    </div>
  </header>

  <main>
    <!-- POS -->
    <section id="view-pos" class="view active">
      <div class="pos-layout">
        <div class="menu-grid" id="pos-menu"></div>
        <div class="panel cart-panel">
          <div class="panel-head">
            <h2>Current Cart</h2>
            <span style="font-size:0.78rem;color:var(--muted);">100% Offline</span>
          </div>
          <div class="cart-items" id="cart-items"><div class="cart-empty">Tap items to add</div></div>
          <div class="cart-total">
            <span>Total (<span id="cart-qty">0</span>)</span>
            <span>₹<span id="cart-total">0</span></span>
          </div>
          <div class="pay-grid">
            <button type="button" class="btn-cash" id="save-cash-btn" disabled>🔥 CASH</button>
            <button type="button" class="btn-online" id="save-online-btn" disabled>🔥 UPI / ONLINE</button>
          </div>
          <button type="button" class="btn-clear" id="clear-cart-btn">Clear Cart</button>
        </div>
      </div>
    </section>

    <!-- RUQ_KAR -->
    <section id="view-ruq" class="view">
      <div class="panel">
        <div class="panel-head"><h2>Ruq_Kar Credit Tabs</h2></div>
        <form class="form-row" id="rk-form">
          <input type="text" id="rk-name" placeholder="Customer name (e.g., Balaji)" required />
          <input type="text" id="rk-phone" placeholder="Phone / note (optional)" />
          <button type="submit" class="btn-accent">Add / Open Tab</button>
        </form>
        <div class="rk-chips" id="rk-chips"></div>
      </div>
      <div class="pos-layout">
        <div class="menu-grid" id="rk-menu"></div>
        <div class="panel cart-panel">
          <div class="panel-head"><h2 id="rk-title">Select Customer</h2></div>
          <div class="cart-items" id="rk-items"><div class="cart-empty">No tab selected</div></div>
          <div class="cart-total"><span>Due</span><span>₹<span id="rk-total">0</span></span></div>
          <div class="pay-grid">
            <button type="button" class="btn-cash" id="rk-settle-cash" disabled>🔥 Settle Cash</button>
            <button type="button" class="btn-online" id="rk-settle-online" disabled>🔥 Settle UPI</button>
          </div>
        </div>
      </div>
    </section>

    <!-- EXPENSES -->
    <section id="view-expenses" class="view">
      <div class="panel">
        <div class="panel-head"><h2>Expenses (Operational &amp; Personal)</h2></div>
        <form class="form-row" id="exp-form">
          <input type="text" id="exp-name" placeholder="Expense (e.g., Milk, Gas, Rent)" required />
          <input type="number" id="exp-amt" placeholder="Amount (₹)" min="0.01" step="0.01" required />
          <select id="exp-type">
            <option value="Operational">Operational</option>
            <option value="Personal">Personal</option>
          </select>
          <select id="exp-mode">
            <option value="CASH">CASH</option>
            <option value="ONLINE">ONLINE</option>
          </select>
          <button type="submit" class="btn-accent">🔥 Save Expense</button>
        </form>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date/Time</th><th>Item</th><th>Type</th><th>Mode</th><th>Amount</th><th>Action</th></tr></thead>
          <tbody id="exp-body"></tbody>
        </table>
      </div>
    </section>

    <!-- INVENTORY -->
    <section id="view-inventory" class="view">
      <div class="panel">
        <div class="panel-head"><h2>Inventory Stock</h2></div>
        <form class="form-row" id="inv-form">
          <select id="inv-item"></select>
          <input type="number" id="inv-qty" placeholder="Add Qty" min="1" required />
          <button type="submit" class="btn-accent">🔥 Add Stock</button>
        </form>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th>Price</th><th>Stock Qty</th><th>Adjust</th></tr></thead>
          <tbody id="inv-body"></tbody>
        </table>
      </div>
    </section>

    <!-- LEDGER -->
    <section id="view-ledger" class="view">
      <div class="panel">
        <div class="panel-head">
          <h2>Sales Ledger</h2>
          <button type="button" class="btn-export" id="export-csv-btn">Export CSV (Excel)</button>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date/Time</th><th>Mode</th><th>Items</th><th>Qty</th><th>Amount</th><th>Action</th></tr></thead>
          <tbody id="ledger-body"></tbody>
        </table>
      </div>
    </section>

    <!-- DASHBOARD -->
    <section id="view-dashboard" class="view">
      <div class="kpi-grid">
        <div class="kpi"><div class="kpi-lbl">Total Sales</div><div class="kpi-val" style="color:var(--success)" id="d-sales">₹0</div></div>
        <div class="kpi"><div class="kpi-lbl">Total Expenses</div><div class="kpi-val" style="color:var(--danger)" id="d-exp">₹0</div></div>
        <div class="kpi"><div class="kpi-lbl">Net Profit</div><div class="kpi-val" id="d-profit">₹0</div></div>
        <div class="kpi"><div class="kpi-lbl">Cash in Hand</div><div class="kpi-val" style="color:var(--success)" id="d-cash">₹0</div></div>
        <div class="kpi"><div class="kpi-lbl">UPI / Online Sale</div><div class="kpi-val" style="color:var(--sky)" id="d-upi">₹0</div></div>
        <div class="kpi"><div class="kpi-lbl">Bills / ABV</div><div class="kpi-val" id="d-abv">0 / ₹0</div></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Category</th><th>Qty Sold</th><th>Revenue (₹)</th></tr></thead>
          <tbody id="d-cat-body"></tbody>
        </table>
      </div>
    </section>
  </main>

  <!-- Markdown Modal -->
  <div class="modal-backdrop" id="md-modal">
    <div class="modal-card">
      <h3 id="md-title" style="color:var(--accent);">Markdown Discount</h3>
      <div class="md-grid" id="md-grid"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="btn-clear" id="md-clear">Clear (₹0)</button>
        <button type="button" class="btn-accent" id="md-close">Done</button>
      </div>
    </div>
  </div>

  <script>
    const MENU = [
      { id: "cutting chai-6", name: "Cutting Chai", price: 6, cat: "Chai" },
      { id: "some chai-10", name: "Some Chai", price: 10, cat: "Chai" },
      { id: "full chai-12", name: "Full Chai", price: 12, cat: "Chai" },
      { id: "extra chai-15", name: "Extra Chai", price: 15, cat: "Chai" },
      { id: "kullhad chai-18", name: "Kullhad Chai", price: 18, cat: "Chai" },
      { id: "momo ²pcs-10", name: "Momo ²pcs", price: 10, cat: "Momos" },
      { id: "momo ³pcs-20", name: "Momo ³pcs", price: 20, cat: "Momos" },
      { id: "veg.momo-30", name: "Veg.Momo", price: 30, cat: "Momos" },
      { id: "veg.momo fry-40", name: "Veg.Momo fry", price: 40, cat: "Momos" },
      { id: "paneer.momo-45", name: "Paneer.Momo", price: 45, cat: "Momos" },
      { id: "paneer.momo fry-50", name: "Paneer.Momo fry", price: 50, cat: "Momos" },
      { id: "cookie-5", name: "Cookie", price: 5, cat: "Cookie" },
      { id: "cookie-10", name: "Cookie", price: 10, cat: "Cookie" },
      { id: "bun makkhan-30", name: "Bun Makkhan", price: 30, cat: "Bun Makkhan" },
      { id: "cigarette-10", name: "Cigarette", price: 10, cat: "Cigarette" },
      { id: "cigarette-15", name: "Cigarette", price: 15, cat: "Cigarette" },
      { id: "pani-10", name: "Pani", price: 10, cat: "Pani" },
      { id: "pani-20", name: "Pani", price: 20, cat: "Pani" }
    ];

    const KEYS = {
      ledger: 'offline_fire_ledger_v1',
      exp: 'offline_fire_exp_v1',
      inv: 'offline_fire_inv_v1',
      rk: 'offline_fire_rk_v1'
    };

    let cart = {};
    let activeMdId = null;
    let activeRkId = null;
    let soundEnabled = true;
    let audioCtx = null;

    const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
    const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

    let ledger = load(KEYS.ledger, []);
    let expenses = load(KEYS.exp, []);
    let inventory = load(KEYS.inv, Object.fromEntries(MENU.map(m => [m.id, 50])));
    let ruqKar = load(KEYS.rk, []);

    /* Heavy Loud Web Audio Explosion + Compression + Flame Roar (100% offline) */
    function playHeavyFireSound() {
      if (!soundEnabled) return;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const now = audioCtx.currentTime;
        const duration = 1.35;

        const compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-6, now);
        compressor.knee.setValueAtTime(12, now);
        compressor.ratio.setValueAtTime(12, now);
        compressor.attack.setValueAtTime(0.002, now);
        compressor.release.setValueAtTime(0.25, now);

        const masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(2.6, now);
        masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        compressor.connect(masterGain).connect(audioCtx.destination);

        // 1. Sub-bass chest thump
        const sub = audioCtx.createOscillator();
        const subGain = audioCtx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(115, now);
        sub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
        subGain.gain.setValueAtTime(1.6, now);
        subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
        sub.connect(subGain).connect(compressor);
        sub.start(now);
        sub.stop(now + 0.8);

        // 2. Heavy sawtooth punch
        const punch = audioCtx.createOscillator();
        const punchGain = audioCtx.createGain();
        punch.type = 'sawtooth';
        punch.frequency.setValueAtTime(190, now);
        punch.frequency.exponentialRampToValueAtTime(36, now + 0.45);
        punchGain.gain.setValueAtTime(1.1, now);
        punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        punch.connect(punchGain).connect(compressor);
        punch.start(now);
        punch.stop(now + 0.6);

        // 3. Double-layer explosion noise + fire roar
        const bufferSize = Math.floor(audioCtx.sampleRate * duration);
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(2.2, now);
        filter.frequency.setValueAtTime(4200, now);
        filter.frequency.exponentialRampToValueAtTime(160, now + duration);

        const noiseGain = audioCtx.createGain();
        noiseGain.gain.setValueAtTime(1.8, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(filter).connect(noiseGain).connect(compressor);
        noise.start(now);
        noise.stop(now + duration);
      } catch {}
    }

    /* Fullscreen Fire Particle Burst + Shake */
    const canvas = document.getElementById('fire-canvas');
    const ctx = canvas.getContext('2d');
    let particles = [];
    let animId = null;

    function triggerFireBlast(label = '🔥 SAVED! 🔥') {
      playHeavyFireSound();
      if (navigator.vibrate) navigator.vibrate([140, 40, 200]);

      document.body.classList.remove('fire-shake');
      void document.body.offsetWidth;
      document.body.classList.add('fire-shake');

      const flash = document.getElementById('fire-flash');
      flash.classList.add('blast');
      setTimeout(() => flash.classList.remove('blast'), 70);

      const banner = document.getElementById('fire-banner');
      banner.textContent = label;
      banner.classList.add('show');
      setTimeout(() => banner.classList.remove('show'), 950);

      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      canvas.classList.add('active');

      particles = [];
      for (let i = 0; i < 180; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 14;
        particles.push({
          x: canvas.width / 2 + (Math.random() - 0.5) * 140,
          y: canvas.height * 0.65 + (Math.random() - 0.5) * 90,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 5,
          size: 8 + Math.random() * 24,
          life: 1,
          decay: 0.014 + Math.random() * 0.022,
          hue: Math.random() * 45
        });
      }

      cancelAnimationFrame(animId);
      function loop() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        for (const p of particles) {
          if (p.life <= 0) continue;
          alive++;
          p.x += p.vx;
          p.y += p.vy;
          p.vy -= 0.14;
          p.size *= 0.97;
          p.life -= p.decay;

          const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size);
          grad.addColorStop(0, `hsla(${p.hue + 20}, 100%, 70%, ${p.life})`);
          grad.addColorStop(0.5, `hsla(${p.hue}, 100%, 50%, ${p.life * 0.8})`);
          grad.addColorStop(1, `hsla(0, 100%, 20%, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        if (alive > 0) animId = requestAnimationFrame(loop);
        else canvas.classList.remove('active');
      }
      loop();
    }

    function nowStr() {
      return new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' });
    }

    function renderMenuGrid(elId, onTap) {
      const el = document.getElementById(elId);
      el.innerHTML = MENU.map(m => {
        const st = inventory[m.id] ?? 0;
        const cls = st <= 0 ? 'out' : (st <= 5 ? 'low' : '');
        return `<button type="button" class="item-btn" data-id="${m.id}">
          <span class="item-name">${m.name}</span>
          <span class="item-price">₹${m.price}</span>
          <span class="item-stock ${cls}">Stock: ${st}</span>
        </button>`;
      }).join('');
      el.querySelectorAll('.item-btn').forEach(btn => {
        btn.onclick = () => onTap(MENU.find(x => x.id === btn.dataset.id));
      });
    }

    function addToCart(item) {
      if (!cart[item.id]) cart[item.id] = { ...item, qty: 0, md: 0 };
      cart[item.id].qty += 1;
      renderCart();
    }

    function renderCart() {
      const list = Object.values(cart);
      const wrap = document.getElementById('cart-items');
      let totalQty = 0, totalAmt = 0;
      if (!list.length) {
        wrap.innerHTML = '<div class="cart-empty">Tap items to add</div>';
      } else {
        wrap.innerHTML = list.map(it => {
          const gross = it.price * it.qty;
          const md = Math.min(gross, it.md || 0);
          const sub = Math.max(0, gross - md);
          totalQty += it.qty;
          totalAmt += sub;
          return `<div class="cart-row">
            <div><div class="cart-title">${it.name} ₹${it.price}</div><div class="cart-sub">₹${sub} ${md ? '(-₹'+md+' MD)' : ''}</div></div>
            <div class="qty-box">
              <button type="button" class="md-btn ${md?'has-md':''}" onclick="openMd('${it.id}')">MD</button>
              <button type="button" class="qty-btn" onclick="chgQty('${it.id}',-1)">-</button>
              <span style="min-width:18px;text-align:center;font-weight:700;">${it.qty}</span>
              <button type="button" class="qty-btn" onclick="chgQty('${it.id}',1)">+</button>
            </div>
          </div>`;
        }).join('');
      }
      document.getElementById('cart-qty').textContent = totalQty;
      document.getElementById('cart-total').textContent = totalAmt;
      document.getElementById('save-cash-btn').disabled = !totalQty;
      document.getElementById('save-online-btn').disabled = !totalQty;
    }

    window.chgQty = (id, d) => {
      if (!cart[id]) return;
      cart[id].qty += d;
      if (cart[id].qty <= 0) delete cart[id];
      renderCart();
    };

    window.openMd = (id) => {
      activeMdId = id;
      const grid = document.getElementById('md-grid');
      grid.innerHTML = Array.from({length:10}, (_,i) => i+1).map(n =>
        `<button type="button" class="md-num" onclick="setMd(${n})">₹${n}</button>`
      ).join('');
      document.getElementById('md-modal').classList.add('open');
    };
    window.setMd = (v) => { if (cart[activeMdId]) cart[activeMdId].md = v; document.getElementById('md-modal').classList.remove('open'); renderCart(); };
    document.getElementById('md-clear').onclick = () => { if (cart[activeMdId]) cart[activeMdId].md = 0; document.getElementById('md-modal').classList.remove('open'); renderCart(); };
    document.getElementById('md-close').onclick = () => document.getElementById('md-modal').classList.remove('open');

    function saveCart(mode) {
      const items = Object.values(cart);
      if (!items.length) return;
      let qty = 0, amt = 0;
      const summary = items.map(it => {
        const sub = Math.max(0, it.price * it.qty - (it.md || 0));
        qty += it.qty; amt += sub;
        inventory[it.id] = Math.max(0, (inventory[it.id] ?? 0) - it.qty);
        return `${it.name} x${it.qty}`;
      }).join(', ');
      ledger.unshift({ id: Date.now(), dt: nowStr(), mode, summary, qty, amt, rawItems: items });
      save(KEYS.ledger, ledger);
      save(KEYS.inv, inventory);
      cart = {};
      renderCart();
      renderAll();
      triggerFireBlast(`🔥 ${mode} ₹${amt} SAVED! 🔥`);
    }

    document.getElementById('save-cash-btn').onclick = () => saveCart('CASH');
    document.getElementById('save-online-btn').onclick = () => saveCart('ONLINE');
    document.getElementById('clear-cart-btn').onclick = () => { cart = {}; renderCart(); };

    /* Ruq_Kar */
    document.getElementById('rk-form').onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById('rk-name').value.trim();
      const phone = document.getElementById('rk-phone').value.trim();
      if (!name) return;
      let acc = ruqKar.find(a => a.status === 'OPEN' && a.name.toLowerCase() === name.toLowerCase());
      if (!acc) { acc = { id: Date.now(), name, phone, status: 'OPEN', items: [] }; ruqKar.unshift(acc); }
      activeRkId = acc.id;
      save(KEYS.rk, ruqKar);
      e.target.reset();
      renderRuq();
    };

    function addRkItem(item) {
      const acc = ruqKar.find(a => a.id === activeRkId && a.status === 'OPEN');
      if (!acc) return alert('Select or add a customer first');
      const found = acc.items.find(i => i.id === item.id);
      if (found) found.qty += 1;
      else acc.items.push({ ...item, qty: 1 });
      save(KEYS.rk, ruqKar);
      renderRuq();
    }

    function settleRk(mode) {
      const acc = ruqKar.find(a => a.id === activeRkId && a.status === 'OPEN');
      if (!acc || !acc.items.length) return;
      let qty = 0, amt = 0;
      const summary = acc.items.map(it => {
        qty += it.qty; amt += it.price * it.qty;
        inventory[it.id] = Math.max(0, (inventory[it.id] ?? 0) - it.qty);
        return `${it.name} x${it.qty}`;
      }).join(', ');
      ledger.unshift({ id: Date.now(), dt: nowStr(), mode, summary: `[RK ${acc.name}] ${summary}`, qty, amt, rawItems: acc.items });
      acc.status = 'SETTLED';
      activeRkId = null;
      save(KEYS.ledger, ledger);
      save(KEYS.inv, inventory);
      save(KEYS.rk, ruqKar);
      renderRuq();
      renderAll();
      triggerFireBlast(`🔥 ${acc.name} SETTLED ₹${amt}! 🔥`);
    }
    document.getElementById('rk-settle-cash').onclick = () => settleRk('CASH');
    document.getElementById('rk-settle-online').onclick = () => settleRk('ONLINE');

    function renderRuq() {
      const openAccs = ruqKar.filter(a => a.status === 'OPEN');
      if (!activeRkId && openAccs.length) activeRkId = openAccs[0].id;
      document.getElementById('rk-chips').innerHTML = openAccs.map(a => {
        const sum = a.items.reduce((s,i)=>s+i.price*i.qty,0);
        return `<button type="button" class="rk-chip ${a.id===activeRkId?'active':''}" onclick="activeRkId=${a.id};renderRuq();">${a.name} (₹${sum})</button>`;
      }).join('');
      const acc = openAccs.find(a => a.id === activeRkId);
      const wrap = document.getElementById('rk-items');
      if (!acc) {
        document.getElementById('rk-title').textContent = 'Select Customer';
        wrap.innerHTML = '<div class="cart-empty">No tab selected</div>';
        document.getElementById('rk-total').textContent = '0';
        document.getElementById('rk-settle-cash').disabled = true;
        document.getElementById('rk-settle-online').disabled = true;
        return;
      }
      document.getElementById('rk-title').textContent = acc.name;
      const tot = acc.items.reduce((s,i)=>s+i.price*i.qty,0);
      wrap.innerHTML = acc.items.length ? acc.items.map(i => `<div class="cart-row"><span>${i.name} × ${i.qty}</span><strong>₹${i.price*i.qty}</strong></div>`).join('') : '<div class="cart-empty">Tap menu items to add</div>';
      document.getElementById('rk-total').textContent = tot;
      document.getElementById('rk-settle-cash').disabled = !tot;
      document.getElementById('rk-settle-online').disabled = !tot;
    }

    /* Expenses */
    document.getElementById('exp-form').onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById('exp-name').value.trim();
      const amt = parseFloat(document.getElementById('exp-amt').value);
      const type = document.getElementById('exp-type').value;
      const mode = document.getElementById('exp-mode').value;
      if (!name || !amt) return;
      expenses.unshift({ id: Date.now(), dt: nowStr(), name, type, mode, amt });
      save(KEYS.exp, expenses);
      e.target.reset();
      renderAll();
      triggerFireBlast(`🔥 EXPENSE ₹${amt} SAVED! 🔥`);
    };

    /* Inventory */
    const invSel = document.getElementById('inv-item');
    invSel.innerHTML = MENU.map(m => `<option value="${m.id}">${m.name} (₹${m.price})</option>`).join('');
    document.getElementById('inv-form').onsubmit = (e) => {
      e.preventDefault();
      const id = invSel.value;
      const q = parseInt(document.getElementById('inv-qty').value, 10) || 0;
      inventory[id] = (inventory[id] ?? 0) + q;
      save(KEYS.inv, inventory);
      e.target.reset();
      renderAll();
      triggerFireBlast(`🔥 STOCK +${q} ADDED! 🔥`);
    };

    /* Export CSV */
    document.getElementById('export-csv-btn').onclick = () => {
      const rows = [['Date/Time','Mode','Items','Qty','Amount']].concat(
        ledger.map(r => [r.dt, r.mode, `"${r.summary.replace(/"/g,'""')}"`, r.qty, r.amt])
      );
      const csv = rows.map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Daily_Sales_Ledger_Offline.csv';
      a.click();
      URL.revokeObjectURL(url);
    };

    function renderAll() {
      renderMenuGrid('pos-menu', addToCart);
      renderMenuGrid('rk-menu', addRkItem);

      document.getElementById('ledger-body').innerHTML = ledger.map(r =>
        `<tr><td>${r.dt}</td><td>${r.mode}</td><td>${r.summary}</td><td>${r.qty}</td><td>₹${r.amt}</td><td><button class="btn-del" onclick="delLedger(${r.id})">Del</button></td></tr>`
      ).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">No bills yet</td></tr>';

      document.getElementById('exp-body').innerHTML = expenses.map(r =>
        `<tr><td>${r.dt}</td><td>${r.name}</td><td>${r.type}</td><td>${r.mode}</td><td>₹${r.amt}</td><td><button class="btn-del" onclick="delExp(${r.id})">Del</button></td></tr>`
      ).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);">No expenses yet</td></tr>';

      document.getElementById('inv-body').innerHTML = MENU.map(m =>
        `<tr><td>${m.name}</td><td>₹${m.price}</td><td><strong>${inventory[m.id] ?? 0}</strong></td><td><button class="qty-btn" onclick="adjInv('${m.id}',-1)">-</button> <button class="qty-btn" onclick="adjInv('${m.id}',1)">+</button></td></tr>`
      ).join('');

      const sales = ledger.reduce((s,r)=>s+r.amt,0);
      const expSum = expenses.reduce((s,r)=>s+r.amt,0);
      const cashSale = ledger.filter(r=>r.mode==='CASH').reduce((s,r)=>s+r.amt,0);
      const upiSale = ledger.filter(r=>r.mode==='ONLINE').reduce((s,r)=>s+r.amt,0);
      const cashExp = expenses.filter(r=>r.mode==='CASH').reduce((s,r)=>s+r.amt,0);
      const abv = ledger.length ? (sales / ledger.length).toFixed(0) : 0;

      document.getElementById('d-sales').textContent = '₹' + sales;
      document.getElementById('d-exp').textContent = '₹' + expSum;
      document.getElementById('d-profit').textContent = '₹' + (sales - expSum);
      document.getElementById('d-cash').textContent = '₹' + (cashSale - cashExp);
      document.getElementById('d-upi').textContent = '₹' + upiSale;
      document.getElementById('d-abv').textContent = `${ledger.length} / ₹${abv}`;

      const cats = ['Chai','Momos','Bun Makkhan','Cookie','Cigarette','Pani'];
      document.getElementById('d-cat-body').innerHTML = cats.map(c => {
        let qty = 0, rev = 0;
        ledger.forEach(r => (r.rawItems || []).forEach(it => {
          if (it.cat === c) { qty += it.qty; rev += Math.max(0, it.price * it.qty - (it.md || 0)); }
        }));
        return `<tr><td>${c}</td><td>${qty}</td><td>₹${rev}</td></tr>`;
      }).join('');
    }

    window.delLedger = (id) => { ledger = ledger.filter(x=>x.id!==id); save(KEYS.ledger, ledger); renderAll(); };
    window.delExp = (id) => { expenses = expenses.filter(x=>x.id!==id); save(KEYS.exp, expenses); renderAll(); };
    window.adjInv = (id, d) => { inventory[id] = Math.max(0, (inventory[id]??0)+d); save(KEYS.inv, inventory); renderAll(); };

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('view-' + btn.dataset.tab).classList.add('active');
      };
    });

    document.getElementById('sound-btn').onclick = (e) => {
      soundEnabled = !soundEnabled;
      e.target.textContent = soundEnabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    };
    document.getElementById('test-boom-btn').onclick = () => triggerFireBlast('💥 TEST BOOM! 🔥');

    renderCart();
    renderRuq();
    renderAll();
  </script>
</body>
</html>
