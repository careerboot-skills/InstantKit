const express = require('express');
const mongoose = require('mongoose');
const ExcelJS = require('exceljs');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cafe_ledger';

const MENU_ITEMS = [
  { id: 'cutting chai-6', name: 'Cutting Chai', price: 6, cat: 'Chai' },
  { id: 'some chai-10', name: 'Some Chai', price: 10, cat: 'Chai' },
  { id: 'full chai-12', name: 'Full Chai', price: 12, cat: 'Chai' },
  { id: 'extra chai-15', name: 'Extra Chai', price: 15, cat: 'Chai' },
  { id: 'kullhad chai-18', name: 'Kullhad Chai', price: 18, cat: 'Chai' },
  { id: 'momo ²pcs-10', name: 'Momo ²pcs', price: 10, cat: 'Momos' },
  { id: 'momo ³pcs-20', name: 'Momo ³pcs', price: 20, cat: 'Momos' },
  { id: 'veg.momo-30', name: 'Veg.Momo', price: 30, cat: 'Momos' },
  { id: 'veg.momo fry-40', name: 'Veg.Momo fry', price: 40, cat: 'Momos' },
  { id: 'paneer.momo-45', name: 'Paneer.Momo', price: 45, cat: 'Momos' },
  { id: 'paneer.momo fry-50', name: 'Paneer.Momo fry', price: 50, cat: 'Momos' },
  { id: 'cookie-5', name: 'Cookie', price: 5, cat: 'Snacks' },
  { id: 'cookie-10', name: 'Cookie', price: 10, cat: 'Snacks' },
  { id: 'bun makkhan-30', name: 'Bun Makkhan', price: 30, cat: 'Snacks' },
  { id: 'cigarette-10', name: 'Cigarette', price: 10, cat: 'Other' },
  { id: 'cigarette-15', name: 'Cigarette', price: 15, cat: 'Other' },
  { id: 'pani-10', name: 'Pani', price: 10, cat: 'Other' },
  { id: 'pani-20', name: 'Pani', price: 20, cat: 'Other' }
];

function resolveMenuItemName(rawName, rawPrice) {
  var name = String(rawName || '').trim();
  var price = Number(rawPrice);
  var lower = name.toLowerCase();

  var exact = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === lower && Number(m.price) === price;
  });
  if (exact) return exact.name;

  var keywords = ['chai', 'momo', 'bun', 'cigarette', 'cig', 'pani', 'water', 'cookie'];
  for (var i = 0; i < keywords.length; i++) {
    var kw = keywords[i];
    if (lower.indexOf(kw) !== -1) {
      var searchKw = kw === 'cig' ? 'cigarette' : (kw === 'water' ? 'pani' : kw);
      var match = MENU_ITEMS.find(function(m) {
        return m.name.toLowerCase().indexOf(searchKw) !== -1 && Number(m.price) === price;
      });
      if (match) return match.name;
    }
  }

  var nameOnly = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === lower;
  });
  return nameOnly ? nameOnly.name : (name || 'Unknown');
}

function getItemCategory(itemName) {
  var lower = String(itemName || '').toLowerCase();
  if (lower.indexOf('chai') !== -1) return 'Chai';
  if (lower.indexOf('momo') !== -1) return 'Momos';
  if (lower.indexOf('cigarette') !== -1 || lower.indexOf('cig') !== -1) return 'Cigarette';
  if (lower.indexOf('pani') !== -1 || lower.indexOf('water') !== -1) return 'Pani';
  if (lower.indexOf('bun') !== -1) return 'Bun Makkhan';
  if (lower.indexOf('cookie') !== -1) return 'Cookie';
  return 'Other';
}

app.use(express.json());

mongoose.connect(MONGODB_URI)
  .then(function() { console.log('MongoDB Connected'); })
  .catch(function(err) { console.error('MongoDB Error:', err); });

const ledgerEntrySchema = new mongoose.Schema({
  items: [
    {
      name: { type: String, required: true },
      price: { type: Number, required: true },
      qty: { type: Number, required: true },
      markdown: { type: Number, default: 0 },
      subtotal: { type: Number, required: true }
    }
  ],
  paymentMethod: { type: String, enum: ['ONLINE', 'CASH'], default: 'CASH' },
  totalAmount: { type: Number, required: true },
  totalQty: { type: Number, required: true },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const purchaseEntrySchema = new mongoose.Schema({
  productKey: { type: String, default: '' },
  rawName: { type: String, required: true },
  qty: { type: Number, required: true, default: 1 },
  amount: { type: Number, required: true },
  payMode: { type: String, enum: ['CASH', 'ONLINE'], default: 'CASH' },
  note: { type: String, default: '' },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const expenseEntrySchema = new mongoose.Schema({
  expenseType: { type: String, enum: ['PERSONAL', 'OPERATIONAL'], required: true },
  title: { type: String, required: true, trim: true },
  amount: { type: Number, required: true },
  payMode: { type: String, enum: ['CASH', 'ONLINE'], default: 'CASH' },
  note: { type: String, default: '', trim: true },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const tallyEntrySchema = new mongoose.Schema({
  dateStr: { type: String, required: true, unique: true },
  openingCash: { type: Number, default: 0 },
  cashCounted: { type: Number, default: 0 },
  upiReceived: { type: Number, default: 0 },
  note: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now }
});

const ruqKarAccountSchema = new mongoose.Schema({
  customerName: { type: String, required: true, trim: true },
  phone: { type: String, default: '', trim: true },
  status: { type: String, enum: ['OPEN', 'SETTLED'], default: 'OPEN' },
  items: [
    {
      itemId: { type: String, default: '' },
      name: { type: String, required: true },
      price: { type: Number, required: true },
      qty: { type: Number, required: true },
      markdown: { type: Number, default: 0 },
      subtotal: { type: Number, required: true },
      addedAt: { type: Date, default: Date.now }
    }
  ],
  totalAmount: { type: Number, default: 0 },
  totalQty: { type: Number, default: 0 },
  dateStr: { type: String, required: true },
  settledAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const inventoryStockSchema = new mongoose.Schema({
  productKey: { type: String, required: true, unique: true, trim: true },
  productName: { type: String, required: true, trim: true },
  price: { type: Number, default: 0 },
  stockQty: { type: Number, required: true, default: 0 },
  note: { type: String, default: '', trim: true },
  dateStr: { type: String, required: true },
  updatedAt: { type: Date, default: Date.now }
});

const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema);
const PurchaseEntry = mongoose.model('PurchaseEntry', purchaseEntrySchema);
const ExpenseEntry = mongoose.model('ExpenseEntry', expenseEntrySchema);
const TallyEntry = mongoose.model('TallyEntry', tallyEntrySchema);
const RuqKarAccount = mongoose.model('RuqKarAccount', ruqKarAccountSchema);
const InventoryStock = mongoose.model('InventoryStock', inventoryStockSchema);

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function getISTDateString(date) {
  var d = date || new Date();
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(0, 10);
}

function getISTTimeString(date) {
  var d = new Date(date);
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(11, 16);
}

function shiftDateStr(dateStr, deltaDays) {
  var parts = dateStr.split('-').map(Number);
  var utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + (deltaDays * 24 * 60 * 60 * 1000);
  return new Date(utc).toISOString().slice(0, 10);
}

function getMonSunWeekRange(dateStr) {
  var parts = dateStr.split('-').map(Number);
  var utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  var dayOfWeek = utcDate.getUTCDay();
  var daysSinceMonday = (dayOfWeek + 6) % 7;
  var start = shiftDateStr(dateStr, -daysSinceMonday);
  var end = shiftDateStr(start, 6);
  return { start: start, end: end };
}

function filterByTimePeriod(entries, fromTime, toTime) {
  if (!fromTime && !toTime) return entries;
  return entries.filter(function(entry) {
    var hhmm = getISTTimeString(entry.createdAt);
    if (fromTime && hhmm < fromTime) return false;
    if (toTime && hhmm > toTime) return false;
    return true;
  });
}

function normalizePaymentMethod(rawMethod) {
  var m = String(rawMethod || '').trim().toUpperCase();
  return (m === 'ONLINE' || m === 'UPI') ? 'ONLINE' : 'CASH';
}

function normalizeRuqKarItems(rawItems) {
  var totalAmount = 0;
  var totalQty = 0;
  var formatted = (Array.isArray(rawItems) ? rawItems : []).map(function(item) {
    var price = Number(item.price) || 0;
    var qty = Number(item.qty) || 0;
    var gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown) || 0));
    var subtotal = Math.max(0, gross - md);
    totalAmount += subtotal;
    totalQty += qty;
    return {
      itemId: String(item.itemId || item.id || ''),
      name: resolveMenuItemName(item.name, price),
      price: price,
      qty: qty,
      markdown: md,
      subtotal: subtotal,
      addedAt: item.addedAt ? new Date(item.addedAt) : new Date()
    };
  }).filter(function(i) { return i.qty > 0; });

  return {
    items: formatted,
    totalAmount: round2(totalAmount),
    totalQty: totalQty
  };
}

function resolveProductKeyAndMeta(rawProduct, rawPrice) {
  var name = String(rawProduct || '').trim();
  var price = Number(rawPrice);
  var matched = MENU_ITEMS.find(function(m) {
    return m.id === name.toLowerCase() ||
      (m.name.toLowerCase() === name.toLowerCase() && (!isNaN(price) && price > 0 ? Number(m.price) === price : true));
  });

  if (matched) {
    return { productKey: matched.id, productName: matched.name, price: matched.price };
  }

  var resolvedName = resolveMenuItemName(name, price);
  var cleanPrice = !isNaN(price) && price > 0 ? price : 0;
  var key = resolvedName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + (cleanPrice > 0 ? ('-' + cleanPrice) : '');
  return { productKey: key, productName: resolvedName, price: cleanPrice };
}

async function addStockToInventory(rawProduct, qty, note, dateStr, rawPrice) {
  var addQty = Number(qty) || 0;
  if (addQty === 0) return null;
  var meta = resolveProductKeyAndMeta(rawProduct, rawPrice);
  var dStr = dateStr || getISTDateString();

  var existing = await InventoryStock.findOne({ productKey: meta.productKey });
  if (!existing) {
    existing = await InventoryStock.findOne({
      productName: new RegExp('^' + meta.productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i')
    });
  }

  if (existing) {
    existing.stockQty = Math.max(0, Number(existing.stockQty || 0) + addQty);
    if (meta.price > 0) existing.price = meta.price;
    if (note) existing.note = note;
    existing.dateStr = dStr;
    existing.updatedAt = new Date();
    await existing.save();
    return existing;
  }

  if (addQty < 0) return null;

  var created = new InventoryStock({
    productKey: meta.productKey,
    productName: meta.productName,
    price: meta.price,
    stockQty: addQty,
    note: note || '',
    dateStr: dStr
  });
  await created.save();
  return created;
}

async function deductSoldItemsFromInventory(soldItems) {
  if (!Array.isArray(soldItems) || soldItems.length === 0) return;
  for (var idx = 0; idx < soldItems.length; idx++) {
    var item = soldItems[idx];
    var qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    var meta = resolveProductKeyAndMeta(item.id || item.name, item.price);
    var doc = await InventoryStock.findOne({ productKey: meta.productKey });
    if (!doc) {
      doc = await InventoryStock.findOne({
        productName: new RegExp('^' + meta.productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i')
      });
    }
    if (doc) {
      doc.stockQty = Math.max(0, Number(doc.stockQty || 0) - qty);
      doc.updatedAt = new Date();
      await doc.save();
    }
  }
}

function calcGrowth(currentVal, prevVal) {
  if (prevVal === 0) {
    if (currentVal === 0) return { pct: 0, label: '0.0%', status: 'Flat' };
    return { pct: null, label: 'NEW', status: 'New' };
  }
  var pct = ((currentVal - prevVal) / prevVal) * 100;
  var sign = pct > 0 ? '+' : '';
  return {
    pct: Number(pct.toFixed(1)),
    label: sign + pct.toFixed(1) + '%',
    status: pct > 0 ? 'Up' : (pct < 0 ? 'Down' : 'Flat')
  };
}

function computeReconciliation(salesEntries, purchaseEntries, expenseEntries, tallyDoc) {
  var cashSales = 0;
  var upiSales = 0;
  (salesEntries || []).forEach(function(s) {
    var amt = Number(s.totalAmount || 0);
    if (normalizePaymentMethod(s.paymentMethod) === 'ONLINE') upiSales += amt;
    else cashSales += amt;
  });

  var cashPurchases = 0;
  var upiPurchases = 0;
  (purchaseEntries || []).forEach(function(p) {
    var amt = Number(p.amount || 0);
    if (normalizePaymentMethod(p.payMode) === 'ONLINE') upiPurchases += amt;
    else cashPurchases += amt;
  });

  var cashExpenses = 0;
  var upiExpenses = 0;
  (expenseEntries || []).forEach(function(ex) {
    var amt = Number(ex.amount || 0);
    if (normalizePaymentMethod(ex.payMode) === 'ONLINE') upiExpenses += amt;
    else cashExpenses += amt;
  });

  var openingCash = Number((tallyDoc && tallyDoc.openingCash) || 0);
  var cashCounted = Number((tallyDoc && tallyDoc.cashCounted) || 0);
  var upiReceived = Number((tallyDoc && tallyDoc.upiReceived) || 0);

  var expectedMeraGalla = round2(openingCash + cashSales - cashExpenses - cashPurchases);
  var expectedUpi = round2(upiSales - upiExpenses - upiPurchases);
  var cashDiff = round2(cashCounted - expectedMeraGalla);
  var upiDiff = round2(upiReceived - expectedUpi);
  var totalDiff = round2(cashDiff + upiDiff);

  return {
    openingCash: round2(openingCash),
    cashSales: round2(cashSales),
    upiSales: round2(upiSales),
    totalSales: round2(cashSales + upiSales),
    cashPurchases: round2(cashPurchases),
    upiPurchases: round2(upiPurchases),
    cashExpenses: round2(cashExpenses),
    upiExpenses: round2(upiExpenses),
    expectedMeraGalla: expectedMeraGalla,
    expectedUpi: expectedUpi,
    cashCounted: round2(cashCounted),
    upiReceived: round2(upiReceived),
    cashDiff: cashDiff,
    upiDiff: upiDiff,
    totalDiff: totalDiff,
    isMatched: Math.abs(cashDiff) < 0.01 && Math.abs(upiDiff) < 0.01
  };
}

function computeAnalyticsFromEntries(salesEntries, purchaseEntries, expenseEntries, anchorDateStr, fromTime, toTime) {
  var filteredSales = filterByTimePeriod(salesEntries, fromTime, toTime);

  var sameDayPrevStr = shiftDateStr(anchorDateStr, -7);
  var monSunWeek = getMonSunWeekRange(anchorDateStr);
  var prevMonSunStart = shiftDateStr(monSunWeek.start, -7);
  var prevMonSunEnd = shiftDateStr(monSunWeek.end, -7);
  var curMonthStart = shiftDateStr(anchorDateStr, -29);
  var prevMonthStart = shiftDateStr(anchorDateStr, -59);
  var prevMonthEnd = shiftDateStr(anchorDateStr, -30);

  var curDayRev = 0, prevSameDayRev = 0;
  var curWeekRev = 0, prevWeekRev = 0;
  var curMonthRev = 0, prevMonthRev = 0;
  var curDayCash = 0, curDayUpi = 0;

  filteredSales.forEach(function(e) {
    var d = e.dateStr;
    var amt = Number(e.totalAmount || 0);
    var isOnline = normalizePaymentMethod(e.paymentMethod) === 'ONLINE';
    if (d === anchorDateStr) {
      curDayRev += amt;
      if (isOnline) curDayUpi += amt;
      else curDayCash += amt;
    }
    if (d === sameDayPrevStr) prevSameDayRev += amt;
    if (d >= monSunWeek.start && d <= monSunWeek.end) curWeekRev += amt;
    if (d >= prevMonSunStart && d <= prevMonSunEnd) prevWeekRev += amt;
    if (d >= curMonthStart && d <= anchorDateStr) curMonthRev += amt;
    if (d >= prevMonthStart && d <= prevMonthEnd) prevMonthRev += amt;
  });

  var curDayPur = 0, curWeekPur = 0, curMonthPur = 0;
  (purchaseEntries || []).forEach(function(p) {
    var d = p.dateStr;
    var amt = Number(p.amount || 0);
    if (d === anchorDateStr) curDayPur += amt;
    if (d >= monSunWeek.start && d <= monSunWeek.end) curWeekPur += amt;
    if (d >= curMonthStart && d <= anchorDateStr) curMonthPur += amt;
  });

  var curDayPersExp = 0, curDayOperExp = 0;
  var curWeekPersExp = 0, curWeekOperExp = 0;
  var curMonthPersExp = 0, curMonthOperExp = 0;

  (expenseEntries || []).forEach(function(ex) {
    var d = ex.dateStr;
    var amt = Number(ex.amount || 0);
    var isPers = String(ex.expenseType || '').toUpperCase() === 'PERSONAL';
    if (d === anchorDateStr) {
      if (isPers) curDayPersExp += amt;
      else curDayOperExp += amt;
    }
    if (d >= monSunWeek.start && d <= monSunWeek.end) {
      if (isPers) curWeekPersExp += amt;
      else curWeekOperExp += amt;
    }
    if (d >= curMonthStart && d <= anchorDateStr) {
      if (isPers) curMonthPersExp += amt;
      else curMonthOperExp += amt;
    }
  });

  var curDayExpTotal = curDayPersExp + curDayOperExp;
  var curWeekExpTotal = curWeekPersExp + curWeekOperExp;
  var curMonthExpTotal = curMonthPersExp + curMonthOperExp;

  return {
    anchorDate: anchorDateStr,
    weekRange: monSunWeek,
    sameDayLastWeek: calcGrowth(curDayRev, prevSameDayRev),
    lastWeek: calcGrowth(curWeekRev, prevWeekRev),
    lastMonth: calcGrowth(curMonthRev, prevMonthRev),
    channels: {
      dailyCash: round2(curDayCash),
      dailyUpi: round2(curDayUpi)
    },
    profit: {
      daily: {
        sales: round2(curDayRev),
        purchases: round2(curDayPur),
        personalExpenses: round2(curDayPersExp),
        operationalExpenses: round2(curDayOperExp),
        totalExpenses: round2(curDayExpTotal),
        netProfit: round2(curDayRev - curDayPur - curDayExpTotal)
      },
      weekly: {
        start: monSunWeek.start,
        end: monSunWeek.end,
        sales: round2(curWeekRev),
        purchases: round2(curWeekPur),
        personalExpenses: round2(curWeekPersExp),
        operationalExpenses: round2(curWeekOperExp),
        totalExpenses: round2(curWeekExpTotal),
        netProfit: round2(curWeekRev - curWeekPur - curWeekExpTotal)
      },
      monthly: {
        sales: round2(curMonthRev),
        purchases: round2(curMonthPur),
        personalExpenses: round2(curMonthPersExp),
        operationalExpenses: round2(curMonthOperExp),
        totalExpenses: round2(curMonthExpTotal),
        netProfit: round2(curMonthRev - curMonthPur - curMonthExpTotal)
      }
    }
  };
}

// --- INVENTORY ROUTES ---
app.get('/api/inventory', async function(req, res) {
  try {
    var items = await InventoryStock.find({}).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({ inventory: items });
  } catch (err) {
    res.status(500).json({ error: 'Inventory fetch failed' });
  }
});

app.post('/api/inventory', async function(req, res) {
  try {
    var body = req.body || {};
    var rawProduct = String(body.product || body.productName || '').trim();
    var qty = Number(body.qty);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if (!rawProduct || isNaN(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Invalid product or qty' });
    }

    var savedItem = await addStockToInventory(rawProduct, qty, note, dateStr, body.price);
    res.status(201).json({ success: true, item: savedItem });
  } catch (err) {
    res.status(500).json({ error: 'Stock add failed' });
  }
});

app.patch('/api/inventory/:id', async function(req, res) {
  try {
    var body = req.body || {};
    var item = await InventoryStock.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Not found' });
    if (body.stockQty !== undefined) item.stockQty = Math.max(0, Number(body.stockQty) || 0);
    if (body.note !== undefined) item.note = String(body.note || '').trim();
    item.updatedAt = new Date();
    await item.save();
    res.json({ success: true, item: item });
  } catch (err) {
    res.status(500).json({ error: 'Stock update failed' });
  }
});

app.delete('/api/inventory/:id', async function(req, res) {
  try {
    await InventoryStock.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Stock delete failed' });
  }
});

// --- EXPENSE ROUTES ---
app.get('/api/expenses', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date).slice(0, 10);
    if (req.query.type) filter.expenseType = String(req.query.type).toUpperCase();
    var expenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    res.json({ expenses: expenses });
  } catch (err) {
    res.status(500).json({ error: 'Expense fetch failed' });
  }
});

app.post('/api/expenses', async function(req, res) {
  try {
    var body = req.body || {};
    var expenseType = String(body.expenseType || '').trim().toUpperCase();
    var title = String(body.title || body.rawName || '').trim();
    var amount = Number(body.amount);
    var payMode = normalizePaymentMethod(body.payMode);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if ((expenseType !== 'PERSONAL' && expenseType !== 'OPERATIONAL') || !title || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid expense fields' });
    }

    var created = new ExpenseEntry({
      expenseType: expenseType,
      title: title,
      amount: round2(amount),
      payMode: payMode,
      note: note,
      dateStr: dateStr
    });
    await created.save();
    res.status(201).json({ success: true, expense: created });
  } catch (err) {
    res.status(500).json({ error: 'Expense save failed' });
  }
});

app.delete('/api/expenses/:id', async function(req, res) {
  try {
    await ExpenseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Expense delete failed' });
  }
});

// --- LEDGER ROUTES ---
app.post('/api/ledger', async function(req, res) {
  try {
    var items = req.body && req.body.items;
    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart empty' });
    }

    var totalAmount = 0;
    var totalQty = 0;
    var formattedItems = items.map(function(item) {
      var price = Number(item.price) || 0;
      var qty = Number(item.qty) || 0;
      var gross = price * qty;
      var markdown = Math.max(0, Math.min(gross, Number(item.markdown) || 0));
      var subtotal = Math.max(0, gross - markdown);
      totalAmount += subtotal;
      totalQty += qty;
      return {
        name: resolveMenuItemName(item.name, price),
        price: price,
        qty: qty,
        markdown: markdown,
        subtotal: subtotal
      };
    });

    var entry = new LedgerEntry({
      items: formattedItems,
      paymentMethod: paymentMethod,
      totalAmount: round2(totalAmount),
      totalQty: totalQty,
      dateStr: getISTDateString()
    });

    await entry.save();
    await deductSoldItemsFromInventory(items);
    res.status(201).json({ success: true, entry: entry });
  } catch (err) {
    res.status(500).json({ error: 'Ledger save failed' });
  }
});

app.get('/api/ledger', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    entries = filterByTimePeriod(entries, req.query.fromTime, req.query.toTime).map(function(entry) {
      return Object.assign({}, entry, {
        paymentMethod: normalizePaymentMethod(entry.paymentMethod),
        items: (entry.items || []).map(function(i) {
          return Object.assign({}, i, {
            name: resolveMenuItemName(i.name, i.price),
            markdown: Number(i.markdown || 0)
          });
        })
      });
    });
    res.json({ entries: entries });
  } catch (err) {
    res.status(500).json({ error: 'Ledger fetch failed' });
  }
});

