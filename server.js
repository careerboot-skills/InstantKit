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
  { id: 'cigarette-10', name: 'Cigarette', price: 10, cat: 'Smoke' },
  { id: 'cigarette-15', name: 'Cigarette', price: 15, cat: 'Smoke' },
  { id: 'pani-10', name: 'Pani', price: 10, cat: 'Drinks' },
  { id: 'pani-20', name: 'Pani', price: 20, cat: 'Drinks' }
];

function matchExactMenuItem(rawTitle) {
  var cleaned = String(rawTitle || '').trim().toLowerCase();
  if (!cleaned) return null;
  var priceMatch = cleaned.match(/\s*(?:@|₹|rs\.?|-)?\s*(\d+(?:\.\d+)?)\s*$/);
  var parsedPrice = priceMatch ? Number(priceMatch[1]) : NaN;
  var nameOnly = priceMatch ? cleaned.slice(0, priceMatch.index).trim() : cleaned;

  if (!isNaN(parsedPrice) && parsedPrice > 0) {
    var exactWithPrice = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase() === nameOnly && Number(m.price) === parsedPrice;
    });
    if (exactWithPrice) return exactWithPrice;
  }

  return MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === cleaned || m.id === cleaned;
  }) || null;
}

function resolveMenuItemName(rawName, rawPrice) {
  var name = String(rawName || '').trim();
  var price = Number(rawPrice);
  var lower = name.toLowerCase();

  var exact = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === lower && Number(m.price) === price;
  });
  if (exact) return exact.name;

  if (lower.indexOf('chai') !== -1) {
    var chaiMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase().indexOf('chai') !== -1 && Number(m.price) === price;
    });
    if (chaiMatch) return chaiMatch.name;
  }

  if (lower.indexOf('momo') !== -1) {
    var momoMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase().indexOf('momo') !== -1 && Number(m.price) === price;
    });
    if (momoMatch) return momoMatch.name;
  }

  if (lower.indexOf('bun') !== -1) {
    var bunMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase().indexOf('bun') !== -1 && Number(m.price) === price;
    });
    if (bunMatch) return bunMatch.name;
  }

  if (lower.indexOf('cigarette') !== -1 || lower.indexOf('cig') !== -1) {
    var cigMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase().indexOf('cigarette') !== -1 && Number(m.price) === price;
    });
    if (cigMatch) return cigMatch.name;
  }

  if (lower.indexOf('pani') !== -1 || lower.indexOf('water') !== -1) {
    var paniMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase() === 'pani' && Number(m.price) === price;
    });
    if (paniMatch) return paniMatch.name;
    return 'Pani';
  }

  if (lower.indexOf('cookie') !== -1) {
    var cookieMatch = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase() === 'cookie' && Number(m.price) === price;
    });
    if (cookieMatch) return cookieMatch.name;
    return 'Cookie';
  }

  var nameOnly = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === lower;
  });
  if (nameOnly) return nameOnly.name;

  return name || 'Unknown Item';
}

function getItemCategory(itemName) {
  var lower = String(itemName || '').toLowerCase();
  if (lower.indexOf('chai') !== -1) return 'Chai';
  if (lower.indexOf('momo') !== -1) return 'Momos';
  if (lower.indexOf('cigarette') !== -1 || lower.indexOf('cig') !== -1) return 'Smoke';
  if (lower.indexOf('pani') !== -1 || lower.indexOf('water') !== -1) return 'Drinks';
  if (lower.indexOf('bun') !== -1 || lower.indexOf('cookie') !== -1) return 'Snacks';
  return 'Other';
}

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

const expenseEntrySchema = new mongoose.Schema({
  expenseType: { type: String, enum: ['PERSONAL', 'OPERATIONAL'], required: true },
  title: { type: String, required: true, trim: true },
  qty: { type: Number, default: 1 },
  amount: { type: Number, required: true },
  payMode: { type: String, enum: ['CASH', 'ONLINE'], default: 'CASH' },
  note: { type: String, default: '', trim: true },
  inventorySynced: { type: Boolean, default: false },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const tallyEntrySchema = new mongoose.Schema({
  dateStr: { type: String, required: true, unique: true },
  fromTime: { type: String, default: '' },
  toTime: { type: String, default: '' },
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
const ExpenseEntry = mongoose.model('ExpenseEntry', expenseEntrySchema);
const TallyEntry = mongoose.model('TallyEntry', tallyEntrySchema);
const RuqKarAccount = mongoose.model('RuqKarAccount', ruqKarAccountSchema);
const InventoryStock = mongoose.model('InventoryStock', inventoryStockSchema);

function getISTDateString(date) {
  var d = date || new Date();
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(0, 10);
}

function getISTTimeString(date) {
  if (!date) return '';
  var d = new Date(date);
  if (isNaN(d.getTime())) return '';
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
    if (!entry.createdAt) return true;
    var hhmm = getISTTimeString(entry.createdAt);
    if (!hhmm) return true;
    if (fromTime && hhmm < fromTime) return false;
    if (toTime && hhmm > toTime) return false;
    return true;
  });
}

function normalizePaymentMethod(rawMethod) {
  var m = String(rawMethod || '').trim().toUpperCase();
  return m === 'ONLINE' ? 'ONLINE' : 'CASH';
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
    totalAmount: totalAmount,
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
    return {
      productKey: matched.id,
      productName: matched.name,
      price: matched.price
    };
  }

  var resolvedName = resolveMenuItemName(name, price);
  var cleanPrice = !isNaN(price) && price > 0 ? price : 0;
  var key = resolvedName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + (cleanPrice > 0 ? ('-' + cleanPrice) : '');
  return {
    productKey: key,
    productName: resolvedName,
    price: cleanPrice
  };
}

async function addStockToInventory(rawProduct, qty, note, dateStr, rawPrice) {
  var addQty = Number(qty) || 0;
  if (addQty <= 0) return null;
  var meta = resolveProductKeyAndMeta(rawProduct, rawPrice);
  var dStr = dateStr || getISTDateString();

  var existing = await InventoryStock.findOne({ productKey: meta.productKey });
  if (!existing) {
    existing = await InventoryStock.findOne({
      productName: new RegExp('^' + meta.productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i')
    });
  }

  if (existing) {
    existing.stockQty = Number(existing.stockQty || 0) + addQty;
    if (meta.price > 0) existing.price = meta.price;
    if (note) existing.note = note;
    existing.dateStr = dStr;
    existing.updatedAt = new Date();
    await existing.save();
    return existing;
  }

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
    return { pct: null, label: 'N/A', status: 'New' };
  }
  var pct = ((currentVal - prevVal) / prevVal) * 100;
  var sign = pct > 0 ? '+' : '';
  var status = pct > 0 ? 'Up' : (pct < 0 ? 'Down' : 'Flat');
  return {
    pct: Number(pct.toFixed(1)),
    label: sign + pct.toFixed(1) + '%',
    status: status
  };
}

function computeAnalyticsFromEntries(salesEntries, expenseEntries, anchorDateStr, fromTime, toTime) {
  var filteredSales = filterByTimePeriod(salesEntries, fromTime, toTime);
  var filteredExpenses = filterByTimePeriod(expenseEntries || [], fromTime, toTime);

  var sameDayPrevStr = shiftDateStr(anchorDateStr, -7);
  var monSunWeek = getMonSunWeekRange(anchorDateStr);
  var prevMonSunStart = shiftDateStr(monSunWeek.start, -7);
  var prevMonSunEnd = shiftDateStr(monSunWeek.end, -7);
  var curMonthStart = shiftDateStr(anchorDateStr, -29);
  var prevMonthStart = shiftDateStr(anchorDateStr, -59);
  var prevMonthEnd = shiftDateStr(anchorDateStr, -30);

  var curDayRev = 0;
  var prevSameDayRev = 0;
  var curWeekRev = 0;
  var prevWeekRev = 0;
  var curMonthRev = 0;
  var prevMonthRev = 0;

  filteredSales.forEach(function(e) {
    var d = e.dateStr;
    var amt = Number(e.totalAmount || 0);
    if (d === anchorDateStr) curDayRev += amt;
    if (d === sameDayPrevStr) prevSameDayRev += amt;
    if (d >= monSunWeek.start && d <= monSunWeek.end) curWeekRev += amt;
    if (d >= prevMonSunStart && d <= prevMonSunEnd) prevWeekRev += amt;
    if (d >= curMonthStart && d <= anchorDateStr) curMonthRev += amt;
    if (d >= prevMonthStart && d <= prevMonthEnd) prevMonthRev += amt;
  });

  var curDayPersExp = 0;
  var curDayOperExp = 0;
  var curWeekPersExp = 0;
  var curWeekOperExp = 0;
  var curMonthPersExp = 0;
  var curMonthOperExp = 0;

  filteredExpenses.forEach(function(ex) {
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
    profit: {
      daily: {
        sales: curDayRev,
        personalExpenses: curDayPersExp,
        operationalExpenses: curDayOperExp,
        totalExpenses: curDayExpTotal,
        netProfit: curDayRev - curDayExpTotal
      },
      weekly: {
        start: monSunWeek.start,
        end: monSunWeek.end,
        sales: curWeekRev,
        personalExpenses: curWeekPersExp,
        operationalExpenses: curWeekOperExp,
        totalExpenses: curWeekExpTotal,
        netProfit: curWeekRev - curWeekExpTotal
      },
      monthly: {
        sales: curMonthRev,
        personalExpenses: curMonthPersExp,
        operationalExpenses: curMonthOperExp,
        totalExpenses: curMonthExpTotal,
        netProfit: curMonthRev - curMonthExpTotal
      }
    }
  };
}

app.get('/api/inventory', async function(req, res) {
  try {
    var items = await InventoryStock.find({}).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({ inventory: items });
  } catch (err) {
    console.error('Inventory fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch inventory' });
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
      return res.status(400).json({ error: 'Product and positive quantity are required' });
    }

    var savedItem = await addStockToInventory(rawProduct, qty, note, dateStr, body.price);
    res.status(201).json({ success: true, item: savedItem });
  } catch (err) {
    console.error('Inventory add error:', err);
    res.status(500).json({ error: 'Failed to add stock to inventory' });
  }
});

app.patch('/api/inventory/:id', async function(req, res) {
  try {
    var body = req.body || {};
    var item = await InventoryStock.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Inventory item not found' });
    }
    if (body.stockQty !== undefined) {
      item.stockQty = Math.max(0, Number(body.stockQty) || 0);
    }
    if (body.note !== undefined) {
      item.note = String(body.note || '').trim();
    }
    item.updatedAt = new Date();
    await item.save();
    res.json({ success: true, item: item });
  } catch (err) {
    console.error('Inventory update error:', err);
    res.status(500).json({ error: 'Failed to update inventory' });
  }
});

app.delete('/api/inventory/:id', async function(req, res) {
  try {
    await InventoryStock.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Inventory delete error:', err);
    res.status(500).json({ error: 'Failed to delete inventory item' });
  }
});

app.get('/api/expenses', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) {
      filter.dateStr = String(req.query.date).slice(0, 10);
    }
    if (req.query.type) {
      filter.expenseType = String(req.query.type).toUpperCase();
    }
    var expenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    expenses = filterByTimePeriod(expenses, req.query.fromTime, req.query.toTime);
    res.json({ expenses: expenses });
  } catch (err) {
    console.error('Expense fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

app.post('/api/expenses', async function(req, res) {
  try {
    var body = req.body || {};
    var expenseType = String(body.expenseType || '').trim().toUpperCase();
    var title = String(body.title || body.rawName || '').trim();
    var qty = Number(body.qty);
    if (isNaN(qty) || qty <= 0) qty = 1;
    var amount = Number(body.amount);
    var payMode = normalizePaymentMethod(body.payMode);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if (expenseType !== 'PERSONAL' && expenseType !== 'OPERATIONAL') {
      return res.status(400).json({ error: 'Expense type must be PERSONAL or OPERATIONAL' });
    }
    if (!title || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Expense description and positive amount are required' });
    }

    var syncedItem = null;
    var inventorySynced = false;
    var menuMatch = null;

    if (expenseType === 'OPERATIONAL') {
      menuMatch = matchExactMenuItem(title);
      if (menuMatch) {
        syncedItem = await addStockToInventory(
          menuMatch.id,
          qty,
          note || ('From Operational Exp: ₹' + amount),
          dateStr,
          menuMatch.price
        );
        inventorySynced = Boolean(syncedItem);
      }
    }

    var created = new ExpenseEntry({
      expenseType: expenseType,
      title: menuMatch ? menuMatch.name : title,
      qty: qty,
      amount: Math.round(amount * 100) / 100,
      payMode: payMode,
      note: note,
      inventorySynced: inventorySynced,
      dateStr: dateStr
    });
    await created.save();

    res.status(201).json({
      success: true,
      expense: created,
      inventorySynced: inventorySynced,
      inventoryItem: syncedItem
    });
  } catch (err) {
    console.error('Expense create error:', err);
    res.status(500).json({ error: 'Failed to save expense' });
  }
});

app.delete('/api/expenses/:id', async function(req, res) {
  try {
    await ExpenseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Expense delete error:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

app.post('/api/ledger', async function(req, res) {
  try {
    var items = req.body && req.body.items;
    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    var totalAmount = 0;
    var totalQty = 0;
    var formattedItems = items.map(function(item) {
      var price = Number(item.price) || 0;
      var qty = Number(item.qty) || 0;
      var gross = price * qty;
      var rawMarkdown = Number(item.markdown) || 0;
      var markdown = Math.max(0, Math.min(gross, rawMarkdown));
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
      totalAmount: totalAmount,
      totalQty: totalQty,
      dateStr: getISTDateString()
    });

    await entry.save();
    await deductSoldItemsFromInventory(items);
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
    console.error('Fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch ledger' });
  }
});

app.get('/api/tally', async function(req, res) {
  try {
    var dateStr = req.query.date ? String(req.query.date).slice(0, 10) : getISTDateString();
    var tally = await TallyEntry.findOne({ dateStr: dateStr }).lean();
    res.json({ tally: tally || null });
  } catch (err) {
    console.error('Tally fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch tally' });
  }
});

app.post('/api/tally', async function(req, res) {
  try {
    var body = req.body || {};
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();
    var fromTime = body.fromTime ? String(body.fromTime).trim() : '';
    var toTime = body.toTime ? String(body.toTime).trim() : '';
    var openingCash = Math.round((Number(body.openingCash) || 0) * 100) / 100;
    var cashCounted = Math.round((Number(body.cashCounted) || 0) * 100) / 100;
    var upiReceived = Math.round((Number(body.upiReceived) || 0) * 100) / 100;
    var note = String(body.note || '').trim();

    var updated = await TallyEntry.findOneAndUpdate(
      { dateStr: dateStr },
      {
        $set: {
          dateStr: dateStr,
          fromTime: fromTime,
          toTime: toTime,
          openingCash: openingCash,
          cashCounted: cashCounted,
          upiReceived: upiReceived,
          note: note,
          updatedAt: new Date()
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({ success: true, tally: updated });
  } catch (err) {
    console.error('Tally save error:', err);
    res.status(500).json({ error: 'Failed to save tally' });
  }
});

app.get('/api/ruq-kar', async function(req, res) {
  try {
    var filter = {};
    if (req.query.status) {
      filter.status = String(req.query.status).toUpperCase();
    }
    var accounts = await RuqKarAccount.find(filter).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({ accounts: accounts });
  } catch (err) {
    console.error('Ruq_Kar fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch Ruq_Kar accounts' });
  }
});

app.post('/api/ruq-kar', async function(req, res) {
  try {
    var body = req.body || {};
    var customerName = String(body.customerName || '').trim();
    var phone = String(body.phone || '').trim();
    if (!customerName) {
      return res.status(400).json({ error: 'Customer name is required' });
    }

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
    console.error('Ruq_Kar create error:', err);
    res.status(500).json({ error: 'Failed to create Ruq_Kar customer' });
  }
});

app.post('/api/ruq-kar/:id/items', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) {
      return res.status(404).json({ error: 'Customer account not found' });
    }
    if (account.status === 'SETTLED') {
      return res.status(400).json({ error: 'Account is already settled' });
    }

    var incomingItems = (req.body && req.body.items) || [];
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return res.status(400).json({ error: 'No items provided' });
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
        found.addedAt = new Date();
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
    console.error('Ruq_Kar add item error:', err);
    res.status(500).json({ error: 'Failed to add items to Ruq_Kar' });
  }
});

app.patch('/api/ruq-kar/:id/items', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) {
      return res.status(404).json({ error: 'Customer account not found' });
    }
    var norm = normalizeRuqKarItems((req.body && req.body.items) || []);
    account.items = norm.items;
    account.totalAmount = norm.totalAmount;
    account.totalQty = norm.totalQty;
    account.updatedAt = new Date();
    await account.save();
    res.json({ success: true, account: account });
  } catch (err) {
    console.error('Ruq_Kar update items error:', err);
    res.status(500).json({ error: 'Failed to update Ruq_Kar items' });
  }
});

