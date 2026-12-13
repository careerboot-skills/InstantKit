const express = require('express');
const mongoose = require('mongoose');
const ExcelJS = require('exceljs');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cafe_ledger';

const MENU_ITEMS = [
  { id: 'cutting chai-6', name: 'Cutting Chai', price: 6 },
  { id: 'some chai-10', name: 'Some Chai', price: 10 },
  { id: 'full chai-12', name: 'Full Chai', price: 12 },
  { id: 'extra chai-15', name: 'Extra Chai', price: 15 },
  { id: 'kullhad chai-18', name: 'Kullhad Chai', price: 18 },
  { id: 'momo ²pcs-10', name: 'Momo ²pcs', price: 10 },
  { id: 'momo ³pcs-20', name: 'Momo ³pcs', price: 20 },
  { id: 'veg.momo-30', name: 'Veg.Momo', price: 30 },
  { id: 'veg.momo fry-40', name: 'Veg.Momo fry', price: 40 },
  { id: 'paneer.momo-45', name: 'Paneer.Momo', price: 45 },
  { id: 'paneer.momo fry-50', name: 'Paneer.Momo fry', price: 50 },
  { id: 'cookie-5', name: 'Cookie', price: 5 },
  { id: 'cookie-10', name: 'Cookie', price: 10 },
  { id: 'bun makkhan-30', name: 'Bun Makkhan', price: 30 },
  { id: 'cigarette-10', name: 'Cigarette', price: 10 },
  { id: 'cigarette-15', name: 'Cigarette', price: 15 },
  { id: 'pani-10', name: 'Pani', price: 10 },
  { id: 'pani-20', name: 'Pani', price: 20 }
];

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
  if (lower.indexOf('cigarette') !== -1 || lower.indexOf('cig') !== -1) return 'Cigarette';
  if (lower.indexOf('pani') !== -1 || lower.indexOf('water') !== -1) return 'Pani';
  if (lower.indexOf('bun') !== -1) return 'Bun Makkhan';
  if (lower.indexOf('cookie') !== -1) return 'Cookie';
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

const purchaseEntrySchema = new mongoose.Schema({
  productKey: { type: String, default: '' },
  rawName: { type: String, required: true },
  qty: { type: Number, required: true, default: 1 },
  amount: { type: Number, required: true },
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
    return { pct: null, label: 'N/A (₹0 prev)', status: 'New' };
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

function computeAnalyticsFromEntries(salesEntries, purchaseEntries, expenseEntries, anchorDateStr, fromTime, toTime) {
  var filteredSales = filterByTimePeriod(salesEntries, fromTime, toTime);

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

  var curDayPur = 0;
  var curWeekPur = 0;
  var curMonthPur = 0;

  (purchaseEntries || []).forEach(function(p) {
    var d = p.dateStr;
    var amt = Number(p.amount || 0);
    if (d === anchorDateStr) curDayPur += amt;
    if (d >= monSunWeek.start && d <= monSunWeek.end) curWeekPur += amt;
    if (d >= curMonthStart && d <= anchorDateStr) curMonthPur += amt;
  });

  var curDayPersExp = 0;
  var curDayOperExp = 0;
  var curWeekPersExp = 0;
  var curWeekOperExp = 0;
  var curMonthPersExp = 0;
  var curMonthOperExp = 0;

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
    profit: {
      daily: {
        sales: curDayRev,
        purchases: curDayPur,
        personalExpenses: curDayPersExp,
        operationalExpenses: curDayOperExp,
        totalExpenses: curDayExpTotal,
        netProfit: curDayRev - curDayPur - curDayExpTotal
      },
      weekly: {
        start: monSunWeek.start,
        end: monSunWeek.end,
        sales: curWeekRev,
        purchases: curWeekPur,
        personalExpenses: curWeekPersExp,
        operationalExpenses: curWeekOperExp,
        totalExpenses: curWeekExpTotal,
        netProfit: curWeekRev - curWeekPur - curWeekExpTotal
      },
      monthly: {
        sales: curMonthRev,
        purchases: curMonthPur,
        personalExpenses: curMonthPersExp,
        operationalExpenses: curMonthOperExp,
        totalExpenses: curMonthExpTotal,
        netProfit: curMonthRev - curMonthPur - curMonthExpTotal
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

    var created = new ExpenseEntry({
      expenseType: expenseType,
      title: title,
      amount: Math.round(amount * 100) / 100,
      payMode: payMode,
      note: note,
      dateStr: dateStr
    });
    await created.save();
    res.status(201).json({ success: true, expense: created });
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

app.post('/api/purchases', async function(req, res) {
  try {
    var body = req.body || {};
    var rawProduct = String(body.product || body.rawName || '').trim();
    var qty = Number(body.qty);
    if (isNaN(qty) || qty <= 0) qty = 1;
    var amount = Number(body.amount);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if (!rawProduct || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Product and positive amount are required' });
    }

    var meta = resolveProductKeyAndMeta(rawProduct, body.price);
    var displayLabel = body.rawName ? String(body.rawName).trim() : meta.productName;

    var purchase = new PurchaseEntry({
      productKey: meta.productKey,
      rawName: displayLabel,
      qty: qty,
      amount: Math.round(amount * 100) / 100,
      note: note,
      dateStr: dateStr
    });

    await purchase.save();
    var updatedInventory = await addStockToInventory(rawProduct, qty, note, dateStr, body.price);

    res.status(201).json({ success: true, purchase: purchase, inventoryItem: updatedInventory });
  } catch (err) {
    console.error('Purchase save error:', err);
    res.status(500).json({ error: 'Failed to save purchase entry' });
  }
});

app.get('/api/purchases', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) {
      filter.dateStr = String(req.query.date);
    }
    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    res.json({ purchases: purchases });
  } catch (err) {
    console.error('Purchase fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch purchases' });
  }
});

app.delete('/api/purchases/:id', async function(req, res) {
  try {
    await PurchaseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Purchase delete error:', err);
    res.status(500).json({ error: 'Failed to delete purchase entry' });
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
    var openingCash = Math.round((Number(body.openingCash) || 0) * 100) / 100;
    var cashCounted = Math.round((Number(body.cashCounted) || 0) * 100) / 100;
    var upiReceived = Math.round((Number(body.upiReceived) || 0) * 100) / 100;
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
    var purchaseEntries = await PurchaseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();
    var expenseEntries = await ExpenseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();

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

    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    var filteredExpenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();

    var anchorDate = req.query.date ? String(req.query.date) : getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var min30 = shiftDateStr(anchorDate, -29);
    var growthSales = await LedgerEntry.find({
      dateStr: { $gte: minDate, $lte: anchorDate }
    }).lean();
    var growthPurchases = await PurchaseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();
    var growthExpenses = await ExpenseEntry.find({
      dateStr: { $gte: min30, $lte: anchorDate }
    }).lean();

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
        categoryMap[cat].itemsSet[exactName + ' ₹' + priceNum] = true;
        categoryMap[cat].qty += qtyNum;
        categoryMap[cat].markdown += mdNum;
        categoryMap[cat].revenue += subNum;
      });
    });

    var totalPurchaseCost = purchases.reduce(function(acc, p) {
      return acc + Number(p.amount || 0);
    }, 0);

    var filteredPersonalExp = 0;
    var filteredOperationalExp = 0;
    filteredExpenses.forEach(function(ex) {
      var amt = Number(ex.amount || 0);
      if (String(ex.expenseType || '').toUpperCase() === 'PERSONAL') filteredPersonalExp += amt;
      else filteredOperationalExp += amt;
    });
    var filteredTotalExp = filteredPersonalExp + filteredOperationalExp;
    var periodProfit = totalRevenue - totalPurchaseCost - filteredTotalExp;

    var abv = totalBills > 0 ? Number((totalRevenue / totalBills).toFixed(2)) : 0;
    var upt = totalBills > 0 ? Number((totalQty / totalBills).toFixed(2)) : 0;

    var workbook = new ExcelJS.Workbook();
    workbook.creator = 'Daily Sales Ledger';
    workbook.created = new Date();

    var summarySheet = workbook.addWorksheet('KPIs & Summary', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    summarySheet.columns = [
      { width: 32 },
      { width: 20 },
      { width: 42 },
      { width: 22 }
    ];

    var titleRow = summarySheet.addRow(['DAILY SALES LEDGER - KPI, ACTUAL PROFIT & ITEM REPORT']);
    summarySheet.mergeCells('A1:D1');
    titleRow.height = 32;
    titleRow.getCell(1).font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
    titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var filterLabel = 'Date: ' + (req.query.date || 'All Dates') +
      ' | Time: ' + (req.query.fromTime || '00:00') + ' to ' + (req.query.toTime || '23:59');
    var subRow = summarySheet.addRow([filterLabel]);
    summarySheet.mergeCells('A2:D2');
    subRow.height = 22;
    subRow.getCell(1).font = { italic: true, size: 10.5, color: { argb: 'FFE2E8F0' } };
    subRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    summarySheet.addRow([]).height = 10;

    var kpiHeader = summarySheet.addRow(['KPI Metric', 'Value', 'Notes', 'Target / Status']);
    kpiHeader.height = 24;
    kpiHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var kpiRows = [
      ['Total Bills (Entries)', totalBills, 'Completed transactions', 'Active'],
      ['Total Items Sold (Units)', totalQty, 'Sum of all quantities', 'Volume'],
      ['Total Markdown (₹)', totalMarkdown, 'Manual item discounts', 'Discount'],
      ['Total Revenue (₹)', totalRevenue, 'Net sales after markdown', 'INR'],
      ['Total Raw Purchases (₹)', totalPurchaseCost, 'Raw materials & stock purchases', 'Cost'],
      ['Personal Expenses (₹)', filteredPersonalExp, 'Owner / personal expenses from Tally', 'Expense'],
      ['Operational Expenses (₹)', filteredOperationalExp, 'Rent, gas, electricity & daily ops', 'Expense'],
      ['Filtered Actual Net Profit (₹)', periodProfit, 'Sales - Purchases - Personal - Operational', periodProfit >= 0 ? 'Profit' : 'Loss'],
      ['Daily Actual Profit (₹)', analytics.profit.daily.netProfit, anchorDate + ': Sales ₹' + analytics.profit.daily.sales + ' - Pur ₹' + analytics.profit.daily.purchases + ' - Exp ₹' + analytics.profit.daily.totalExpenses, analytics.profit.daily.netProfit >= 0 ? 'Profit' : 'Loss'],
      ['Weekly Actual Profit - Mon-Sun (₹)', analytics.profit.weekly.netProfit, 'Mon-Sun (' + analytics.profit.weekly.start + ' to ' + analytics.profit.weekly.end + '): Sales ₹' + analytics.profit.weekly.sales + ' - Pur ₹' + analytics.profit.weekly.purchases + ' - Exp ₹' + analytics.profit.weekly.totalExpenses, analytics.profit.weekly.netProfit >= 0 ? 'Profit' : 'Loss'],
      ['Monthly Actual Profit - 30d (₹)', analytics.profit.monthly.netProfit, '30d Sales ₹' + analytics.profit.monthly.sales + ' - Pur ₹' + analytics.profit.monthly.purchases + ' - Exp ₹' + analytics.profit.monthly.totalExpenses, analytics.profit.monthly.netProfit >= 0 ? 'Profit' : 'Loss'],
      ['ABV (Avg Bill Value ₹)', abv, 'Revenue / Bills', 'Higher is better'],
      ['UPT (Units Per Transaction)', upt, 'Items Sold / Bills', 'Cross-sell metric'],
      ['Growth vs Same Day Last Week', analytics.sameDayLastWeek.label, anchorDate + ' vs 7 days ago', analytics.sameDayLastWeek.status],
      ['Growth vs Last Week (Mon-Sun)', analytics.lastWeek.label, 'Current Mon-Sun vs prior Mon-Sun', analytics.lastWeek.status],
      ['Growth vs Last Month (30-Day)', analytics.lastMonth.label, 'Last 30d vs prior 30d', analytics.lastMonth.status]
    ];

    kpiRows.forEach(function(r, idx) {
      var row = summarySheet.addRow(r);
      row.height = 22;
      var bg = idx % 2 === 0 ? 'FFF8FAFC' : 'FFE2E8F0';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 1 || colNumber === 3) {
          cell.font = { size: 11, color: { argb: 'FF0F172A' } };
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        } else if (colNumber === 2) {
          var fontColor = 'FF0F172A';
          if (idx >= 7 && idx <= 10) {
            fontColor = Number(r[1]) >= 0 ? 'FF059669' : 'FFDC2626';
          } else if (idx >= 13) {
            if (r[3] === 'Up') fontColor = 'FF059669';
            else if (r[3] === 'Down') fontColor = 'FFDC2626';
          }
          cell.font = { bold: true, size: 11, color: { argb: fontColor } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else if (colNumber === 4) {
          cell.font = { size: 11, color: { argb: 'FF0F172A' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      });
    });

    summarySheet.addRow([]).height = 12;

    var itemHeader = summarySheet.addRow(['Item Name', 'Unit Price (₹)', 'Qty Sold', 'Total Revenue (₹)']);
    itemHeader.height = 24;
    itemHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var itemStartRow = itemHeader.number + 1;
    var itemList = Object.values(itemMap).sort(function(a, b) { return b.revenue - a.revenue; });

    itemList.forEach(function(it) {
      var r = summarySheet.addRow([it.name, it.price, it.qty, it.revenue]);
      r.height = 22;
      r.eachCell(function(cell) {
        cell.font = { size: 11, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      });
    });

    var itemEndRow = summarySheet.lastRow.number;
    if (itemEndRow >= itemStartRow) {
      summarySheet.addConditionalFormatting({
        ref: 'D' + itemStartRow + ':D' + itemEndRow,
        rules: [
          {
            type: 'colorScale',
            cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
            color: [{ argb: 'FFFEE2E2' }, { argb: 'FFFEF08A' }, { argb: 'FF86EFAC' }]
          }
        ]
      });
      summarySheet.addConditionalFormatting({
        ref: 'C' + itemStartRow + ':C' + itemEndRow,
        rules: [
          {
            type: 'dataBar',
            cfvo: [{ type: 'min' }, { type: 'max' }],
            color: { argb: 'FF3B82F6' }
          }
        ]
      });
    }

    var catSheet = workbook.addWorksheet('Category Wise Report', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    catSheet.columns = [
      { width: 22 },
      { width: 46 },
      { width: 16 },
      { width: 18 },
      { width: 20 },
      { width: 18 }
    ];

    var catTitleRow = catSheet.addRow(['CATEGORY WISE SALES REPORT']);
    catSheet.mergeCells('A1:F1');
    catTitleRow.height = 30;
    catTitleRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    catTitleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    catTitleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var catSubRow = catSheet.addRow([filterLabel]);
    catSheet.mergeCells('A2:F2');
    catSubRow.height = 20;
    catSubRow.getCell(1).font = { italic: true, size: 10, color: { argb: 'FFE2E8F0' } };
    catSubRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    catSubRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    catSheet.addRow([]).height = 10;

    var catHeader = catSheet.addRow([
      'Category',
      'Products Included',
      'Total Qty Sold',
      'Total Markdown (₹)',
      'Total Revenue (₹)',
      '% of Total Sales'
    ]);
    catHeader.height = 24;
    catHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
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
      row.height = 22;
      var bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.font = { size: 11, color: { argb: 'FF0F172A' }, bold: colNumber === 1 || colNumber === 5 };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: (colNumber === 1 || colNumber === 2) ? 'left' : 'center'
        };
      });
    });

    var catEndRow = catSheet.lastRow.number;
    if (catEndRow >= catStartRow) {
      catSheet.addConditionalFormatting({
        ref: 'E' + catStartRow + ':E' + catEndRow,
        rules: [
          {
            type: 'colorScale',
            cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
            color: [{ argb: 'FFFEE2E2' }, { argb: 'FFFEF08A' }, { argb: 'FF86EFAC' }]
          }
        ]
      });
      catSheet.addConditionalFormatting({
        ref: 'C' + catStartRow + ':C' + catEndRow,
        rules: [
          {
            type: 'dataBar',
            cfvo: [{ type: 'min' }, { type: 'max' }],
            color: { argb: 'FF3B82F6' }
          }
        ]
      });
    }

    var catTotalRow = catSheet.addRow([
      'TOTAL',
      'All Categories',
      totalQty,
      totalMarkdown,
      totalRevenue,
      totalRevenue > 0 ? '100.0%' : '0.0%'
    ]);
    catTotalRow.height = 24;
    catTotalRow.eachCell(function(cell, colNumber) {
      cell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: (colNumber === 1 || colNumber === 2) ? 'left' : 'center'
      };
    });

    var ledgerSheet = workbook.addWorksheet('Detailed Ledger', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    ledgerSheet.columns = [
      { header: 'Date (IST)', key: 'date', width: 15 },
      { header: 'Time (IST)', key: 'time', width: 15 },
      { header: 'Method', key: 'method', width: 14 },
      { header: 'Sold Items', key: 'items', width: 52 },
      { header: 'Total Qty', key: 'qty', width: 14 },
      { header: 'Total Amount (₹)', key: 'amount', width: 18 }
    ];

    var lHeader = ledgerSheet.getRow(1);
    lHeader.height = 24;
    lHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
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
        var mdText = md > 0 ? ' (-₹' + md + ' MD)' : '';
        return exactName + ' ₹' + i.price + ' x ' + i.qty + mdText;
      }).join(', ');

      var row = ledgerSheet.addRow({
        date: entry.dateStr,
        time: timeStr,
        method: normalizePaymentMethod(entry.paymentMethod),
        items: itemsText,
        qty: entry.totalQty,
        amount: entry.totalAmount
      });
      row.height = 22;

      var rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.font = { size: 11, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 1 || colNumber === 2 || colNumber === 3) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else if (colNumber === 4) {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      });
    });

    var lastLedgerRow = ledgerSheet.lastRow.number;
    if (lastLedgerRow >= 2) {
      ledgerSheet.addConditionalFormatting({
        ref: 'F2:F' + lastLedgerRow,
        rules: [
          {
            type: 'colorScale',
            cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
            color: [{ argb: 'FFFEF3C7' }, { argb: 'FFFDE68A' }, { argb: 'FF34D399' }]
          }
        ]
      });
      ledgerSheet.addConditionalFormatting({
        ref: 'E2:E' + lastLedgerRow,
        rules: [
          {
            type: 'cellIs',
            operator: 'greaterThanOrEqual',
            formulae: [5],
            style: {
              fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFBFDBFE' } },
              font: { bold: true, color: { argb: 'FF1E3A8A' } }
            }
          }
        ]
      });
    }

    var purSheet = workbook.addWorksheet('Purchase Book', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    purSheet.columns = [
      { header: 'Date (IST)', key: 'date', width: 15 },
      { header: 'Product', key: 'rawName', width: 28 },
      { header: 'Qty Added', key: 'qty', width: 14 },
      { header: 'Note', key: 'note', width: 32 },
      { header: 'Amount (₹)', key: 'amount', width: 18 }
    ];

    var pHeader = purSheet.getRow(1);
    pHeader.height = 24;
    pHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF991B1B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    purchases.forEach(function(p, idx) {
      var pRow = purSheet.addRow({
        date: p.dateStr,
        rawName: p.rawName,
        qty: Number(p.qty || 1),
        note: p.note || '-',
        amount: Number(p.amount || 0)
      });
      pRow.height = 22;
      var pBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFFEF2F2';
      pRow.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pBg } };
        cell.font = { size: 11, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 1 || colNumber === 3 || colNumber === 5) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      });
    });

    var expSheet = workbook.addWorksheet('Expenses', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    expSheet.columns = [
      { header: 'Date (IST)', key: 'date', width: 15 },
      { header: 'Category', key: 'expenseType', width: 18 },
      { header: 'Description', key: 'title', width: 28 },
      { header: 'Mode', key: 'payMode', width: 14 },
      { header: 'Note', key: 'note', width: 32 },
      { header: 'Amount (₹)', key: 'amount', width: 18 }
    ];

    var eHeader = expSheet.getRow(1);
    eHeader.height = 24;
    eHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    filteredExpenses.forEach(function(ex, idx) {
      var eRow = expSheet.addRow({
        date: ex.dateStr,
        expenseType: String(ex.expenseType || '').toUpperCase(),
        title: ex.title,
        payMode: normalizePaymentMethod(ex.payMode),
        note: ex.note || '-',
        amount: Number(ex.amount || 0)
      });
      eRow.height = 22;
      var eBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFFFFBEB';
      eRow.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: eBg } };
        cell.font = { size: 11, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 1 || colNumber === 2 || colNumber === 4 || colNumber === 6) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      });
    });

    var fileName = 'Sales_Ledger_' + (req.query.date || 'All') + '.xlsx';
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
var PURCHASE_STORAGE_KEY = 'cafe_purchase_book_v1';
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