// --- PURCHASE ROUTES ---
app.post('/api/purchases', async function(req, res) {
  try {
    var body = req.body || {};
    var rawProduct = String(body.product || body.rawName || '').trim();
    var qty = Number(body.qty);
    if (isNaN(qty) || qty <= 0) qty = 1;
    var amount = Number(body.amount);
    var payMode = normalizePaymentMethod(body.payMode);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if (!rawProduct || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Invalid purchase fields' });
    }

    var meta = resolveProductKeyAndMeta(rawProduct, body.price);
    var displayLabel = body.rawName ? String(body.rawName).trim() : meta.productName;

    var purchase = new PurchaseEntry({
      productKey: meta.productKey,
      rawName: displayLabel,
      qty: qty,
      amount: round2(amount),
      payMode: payMode,
      note: note,
      dateStr: dateStr
    });

    await purchase.save();
    var updatedInventory = await addStockToInventory(rawProduct, qty, note, dateStr, body.price);

    res.status(201).json({ success: true, purchase: purchase, inventoryItem: updatedInventory });
  } catch (err) {
    res.status(500).json({ error: 'Purchase save failed' });
  }
});

app.get('/api/purchases', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);
    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    res.json({ purchases: purchases });
  } catch (err) {
    res.status(500).json({ error: 'Purchase fetch failed' });
  }
});

app.delete('/api/purchases/:id', async function(req, res) {
  try {
    var existing = await PurchaseEntry.findById(req.params.id);
    if (existing && existing.productKey && existing.qty > 0) {
      await addStockToInventory(existing.productKey, -Number(existing.qty), '', existing.dateStr);
    }
    await PurchaseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Purchase delete failed' });
  }
});

// --- TALLY & RECONCILIATION ROUTES ---
app.get('/api/tally', async function(req, res) {
  try {
    var dateStr = req.query.date ? String(req.query.date).slice(0, 10) : getISTDateString();
    var tally = await TallyEntry.findOne({ dateStr: dateStr }).lean();
    var sales = await LedgerEntry.find({ dateStr: dateStr }).lean();
    var purchases = await PurchaseEntry.find({ dateStr: dateStr }).lean();
    var expenses = await ExpenseEntry.find({ dateStr: dateStr }).lean();
    var recon = computeReconciliation(sales, purchases, expenses, tally);
    res.json({ tally: tally || null, reconciliation: recon });
  } catch (err) {
    res.status(500).json({ error: 'Tally fetch failed' });
  }
});

app.post('/api/tally', async function(req, res) {
  try {
    var body = req.body || {};
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();
    var openingCash = round2(body.openingCash);
    var cashCounted = round2(body.cashCounted);
    var upiReceived = round2(body.upiReceived);
    var note = String(body.note || '').trim();

    var updated = await TallyEntry.findOneAndUpdate(
      { dateStr: dateStr },
      {
        $set: {
          dateStr: dateStr,
          openingCash: openingCash,
          cashCounted: cashCounted,
          upiReceived: upiReceived,
          note: note,
          updatedAt: new Date()
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    var sales = await LedgerEntry.find({ dateStr: dateStr }).lean();
    var purchases = await PurchaseEntry.find({ dateStr: dateStr }).lean();
    var expenses = await ExpenseEntry.find({ dateStr: dateStr }).lean();
    var recon = computeReconciliation(sales, purchases, expenses, updated);

    res.json({ success: true, tally: updated, reconciliation: recon });
  } catch (err) {
    res.status(500).json({ error: 'Tally save failed' });
  }
});

// --- RUQ_KAR (CREDIT TAB) ROUTES ---
app.get('/api/ruq-kar', async function(req, res) {
  try {
    var filter = {};
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    var accounts = await RuqKarAccount.find(filter).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({ accounts: accounts });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar fetch failed' });
  }
});

app.post('/api/ruq-kar', async function(req, res) {
  try {
    var body = req.body || {};
    var customerName = String(body.customerName || '').trim();
    var phone = String(body.phone || '').trim();
    if (!customerName) return res.status(400).json({ error: 'Name required' });

    var existing = await RuqKarAccount.findOne({
      customerName: new RegExp('^' + customerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'),
      status: 'OPEN'
    });

    if (existing) {
      if (phone) existing.phone = phone;
      existing.updatedAt = new Date();
      await existing.save();
      return res.status(200).json({ success: true, account: existing });
    }

    var created = new RuqKarAccount({
      customerName: customerName,
      phone: phone,
      status: 'OPEN',
      items: [],
      totalAmount: 0,
      totalQty: 0,
      dateStr: getISTDateString()
    });
    await created.save();
    res.status(201).json({ success: true, account: created });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar create failed' });
  }
});

app.post('/api/ruq-kar/:id/items', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });
    if (account.status === 'SETTLED') return res.status(400).json({ error: 'Already settled' });

    var incomingItems = (req.body && req.body.items) || [];
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return res.status(400).json({ error: 'No items' });
    }

    var merged = account.items.map(function(i) {
      return {
        itemId: i.itemId,
        name: resolveMenuItemName(i.name, i.price),
        price: Number(i.price) || 0,
        qty: Number(i.qty) || 0,
        markdown: Number(i.markdown) || 0,
        subtotal: Number(i.subtotal) || 0,
        addedAt: i.addedAt || new Date()
      };
    });

    incomingItems.forEach(function(inc) {
      var price = Number(inc.price) || 0;
      var qty = Number(inc.qty) || 0;
      var md = Number(inc.markdown) || 0;
      if (qty <= 0) return;
      var name = resolveMenuItemName(inc.name, price);
      var keyId = String(inc.itemId || inc.id || (name.toLowerCase() + '-' + price));

      var found = merged.find(function(m) {
        var mKey = String(m.itemId || (m.name.toLowerCase() + '-' + m.price));
        return mKey === keyId && Number(m.price) === price;
      });

      if (found) {
        found.qty += qty;
        found.markdown = Math.max(0, Math.min(found.price * found.qty, Number(found.markdown || 0) + md));
        found.subtotal = Math.max(0, (found.price * found.qty) - found.markdown);
      } else {
        var gross = price * qty;
        var clampedMd = Math.max(0, Math.min(gross, md));
        merged.push({
          itemId: keyId,
          name: name,
          price: price,
          qty: qty,
          markdown: clampedMd,
          subtotal: Math.max(0, gross - clampedMd),
          addedAt: new Date()
        });
      }
    });

    var norm = normalizeRuqKarItems(merged);
    account.items = norm.items;
    account.totalAmount = norm.totalAmount;
    account.totalQty = norm.totalQty;
    account.updatedAt = new Date();
    await account.save();

    res.json({ success: true, account: account });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar add failed' });
  }
});