app.post('/api/ruq-kar/:id/settle', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) {
      return res.status(404).json({ error: 'Customer account not found' });
    }

    var norm = normalizeRuqKarItems(account.items);
    if (norm.items.length === 0 || norm.totalQty <= 0) {
      return res.status(400).json({ error: 'No pending items to settle' });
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
    console.error('Ruq_Kar settle error:', err);
    res.status(500).json({ error: 'Failed to settle Ruq_Kar account into ledger' });
  }
});

app.delete('/api/ruq-kar/:id', async function(req, res) {
  try {
    await RuqKarAccount.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Ruq_Kar delete error:', err);
    res.status(500).json({ error: 'Failed to delete Ruq_Kar account' });
  }
});

app.get('/api/ledger/growth', async function(req, res) {
  try {
    var anchorDate = req.query.date ? String(req.query.date) : getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var min30 = shiftDateStr(anchorDate, -29);
    var salesEntries = await LedgerEntry.find({
      dateStr: { $gte: minDate, $lte: anchorDate }
    }).lean();
    var expenseEntries = await ExpenseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();

    var analytics = computeAnalyticsFromEntries(
      salesEntries,
      expenseEntries,
      anchorDate,
      req.query.fromTime,
      req.query.toTime
    );
    res.json(analytics);
  } catch (err) {
    console.error('Growth error:', err);
    res.status(500).json({ error: 'Failed to compute growth and profit' });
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

app.get('/api/ledger/export', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) {
      filter.dateStr = String(req.query.date);
    }
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    entries = filterByTimePeriod(entries, req.query.fromTime, req.query.toTime);

    var filteredExpenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    filteredExpenses = filterByTimePeriod(filteredExpenses, req.query.fromTime, req.query.toTime);

    var anchorDate = req.query.date ? String(req.query.date) : getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var min30 = shiftDateStr(anchorDate, -29);
    var growthSales = await LedgerEntry.find({
      dateStr: { $gte: minDate, $lte: anchorDate }
    }).lean();
    var growthExpenses = await ExpenseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();

    var analytics = computeAnalyticsFromEntries(
      growthSales,
      growthExpenses,
      anchorDate,
      req.query.fromTime,
      req.query.toTime
    );

    var totalBills = entries.length;
    var totalQty = 0;
    var totalRevenue = 0;
    var cashRevenue = 0;
    var upiRevenue = 0;
    var totalMarkdown = 0;
    var itemMap = {};
    var categoryMap = {};

    entries.forEach(function(entry) {
      var amt = Number(entry.totalAmount || 0);
      totalQty += Number(entry.totalQty || 0);
      totalRevenue += amt;
      if (normalizePaymentMethod(entry.paymentMethod) === 'ONLINE') upiRevenue += amt;
      else cashRevenue += amt;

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
        categoryMap[cat].itemsSet[exactName + ' ₹' + priceNum] = true;
        categoryMap[cat].qty += qtyNum;
        categoryMap[cat].markdown += mdNum;
        categoryMap[cat].revenue += subNum;
      });
    });

    var filteredPersonalExp = 0;
    var filteredOperationalExp = 0;
    filteredExpenses.forEach(function(ex) {
      var amt = Number(ex.amount || 0);
      if (String(ex.expenseType || '').toUpperCase() === 'PERSONAL') filteredPersonalExp += amt;
      else filteredOperationalExp += amt;
    });
    var filteredTotalExp = filteredPersonalExp + filteredOperationalExp;
    var periodProfit = totalRevenue - filteredTotalExp;

    var abv = totalBills > 0 ? Number((totalRevenue / totalBills).toFixed(2)) : 0;
    var upt = totalBills > 0 ? Number((totalQty / totalBills).toFixed(2)) : 0;

    var workbook = new ExcelJS.Workbook();
    workbook.creator = 'Ledger POS';
    workbook.created = new Date();

    var summarySheet = workbook.addWorksheet('Visual Summary', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    summarySheet.columns = [
      { width: 28 },
      { width: 18 },
      { width: 22 },
      { width: 18 }
    ];

    var titleRow = summarySheet.addRow(['LEDGER POS • VISUAL SUMMARY']);
    summarySheet.mergeCells('A1:D1');
    titleRow.height = 30;
    titleRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var subRow = summarySheet.addRow([
      (req.query.date || 'All Dates') + ' • ' + (req.query.fromTime || '00:00') + '–' + (req.query.toTime || '23:59')
    ]);
    summarySheet.mergeCells('A2:D2');
    subRow.height = 20;
    subRow.getCell(1).font = { italic: true, size: 10, color: { argb: 'FFCBD5E1' } };
    subRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    summarySheet.addRow([]).height = 8;

    var kpiHeader = summarySheet.addRow(['Metric', 'Value', 'Visual Scale', 'Status']);
    kpiHeader.height = 24;
    kpiHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var maxVisualAmt = Math.max(1, totalRevenue, cashRevenue, upiRevenue, filteredPersonalExp, filteredOperationalExp);
    function makeBar(val) {
      var ratio = Math.max(0, Math.min(1, Number(val || 0) / maxVisualAmt));
      var blocks = Math.round(ratio * 12);
      return '■'.repeat(blocks) + '□'.repeat(12 - blocks);
    }

    var kpiRows = [
      ['Revenue (₹)', totalRevenue, makeBar(totalRevenue), 'Sales'],
      ['Cash In (₹)', cashRevenue, makeBar(cashRevenue), 'Cash'],
      ['UPI In (₹)', upiRevenue, makeBar(upiRevenue), 'UPI'],
      ['Personal Exp (₹)', filteredPersonalExp, makeBar(filteredPersonalExp), 'Expense'],
      ['Operational Exp (₹)', filteredOperationalExp, makeBar(filteredOperationalExp), 'Expense'],
      ['Actual Net Profit (₹)', periodProfit, makeBar(Math.max(0, periodProfit)), periodProfit >= 0 ? '▲ Profit' : '▼ Loss'],
      ['Daily Profit (₹)', analytics.profit.daily.netProfit, makeBar(Math.max(0, analytics.profit.daily.netProfit)), anchorDate],
      ['Weekly Profit (₹)', analytics.profit.weekly.netProfit, makeBar(Math.max(0, analytics.profit.weekly.netProfit)), 'Mon–Sun'],
      ['Monthly Profit (₹)', analytics.profit.monthly.netProfit, makeBar(Math.max(0, analytics.profit.monthly.netProfit)), '30d'],
      ['Bills', totalBills, makeBar(totalBills * 10), 'Count'],
      ['Units Sold', totalQty, makeBar(totalQty * 10), 'Units'],
      ['Markdown (₹)', totalMarkdown, makeBar(totalMarkdown), 'Disc'],
      ['ABV (₹)', abv, makeBar(abv), 'Avg Bill'],
      ['UPT', upt, makeBar(upt * 20), 'Units/Bill'],
      ['vs Same Day Last Wk', analytics.sameDayLastWeek.label, '', analytics.sameDayLastWeek.status],
      ['vs Last Wk (Mon–Sun)', analytics.lastWeek.label, '', analytics.lastWeek.status],
      ['vs Last 30d', analytics.lastMonth.label, '', analytics.lastMonth.status]
    ];

    kpiRows.forEach(function(r, idx) {
      var row = summarySheet.addRow(r);
      row.height = 21;
      var bg = idx % 2 === 0 ? 'FFF8FAFC' : 'FFE2E8F0';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 1) {
          cell.font = { bold: true, size: 10.5, color: { argb: 'FF0F172A' } };
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        } else if (colNumber === 2) {
          var fontColor = 'FF0F172A';
          if (idx >= 5 && idx <= 8) fontColor = Number(r[1]) >= 0 ? 'FF059669' : 'FFDC2626';
          cell.font = { bold: true, size: 10.5, color: { argb: fontColor } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else if (colNumber === 3) {
          cell.font = { size: 10, color: { argb: 'FF0F766E' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.font = { bold: true, size: 10, color: { argb: 'FF334155' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      });
    });

    summarySheet.addRow([]).height = 10;

    var itemHeader = summarySheet.addRow(['Item', 'Price (₹)', 'Qty', 'Revenue (₹)']);
    itemHeader.height = 23;
    itemHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var itemStartRow = itemHeader.number + 1;
    var itemList = Object.values(itemMap).sort(function(a, b) { return b.revenue - a.revenue; });

    itemList.forEach(function(it) {
      var r = summarySheet.addRow([it.name, it.price, it.qty, it.revenue]);
      r.height = 21;
      r.eachCell(function(cell) {
        cell.font = { size: 10.5, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
    });

    var itemEndRow = summarySheet.lastRow.number;
    if (itemEndRow >= itemStartRow) {
      summarySheet.addConditionalFormatting({
        ref: 'D' + itemStartRow + ':D' + itemEndRow,
        rules: [{
          type: 'colorScale',
          cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
          color: [{ argb: 'FFFEE2E2' }, { argb: 'FFFEF08A' }, { argb: 'FF86EFAC' }]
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

    var catSheet = workbook.addWorksheet('Categories', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    catSheet.columns = [
      { width: 16 },
      { width: 42 },
      { width: 12 },
      { width: 14 },
      { width: 16 },
      { width: 14 }
    ];

    var catHeader = catSheet.addRow(['Category', 'Items', 'Qty', 'MD (₹)', 'Revenue (₹)', 'Share']);
    catHeader.height = 24;
    catHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var catStartRow = catHeader.number + 1;
    var catList = Object.values(categoryMap).sort(function(a, b) { return b.revenue - a.revenue; });

    catList.forEach(function(c, idx) {
      var sharePct = totalRevenue > 0 ? Number(((c.revenue / totalRevenue) * 100).toFixed(1)) : 0;
      var row = catSheet.addRow([
        c.category,
        Object.keys(c.itemsSet).join(', '),
        c.qty,
        c.markdown,
        c.revenue,
        sharePct + '%'
      ]);
      row.height = 21;
      var bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.font = { size: 10.5, color: { argb: 'FF0F172A' }, bold: colNumber === 1 || colNumber === 5 };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: (colNumber === 1 || colNumber === 2) ? 'left' : 'center' };
      });
    });

    var catEndRow = catSheet.lastRow.number;
    if (catEndRow >= catStartRow) {
      catSheet.addConditionalFormatting({
        ref: 'E' + catStartRow + ':E' + catEndRow,
        rules: [{
          type: 'colorScale',
          cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
          color: [{ argb: 'FFFEE2E2' }, { argb: 'FFFEF08A' }, { argb: 'FF86EFAC' }]
        }]
      });
      catSheet.addConditionalFormatting({
        ref: 'C' + catStartRow + ':C' + catEndRow,
        rules: [{
          type: 'dataBar',
          cfvo: [{ type: 'min' }, { type: 'max' }],
          color: { argb: 'FF3B82F6' }
        }]
      });
    }

    var catTotalRow = catSheet.addRow([
      'TOTAL',
      '',
      totalQty,
      totalMarkdown,
      totalRevenue,
      totalRevenue > 0 ? '100%' : '0%'
    ]);
    catTotalRow.height = 23;
    catTotalRow.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    var ledgerSheet = workbook.addWorksheet('Sales Ledger', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    ledgerSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Time', key: 'time', width: 14 },
      { header: 'Mode', key: 'method', width: 11 },
      { header: 'Items', key: 'items', width: 48 },
      { header: 'Qty', key: 'qty', width: 10 },
      { header: 'Amount (₹)', key: 'amount', width: 15 }
    ];

    var lHeader = ledgerSheet.getRow(1);
    lHeader.height = 24;
    lHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    entries.forEach(function(entry, idx) {
      var timeStr = new Date(entry.createdAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
      var itemsText = (entry.items || []).map(function(i) {
        var exactName = resolveMenuItemName(i.name, i.price);
        var md = Number(i.markdown || 0);
        return exactName + ' ×' + i.qty + (md > 0 ? ' (-₹' + md + ')' : '');
      }).join(', ');

      var row = ledgerSheet.addRow({
        date: entry.dateStr,
        time: timeStr,
        method: normalizePaymentMethod(entry.paymentMethod) === 'ONLINE' ? 'UPI' : 'CASH',
        items: itemsText,
        qty: entry.totalQty,
        amount: entry.totalAmount
      });
      row.height = 21;
      var rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.font = { size: 10.5, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: colNumber === 4 ? 'left' : 'center' };
      });
    });

    var lastLedgerRow = ledgerSheet.lastRow.number;
    if (lastLedgerRow >= 2) {
      ledgerSheet.addConditionalFormatting({
        ref: 'F2:F' + lastLedgerRow,
        rules: [{
          type: 'colorScale',
          cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
          color: [{ argb: 'FFFEF3C7' }, { argb: 'FFFDE68A' }, { argb: 'FF34D399' }]
        }]
      });
    }

    var expSheet = workbook.addWorksheet('Expenses', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    expSheet.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Time', key: 'time', width: 14 },
      { header: 'Type', key: 'expenseType', width: 15 },
      { header: 'Item', key: 'title', width: 26 },
      { header: 'Qty', key: 'qty', width: 9 },
      { header: 'Mode', key: 'payMode', width: 11 },
      { header: 'Stock Sync', key: 'synced', width: 13 },
      { header: 'Amount (₹)', key: 'amount', width: 15 }
    ];

    var eHeader = expSheet.getRow(1);
    eHeader.height = 24;
    eHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    filteredExpenses.forEach(function(ex, idx) {
      var timeStr = ex.createdAt
        ? new Date(ex.createdAt).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
          })
        : '—';
      var eRow = expSheet.addRow({
        date: ex.dateStr,
        time: timeStr,
        expenseType: String(ex.expenseType || '').toUpperCase(),
        title: ex.title,
        qty: Number(ex.qty || 1),
        payMode: normalizePaymentMethod(ex.payMode) === 'ONLINE' ? 'UPI' : 'CASH',
        synced: ex.inventorySynced ? '✓ Stock' : '—',
        amount: Number(ex.amount || 0)
      });
      eRow.height = 21;
      var eBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFFFFBEB';
      eRow.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: eBg } };
        cell.font = { size: 10.5, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: colNumber === 4 ? 'left' : 'center' };
      });
    });

    var fileName = 'Accountancy_' + (req.query.date || 'All') + '.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="' + fileName + '"');

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Excel export error:', err);
    res.status(500).json({ error: 'Failed to export Excel' });
  }
});

app.get('/app.js', function(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(
    'var MENU_ITEMS = ' + JSON.stringify(MENU_ITEMS) + ';\n' +
    `
var STORAGE_KEY = 'cafe_ledger_backup_v1';
var EXPENSE_STORAGE_KEY = 'cafe_tally_expenses_v1';
var TALLY_STORAGE_KEY = 'cafe_cash_upi_tally_v1';
var RUQ_KAR_STORAGE_KEY = 'cafe_ruq_kar_v1';
var INVENTORY_STORAGE_KEY = 'cafe_pos_inventory_v1';

var cart = {};
var activeMdItemId = null;
var pendingPayContext = null;
var ruqKarAccounts = [];
var selectedRuqKarId = null;
var inventoryItems = [];
var activeCatFilter = 'ALL';

function byId(id) { return document.getElementById(id); }
function setText(id, text) { var el = byId(id); if (el) el.textContent = text; }
function r2(n) { return Math.round(Number(n || 0) * 100) / 100; }

function formatTimeIST(isoOrDate) {
  if (!isoOrDate) return '—';
  var d = new Date(isoOrDate);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function getItemSubtotal(item) {
  var gross = Number(item.price || 0) * Number(item.qty || 0);
  var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));
  return Math.max(0, gross - md);
}

function getTodayIST() {
  var now = new Date();
  var ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
}

function getISTTimeHHMM(dateStr) {
  if (!dateStr) return '';
  var d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  var ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(11, 16);
}

function filterEntriesByTimeClient(list, fromTime, toTime) {
  return (list || []).filter(function(item) {
    if (!fromTime && !toTime) return true;
    if (!item.createdAt) return true;
    var hhmm = getISTTimeHHMM(item.createdAt);
    if (!hhmm) return true;
    if (fromTime && hhmm < fromTime) return false;
    if (toTime && hhmm > toTime) return false;
    return true;
  });
}

function dedupeEntriesById(serverList, localList) {
  var seen = {};
  var merged = [];
  (serverList || []).forEach(function(item) {
    var key = item._id ? String(item._id) : ('s_' + merged.length);
    if (!seen[key]) {
      seen[key] = true;
      merged.push(item);
    }
  });
  (localList || []).forEach(function(item) {
    var id = item._id ? String(item._id) : '';
    if (id && seen[id]) return;
    var isDuplicateOfServer = (serverList || []).some(function(s) {
      return Number(s.totalAmount || s.amount || 0) === Number(item.totalAmount || item.amount || 0) &&
        String(s.dateStr || '') === String(item.dateStr || '') &&
        Math.abs(new Date(s.createdAt || 0).getTime() - new Date(item.createdAt || 0).getTime()) < 5000;
    });
    if (!isDuplicateOfServer) {
      if (id) seen[id] = true;
      merged.push(item);
    }
  });
  return merged;
}

function shiftDateStrClient(dateStr, deltaDays) {
  var parts = dateStr.split('-').map(Number);
  var utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + (deltaDays * 24 * 60 * 60 * 1000);
  return new Date(utc).toISOString().slice(0, 10);
}

function getMonSunWeekRangeClient(dateStr) {
  var parts = dateStr.split('-').map(Number);
  var utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  var dayOfWeek = utcDate.getUTCDay();
  var daysSinceMonday = (dayOfWeek + 6) % 7;
  var start = shiftDateStrClient(dateStr, -daysSinceMonday);
  var end = shiftDateStrClient(start, 6);
  return { start: start, end: end };
}

function calcGrowthClient(currentVal, prevVal) {
  if (prevVal === 0) {
    if (currentVal === 0) return { label: '0%', status: 'Flat' };
    return { label: 'NEW', status: 'New' };
  }
  var pct = ((currentVal - prevVal) / prevVal) * 100;
  var sign = pct > 0 ? '+' : '';
  return {
    label: sign + pct.toFixed(0) + '%',
    status: pct > 0 ? 'Up' : (pct < 0 ? 'Down' : 'Flat')
  };
}

function matchExactMenuItemClient(rawTitle) {
  var cleaned = String(rawTitle || '').trim().toLowerCase();
  if (!cleaned) return null;
  var priceMatch = cleaned.match(/\\s*(?:@|₹|rs\\.?|-)?\\s*(\\d+(?:\\.\\d+)?)\\s*$/);
  var parsedPrice = priceMatch ? Number(priceMatch[1]) : NaN;
  var nameOnly = priceMatch ? cleaned.slice(0, priceMatch.index).trim() : cleaned;

  if (!isNaN(parsedPrice) && parsedPrice > 0) {
    var exactWithPrice = MENU_ITEMS.find(function(m) {
      return m.name.toLowerCase() === nameOnly && Number(m.price) === parsedPrice;
    });
    if (exactWithPrice) return exactWithPrice;
  }

  return MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === cleaned || m.id === cleaned;
  }) || null;
}

function getLocalEntries() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch (e) { return []; }
}

function saveLocalEntry(items, paymentMethod) {
  var entries = getLocalEntries();
  var totalAmount = 0, totalQty = 0;
  var formattedItems = items.map(function(item) {
    var price = Number(item.price) || 0, qty = Number(item.qty) || 0, gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));
    var sub = Math.max(0, gross - md);
    totalAmount += sub; totalQty += qty;
    return { name: String(item.name), price: price, qty: qty, markdown: md, subtotal: sub };
  });

  var newEntry = {
    _id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    items: formattedItems,
    paymentMethod: paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH',
    totalAmount: totalAmount,
    totalQty: totalQty,
    dateStr: getTodayIST(),
    createdAt: new Date().toISOString()
  };
  entries.unshift(newEntry);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch (e) {}
  return newEntry;
}

function deleteLocalEntry(id) {
  var entries = getLocalEntries().filter(function(e) { return e._id !== id; });
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch (e) {}
}

function getLocalExpenses() {
  try { return JSON.parse(localStorage.getItem(EXPENSE_STORAGE_KEY) || '[]'); } catch (e) { return []; }
}

function saveLocalExpense(expObj) {
  var list = getLocalExpenses();
  var entry = Object.assign({}, expObj, {
    _id: 'local_exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toISOString()
  });
  list.unshift(entry);
  try { localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  return entry;
}

function deleteLocalExpense(id) {
  var list = getLocalExpenses().filter(function(e) { return e._id !== id; });
  try { localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}

function getLocalTallyMap() {
  try { return JSON.parse(localStorage.getItem(TALLY_STORAGE_KEY) || '{}'); } catch (e) { return {}; }
}

function saveLocalTally(dateStr, tallyObj) {
  var map = getLocalTallyMap();
  map[dateStr] = Object.assign({}, tallyObj, { dateStr: dateStr, updatedAt: new Date().toISOString() });
  try { localStorage.setItem(TALLY_STORAGE_KEY, JSON.stringify(map)); } catch (e) {}
}

function getLocalRuqKar() {
  try { return JSON.parse(localStorage.getItem(RUQ_KAR_STORAGE_KEY) || '[]'); } catch (e) { return []; }
}

function saveLocalRuqKar(list) {
  try { localStorage.setItem(RUQ_KAR_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}

function getLocalInventory() {
  try { return JSON.parse(localStorage.getItem(INVENTORY_STORAGE_KEY) || '[]'); } catch (e) { return []; }
}

function saveLocalInventory(list) {
  try { localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}

function findMenuItemByAny(idOrName, price) {
  var targetId = String(idOrName || '').toLowerCase();
  return MENU_ITEMS.find(function(m) {
    return m.id === targetId ||
      (m.name.toLowerCase() === targetId && (price ? Number(m.price) === Number(price) : true));
  }) || null;
}

function getStockForMenuItem(item) {
  var found = inventoryItems.find(function(inv) {
    return inv.productKey === item.id ||
      (inv.productName && inv.productName.toLowerCase() === item.name.toLowerCase() && Number(inv.price || 0) === Number(item.price));
  });
  return found ? Number(found.stockQty || 0) : null;
}

function addInventoryLocally(productKey, productName, price, qty, note, dateStr) {
  var addQty = Number(qty) || 0;
  if (addQty <= 0) return;
  var list = getLocalInventory();
  if (list.length === 0 && inventoryItems.length > 0) {
    list = inventoryItems.map(function(i) { return Object.assign({}, i); });
  }
  var existing = list.find(function(inv) {
    return inv.productKey === productKey ||
      (inv.productName && inv.productName.toLowerCase() === String(productName || '').toLowerCase() && Number(inv.price || 0) === Number(price || 0));
  });
  if (existing) {
    existing.stockQty = Number(existing.stockQty || 0) + addQty;
    if (price) existing.price = Number(price);
    if (note) existing.note = note;
    if (dateStr) existing.dateStr = dateStr;
    existing.updatedAt = new Date().toISOString();
  } else {
    list.unshift({
      _id: 'local_inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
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
  saveLocalInventory(list);
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();
}

function deductInventoryLocally(soldItems) {
  if (!Array.isArray(soldItems) || soldItems.length === 0) return;
  var list = getLocalInventory();
  if (list.length === 0 && inventoryItems.length > 0) {
    list = inventoryItems.map(function(i) { return Object.assign({}, i); });
  }
  soldItems.forEach(function(sold) {
    var qty = Number(sold.qty) || 0;
    if (qty <= 0) return;
    var menuMatch = findMenuItemByAny(sold.id || sold.name, sold.price);
    var key = menuMatch ? menuMatch.id : (String(sold.name || '').toLowerCase() + (sold.price ? ('-' + sold.price) : ''));
    var target = list.find(function(inv) {
      return inv.productKey === key ||
        (menuMatch && inv.productName && inv.productName.toLowerCase() === menuMatch.name.toLowerCase() && Number(inv.price || 0) === Number(menuMatch.price));
    });
    if (target) {
      target.stockQty = Math.max(0, Number(target.stockQty || 0) - qty);
      target.updatedAt = new Date().toISOString();
    }
  });
  inventoryItems = list;
  saveLocalInventory(list);
  renderMenu();
  renderRuqKarMenu();
  renderInventoryUI();
}

function mergeInventoryWithLocal(serverList, localList) {
  var map = {};
  (localList || []).forEach(function(item) {
    map[item.productKey || String(item._id)] = Object.assign({}, item);
  });
  (serverList || []).forEach(function(item) {
    map[item.productKey || String(item._id)] = Object.assign({}, item);
  });
  return Object.values(map).sort(function(a, b) {
    return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
  });
}

function populateProductSelects() {
  var select = byId('inv-product-select');
  if (!select) return;
  select.innerHTML = MENU_ITEMS.map(function(m) {
    return '<option value="' + m.id + '">' + m.name + ' (₹' + m.price + ')</option>';
  }).join('');
}

function renderInventoryUI() {
  var tbody = byId('inventory-body');
  var totalSkus = inventoryItems.length;
  var totalUnits = 0;
  var lowStockCount = 0;
  var maxQty = 1;

  inventoryItems.forEach(function(it) {
    var q = Number(it.stockQty || 0);
    totalUnits += q;
    if (q <= 5) lowStockCount += 1;
    if (q > maxQty) maxQty = q;
  });

  setText('inv-stat-skus', String(totalSkus));
  setText('inv-stat-units', String(totalUnits));
  setText('inv-stat-low', String(lowStockCount));

  if (!tbody) return;
  if (inventoryItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No stock</td></tr>';
    return;
  }

  tbody.innerHTML = inventoryItems.map(function(it) {
    var q = Number(it.stockQty || 0);
    var pct = Math.min(100, Math.round((q / maxQty) * 100));
    var color = q <= 0 ? '#ef4444' : (q <= 5 ? '#f59e0b' : '#10b981');
    return '<tr>' +
      '<td><span class="dot" style="background:' + color + ';"></span><strong>' + it.productName + '</strong>' + (it.price ? (' <span class="muted">₹' + it.price + '</span>') : '') + '</td>' +
      '<td><div class="bar-wrap"><div class="bar-fill" style="width:' + pct + '%;background:' + color + ';"></div></div> <strong>' + q + '</strong></td>' +
      '<td class="muted">' + (it.note || '—') + '</td>' +
      '<td class="muted" style="white-space:nowrap;">' + formatTimeIST(it.updatedAt) + '</td>' +
      '<td style="white-space:nowrap;">' +
        '<button type="button" class="qty-btn" style="display:inline-flex;margin-right:4px;" data-inv-action="dec" data-inv-key="' + it.productKey + '">-</button>' +
        '<button type="button" class="qty-btn" style="display:inline-flex;" data-inv-action="inc" data-inv-key="' + it.productKey + '">+</button>' +
      '</td>' +
      '<td><button type="button" class="del-btn" data-inv-del-key="' + it.productKey + '" data-inv-id="' + (it._id || '') + '">✕</button></td>' +
    '</tr>';
  }).join('');
}

function loadInventory() {
  inventoryItems = mergeInventoryWithLocal([], getLocalInventory());
  renderInventoryUI(); renderMenu(); renderRuqKarMenu();
  fetch('/api/inventory')
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (!data) return;
      inventoryItems = mergeInventoryWithLocal(data.inventory || [], getLocalInventory());
      saveLocalInventory(inventoryItems);
      renderInventoryUI(); renderMenu(); renderRuqKarMenu();
    })
    .catch(function() {});
}

function addInventoryStock(e) {
  e.preventDefault();
  var selectEl = byId('inv-product-select'), qtyEl = byId('inv-qty'), noteEl = byId('inv-note'), dateEl = byId('inv-date');
  var menuObj = MENU_ITEMS.find(function(m) { return m.id === (selectEl && selectEl.value); });
  var qty = qtyEl ? parseInt(qtyEl.value, 10) : NaN;
  var note = noteEl ? noteEl.value.trim() : '';
  var dateStr = (dateEl && dateEl.value) || getTodayIST();
  if (!menuObj || isNaN(qty) || qty <= 0) { showToast('Select item & qty'); return; }

  var btn = byId('inv-add-btn');
  if (btn) btn.disabled = true;

  fetch('/api/inventory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: menuObj.id, productName: menuObj.name, price: menuObj.price, qty: qty, note: note, dateStr: dateStr })
  })
  .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
  .then(function(data) {
    if (data && data.item) inventoryItems = mergeInventoryWithLocal([data.item], inventoryItems);
    else addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    saveLocalInventory(inventoryItems);
    if (qtyEl) qtyEl.value = ''; if (noteEl) noteEl.value = '';
    renderInventoryUI(); renderMenu(); renderRuqKarMenu();
    showToast('+' + qty + ' ' + menuObj.name);
  })
  .catch(function() {
    addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    if (qtyEl) qtyEl.value = ''; if (noteEl) noteEl.value = '';
    showToast('+' + qty + ' ' + menuObj.name);
  })
  .finally(function() { if (btn) btn.disabled = false; });
}

function adjustInventoryStock(productKey, delta) {
  var target = inventoryItems.find(function(i) { return i.productKey === productKey; });
  if (!target) return;
  target.stockQty = Math.max(0, Number(target.stockQty || 0) + delta);
  target.updatedAt = new Date().toISOString();
  saveLocalInventory(inventoryItems);
  renderInventoryUI(); renderMenu(); renderRuqKarMenu();
  if (target._id && String(target._id).indexOf('local_inv_') !== 0) {
    fetch('/api/inventory/' + target._id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stockQty: target.stockQty })
    }).catch(function() {});
  }
}

function deleteInventoryStock(productKey, id) {
  inventoryItems = inventoryItems.filter(function(i) { return i.productKey !== productKey; });
  saveLocalInventory(inventoryItems);
  renderInventoryUI(); renderMenu(); renderRuqKarMenu();
  if (id && String(id).indexOf('local_inv_') !== 0) {
    fetch('/api/inventory/' + id, { method: 'DELETE' }).catch(function() {});
  }
}

function openPaymentModal(contextObj) {
  pendingPayContext = contextObj;
  setText('pay-modal-title', contextObj.title || 'Payment Mode');
  var backdrop = byId('pay-modal-backdrop');
  if (backdrop) backdrop.classList.add('open');
}
function closePaymentModal() {
  pendingPayContext = null;
  var backdrop = byId('pay-modal-backdrop');
  if (backdrop) backdrop.classList.remove('open');
}
function executeSaveWithPaymentMethod(method) {
  var ctx = pendingPayContext;
  closePaymentModal();
  if (!ctx) return;
  var pm = method === 'ONLINE' ? 'ONLINE' : 'CASH';
  if (ctx.source === 'POS') commitPosToLedger(ctx.items, pm);
  else if (ctx.source === 'RUQ_KAR') commitRuqKarSettlement(ctx.account, ctx.payloadItems, pm);
}

function recomputeAccountTotals(acc) {
  var totalAmount = 0, totalQty = 0;
  acc.items = (acc.items || []).filter(function(i) { return Number(i.qty || 0) > 0; }).map(function(i) {
    var price = Number(i.price || 0), qty = Number(i.qty || 0), gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(i.markdown || 0)));
    var sub = Math.max(0, gross - md);
    totalAmount += sub; totalQty += qty;
    return Object.assign({}, i, { price: price, qty: qty, markdown: md, subtotal: sub });
  });
  acc.totalAmount = totalAmount;
  acc.totalQty = totalQty;
  return acc;
}

function mergeAccountsWithLocal(serverList, localList) {
  var map = {};
  (localList || []).forEach(function(a) { map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a)); });
  (serverList || []).forEach(function(a) { map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a)); });
  return Object.values(map).sort(function(a, b) {
    return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  });
}

function renderMenuInto(containerId, onSelect) {
  var menuGrid = byId(containerId);
  if (!menuGrid) return;
  menuGrid.innerHTML = '';

  var list = activeCatFilter === 'ALL'
    ? MENU_ITEMS
    : MENU_ITEMS.filter(function(m) { return m.cat === activeCatFilter; });

  list.forEach(function(item) {
    var stockVal = getStockForMenuItem(item);
    var inCart = cart[item.id] ? cart[item.id].qty : 0;
    var stockBadge = stockVal !== null
      ? ('<span class="item-stock ' + (stockVal <= 0 ? 'out' : (stockVal <= 5 ? 'low' : 'ok')) + '">' + stockVal + '</span>')
      : '';
    var qtyPill = inCart > 0 ? ('<span class="cart-badge">' + inCart + '</span>') : '';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-btn' + (inCart > 0 ? ' in-cart' : '');
    btn.innerHTML = qtyPill + stockBadge +
      '<span class="item-name">' + item.name + '</span>' +
      '<span class="item-price">₹' + item.price + '</span>';
    btn.addEventListener('click', function() { onSelect(item); });
    menuGrid.appendChild(btn);
  });
}

function renderMenu() { renderMenuInto('menu-grid', addToCart); }
function renderRuqKarMenu() { renderMenuInto('rk-menu-grid', addItemToSelectedRuqKar); }

function addToCart(item) {
  if (cart[item.id]) cart[item.id].qty += 1;
  else cart[item.id] = { id: item.id, name: item.name, price: item.price, qty: 1, markdown: 0 };
  renderCart();
  renderMenu();
}

function updateQty(id, delta) {
  if (!cart[id]) return;
  cart[id].qty += delta;
  if (cart[id].qty <= 0) delete cart[id];
  else {
    var gross = cart[id].price * cart[id].qty;
    if (cart[id].markdown > gross) cart[id].markdown = gross;
  }
  renderCart();
  renderMenu();
}

function openMdModal(id) {
  var item = cart[id];
  if (!item) return;
  activeMdItemId = id;
  var gross = item.price * item.qty, curMd = Number(item.markdown || 0);
  setText('md-modal-title', item.name + ' (₹' + gross + ')');
  document.querySelectorAll('.md-num-btn').forEach(function(btn) {
    var val = Number(btn.getAttribute('data-val'));
    btn.classList.toggle('selected', val === curMd);
    btn.disabled = val > gross;
  });
  var backdrop = byId('md-modal-backdrop');
  if (backdrop) backdrop.classList.add('open');
}
function closeMdModal() {
  activeMdItemId = null;
  var backdrop = byId('md-modal-backdrop');
  if (backdrop) backdrop.classList.remove('open');
}
function applyMarkdownValue(val) {
  var id = activeMdItemId;
  if (!id || !cart[id]) { closeMdModal(); return; }
  var gross = cart[id].price * cart[id].qty;
  cart[id].markdown = Math.min(gross, Math.max(0, Number(val) || 0));
  closeMdModal();
  renderCart();
}

function clearCart() { cart = {}; renderCart(); renderMenu(); }

function renderCart() {
  var container = byId('cart-items');
  var saveBtn = byId('save-btn');
  if (!container || !saveBtn) return;

  var keys = Object.keys(cart);
  if (keys.length === 0) {
    container.innerHTML = '<div class="cart-empty">Tap items</div>';
    setText('cart-qty', '0');
    setText('cart-total', '0');
    saveBtn.disabled = true;
    return;
  }

  var totalQty = 0, totalAmount = 0, html = '';
  keys.forEach(function(k) {
    var item = cart[k];
    var gross = item.price * item.qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));
    var sub = Math.max(0, gross - md);
    totalQty += item.qty;
    totalAmount += sub;

    html += '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + item.name + '</span>' +
        '<span class="cart-row-sub">₹' + sub + (md > 0 ? ' <span class="md-tag">(-₹' + md + ')</span>' : '') + '</span>' +
      '</div>' +
      '<button type="button" class="md-btn ' + (md > 0 ? 'has-md' : '') + '" data-action="md" data-id="' + item.id + '">' + (md > 0 ? ('-₹' + md) : 'MD') + '</button>' +
      '<div class="qty-controls">' +
        '<button type="button" class="qty-btn" data-action="dec" data-id="' + item.id + '">-</button>' +
        '<span class="qty-val">' + item.qty + '</span>' +
        '<button type="button" class="qty-btn" data-action="inc" data-id="' + item.id + '">+</button>' +
      '</div>' +
    '</div>';
  });

  container.innerHTML = html;
  setText('cart-qty', String(totalQty));
  setText('cart-total', String(totalAmount));
  saveBtn.disabled = false;
}

function saveToLedger() {
  var keys = Object.keys(cart);
  if (keys.length === 0) return;
  var totalAmt = 0, totalQty = 0;
  var items = keys.map(function(k) {
    var it = cart[k], sub = getItemSubtotal(it);
    totalAmt += sub; totalQty += Number(it.qty || 0);
    return { id: it.id, name: it.name, price: it.price, qty: it.qty, markdown: Number(it.markdown || 0), subtotal: sub };
  });
  openPaymentModal({ source: 'POS', items: items, title: '₹' + totalAmt + '  •  ' + totalQty + ' Items' });
}

function commitPosToLedger(items, paymentMethod) {
  var saveBtn = byId('save-btn');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '...'; }
  fetch('/api/ledger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items, paymentMethod: paymentMethod })
  })
  .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
  .then(function() {
    deductInventoryLocally(items);
    clearCart();
    showToast(paymentMethod + ' Saved');
  })
  .catch(function() {
    saveLocalEntry(items, paymentMethod);
    deductInventoryLocally(items);
    clearCart();
    showToast(paymentMethod + ' Saved');
  })
  .finally(function() {
    if (saveBtn) { saveBtn.textContent = 'Save Bill'; saveBtn.disabled = Object.keys(cart).length === 0; }
  });
}

function getSelectedRuqKarAccount() {
  if (!selectedRuqKarId) return null;
  return ruqKarAccounts.find(function(a) { return String(a._id) === String(selectedRuqKarId); }) || null;
}

function renderRuqKarUI() {
  var openAccounts = ruqKarAccounts.filter(function(a) { return a.status === 'OPEN'; });
  if (!selectedRuqKarId && openAccounts.length > 0) selectedRuqKarId = openAccounts[0]._id;

  var totalPendingAmount = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalAmount || 0); }, 0);
  var totalPendingQty = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalQty || 0); }, 0);

  setText('rk-stat-customers', String(openAccounts.length));
  setText('rk-stat-qty', String(totalPendingQty));
  setText('rk-stat-due', '₹' + totalPendingAmount);

  var chipsEl = byId('rk-customer-chips');
  if (chipsEl) {
    chipsEl.innerHTML = openAccounts.length === 0
      ? '<span class="muted">No open tabs</span>'
      : openAccounts.map(function(acc) {
          var isSel = String(acc._id) === String(selectedRuqKarId);
          return '<button type="button" class="rk-chip ' + (isSel ? 'selected' : '') + '" data-rk-id="' + acc._id + '">' +
            '<span>' + acc.customerName + '</span><span class="rk-chip-amt">₹' + Number(acc.totalAmount || 0) + '</span>' +
          '</button>';
        }).join('');
  }

  var activeAcc = getSelectedRuqKarAccount();
  var itemsEl = byId('rk-active-items'), settleBtn = byId('rk-settle-btn'), delBtn = byId('rk-delete-acc-btn');

  if (!activeAcc) {
    setText('rk-active-title', 'Select Customer');
    setText('rk-active-time', '—');
    if (itemsEl) itemsEl.innerHTML = '<div class="cart-empty">—</div>';
    setText('rk-active-qty', '0'); setText('rk-active-total', '0');
    if (settleBtn) settleBtn.disabled = true;
    if (delBtn) delBtn.disabled = true;
    return;
  }

  setText('rk-active-title', activeAcc.customerName);
  setText('rk-active-time', formatTimeIST(activeAcc.updatedAt || activeAcc.createdAt));
  if (delBtn) delBtn.disabled = false;

  if (!activeAcc.items || activeAcc.items.length === 0) {
    if (itemsEl) itemsEl.innerHTML = '<div class="cart-empty">Tap items</div>';
    setText('rk-active-qty', '0'); setText('rk-active-total', '0');
    if (settleBtn) settleBtn.disabled = true;
    return;
  }

  if (itemsEl) {
    itemsEl.innerHTML = activeAcc.items.map(function(it, idx) {
      return '<div class="cart-row">' +
        '<div class="cart-row-info">' +
          '<span class="cart-row-title">' + it.name + '</span>' +
          '<span class="cart-row-sub">₹' + it.subtotal + (it.addedAt ? (' • ' + formatTimeIST(it.addedAt)) : '') + '</span>' +
        '</div>' +
        '<div class="qty-controls">' +
          '<button type="button" class="qty-btn" data-rk-action="dec" data-idx="' + idx + '">-</button>' +
          '<span class="qty-val">' + it.qty + '</span>' +
          '<button type="button" class="qty-btn" data-rk-action="inc" data-idx="' + idx + '">+</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }
  setText('rk-active-qty', String(activeAcc.totalQty || 0));
  setText('rk-active-total', String(activeAcc.totalAmount || 0));
  if (settleBtn) settleBtn.disabled = Number(activeAcc.totalQty || 0) <= 0;
}

function loadRuqKarAccounts() {
  var localList = getLocalRuqKar();
  ruqKarAccounts = mergeAccountsWithLocal([], localList);
  renderRuqKarUI();
  fetch('/api/ruq-kar?status=OPEN')
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (!data) return;
      ruqKarAccounts = mergeAccountsWithLocal(data.accounts || [], localList.filter(function(a) { return a.status === 'OPEN'; }));
      saveLocalRuqKar(ruqKarAccounts);
      renderRuqKarUI();
    })
    .catch(function() {});
}

function createOrSelectRuqKarCustomer(e) {
  e.preventDefault();
  var nameInput = byId('rk-customer-name'), phoneInput = byId('rk-customer-phone');
  var customerName = nameInput ? nameInput.value.trim() : '', phone = phoneInput ? phoneInput.value.trim() : '';
  if (!customerName) return;

  fetch('/api/ruq-kar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: customerName, phone: phone })
  })
  .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
  .then(function(data) {
    if (nameInput) nameInput.value = ''; if (phoneInput) phoneInput.value = '';
    if (data.account && data.account._id) selectedRuqKarId = data.account._id;
    loadRuqKarAccounts();
  })
  .catch(function() {
    var existing = ruqKarAccounts.find(function(a) { return a.status === 'OPEN' && a.customerName.toLowerCase() === customerName.toLowerCase(); });
    if (existing) selectedRuqKarId = existing._id;
    else {
      var newAcc = {
        _id: 'local_rk_' + Date.now(), customerName: customerName, phone: phone, status: 'OPEN',
        items: [], totalAmount: 0, totalQty: 0, dateStr: getTodayIST(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      ruqKarAccounts.unshift(newAcc);
      selectedRuqKarId = newAcc._id;
    }
    saveLocalRuqKar(ruqKarAccounts);
    if (nameInput) nameInput.value = ''; if (phoneInput) phoneInput.value = '';
    renderRuqKarUI();
  });
}

function addItemToSelectedRuqKar(item) {
  var acc = getSelectedRuqKarAccount();
  if (!acc) { showToast('Select customer'); return; }
  var nowIso = new Date().toISOString();
  var updatedItems = (acc.items || []).map(function(i) { return Object.assign({}, i); });
  var existing = updatedItems.find(function(i) { return (i.itemId && i.itemId === item.id) || (i.name === item.name && Number(i.price) === Number(item.price)); });
  if (existing) {
    existing.qty += 1;
    existing.subtotal = Math.max(0, (existing.price * existing.qty) - Number(existing.markdown || 0));
    existing.addedAt = nowIso;
  } else {
    updatedItems.push({ itemId: item.id, name: item.name, price: item.price, qty: 1, markdown: 0, subtotal: item.price, addedAt: nowIso });
  }
  acc.items = updatedItems; acc.updatedAt = nowIso;
  recomputeAccountTotals(acc); saveLocalRuqKar(ruqKarAccounts); renderRuqKarUI();
  if (String(acc._id).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/items', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ itemId: item.id, name: item.name, price: item.price, qty: 1, markdown: 0 }] })
    }).catch(function() {});
  }
}

function adjustRuqKarItemQty(idx, delta) {
  var acc = getSelectedRuqKarAccount();
  if (!acc || !acc.items || !acc.items[idx]) return;
  acc.items[idx].qty += delta;
  if (acc.items[idx].qty <= 0) acc.items.splice(idx, 1);
  else acc.items[idx].subtotal = Math.max(0, (acc.items[idx].price * acc.items[idx].qty) - Number(acc.items[idx].markdown || 0));
  acc.updatedAt = new Date().toISOString();
  recomputeAccountTotals(acc); saveLocalRuqKar(ruqKarAccounts); renderRuqKarUI();
  if (String(acc._id).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/items', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: acc.items })
    }).catch(function() {});
  }
}

function settleSelectedRuqKarToLedger() {
  var acc = getSelectedRuqKarAccount();
  if (!acc) return;
  recomputeAccountTotals(acc);
  if (!acc.items || acc.items.length === 0) return;
  var payloadItems = acc.items.map(function(i) {
    return { id: i.itemId || '', name: i.name, price: i.price, qty: i.qty, markdown: Number(i.markdown || 0), subtotal: Number(i.subtotal || 0) };
  });
  openPaymentModal({ source: 'RUQ_KAR', account: acc, payloadItems: payloadItems, title: acc.customerName + '  •  ₹' + acc.totalAmount });
}

function commitRuqKarSettlement(acc, payloadItems, paymentMethod) {
  function finishSettle() {
    deductInventoryLocally(payloadItems);
    ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(acc._id); });
    saveLocalRuqKar(ruqKarAccounts);
    selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;
    renderRuqKarUI();
    showToast('Settled (' + paymentMethod + ')');
  }
  if (String(acc._id).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/settle', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentMethod: paymentMethod })
    })
    .then(function(res) { if (!res.ok) throw new Error(); finishSettle(); })
    .catch(function() { saveLocalEntry(payloadItems, paymentMethod); finishSettle(); });
  } else {
    fetch('/api/ledger', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: payloadItems, paymentMethod: paymentMethod })
    }).catch(function() { saveLocalEntry(payloadItems, paymentMethod); });
    finishSettle();
  }
}

function deleteSelectedRuqKarAccount() {
  var acc = getSelectedRuqKarAccount();
  if (!acc) return;
  var targetId = acc._id;
  ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(targetId); });
  saveLocalRuqKar(ruqKarAccounts);
  selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;
  renderRuqKarUI();
  if (String(targetId).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + targetId, { method: 'DELETE' }).catch(function() {});
  }
}

function switchTab(tab) {
  var map = {
    'pos': { btn: 'tab-pos', view: 'pos-view' },
    'inventory': { btn: 'tab-inventory', view: 'inventory-view' },
    'ruq-kar': { btn: 'tab-ruq-kar', view: 'ruq-kar-view' },
    'ledger': { btn: 'tab-ledger', view: 'ledger-view' },
    'tally': { btn: 'tab-tally', view: 'tally-view' }
  };
  Object.keys(map).forEach(function(key) {
    var btn = byId(map[key].btn), view = byId(map[key].view);
    if (btn) btn.classList.remove('active');
    if (view) view.classList.remove('active');
  });
  var active = map[tab] || map['pos'];
  if (byId(active.btn)) byId(active.btn).classList.add('active');
  if (byId(active.view)) byId(active.view).classList.add('active');

  if (tab === 'pos') renderMenu();
  else if (tab === 'inventory') loadInventory();
  else if (tab === 'ruq-kar') loadRuqKarAccounts();
  else if (tab === 'tally') loadTallySection();
  else if (tab === 'ledger') loadLedger();
}

function getTallyDate() {
  var el = byId('tally-date');
  return (el && el.value) ? el.value : getTodayIST();
}
function getTallyFromTime() {
  var el = byId('tally-from-time');
  return el ? el.value : '';
}
function getTallyToTime() {
  var el = byId('tally-to-time');
  return el ? el.value : '';
}

var tallyState = {
  cashSales: 0,
  upiSales: 0,
  cashExpenses: 0,
  upiExpenses: 0
};

function recalculateTallyUI() {
  var openingCash = parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0;
  var cashCounted = parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0;
  var upiReceived = parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0;

  // Exact Cash in Hand from book entries: Opening + Cash Sales - Cash Expenses
  var cashInHand = r2(openingCash + tallyState.cashSales - tallyState.cashExpenses);
  var expectedUpi = r2(tallyState.upiSales - tallyState.upiExpenses);

  var gallaDiff = r2(cashCounted - cashInHand);
  var upiDiff = r2(upiReceived - expectedUpi);

  setText('tally-cash-in-hand', '₹' + cashInHand.toFixed(0));
  setText('tally-book-galla', '₹' + cashInHand.toFixed(0));
  setText('tally-book-upi', '₹' + expectedUpi.toFixed(0));
  setText('tally-cash-sales', '₹' + tallyState.cashSales.toFixed(0));
  setText('tally-upi-sales', '₹' + tallyState.upiSales.toFixed(0));
  setText('tally-cash-out', '₹' + tallyState.cashExpenses.toFixed(0));
  setText('tally-upi-out', '₹' + tallyState.upiExpenses.toFixed(0));

  var cashHandEl = byId('tally-cash-in-hand');
  if (cashHandEl) {
    cashHandEl.style.color = cashInHand >= 0 ? 'var(--green)' : 'var(--red)';
  }

  var gallaBadge = byId('galla-status-badge');
  if (gallaBadge) {
    if (Math.abs(gallaDiff) < 0.01) {
      gallaBadge.textContent = '✓ MATCHED';
      gallaBadge.className = 'match-pill ok';
    } else {
      gallaBadge.textContent = (gallaDiff > 0 ? '+₹' : '-₹') + Math.abs(gallaDiff).toFixed(0);
      gallaBadge.className = 'match-pill warn';
    }
  }

  var upiBadge = byId('upi-status-badge');
  if (upiBadge) {
    if (Math.abs(upiDiff) < 0.01) {
      upiBadge.textContent = '✓ MATCHED';
      upiBadge.className = 'match-pill ok';
    } else {
      upiBadge.textContent = (upiDiff > 0 ? '+₹' : '-₹') + Math.abs(upiDiff).toFixed(0);
      upiBadge.className = 'match-pill warn';
    }
  }
}

function renderExpenseLists(expenses) {
  var persList = (expenses || []).filter(function(e) { return e.expenseType === 'PERSONAL'; });
  var operList = (expenses || []).filter(function(e) { return e.expenseType === 'OPERATIONAL'; });

  var persSum = persList.reduce(function(acc, e) { return acc + Number(e.amount || 0); }, 0);
  var operSum = operList.reduce(function(acc, e) { return acc + Number(e.amount || 0); }, 0);

  setText('tally-personal-exp-total', '₹' + persSum.toFixed(0));
  setText('tally-operational-exp-total', '₹' + operSum.toFixed(0));

  var persBody = byId('personal-expense-body');
  if (persBody) {
    persBody.innerHTML = persList.length === 0
      ? '<tr><td colspan="5" class="empty-cell">—</td></tr>'
      : persList.map(function(e) {
          var pm = (e.payMode || 'CASH').toUpperCase();
          return '<tr>' +
            '<td class="muted" style="white-space:nowrap;">' + formatTimeIST(e.createdAt) + '</td>' +
            '<td><strong>' + e.title + '</strong></td>' +
            '<td><span class="pay-badge ' + (pm === 'ONLINE' ? 'online' : 'cash') + '">' + (pm === 'ONLINE' ? 'UPI' : 'CASH') + '</span></td>' +
            '<td class="neg-val">₹' + Number(e.amount || 0).toFixed(0) + '</td>' +
            '<td><button type="button" class="del-btn" data-exp-id="' + e._id + '">✕</button></td>' +
          '</tr>';
        }).join('');
  }

  var operBody = byId('operational-expense-body');
  if (operBody) {
    operBody.innerHTML = operList.length === 0
      ? '<tr><td colspan="6" class="empty-cell">—</td></tr>'
      : operList.map(function(e) {
          var pm = (e.payMode || 'CASH').toUpperCase();
          var q = Number(e.qty || 1);
          var syncPill = e.inventorySynced
            ? '<span class="pay-badge cash" title="Added to Stock">+' + q + ' STK</span>'
            : '<span class="muted">—</span>';
          return '<tr>' +
            '<td class="muted" style="white-space:nowrap;">' + formatTimeIST(e.createdAt) + '</td>' +
            '<td><strong>' + e.title + '</strong></td>' +
            '<td><span class="pay-badge ' + (pm === 'ONLINE' ? 'online' : 'cash') + '">' + (pm === 'ONLINE' ? 'UPI' : 'CASH') + '</span></td>' +
            '<td>' + syncPill + '</td>' +
            '<td class="neg-val">₹' + Number(e.amount || 0).toFixed(0) + '</td>' +
            '<td><button type="button" class="del-btn" data-exp-id="' + e._id + '">✕</button></td>' +
          '</tr>';
        }).join('');
  }
}

function loadTallySection() {
  var dateStr = getTallyDate();
  var fromTime = getTallyFromTime();
  var toTime = getTallyToTime();
  var timeQuery = '';
  if (fromTime) timeQuery += '&fromTime=' + encodeURIComponent(fromTime);
  if (toTime) timeQuery += '&toTime=' + encodeURIComponent(toTime);

  var localEntries = filterEntriesByTimeClient(
    getLocalEntries().filter(function(e) { return e.dateStr === dateStr; }),
    fromTime,
    toTime
  );
  var localExps = filterEntriesByTimeClient(
    getLocalExpenses().filter(function(e) { return e.dateStr === dateStr; }),
    fromTime,
    toTime
  );

  Promise.all([
    fetch('/api/ledger?date=' + encodeURIComponent(dateStr) + timeQuery).then(function(r) { return r.ok ? r.json() : { entries: [] }; }).catch(function() { return { entries: [] }; }),
    fetch('/api/expenses?date=' + encodeURIComponent(dateStr) + timeQuery).then(function(r) { return r.ok ? r.json() : { expenses: [] }; }).catch(function() { return { expenses: [] }; }),
    fetch('/api/tally?date=' + encodeURIComponent(dateStr)).then(function(r) { return r.ok ? r.json() : { tally: null }; }).catch(function() { return { tally: null }; })
  ]).then(function(results) {
    var allSales = dedupeEntriesById(results[0].entries || [], localEntries);
    var allExps = dedupeEntriesById(results[1].expenses || [], localExps);
    var t = results[2].tally || getLocalTallyMap()[dateStr] || null;

    var cSales = 0, uSales = 0;
    allSales.forEach(function(e) {
      var a = Number(e.totalAmount || 0);
      if ((e.paymentMethod || 'CASH').toUpperCase() === 'ONLINE') uSales += a;
      else cSales += a;
    });

    var cExp = 0, uExp = 0;
    allExps.forEach(function(ex) {
      var a = Number(ex.amount || 0);
      if ((ex.payMode || 'CASH').toUpperCase() === 'ONLINE') uExp += a;
      else cExp += a;
    });

    tallyState.cashSales = r2(cSales);
    tallyState.upiSales = r2(uSales);
    tallyState.cashExpenses = r2(cExp);
    tallyState.upiExpenses = r2(uExp);

    if (t) {
      if (byId('tally-opening-cash')) byId('tally-opening-cash').value = Number(t.openingCash || 0);
      if (byId('tally-cash-counted')) byId('tally-cash-counted').value = Number(t.cashCounted || 0);
      if (byId('tally-upi-received')) byId('tally-upi-received').value = Number(t.upiReceived || 0);
      if (byId('tally-note')) byId('tally-note').value = t.note || '';
      if (t.fromTime && byId('tally-from-time') && !byId('tally-from-time').value) byId('tally-from-time').value = t.fromTime;
      if (t.toTime && byId('tally-to-time') && !byId('tally-to-time').value) byId('tally-to-time').value = t.toTime;
    }

    renderExpenseLists(allExps);
    recalculateTallyUI();
  });
}

function addExpenseEntry(expenseType, titleInputId, qtyInputId, amtInputId, modeSelectId, btnId) {
  var titleEl = byId(titleInputId), qtyEl = qtyInputId ? byId(qtyInputId) : null, amtEl = byId(amtInputId), modeEl = byId(modeSelectId), btnEl = byId(btnId);
  var title = titleEl ? titleEl.value.trim() : '';
  var qty = qtyEl ? parseInt(qtyEl.value, 10) : 1;
  if (isNaN(qty) || qty <= 0) qty = 1;
  var amount = amtEl ? parseFloat(amtEl.value) : NaN;
  var payMode = modeEl ? modeEl.value : 'CASH';
  var dateStr = getTallyDate();

  if (!title || isNaN(amount) || amount <= 0) { showToast('Enter item & ₹'); return; }
  if (btnEl) btnEl.disabled = true;

  var exactMenu = expenseType === 'OPERATIONAL' ? matchExactMenuItemClient(title) : null;
  var payload = {
    expenseType: expenseType,
    title: exactMenu ? exactMenu.name : title,
    qty: qty,
    amount: amount,
    payMode: payMode,
    inventorySynced: Boolean(exactMenu),
    dateStr: dateStr
  };

  fetch('/api/expenses', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  })
  .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
  .then(function(data) {
    if (data && data.inventorySynced && data.inventoryItem) {
      inventoryItems = mergeInventoryWithLocal([data.inventoryItem], inventoryItems);
      saveLocalInventory(inventoryItems);
      renderInventoryUI(); renderMenu(); renderRuqKarMenu();
    } else if (exactMenu) {
      addInventoryLocally(exactMenu.id, exactMenu.name, exactMenu.price, qty, 'Operational Exp', dateStr);
    }
    if (titleEl) titleEl.value = '';
    if (qtyEl) qtyEl.value = '1';
    if (amtEl) amtEl.value = '';
    showToast(exactMenu ? ('+' + qty + ' Stock & Exp Saved') : 'Expense Saved');
    loadTallySection();
  })
  .catch(function() {
    if (exactMenu) {
      addInventoryLocally(exactMenu.id, exactMenu.name, exactMenu.price, qty, 'Operational Exp', dateStr);
    }
    saveLocalExpense(payload);
    if (titleEl) titleEl.value = '';
    if (qtyEl) qtyEl.value = '1';
    if (amtEl) amtEl.value = '';
    showToast(exactMenu ? ('+' + qty + ' Stock & Exp Saved') : 'Expense Saved');
    loadTallySection();
  })
  .finally(function() { if (btnEl) btnEl.disabled = false; });
}

function saveTallySection(e) {
  if (e) e.preventDefault();
  var dateStr = getTallyDate();
  var payload = {
    dateStr: dateStr,
    fromTime: getTallyFromTime(),
    toTime: getTallyToTime(),
    openingCash: parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0,
    cashCounted: parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0,
    upiReceived: parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0,
    note: byId('tally-note') ? byId('tally-note').value.trim() : ''
  };
  var btn = byId('tally-save-btn');
  if (btn) btn.disabled = true;

  fetch('/api/tally', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  })
  .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
  .then(function() {
    saveLocalTally(dateStr, payload);
    showToast('MeraGalla & UPI Saved');
    recalculateTallyUI();
  })
  .catch(function() {
    saveLocalTally(dateStr, payload);
    showToast('Saved Locally');
    recalculateTallyUI();
  })
  .finally(function() { if (btn) btn.disabled = false; });
}

function resetFilters() {
  if (byId('filter-date')) byId('filter-date').value = '';
  if (byId('filter-from-time')) byId('filter-from-time').value = '';
  if (byId('filter-to-time')) byId('filter-to-time').value = '';
  loadLedger();
}

function renderLedgerRows(entries) {
  var totalRevenue = 0, totalQty = 0, cashRev = 0, upiRev = 0;
  var tbody = byId('ledger-body');

  if (tbody) {
    if (!entries || entries.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No sales</td></tr>';
    } else {
      tbody.innerHTML = entries.map(function(entry) {
        var amt = Number(entry.totalAmount || 0);
        totalRevenue += amt;
        totalQty += Number(entry.totalQty || 0);
        var pm = (entry.paymentMethod || 'CASH').toUpperCase();
        if (pm === 'ONLINE') upiRev += amt;
        else cashRev += amt;

        var pmBadge = pm === 'ONLINE'
          ? '<span class="pay-badge online">UPI</span>'
          : '<span class="pay-badge cash">CASH</span>';

        var pills = (entry.items || []).map(function(i) {
          var md = Number(i.markdown || 0);
          return '<span class="pill">' + i.name + ' ×' + i.qty + (md > 0 ? ' (-₹' + md + ')' : '') + '</span>';
        }).join('');

        return '<tr>' +
          '<td class="muted" style="white-space:nowrap;">' + formatTimeIST(entry.createdAt) + '</td>' +
          '<td>' + pmBadge + '</td>' +
          '<td><div class="item-pills">' + pills + '</div></td>' +
          '<td><strong>' + entry.totalQty + '</strong></td>' +
          '<td class="pos-val">₹' + amt + '</td>' +
          '<td><button type="button" class="del-btn" data-id="' + entry._id + '">✕</button></td>' +
        '</tr>';
      }).join('');
    }
  }

  var billCount = entries ? entries.length : 0;
  setText('stat-entries', String(billCount));
  setText('stat-qty', String(totalQty));
  setText('stat-revenue', '₹' + totalRevenue);
  setText('stat-cash-rev', '₹' + cashRev);
  setText('stat-upi-rev', '₹' + upiRev);
  setText('stat-abv', '₹' + (billCount > 0 ? (totalRevenue / billCount).toFixed(0) : '0'));
  setText('stat-upt', billCount > 0 ? (totalQty / billCount).toFixed(1) : '0');

  var totalSplit = cashRev + upiRev;
  var cashPct = totalSplit > 0 ? Math.round((cashRev / totalSplit) * 100) : 50;
  var barCash = byId('split-bar-cash');
  if (barCash) barCash.style.width = cashPct + '%';
  setText('split-pct-label', 'Cash ' + cashPct + '%  •  UPI ' + (100 - cashPct) + '%');
}

function applyGrowthStat(elId, obj) {
  var el = byId(elId);
  if (!el || !obj) return;
  el.textContent = obj.label;
  el.style.color = obj.status === 'Up' ? '#10b981' : (obj.status === 'Down' ? '#ef4444' : '#94a3b8');
}

function applyProfitStat(elId, netProfit) {
  var el = byId(elId);
  if (!el) return;
  var val = r2(netProfit);
  el.textContent = (val > 0 ? '+' : '') + '₹' + val;
  el.style.color = val > 0 ? '#10b981' : (val < 0 ? '#ef4444' : '#94a3b8');
}

function loadGrowthAndProfit(combinedSales) {
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';
  var anchorDate = dateVal || getTodayIST();
  var monSunWeek = getMonSunWeekRangeClient(anchorDate);
  var localExpsAll = filterEntriesByTimeClient(getLocalExpenses(), fromTime, toTime);

  fetch('/api/ledger/growth' + buildFilterQuery())
    .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
    .then(function(data) {
      applyGrowthStat('stat-growth-sdlw', data.sameDayLastWeek);
      applyGrowthStat('stat-growth-lw', data.lastWeek);
      applyGrowthStat('stat-growth-lm', data.lastMonth);

      var localSales = filterEntriesByTimeClient(getLocalEntries(), fromTime, toTime);
      var curM = shiftDateStrClient(anchorDate, -29);

      var addSD = 0, addSW = 0, addSM = 0;
      localSales.forEach(function(e) {
        var a = Number(e.totalAmount || 0);
        if (e.dateStr === anchorDate) addSD += a;
        if (e.dateStr >= monSunWeek.start && e.dateStr <= monSunWeek.end) addSW += a;
        if (e.dateStr >= curM && e.dateStr <= anchorDate) addSM += a;
      });

      var addPersD = 0, addOperD = 0, addExpW = 0, addExpM = 0;
      localExpsAll.forEach(function(ex) {
        var a = Number(ex.amount || 0);
        var isPers = String(ex.expenseType || '').toUpperCase() === 'PERSONAL';
        if (ex.dateStr === anchorDate) { if (isPers) addPersD += a; else addOperD += a; }
        if (ex.dateStr >= monSunWeek.start && ex.dateStr <= monSunWeek.end) addExpW += a;
        if (ex.dateStr >= curM && ex.dateStr <= anchorDate) addExpM += a;
      });

      var sPers = (data.profit && data.profit.daily && data.profit.daily.personalExpenses) || 0;
      var sOper = (data.profit && data.profit.daily && data.profit.daily.operationalExpenses) || 0;

      setText('stat-ledger-pers-exp', '₹' + r2(sPers + addPersD));
      setText('stat-ledger-oper-exp', '₹' + r2(sOper + addOperD));

      applyProfitStat('stat-profit-daily', ((data.profit && data.profit.daily && data.profit.daily.netProfit) || 0) + addSD - (addPersD + addOperD));
      applyProfitStat('stat-profit-weekly', ((data.profit && data.profit.weekly && data.profit.weekly.netProfit) || 0) + addSW - addExpW);
      applyProfitStat('stat-profit-monthly', ((data.profit && data.profit.monthly && data.profit.monthly.netProfit) || 0) + addSM - addExpM);
    })
    .catch(function() {
      var salesList = combinedSales || getLocalEntries();
      var sdlwDate = shiftDateStrClient(anchorDate, -7);
      var prevWS = shiftDateStrClient(monSunWeek.start, -7), prevWE = shiftDateStrClient(monSunWeek.end, -7);
      var curM = shiftDateStrClient(anchorDate, -29), prevMS = shiftDateStrClient(anchorDate, -59), prevME = shiftDateStrClient(anchorDate, -30);

      var cD = 0, pD = 0, cW = 0, pW = 0, cM = 0, pM = 0;
      salesList.forEach(function(e) {
        var a = Number(e.totalAmount || 0);
        if (e.dateStr === anchorDate) cD += a;
        if (e.dateStr === sdlwDate) pD += a;
        if (e.dateStr >= monSunWeek.start && e.dateStr <= monSunWeek.end) cW += a;
        if (e.dateStr >= prevWS && e.dateStr <= prevWE) pW += a;
        if (e.dateStr >= curM && e.dateStr <= anchorDate) cM += a;
        if (e.dateStr >= prevMS && e.dateStr <= prevME) pM += a;
      });

      var persD = 0, operD = 0, expW = 0, expM = 0;
      localExpsAll.forEach(function(ex) {
        var a = Number(ex.amount || 0);
        var isPers = String(ex.expenseType || '').toUpperCase() === 'PERSONAL';
        if (ex.dateStr === anchorDate) { if (isPers) persD += a; else operD += a; }
        if (ex.dateStr >= monSunWeek.start && ex.dateStr <= monSunWeek.end) expW += a;
        if (ex.dateStr >= curM && ex.dateStr <= anchorDate) expM += a;
      });

      setText('stat-ledger-pers-exp', '₹' + r2(persD));
      setText('stat-ledger-oper-exp', '₹' + r2(operD));
      applyGrowthStat('stat-growth-sdlw', calcGrowthClient(cD, pD));
      applyGrowthStat('stat-growth-lw', calcGrowthClient(cW, pW));
      applyGrowthStat('stat-growth-lm', calcGrowthClient(cM, pM));
      applyProfitStat('stat-profit-daily', cD - (persD + operD));
      applyProfitStat('stat-profit-weekly', cW - expW);
      applyProfitStat('stat-profit-monthly', cM - expM);
    });
}

function buildFilterQuery() {
  var params = [];
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';
  if (dateVal) params.push('date=' + encodeURIComponent(dateVal));
  if (fromTime) params.push('fromTime=' + encodeURIComponent(fromTime));
  if (toTime) params.push('toTime=' + encodeURIComponent(toTime));
  return params.length > 0 ? '?' + params.join('&') : '';
}

function loadLedger() {
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';

  var localEntries = filterEntriesByTimeClient(
    getLocalEntries().filter(function(e) { return !dateVal || e.dateStr === dateVal; }),
    fromTime,
    toTime
  );

  fetch('/api/ledger' + buildFilterQuery())
    .then(function(res) { if (!res.ok) throw new Error(); return res.json(); })
    .then(function(data) {
      var combined = dedupeEntriesById(data.entries || [], localEntries);
      combined.sort(function(a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
      renderLedgerRows(combined);
      loadGrowthAndProfit(combined);
    })
    .catch(function() {
      renderLedgerRows(localEntries);
      loadGrowthAndProfit(localEntries);
    });
}

function exportExcel() {
  var btn = byId('export-excel-btn');
  if (btn) btn.disabled = true;
  showToast('Generating Excel...');
  fetch('/api/ledger/export' + buildFilterQuery())
    .then(function(res) { if (!res.ok) throw new Error('Export failed'); return res.blob(); })
    .then(function(blob) {
      var dateVal = (byId('filter-date') && byId('filter-date').value) || 'All';
      var url = window.URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'Accountancy_' + dateVal + '.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function() { window.URL.revokeObjectURL(url); }, 1000);
      showToast('Excel Ready');
    })
    .catch(function(err) { showToast(err.message || 'Failed'); })
    .finally(function() { if (btn) btn.disabled = false; });
}

function showToast(msg) {
  var toast = byId('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(function() { toast.classList.remove('show'); }, 2000);
}

function on(id, eventName, handler) {
  var el = byId(id);
  if (el) el.addEventListener(eventName, handler);
}

document.addEventListener('DOMContentLoaded', function() {
  var today = getTodayIST();
  ['filter-date', 'tally-date', 'inv-date'].forEach(function(id) {
    if (byId(id)) byId(id).value = today;
  });

  populateProductSelects();
  inventoryItems = mergeInventoryWithLocal([], getLocalInventory());
  renderMenu(); renderRuqKarMenu(); renderCart(); renderInventoryUI();

  fetch('/api/inventory')
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (data && data.inventory) {
        inventoryItems = mergeInventoryWithLocal(data.inventory, getLocalInventory());
        saveLocalInventory(inventoryItems);
        renderMenu(); renderRuqKarMenu(); renderInventoryUI();
      }
    }).catch(function() {});

  on('tab-pos', 'click', function() { switchTab('pos'); });
  on('tab-inventory', 'click', function() { switchTab('inventory'); });
  on('tab-ruq-kar', 'click', function() { switchTab('ruq-kar'); });
  on('tab-ledger', 'click', function() { switchTab('ledger'); });
  on('tab-tally', 'click', function() { switchTab('tally'); });

  var catBar = byId('cat-filter-bar');
  if (catBar) {
    catBar.addEventListener('click', function(e) {
      var chip = e.target.closest('[data-cat]');
      if (!chip) return;
      activeCatFilter = chip.getAttribute('data-cat');
      catBar.querySelectorAll('.cat-pill').forEach(function(b) {
        b.classList.toggle('active', b === chip);
      });
      renderMenu();
    });
  }

  on('pay-online-btn', 'click', function() { executeSaveWithPaymentMethod('ONLINE'); });
  on('pay-cash-btn', 'click', function() { executeSaveWithPaymentMethod('CASH'); });
  on('pay-cancel-btn', 'click', closePaymentModal);
  on('pay-modal-backdrop', 'click', function(e) { if (e.target === this) closePaymentModal(); });

  on('inventory-form', 'submit', addInventoryStock);
  on('inventory-body', 'click', function(e) {
    var adjBtn = e.target.closest('[data-inv-action]');
    if (adjBtn) {
      adjustInventoryStock(adjBtn.getAttribute('data-inv-key'), adjBtn.getAttribute('data-inv-action') === 'inc' ? 1 : -1);
      return;
    }
    var delBtn = e.target.closest('[data-inv-del-key]');
    if (delBtn) deleteInventoryStock(delBtn.getAttribute('data-inv-del-key'), delBtn.getAttribute('data-inv-id'));
  });

  on('clear-btn', 'click', clearCart);
  on('save-btn', 'click', saveToLedger);
  on('filter-date', 'change', loadLedger);
  on('filter-from-time', 'change', loadLedger);
  on('filter-to-time', 'change', loadLedger);
  on('reset-date-btn', 'click', resetFilters);
  on('export-excel-btn', 'click', exportExcel);

  on('rk-create-form', 'submit', createOrSelectRuqKarCustomer);
  on('rk-settle-btn', 'click', settleSelectedRuqKarToLedger);
  on('rk-delete-acc-btn', 'click', deleteSelectedRuqKarAccount);

  on('rk-customer-chips', 'click', function(e) {
    var chip = e.target.closest('.rk-chip');
    if (chip) { selectedRuqKarId = chip.getAttribute('data-rk-id'); renderRuqKarUI(); }
  });
  on('rk-active-items', 'click', function(e) {
    var btn = e.target.closest('[data-rk-action]');
    if (btn) adjustRuqKarItemQty(Number(btn.getAttribute('data-idx')), btn.getAttribute('data-rk-action') === 'inc' ? 1 : -1);
  });

  on('tally-date', 'change', loadTallySection);
  on('tally-from-time', 'change', loadTallySection);
  on('tally-to-time', 'change', loadTallySection);
  on('tally-reset-time-btn', 'click', function() {
    if (byId('tally-from-time')) byId('tally-from-time').value = '';
    if (byId('tally-to-time')) byId('tally-to-time').value = '';
    loadTallySection();
  });

  ['tally-opening-cash', 'tally-cash-counted', 'tally-upi-received'].forEach(function(id) {
    on(id, 'input', recalculateTallyUI);
  });
  on('tally-form', 'submit', saveTallySection);

  on('auto-match-btn', 'click', function() {
    var openingCash = parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0;
    var cashInHand = r2(openingCash + tallyState.cashSales - tallyState.cashExpenses);
    var expectedUpi = r2(tallyState.upiSales - tallyState.upiExpenses);
    if (byId('tally-cash-counted')) byId('tally-cash-counted').value = cashInHand;
    if (byId('tally-upi-received')) byId('tally-upi-received').value = expectedUpi;
    recalculateTallyUI();
    saveTallySection();
  });

  on('personal-expense-form', 'submit', function(e) {
    e.preventDefault();
    addExpenseEntry('PERSONAL', 'pers-exp-title', null, 'pers-exp-amount', 'pers-exp-mode', 'pers-exp-btn');
  });
  on('operational-expense-form', 'submit', function(e) {
    e.preventDefault();
    addExpenseEntry('OPERATIONAL', 'oper-exp-title', 'oper-exp-qty', 'oper-exp-amount', 'oper-exp-mode', 'oper-exp-btn');
  });

  function handleExpenseDelete(e) {
    var btn = e.target.closest('[data-exp-id]');
    if (!btn) return;
    var id = btn.getAttribute('data-exp-id');
    if (String(id).indexOf('local_exp_') === 0) {
      deleteLocalExpense(id);
      loadTallySection();
      return;
    }
    fetch('/api/expenses/' + id, { method: 'DELETE' }).then(function() { loadTallySection(); });
  }
  on('personal-expense-body', 'click', handleExpenseDelete);
  on('operational-expense-body', 'click', handleExpenseDelete);

  document.querySelectorAll('.md-num-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (!btn.disabled) applyMarkdownValue(Number(btn.getAttribute('data-val')));
    });
  });
  on('md-clear-btn', 'click', function() { applyMarkdownValue(0); });
  on('md-close-btn', 'click', closeMdModal);
  on('md-modal-backdrop', 'click', function(e) { if (e.target === this) closeMdModal(); });

  on('cart-items', 'click', function(e) {
    var mdBtn = e.target.closest('.md-btn');
    if (mdBtn) { openMdModal(mdBtn.getAttribute('data-id')); return; }
    var btn = e.target.closest('.qty-btn');
    if (btn) updateQty(btn.getAttribute('data-id'), btn.getAttribute('data-action') === 'inc' ? 1 : -1);
  });

  on('ledger-body', 'click', function(e) {
    var btn = e.target.closest('.del-btn');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    if (String(id).indexOf('local_') === 0) { deleteLocalEntry(id); loadLedger(); return; }
    fetch('/api/ledger/' + id, { method: 'DELETE' }).then(function() { loadLedger(); });
  });
});
`
  );
});

app.get('/', function(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Accountancy &amp; POS</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #131c31;
      --surface-alt: #1b2640;
      --border: rgba(255, 255, 255, 0.08);
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #f59e0b;
      --green: #10b981;
      --blue: #38bdf8;
      --red: #ef4444;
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
    }

    header {
      background: rgba(19, 28, 49, 0.94);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      padding: 10px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      position: sticky;
      top: 0;
      z-index: 50;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      font-size: 1rem;
      color: var(--accent);
      letter-spacing: 0.02em;
    }

    .tabs {
      display: flex;
      gap: 4px;
      background: var(--bg);
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--border);
      overflow-x: auto;
    }

    .tab-btn {
      background: transparent;
      color: var(--muted);
      border: none;
      padding: 7px 13px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.82rem;
      cursor: pointer;
      white-space: nowrap;
      transition: 0.15s;
    }

    .tab-btn.active {
      background: var(--accent);
      color: #000;
    }

    main {
      max-width: 1120px;
      margin: 0 auto;
      padding: 14px;
    }

    .view { display: none; }
    .view.active { display: block; }

    .cat-bar {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 10px;
      margin-bottom: 6px;
    }

    .cat-pill {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--muted);
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }

    .cat-pill.active {
      background: rgba(245, 158, 11, 0.18);
      border-color: var(--accent);
      color: var(--accent);
    }

    .pos-layout {
      display: grid;
      grid-template-columns: 1fr 340px;
      gap: 16px;
      align-items: start;
    }

    @media (max-width: 820px) {
      .pos-layout { grid-template-columns: 1fr; }
    }

    .menu-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(122px, 1fr));
      gap: 10px;
    }

    .item-btn {
      position: relative;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px 8px 14px;
      color: var(--text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      transition: transform 0.1s, border-color 0.15s;
    }

    .item-btn:active { transform: scale(0.95); }
    .item-btn.in-cart {
      border-color: var(--accent);
      background: linear-gradient(180deg, rgba(245, 158, 11, 0.12), var(--surface));
    }

    .item-name { font-size: 0.92rem; font-weight: 700; text-align: center; }
    .item-price { font-size: 1.05rem; font-weight: 800; color: var(--accent); }

    .item-stock {
      position: absolute;
      top: 6px;
      right: 7px;
      font-size: 0.68rem;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--bg);
    }
    .item-stock.ok { color: var(--green); }
    .item-stock.low { color: var(--accent); }
    .item-stock.out { color: var(--red); }

    .cart-badge {
      position: absolute;
      top: 6px;
      left: 7px;
      background: var(--accent);
      color: #000;
      font-size: 0.72rem;
      font-weight: 900;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .cart-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      position: sticky;
      top: 68px;
    }

    .cart-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 10px;
    }

    .cart-header h2 { font-size: 0.98rem; font-weight: 800; }

    .clear-btn {
      background: transparent;
      border: 1px solid rgba(239, 68, 68, 0.4);
      color: var(--red);
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 0.75rem;
      font-weight: 700;
      cursor: pointer;
    }

    .cart-items {
      max-height: 300px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
    }

    .cart-empty {
      text-align: center;
      color: var(--muted);
      padding: 20px 0;
      font-size: 0.85rem;
    }

    .cart-row {
      display: flex;
      align-items: center;
      gap: 6px;
      background: var(--bg);
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid var(--border);
    }

    .cart-row-info { flex: 1; min-width: 0; }
    .cart-row-title { display: block; font-weight: 700; font-size: 0.86rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cart-row-sub { font-size: 0.76rem; color: var(--muted); }
    .md-tag { color: var(--accent); font-weight: 700; }

    .md-btn {
      padding: 4px 7px;
      border-radius: 6px;
      border: 1px solid rgba(245, 158, 11, 0.4);
      background: rgba(245, 158, 11, 0.1);
      color: var(--accent);
      font-size: 0.7rem;
      font-weight: 800;
      cursor: pointer;
    }
    .md-btn.has-md { background: var(--accent); color: #000; }

    .qty-controls { display: flex; align-items: center; gap: 5px; }
    .qty-btn {
      width: 26px;
      height: 26px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--text);
      font-weight: 800;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qty-val { min-width: 16px; text-align: center; font-weight: 700; font-size: 0.86rem; }

    .cart-summary {
      border-top: 1px solid var(--border);
      padding-top: 10px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      font-size: 1.15rem;
      font-weight: 800;
    }

    .save-btn {
      width: 100%;
      background: var(--green);
      color: #000;
      border: none;
      padding: 13px;
      border-radius: 11px;
      font-size: 0.95rem;
      font-weight: 800;
      cursor: pointer;
    }
    .save-btn:disabled { opacity: 0.35; cursor: not-allowed; }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
      gap: 8px;
    }

    .stat-box {
      background: var(--bg);
      padding: 10px 12px;
      border-radius: 11px;
      border: 1px solid var(--border);
    }

    .stat-label {
      font-size: 0.68rem;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-weight: 700;
    }

    .stat-value {
      font-size: 1.1rem;
      font-weight: 800;
      color: var(--text);
      margin-top: 3px;
    }

    .split-visual {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 10px 12px;
    }
    .split-head {
      display: flex;
      justify-content: space-between;
      font-size: 0.74rem;
      font-weight: 700;
      color: var(--muted);
      margin-bottom: 6px;
    }
    .split-track {
      height: 8px;
      background: var(--blue);
      border-radius: 999px;
      overflow: hidden;
    }
    .split-fill {
      height: 100%;
      background: var(--green);
      transition: width 0.3s;
    }

    .reconcile-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 14px;
    }
    @media (max-width: 680px) {
      .reconcile-grid { grid-template-columns: 1fr; }
    }

    .channel-card {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
    }
    .channel-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .channel-title {
      font-size: 0.92rem;
      font-weight: 800;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .match-pill {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 3px 9px;
      border-radius: 999px;
    }
    .match-pill.ok { background: rgba(16, 185, 129, 0.16); color: var(--green); border: 1px solid rgba(16, 185, 129, 0.4); }
    .match-pill.warn { background: rgba(245, 158, 11, 0.16); color: var(--accent); border: 1px solid rgba(245, 158, 11, 0.4); }

    .channel-metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
      text-align: center;
    }
    @media (max-width: 480px) {
      .channel-metrics { grid-template-columns: repeat(2, 1fr); }
    }
    .cm-box {
      background: var(--surface);
      padding: 8px 6px;
      border-radius: 9px;
    }
    .cm-lbl { font-size: 0.64rem; color: var(--muted); text-transform: uppercase; font-weight: 700; }
    .cm-val { font-size: 0.94rem; font-weight: 800; margin-top: 2px; }

    .card-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px;
      margin-bottom: 14px;
    }

    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .panel-head h2, .panel-head h3 { font-size: 0.98rem; font-weight: 800; color: var(--accent); }

    input, select {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 10px;
      border-radius: 9px;
      font-size: 0.85rem;
    }

    .btn-primary {
      background: var(--accent);
      color: #000;
      border: none;
      padding: 8px 14px;
      border-radius: 9px;
      font-weight: 800;
      font-size: 0.84rem;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-green {
      background: var(--green);
      color: #000;
      border: none;
      padding: 8px 14px;
      border-radius: 9px;
      font-weight: 800;
      font-size: 0.84rem;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-ghost {
      background: var(--surface-alt);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 12px;
      border-radius: 9px;
      font-weight: 700;
      font-size: 0.82rem;
      cursor: pointer;
      white-space: nowrap;
    }

    .tally-inputs {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin-bottom: 10px;
    }
    .field-group { display: flex; flex-direction: column; gap: 4px; }
    .field-group label { font-size: 0.72rem; color: var(--muted); font-weight: 700; text-transform: uppercase; }

    .exp-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-top: 14px;
    }
    @media (max-width: 820px) { .exp-grid { grid-template-columns: 1fr; } }

    .exp-box {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px;
    }
    .exp-form-pers {
      display: grid;
      grid-template-columns: 1.4fr 0.8fr 0.8fr auto;
      gap: 6px;
      margin-bottom: 10px;
    }
    .exp-form-oper {
      display: grid;
      grid-template-columns: 1.3fr 0.55fr 0.75fr 0.75fr auto;
      gap: 6px;
      margin-bottom: 10px;
    }
    @media (max-width: 620px) {
      .exp-form-pers, .exp-form-oper { grid-template-columns: 1fr 1fr; }
    }

    .inv-form {
      display: grid;
      grid-template-columns: 1.4fr 0.7fr 1.1fr 0.9fr auto;
      gap: 8px;
      margin-bottom: 12px;
    }
    @media (max-width: 820px) { .inv-form { grid-template-columns: 1fr 1fr; } }

    .table-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow-x: auto;
      margin-bottom: 14px;
    }

    table { width: 100%; border-collapse: collapse; }
    th, td {
      padding: 10px 12px;
      text-align: left;
      border-bottom: 1px solid var(--border);
      font-size: 0.84rem;
    }
    th {
      background: rgba(11, 17, 32, 0.65);
      color: var(--muted);
      font-weight: 700;
      text-transform: uppercase;
      font-size: 0.7rem;
    }
    tr:last-child td { border-bottom: none; }

    .empty-cell { text-align: center; color: var(--muted); padding: 18px; }
    .muted { color: var(--muted); }
    .pos-val { color: var(--green); font-weight: 800; }
    .neg-val { color: var(--red); font-weight: 800; }

    .dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 7px;
    }
    .bar-wrap {
      display: inline-block;
      width: 60px;
      height: 6px;
      background: var(--bg);
      border-radius: 999px;
      overflow: hidden;
      vertical-align: middle;
      margin-right: 6px;
    }
    .bar-fill { height: 100%; border-radius: 999px; }

    .pay-badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.68rem;
      font-weight: 800;
    }
    .pay-badge.online { background: rgba(56, 189, 248, 0.16); color: var(--blue); }
    .pay-badge.cash { background: rgba(16, 185, 129, 0.16); color: var(--green); }

    .item-pills { display: flex; flex-wrap: wrap; gap: 5px; }
    .pill {
      background: var(--bg);
      border: 1px solid var(--border);
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 0.74rem;
    }

    .del-btn {
      background: transparent;
      border: none;
      color: var(--red);
      cursor: pointer;
      font-weight: 800;
      padding: 2px 6px;
    }

    .rk-form { display: grid; grid-template-columns: 1.4fr 1fr auto; gap: 8px; margin-bottom: 10px; }
    @media (max-width: 680px) { .rk-form { grid-template-columns: 1fr; } }
    .rk-chips { display: flex; flex-wrap: wrap; gap: 7px; }
    .rk-chip {
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 7px;
    }
    .rk-chip.selected { border-color: var(--accent); color: var(--accent); background: rgba(245, 158, 11, 0.14); }
    .rk-chip-amt { background: var(--surface-alt); padding: 1px 7px; border-radius: 999px; font-size: 0.74rem; }
    .rk-actions-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
    .rk-remove-btn {
      background: transparent;
      border: 1px solid var(--red);
      color: var(--red);
      padding: 0 12px;
      border-radius: 10px;
      font-weight: 800;
      cursor: pointer;
    }

    .md-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.8);
      backdrop-filter: blur(6px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 200;
    }
    .md-modal-backdrop.open { display: flex; }
    .md-modal-card {
      width: 100%;
      max-width: 320px;
      background: var(--surface);
      border: 1px solid rgba(245, 158, 11, 0.35);
      border-radius: 16px;
      padding: 16px;
    }
    .md-modal-title { font-size: 1rem; font-weight: 800; color: var(--accent); margin-bottom: 12px; text-align: center; }
    .pay-choice-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    .pay-online-btn { padding: 14px; border-radius: 11px; border: none; background: var(--blue); color: #000; font-weight: 900; font-size: 0.95rem; cursor: pointer; }
    .pay-cash-btn { padding: 14px; border-radius: 11px; border: none; background: var(--green); color: #000; font-weight: 900; font-size: 0.95rem; cursor: pointer; }
    .md-keypad-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px; margin-bottom: 10px; }
    .md-num-btn { height: 44px; border-radius: 9px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-weight: 800; cursor: pointer; }
    .md-num-btn.selected { background: var(--accent); color: #000; }
    .md-num-btn:disabled { opacity: 0.25; }
    .md-modal-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }

    .toast {
      position: fixed;
      bottom: 18px;
      left: 50%;
      transform: translateX(-50%);
      background: var(--green);
      color: #000;
      padding: 9px 18px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 0.85rem;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
      z-index: 300;
    }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>

  <header>
    <div class="brand">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/>
      </svg>
      <span>LEDGER POS</span>
    </div>
    <div class="tabs">
      <button type="button" id="tab-pos" class="tab-btn active">POS</button>
      <button type="button" id="tab-inventory" class="tab-btn">Stock</button>
      <button type="button" id="tab-ruq-kar" class="tab-btn">Ruq_Kar</button>
      <button type="button" id="tab-ledger" class="tab-btn">Ledger</button>
      <button type="button" id="tab-tally" class="tab-btn">MeraGalla &amp; UPI</button>
    </div>
  </header>

  <main>
    <!-- POS VIEW -->
    <section id="pos-view" class="view active">
      <div class="cat-bar" id="cat-filter-bar">
        <button type="button" class="cat-pill active" data-cat="ALL">All</button>
        <button type="button" class="cat-pill" data-cat="Chai">Chai</button>
        <button type="button" class="cat-pill" data-cat="Momos">Momos</button>
        <button type="button" class="cat-pill" data-cat="Snacks">Snacks</button>
        <button type="button" class="cat-pill" data-cat="Smoke">Smoke</button>
        <button type="button" class="cat-pill" data-cat="Drinks">Drinks</button>
      </div>

      <div class="pos-layout">
        <div class="menu-grid" id="menu-grid"></div>

        <div class="cart-panel">
          <div class="cart-header">
            <h2>Bill (<span id="cart-qty">0</span>)</h2>
            <button type="button" id="clear-btn" class="clear-btn">Clear</button>
          </div>
          <div class="cart-items" id="cart-items">
            <div class="cart-empty">Tap items</div>
          </div>
          <div class="cart-summary">
            <span>Total</span>
            <span style="color:var(--accent);">₹<span id="cart-total">0</span></span>
          </div>
          <button type="button" class="save-btn" id="save-btn" disabled>Save Bill</button>
        </div>
      </div>
    </section>

    <!-- STOCK VIEW -->
    <section id="inventory-view" class="view">
      <div class="card-panel">
        <div class="panel-head">
          <h2>Stock</h2>
          <div class="kpi-grid" style="min-width:260px;">
            <div class="stat-box"><div class="stat-label">Items</div><div class="stat-value" id="inv-stat-skus">0</div></div>
            <div class="stat-box"><div class="stat-label">Units</div><div class="stat-value" style="color:var(--green);" id="inv-stat-units">0</div></div>
            <div class="stat-box"><div class="stat-label">Low (≤5)</div><div class="stat-value" style="color:var(--red);" id="inv-stat-low">0</div></div>
          </div>
        </div>

        <form class="inv-form" id="inventory-form">
          <select id="inv-product-select" required></select>
          <input type="number" id="inv-qty" placeholder="Qty" min="1" step="1" required />
          <input type="text" id="inv-note" placeholder="Note" />
          <input type="date" id="inv-date" />
          <button type="submit" id="inv-add-btn" class="btn-primary">+ Stock</button>
        </form>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Level</th>
              <th>Note</th>
              <th>Time</th>
              <th>+/-</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="inventory-body"></tbody>
        </table>
      </div>
    </section>

    <!-- RUQ_KAR VIEW -->
    <section id="ruq-kar-view" class="view">
      <div class="card-panel">
        <form class="rk-form" id="rk-create-form">
          <input type="text" id="rk-customer-name" placeholder="Name (e.g. Balaji)" required />
          <input type="text" id="rk-customer-phone" placeholder="Phone" />
          <button type="submit" id="rk-create-btn" class="btn-primary">+ Tab</button>
        </form>

        <div class="kpi-grid" style="margin-bottom:10px;">
          <div class="stat-box"><div class="stat-label">Tabs</div><div class="stat-value" id="rk-stat-customers">0</div></div>
          <div class="stat-box"><div class="stat-label">Units</div><div class="stat-value" id="rk-stat-qty">0</div></div>
          <div class="stat-box"><div class="stat-label">Pending</div><div class="stat-value" style="color:var(--red);" id="rk-stat-due">₹0</div></div>
        </div>

        <div class="rk-chips" id="rk-customer-chips"></div>
      </div>

      <div class="pos-layout">
        <div class="menu-grid" id="rk-menu-grid"></div>

        <div class="cart-panel">
          <div class="cart-header">
            <h2 id="rk-active-title">Select Customer</h2>
            <span class="muted" style="font-size:0.75rem;" id="rk-active-time">—</span>
          </div>
          <div class="cart-items" id="rk-active-items">
            <div class="cart-empty">—</div>
          </div>
          <div class="cart-summary">
            <span>Due (<span id="rk-active-qty">0</span>)</span>
            <span style="color:var(--accent);">₹<span id="rk-active-total">0</span></span>
          </div>
          <div class="rk-actions-row">
            <button type="button" class="save-btn" id="rk-settle-btn" disabled>Settle</button>
            <button type="button" class="rk-remove-btn" id="rk-delete-acc-btn" disabled>Drop</button>
          </div>
        </div>
      </div>
    </section>

    <!-- LEDGER VIEW -->
    <section id="ledger-view" class="view">
      <div class="card-panel">
        <div class="panel-head">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <input type="date" id="filter-date" />
            <input type="time" id="filter-from-time" />
            <input type="time" id="filter-to-time" />
            <button type="button" id="reset-date-btn" class="btn-ghost">All</button>
          </div>
          <button type="button" id="export-excel-btn" class="btn-green">Export .xlsx</button>
        </div>

        <div class="split-visual" style="margin-bottom:10px;">
          <div class="split-head">
            <span>CASH vs UPI RATIO</span>
            <span id="split-pct-label">Cash 50% • UPI 50%</span>
          </div>
          <div class="split-track">
            <div class="split-fill" id="split-bar-cash" style="width:50%;"></div>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="stat-box"><div class="stat-label">Bills</div><div class="stat-value" id="stat-entries">0</div></div>
          <div class="stat-box"><div class="stat-label">Units</div><div class="stat-value" id="stat-qty">0</div></div>
          <div class="stat-box"><div class="stat-label">Revenue</div><div class="stat-value" style="color:var(--accent);" id="stat-revenue">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Cash In</div><div class="stat-value" style="color:var(--green);" id="stat-cash-rev">₹0</div></div>
          <div class="stat-box"><div class="stat-label">UPI In</div><div class="stat-value" style="color:var(--blue);" id="stat-upi-rev">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Personal Exp</div><div class="stat-value" style="color:var(--red);" id="stat-ledger-pers-exp">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Ops Exp</div><div class="stat-value" style="color:#fb923c;" id="stat-ledger-oper-exp">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Day Profit</div><div class="stat-value" id="stat-profit-daily">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Week Profit</div><div class="stat-value" id="stat-profit-weekly">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Month Profit</div><div class="stat-value" id="stat-profit-monthly">₹0</div></div>
          <div class="stat-box"><div class="stat-label">ABV / UPT</div><div class="stat-value"><span id="stat-abv">₹0</span> · <span id="stat-upt">0</span></div></div>
          <div class="stat-box"><div class="stat-label">vs Last Wk Day</div><div class="stat-value" id="stat-growth-sdlw">0%</div></div>
          <div class="stat-box"><div class="stat-label">vs Prev Week</div><div class="stat-value" id="stat-growth-lw">0%</div></div>
          <div class="stat-box"><div class="stat-label">vs Prev 30d</div><div class="stat-value" id="stat-growth-lm">0%</div></div>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Mode</th>
              <th>Items</th>
              <th>Qty</th>
              <th>Amount</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="ledger-body"></tbody>
        </table>
      </div>
    </section>

    <!-- TALLY (MERAGALLA & UPI) VIEW -->
    <section id="tally-view" class="view">
      <div class="card-panel">
        <div class="panel-head">
          <h2>MeraGalla &amp; UPI</h2>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="date" id="tally-date" />
            <input type="time" id="tally-from-time" />
            <input type="time" id="tally-to-time" />
            <button type="button" id="tally-reset-time-btn" class="btn-ghost">All Time</button>
            <button type="button" id="auto-match-btn" class="btn-green">Calculate &amp; Match</button>
          </div>
        </div>

        <div class="reconcile-grid">
          <div class="channel-card">
            <div class="channel-top">
              <div class="channel-title" style="color:var(--green);">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/></svg>
                <span>MeraGalla (Cash)</span>
              </div>
              <span class="match-pill ok" id="galla-status-badge">✓ MATCHED</span>
            </div>
            <div class="channel-metrics">
              <div class="cm-box"><div class="cm-lbl">Cash In</div><div class="cm-val pos-val" id="tally-cash-sales">₹0</div></div>
              <div class="cm-box"><div class="cm-lbl">Cash Out</div><div class="cm-val neg-val" id="tally-cash-out">₹0</div></div>
              <div class="cm-box"><div class="cm-lbl">Cash in Hand</div><div class="cm-val pos-val" id="tally-cash-in-hand">₹0</div></div>
              <div class="cm-box"><div class="cm-lbl">Book Galla</div><div class="cm-val" style="color:var(--accent);" id="tally-book-galla">₹0</div></div>
            </div>
          </div>

          <div class="channel-card">
            <div class="channel-top">
              <div class="channel-title" style="color:var(--blue);">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                <span>UPI (Online)</span>
              </div>
              <span class="match-pill ok" id="upi-status-badge">✓ MATCHED</span>
            </div>
            <div class="channel-metrics">
              <div class="cm-box"><div class="cm-lbl">UPI In</div><div class="cm-val pos-val" id="tally-upi-sales">₹0</div></div>
              <div class="cm-box"><div class="cm-lbl">UPI Out</div><div class="cm-val neg-val" id="tally-upi-out">₹0</div></div>
              <div class="cm-box"><div class="cm-lbl">Book UPI</div><div class="cm-val" style="color:var(--blue);" id="tally-book-upi">₹0</div></div>
            </div>
          </div>
        </div>

        <form id="tally-form">
          <div class="tally-inputs">
            <div class="field-group">
              <label for="tally-opening-cash">Opening Galla (₹)</label>
              <input type="number" id="tally-opening-cash" value="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-cash-counted">MeraGalla Actual (₹)</label>
              <input type="number" id="tally-cash-counted" value="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-upi-received">UPI Actual (₹)</label>
              <input type="number" id="tally-upi-received" value="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-note">Note</label>
              <input type="text" id="tally-note" placeholder="Optional" />
            </div>
          </div>
          <button type="submit" id="tally-save-btn" class="btn-primary">Save</button>
        </form>

        <div class="exp-grid">
          <div class="exp-box">
            <div class="panel-head">
              <h3>Personal Expense</h3>
              <span class="neg-val" id="tally-personal-exp-total">₹0</span>
            </div>
            <form class="exp-form-pers" id="personal-expense-form">
              <input type="text" id="pers-exp-title" placeholder="Item" required />
              <input type="number" id="pers-exp-amount" placeholder="₹" min="0.01" step="0.01" required />
              <select id="pers-exp-mode">
                <option value="CASH">Cash</option>
                <option value="ONLINE">UPI</option>
              </select>
              <button type="submit" id="pers-exp-btn" class="btn-primary">+</button>
            </form>
            <div class="table-wrap" style="margin-bottom:0;">
              <table>
                <thead><tr><th>Time</th><th>Item</th><th>Mode</th><th>₹</th><th></th></tr></thead>
                <tbody id="personal-expense-body"></tbody>
              </table>
            </div>
          </div>

          <div class="exp-box">
            <div class="panel-head">
              <h3>Operational Expense</h3>
              <span class="neg-val" id="tally-operational-exp-total">₹0</span>
            </div>
            <form class="exp-form-oper" id="operational-expense-form">
              <input type="text" id="oper-exp-title" placeholder="Exact Menu or Expense" required />
              <input type="number" id="oper-exp-qty" placeholder="Qty" value="1" min="1" step="1" />
              <input type="number" id="oper-exp-amount" placeholder="₹" min="0.01" step="0.01" required />
              <select id="oper-exp-mode">
                <option value="CASH">Cash</option>
                <option value="ONLINE">UPI</option>
              </select>
              <button type="submit" id="oper-exp-btn" class="btn-primary">+</button>
            </form>
            <div class="table-wrap" style="margin-bottom:0;">
              <table>
                <thead><tr><th>Time</th><th>Item</th><th>Mode</th><th>Stock</th><th>₹</th><th></th></tr></thead>
                <tbody id="operational-expense-body"></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <!-- PAYMENT MODE MODAL -->
  <div class="md-modal-backdrop" id="pay-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="pay-modal-title">Payment Mode</div>
      <div class="pay-choice-grid">
        <button type="button" class="pay-online-btn" id="pay-online-btn">UPI</button>
        <button type="button" class="pay-cash-btn" id="pay-cash-btn">Cash</button>
      </div>
      <button type="button" class="btn-ghost" id="pay-cancel-btn" style="width:100%;">Cancel</button>
    </div>
  </div>

  <!-- MARKDOWN KEYPAD MODAL -->
  <div class="md-modal-backdrop" id="md-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="md-modal-title">Markdown</div>
      <div class="md-keypad-grid">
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
      <div class="md-modal-actions">
        <button type="button" class="clear-btn" id="md-clear-btn" style="padding:9px;">Clear</button>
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