function byId(id) {
  return document.getElementById(id);
}

function setText(id, text) {
  var el = byId(id);
  if (el) el.textContent = text;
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
  var d = new Date(dateStr);
  var ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(11, 16);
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
    if (currentVal === 0) return { label: '0.0%', status: 'Flat' };
    return { label: 'N/A', status: 'New' };
  }
  var pct = ((currentVal - prevVal) / prevVal) * 100;
  var sign = pct > 0 ? '+' : '';
  return {
    label: sign + pct.toFixed(1) + '%',
    status: pct > 0 ? 'Up' : (pct < 0 ? 'Down' : 'Flat')
  };
}

function getLocalEntries() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalEntry(items, paymentMethod) {
  var entries = getLocalEntries();
  var totalAmount = 0;
  var totalQty = 0;
  var formattedItems = items.map(function(item) {
    var price = Number(item.price) || 0;
    var qty = Number(item.qty) || 0;
    var gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));
    var subtotal = Math.max(0, gross - md);
    totalAmount += subtotal;
    totalQty += qty;
    return {
      name: String(item.name),
      price: price,
      qty: qty,
      markdown: md,
      subtotal: subtotal
    };
  });

  var newEntry = {
    _id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    items: formattedItems,
    paymentMethod: paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH',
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

function getLocalPurchases() {
  try {
    var raw = localStorage.getItem(PURCHASE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalPurchase(rawName, qty, amount, note, dateStr, productKey) {
  var list = getLocalPurchases();
  var entry = {
    _id: 'local_pur_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    productKey: productKey || '',
    rawName: rawName,
    qty: Number(qty) || 1,
    amount: Number(amount),
    note: note || '',
    dateStr: dateStr || getTodayIST(),
    createdAt: new Date().toISOString()
  };
  list.unshift(entry);
  try {
    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
  return entry;
}

function deleteLocalPurchase(id) {
  var list = getLocalPurchases().filter(function(p) { return p._id !== id; });
  try {
    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

function getLocalExpenses() {
  try {
    var raw = localStorage.getItem(EXPENSE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalExpense(expObj) {
  var list = getLocalExpenses();
  var entry = Object.assign({}, expObj, {
    _id: 'local_exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    createdAt: new Date().toISOString()
  });
  list.unshift(entry);
  try {
    localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
  return entry;
}

function deleteLocalExpense(id) {
  var list = getLocalExpenses().filter(function(e) { return e._id !== id; });
  try {
    localStorage.setItem(EXPENSE_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

function getLocalTallyMap() {
  try {
    var raw = localStorage.getItem(TALLY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveLocalTally(dateStr, tallyObj) {
  var map = getLocalTallyMap();
  map[dateStr] = Object.assign({}, tallyObj, { dateStr: dateStr, updatedAt: new Date().toISOString() });
  try {
    localStorage.setItem(TALLY_STORAGE_KEY, JSON.stringify(map));
  } catch (e) {}
}

function getLocalRuqKar() {
  try {
    var raw = localStorage.getItem(RUQ_KAR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalRuqKar(list) {
  try {
    localStorage.setItem(RUQ_KAR_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

function getLocalInventory() {
  try {
    var raw = localStorage.getItem(INVENTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalInventory(list) {
  try {
    localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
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
    var k = item.productKey || String(item._id);
    map[k] = Object.assign({}, item);
  });
  (serverList || []).forEach(function(item) {
    var k = item.productKey || String(item._id);
    map[k] = Object.assign({}, item);
  });
  return Object.values(map).sort(function(a, b) {
    return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
  });
}

function populateProductSelects() {
  var ids = ['inv-product-select', 'pur-product-select'];
  var optionsHtml = MENU_ITEMS.map(function(m) {
    return '<option value="' + m.id + '">' + m.name + ' (₹' + m.price + ')</option>';
  }).join('');

  ids.forEach(function(id) {
    var select = byId(id);
    if (!select) return;
    var currentVal = select.value;
    select.innerHTML = optionsHtml;
    if (currentVal && MENU_ITEMS.some(function(m) { return m.id === currentVal; })) {
      select.value = currentVal;
    }
  });
}

function renderInventoryUI() {
  var tbody = byId('inventory-body');
  var totalSkus = inventoryItems.length;
  var totalUnits = 0;
  var lowStockCount = 0;

  inventoryItems.forEach(function(it) {
    var q = Number(it.stockQty || 0);
    totalUnits += q;
    if (q <= 5) lowStockCount += 1;
  });

  setText('inv-stat-skus', String(totalSkus));
  setText('inv-stat-units', String(totalUnits));
  setText('inv-stat-low', String(lowStockCount));

  if (!tbody) return;
  if (inventoryItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:20px;">No stock yet. Add stock here or record a Purchase in Ledger (auto-adds stock).</td></tr>';
    return;
  }

  tbody.innerHTML = inventoryItems.map(function(it) {
    var q = Number(it.stockQty || 0);
    var statusBadge = q <= 0
      ? '<span style="color:#ef4444;font-weight:700;">Out of Stock</span>'
      : (q <= 5
        ? '<span style="color:#f59e0b;font-weight:700;">Low Stock</span>'
        : '<span style="color:#10b981;font-weight:700;">In Stock</span>');

    return '<tr>' +
      '<td><strong>' + it.productName + '</strong>' + (it.price ? (' <span style="color:#94a3b8;">(₹' + it.price + ')</span>') : '') + '</td>' +
      '<td><strong>' + q + '</strong></td>' +
      '<td>' + statusBadge + '</td>' +
      '<td style="color:#94a3b8;">' + (it.note || '-') + '</td>' +
      '<td style="white-space:nowrap;">' +
        '<button type="button" class="qty-btn" style="display:inline-flex;margin-right:4px;" data-inv-action="dec" data-inv-key="' + it.productKey + '">-</button>' +
        '<button type="button" class="qty-btn" style="display:inline-flex;" data-inv-action="inc" data-inv-key="' + it.productKey + '">+</button>' +
      '</td>' +
      '<td><button type="button" class="del-btn" data-inv-del-key="' + it.productKey + '" data-inv-id="' + (it._id || '') + '">Delete</button></td>' +
    '</tr>';
  }).join('');
}

function loadInventory() {
  inventoryItems = mergeInventoryWithLocal([], getLocalInventory());
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();

  fetch('/api/inventory')
    .then(function(res) {
      if (!res.ok) throw new Error('Inventory fetch failed');
      return res.json();
    })
    .then(function(data) {
      var serverList = data.inventory || [];
      inventoryItems = mergeInventoryWithLocal(serverList, getLocalInventory());
      saveLocalInventory(inventoryItems);
      renderInventoryUI();
      renderMenu();
      renderRuqKarMenu();
    })
    .catch(function() {
      inventoryItems = mergeInventoryWithLocal([], getLocalInventory());
      renderInventoryUI();
      renderMenu();
      renderRuqKarMenu();
    });
}

function addInventoryStock(e) {
  e.preventDefault();
  var selectEl = byId('inv-product-select');
  var qtyEl = byId('inv-qty');
  var noteEl = byId('inv-note');
  var dateEl = byId('inv-date');

  var selectedId = selectEl ? selectEl.value : '';
  var qty = qtyEl ? parseInt(qtyEl.value, 10) : NaN;
  var note = noteEl ? noteEl.value.trim() : '';
  var dateStr = (dateEl && dateEl.value) || getTodayIST();

  var menuObj = MENU_ITEMS.find(function(m) { return m.id === selectedId; });
  if (!menuObj || isNaN(qty) || qty <= 0) {
    showToast('Select product & valid Qty');
    return;
  }

  var btn = byId('inv-add-btn');
  if (btn) btn.disabled = true;

  var payload = {
    product: menuObj.id,
    productName: menuObj.name,
    price: menuObj.price,
    qty: qty,
    note: note,
    dateStr: dateStr
  };

  fetch('/api/inventory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Save failed');
    return res.json();
  })
  .then(function(data) {
    if (data && data.item) {
      inventoryItems = mergeInventoryWithLocal([data.item], inventoryItems);
    } else {
      addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    }
    saveLocalInventory(inventoryItems);
    if (qtyEl) qtyEl.value = '';
    if (noteEl) noteEl.value = '';
    renderInventoryUI();
    renderMenu();
    renderRuqKarMenu();
    showToast('Added ' + qty + ' ' + menuObj.name + ' to stock!');
  })
  .catch(function() {
    addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    if (qtyEl) qtyEl.value = '';
    if (noteEl) noteEl.value = '';
    showToast('Stock saved locally for ' + menuObj.name);
  })
  .finally(function() {
    if (btn) btn.disabled = false;
  });
}

function adjustInventoryStock(productKey, delta) {
  var target = inventoryItems.find(function(i) { return i.productKey === productKey; });
  if (!target) return;
  var nextQty = Math.max(0, Number(target.stockQty || 0) + delta);
  target.stockQty = nextQty;
  target.updatedAt = new Date().toISOString();
  saveLocalInventory(inventoryItems);
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();

  if (target._id && String(target._id).indexOf('local_inv_') !== 0) {
    fetch('/api/inventory/' + target._id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stockQty: nextQty })
    }).catch(function() {});
  }
}

function deleteInventoryStock(productKey, id) {
  if (!confirm('Remove this item from inventory?')) return;
  inventoryItems = inventoryItems.filter(function(i) { return i.productKey !== productKey; });
  saveLocalInventory(inventoryItems);
  renderInventoryUI();
  renderMenu();
  renderRuqKarMenu();
  showToast('Inventory item removed');

  if (id && String(id).indexOf('local_inv_') !== 0) {
    fetch('/api/inventory/' + id, { method: 'DELETE' }).catch(function() {});
  }
}

function openPaymentModal(contextObj) {
  pendingPayContext = contextObj;
  setText('pay-modal-title', contextObj.title || 'Choose Payment Method');
  setText('pay-modal-meta', contextObj.meta || 'Select Online or Cash before saving to ledger');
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
  var normalizedMethod = method === 'ONLINE' ? 'ONLINE' : 'CASH';

  if (ctx.source === 'POS') {
    commitPosToLedger(ctx.items, normalizedMethod);
  } else if (ctx.source === 'RUQ_KAR') {
    commitRuqKarSettlement(ctx.account, ctx.payloadItems, normalizedMethod);
  }
}

function recomputeAccountTotals(acc) {
  var totalAmount = 0;
  var totalQty = 0;
  acc.items = (acc.items || []).filter(function(i) { return Number(i.qty || 0) > 0; }).map(function(i) {
    var price = Number(i.price || 0);
    var qty = Number(i.qty || 0);
    var gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(i.markdown || 0)));
    var sub = Math.max(0, gross - md);
    totalAmount += sub;
    totalQty += qty;
    return Object.assign({}, i, { price: price, qty: qty, markdown: md, subtotal: sub });
  });
  acc.totalAmount = totalAmount;
  acc.totalQty = totalQty;
  return acc;
}

function mergeAccountsWithLocal(serverList, localList) {
  var map = {};
  (localList || []).forEach(function(a) {
    map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a));
  });
  (serverList || []).forEach(function(a) {
    map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a));
  });
  return Object.values(map).sort(function(a, b) {
    return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  });
}

function renderMenuInto(containerId, onSelect) {
  var menuGrid = byId(containerId);
  if (!menuGrid) return;
  menuGrid.innerHTML = '';

  MENU_ITEMS.forEach(function(item) {
    var stockVal = getStockForMenuItem(item);
    var stockBadge = stockVal !== null
      ? ('<span class="item-stock ' + (stockVal <= 0 ? 'out' : (stockVal <= 5 ? 'low' : 'ok')) + '">Stock: ' + stockVal + '</span>')
      : '';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-btn';
    btn.innerHTML = '<span class="item-name">' + item.name + '</span><span class="item-price">₹' + item.price + '</span>' + stockBadge;
    btn.addEventListener('click', function() {
      onSelect(item);
    });
    menuGrid.appendChild(btn);
  });
}

function renderMenu() {
  renderMenuInto('menu-grid', addToCart);
}

function renderRuqKarMenu() {
  renderMenuInto('rk-menu-grid', addItemToSelectedRuqKar);
}

function addToCart(item) {
  if (cart[item.id]) {
    cart[item.id].qty += 1;
  } else {
    cart[item.id] = {
      id: item.id,
      name: item.name,
      price: item.price,
      qty: 1,
      markdown: 0
    };
  }
  renderCart();
}

function updateQty(id, delta) {
  if (!cart[id]) return;
  cart[id].qty += delta;
  if (cart[id].qty <= 0) {
    delete cart[id];
  } else {
    var gross = cart[id].price * cart[id].qty;
    if (cart[id].markdown > gross) {
      cart[id].markdown = gross;
    }
  }
  renderCart();
}

function openMdModal(id) {
  var item = cart[id];
  if (!item) return;
  activeMdItemId = id;

  var gross = item.price * item.qty;
  var curMd = Number(item.markdown || 0);

  setText('md-modal-title', 'Markdown: ' + item.name + ' ₹' + item.price);
  setText('md-modal-meta', 'Gross: ₹' + gross + ' | Current MD: ₹' + curMd + ' | Tap 1–10 to apply');

  var numBtns = document.querySelectorAll('.md-num-btn');
  numBtns.forEach(function(btn) {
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
  if (!id || !cart[id]) {
    closeMdModal();
    return;
  }
  var item = cart[id];
  var gross = item.price * item.qty;
  var num = Math.max(0, Number(val) || 0);
  var clamped = Math.min(gross, num);

  item.markdown = clamped;
  closeMdModal();
  renderCart();
  showToast(clamped > 0 ? ('Markdown ₹' + clamped + ' applied') : 'Markdown cleared');
}

function clearCart() {
  cart = {};
  renderCart();
}

function renderCart() {
  var container = byId('cart-items');
  var saveBtn = byId('save-btn');
  if (!container || !saveBtn) return;

  var keys = Object.keys(cart);
  if (keys.length === 0) {
    container.innerHTML = '<div class="cart-empty">Tap any item to add</div>';
    setText('cart-qty', '0');
    setText('cart-total', '0');
    saveBtn.disabled = true;
    return;
  }

  var totalQty = 0;
  var totalAmount = 0;
  var html = '';

  keys.forEach(function(k) {
    var item = cart[k];
    var gross = item.price * item.qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));
    var sub = Math.max(0, gross - md);
    totalQty += item.qty;
    totalAmount += sub;

    var subText = md > 0
      ? ('Subtotal: ₹' + sub + ' <span class="md-tag">(-₹' + md + ' MD)</span>')
      : ('Subtotal: ₹' + sub);

    html += '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + item.name + ' ₹' + item.price + '</span>' +
        '<span class="cart-row-sub">' + subText + '</span>' +
      '</div>' +
      '<button type="button" class="md-btn ' + (md > 0 ? 'has-md' : '') + '" data-action="md" data-id="' + item.id + '" title="Manual Markdown">' +
        (md > 0 ? ('MD -₹' + md) : 'MD') +
      '</button>' +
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

  var totalAmt = 0;
  var totalQty = 0;
  var items = keys.map(function(k) {
    var it = cart[k];
    var sub = getItemSubtotal(it);
    totalAmt += sub;
    totalQty += Number(it.qty || 0);
    return {
      id: it.id,
      name: it.name,
      price: it.price,
      qty: it.qty,
      markdown: Number(it.markdown || 0),
      subtotal: sub
    };
  });

  openPaymentModal({
    source: 'POS',
    items: items,
    title: 'POS Bill: ₹' + totalAmt + ' (' + totalQty + ' items)',
    meta: 'Choose Online or Cash method before saving to Ledger'
  });
}

function commitPosToLedger(items, paymentMethod) {
  var saveBtn = byId('save-btn');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
  }

  fetch('/api/ledger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items, paymentMethod: paymentMethod })
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Server save failed');
    return res.json();
  })
  .then(function() {
    deductInventoryLocally(items);
    clearCart();
    showToast('Saved (' + paymentMethod + ') to Ledger!');
  })
  .catch(function() {
    saveLocalEntry(items, paymentMethod);
    deductInventoryLocally(items);
    clearCart();
    showToast('Saved locally (' + paymentMethod + ')');
  })
  .finally(function() {
    if (saveBtn) {
      saveBtn.textContent = 'Save to Ledger';
      saveBtn.disabled = Object.keys(cart).length === 0;
    }
  });
}

function getSelectedRuqKarAccount() {
  if (!selectedRuqKarId) return null;
  return ruqKarAccounts.find(function(a) { return String(a._id) === String(selectedRuqKarId); }) || null;
}

function renderRuqKarUI() {
  var openAccounts = ruqKarAccounts.filter(function(a) { return a.status === 'OPEN'; });
  if (!selectedRuqKarId && openAccounts.length > 0) {
    selectedRuqKarId = openAccounts[0]._id;
  }

  var totalPendingAmount = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalAmount || 0); }, 0);
  var totalPendingQty = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalQty || 0); }, 0);

  setText('rk-stat-customers', String(openAccounts.length));
  setText('rk-stat-qty', String(totalPendingQty));
  setText('rk-stat-due', '₹' + totalPendingAmount);

  var chipsEl = byId('rk-customer-chips');
  if (chipsEl) {
    if (openAccounts.length === 0) {
      chipsEl.innerHTML = '<div class="cart-empty" style="padding:10px 0;">No open Ruq_Kar accounts yet. Add Balaji or any customer above.</div>';
    } else {
      chipsEl.innerHTML = openAccounts.map(function(acc) {
        var isSelected = String(acc._id) === String(selectedRuqKarId);
        return '<button type="button" class="rk-chip ' + (isSelected ? 'selected' : '') + '" data-rk-id="' + acc._id + '">' +
          '<span>' + acc.customerName + '</span>' +
          '<span class="rk-chip-amt">₹' + Number(acc.totalAmount || 0) + '</span>' +
        '</button>';
      }).join('');
    }
  }

  var activeAcc = getSelectedRuqKarAccount();
  var itemsEl = byId('rk-active-items');
  var settleBtn = byId('rk-settle-btn');
  var deleteAccBtn = byId('rk-delete-acc-btn');

  if (!activeAcc) {
    setText('rk-active-title', 'Select or Add Customer (e.g., Balaji)');
    if (itemsEl) itemsEl.innerHTML = '<div class="cart-empty">No customer selected</div>';
    setText('rk-active-qty', '0');
    setText('rk-active-total', '0');
    if (settleBtn) settleBtn.disabled = true;
    if (deleteAccBtn) deleteAccBtn.disabled = true;
    return;
  }

  setText('rk-active-title', activeAcc.customerName + (activeAcc.phone ? (' (' + activeAcc.phone + ')') : ''));
  if (deleteAccBtn) deleteAccBtn.disabled = false;

  if (!activeAcc.items || activeAcc.items.length === 0) {
    if (itemsEl) itemsEl.innerHTML = '<div class="cart-empty">Tap menu items to add to ' + activeAcc.customerName + '\\'s Ruq_Kar</div>';
    setText('rk-active-qty', '0');
    setText('rk-active-total', '0');
    if (settleBtn) settleBtn.disabled = true;
    return;
  }

  var html = activeAcc.items.map(function(it, idx) {
    var subText = Number(it.markdown || 0) > 0
      ? ('Subtotal: ₹' + it.subtotal + ' <span class="md-tag">(-₹' + it.markdown + ' MD)</span>')
      : ('Subtotal: ₹' + it.subtotal);

    return '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + it.name + ' ₹' + it.price + '</span>' +
        '<span class="cart-row-sub">' + subText + '</span>' +
      '</div>' +
      '<div class="qty-controls">' +
        '<button type="button" class="qty-btn" data-rk-action="dec" data-idx="' + idx + '">-</button>' +
        '<span class="qty-val">' + it.qty + '</span>' +
        '<button type="button" class="qty-btn" data-rk-action="inc" data-idx="' + idx + '">+</button>' +
      '</div>' +
    '</div>';
  }).join('');

  if (itemsEl) itemsEl.innerHTML = html;
  setText('rk-active-qty', String(activeAcc.totalQty || 0));
  setText('rk-active-total', String(activeAcc.totalAmount || 0));
  if (settleBtn) settleBtn.disabled = Number(activeAcc.totalQty || 0) <= 0;
}

function loadRuqKarAccounts() {
  var localList = getLocalRuqKar();
  ruqKarAccounts = mergeAccountsWithLocal([], localList);
  renderRuqKarUI();

  fetch('/api/ruq-kar?status=OPEN')
    .then(function(res) {
      if (!res.ok) throw new Error('Fetch failed');
      return res.json();
    })
    .then(function(data) {
      var serverOpen = data.accounts || [];
      var localOpen = localList.filter(function(a) { return a.status === 'OPEN'; });
      ruqKarAccounts = mergeAccountsWithLocal(serverOpen, localOpen);
      saveLocalRuqKar(ruqKarAccounts);
      renderRuqKarUI();
    })
    .catch(function() {
      ruqKarAccounts = mergeAccountsWithLocal([], localList.filter(function(a) { return a.status === 'OPEN'; }));
      renderRuqKarUI();
    });
}

function createOrSelectRuqKarCustomer(e) {
  e.preventDefault();
  var nameInput = byId('rk-customer-name');
  var phoneInput = byId('rk-customer-phone');
  var customerName = nameInput ? nameInput.value.trim() : '';
  var phone = phoneInput ? phoneInput.value.trim() : '';

  if (!customerName) {
    showToast('Enter customer name (e.g., Balaji)');
    return;
  }

  var btn = byId('rk-create-btn');
  if (btn) btn.disabled = true;

  fetch('/api/ruq-kar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: customerName, phone: phone })
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Create failed');
    return res.json();
  })
  .then(function(data) {
    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';
    if (data.account && data.account._id) {
      selectedRuqKarId = data.account._id;
    }
    showToast('Ruq_Kar ready for ' + customerName);
    loadRuqKarAccounts();
  })
  .catch(function() {
    var existing = ruqKarAccounts.find(function(a) {
      return a.status === 'OPEN' && a.customerName.toLowerCase() === customerName.toLowerCase();
    });
    if (existing) {
      if (phone) existing.phone = phone;
      existing.updatedAt = new Date().toISOString();
      selectedRuqKarId = existing._id;
    } else {
      var newAcc = {
        _id: 'local_rk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        customerName: customerName,
        phone: phone,
        status: 'OPEN',
        items: [],
        totalAmount: 0,
        totalQty: 0,
        dateStr: getTodayIST(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      ruqKarAccounts.unshift(newAcc);
      selectedRuqKarId = newAcc._id;
    }
    saveLocalRuqKar(ruqKarAccounts);
    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';
    renderRuqKarUI();
    showToast('Ruq_Kar saved locally for ' + customerName);
  })
  .finally(function() {
    if (btn) btn.disabled = false;
  });
}

function addItemToSelectedRuqKar(item) {
  var acc = getSelectedRuqKarAccount();
  if (!acc) {
    showToast('Select or add a customer first (e.g., Balaji)');
    return;
  }

  var updatedItems = (acc.items || []).map(function(i) { return Object.assign({}, i); });
  var existing = updatedItems.find(function(i) {
    return (i.itemId && i.itemId === item.id) || (i.name === item.name && Number(i.price) === Number(item.price));
  });

  if (existing) {
    existing.qty += 1;
    existing.subtotal = Math.max(0, (existing.price * existing.qty) - Number(existing.markdown || 0));
  } else {
    updatedItems.push({
      itemId: item.id,
      name: item.name,
      price: item.price,
      qty: 1,
      markdown: 0,
      subtotal: item.price
    });
  }

  acc.items = updatedItems;
  acc.updatedAt = new Date().toISOString();
  recomputeAccountTotals(acc);
  saveLocalRuqKar(ruqKarAccounts);
  renderRuqKarUI();
  showToast('Added ' + item.name + ' to ' + acc.customerName);

  if (String(acc._id).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ itemId: item.id, name: item.name, price: item.price, qty: 1, markdown: 0 }]
      })
    })
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (data && data.account) {
        ruqKarAccounts = mergeAccountsWithLocal([data.account], ruqKarAccounts);
        saveLocalRuqKar(ruqKarAccounts);
        renderRuqKarUI();
      }
    })
    .catch(function() {});
  }
}

function adjustRuqKarItemQty(idx, delta) {
  var acc = getSelectedRuqKarAccount();
  if (!acc || !acc.items || !acc.items[idx]) return;

  var target = acc.items[idx];
  target.qty += delta;
  if (target.qty <= 0) {
    acc.items.splice(idx, 1);
  } else {
    var gross = target.price * target.qty;
    if (target.markdown > gross) target.markdown = gross;
    target.subtotal = Math.max(0, gross - target.markdown);
  }

  acc.updatedAt = new Date().toISOString();
  recomputeAccountTotals(acc);
  saveLocalRuqKar(ruqKarAccounts);
  renderRuqKarUI();

  if (String(acc._id).indexOf('local_rk_') !== 0) {
    fetch('/api/ruq-kar/' + acc._id + '/items', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: acc.items })
    })
    .then(function(res) { return res.ok ? res.json() : null; })
    .then(function(data) {
      if (data && data.account) {
        ruqKarAccounts = mergeAccountsWithLocal([data.account], ruqKarAccounts);
        saveLocalRuqKar(ruqKarAccounts);
        renderRuqKarUI();
      }
    })
    .catch(function() {});
  }
}