app.patch('/api/ruq-kar/:id/items', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });
    var norm = normalizeRuqKarItems((req.body && req.body.items) || []);
    account.items = norm.items;
    account.totalAmount = norm.totalAmount;
    account.totalQty = norm.totalQty;
    account.updatedAt = new Date();
    await account.save();
    res.json({ success: true, account: account });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar update failed' });
  }
});

app.post('/api/ruq-kar/:id/settle', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Not found' });

    var norm = normalizeRuqKarItems(account.items);
    if (norm.items.length === 0 || norm.totalQty <= 0) {
      return res.status(400).json({ error: 'Nothing to settle' });
    }

    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);

    var ledgerItems = norm.items.map(function(i) {
      return {
        name: resolveMenuItemName(i.name, i.price),
        price: i.price,
        qty: i.qty,
        markdown: i.markdown,
        subtotal: i.subtotal
      };
    });

    var ledgerEntry = new LedgerEntry({
      items: ledgerItems,
      paymentMethod: paymentMethod,
      totalAmount: norm.totalAmount,
      totalQty: norm.totalQty,
      dateStr: getISTDateString()
    });
    await ledgerEntry.save();
    await deductSoldItemsFromInventory(norm.items);

    account.status = 'SETTLED';
    account.settledAt = new Date();
    account.updatedAt = new Date();
    await account.save();

    res.json({ success: true, ledgerEntry: ledgerEntry, account: account });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar settle failed' });
  }
});

app.delete('/api/ruq-kar/:id', async function(req, res) {
  try {
    await RuqKarAccount.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Ruq_Kar delete failed' });
  }
});

// --- GROWTH & PROFIT ROUTES ---
app.get('/api/ledger/growth', async function(req, res) {
  try {
    var anchorDate = req.query.date ? String(req.query.date) : getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var min30 = shiftDateStr(anchorDate, -29);
    var salesEntries = await LedgerEntry.find({ dateStr: { $gte: minDate, $lte: anchorDate } }).lean();
    var purchaseEntries = await PurchaseEntry.find({ dateStr: { $gte: min30, $lte: anchorDate } }).lean();
    var expenseEntries = await ExpenseEntry.find({ dateStr: { $gte: min30, $lte: anchorDate } }).lean();

    var analytics = computeAnalyticsFromEntries(
      salesEntries,
      purchaseEntries,
      expenseEntries,
      anchorDate,
      req.query.fromTime,
      req.query.toTime
    );
    res.json(analytics);
  } catch (err) {
    res.status(500).json({ error: 'Analytics failed' });
  }
});

app.delete('/api/ledger/:id', async function(req, res) {
  try {
    await LedgerEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Delete failed' });
  }
});

// --- VISUAL EXCEL EXPORT ---
app.get('/api/ledger/export', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);

    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    entries = filterByTimePeriod(entries, req.query.fromTime, req.query.toTime);

    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    var filteredExpenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();

    var anchorDate = req.query.date ? String(req.query.date) : getISTDateString();
    var tallyDoc = await TallyEntry.findOne({ dateStr: anchorDate }).lean();
    var recon = computeReconciliation(entries, purchases, filteredExpenses, tallyDoc);

    var minDate = shiftDateStr(anchorDate, -59);
    var min30 = shiftDateStr(anchorDate, -29);
    var growthSales = await LedgerEntry.find({ dateStr: { $gte: minDate, $lte: anchorDate } }).lean();
    var growthPurchases = await PurchaseEntry.find({ dateStr: { $gte: min30, $lte: anchorDate } }).lean();
    var growthExpenses = await ExpenseEntry.find({ dateStr: { $gte: min30, $lte: anchorDate } }).lean();

    var analytics = computeAnalyticsFromEntries(
      growthSales,
      growthPurchases,
      growthExpenses,
      anchorDate,
      req.query.fromTime,
      req.query.toTime
    );

    var totalBills = entries.length;
    var totalQty = 0;
    var totalRevenue = 0;
    var totalMarkdown = 0;
    var itemMap = {};
    var categoryMap = {};

    entries.forEach(function(entry) {
      totalQty += Number(entry.totalQty || 0);
      totalRevenue += Number(entry.totalAmount || 0);
      (entry.items || []).forEach(function(i) {
        var exactName = resolveMenuItemName(i.name, i.price);
        var priceNum = Number(i.price) || 0;
        var qtyNum = Number(i.qty) || 0;
        var mdNum = Number(i.markdown) || 0;
        var subNum = typeof i.subtotal === 'number' ? Number(i.subtotal) : Math.max(0, (priceNum * qtyNum) - mdNum);
        totalMarkdown += mdNum;

        var key = exactName + ' (₹' + priceNum + ')';
        if (!itemMap[key]) {
          itemMap[key] = { name: exactName, price: priceNum, qty: 0, markdown: 0, revenue: 0 };
        }
        itemMap[key].qty += qtyNum;
        itemMap[key].markdown += mdNum;
        itemMap[key].revenue += subNum;

        var cat = getItemCategory(exactName);
        if (!categoryMap[cat]) {
          categoryMap[cat] = { category: cat, itemsSet: {}, qty: 0, markdown: 0, revenue: 0 };
        }
        categoryMap[cat].itemsSet[exactName] = true;
        categoryMap[cat].qty += qtyNum;
        categoryMap[cat].markdown += mdNum;
        categoryMap[cat].revenue += subNum;
      });
    });

    var totalPurchaseCost = purchases.reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);
    var filteredPersonalExp = 0;
    var filteredOperationalExp = 0;
    filteredExpenses.forEach(function(ex) {
      var amt = Number(ex.amount || 0);
      if (String(ex.expenseType || '').toUpperCase() === 'PERSONAL') filteredPersonalExp += amt;
      else filteredOperationalExp += amt;
    });
    var periodProfit = round2(totalRevenue - totalPurchaseCost - filteredPersonalExp - filteredOperationalExp);
    var abv = totalBills > 0 ? round2(totalRevenue / totalBills) : 0;
    var upt = totalBills > 0 ? round2(totalQty / totalBills) : 0;

    var workbook = new ExcelJS.Workbook();
    workbook.creator = 'Cafe POS & Ledger';
    workbook.created = new Date();

    // TAB 1: DASHBOARD & RECONCILIATION
    var summarySheet = workbook.addWorksheet('Dashboard', {
      views: [{ showGridLines: true, state: 'frozen', ySplit: 2 }]
    });

    summarySheet.columns = [
      { width: 28 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 18 }
    ];

    var titleRow = summarySheet.addRow(['CAFE ACCOUNTANCY & TALLY DASHBOARD']);
    summarySheet.mergeCells('A1:E1');
    titleRow.height = 30;
    titleRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var subRow = summarySheet.addRow([(req.query.date || 'ALL DATES') + '  |  ' + (req.query.fromTime || '00:00') + ' - ' + (req.query.toTime || '23:59')]);
    summarySheet.mergeCells('A2:E2');
    subRow.height = 20;
    subRow.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF334155' } };
    subRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    summarySheet.addRow([]).height = 8;

    // CASH & UPI RECONCILIATION MATRIX
    var reconHead = summarySheet.addRow(['CHANNEL RECONCILIATION', 'EXPECTED (₹)', 'ACTUAL (₹)', 'DIFF (₹)', 'STATUS']);
    reconHead.height = 24;
    reconHead.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var reconRows = [
      ['MeraGalla (Cash Drawer)', recon.expectedMeraGalla, recon.cashCounted, recon.cashDiff, Math.abs(recon.cashDiff) < 0.01 ? 'MATCHED' : 'MISMATCH'],
      ['UPI (Online Account)', recon.expectedUpi, recon.upiReceived, recon.upiDiff, Math.abs(recon.upiDiff) < 0.01 ? 'MATCHED' : 'MISMATCH'],
      ['TOTAL LIQUIDITY', round2(recon.expectedMeraGalla + recon.expectedUpi), round2(recon.cashCounted + recon.upiReceived), recon.totalDiff, recon.isMatched ? 'PERFECT' : 'CHECK']
    ];

    reconRows.forEach(function(r, idx) {
      var row = summarySheet.addRow(r);
      row.height = 23;
      var isTotal = idx === 2;
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isTotal ? 'FFFEF3C7' : 'FFF8FAFC' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: colNumber === 1 ? 'left' : 'center' };
        var color = 'FF0F172A';
        if (colNumber === 4 || colNumber === 5) {
          color = Math.abs(Number(r[3])) < 0.01 ? 'FF059669' : 'FFDC2626';
        }
        cell.font = { bold: isTotal || colNumber >= 4, size: 11, color: { argb: color } };
      });
    });

    summarySheet.addRow([]).height = 10;

    // COMPACT KPI TABLE
    var kpiHeader = summarySheet.addRow(['METRIC', 'CASH (₹)', 'UPI (₹)', 'TOTAL (₹)', 'STATUS']);
    kpiHeader.height = 24;
    kpiHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var kpiRows = [
      ['Opening Cash', recon.openingCash, 0, recon.openingCash, 'OPENING'],
      ['Gross Sales', recon.cashSales, recon.upiSales, totalRevenue, totalBills + ' BILLS'],
      ['Raw Purchases', recon.cashPurchases, recon.upiPurchases, totalPurchaseCost, 'STOCK'],
      ['Expenses (Pers + Oper)', recon.cashExpenses, recon.upiExpenses, round2(filteredPersonalExp + filteredOperationalExp), 'OUTFLOW'],
      ['Net Period Profit', round2(recon.cashSales - recon.cashPurchases - recon.cashExpenses), round2(recon.upiSales - recon.upiPurchases - recon.upiExpenses), periodProfit, periodProfit >= 0 ? 'PROFIT' : 'LOSS'],
      ['Daily / Weekly / 30d Profit', analytics.profit.daily.netProfit, analytics.profit.weekly.netProfit, analytics.profit.monthly.netProfit, 'D / W / M'],
      ['ABV / UPT / Growth', abv, upt, analytics.lastWeek.label, analytics.lastWeek.status]
    ];

    kpiRows.forEach(function(r, idx) {
      var row = summarySheet.addRow(r);
      row.height = 22;
      var bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: colNumber === 1 ? 'left' : 'center' };
        cell.font = { bold: colNumber === 1 || colNumber === 4, size: 10.5, color: { argb: 'FF0F172A' } };
      });
    });

    summarySheet.addRow([]).height = 10;

    // ITEM PERFORMANCE WITH VISUAL BARS
    var itemHeader = summarySheet.addRow(['ITEM', 'RATE (₹)', 'QTY', 'MARKDOWN (₹)', 'REVENUE (₹)']);
    itemHeader.height = 24;
    itemHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var itemStartRow = itemHeader.number + 1;
    var itemList = Object.values(itemMap).sort(function(a, b) { return b.revenue - a.revenue; });
    itemList.forEach(function(it) {
      var r = summarySheet.addRow([it.name, it.price, it.qty, it.markdown, it.revenue]);
      r.height = 21;
      r.eachCell(function(cell, colNumber) {
        cell.font = { size: 10.5, color: { argb: 'FF0F172A' }, bold: colNumber === 5 };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: colNumber === 1 ? 'left' : 'center' };
      });
    });

    var itemEndRow = summarySheet.lastRow.number;
    if (itemEndRow >= itemStartRow) {
      summarySheet.addConditionalFormatting({
        ref: 'E' + itemStartRow + ':E' + itemEndRow,
        rules: [{
          type: 'dataBar',
          cfvo: [{ type: 'min' }, { type: 'max' }],
          color: { argb: 'FF10B981' }
        }]
      });
      summarySheet.addConditionalFormatting({
        ref: 'C' + itemStartRow + ':C' + itemEndRow,
        rules: [{
          type: 'dataBar',
          cfvo: [{ type: 'min' }, { type: 'max' }],
          color: { argb: 'FF3B82F6' }
        }]
      });
    }

    // TAB 2: CATEGORY SUMMARY
    var catSheet = workbook.addWorksheet('Categories', { views: [{ state: 'frozen', ySplit: 2 }] });
    catSheet.columns = [
      { width: 20 },
      { width: 16 },
      { width: 18 },
      { width: 20 },
      { width: 16 }
    ];
    var catTitle = catSheet.addRow(['CATEGORY MIX']);
    catSheet.mergeCells('A1:E1');
    catTitle.height = 28;
    catTitle.getCell(1).font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    catTitle.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    catTitle.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var catHeader = catSheet.addRow(['CATEGORY', 'QTY', 'MARKDOWN (₹)', 'REVENUE (₹)', 'SHARE %']);
    catHeader.height = 24;
    catHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    var catStart = catHeader.number + 1;
    Object.values(categoryMap).sort(function(a, b) { return b.revenue - a.revenue; }).forEach(function(c, idx) {
      var share = totalRevenue > 0 ? Number(((c.revenue / totalRevenue) * 100).toFixed(1)) : 0;
      var row = catSheet.addRow([c.category, c.qty, c.markdown, c.revenue, share]);
      row.height = 22;
      row.eachCell(function(cell, col) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: col === 1 ? 'left' : 'center' };
      });
    });
    var catEnd = catSheet.lastRow.number;
    if (catEnd >= catStart) {
      catSheet.addConditionalFormatting({
        ref: 'E' + catStart + ':E' + catEnd,
        rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF0EA5E9' } }]
      });
    }

    // TAB 3: SALES LEDGER
    var ledgerSheet = workbook.addWorksheet('Sales', { views: [{ state: 'frozen', ySplit: 1 }] });
    ledgerSheet.columns = [
      { header: 'DATE', key: 'date', width: 14 },
      { header: 'TIME', key: 'time', width: 12 },
      { header: 'MODE', key: 'method', width: 12 },
      { header: 'ITEMS', key: 'items', width: 46 },
      { header: 'QTY', key: 'qty', width: 10 },
      { header: 'AMOUNT (₹)', key: 'amount', width: 15 }
    ];
    ledgerSheet.getRow(1).eachCell(function(cell) {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    entries.forEach(function(entry, idx) {
      var mode = normalizePaymentMethod(entry.paymentMethod);
      var timeStr = new Date(entry.createdAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
      });
      var itemsText = (entry.items || []).map(function(i) {
        return resolveMenuItemName(i.name, i.price) + ' x' + i.qty;
      }).join(', ');
      var row = ledgerSheet.addRow({
        date: entry.dateStr,
        time: timeStr,
        method: mode,
        items: itemsText,
        qty: entry.totalQty,
        amount: entry.totalAmount
      });
      row.eachCell(function(cell, col) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC' } };
        if (col === 3) {
          cell.font = { bold: true, color: { argb: mode === 'ONLINE' ? 'FF0284C7' : 'FF059669' } };
        }
        cell.alignment = { vertical: 'middle', horizontal: col === 4 ? 'left' : 'center' };
      });
    });

    // TAB 4: PURCHASES
    var purSheet = workbook.addWorksheet('Purchases', { views: [{ state: 'frozen', ySplit: 1 }] });
    purSheet.columns = [
      { header: 'DATE', key: 'date', width: 14 },
      { header: 'PRODUCT', key: 'rawName', width: 24 },
      { header: 'QTY', key: 'qty', width: 10 },
      { header: 'MODE', key: 'payMode', width: 12 },
      { header: 'NOTE', key: 'note', width: 26 },
      { header: 'COST (₹)', key: 'amount', width: 15 }
    ];
    purSheet.getRow(1).eachCell(function(cell) {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    purchases.forEach(function(p) {
      purSheet.addRow({
        date: p.dateStr,
        rawName: p.rawName,
        qty: Number(p.qty || 1),
        payMode: normalizePaymentMethod(p.payMode),
        note: p.note || '-',
        amount: Number(p.amount || 0)
      });
    });

    // TAB 5: EXPENSES
    var expSheet = workbook.addWorksheet('Expenses', { views: [{ state: 'frozen', ySplit: 1 }] });
    expSheet.columns = [
      { header: 'DATE', key: 'date', width: 14 },
      { header: 'TYPE', key: 'expenseType', width: 16 },
      { header: 'ITEM', key: 'title', width: 24 },
      { header: 'MODE', key: 'payMode', width: 12 },
      { header: 'NOTE', key: 'note', width: 24 },
      { header: 'AMOUNT (₹)', key: 'amount', width: 15 }
    ];
    expSheet.getRow(1).eachCell(function(cell) {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    filteredExpenses.forEach(function(ex) {
      expSheet.addRow({
        date: ex.dateStr,
        expenseType: String(ex.expenseType || '').toUpperCase(),
        title: ex.title,
        payMode: normalizePaymentMethod(ex.payMode),
        note: ex.note || '-',
        amount: Number(ex.amount || 0)
      });
    });

    var fileName = 'Cafe_Accountancy_' + (req.query.date || 'All') + '.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="' + fileName + '"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: 'Excel export failed' });
  }
});

// --- FRONTEND CLIENT SCRIPT ---
app.get('/app.js', function(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(
    'var MENU_ITEMS = ' + JSON.stringify(MENU_ITEMS) + ';\n' +
    `
var STORAGE_KEY = 'cafe_ledger_v2';
var PURCHASE_STORAGE_KEY = 'cafe_purchase_v2';
var EXPENSE_STORAGE_KEY = 'cafe_expense_v2';
var TALLY_STORAGE_KEY = 'cafe_tally_v2';
var RUQ_KAR_STORAGE_KEY = 'cafe_ruqkar_v2';
var INVENTORY_STORAGE_KEY = 'cafe_inventory_v2';

var cart = {};
var activeMdItemId = null;
var pendingPayContext = null;
var ruqKarAccounts = [];
var selectedRuqKarId = null;
var inventoryItems = [];
var currentTallyState = {
  cashSales: 0,
  upiSales: 0,
  cashPurchases: 0,
  upiPurchases: 0,
  cashExpenses: 0,
  upiExpenses: 0,
  expectedMeraGalla: 0,
  expectedUpi: 0
};

function byId(id) { return document.getElementById(id); }
function setText(id, text) { var el = byId(id); if (el) el.textContent = text; }
function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function fmtMoney(n) {
  var v = round2(n);
  return (v % 1 === 0) ? String(v) : v.toFixed(2);
}

function getTodayIST() {
  var ist = new Date(Date.now() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
}

function getISTTimeHHMM(dateStr) {
  var ist = new Date(new Date(dateStr).getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(11, 16);
}

function getLocal(key, defVal) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defVal;
  } catch (e) { return defVal; }
}

function setLocal(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}

function dedupeById(serverList, localList) {
  var map = {};
  (localList || []).forEach(function(item) { if (item && item._id) map[String(item._id)] = item; });
  (serverList || []).forEach(function(item) { if (item && item._id) map[String(item._id)] = item; });
  return Object.values(map).sort(function(a, b) {
    return new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0);
  });
}

function normalizeMode(m) {
  var v = String(m || '').toUpperCase();
  return (v === 'ONLINE' || v === 'UPI') ? 'ONLINE' : 'CASH';
}

// --- INVENTORY ---
function findMenuItemByAny(idOrName, price) {
  var target = String(idOrName || '').toLowerCase();
  return MENU_ITEMS.find(function(m) {
    return m.id === target || (m.name.toLowerCase() === target && (price ? Number(m.price) === Number(price) : true));
  }) || null;
}

function getStockForMenuItem(item) {
  var found = inventoryItems.find(function(inv) {
    return inv.productKey === item.id ||
      (inv.productName && inv.productName.toLowerCase() === item.name.toLowerCase() && Number(inv.price || 0) === Number(item.price));
  });
  return found ? Number(found.stockQty || 0) : null;
}

function mergeInventory(serverList, localList) {
  var map = {};
  (localList || []).forEach(function(i) { map[i.productKey || i._id] = Object.assign({}, i); });
  (serverList || []).forEach(function(i) { map[i.productKey || i._id] = Object.assign({}, i); });
  return Object.values(map).sort(function(a, b) { return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0); });
}

function addInventoryLocally(productKey, productName, price, qty, note, dateStr) {
  var addQty = Number(qty) || 0;
  if (addQty === 0) return;
  var list = getLocal(INVENTORY_STORAGE_KEY, []);
  if (list.length === 0 && inventoryItems.length > 0) list = inventoryItems.slice();
  var existing = list.find(function(inv) { return inv.productKey === productKey; });
  if (existing) {
    existing.stockQty = Math.max(0, Number(existing.stockQty || 0) + addQty);
    existing.updatedAt = new Date().toISOString();
  } else if (addQty > 0) {
    list.unshift({
      _id: 'local_inv_' + Date.now(),
      productKey: productKey,
      productName: productName,
      price: Number(price || 0),
      stockQty: addQty,
      note: note || '',
      dateStr: dateStr || getTodayIST(),
      updatedAt: new Date().toISOString()
    });
  }
  inventoryItems = list;
  setLocal(INVENTORY_STORAGE_KEY, list);
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();
}

function deductInventoryLocally(soldItems) {
  var list = getLocal(INVENTORY_STORAGE_KEY, []);
  if (list.length === 0 && inventoryItems.length > 0) list = inventoryItems.slice();
  (soldItems || []).forEach(function(sold) {
    var qty = Number(sold.qty) || 0;
    var m = findMenuItemByAny(sold.id || sold.name, sold.price);
    var key = m ? m.id : '';
    var target = list.find(function(inv) { return inv.productKey === key; });
    if (target) {
      target.stockQty = Math.max(0, Number(target.stockQty || 0) - qty);
      target.updatedAt = new Date().toISOString();
    }
  });
  inventoryItems = list;
  setLocal(INVENTORY_STORAGE_KEY, list);
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();
}

function populateProductSelects() {
  var opts = MENU_ITEMS.map(function(m) {
    return '<option value="' + m.id + '">' + m.name + ' (₹' + m.price + ')</option>';
  }).join('');
  ['inv-product-select', 'pur-product-select'].forEach(function(id) {
    var el = byId(id);
    if (el) el.innerHTML = opts;
  });
}

function renderInventoryUI() {
  var tbody = byId('inventory-body');
  var totalSkus = inventoryItems.length;
  var totalUnits = 0;
  var lowCount = 0;
  var maxQty = 1;

  inventoryItems.forEach(function(it) {
    var q = Number(it.stockQty || 0);
    totalUnits += q;
    if (q <= 5) lowCount++;
    if (q > maxQty) maxQty = q;
  });

  setText('inv-stat-skus', String(totalSkus));
  setText('inv-stat-units', String(totalUnits));
  setText('inv-stat-low', String(lowCount));

  if (!tbody) return;
  if (inventoryItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No stock tracked yet</td></tr>';
    return;
  }

  tbody.innerHTML = inventoryItems.map(function(it) {
    var q = Number(it.stockQty || 0);
    var pct = Math.min(100, Math.round((q / Math.max(20, maxQty)) * 100));
    var color = q <= 0 ? '#dc2626' : (q <= 5 ? '#d97706' : '#059669');
    var label = q <= 0 ? 'OUT' : (q <= 5 ? 'LOW' : 'OK');

    return '<tr>' +
      '<td><strong>' + it.productName + '</strong> <span class="muted">₹' + (it.price || 0) + '</span></td>' +
      '<td>' +
        '<div class="bar-wrap">' +
          '<span class="badge" style="background:' + color + '18;color:' + color + ';border:1px solid ' + color + '40;">' + q + ' · ' + label + '</span>' +
          '<div class="mini-bar"><div style="width:' + pct + '%;background:' + color + ';"></div></div>' +
        '</div>' +
      '</td>' +
      '<td class="muted">' + (it.note || '—') + '</td>' +
      '<td>' +
        '<button type="button" class="icon-btn" data-inv-act="dec" data-inv-key="' + it.productKey + '">−</button> ' +
        '<button type="button" class="icon-btn" data-inv-act="inc" data-inv-key="' + it.productKey + '">+</button>' +
      '</td>' +
      '<td><button type="button" class="del-btn" data-inv-del="' + it.productKey + '" data-inv-id="' + (it._id || '') + '">✕</button></td>' +
    '</tr>';
  }).join('');
}

function loadInventory() {
  inventoryItems = mergeInventory([], getLocal(INVENTORY_STORAGE_KEY, []));
  renderInventoryUI();
  fetch('/api/inventory')
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(d) {
      if (d && d.inventory) {
        inventoryItems = mergeInventory(d.inventory, getLocal(INVENTORY_STORAGE_KEY, []));
        setLocal(INVENTORY_STORAGE_KEY, inventoryItems);
        renderInventoryUI();
        renderMenu();
        renderRuqKarMenu();
      }
    }).catch(function() {});
}

// --- POS & MENU ---
function renderMenuInto(containerId, onSelect) {
  var grid = byId(containerId);
  if (!grid) return;
  grid.innerHTML = '';
  MENU_ITEMS.forEach(function(item) {
    var st = getStockForMenuItem(item);
    var stHtml = st !== null
      ? '<span class="stock-dot ' + (st <= 0 ? 'out' : (st <= 5 ? 'low' : 'ok')) + '">' + st + '</span>'
      : '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile-btn';
    btn.innerHTML = stHtml +
      '<span class="tile-name">' + item.name + '</span>' +
      '<span class="tile-price">₹' + item.price + '</span>';
    btn.addEventListener('click', function() { onSelect(item); });
    grid.appendChild(btn);
  });
}

function renderMenu() { renderMenuInto('menu-grid', addToCart); }
function renderRuqKarMenu() { renderMenuInto('rk-menu-grid', addItemToSelectedRuqKar); }

function addToCart(item) {
  if (cart[item.id]) cart[item.id].qty += 1;
  else cart[item.id] = { id: item.id, name: item.name, price: item.price, qty: 1, markdown: 0 };
  renderCart();
}

function updateQty(id, delta) {
  if (!cart[id]) return;
  cart[id].qty += delta;
  if (cart[id].qty <= 0) delete cart[id];
  else if (cart[id].markdown > cart[id].price * cart[id].qty) cart[id].markdown = cart[id].price * cart[id].qty;
  renderCart();
}

function renderCart() {
  var box = byId('cart-items');
  var saveBtn = byId('save-btn');
  if (!box || !saveBtn) return;

  var keys = Object.keys(cart);
  if (keys.length === 0) {
    box.innerHTML = '<div class="empty-box">Tap items to bill</div>';
    setText('cart-qty', '0');
    setText('cart-total', '0');
    saveBtn.disabled = true;
    return;
  }

  var totalQty = 0;
  var totalAmt = 0;
  box.innerHTML = keys.map(function(k) {
    var it = cart[k];
    var gross = it.price * it.qty;
    var md = Math.min(gross, Number(it.markdown || 0));
    var sub = gross - md;
    totalQty += it.qty;
    totalAmt += sub;
    return '<div class="cart-row">' +
      '<div class="cart-meta">' +
        '<strong>' + it.name + '</strong>' +
        '<span>₹' + sub + (md > 0 ? ' <b class="amber">(-₹' + md + ')</b>' : '') + '</span>' +
      '</div>' +
      '<button type="button" class="md-pill ' + (md > 0 ? 'active' : '') + '" data-md="' + it.id + '">' + (md > 0 ? '-₹' + md : 'MD') + '</button>' +
      '<div class="stepper">' +
        '<button type="button" data-act="dec" data-id="' + it.id + '">−</button>' +
        '<span>' + it.qty + '</span>' +
        '<button type="button" data-act="inc" data-id="' + it.id + '">+</button>' +
      '</div>' +
    '</div>';
  }).join('');

  setText('cart-qty', String(totalQty));
  setText('cart-total', fmtMoney(totalAmt));
  saveBtn.disabled = false;
}

// --- PAYMENT MODAL ---
function openPaymentModal(ctx) {
  pendingPayContext = ctx;
  setText('pay-modal-title', ctx.title);
  setText('pay-modal-meta', ctx.meta);
  byId('pay-modal-backdrop').classList.add('open');
}

function closePaymentModal() {
  pendingPayContext = null;
  byId('pay-modal-backdrop').classList.remove('open');
}

function executeSaveWithPaymentMethod(method) {
  var ctx = pendingPayContext;
  closePaymentModal();
  if (!ctx) return;
  var mode = normalizeMode(method);

  if (ctx.source === 'POS') {
    var btn = byId('save-btn');
    if (btn) btn.disabled = true;
    fetch('/api/ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: ctx.items, paymentMethod: mode })
    })
    .then(function(r) { if (!r.ok) throw new Error(); return r.json(); })
    .then(function() {
      deductInventoryLocally(ctx.items);
      cart = {};
      renderCart();
      showToast((mode === 'ONLINE' ? 'UPI' : 'MeraGalla Cash') + ' Saved');
    })
    .catch(function() {
      var list = getLocal(STORAGE_KEY, []);
      var tAmt = ctx.items.reduce(function(a, i) { return a + Number(i.subtotal || 0); }, 0);
      var tQty = ctx.items.reduce(function(a, i) { return a + Number(i.qty || 0); }, 0);
      list.unshift({
        _id: 'local_' + Date.now(),
        items: ctx.items,
        paymentMethod: mode,
        totalAmount: tAmt,
        totalQty: tQty,
        dateStr: getTodayIST(),
        createdAt: new Date().toISOString()
      });
      setLocal(STORAGE_KEY, list);
      deductInventoryLocally(ctx.items);
      cart = {};
      renderCart();
      showToast('Saved Offline (' + mode + ')');
    });
  } else if (ctx.source === 'RUQ_KAR') {
    commitRuqKarSettlement(ctx.account, ctx.payloadItems, mode);
  }
}

// --- TALLY & CASH/UPI RECONCILIATION ---
function getTallyDate() {
  var el = byId('tally-date');
  return (el && el.value) ? el.value : getTodayIST();
}

function updateReconciliationVisuals() {
  var opening = parseFloat(byId('tally-opening-cash').value) || 0;
  var counted = parseFloat(byId('tally-cash-counted').value) || 0;
  var actualUpi = parseFloat(byId('tally-upi-received').value) || 0;

  var expGalla = round2(opening + currentTallyState.cashSales - currentTallyState.cashExpenses - currentTallyState.cashPurchases);
  var expUpi = round2(currentTallyState.upiSales - currentTallyState.upiExpenses - currentTallyState.upiPurchases);

  currentTallyState.expectedMeraGalla = expGalla;
  currentTallyState.expectedUpi = expUpi;

  var diffGalla = round2(counted - expGalla);
  var diffUpi = round2(actualUpi - expUpi);

  setText('rec-galla-exp', '₹' + fmtMoney(expGalla));
  setText('rec-galla-act', '₹' + fmtMoney(counted));
  setText('rec-upi-exp', '₹' + fmtMoney(expUpi));
  setText('rec-upi-act', '₹' + fmtMoney(actualUpi));

  setText('formula-galla', 'Open ₹' + fmtMoney(opening) + ' + Cash ₹' + fmtMoney(currentTallyState.cashSales) + ' − Out ₹' + fmtMoney(currentTallyState.cashExpenses + currentTallyState.cashPurchases));
  setText('formula-upi', 'UPI Sales ₹' + fmtMoney(currentTallyState.upiSales) + ' − Out ₹' + fmtMoney(currentTallyState.upiExpenses + currentTallyState.upiPurchases));

  var gallaBadge = byId('rec-galla-status');
  if (gallaBadge) {
    if (Math.abs(diffGalla) < 0.01) {
      gallaBadge.textContent = 'MATCHED · ₹0';
      gallaBadge.className = 'status-pill ok';
    } else {
      gallaBadge.textContent = (diffGalla > 0 ? '+₹' : '−₹') + fmtMoney(Math.abs(diffGalla));
      gallaBadge.className = 'status-pill err';
    }
  }

  var upiBadge = byId('rec-upi-status');
  if (upiBadge) {
    if (Math.abs(diffUpi) < 0.01) {
      upiBadge.textContent = 'MATCHED · ₹0';
      upiBadge.className = 'status-pill ok';
    } else {
      upiBadge.textContent = (diffUpi > 0 ? '+₹' : '−₹') + fmtMoney(Math.abs(diffUpi));
      upiBadge.className = 'status-pill err';
    }
  }

  // Visual Channel Split Bar
  var totalSales = currentTallyState.cashSales + currentTallyState.upiSales;
  var cashPct = totalSales > 0 ? Math.round((currentTallyState.cashSales / totalSales) * 100) : 50;
  var upiPct = totalSales > 0 ? (100 - cashPct) : 50;
  var barCash = byId('split-bar-cash');
  var barUpi = byId('split-bar-upi');
  if (barCash) barCash.style.width = cashPct + '%';
  if (barUpi) barUpi.style.width = upiPct + '%';
  setText('split-label-cash', 'MeraGalla ' + cashPct + '% (₹' + fmtMoney(currentTallyState.cashSales) + ')');
  setText('split-label-upi', 'UPI ' + upiPct + '% (₹' + fmtMoney(currentTallyState.upiSales) + ')');
}

function autoMatchExpectedBalances() {
  updateReconciliationVisuals();
  byId('tally-cash-counted').value = fmtMoney(currentTallyState.expectedMeraGalla);
  byId('tally-upi-received').value = fmtMoney(currentTallyState.expectedUpi);
  updateReconciliationVisuals();
  showToast('Matched MeraGalla & UPI to Exact Ledger!');
}

function renderExpenseLists(expenses) {
  var persList = (expenses || []).filter(function(e) { return e.expenseType === 'PERSONAL'; });
  var operList = (expenses || []).filter(function(e) { return e.expenseType === 'OPERATIONAL'; });

  var persSum = persList.reduce(function(a, e) { return a + Number(e.amount || 0); }, 0);
  var operSum = operList.reduce(function(a, e) { return a + Number(e.amount || 0); }, 0);

  setText('tally-pers-sum', '₹' + fmtMoney(persSum));
  setText('tally-oper-sum', '₹' + fmtMoney(operSum));

  function buildRows(list, emptyMsg) {
    if (list.length === 0) return '<tr><td colspan="4" class="empty-cell">' + emptyMsg + '</td></tr>';
    return list.map(function(e) {
      var mode = normalizeMode(e.payMode);
      return '<tr>' +
        '<td><strong>' + e.title + '</strong>' + (e.note ? ' <span class="muted">· ' + e.note + '</span>' : '') + '</td>' +
        '<td><span class="mode-tag ' + (mode === 'ONLINE' ? 'upi' : 'cash') + '">' + (mode === 'ONLINE' ? 'UPI' : 'CASH') + '</span></td>' +
        '<td class="red bold">₹' + fmtMoney(e.amount) + '</td>' +
        '<td><button type="button" class="del-btn" data-exp-id="' + e._id + '">✕</button></td>' +
      '</tr>';
    }).join('');
  }

  byId('personal-expense-body').innerHTML = buildRows(persList, 'None');
  byId('operational-expense-body').innerHTML = buildRows(operList, 'None');
}

function loadTallySection() {
  var dateStr = getTallyDate();
  var localSales = getLocal(STORAGE_KEY, []).filter(function(e) { return e.dateStr === dateStr; });
  var localPurchases = getLocal(PURCHASE_STORAGE_KEY, []).filter(function(p) { return p.dateStr === dateStr; });
  var localExpenses = getLocal(EXPENSE_STORAGE_KEY, []).filter(function(ex) { return ex.dateStr === dateStr; });
  var localTally = getLocal(TALLY_STORAGE_KEY, {})[dateStr] || null;

  Promise.all([
    fetch('/api/ledger?date=' + encodeURIComponent(dateStr)).then(function(r) { return r.ok ? r.json() : { entries: [] }; }).catch(function() { return { entries: [] }; }),
    fetch('/api/purchases?date=' + encodeURIComponent(dateStr)).then(function(r) { return r.ok ? r.json() : { purchases: [] }; }).catch(function() { return { purchases: [] }; }),
    fetch('/api/expenses?date=' + encodeURIComponent(dateStr)).then(function(r) { return r.ok ? r.json() : { expenses: [] }; }).catch(function() { return { expenses: [] }; }),
    fetch('/api/tally?date=' + encodeURIComponent(dateStr)).then(function(r) { return r.ok ? r.json() : { tally: null }; }).catch(function() { return { tally: null }; })
  ]).then(function(results) {
    var allSales = dedupeById(results[0].entries, localSales);
    var allPurchases = dedupeById(results[1].purchases, localPurchases);
    var allExpenses = dedupeById(results[2].expenses, localExpenses);
    var tallyDoc = results[3].tally || localTally;

    var cSales = 0, uSales = 0;
    allSales.forEach(function(s) {
      if (normalizeMode(s.paymentMethod) === 'ONLINE') uSales += Number(s.totalAmount || 0);
      else cSales += Number(s.totalAmount || 0);
    });

    var cPur = 0, uPur = 0;
    allPurchases.forEach(function(p) {
      if (normalizeMode(p.payMode) === 'ONLINE') uPur += Number(p.amount || 0);
      else cPur += Number(p.amount || 0);
    });

    var cExp = 0, uExp = 0;
    allExpenses.forEach(function(ex) {
      if (normalizeMode(ex.payMode) === 'ONLINE') uExp += Number(ex.amount || 0);
      else cExp += Number(ex.amount || 0);
    });

    currentTallyState.cashSales = round2(cSales);
    currentTallyState.upiSales = round2(uSales);
    currentTallyState.cashPurchases = round2(cPur);
    currentTallyState.upiPurchases = round2(uPur);
    currentTallyState.cashExpenses = round2(cExp);
    currentTallyState.upiExpenses = round2(uExp);

    byId('tally-opening-cash').value = tallyDoc ? tallyDoc.openingCash : 0;
    byId('tally-cash-counted').value = tallyDoc ? tallyDoc.cashCounted : 0;
    byId('tally-upi-received').value = tallyDoc ? tallyDoc.upiReceived : 0;
    byId('tally-note').value = tallyDoc ? (tallyDoc.note || '') : '';

    renderExpenseLists(allExpenses);
    updateReconciliationVisuals();
  });
}

// --- LEDGER ---
function buildFilterQuery() {
  var p = [];
  var d = byId('filter-date') ? byId('filter-date').value : '';
  var f = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var t = byId('filter-to-time') ? byId('filter-to-time').value : '';
  if (d) p.push('date=' + encodeURIComponent(d));
  if (f) p.push('fromTime=' + encodeURIComponent(f));
  if (t) p.push('toTime=' + encodeURIComponent(t));
  return p.length ? '?' + p.join('&') : '';
}

function loadLedger() {
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';

  var localEntries = getLocal(STORAGE_KEY, []).filter(function(e) {
    if (dateVal && e.dateStr !== dateVal) return false;
    var hhmm = getISTTimeHHMM(e.createdAt);
    if (fromTime && hhmm < fromTime) return false;
    if (toTime && hhmm > toTime) return false;
    return true;
  });

  fetch('/api/ledger' + buildFilterQuery())
    .then(function(r) { return r.ok ? r.json() : { entries: [] }; })
    .catch(function() { return { entries: [] }; })
    .then(function(data) {
      var combined = dedupeById(data.entries, localEntries);
      renderLedgerRows(combined);
    });

  var pQuery = dateVal ? ('?date=' + encodeURIComponent(dateVal)) : '';
  var localPur = getLocal(PURCHASE_STORAGE_KEY, []).filter(function(p) { return !dateVal || p.dateStr === dateVal; });

  fetch('/api/purchases' + pQuery)
    .then(function(r) { return r.ok ? r.json() : { purchases: [] }; })
    .catch(function() { return { purchases: [] }; })
    .then(function(data) {
      var combinedPur = dedupeById(data.purchases, localPur);
      renderPurchaseRows(combinedPur);
    });

  fetch('/api/ledger/growth' + buildFilterQuery())
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(g) {
      if (!g) return;
      var dP = g.profit.daily.netProfit;
      var wP = g.profit.weekly.netProfit;
      var mP = g.profit.monthly.netProfit;
      setText('stat-profit-daily', (dP >= 0 ? '+₹' : '−₹') + fmtMoney(Math.abs(dP)));
      setText('stat-profit-weekly', (wP >= 0 ? '+₹' : '−₹') + fmtMoney(Math.abs(wP)));
      setText('stat-profit-monthly', (mP >= 0 ? '+₹' : '−₹') + fmtMoney(Math.abs(mP)));
      setText('stat-growth-lw', g.lastWeek.label);
    }).catch(function() {});
}

function renderLedgerRows(entries) {
  var totalRev = 0, totalQty = 0, cashSum = 0, upiSum = 0;
  var tbody = byId('ledger-body');

  if (!entries || entries.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No sales in selected period</td></tr>';
  } else {
    tbody.innerHTML = entries.map(function(entry) {
      var amt = Number(entry.totalAmount || 0);
      totalRev += amt;
      totalQty += Number(entry.totalQty || 0);
      var mode = normalizeMode(entry.paymentMethod);
      if (mode === 'ONLINE') upiSum += amt;
      else cashSum += amt;

      var timeStr = new Date(entry.createdAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
      });
      var pills = (entry.items || []).map(function(i) {
        return '<span class="item-chip">' + i.name + ' ×' + i.qty + '</span>';
      }).join('');

      return '<tr>' +
        '<td class="nowrap">' + timeStr + '</td>' +
        '<td><span class="mode-tag ' + (mode === 'ONLINE' ? 'upi' : 'cash') + '">' + (mode === 'ONLINE' ? 'UPI' : 'CASH') + '</span></td>' +
        '<td><div class="chip-wrap">' + pills + '</div></td>' +
        '<td>' + entry.totalQty + '</td>' +
        '<td class="bold">₹' + fmtMoney(amt) + '</td>' +
        '<td><button type="button" class="del-btn" data-id="' + entry._id + '">✕</button></td>' +
      '</tr>';
    }).join('');
  }

  setText('stat-entries', String(entries.length));
  setText('stat-qty', String(totalQty));
  setText('stat-revenue', '₹' + fmtMoney(totalRev));
  setText('stat-ledger-cash', '₹' + fmtMoney(cashSum));
  setText('stat-ledger-upi', '₹' + fmtMoney(upiSum));
  setText('stat-abv', '₹' + (entries.length ? fmtMoney(totalRev / entries.length) : '0'));
}

function renderPurchaseRows(purchases) {
  var tbody = byId('purchase-body');
  var total = 0;
  if (!purchases || purchases.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No purchases</td></tr>';
  } else {
    tbody.innerHTML = purchases.map(function(p) {
      var amt = Number(p.amount || 0);
      var mode = normalizeMode(p.payMode);
      total += amt;
      return '<tr>' +
        '<td class="nowrap">' + p.dateStr + '</td>' +
        '<td><strong>' + p.rawName + '</strong></td>' +
        '<td>' + (p.qty || 1) + '</td>' +
        '<td><span class="mode-tag ' + (mode === 'ONLINE' ? 'upi' : 'cash') + '">' + (mode === 'ONLINE' ? 'UPI' : 'CASH') + '</span></td>' +
        '<td class="red bold">₹' + fmtMoney(amt) + '</td>' +
        '<td><button type="button" class="del-btn" data-pur-id="' + p._id + '">✕</button></td>' +
      '</tr>';
    }).join('');
  }
  setText('stat-purchases', '₹' + fmtMoney(total));
}

// --- RUQ_KAR ---
function getSelectedRuqKarAccount() {
  return ruqKarAccounts.find(function(a) { return String(a._id) === String(selectedRuqKarId); }) || null;
}

function renderRuqKarUI() {
  var open = ruqKarAccounts.filter(function(a) { return a.status === 'OPEN'; });
  if (!selectedRuqKarId && open.length) selectedRuqKarId = open[0]._id;

  var due = open.reduce(function(s, a) { return s + Number(a.totalAmount || 0); }, 0);
  setText('rk-stat-customers', String(open.length));
  setText('rk-stat-due', '₹' + fmtMoney(due));

  var chips = byId('rk-customer-chips');
  chips.innerHTML = open.length ? open.map(function(acc) {
    var sel = String(acc._id) === String(selectedRuqKarId);
    return '<button type="button" class="rk-pill ' + (sel ? 'active' : '') + '" data-rk-id="' + acc._id + '">' +
      acc.customerName + ' <b>₹' + fmtMoney(acc.totalAmount) + '</b>' +
    '</button>';
  }).join('') : '<span class="muted">No active credit accounts</span>';

  var active = getSelectedRuqKarAccount();
  var box = byId('rk-active-items');
  if (!active) {
    setText('rk-active-title', 'Select Account');
    box.innerHTML = '<div class="empty-box">Select or create account</div>';
    setText('rk-active-total', '0');
    byId('rk-settle-btn').disabled = true;
    byId('rk-delete-acc-btn').disabled = true;
    return;
  }

  setText('rk-active-title', active.customerName);
  byId('rk-delete-acc-btn').disabled = false;
  if (!active.items || !active.items.length) {
    box.innerHTML = '<div class="empty-box">Tap items to add</div>';
    setText('rk-active-total', '0');
    byId('rk-settle-btn').disabled = true;
    return;
  }

  box.innerHTML = active.items.map(function(it, idx) {
    return '<div class="cart-row">' +
      '<div class="cart-meta"><strong>' + it.name + '</strong><span>₹' + it.subtotal + '</span></div>' +
      '<div class="stepper">' +
        '<button type="button" data-rk-act="dec" data-idx="' + idx + '">−</button>' +
        '<span>' + it.qty + '</span>' +
        '<button type="button" data-rk-act="inc" data-idx="' + idx + '">+</button>' +
      '</div>' +
    '</div>';
  }).join('');
  setText('rk-active-total', fmtMoney(active.totalAmount));
  byId('rk-settle-btn').disabled = false;
}

function loadRuqKarAccounts() {
  var localList = getLocal(RUQ_KAR_STORAGE_KEY, []);
  ruqKarAccounts = localList;
  renderRuqKarUI();
  fetch('/api/ruq-kar?status=OPEN')
    .then(function(r) { return r.ok ? r.json() : { accounts: [] }; })
    .then(function(d) {
      ruqKarAccounts = dedupeById(d.accounts, localList.filter(function(a) { return a.status === 'OPEN'; }));
      setLocal(RUQ_KAR_STORAGE_KEY, ruqKarAccounts);
      renderRuqKarUI();
    }).catch(function() {});
}

function addItemToSelectedRuqKar(item) {
  var acc = getSelectedRuqKarAccount();
  if (!acc) return showToast('Select customer first');
  var found = (acc.items || []).find(function(i) { return i.itemId === item.id; });
  if (found) { found.qty += 1; found.subtotal = found.price * found.qty; }
  else acc.items.push({ itemId: item.id, name: item.name, price: item.price, qty: 1, markdown: 0, subtotal: item.price });
  acc.totalQty = acc.items.reduce(function(s, i) { return s + i.qty; }, 0);
  acc.totalAmount = acc.items.reduce(function(s, i) { return s + i.subtotal; }, 0);
  setLocal(RUQ_KAR_STORAGE_KEY, ruqKarAccounts);
  renderRuqKarUI();

  if (String(acc._id).indexOf('local_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ itemId: item.id, name: item.name, price: item.price, qty: 1 }] })
    }).catch(function() {});
  }
}

function commitRuqKarSettlement(acc, payloadItems, mode) {
  function done() {
    deductInventoryLocally(payloadItems);
    ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(acc._id); });
    setLocal(RUQ_KAR_STORAGE_KEY, ruqKarAccounts);
    selectedRuqKarId = ruqKarAccounts.length ? ruqKarAccounts[0]._id : null;
    renderRuqKarUI();
    showToast('Settled (' + (mode === 'ONLINE' ? 'UPI' : 'Cash') + ')');
  }
  if (String(acc._id).indexOf('local_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentMethod: mode })
    }).then(done).catch(done);
  } else {
    done();
  }
}

function switchTab(tab) {
  ['pos', 'inventory', 'ruq-kar', 'ledger', 'tally'].forEach(function(t) {
    var b = byId('tab-' + t);
    var v = byId(t + '-view');
    if (b) b.classList.toggle('active', t === tab);
    if (v) v.classList.toggle('active', t === tab);
  });
  if (tab === 'pos') renderMenu();
  if (tab === 'inventory') loadInventory();
  if (tab === 'ruq-kar') loadRuqKarAccounts();
  if (tab === 'ledger') loadLedger();
  if (tab === 'tally') loadTallySection();
}

function showToast(msg) {
  var t = byId('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function() { t.classList.remove('show'); }, 2000);
}

function on(id, ev, fn) { var el = byId(id); if (el) el.addEventListener(ev, fn); }

document.addEventListener('DOMContentLoaded', function() {
  var today = getTodayIST();
  ['filter-date', 'pur-date', 'tally-date', 'inv-date'].forEach(function(id) {
    if (byId(id)) byId(id).value = today;
  });

  populateProductSelects();
  loadInventory();
  renderMenu();
  renderRuqKarMenu();
  renderCart();

  ['pos', 'inventory', 'ruq-kar', 'ledger', 'tally'].forEach(function(t) {
    on('tab-' + t, 'click', function() { switchTab(t); });
  });

  on('clear-btn', 'click', function() { cart = {}; renderCart(); });
  on('save-btn', 'click', function() {
    var items = Object.values(cart).map(function(it) {
      var sub = (it.price * it.qty) - Math.min(it.price * it.qty, it.markdown || 0);
      return { id: it.id, name: it.name, price: it.price, qty: it.qty, markdown: it.markdown || 0, subtotal: sub };
    });
    var total = items.reduce(function(a, i) { return a + i.subtotal; }, 0);
    openPaymentModal({ source: 'POS', items: items, title: 'Bill ₹' + fmtMoney(total), meta: 'Select payment channel' });
  });

  on('pay-online-btn', 'click', function() { executeSaveWithPaymentMethod('ONLINE'); });
  on('pay-cash-btn', 'click', function() { executeSaveWithPaymentMethod('CASH'); });
  on('pay-cancel-btn', 'click', closePaymentModal);

  on('cart-items', 'click', function(e) {
    var mdBtn = e.target.closest('[data-md]');
    if (mdBtn) {
      activeMdItemId = mdBtn.getAttribute('data-md');
      byId('md-modal-backdrop').classList.add('open');
      return;
    }
    var btn = e.target.closest('[data-act]');
    if (btn) updateQty(btn.getAttribute('data-id'), btn.getAttribute('data-act') === 'inc' ? 1 : -1);
  });

  document.querySelectorAll('.md-num-btn').forEach(function(b) {
    b.addEventListener('click', function() {
      if (activeMdItemId && cart[activeMdItemId]) {
        var it = cart[activeMdItemId];
        it.markdown = Math.min(it.price * it.qty, Number(b.getAttribute('data-val')));
        renderCart();
      }
      byId('md-modal-backdrop').classList.remove('open');
    });
  });
  on('md-clear-btn', 'click', function() {
    if (activeMdItemId && cart[activeMdItemId]) { cart[activeMdItemId].markdown = 0; renderCart(); }
    byId('md-modal-backdrop').classList.remove('open');
  });
  on('md-close-btn', 'click', function() { byId('md-modal-backdrop').classList.remove('open'); });

  // Inventory Events
  on('inventory-form', 'submit', function(e) {
    e.preventDefault();
    var m = MENU_ITEMS.find(function(x) { return x.id === byId('inv-product-select').value; });
    var qty = parseInt(byId('inv-qty').value, 10);
    var note = byId('inv-note').value.trim();
    var dateStr = byId('inv-date').value || getTodayIST();
    if (!m || isNaN(qty) || qty <= 0) return;

    fetch('/api/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product: m.id, productName: m.name, price: m.price, qty: qty, note: note, dateStr: dateStr })
    }).then(function() {
      byId('inv-qty').value = '';
      byId('inv-note').value = '';
      loadInventory();
      showToast('+' + qty + ' ' + m.name);
    }).catch(function() {
      addInventoryLocally(m.id, m.name, m.price, qty, note, dateStr);
      byId('inv-qty').value = '';
      showToast('Saved Offline');
    });
  });

  on('inventory-body', 'click', function(e) {
    var act = e.target.closest('[data-inv-act]');
    if (act) {
      var key = act.getAttribute('data-inv-key');
      var delta = act.getAttribute('data-inv-act') === 'inc' ? 1 : -1;
      var item = inventoryItems.find(function(i) { return i.productKey === key; });
      if (!item) return;
      item.stockQty = Math.max(0, Number(item.stockQty || 0) + delta);
      setLocal(INVENTORY_STORAGE_KEY, inventoryItems);
      renderInventoryUI();
      if (item._id && String(item._id).indexOf('local_') !== 0) {
        fetch('/api/inventory/' + item._id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stockQty: item.stockQty })
        }).catch(function() {});
      }
      return;
    }
    var del = e.target.closest('[data-inv-del]');
    if (del) {
      var dKey = del.getAttribute('data-inv-del');
      var dId = del.getAttribute('data-inv-id');
      inventoryItems = inventoryItems.filter(function(i) { return i.productKey !== dKey; });
      setLocal(INVENTORY_STORAGE_KEY, inventoryItems);
      renderInventoryUI();
      if (dId && String(dId).indexOf('local_') !== 0) {
        fetch('/api/inventory/' + dId, { method: 'DELETE' }).catch(function() {});
      }
    }
  });

  // Ruq_Kar Events
  on('rk-create-form', 'submit', function(e) {
    e.preventDefault();
    var name = byId('rk-customer-name').value.trim();
    if (!name) return;
    fetch('/api/ruq-kar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: name, phone: byId('rk-customer-phone').value.trim() })
    }).then(function(r) { return r.json(); }).then(function(d) {
      byId('rk-customer-name').value = '';
      byId('rk-customer-phone').value = '';
      if (d.account) selectedRuqKarId = d.account._id;
      loadRuqKarAccounts();
    }).catch(function() {});
  });

  on('rk-customer-chips', 'click', function(e) {
    var pill = e.target.closest('[data-rk-id]');
    if (pill) { selectedRuqKarId = pill.getAttribute('data-rk-id'); renderRuqKarUI(); }
  });

  on('rk-active-items', 'click', function(e) {
    var btn = e.target.closest('[data-rk-act]');
    var acc = getSelectedRuqKarAccount();
    if (!btn || !acc) return;
    var idx = Number(btn.getAttribute('data-idx'));
    var delta = btn.getAttribute('data-rk-act') === 'inc' ? 1 : -1;
    acc.items[idx].qty += delta;
    if (acc.items[idx].qty <= 0) acc.items.splice(idx, 1);
    else acc.items[idx].subtotal = acc.items[idx].price * acc.items[idx].qty;
    acc.totalQty = acc.items.reduce(function(s, i) { return s + i.qty; }, 0);
    acc.totalAmount = acc.items.reduce(function(s, i) { return s + i.subtotal; }, 0);
    setLocal(RUQ_KAR_STORAGE_KEY, ruqKarAccounts);
    renderRuqKarUI();
    if (String(acc._id).indexOf('local_') !== 0) {
      fetch('/api/ruq-kar/' + acc._id + '/items', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: acc.items })
      }).catch(function() {});
    }
  });

  on('rk-settle-btn', 'click', function() {
    var acc = getSelectedRuqKarAccount();
    if (!acc || !acc.items.length) return;
    openPaymentModal({
      source: 'RUQ_KAR',
      account: acc,
      payloadItems: acc.items,
      title: 'Settle ' + acc.customerName + ' · ₹' + fmtMoney(acc.totalAmount),
      meta: 'Select payment channel'
    });
  });

  on('rk-delete-acc-btn', 'click', function() {
    var acc = getSelectedRuqKarAccount();
    if (!acc || !confirm('Drop tab?')) return;
    var id = acc._id;
    ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(id); });
    setLocal(RUQ_KAR_STORAGE_KEY, ruqKarAccounts);
    selectedRuqKarId = ruqKarAccounts.length ? ruqKarAccounts[0]._id : null;
    renderRuqKarUI();
    if (String(id).indexOf('local_') !== 0) fetch('/api/ruq-kar/' + id, { method: 'DELETE' }).catch(function() {});
  });

  // Ledger & Purchase Events
  on('filter-date', 'change', loadLedger);
  on('filter-from-time', 'change', loadLedger);
  on('filter-to-time', 'change', loadLedger);
  on('reset-date-btn', 'click', function() {
    byId('filter-date').value = '';
    byId('filter-from-time').value = '';
    byId('filter-to-time').value = '';
    loadLedger();
  });

  on('export-excel-btn', 'click', function() {
    window.location.href = '/api/ledger/export' + buildFilterQuery();
  });

  on('purchase-form', 'submit', function(e) {
    e.preventDefault();
    var m = MENU_ITEMS.find(function(x) { return x.id === byId('pur-product-select').value; });
    var qty = parseInt(byId('pur-qty').value, 10);
    var amt = parseFloat(byId('pur-amount').value);
    var mode = byId('pur-mode').value;
    var note = byId('pur-note').value.trim();
    var dateStr = byId('pur-date').value || getTodayIST();
    if (!m || isNaN(qty) || qty <= 0 || isNaN(amt) || amt <= 0) return;

    fetch('/api/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product: m.id, rawName: m.name, price: m.price, qty: qty, amount: amt, payMode: mode, note: note, dateStr: dateStr })
    }).then(function() {
      byId('pur-qty').value = '';
      byId('pur-amount').value = '';
      byId('pur-note').value = '';
      loadLedger();
      loadInventory();
      showToast('Purchase & Stock Added');
    }).catch(function() {});
  });

  on('ledger-body', 'click', function(e) {
    var del = e.target.closest('[data-id]');
    if (!del || !confirm('Delete entry?')) return;
    var id = del.getAttribute('data-id');
    if (String(id).indexOf('local_') === 0) {
      setLocal(STORAGE_KEY, getLocal(STORAGE_KEY, []).filter(function(x) { return x._id !== id; }));
      loadLedger();
      return;
    }
    fetch('/api/ledger/' + id, { method: 'DELETE' }).then(loadLedger);
  });

  on('purchase-body', 'click', function(e) {
    var del = e.target.closest('[data-pur-id]');
    if (!del || !confirm('Delete purchase?')) return;
    var id = del.getAttribute('data-pur-id');
    fetch('/api/purchases/' + id, { method: 'DELETE' }).then(function() { loadLedger(); loadInventory(); });
  });

  // Tally Events
  on('tally-date', 'change', loadTallySection);
  ['tally-opening-cash', 'tally-cash-counted', 'tally-upi-received'].forEach(function(id) {
    on(id, 'input', updateReconciliationVisuals);
  });
  on('auto-match-btn', 'click', autoMatchExpectedBalances);

  on('tally-form', 'submit', function(e) {
    e.preventDefault();
    var dateStr = getTallyDate();
    var payload = {
      dateStr: dateStr,
      openingCash: parseFloat(byId('tally-opening-cash').value) || 0,
      cashCounted: parseFloat(byId('tally-cash-counted').value) || 0,
      upiReceived: parseFloat(byId('tally-upi-received').value) || 0,
      note: byId('tally-note').value.trim()
    };
    fetch('/api/tally', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function() {
      var map = getLocal(TALLY_STORAGE_KEY, {});
      map[dateStr] = payload;
      setLocal(TALLY_STORAGE_KEY, map);
      updateReconciliationVisuals();
      showToast('Tally Saved');
    }).catch(function() {});
  });

  on('personal-expense-form', 'submit', function(e) {
    e.preventDefault();
    var title = byId('pers-exp-title').value.trim();
    var amt = parseFloat(byId('pers-exp-amount').value);
    var mode = byId('pers-exp-mode').value;
    if (!title || isNaN(amt) || amt <= 0) return;
    fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expenseType: 'PERSONAL', title: title, amount: amt, payMode: mode, dateStr: getTallyDate() })
    }).then(function() {
      byId('pers-exp-title').value = '';
      byId('pers-exp-amount').value = '';
      loadTallySection();
      showToast('Personal Expense Added');
    });
  });

  on('operational-expense-form', 'submit', function(e) {
    e.preventDefault();
    var title = byId('oper-exp-title').value.trim();
    var amt = parseFloat(byId('oper-exp-amount').value);
    var mode = byId('oper-exp-mode').value;
    if (!title || isNaN(amt) || amt <= 0) return;
    fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expenseType: 'OPERATIONAL', title: title, amount: amt, payMode: mode, dateStr: getTallyDate() })
    }).then(function() {
      byId('oper-exp-title').value = '';
      byId('oper-exp-amount').value = '';
      loadTallySection();
      showToast('Operational Expense Added');
    });
  });

  function onExpDel(e) {
    var del = e.target.closest('[data-exp-id]');
    if (!del) return;
    fetch('/api/expenses/' + del.getAttribute('data-exp-id'), { method: 'DELETE' }).then(loadTallySection);
  }
  on('personal-expense-body', 'click', onExpDel);
  on('operational-expense-body', 'click', onExpDel);
});
`
  );
});

// --- CLEAN VISUAL-FIRST UI ---
app.get('/', function(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Cafe POS &amp; Tally</title>
  <style>
    :root {
      --bg: #f8fafc;
      --card: #ffffff;
      --ink: #0f172a;
      --muted: #64748b;
      --line: #e2e8f0;
      --green: #059669;
      --green-soft: #ecfdf5;
      --blue: #0284c7;
      --blue-soft: #f0f9ff;
      --amber: #d97706;
      --amber-soft: #fffbeb;
      --red: #dc2626;
      --red-soft: #fef2f2;
      --radius: 14px;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: var(--bg); color: var(--ink); min-height: 100vh; }

    header {
      background: var(--card);
      border-bottom: 1px solid var(--line);
      padding: 10px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      position: sticky;
      top: 0;
      z-index: 40;
    }

    .logo { font-weight: 800; font-size: 1.05rem; letter-spacing: -0.02em; display: flex; align-items: center; gap: 8px; }
    .logo-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--green); }

    nav { display: flex; gap: 6px; background: var(--bg); padding: 4px; border-radius: 10px; border: 1px solid var(--line); flex-wrap: wrap; }
    .nav-btn {
      border: none; background: transparent; color: var(--muted);
      padding: 7px 14px; border-radius: 8px; font-weight: 700; font-size: 0.85rem; cursor: pointer;
    }
    .nav-btn.active { background: var(--ink); color: #fff; }

    main { max-width: 1120px; margin: 0 auto; padding: 16px; }
    .view { display: none; }
    .view.active { display: block; }

    /* POS GRID */
    .split-layout { display: grid; grid-template-columns: 1fr 340px; gap: 16px; align-items: start; }
    @media (max-width: 820px) { .split-layout { grid-template-columns: 1fr; } }

    .tile-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 10px; }
    .tile-btn {
      position: relative; background: var(--card); border: 1px solid var(--line);
      border-radius: var(--radius); padding: 16px 10px; cursor: pointer;
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      box-shadow: 0 1px 2px rgba(15,23,42,0.04); transition: transform 0.08s;
    }
    .tile-btn:active { transform: scale(0.96); background: #f1f5f9; }
    .tile-name { font-weight: 700; font-size: 0.94rem; color: var(--ink); text-align: center; }
    .tile-price { font-weight: 800; font-size: 1.05rem; color: var(--green); }

    .stock-dot {
      position: absolute; top: 7px; right: 7px; font-size: 0.68rem; font-weight: 800;
      padding: 1px 6px; border-radius: 999px;
    }
    .stock-dot.ok { background: var(--green-soft); color: var(--green); }
    .stock-dot.low { background: var(--amber-soft); color: var(--amber); }
    .stock-dot.out { background: var(--red-soft); color: var(--red); }

    /* CART CARD */
    .card { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px; box-shadow: 0 1px 3px rgba(15,23,42,0.04); }
    .card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .card-title { font-weight: 800; font-size: 0.95rem; }

    .cart-list { display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; margin-bottom: 12px; }
    .cart-row { display: flex; align-items: center; gap: 8px; background: var(--bg); padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); }
    .cart-meta { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .cart-meta strong { font-size: 0.88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cart-meta span { font-size: 0.78rem; color: var(--muted); }

    .md-pill {
      border: 1px solid var(--line); background: var(--card); color: var(--amber);
      font-weight: 800; font-size: 0.72rem; padding: 4px 7px; border-radius: 6px; cursor: pointer;
    }
    .md-pill.active { background: var(--amber); color: #fff; border-color: var(--amber); }

    .stepper { display: flex; align-items: center; gap: 6px; }
    .stepper button {
      width: 26px; height: 26px; border-radius: 7px; border: 1px solid var(--line);
      background: var(--card); font-weight: 800; cursor: pointer;
    }
    .stepper span { min-width: 16px; text-align: center; font-weight: 700; font-size: 0.88rem; }

    .total-bar {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 0; border-top: 1px solid var(--line); font-weight: 800; font-size: 1.1rem;
    }

    .btn-primary {
      width: 100%; border: none; background: var(--green); color: #fff;
      padding: 13px; border-radius: 10px; font-weight: 800; font-size: 0.95rem; cursor: pointer;
    }
    .btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-ghost {
      border: 1px solid var(--line); background: var(--card); color: var(--ink);
      padding: 6px 12px; border-radius: 8px; font-weight: 700; font-size: 0.8rem; cursor: pointer;
    }

    /* VISUAL TALLY RECONCILIATION */
    .recon-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
    @media (max-width: 720px) { .recon-grid { grid-template-columns: 1fr; } }

    .recon-box {
      border-radius: var(--radius); padding: 16px; border: 1px solid var(--line);
      display: flex; flex-direction: column; gap: 8px;
    }
    .recon-box.galla { background: var(--green-soft); border-color: #a7f3d0; }
    .recon-box.upi { background: var(--blue-soft); border-color: #bae6fd; }

    .recon-top { display: flex; justify-content: space-between; align-items: center; }
    .recon-name { font-weight: 800; font-size: 1rem; }
    .status-pill { padding: 3px 10px; border-radius: 999px; font-size: 0.75rem; font-weight: 800; }
    .status-pill.ok { background: var(--green); color: #fff; }
    .status-pill.err { background: var(--red); color: #fff; }

    .recon-nums { display: flex; justify-content: space-between; align-items: baseline; }
    .recon-big { font-size: 1.5rem; font-weight: 900; letter-spacing: -0.02em; }
    .recon-sub { font-size: 0.78rem; color: var(--muted); font-weight: 600; }

    .split-bar-container { margin-bottom: 16px; }
    .split-labels { display: flex; justify-content: space-between; font-size: 0.78rem; font-weight: 800; margin-bottom: 5px; }
    .split-track { height: 10px; border-radius: 999px; background: var(--line); overflow: hidden; display: flex; }
    #split-bar-cash { background: var(--green); transition: width 0.25s; }
    #split-bar-upi { background: var(--blue); transition: width 0.25s; }

    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .field { display: flex; flex-direction: column; gap: 4px; }
    .field label { font-size: 0.74rem; font-weight: 700; color: var(--muted); text-transform: uppercase; }
    input, select {
      border: 1px solid var(--line); background: var(--card); color: var(--ink);
      padding: 9px 10px; border-radius: 9px; font-size: 0.88rem; font-weight: 600;
    }

    /* KPI TILES */
    .kpi-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 10px; margin-bottom: 14px; }
    .kpi-tile { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
    .kpi-lbl { font-size: 0.7rem; font-weight: 700; color: var(--muted); text-transform: uppercase; }
    .kpi-val { font-size: 1.12rem; font-weight: 800; margin-top: 2px; }

    /* TABLES */
    .table-wrap { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); overflow-x: auto; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--line); font-size: 0.85rem; }
    th { background: var(--bg); color: var(--muted); font-size: 0.72rem; font-weight: 800; text-transform: uppercase; }
    tr:last-child td { border-bottom: none; }

    .mode-tag { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; }
    .mode-tag.cash { background: var(--green-soft); color: var(--green); }
    .mode-tag.upi { background: var(--blue-soft); color: var(--blue); }

    .item-chip { display: inline-block; background: var(--bg); border: 1px solid var(--line); padding: 2px 7px; border-radius: 6px; font-size: 0.76rem; margin: 1px; }
    .chip-wrap { display: flex; flex-wrap: wrap; gap: 3px; }

    .bar-wrap { display: flex; align-items: center; gap: 8px; }
    .mini-bar { flex: 1; max-width: 90px; height: 7px; background: var(--line); border-radius: 999px; overflow: hidden; }
    .mini-bar div { height: 100%; }
    .badge { padding: 2px 8px; border-radius: 999px; font-size: 0.74rem; font-weight: 800; }

    .icon-btn { border: 1px solid var(--line); background: var(--bg); width: 26px; height: 26px; border-radius: 6px; font-weight: 800; cursor: pointer; }
    .del-btn { border: none; background: transparent; color: var(--red); font-weight: 800; cursor: pointer; padding: 2px 6px; }
    .empty-box, .empty-cell { text-align: center; color: var(--muted); padding: 20px; font-size: 0.85rem; }
    .muted { color: var(--muted); font-size: 0.8rem; }
    .red { color: var(--red); }
    .amber { color: var(--amber); }
    .bold { font-weight: 800; }
    .nowrap { white-space: nowrap; }

    .rk-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; align-items: center; }
    .rk-pill {
      border: 1px solid var(--line); background: var(--card); padding: 7px 12px;
      border-radius: 999px; font-weight: 700; font-size: 0.84rem; cursor: pointer;
    }
    .rk-pill.active { background: var(--ink); color: #fff; border-color: var(--ink); }

    /* MODAL */
    .backdrop {
      position: fixed; inset: 0; background: rgba(15,23,42,0.55);
      display: none; align-items: center; justify-content: center; padding: 16px; z-index: 100;
    }
    .backdrop.open { display: flex; }
    .modal { background: var(--card); border-radius: 16px; padding: 18px; width: 100%; max-width: 330px; box-shadow: 0 20px 35px rgba(15,23,42,0.2); }
    .pay-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 14px 0 10px; }
    .btn-upi { background: var(--blue); color: #fff; border: none; padding: 14px; border-radius: 10px; font-weight: 800; font-size: 0.95rem; cursor: pointer; }
    .btn-cash { background: var(--green); color: #fff; border: none; padding: 14px; border-radius: 10px; font-weight: 800; font-size: 0.95rem; cursor: pointer; }
    .md-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 12px 0; }
    .md-num-btn { height: 42px; border: 1px solid var(--line); background: var(--bg); border-radius: 8px; font-weight: 800; cursor: pointer; }

    .toast {
      position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
      background: var(--ink); color: #fff; padding: 9px 18px; border-radius: 999px;
      font-size: 0.84rem; font-weight: 700; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 200;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>

  <header>
    <div class="logo"><span class="logo-dot"></span>Cafe Ledger</div>
    <nav>
      <button type="button" id="tab-pos" class="nav-btn active">POS</button>
      <button type="button" id="tab-tally" class="nav-btn">MeraGalla &amp; UPI</button>
      <button type="button" id="tab-ledger" class="nav-btn">Ledger</button>
      <button type="button" id="tab-inventory" class="nav-btn">Stock</button>
      <button type="button" id="tab-ruq-kar" class="nav-btn">Credit</button>
    </nav>
  </header>

  <main>
    <!-- POS -->
    <section id="pos-view" class="view active">
      <div class="split-layout">
        <div class="tile-grid" id="menu-grid"></div>
        <div class="card">
          <div class="card-head">
            <span class="card-title">Cart (<span id="cart-qty">0</span>)</span>
            <button type="button" id="clear-btn" class="btn-ghost">Clear</button>
          </div>
          <div class="cart-list" id="cart-items"></div>
          <div class="total-bar">
            <span>Total</span>
            <span>₹<span id="cart-total">0</span></span>
          </div>
          <button type="button" class="btn-primary" id="save-btn" disabled>Bill &amp; Save</button>
        </div>
      </div>
    </section>

    <!-- MERAGALLA & UPI TALLY -->
    <section id="tally-view" class="view">
      <div class="card" style="margin-bottom:14px;">
        <div class="card-head">
          <span class="card-title">Cash &amp; UPI Reconciliation</span>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="date" id="tally-date" />
            <button type="button" id="auto-match-btn" class="btn-ghost">Auto-Match</button>
          </div>
        </div>

        <!-- VISUAL CHANNEL SPLIT BAR -->
        <div class="split-bar-container">
          <div class="split-labels">
            <span id="split-label-cash" style="color:var(--green);">MeraGalla 50% (₹0)</span>
            <span id="split-label-upi" style="color:var(--blue);">UPI 50% (₹0)</span>
          </div>
          <div class="split-track">
            <div id="split-bar-cash" style="width:50%;"></div>
            <div id="split-bar-upi" style="width:50%;"></div>
          </div>
        </div>

        <!-- MERAGALLA VS UPI CARDS -->
        <div class="recon-grid">
          <div class="recon-box galla">
            <div class="recon-top">
              <span class="recon-name">MeraGalla (Cash)</span>
              <span id="rec-galla-status" class="status-pill ok">MATCHED · ₹0</span>
            </div>
            <div class="recon-nums">
              <div>
                <div class="recon-sub">EXPECTED</div>
                <div id="rec-galla-exp" class="recon-big">₹0</div>
              </div>
              <div style="text-align:right;">
                <div class="recon-sub">COUNTED</div>
                <div id="rec-galla-act" class="recon-big">₹0</div>
              </div>
            </div>
            <div id="formula-galla" class="recon-sub">Open ₹0 + Cash ₹0 − Out ₹0</div>
          </div>

          <div class="recon-box upi">
            <div class="recon-top">
              <span class="recon-name">UPI (Online)</span>
              <span id="rec-upi-status" class="status-pill ok">MATCHED · ₹0</span>
            </div>
            <div class="recon-nums">
              <div>
                <div class="recon-sub">EXPECTED</div>
                <div id="rec-upi-exp" class="recon-big">₹0</div>
              </div>
              <div style="text-align:right;">
                <div class="recon-sub">RECEIVED</div>
                <div id="rec-upi-act" class="recon-big">₹0</div>
              </div>
            </div>
            <div id="formula-upi" class="recon-sub">UPI Sales ₹0 − Out ₹0</div>
          </div>
        </div>

        <form id="tally-form">
          <div class="form-grid">
            <div class="field">
              <label>Opening Cash (₹)</label>
              <input type="number" id="tally-opening-cash" step="0.01" placeholder="0" />
            </div>
            <div class="field">
              <label>MeraGalla Counted (₹)</label>
              <input type="number" id="tally-cash-counted" step="0.01" placeholder="0" />
            </div>
            <div class="field">
              <label>UPI Received (₹)</label>
              <input type="number" id="tally-upi-received" step="0.01" placeholder="0" />
            </div>
            <div class="field">
              <label>Note</label>
              <input type="text" id="tally-note" placeholder="Optional" />
            </div>
          </div>
          <button type="submit" class="btn-primary">Save Tally</button>
        </form>
      </div>

      <!-- EXPENSES -->
      <div class="recon-grid">
        <div class="card">
          <div class="card-head">
            <span class="card-title">Personal Outflow</span>
            <span id="tally-pers-sum" class="red bold">₹0</span>
          </div>
          <form id="personal-expense-form" class="form-grid" style="grid-template-columns:1.3fr 0.8fr 0.8fr auto;">
            <input type="text" id="pers-exp-title" placeholder="Item" required />
            <input type="number" id="pers-exp-amount" placeholder="₹" step="0.01" required />
            <select id="pers-exp-mode"><option value="CASH">Cash</option><option value="ONLINE">UPI</option></select>
            <button type="submit" class="btn-ghost">+</button>
          </form>
          <div class="table-wrap" style="margin:0;">
            <table>
              <thead><tr><th>Item</th><th>Mode</th><th>Amt</th><th></th></tr></thead>
              <tbody id="personal-expense-body"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <span class="card-title">Operational Outflow</span>
            <span id="tally-oper-sum" class="amber bold">₹0</span>
          </div>
          <form id="operational-expense-form" class="form-grid" style="grid-template-columns:1.3fr 0.8fr 0.8fr auto;">
            <input type="text" id="oper-exp-title" placeholder="Gas / Milk / Bills" required />
            <input type="number" id="oper-exp-amount" placeholder="₹" step="0.01" required />
            <select id="oper-exp-mode"><option value="CASH">Cash</option><option value="ONLINE">UPI</option></select>
            <button type="submit" class="btn-ghost">+</button>
          </form>
          <div class="table-wrap" style="margin:0;">
            <table>
              <thead><tr><th>Item</th><th>Mode</th><th>Amt</th><th></th></tr></thead>
              <tbody id="operational-expense-body"></tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- LEDGER -->
    <section id="ledger-view" class="view">
      <div class="card" style="margin-bottom:14px;">
        <div class="card-head" style="flex-wrap:wrap;gap:8px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <input type="date" id="filter-date" />
            <input type="time" id="filter-from-time" />
            <input type="time" id="filter-to-time" />
            <button type="button" id="reset-date-btn" class="btn-ghost">All</button>
          </div>
          <button type="button" id="export-excel-btn" class="btn-ghost" style="background:var(--green);color:#fff;border:none;">Excel (.xlsx)</button>
        </div>

        <div class="kpi-strip" style="margin:0;">
          <div class="kpi-tile"><div class="kpi-lbl">Bills</div><div class="kpi-val" id="stat-entries">0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Units</div><div class="kpi-val" id="stat-qty">0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Sales</div><div class="kpi-val" id="stat-revenue">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Cash Sales</div><div class="kpi-val" style="color:var(--green);" id="stat-ledger-cash">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">UPI Sales</div><div class="kpi-val" style="color:var(--blue);" id="stat-ledger-upi">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Purchases</div><div class="kpi-val red" id="stat-purchases">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Day Profit</div><div class="kpi-val" id="stat-profit-daily">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Week Profit</div><div class="kpi-val" id="stat-profit-weekly">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">30d Profit</div><div class="kpi-val" id="stat-profit-monthly">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">ABV</div><div class="kpi-val" id="stat-abv">₹0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Wk Growth</div><div class="kpi-val" id="stat-growth-lw">0%</div></div>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Mode</th><th>Items</th><th>Qty</th><th>Total</th><th></th></tr></thead>
          <tbody id="ledger-body"></tbody>
        </table>
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="card-head"><span class="card-title">Purchase Entry (+Stock)</span></div>
        <form id="purchase-form" class="form-grid" style="grid-template-columns:1.4fr 0.7fr 0.8fr 0.8fr 1fr 0.9fr auto;margin:0;">
          <select id="pur-product-select" required></select>
          <input type="number" id="pur-qty" placeholder="Qty" min="1" required />
          <input type="number" id="pur-amount" placeholder="Cost ₹" step="0.01" required />
          <select id="pur-mode"><option value="CASH">Cash</option><option value="ONLINE">UPI</option></select>
          <input type="text" id="pur-note" placeholder="Note" />
          <input type="date" id="pur-date" />
          <button type="submit" class="btn-ghost" style="background:var(--ink);color:#fff;">Add</button>
        </form>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Product</th><th>Qty</th><th>Mode</th><th>Cost</th><th></th></tr></thead>
          <tbody id="purchase-body"></tbody>
        </table>
      </div>
    </section>

    <!-- INVENTORY -->
    <section id="inventory-view" class="view">
      <div class="card" style="margin-bottom:14px;">
        <div class="card-head"><span class="card-title">Stock Control</span></div>
        <form id="inventory-form" class="form-grid" style="grid-template-columns:1.4fr 0.7fr 1.2fr 0.9fr auto;">
          <select id="inv-product-select" required></select>
          <input type="number" id="inv-qty" placeholder="Qty" min="1" required />
          <input type="text" id="inv-note" placeholder="Note" />
          <input type="date" id="inv-date" />
          <button type="submit" class="btn-ghost" style="background:var(--ink);color:#fff;">+ Stock</button>
        </form>
        <div class="kpi-strip" style="margin:0;">
          <div class="kpi-tile"><div class="kpi-lbl">Products</div><div class="kpi-val" id="inv-stat-skus">0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Total Units</div><div class="kpi-val" style="color:var(--green);" id="inv-stat-units">0</div></div>
          <div class="kpi-tile"><div class="kpi-lbl">Low / Out</div><div class="kpi-val red" id="inv-stat-low">0</div></div>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Product</th><th>Stock Level</th><th>Note</th><th>Adjust</th><th></th></tr></thead>
          <tbody id="inventory-body"></tbody>
        </table>
      </div>
    </section>

    <!-- RUQ_KAR (CREDIT) -->
    <section id="ruq-kar-view" class="view">
      <div class="card" style="margin-bottom:14px;">
        <form id="rk-create-form" class="form-grid" style="grid-template-columns:1.4fr 1fr auto;margin-bottom:10px;">
          <input type="text" id="rk-customer-name" placeholder="Customer Name" required />
          <input type="text" id="rk-customer-phone" placeholder="Phone" />
          <button type="submit" class="btn-ghost" style="background:var(--ink);color:#fff;">Open Tab</button>
        </form>
        <div class="rk-bar">
          <span class="badge" style="background:var(--amber-soft);color:var(--amber);">Open: <b id="rk-stat-customers">0</b></span>
          <span class="badge" style="background:var(--red-soft);color:var(--red);">Due: <b id="rk-stat-due">₹0</b></span>
          <div id="rk-customer-chips" style="display:flex;gap:6px;flex-wrap:wrap;"></div>
        </div>
      </div>

      <div class="split-layout">
        <div class="tile-grid" id="rk-menu-grid"></div>
        <div class="card">
          <div class="card-head">
            <span class="card-title" id="rk-active-title">Select Account</span>
            <button type="button" id="rk-delete-acc-btn" class="btn-ghost" disabled>Drop</button>
          </div>
          <div class="cart-list" id="rk-active-items"></div>
          <div class="total-bar">
            <span>Due</span>
            <span>₹<span id="rk-active-total">0</span></span>
          </div>
          <button type="button" class="btn-primary" id="rk-settle-btn" disabled>Settle Tab</button>
        </div>
      </div>
    </section>
  </main>

  <!-- PAYMENT MODAL -->
  <div class="backdrop" id="pay-modal-backdrop">
    <div class="modal">
      <div class="card-title" id="pay-modal-title">Bill</div>
      <div class="muted" id="pay-modal-meta" style="margin-top:2px;">Select payment channel</div>
      <div class="pay-grid">
        <button type="button" class="btn-upi" id="pay-online-btn">UPI</button>
        <button type="button" class="btn-cash" id="pay-cash-btn">MeraGalla (Cash)</button>
      </div>
      <button type="button" class="btn-ghost" id="pay-cancel-btn" style="width:100%;">Cancel</button>
    </div>
  </div>

  <!-- MARKDOWN MODAL -->
  <div class="backdrop" id="md-modal-backdrop">
    <div class="modal">
      <div class="card-title">Discount (₹)</div>
      <div class="md-grid">
        <button type="button" class="md-num-btn" data-val="1">1</button>
        <button type="button" class="md-num-btn" data-val="2">2</button>
        <button type="button" class="md-num-btn" data-val="3">3</button>
        <button type="button" class="md-num-btn" data-val="4">4</button>
        <button type="button" class="md-num-btn" data-val="5">5</button>
        <button type="button" class="md-num-btn" data-val="6">6</button>
        <button type="button" class="md-num-btn" data-val="7">7</button>
        <button type="button" class="md-num-btn" data-val="8">8</button>
        <button type="button" class="md-num-btn" data-val="9">9</button>
        <button type="button" class="md-num-btn" data-val="10">10</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="btn-ghost" id="md-clear-btn">Clear</button>
        <button type="button" class="btn-ghost" id="md-close-btn">Close</button>
      </div>
    </div>
  </div>

  <div class="toast" id="toast">Saved</div>
  <script src="/app.js"></script>
</body>
</html>`);
});

app.listen(PORT, function() {
  console.log('Server running on port ' + PORT);
});