function settleSelectedRuqKarToLedger() {
  var acc = getSelectedRuqKarAccount();
  if (!acc) return;
  recomputeAccountTotals(acc);
  if (!acc.items || acc.items.length === 0 || acc.totalQty <= 0) {
    showToast('No items to settle');
    return;
  }

  var payloadItems = acc.items.map(function(i) {
    return {
      id: i.itemId || '',
      name: i.name,
      price: i.price,
      qty: i.qty,
      markdown: Number(i.markdown || 0),
      subtotal: Number(i.subtotal || 0)
    };
  });

  openPaymentModal({
    source: 'RUQ_KAR',
    account: acc,
    payloadItems: payloadItems,
    title: 'Settle ' + acc.customerName + ': ₹' + acc.totalAmount,
    meta: 'Choose Online or Cash method before saving to Ledger'
  });
}

function commitRuqKarSettlement(acc, payloadItems, paymentMethod) {
  var settleBtn = byId('rk-settle-btn');
  if (settleBtn) {
    settleBtn.disabled = true;
    settleBtn.textContent = 'Settling...';
  }

  var isLocalAcc = String(acc._id).indexOf('local_rk_') === 0;

  function finishSettle() {
    deductInventoryLocally(payloadItems);
    ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(acc._id); });
    saveLocalRuqKar(ruqKarAccounts);
    selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;
    renderRuqKarUI();
    if (settleBtn) {
      settleBtn.textContent = 'Settle to Ledger';
      settleBtn.disabled = false;
    }
  }

  if (!isLocalAcc) {
    fetch('/api/ruq-kar/' + acc._id + '/settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentMethod: paymentMethod })
    })
    .then(function(res) {
      if (!res.ok) throw new Error('Settle failed');
      return res.json();
    })
    .then(function() {
      finishSettle();
      showToast('Settled ' + acc.customerName + ' (' + paymentMethod + ')!');
    })
    .catch(function() {
      fetch('/api/ledger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payloadItems, paymentMethod: paymentMethod })
      }).catch(function() {
        saveLocalEntry(payloadItems, paymentMethod);
      });
      finishSettle();
      showToast('Added to Ledger (' + paymentMethod + ')!');
    });
  } else {
    fetch('/api/ledger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: payloadItems, paymentMethod: paymentMethod })
    })
    .then(function(res) {
      if (!res.ok) throw new Error('Ledger save failed');
      return res.json();
    })
    .then(function() {
      finishSettle();
      showToast('Settled ' + acc.customerName + ' (' + paymentMethod + ')!');
    })
    .catch(function() {
      saveLocalEntry(payloadItems, paymentMethod);
      finishSettle();
      showToast('Added to local Ledger (' + paymentMethod + ')!');
    });
  }
}

function deleteSelectedRuqKarAccount() {
  var acc = getSelectedRuqKarAccount();
  if (!acc) return;
  if (!confirm('Remove ' + acc.customerName + '\\'s Ruq_Kar tab without adding to Ledger?')) return;

  var targetId = acc._id;
  ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(targetId); });
  saveLocalRuqKar(ruqKarAccounts);
  selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;
  renderRuqKarUI();
  showToast('Removed ' + acc.customerName);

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
    var btn = byId(map[key].btn);
    var view = byId(map[key].view);
    if (btn) btn.classList.remove('active');
    if (view) view.classList.remove('active');
  });

  var active = map[tab] || map['pos'];
  var activeBtn = byId(active.btn);
  var activeView = byId(active.view);
  if (activeBtn) activeBtn.classList.add('active');
  if (activeView) activeView.classList.add('active');

  if (tab === 'pos') {
    renderMenu();
  } else if (tab === 'inventory') {
    loadInventory();
  } else if (tab === 'ruq-kar') {
    loadRuqKarAccounts();
  } else if (tab === 'tally') {
    loadTallySection();
  } else if (tab === 'ledger') {
    loadLedger();
  }
}

function getTallyDate() {
  var el = byId('tally-date');
  return (el && el.value) ? el.value : getTodayIST();
}

function recalculateTallyUI() {
  var openingCash = parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0;
  var cashCounted = parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0;
  var upiReceived = parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0;
  var expEl = byId('tally-expected-sales');
  var expectedSales = parseFloat(expEl && expEl.getAttribute('data-val')) || 0;
  var persEl = byId('tally-personal-exp-total');
  var operEl = byId('tally-operational-exp-total');
  var personalExp = parseFloat(persEl && persEl.getAttribute('data-val')) || 0;
  var operationalExp = parseFloat(operEl && operEl.getAttribute('data-val')) || 0;

  var totalExpenses = personalExp + operationalExp;
  var netCashCollection = cashCounted - openingCash;
  var totalCollected = netCashCollection + upiReceived;
  var netAfterExpenses = totalCollected - totalExpenses;
  var diff = netAfterExpenses - expectedSales;

  setText('tally-net-cash', '₹' + netCashCollection.toFixed(2));
  setText('tally-total-collected', '₹' + totalCollected.toFixed(2));
  setText('tally-net-after-exp', '₹' + netAfterExpenses.toFixed(2));

  var diffEl = byId('tally-difference');
  if (diffEl) {
    var sign = diff > 0 ? '+' : '';
    diffEl.textContent = sign + '₹' + diff.toFixed(2);
    if (Math.abs(diff) < 0.01) {
      diffEl.style.color = '#10b981';
    } else if (diff > 0) {
      diffEl.style.color = '#38bdf8';
    } else {
      diffEl.style.color = '#ef4444';
    }
  }
}

function renderExpenseLists(expenses) {
  var persList = (expenses || []).filter(function(e) { return e.expenseType === 'PERSONAL'; });
  var operList = (expenses || []).filter(function(e) { return e.expenseType === 'OPERATIONAL'; });

  var persSum = persList.reduce(function(acc, e) { return acc + Number(e.amount || 0); }, 0);
  var operSum = operList.reduce(function(acc, e) { return acc + Number(e.amount || 0); }, 0);

  var persEl = byId('tally-personal-exp-total');
  if (persEl) {
    persEl.setAttribute('data-val', String(persSum));
    persEl.textContent = '₹' + persSum.toFixed(2);
  }

  var operEl = byId('tally-operational-exp-total');
  if (operEl) {
    operEl.setAttribute('data-val', String(operSum));
    operEl.textContent = '₹' + operSum.toFixed(2);
  }

  var persBody = byId('personal-expense-body');
  if (persBody) {
    if (persList.length === 0) {
      persBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:14px;">No personal expenses for this date.</td></tr>';
    } else {
      persBody.innerHTML = persList.map(function(e) {
        return '<tr>' +
          '<td><strong>' + e.title + '</strong></td>' +
          '<td><span class="pill">' + (e.payMode || 'CASH') + '</span></td>' +
          '<td style="color:#94a3b8;">' + (e.note || '-') + '</td>' +
          '<td style="color:#f87171;font-weight:700;">₹' + Number(e.amount || 0).toFixed(2) + '</td>' +
          '<td><button type="button" class="del-btn" data-exp-id="' + e._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    }
  }

  var operBody = byId('operational-expense-body');
  if (operBody) {
    if (operList.length === 0) {
      operBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:14px;">No operational expenses for this date.</td></tr>';
    } else {
      operBody.innerHTML = operList.map(function(e) {
        return '<tr>' +
          '<td><strong>' + e.title + '</strong></td>' +
          '<td><span class="pill">' + (e.payMode || 'CASH') + '</span></td>' +
          '<td style="color:#94a3b8;">' + (e.note || '-') + '</td>' +
          '<td style="color:#fb923c;font-weight:700;">₹' + Number(e.amount || 0).toFixed(2) + '</td>' +
          '<td><button type="button" class="del-btn" data-exp-id="' + e._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    }
  }

  recalculateTallyUI();
}

function loadTallyExpenses() {
  var dateStr = getTallyDate();
  var localExps = getLocalExpenses().filter(function(e) { return e.dateStr === dateStr; });
  renderExpenseLists(localExps);

  fetch('/api/expenses?date=' + encodeURIComponent(dateStr))
    .then(function(res) { return res.ok ? res.json() : { expenses: [] }; })
    .then(function(data) {
      var serverExps = data.expenses || [];
      var combined = serverExps.concat(localExps);
      renderExpenseLists(combined);
    })
    .catch(function() {
      renderExpenseLists(localExps);
    });
}

function addExpenseEntry(expenseType, titleInputId, amtInputId, modeSelectId, noteInputId, btnId) {
  var titleEl = byId(titleInputId);
  var amtEl = byId(amtInputId);
  var modeEl = byId(modeSelectId);
  var noteEl = byId(noteInputId);
  var btnEl = byId(btnId);

  var title = titleEl ? titleEl.value.trim() : '';
  var amount = amtEl ? parseFloat(amtEl.value) : NaN;
  var payMode = modeEl ? modeEl.value : 'CASH';
  var note = noteEl ? noteEl.value.trim() : '';
  var dateStr = getTallyDate();

  if (!title || isNaN(amount) || amount <= 0) {
    showToast('Enter description & valid amount');
    return;
  }

  if (btnEl) btnEl.disabled = true;

  var payload = {
    expenseType: expenseType,
    title: title,
    amount: amount,
    payMode: payMode,
    note: note,
    dateStr: dateStr
  };

  fetch('/api/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Expense save failed');
    return res.json();
  })
  .then(function() {
    if (titleEl) titleEl.value = '';
    if (amtEl) amtEl.value = '';
    if (noteEl) noteEl.value = '';
    showToast((expenseType === 'PERSONAL' ? 'Personal' : 'Operational') + ' expense saved & deducted from Profit!');
    loadTallyExpenses();
  })
  .catch(function() {
    saveLocalExpense(payload);
    if (titleEl) titleEl.value = '';
    if (amtEl) amtEl.value = '';
    if (noteEl) noteEl.value = '';
    showToast('Saved expense locally & deducted from Profit');
    loadTallyExpenses();
  })
  .finally(function() {
    if (btnEl) btnEl.disabled = false;
  });
}

function loadTallySection() {
  var dateStr = getTallyDate();
  var localEntries = getLocalEntries().filter(function(e) { return e.dateStr === dateStr; });
  var localSalesSum = localEntries.reduce(function(acc, e) { return acc + Number(e.totalAmount || 0); }, 0);

  fetch('/api/ledger?date=' + encodeURIComponent(dateStr))
    .then(function(res) { return res.ok ? res.json() : { entries: [] }; })
    .then(function(data) {
      var serverEntries = data.entries || [];
      var serverSalesSum = serverEntries.reduce(function(acc, e) { return acc + Number(e.totalAmount || 0); }, 0);
      var totalSales = serverSalesSum + localSalesSum;
      var expEl = byId('tally-expected-sales');
      if (expEl) {
        expEl.setAttribute('data-val', String(totalSales));
        expEl.textContent = '₹' + totalSales.toFixed(2);
      }
      recalculateTallyUI();
    })
    .catch(function() {
      var expEl = byId('tally-expected-sales');
      if (expEl) {
        expEl.setAttribute('data-val', String(localSalesSum));
        expEl.textContent = '₹' + localSalesSum.toFixed(2);
      }
      recalculateTallyUI();
    });

  var localMap = getLocalTallyMap();
  var fallbackTally = localMap[dateStr] || null;

  fetch('/api/tally?date=' + encodeURIComponent(dateStr))
    .then(function(res) { return res.ok ? res.json() : { tally: null }; })
    .then(function(data) {
      var t = data.tally || fallbackTally;
      if (byId('tally-opening-cash')) byId('tally-opening-cash').value = t ? (t.openingCash || 0) : '';
      if (byId('tally-cash-counted')) byId('tally-cash-counted').value = t ? (t.cashCounted || 0) : '';
      if (byId('tally-upi-received')) byId('tally-upi-received').value = t ? (t.upiReceived || 0) : '';
      if (byId('tally-note')) byId('tally-note').value = t ? (t.note || '') : '';
      loadTallyExpenses();
    })
    .catch(function() {
      if (byId('tally-opening-cash')) byId('tally-opening-cash').value = fallbackTally ? (fallbackTally.openingCash || 0) : '';
      if (byId('tally-cash-counted')) byId('tally-cash-counted').value = fallbackTally ? (fallbackTally.cashCounted || 0) : '';
      if (byId('tally-upi-received')) byId('tally-upi-received').value = fallbackTally ? (fallbackTally.upiReceived || 0) : '';
      if (byId('tally-note')) byId('tally-note').value = fallbackTally ? (fallbackTally.note || '') : '';
      loadTallyExpenses();
    });
}

function saveTallySection(e) {
  e.preventDefault();
  var dateStr = getTallyDate();
  var payload = {
    dateStr: dateStr,
    openingCash: parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0,
    cashCounted: parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0,
    upiReceived: parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0,
    note: byId('tally-note') ? byId('tally-note').value.trim() : ''
  };

  var btn = byId('tally-save-btn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving...';
  }

  fetch('/api/tally', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Tally save failed');
    return res.json();
  })
  .then(function() {
    saveLocalTally(dateStr, payload);
    showToast('Cash/UPI Tally saved!');
    recalculateTallyUI();
  })
  .catch(function() {
    saveLocalTally(dateStr, payload);
    showToast('Saved Tally locally');
    recalculateTallyUI();
  })
  .finally(function() {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Save Tally';
    }
  });
}

function resetFilters() {
  if (byId('filter-date')) byId('filter-date').value = '';
  if (byId('filter-from-time')) byId('filter-from-time').value = '';
  if (byId('filter-to-time')) byId('filter-to-time').value = '';
  loadLedger();
}

function renderLedgerRows(entries) {
  var totalRevenue = 0;
  var totalQty = 0;
  var tbody = byId('ledger-body');

  if (tbody) {
    if (!entries || entries.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">No entries found for this period.</td></tr>';
    } else {
      tbody.innerHTML = entries.map(function(entry) {
        totalRevenue += Number(entry.totalAmount || 0);
        totalQty += Number(entry.totalQty || 0);
        var pm = (entry.paymentMethod || 'CASH').toUpperCase();
        var pmBadge = pm === 'ONLINE'
          ? '<span class="pay-badge online">ONLINE</span>'
          : '<span class="pay-badge cash">CASH</span>';

        var timeStr = new Date(entry.createdAt).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });

        var pills = (entry.items || []).map(function(i) {
          var md = Number(i.markdown || 0);
          var mdBadge = md > 0 ? (' <strong style="color:#fbbf24;">(-₹' + md + ' MD)</strong>') : '';
          return '<span class="pill">' + i.name + ' ₹' + i.price + ' × ' + i.qty + mdBadge + ' = ₹' + i.subtotal + '</span>';
        }).join('');

        return '<tr>' +
          '<td style="white-space:nowrap;">' + timeStr + '</td>' +
          '<td>' + pmBadge + '</td>' +
          '<td><div class="item-pills">' + pills + '</div></td>' +
          '<td><strong>' + entry.totalQty + '</strong></td>' +
          '<td style="color:#f59e0b;font-weight:700;">₹' + entry.totalAmount + '</td>' +
          '<td><button type="button" class="del-btn" data-id="' + entry._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    }
  }

  var billCount = entries ? entries.length : 0;
  var abv = billCount > 0 ? (totalRevenue / billCount).toFixed(2) : '0.00';
  var upt = billCount > 0 ? (totalQty / billCount).toFixed(2) : '0.00';

  setText('stat-entries', String(billCount));
  setText('stat-qty', String(totalQty));
  setText('stat-revenue', String(totalRevenue));
  setText('stat-abv', String(abv));
  setText('stat-upt', String(upt));
}

function applyGrowthStat(elId, obj) {
  var el = byId(elId);
  if (!el || !obj) return;
  el.textContent = obj.label;
  if (obj.status === 'Up') el.style.color = '#10b981';
  else if (obj.status === 'Down') el.style.color = '#ef4444';
  else el.style.color = '#94a3b8';
}

function applyProfitStat(elId, netProfit) {
  var el = byId(elId);
  if (!el) return;
  var val = Math.round(Number(netProfit || 0) * 100) / 100;
  var sign = val > 0 ? '+' : '';
  el.textContent = sign + '₹' + val;
  if (val > 0) el.style.color = '#10b981';
  else if (val < 0) el.style.color = '#ef4444';
  else el.style.color = '#94a3b8';
}

function loadGrowthAndProfit(combinedSales) {
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';
  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';
  var anchorDate = dateVal || getTodayIST();
  var monSunWeek = getMonSunWeekRangeClient(anchorDate);

  var localExpsAll = getLocalExpenses();
  var filteredLocalExps = localExpsAll.filter(function(ex) {
    if (dateVal && ex.dateStr !== dateVal) return false;
    return true;
  });

  fetch('/api/ledger/growth' + buildFilterQuery())
    .then(function(res) {
      if (!res.ok) throw new Error('Growth fetch failed');
      return res.json();
    })
    .then(function(data) {
      applyGrowthStat('stat-growth-sdlw', data.sameDayLastWeek);
      applyGrowthStat('stat-growth-lw', data.lastWeek);
      applyGrowthStat('stat-growth-lm', data.lastMonth);

      var localSales = getLocalEntries().filter(function(e) {
        var hhmm = getISTTimeHHMM(e.createdAt);
        if (fromTime && hhmm < fromTime) return false;
        if (toTime && hhmm > toTime) return false;
        return true;
      });
      var localPur = getLocalPurchases();
      var curM = shiftDateStrClient(anchorDate, -29);

      var addLocalSalesD = 0, addLocalSalesW = 0, addLocalSalesM = 0;
      localSales.forEach(function(e) {
        var d = e.dateStr;
        var a = Number(e.totalAmount || 0);
        if (d === anchorDate) addLocalSalesD += a;
        if (d >= monSunWeek.start && d <= monSunWeek.end) addLocalSalesW += a;
        if (d >= curM && d <= anchorDate) addLocalSalesM += a;
      });

      var addLocalPurD = 0, addLocalPurW = 0, addLocalPurM = 0;
      localPur.forEach(function(p) {
        var d = p.dateStr;
        var a = Number(p.amount || 0);
        if (d === anchorDate) addLocalPurD += a;
        if (d >= monSunWeek.start && d <= monSunWeek.end) addLocalPurW += a;
        if (d >= curM && d <= anchorDate) addLocalPurM += a;
      });

      var addLocalPersD = 0, addLocalOperD = 0;
      var addLocalPersW = 0, addLocalOperW = 0;
      var addLocalPersM = 0, addLocalOperM = 0;

      localExpsAll.forEach(function(ex) {
        var d = ex.dateStr;
        var a = Number(ex.amount || 0);
        var isPers = String(ex.expenseType || '').toUpperCase() === 'PERSONAL';
        if (d === anchorDate) {
          if (isPers) addLocalPersD += a;
          else addLocalOperD += a;
        }
        if (d >= monSunWeek.start && d <= monSunWeek.end) {
          if (isPers) addLocalPersW += a;
          else addLocalOperW += a;
        }
        if (d >= curM && d <= anchorDate) {
          if (isPers) addLocalPersM += a;
          else addLocalOperM += a;
        }
      });

      var serverPersD = (data.profit && data.profit.daily && data.profit.daily.personalExpenses) || 0;
      var serverOperD = (data.profit && data.profit.daily && data.profit.daily.operationalExpenses) || 0;

      var dProfit = ((data.profit && data.profit.daily && data.profit.daily.netProfit) || 0) + addLocalSalesD - addLocalPurD - (addLocalPersD + addLocalOperD);
      var wProfit = ((data.profit && data.profit.weekly && data.profit.weekly.netProfit) || 0) + addLocalSalesW - addLocalPurW - (addLocalPersW + addLocalOperW);
      var mProfit = ((data.profit && data.profit.monthly && data.profit.monthly.netProfit) || 0) + addLocalSalesM - addLocalPurM - (addLocalPersM + addLocalOperM);

      if (dateVal) {
        setText('stat-ledger-pers-exp', String(Math.round((serverPersD + addLocalPersD) * 100) / 100));
        setText('stat-ledger-oper-exp', String(Math.round((serverOperD + addLocalOperD) * 100) / 100));
      } else {
        var serverPersM = (data.profit && data.profit.monthly && data.profit.monthly.personalExpenses) || 0;
        var serverOperM = (data.profit && data.profit.monthly && data.profit.monthly.operationalExpenses) || 0;
        setText('stat-ledger-pers-exp', String(Math.round((serverPersM + addLocalPersM) * 100) / 100));
        setText('stat-ledger-oper-exp', String(Math.round((serverOperM + addLocalOperM) * 100) / 100));
      }

      applyProfitStat('stat-profit-daily', dProfit);
      applyProfitStat('stat-profit-weekly', wProfit);
      applyProfitStat('stat-profit-monthly', mProfit);
    })
    .catch(function() {
      var salesList = combinedSales || getLocalEntries();
      var purList = getLocalPurchases();
      var sdlwDate = shiftDateStrClient(anchorDate, -7);
      var prevWS = shiftDateStrClient(monSunWeek.start, -7);
      var prevWE = shiftDateStrClient(monSunWeek.end, -7);
      var curM = shiftDateStrClient(anchorDate, -29);
      var prevMS = shiftDateStrClient(anchorDate, -59);
      var prevME = shiftDateStrClient(anchorDate, -30);

      var cD = 0, pD = 0, cW = 0, pW = 0, cM = 0, pM = 0;
      salesList.forEach(function(e) {
        var hhmm = getISTTimeHHMM(e.createdAt);
        if (fromTime && hhmm < fromTime) return;
        if (toTime && hhmm > toTime) return;
        var d = e.dateStr;
        var a = Number(e.totalAmount || 0);
        if (d === anchorDate) cD += a;
        if (d === sdlwDate) pD += a;
        if (d >= monSunWeek.start && d <= monSunWeek.end) cW += a;
        if (d >= prevWS && d <= prevWE) pW += a;
        if (d >= curM && d <= anchorDate) cM += a;
        if (d >= prevMS && d <= prevME) pM += a;
      });

      var purD = 0, purW = 0, purM = 0;
      purList.forEach(function(p) {
        var d = p.dateStr;
        var a = Number(p.amount || 0);
        if (d === anchorDate) purD += a;
        if (d >= monSunWeek.start && d <= monSunWeek.end) purW += a;
        if (d >= curM && d <= anchorDate) purM += a;
      });

      var expPersD = 0, expOperD = 0, expW = 0, expM = 0;
      localExpsAll.forEach(function(ex) {
        var d = ex.dateStr;
        var a = Number(ex.amount || 0);
        var isPers = String(ex.expenseType || '').toUpperCase() === 'PERSONAL';
        if (d === anchorDate) {
          if (isPers) expPersD += a;
          else expOperD += a;
        }
        if (d >= monSunWeek.start && d <= monSunWeek.end) expW += a;
        if (d >= curM && d <= anchorDate) expM += a;
      });

      var totPersDisp = 0, totOperDisp = 0;
      filteredLocalExps.forEach(function(ex) {
        var a = Number(ex.amount || 0);
        if (String(ex.expenseType || '').toUpperCase() === 'PERSONAL') totPersDisp += a;
        else totOperDisp += a;
      });

      setText('stat-ledger-pers-exp', String(Math.round(totPersDisp * 100) / 100));
      setText('stat-ledger-oper-exp', String(Math.round(totOperDisp * 100) / 100));

      applyGrowthStat('stat-growth-sdlw', calcGrowthClient(cD, pD));
      applyGrowthStat('stat-growth-lw', calcGrowthClient(cW, pW));
      applyGrowthStat('stat-growth-lm', calcGrowthClient(cM, pM));
      applyProfitStat('stat-profit-daily', cD - purD - (expPersD + expOperD));
      applyProfitStat('stat-profit-weekly', cW - purW - expW);
      applyProfitStat('stat-profit-monthly', cM - purM - expM);
    });
}

function renderPurchaseRows(purchases) {
  var tbody = byId('purchase-body');
  var totalPur = 0;

  if (tbody) {
    if (!purchases || purchases.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:18px;">No purchases recorded for this period.</td></tr>';
    } else {
      tbody.innerHTML = purchases.map(function(p) {
        var amt = Number(p.amount || 0);
        var qty = Number(p.qty || 1);
        totalPur += amt;
        return '<tr>' +
          '<td style="white-space:nowrap;">' + p.dateStr + '</td>' +
          '<td><strong>' + p.rawName + '</strong></td>' +
          '<td><strong>' + qty + '</strong></td>' +
          '<td style="color:#94a3b8;">' + (p.note || '-') + '</td>' +
          '<td style="color:#f87171;font-weight:700;">₹' + amt + '</td>' +
          '<td><button type="button" class="del-btn" data-pur-id="' + p._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    }
  }

  setText('stat-purchases', String(totalPur));
}

function loadPurchases() {
  var dateVal = byId('filter-date') ? byId('filter-date').value : '';
  var query = dateVal ? ('?date=' + encodeURIComponent(dateVal)) : '';

  var localPur = getLocalPurchases().filter(function(p) {
    if (dateVal && p.dateStr !== dateVal) return false;
    return true;
  });

  fetch('/api/purchases' + query)
    .then(function(res) {
      if (!res.ok) throw new Error('Purchase fetch failed');
      return res.json();
    })
    .then(function(data) {
      var serverPur = data.purchases || [];
      var combined = serverPur.concat(localPur);
      combined.sort(function(a, b) {
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
      renderPurchaseRows(combined);
    })
    .catch(function() {
      renderPurchaseRows(localPur);
    });
}

function addPurchaseEntry(e) {
  e.preventDefault();
  var selectEl = byId('pur-product-select');
  var qtyEl = byId('pur-qty');
  var amtInput = byId('pur-amount');
  var noteInput = byId('pur-note');
  var dateInput = byId('pur-date');

  var selectedId = selectEl ? selectEl.value : '';
  var menuObj = MENU_ITEMS.find(function(m) { return m.id === selectedId; });
  var qty = qtyEl ? parseInt(qtyEl.value, 10) : NaN;
  var amount = amtInput ? parseFloat(amtInput.value) : NaN;
  var note = noteInput ? noteInput.value.trim() : '';
  var dateStr = (dateInput && dateInput.value) || (byId('filter-date') && byId('filter-date').value) || getTodayIST();

  if (!menuObj || isNaN(qty) || qty <= 0 || isNaN(amount) || amount <= 0) {
    showToast('Select product, Qty & valid amount');
    return;
  }

  var btn = byId('pur-add-btn');
  if (btn) btn.disabled = true;

  var payload = {
    product: menuObj.id,
    rawName: menuObj.name,
    price: menuObj.price,
    qty: qty,
    amount: amount,
    note: note,
    dateStr: dateStr
  };

  fetch('/api/purchases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(function(res) {
    if (!res.ok) throw new Error('Save failed');
    return res.json();
  })
  .then(function(data) {
    if (data && data.inventoryItem) {
      inventoryItems = mergeInventoryWithLocal([data.inventoryItem], inventoryItems);
      saveLocalInventory(inventoryItems);
      renderInventoryUI();
      renderMenu();
      renderRuqKarMenu();
    } else {
      addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    }
    if (qtyEl) qtyEl.value = '';
    if (amtInput) amtInput.value = '';
    if (noteInput) noteInput.value = '';
    showToast('Purchase saved & +' + qty + ' ' + menuObj.name + ' added to Inventory!');
    loadLedger();
  })
  .catch(function() {
    saveLocalPurchase(menuObj.name, qty, amount, note, dateStr, menuObj.id);
    addInventoryLocally(menuObj.id, menuObj.name, menuObj.price, qty, note, dateStr);
    if (qtyEl) qtyEl.value = '';
    if (amtInput) amtInput.value = '';
    if (noteInput) noteInput.value = '';
    showToast('Saved purchase locally & added +' + qty + ' to Inventory');
    loadLedger();
  })
  .finally(function() {
    if (btn) btn.disabled = false;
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
  var url = '/api/ledger' + buildFilterQuery();

  var localEntries = getLocalEntries().filter(function(e) {
    if (dateVal && e.dateStr !== dateVal) return false;
    var hhmm = getISTTimeHHMM(e.createdAt);
    if (fromTime && hhmm < fromTime) return false;
    if (toTime && hhmm > toTime) return false;
    return true;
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
      loadGrowthAndProfit(combined);
    })
    .catch(function() {
      renderLedgerRows(localEntries);
      loadGrowthAndProfit(localEntries);
    });

  loadPurchases();
}

function exportExcel() {
  var url = '/api/ledger/export' + buildFilterQuery();
  var btn = byId('export-excel-btn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Exporting...';
  }
  showToast('Preparing Excel...');

  fetch(url)
    .then(function(res) {
      if (!res.ok) {
        return res.json().catch(function() { return {}; }).then(function(err) {
          throw new Error(err.error || ('Export failed (' + res.status + ')'));
        });
      }
      return res.blob();
    })
    .then(function(blob) {
      var dateVal = (byId('filter-date') && byId('filter-date').value) || 'All';
      var downloadUrl = window.URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = downloadUrl;
      a.download = 'Sales_Ledger_' + dateVal + '.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function() {
        window.URL.revokeObjectURL(downloadUrl);
      }, 1000);
      showToast('Excel downloaded!');
    })
    .catch(function(err) {
      showToast(err.message || 'Excel export failed');
    })
    .finally(function() {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Export Excel (.xlsx)';
      }
    });
}

function showToast(msg) {
  var toast = byId('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(function() {
    toast.classList.remove('show');
  }, 2400);
}

function on(id, eventName, handler) {
  var el = byId(id);
  if (el) el.addEventListener(eventName, handler);
}

document.addEventListener('DOMContentLoaded', function() {
  try {
    var today = getTodayIST();
    if (byId('filter-date')) byId('filter-date').value = today;
    if (byId('pur-date')) byId('pur-date').value = today;
    if (byId('tally-date')) byId('tally-date').value = today;
    if (byId('inv-date')) byId('inv-date').value = today;

    populateProductSelects();
    inventoryItems = mergeInventoryWithLocal([], getLocalInventory());
    renderMenu();
    renderRuqKarMenu();
    renderCart();
    renderInventoryUI();

    fetch('/api/inventory')
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(data) {
        if (data && data.inventory) {
          inventoryItems = mergeInventoryWithLocal(data.inventory, getLocalInventory());
          saveLocalInventory(inventoryItems);
          renderMenu();
          renderRuqKarMenu();
          renderInventoryUI();
        }
      })
      .catch(function() {});

    on('tab-pos', 'click', function() { switchTab('pos'); });
    on('tab-inventory', 'click', function() { switchTab('inventory'); });
    on('tab-ruq-kar', 'click', function() { switchTab('ruq-kar'); });
    on('tab-ledger', 'click', function() { switchTab('ledger'); });
    on('tab-tally', 'click', function() { switchTab('tally'); });

    on('pay-online-btn', 'click', function() { executeSaveWithPaymentMethod('ONLINE'); });
    on('pay-cash-btn', 'click', function() { executeSaveWithPaymentMethod('CASH'); });
    on('pay-cancel-btn', 'click', closePaymentModal);
    on('pay-modal-backdrop', 'click', function(e) {
      if (e.target === this) closePaymentModal();
    });

    on('inventory-form', 'submit', addInventoryStock);
    on('inventory-body', 'click', function(e) {
      var adjBtn = e.target.closest('[data-inv-action]');
      if (adjBtn) {
        var k = adjBtn.getAttribute('data-inv-key');
        var d = adjBtn.getAttribute('data-inv-action') === 'inc' ? 1 : -1;
        adjustInventoryStock(k, d);
        return;
      }

      var delBtn = e.target.closest('[data-inv-del-key]');
      if (delBtn) {
        deleteInventoryStock(delBtn.getAttribute('data-inv-del-key'), delBtn.getAttribute('data-inv-id'));
      }
    });

    on('clear-btn', 'click', clearCart);
    on('save-btn', 'click', saveToLedger);
    on('filter-date', 'change', loadLedger);
    on('filter-from-time', 'change', loadLedger);
    on('filter-to-time', 'change', loadLedger);
    on('reset-date-btn', 'click', resetFilters);
    on('export-excel-btn', 'click', exportExcel);
    on('purchase-form', 'submit', addPurchaseEntry);

    on('rk-create-form', 'submit', createOrSelectRuqKarCustomer);
    on('rk-settle-btn', 'click', settleSelectedRuqKarToLedger);
    on('rk-delete-acc-btn', 'click', deleteSelectedRuqKarAccount);

    on('rk-customer-chips', 'click', function(e) {
      var chip = e.target.closest('.rk-chip');
      if (!chip) return;
      selectedRuqKarId = chip.getAttribute('data-rk-id');
      renderRuqKarUI();
    });

    on('rk-active-items', 'click', function(e) {
      var btn = e.target.closest('[data-rk-action]');
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-idx'));
      var delta = btn.getAttribute('data-rk-action') === 'inc' ? 1 : -1;
      adjustRuqKarItemQty(idx, delta);
    });

    on('tally-date', 'change', loadTallySection);
    ['tally-opening-cash', 'tally-cash-counted', 'tally-upi-received'].forEach(function(id) {
      on(id, 'input', recalculateTallyUI);
    });
    on('tally-form', 'submit', saveTallySection);

    on('personal-expense-form', 'submit', function(e) {
      e.preventDefault();
      addExpenseEntry('PERSONAL', 'pers-exp-title', 'pers-exp-amount', 'pers-exp-mode', 'pers-exp-note', 'pers-exp-btn');
    });

    on('operational-expense-form', 'submit', function(e) {
      e.preventDefault();
      addExpenseEntry('OPERATIONAL', 'oper-exp-title', 'oper-exp-amount', 'oper-exp-mode', 'oper-exp-note', 'oper-exp-btn');
    });

    function handleExpenseDelete(e) {
      var btn = e.target.closest('[data-exp-id]');
      if (!btn) return;
      var id = btn.getAttribute('data-exp-id');
      if (!id || !confirm('Delete this expense entry?')) return;

      if (String(id).indexOf('local_exp_') === 0) {
        deleteLocalExpense(id);
        loadTallyExpenses();
        return;
      }

      fetch('/api/expenses/' + id, { method: 'DELETE' }).then(function() {
        loadTallyExpenses();
      });
    }

    on('personal-expense-body', 'click', handleExpenseDelete);
    on('operational-expense-body', 'click', handleExpenseDelete);

    document.querySelectorAll('.md-num-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        if (btn.disabled) return;
        applyMarkdownValue(Number(btn.getAttribute('data-val')));
      });
    });

    on('md-clear-btn', 'click', function() { applyMarkdownValue(0); });
    on('md-close-btn', 'click', closeMdModal);
    on('md-modal-backdrop', 'click', function(e) {
      if (e.target === this) closeMdModal();
    });

    on('cart-items', 'click', function(e) {
      var mdBtn = e.target.closest('.md-btn');
      if (mdBtn) {
        openMdModal(mdBtn.getAttribute('data-id'));
        return;
      }

      var btn = e.target.closest('.qty-btn');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      var delta = btn.getAttribute('data-action') === 'inc' ? 1 : -1;
      updateQty(id, delta);
    });

    on('ledger-body', 'click', function(e) {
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

    on('purchase-body', 'click', function(e) {
      var btn = e.target.closest('.del-btn');
      if (!btn) return;
      var id = btn.getAttribute('data-pur-id');
      if (!id || !confirm('Delete this purchase entry?')) return;

      if (String(id).indexOf('local_pur_') === 0) {
        deleteLocalPurchase(id);
        loadLedger();
        return;
      }

      fetch('/api/purchases/' + id, { method: 'DELETE' }).then(function() {
        loadLedger();
      });
    });
  } catch (err) {
    console.error('UI init error:', err);
  }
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
      gap: 10px;
      flex-wrap: wrap;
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
      flex-wrap: wrap;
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

    .pay-choice-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }

    .pay-online-btn {
      padding: 14px;
      border-radius: 10px;
      border: none;
      background: #38bdf8;
      color: #000;
      font-weight: 800;
      font-size: 0.98rem;
      cursor: pointer;
    }

    .pay-cash-btn {
      padding: 14px;
      border-radius: 10px;
      border: none;
      background: var(--success);
      color: #000;
      font-weight: 800;
      font-size: 0.98rem;
      cursor: pointer;
    }

    .pay-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.03em;
    }

    .pay-badge.online {
      background: rgba(56, 189, 248, 0.18);
      color: #38bdf8;
      border: 1px solid rgba(56, 189, 248, 0.45);
    }

    .pay-badge.cash {
      background: rgba(16, 185, 129, 0.18);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.45);
    }

    .exp-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-top: 18px;
    }

    @media (max-width: 820px) {
      .exp-grid {
        grid-template-columns: 1fr;
      }
    }

    .exp-box {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
    }

    .exp-box-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      gap: 8px;
    }

    .exp-box-head h3 {
      font-size: 0.98rem;
      color: var(--accent);
    }

    .exp-form {
      display: grid;
      grid-template-columns: 1.4fr 0.9fr 0.9fr;
      gap: 8px;
      margin-bottom: 12px;
    }

    .exp-form .full-span {
      grid-column: span 3;
    }

    @media (max-width: 560px) {
      .exp-form {
        grid-template-columns: 1fr;
      }
      .exp-form .full-span {
        grid-column: span 1;
      }
    }

    .inv-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
      margin-bottom: 16px;
    }

    .inv-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }

    .inv-header h2 {
      font-size: 1.1rem;
      color: var(--accent);
    }

    .inv-form {
      display: grid;
      grid-template-columns: 1.5fr 0.8fr 1.2fr 1fr auto;
      gap: 8px;
      align-items: center;
      margin-bottom: 14px;
    }

    @media (max-width: 820px) {
      .inv-form {
        grid-template-columns: 1fr 1fr;
      }
      .inv-form .pur-submit {
        grid-column: span 2;
      }
    }

    select {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 10px;
      border-radius: 8px;
      font-size: 0.88rem;
    }

    .item-stock {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--bg);
      border: 1px solid var(--border);
    }

    .item-stock.ok { color: #10b981; }
    .item-stock.low { color: #f59e0b; }
    .item-stock.out { color: #ef4444; }

    .rk-top-bar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }

    .rk-form {
      display: grid;
      grid-template-columns: 1.4fr 1fr auto;
      gap: 8px;
      margin-bottom: 12px;
    }

    @media (max-width: 700px) {
      .rk-form {
        grid-template-columns: 1fr;
      }
    }

    .rk-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }

    .rk-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .rk-chip {
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 7px 12px;
      border-radius: 999px;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .rk-chip.selected {
      background: rgba(245, 158, 11, 0.16);
      border-color: var(--accent);
      color: var(--accent);
    }

    .rk-chip-amt {
      background: var(--surface-light);
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.78rem;
      color: var(--text);
    }

    .rk-chip.selected .rk-chip-amt {
      background: var(--accent);
      color: #000;
      font-weight: 700;
    }

    .rk-actions-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px;
    }

    .rk-remove-btn {
      background: transparent;
      border: 1px solid var(--danger);
      color: #fca5a5;
      padding: 0 12px;
      border-radius: 10px;
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
    }

    .rk-remove-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }

    .tally-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px;
    }

    .tally-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }

    .tally-header h2 {
      font-size: 1.15rem;
      color: var(--accent);
    }

    .tally-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }

    .tally-form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 14px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-group label {
      font-size: 0.8rem;
      color: var(--text-muted);
      font-weight: 600;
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
      padding: 16px 10px;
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
      font-size: 1.02rem;
      font-weight: 600;
    }

    .item-price {
      font-size: 1.12rem;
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
      gap: 8px;
      background: var(--bg);
      padding: 10px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }

    .cart-row-info {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }

    .cart-row-title {
      font-weight: 600;
      font-size: 0.92rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cart-row-sub {
      font-size: 0.78rem;
      color: var(--text-muted);
    }

    .md-tag {
      color: var(--accent);
      font-weight: 600;
    }

    .md-btn {
      padding: 5px 8px;
      border-radius: 6px;
      border: 1px solid rgba(245, 158, 11, 0.45);
      background: rgba(245, 158, 11, 0.12);
      color: var(--accent);
      font-size: 0.74rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .md-btn.has-md {
      background: var(--accent);
      color: #000;
      border-color: var(--accent);
    }

    .md-btn:active {
      transform: scale(0.95);
    }

    .qty-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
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
      min-width: 18px;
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

    .md-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(2, 6, 23, 0.78);
      backdrop-filter: blur(6px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 200;
    }

    .md-modal-backdrop.open {
      display: flex;
    }

    .md-modal-card {
      width: 100%;
      max-width: 340px;
      background: var(--surface);
      border: 1px solid rgba(245, 158, 11, 0.35);
      border-radius: 16px;
      padding: 18px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.5);
    }

    .md-modal-title {
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 4px;
    }

    .md-modal-meta {
      font-size: 0.82rem;
      color: var(--text-muted);
      margin-bottom: 14px;
    }

    .md-keypad-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }

    .md-num-btn {
      height: 48px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
      font-size: 1.05rem;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .md-num-btn:active:not(:disabled) {
      transform: scale(0.94);
      background: var(--accent);
      color: #000;
    }

    .md-num-btn.selected {
      background: var(--accent);
      color: #000;
      border-color: var(--accent);
    }

    .md-num-btn:disabled {
      opacity: 0.25;
      cursor: not-allowed;
    }

    .md-modal-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .md-clear-btn {
      padding: 10px;
      border-radius: 9px;
      border: 1px solid var(--danger);
      background: rgba(239, 68, 68, 0.12);
      color: #fca5a5;
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
    }

    .md-close-btn {
      padding: 10px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface-light);
      color: var(--text);
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
    }

    .ledger-controls {
      display: flex;
      flex-direction: column;
      gap: 14px;
      margin-bottom: 16px;
      background: var(--surface);
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
    }

    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
    }

    .date-filter {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .filter-label {
      font-size: 0.85rem;
      color: var(--text-muted);
    }

    input[type="date"],
    input[type="time"],
    input[type="text"],
    input[type="number"] {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 10px;
      border-radius: 8px;
      font-size: 0.88rem;
    }

    .export-btn {
      background: var(--success);
      color: #000;
      border: none;
      padding: 9px 16px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
    }

    .export-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .ledger-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
      gap: 10px;
    }

    .stat-box {
      background: var(--bg);
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }

    .stat-label {
      font-size: 0.72rem;
      color: var(--text-muted);
      text-transform: uppercase;
    }

    .stat-value {
      font-size: 1.08rem;
      font-weight: 700;
      color: var(--accent);
      margin-top: 2px;
    }

    .ledger-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow-x: auto;
      margin-bottom: 18px;
    }

    .purchase-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }

    .purchase-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      gap: 10px;
      flex-wrap: wrap;
    }

    .purchase-header h3 {
      font-size: 1rem;
      color: var(--accent);
    }

    .purchase-sub {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .purchase-form {
      display: grid;
      grid-template-columns: 1.4fr 0.7fr 0.9fr 1.1fr 1fr auto;
      gap: 8px;
      align-items: center;
    }

    @media (max-width: 900px) {
      .purchase-form {
        grid-template-columns: 1fr 1fr;
      }
      .purchase-form .pur-submit {
        grid-column: span 2;
      }
    }

    .pur-submit {
      background: var(--accent);
      color: #000;
      border: none;
      padding: 9px 14px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.88rem;
      cursor: pointer;
      white-space: nowrap;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 540px;
    }

    th, td {
      padding: 11px 12px;
      text-align: left;
      border-bottom: 1px solid var(--border);
      font-size: 0.88rem;
    }

    th {
      background: rgba(15, 23, 42, 0.6);
      color: var(--text-muted);
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.74rem;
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
      font-size: 0.78rem;
    }

    .del-btn {
      background: transparent;
      border: none;
      color: var(--danger);
      cursor: pointer;
      font-size: 0.84rem;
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
      z-index: 300;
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
      <button type="button" id="tab-inventory" class="tab-btn">Inventory</button>
      <button type="button" id="tab-ruq-kar" class="tab-btn">Ruq_Kar</button>
      <button type="button" id="tab-ledger" class="tab-btn">Ledger</button>
      <button type="button" id="tab-tally" class="tab-btn">Tally (Cash/UPI)</button>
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

    <section id="inventory-view" class="view">
      <div class="inv-panel">
        <div class="inv-header">
          <h2>Inventory Management (POS Billing Stock)</h2>
          <span class="purchase-sub">Add Product &amp; Qty — auto-deducts when billed on POS</span>
        </div>

        <form class="inv-form" id="inventory-form">
          <select id="inv-product-select" required></select>
          <input type="number" id="inv-qty" placeholder="Qty" min="1" step="1" required />
          <input type="text" id="inv-note" placeholder="Batch / supplier note (optional)" />
          <input type="date" id="inv-date" />
          <button type="submit" id="inv-add-btn" class="pur-submit">Add Stock</button>
        </form>

        <div class="rk-stats" style="margin-bottom:0;">
          <div class="stat-box">
            <div class="stat-label">Tracked Products</div>
            <div class="stat-value" id="inv-stat-skus">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Total Stock Units</div>
            <div class="stat-value" style="color:#10b981;" id="inv-stat-units">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Low / Out (≤ 5)</div>
            <div class="stat-value" style="color:#f87171;" id="inv-stat-low">0</div>
          </div>
        </div>
      </div>

      <div class="ledger-card">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Available Qty</th>
              <th>Status</th>
              <th>Note</th>
              <th>Adjust</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="inventory-body">
            <tr><td colspan="6" style="text-align:center;color:#94a3b8;">Loading inventory...</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="ruq-kar-view" class="view">
      <div class="rk-top-bar">
        <form class="rk-form" id="rk-create-form">
          <input type="text" id="rk-customer-name" placeholder="Customer name (e.g., Balaji)" required />
          <input type="text" id="rk-customer-phone" placeholder="Phone / note (optional)" />
          <button type="submit" id="rk-create-btn" class="pur-submit">Add / Open Tab</button>
        </form>

        <div class="rk-stats">
          <div class="stat-box">
            <div class="stat-label">Open Credit Tabs</div>
            <div class="stat-value" id="rk-stat-customers">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Pending Units</div>
            <div class="stat-value" id="rk-stat-qty">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Total Pending Due</div>
            <div class="stat-value" style="color:#f87171;" id="rk-stat-due">₹0</div>
          </div>
        </div>

        <div class="rk-chips" id="rk-customer-chips"></div>
      </div>

      <div class="pos-layout">
        <div class="menu-grid" id="rk-menu-grid"></div>

        <div class="cart-panel">
          <div class="cart-header">
            <h2 id="rk-active-title">Select or Add Customer</h2>
          </div>
          <div class="cart-items" id="rk-active-items">
            <div class="cart-empty">No customer selected</div>
          </div>
          <div class="cart-summary">
            <span>Due (<span id="rk-active-qty">0</span>)</span>
            <span>₹<span id="rk-active-total">0</span></span>
          </div>
          <div class="rk-actions-row">
            <button type="button" class="save-btn" id="rk-settle-btn" disabled>Settle to Ledger</button>
            <button type="button" class="rk-remove-btn" id="rk-delete-acc-btn" disabled>Drop</button>
          </div>
        </div>
      </div>
    </section>

    <section id="tally-view" class="view">
      <div class="tally-card">
        <div class="tally-header">
          <h2>Cash &amp; UPI Tally &amp; Expenses</h2>
          <div class="date-filter">
            <span class="filter-label">Tally Date:</span>
            <input type="date" id="tally-date" />
          </div>
        </div>

        <div class="tally-summary-grid">
          <div class="stat-box">
            <div class="stat-label">Ledger Sales</div>
            <div class="stat-value" id="tally-expected-sales" data-val="0">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Net Cash Collection</div>
            <div class="stat-value" id="tally-net-cash">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Cash + UPI Collected</div>
            <div class="stat-value" style="color:#10b981;" id="tally-total-collected">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Personal Expenses</div>
            <div class="stat-value" style="color:#f87171;" id="tally-personal-exp-total" data-val="0">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Operational Expenses</div>
            <div class="stat-value" style="color:#fb923c;" id="tally-operational-exp-total" data-val="0">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Net After Expenses</div>
            <div class="stat-value" style="color:#38bdf8;" id="tally-net-after-exp">₹0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Difference vs Sales</div>
            <div class="stat-value" id="tally-difference">₹0.00</div>
          </div>
        </div>

        <form id="tally-form">
          <div class="tally-form-grid">
            <div class="field-group">
              <label for="tally-opening-cash">Opening Cash (₹)</label>
              <input type="number" id="tally-opening-cash" placeholder="0.00" min="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-cash-counted">Closing / Counted Cash (₹)</label>
              <input type="number" id="tally-cash-counted" placeholder="0.00" min="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-upi-received">UPI Received (₹)</label>
              <input type="number" id="tally-upi-received" placeholder="0.00" min="0" step="0.01" />
            </div>
            <div class="field-group">
              <label for="tally-note">Remarks / Note (Optional)</label>
              <input type="text" id="tally-note" placeholder="e.g., Shift handover / change note" />
            </div>
          </div>
          <button type="submit" id="tally-save-btn" class="pur-submit">Save Tally</button>
        </form>

        <div class="exp-grid">
          <div class="exp-box">
            <div class="exp-box-head">
              <h3>Personal Expense Entry</h3>
              <span class="purchase-sub">Subtracts from Ledger Profit</span>
            </div>
            <form class="exp-form" id="personal-expense-form">
              <input type="text" id="pers-exp-title" placeholder="Expense item (e.g., Lunch, Travel)" required />
              <input type="number" id="pers-exp-amount" placeholder="₹ Amt" min="0.01" step="0.01" required />
              <select id="pers-exp-mode">
                <option value="CASH">Cash</option>
                <option value="ONLINE">Online</option>
              </select>
              <input type="text" id="pers-exp-note" placeholder="Note (optional)" class="full-span" />
              <button type="submit" id="pers-exp-btn" class="pur-submit full-span">Add Personal Expense</button>
            </form>
            <div class="ledger-card" style="margin-bottom:0;">
              <table style="min-width:100%;">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Mode</th>
                    <th>Note</th>
                    <th>Amount</th>
                    <th>Del</th>
                  </tr>
                </thead>
                <tbody id="personal-expense-body">
                  <tr><td colspan="5" style="text-align:center;color:#94a3b8;">No entries</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="exp-box">
            <div class="exp-box-head">
              <h3>Operational Expense Entry</h3>
              <span class="purchase-sub">Subtracts from Ledger Profit</span>
            </div>
            <form class="exp-form" id="operational-expense-form">
              <input type="text" id="oper-exp-title" placeholder="Expense item (e.g., Gas, Electricity, Carrybag)" required />
              <input type="number" id="oper-exp-amount" placeholder="₹ Amt" min="0.01" step="0.01" required />
              <select id="oper-exp-mode">
                <option value="CASH">Cash</option>
                <option value="ONLINE">Online</option>
              </select>
              <input type="text" id="oper-exp-note" placeholder="Note (optional)" class="full-span" />
              <button type="submit" id="oper-exp-btn" class="pur-submit full-span">Add Operational Expense</button>
            </form>
            <div class="ledger-card" style="margin-bottom:0;">
              <table style="min-width:100%;">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Mode</th>
                    <th>Note</th>
                    <th>Amount</th>
                    <th>Del</th>
                  </tr>
                </thead>
                <tbody id="operational-expense-body">
                  <tr><td colspan="5" style="text-align:center;color:#94a3b8;">No entries</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="ledger-view" class="view">
      <div class="ledger-controls">
        <div class="filter-row">
          <div class="date-filter">
            <span class="filter-label">Date:</span>
            <input type="date" id="filter-date" />
            <span class="filter-label">From:</span>
            <input type="time" id="filter-from-time" />
            <span class="filter-label">To:</span>
            <input type="time" id="filter-to-time" />
            <button type="button" id="reset-date-btn" class="tab-btn" style="background:var(--surface-light);color:var(--text);">All</button>
          </div>
          <button type="button" id="export-excel-btn" class="export-btn">Export Excel (.xlsx)</button>
        </div>
        <div class="ledger-stats">
          <div class="stat-box">
            <div class="stat-label">Bills</div>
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
          <div class="stat-box">
            <div class="stat-label">Raw Purchases</div>
            <div class="stat-value" style="color:#f87171;">₹<span id="stat-purchases">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Personal Exp</div>
            <div class="stat-value" style="color:#f87171;">₹<span id="stat-ledger-pers-exp">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Operational Exp</div>
            <div class="stat-value" style="color:#fb923c;">₹<span id="stat-ledger-oper-exp">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Daily Actual Profit</div>
            <div class="stat-value" id="stat-profit-daily">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Weekly Actual Profit</div>
            <div class="stat-value" id="stat-profit-weekly">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Monthly Actual Profit</div>
            <div class="stat-value" id="stat-profit-monthly">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">ABV</div>
            <div class="stat-value">₹<span id="stat-abv">0.00</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">UPT</div>
            <div class="stat-value" id="stat-upt">0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">vs Same Day Last Wk</div>
            <div class="stat-value" id="stat-growth-sdlw">0.0%</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">vs Last Wk (Mon–Sun)</div>
            <div class="stat-value" id="stat-growth-lw">0.0%</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">vs Last Month (30d)</div>
            <div class="stat-value" id="stat-growth-lm">0.0%</div>
          </div>
        </div>
      </div>

      <div class="ledger-card">
        <table>
          <thead>
            <tr>
              <th>Date &amp; Time</th>
              <th>Method</th>
              <th>Sold Items</th>
              <th>Qty</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="ledger-body">
            <tr><td colspan="6" style="text-align:center;color:#94a3b8;">Loading...</td></tr>
          </tbody>
        </table>
      </div>

      <div class="purchase-panel">
        <div class="purchase-header">
          <h3>Purchase Book (Auto-Adds Qty to Inventory)</h3>
          <span class="purchase-sub">Saving a purchase automatically increases Inventory stock</span>
        </div>
        <form class="purchase-form" id="purchase-form">
          <select id="pur-product-select" required></select>
          <input type="number" id="pur-qty" placeholder="Qty" min="1" step="1" required />
          <input type="number" id="pur-amount" placeholder="Cost (₹)" min="0.01" step="0.01" required />
          <input type="text" id="pur-note" placeholder="Note / vendor (optional)" />
          <input type="date" id="pur-date" />
          <button type="submit" id="pur-add-btn" class="pur-submit">Add Purchase</button>
        </form>
      </div>

      <div class="ledger-card">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Product</th>
              <th>Qty</th>
              <th>Note</th>
              <th>Cost</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="purchase-body">
            <tr><td colspan="6" style="text-align:center;color:#94a3b8;">Loading purchases...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>

  <div class="md-modal-backdrop" id="pay-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="pay-modal-title">Choose Payment Method</div>
      <div class="md-modal-meta" id="pay-modal-meta">Select Online or Cash before saving to ledger</div>
      <div class="pay-choice-grid">
        <button type="button" class="pay-online-btn" id="pay-online-btn">Online</button>
        <button type="button" class="pay-cash-btn" id="pay-cash-btn">Cash</button>
      </div>
      <button type="button" class="md-close-btn" id="pay-cancel-btn" style="width:100%;">Cancel</button>
    </div>
  </div>

  <div class="md-modal-backdrop" id="md-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="md-modal-title">Markdown</div>
      <div class="md-modal-meta" id="md-modal-meta">Tap 1–10 to apply</div>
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
        <button type="button" class="md-clear-btn" id="md-clear-btn">Clear MD</button>
        <button type="button" class="md-close-btn" id="md-close-btn">Cancel</button>
      </div>
    </div>
  </div>

  <div class="toast" id="toast">Saved to Ledger!</div>

  <script src="/app.js"></script>
</body>
</html>`);
});

app.listen(PORT, function() {
  console.log('Server running on port ' + PORT);
});
