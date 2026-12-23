const express = require('express');
const mongoose = require('mongoose');
const ExcelJS = require('exceljs');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cafe_ledger';
const OPENING_PASSWORD = process.env.OPENING_PASSWORD || 'Closed121';
const OPENING_DATE = process.env.OPENING_DATE || '2026-12-10';
const CAFE_BRAND = 'Bangla The Laung Elaichi Cafe';

const MENU_ITEMS = [
  { id: 'chai-10', name: 'Chai', price: 10 },
  { id: 'chai-5', name: 'Chai', price: 5 },
  { id: 'chai-15', name: 'Chai', price: 15 },
  { id: 'chai-18', name: 'Chai', price: 18 },
  { id: 'chowmin-quarter-20', name: 'Chowmin ¼', price: 20 },
  { id: 'chowmin-half-30', name: 'Chowmin ½', price: 30 },
  { id: 'chowmin-full-50', name: 'Chowmin ¹', price: 50 },
  { id: 'finger-10', name: 'Finger', price: 10 },
  { id: 'finger-20', name: 'Finger', price: 20 },
  { id: 'finger-30', name: 'Finger', price: 30 },
  { id: 'chilli-potato-half-40', name: 'Chilli Potato ½', price: 40 },
  { id: 'chilli-potato-full-70', name: 'Chilli Potato ¹', price: 70 },
  { id: 'burger-30', name: 'Burger', price: 30 },
  { id: 'honey-chilli-potato-half-60', name: 'Honey Chilli Potato ½', price: 60 },
  { id: 'honey-chilli-potato-full-100', name: 'Honey Chilli Potato ¹', price: 100 },
  { id: 'cold-drink-10', name: 'Cold Drink', price: 10 },
  { id: 'cold-drink-20', name: 'Cold Drink', price: 20 },
  { id: 'cold-drink-40', name: 'Cold Drink', price: 40 },
  { id: 'cold-drink-80', name: 'Cold Drink', price: 80 },
  { id: 'cold-drink-90', name: 'Cold Drink', price: 90 },
  { id: 'cookie-5', name: 'Cookie', price: 5 },
  { id: 'bakery-10', name: 'Bakery', price: 10 },
  { id: 'bread-pakoda-15', name: 'Bread Pakoda', price: 15 },
  { id: 'bun-makkhan-30', name: 'Bun Makkhan', price: 30 }
];

const PERSONAL_EXPENSE_KEYWORDS = [
  'personal', 'home', 'ghar', 'room rent', 'kiraya', 'family', 'kharcha',
  'medicine', 'medical', 'doctor', 'hospital', 'health', 'gym', 'clothes',
  'kapde', 'shoe', 'shoes', 'haircut', 'salon', 'recharge', 'gift', 'self',
  'petrol personal', 'bike personal', 'donation'
];

const OPERATIONAL_EXPENSE_KEYWORDS = [
  'operational', 'ops', 'cafe', 'shop', 'store', 'business', 'raw', 'milk',
  'doodh', 'tea', 'chai', 'patti', 'sugar', 'chini', 'adrak', 'ginger',
  'elaichi', 'laung', 'chowmin', 'noodles', 'finger', 'potato', 'aloo',
  'chilli', 'honey', 'burger', 'bun', 'makkhan', 'butter', 'cookie',
  'cookies', 'biscuit', 'bakery', 'bread', 'pakoda', 'besan', 'cold drink',
  'soda', 'gas', 'cylinder', 'lpg', 'electricity', 'bijli', 'bill', 'rent',
  'staff', 'salary', 'wage', 'cup', 'cups', 'kullhad', 'kulhad', 'plate',
  'plates', 'tissue', 'napkin', 'bag', 'packaging', 'cleaning', 'soap',
  'dishwash', 'chutney', 'sauce', 'masala'
];

const REGEX_SPECIAL_CHARS = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\'];

function escapeRegex(str) {
  var s = String(str || '');
  var out = '';
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    out += REGEX_SPECIAL_CHARS.indexOf(ch) !== -1 ? ('\\' + ch) : ch;
  }
  return out;
}

function containsWholePhrase(haystack, phrase) {
  var cleanHaystack = String(haystack || '').toLowerCase();
  var cleanPhrase = String(phrase || '').toLowerCase().trim();
  if (!cleanPhrase) return false;
  var pattern = new RegExp('(^|[^a-z0-9])' + escapeRegex(cleanPhrase) + '([^a-z0-9]|$)', 'i');
  return pattern.test(cleanHaystack);
}

function classifyExpenseType(rawName, note) {
  var combined = (String(rawName || '') + ' ' + String(note || '')).toLowerCase();
  var hasPersonal = PERSONAL_EXPENSE_KEYWORDS.some(function(kw) { return containsWholePhrase(combined, kw); });
  var hasOperational = OPERATIONAL_EXPENSE_KEYWORDS.some(function(kw) { return containsWholePhrase(combined, kw); });

  if (hasPersonal && !hasOperational) return 'Personal';
  if (hasOperational && !hasPersonal) return 'Operational';
  if (hasPersonal && hasOperational) {
    if (combined.indexOf('personal') !== -1 || combined.indexOf('home') !== -1 || combined.indexOf('ghar') !== -1) {
      return 'Personal';
    }
    return 'Operational';
  }
  return 'Operational';
}

function normalizePaymentMethod(rawMethod) {
  var m = String(rawMethod || '').trim().toUpperCase();
  if (m === 'UPI' || m === 'ONLINE') return 'UPI';
  return 'CASH';
}

function resolveMenuMeta(rawId, rawName, rawPrice) {
  var idStr = String(rawId || '').trim().toLowerCase();
  var nameStr = String(rawName || '').trim();
  var priceNum = Number(rawPrice);

  var byId = MENU_ITEMS.find(function(m) { return m.id === idStr; });
  if (byId) return byId;

  var byNamePrice = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === nameStr.toLowerCase() && Number(m.price) === priceNum;
  });
  if (byNamePrice) return byNamePrice;

  var byNameOnly = MENU_ITEMS.find(function(m) {
    return m.name.toLowerCase() === nameStr.toLowerCase();
  });
  if (byNameOnly) return byNameOnly;

  return {
    id: idStr || (nameStr.toLowerCase().replace(/\s+/g, '-') + '-' + (priceNum || 0)),
    name: nameStr || 'Item',
    price: isNaN(priceNum) ? 0 : priceNum
  };
}

app.use(express.json());

mongoose.connect(MONGODB_URI)
  .then(function() { console.log('Connected to MongoDB'); })
  .catch(function(err) { console.error('MongoDB connection error:', err); });

const ledgerEntrySchema = new mongoose.Schema({
  billNo: { type: String, default: '' },
  source: { type: String, enum: ['POS', 'RUQ_KAR'], default: 'POS' },
  customerName: { type: String, default: '' },
  items: [
    {
      itemId: { type: String, default: '' },
      name: { type: String, required: true },
      price: { type: Number, required: true },
      qty: { type: Number, required: true },
      markdown: { type: Number, default: 0 },
      subtotal: { type: Number, required: true }
    }
  ],
  paymentMethod: { type: String, enum: ['CASH', 'UPI'], default: 'CASH' },
  totalAmount: { type: Number, required: true },
  totalQty: { type: Number, required: true },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const expenseEntrySchema = new mongoose.Schema({
  rawName: { type: String, required: true },
  amount: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['CASH', 'UPI'], default: 'CASH' },
  note: { type: String, default: '' },
  expenseType: { type: String, enum: ['Personal', 'Operational'], default: 'Operational' },
  dateStr: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const tallyEntrySchema = new mongoose.Schema({
  dateStr: { type: String, required: true, unique: true },
  openingCash: { type: Number, default: 0 },
  openingUpi: { type: Number, default: 0 },
  physicalCashCounted: { type: Number, default: null },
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
      dateStr: { type: String, default: '' },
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
  var d = new Date(date);
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(11, 16);
}

function generateBillNo() {
  var d = getISTDateString().replace(/-/g, '').slice(2);
  var rand = Math.floor(1000 + Math.random() * 9000);
  return 'INV-' + d + '-' + rand;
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

async function validateAndAdjustInventory(itemsDeltaList) {
  if (!Array.isArray(itemsDeltaList) || itemsDeltaList.length === 0) return { ok: true };

  for (var i = 0; i < itemsDeltaList.length; i++) {
    var entry = itemsDeltaList[i];
    var delta = Number(entry.delta) || 0;
    if (delta < 0) {
      var meta = resolveMenuMeta(entry.itemId || entry.id, entry.name, entry.price);
      var inv = await InventoryStock.findOne({ productKey: meta.id });
      if (inv && Number(inv.stockQty || 0) < Math.abs(delta)) {
        return {
          ok: false,
          error: meta.name + ' ₹' + meta.price + ' is out of stock (Available: ' + inv.stockQty + ')'
        };
      }
    }
  }

  for (var j = 0; j < itemsDeltaList.length; j++) {
    var adj = itemsDeltaList[j];
    var d = Number(adj.delta) || 0;
    if (d === 0) continue;
    var m = resolveMenuMeta(adj.itemId || adj.id, adj.name, adj.price);
    var doc = await InventoryStock.findOne({ productKey: m.id });
    if (doc) {
      doc.stockQty = Math.max(0, Number(doc.stockQty || 0) + d);
      doc.updatedAt = new Date();
      await doc.save();
    }
  }

  return { ok: true };
}

function normalizeRuqKarItems(rawItems) {
  var totalAmount = 0;
  var totalQty = 0;
  var formatted = (Array.isArray(rawItems) ? rawItems : []).map(function(item) {
    var meta = resolveMenuMeta(item.itemId || item.id, item.name, item.price);
    var price = Number(meta.price) || 0;
    var qty = Number(item.qty) || 0;
    var gross = price * qty;
    var md = Math.max(0, Math.min(gross, Number(item.markdown) || 0));
    var subtotal = Math.max(0, gross - md);
    totalAmount += subtotal;
    totalQty += qty;
    return {
      itemId: meta.id,
      name: meta.name,
      price: price,
      qty: qty,
      markdown: md,
      subtotal: subtotal,
      dateStr: item.dateStr || getISTDateString(),
      addedAt: item.addedAt ? new Date(item.addedAt) : new Date()
    };
  }).filter(function(i) { return i.qty > 0; });

  return { items: formatted, totalAmount: totalAmount, totalQty: totalQty };
}

// --- OPENING INFO & AUTH ROUTE ---
app.get('/api/opening-info', async function(req, res) {
  try {
    var ledgerTotal = await LedgerEntry.countDocuments({});
    var expenseTotal = await ExpenseEntry.countDocuments({});
    var ruqKarOpen = await RuqKarAccount.countDocuments({ status: 'OPEN' });
    var tally = await TallyEntry.findOne({ dateStr: OPENING_DATE }).lean();
    res.json({
      brandName: CAFE_BRAND,
      openingDate: OPENING_DATE,
      ledgerTotal: ledgerTotal,
      expenseTotal: expenseTotal,
      ruqKarOpen: ruqKarOpen,
      openingTally: tally || null
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load opening info' });
  }
});

app.post('/api/unlock', function(req, res) {
  var password = String((req.body && req.body.password) || '');
  if (password === OPENING_PASSWORD) {
    return res.json({ success: true, openingDate: OPENING_DATE, brandName: CAFE_BRAND });
  }
  return res.status(401).json({ success: false, error: 'Wrong password' });
});

// --- INVENTORY ROUTES ---
app.get('/api/inventory', async function(req, res) {
  try {
    var items = await InventoryStock.find({}).sort({ updatedAt: -1 }).lean();
    res.json({ inventory: items });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch inventory' });
  }
});

app.post('/api/inventory', async function(req, res) {
  try {
    var body = req.body || {};
    var qty = Number(body.qty);
    var note = String(body.note || '').trim();
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();

    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Positive quantity is required' });
    }

    var meta = resolveMenuMeta(body.product || body.productKey, body.productName, body.price);
    var existing = await InventoryStock.findOne({ productKey: meta.id });

    if (existing) {
      existing.stockQty = Number(existing.stockQty || 0) + qty;
      existing.price = meta.price;
      if (note) existing.note = note;
      existing.dateStr = dateStr;
      existing.updatedAt = new Date();
      await existing.save();
      return res.status(200).json({ success: true, item: existing });
    }

    var created = new InventoryStock({
      productKey: meta.id,
      productName: meta.name,
      price: meta.price,
      stockQty: qty,
      note: note,
      dateStr: dateStr
    });
    await created.save();
    res.status(201).json({ success: true, item: created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save inventory' });
  }
});

app.patch('/api/inventory/:id', async function(req, res) {
  try {
    var item = await InventoryStock.findById(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    if (req.body.stockQty !== undefined) {
      item.stockQty = Math.max(0, Number(req.body.stockQty) || 0);
    }
    item.updatedAt = new Date();
    await item.save();
    res.json({ success: true, item: item });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update inventory' });
  }
});

app.delete('/api/inventory/:id', async function(req, res) {
  try {
    await InventoryStock.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete inventory item' });
  }
});

// --- LEDGER ROUTES ---
app.post('/api/ledger', async function(req, res) {
  try {
    var items = req.body && req.body.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    var deductions = items.map(function(i) {
      return { itemId: i.id || i.itemId, name: i.name, price: i.price, delta: -Math.abs(Number(i.qty) || 0) };
    });

    var stockCheck = await validateAndAdjustInventory(deductions);
    if (!stockCheck.ok) {
      return res.status(400).json({ error: stockCheck.error });
    }

    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);
    var totalAmount = 0;
    var totalQty = 0;

    var formattedItems = items.map(function(item) {
      var meta = resolveMenuMeta(item.id || item.itemId, item.name, item.price);
      var price = Number(meta.price) || 0;
      var qty = Number(item.qty) || 0;
      var gross = price * qty;
      var md = Math.max(0, Math.min(gross, Number(item.markdown) || 0));
      var subtotal = Math.max(0, gross - md);
      totalAmount += subtotal;
      totalQty += qty;
      return {
        itemId: meta.id,
        name: meta.name,
        price: price,
        qty: qty,
        markdown: md,
        subtotal: subtotal
      };
    });

    var entry = new LedgerEntry({
      billNo: generateBillNo(),
      source: 'POS',
      items: formattedItems,
      paymentMethod: paymentMethod,
      totalAmount: totalAmount,
      totalQty: totalQty,
      dateStr: getISTDateString()
    });

    await entry.save();
    res.status(201).json({ success: true, entry: entry });
  } catch (err) {
    console.error('Ledger save error:', err);
    res.status(500).json({ error: 'Failed to save ledger entry' });
  }
});

app.get('/api/ledger', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    entries = filterByTimePeriod(entries, req.query.fromTime, req.query.toTime).map(function(e) {
      return Object.assign({}, e, { paymentMethod: normalizePaymentMethod(e.paymentMethod) });
    });
    res.json({ entries: entries, openingDate: OPENING_DATE });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch ledger' });
  }
});

app.delete('/api/ledger/:id', async function(req, res) {
  try {
    await LedgerEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete entry' });
  }
});

// --- EXPENSE ROUTES ---
app.post('/api/expenses', async function(req, res) {
  try {
    var rawName = String((req.body && req.body.rawName) || '').trim();
    var amount = Number(req.body && req.body.amount);
    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);
    var note = String((req.body && req.body.note) || '').trim();
    var dateStr = (req.body && req.body.dateStr) ? String(req.body.dateStr).slice(0, 10) : getISTDateString();

    if (!rawName || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Expense item name and positive amount are required' });
    }

    var expType = classifyExpenseType(rawName, note);
    var expense = new ExpenseEntry({
      rawName: rawName,
      amount: Math.round(amount * 100) / 100,
      paymentMethod: paymentMethod,
      note: note,
      expenseType: expType,
      dateStr: dateStr
    });

    await expense.save();
    res.status(201).json({ success: true, expense: expense });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save expense' });
  }
});

app.get('/api/expenses', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);
    var expenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    expenses = expenses.map(function(e) {
      return Object.assign({}, e, {
        paymentMethod: normalizePaymentMethod(e.paymentMethod),
        expenseType: e.expenseType || classifyExpenseType(e.rawName, e.note)
      });
    });
    res.json({ expenses: expenses, openingDate: OPENING_DATE });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

app.delete('/api/expenses/:id', async function(req, res) {
  try {
    await ExpenseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

// --- DAILY TALLY ROUTES ---
app.get('/api/tally', async function(req, res) {
  try {
    var dateStr = req.query.date ? String(req.query.date).slice(0, 10) : getISTDateString();
    var tally = await TallyEntry.findOne({ dateStr: dateStr }).lean();
    var bills = await LedgerEntry.find({ dateStr: dateStr }).lean();
    var expenses = await ExpenseEntry.find({ dateStr: dateStr }).lean();

    var cashSale = 0;
    var upiSale = 0;
    bills.forEach(function(b) {
      var amt = Number(b.totalAmount || 0);
      if (normalizePaymentMethod(b.paymentMethod) === 'UPI') upiSale += amt;
      else cashSale += amt;
    });

    var cashExpense = 0;
    var upiExpense = 0;
    expenses.forEach(function(ex) {
      var amt = Number(ex.amount || 0);
      if (normalizePaymentMethod(ex.paymentMethod) === 'UPI') upiExpense += amt;
      else cashExpense += amt;
    });

    var obCash = tally ? Number(tally.openingCash || 0) : 0;
    var obUpi = tally ? Number(tally.openingUpi || 0) : 0;

    res.json({
      dateStr: dateStr,
      openingDate: OPENING_DATE,
      tally: tally || { dateStr: dateStr, openingCash: 0, openingUpi: 0, physicalCashCounted: null, note: '' },
      summary: {
        cashSale: cashSale,
        upiSale: upiSale,
        totalSale: cashSale + upiSale,
        cashExpense: cashExpense,
        upiExpense: upiExpense,
        totalExpense: cashExpense + upiExpense,
        cashInHand: obCash + cashSale - cashExpense,
        upiInHand: obUpi + upiSale - upiExpense,
        netInHand: (obCash + cashSale - cashExpense) + (obUpi + upiSale - upiExpense)
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load daily tally' });
  }
});

app.post('/api/tally', async function(req, res) {
  try {
    var body = req.body || {};
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : getISTDateString();
    var openingCash = Math.round((Number(body.openingCash) || 0) * 100) / 100;
    var openingUpi = Math.round((Number(body.openingUpi) || 0) * 100) / 100;
    var physicalCashCounted = (body.physicalCashCounted !== null && body.physicalCashCounted !== '' && body.physicalCashCounted !== undefined)
      ? Math.round(Number(body.physicalCashCounted) * 100) / 100
      : null;
    var note = String(body.note || '').trim();

    var updated = await TallyEntry.findOneAndUpdate(
      { dateStr: dateStr },
      {
        $set: {
          dateStr: dateStr,
          openingCash: openingCash,
          openingUpi: openingUpi,
          physicalCashCounted: physicalCashCounted,
          note: note,
          updatedAt: new Date()
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({ success: true, tally: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save tally' });
  }
});

// --- RUQ_KAR (CREDIT) ROUTES ---
app.get('/api/ruq-kar', async function(req, res) {
  try {
    var filter = {};
    if (req.query.status && String(req.query.status).toUpperCase() !== 'ALL') {
      filter.status = String(req.query.status).toUpperCase();
    }
    var accounts = await RuqKarAccount.find(filter).sort({ updatedAt: -1 }).limit(500).lean();
    res.json({ accounts: accounts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch Ruq_Kar accounts' });
  }
});

app.post('/api/ruq-kar', async function(req, res) {
  try {
    var body = req.body || {};
    var customerName = String(body.customerName || '').trim();
    var phone = String(body.phone || '').trim();
    if (!customerName) return res.status(400).json({ error: 'Customer name is required' });

    var existing = await RuqKarAccount.findOne({
      customerName: new RegExp('^' + escapeRegex(customerName) + '$', 'i'),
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
    res.status(500).json({ error: 'Failed to create Ruq_Kar account' });
  }
});

app.post('/api/ruq-kar/:id/items', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Customer account not found' });
    if (account.status === 'SETTLED') return res.status(400).json({ error: 'Account already settled' });

    var incomingItems = (req.body && req.body.items) || [];
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return res.status(400).json({ error: 'No items provided' });
    }

    var deductions = incomingItems.map(function(inc) {
      return {
        itemId: inc.itemId || inc.id,
        name: inc.name,
        price: inc.price,
        delta: -Math.abs(Number(inc.qty) || 0)
      };
    });

    var stockCheck = await validateAndAdjustInventory(deductions);
    if (!stockCheck.ok) {
      return res.status(400).json({ error: stockCheck.error });
    }

    var now = new Date();
    var todayStr = getISTDateString(now);

    incomingItems.forEach(function(inc) {
      var meta = resolveMenuMeta(inc.itemId || inc.id, inc.name, inc.price);
      var qty = Number(inc.qty) || 0;
      if (qty <= 0) return;
      var gross = meta.price * qty;
      var md = Math.max(0, Math.min(gross, Number(inc.markdown) || 0));

      account.items.push({
        itemId: meta.id,
        name: meta.name,
        price: meta.price,
        qty: qty,
        markdown: md,
        subtotal: Math.max(0, gross - md),
        dateStr: todayStr,
        addedAt: now
      });
    });

    var norm = normalizeRuqKarItems(account.items);
    account.items = norm.items;
    account.totalAmount = norm.totalAmount;
    account.totalQty = norm.totalQty;
    account.updatedAt = now;
    await account.save();

    res.json({ success: true, account: account });
  } catch (err) {
    console.error('Ruq_Kar add item error:', err);
    res.status(500).json({ error: 'Failed to add items to Ruq_Kar' });
  }
});

app.patch('/api/ruq-kar/:id/items/:itemIndex', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Account not found' });

    var idx = parseInt(req.params.itemIndex, 10);
    if (isNaN(idx) || idx < 0 || idx >= account.items.length) {
      return res.status(400).json({ error: 'Invalid item index' });
    }

    var target = account.items[idx];
    var delta = Number(req.body.delta) || 0;
    if (delta === 0) return res.json({ success: true, account: account });

    var stockCheck = await validateAndAdjustInventory([
      { itemId: target.itemId, name: target.name, price: target.price, delta: -delta }
    ]);
    if (!stockCheck.ok) {
      return res.status(400).json({ error: stockCheck.error });
    }

    target.qty += delta;
    if (target.qty <= 0) {
      account.items.splice(idx, 1);
    } else {
      var gross = target.price * target.qty;
      if (target.markdown > gross) target.markdown = gross;
      target.subtotal = Math.max(0, gross - target.markdown);
    }

    var norm = normalizeRuqKarItems(account.items);
    account.items = norm.items;
    account.totalAmount = norm.totalAmount;
    account.totalQty = norm.totalQty;
    account.updatedAt = new Date();
    await account.save();

    res.json({ success: true, account: account });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update Ruq_Kar item' });
  }
});

app.post('/api/ruq-kar/:id/settle', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (!account) return res.status(404).json({ error: 'Account not found' });

    var norm = normalizeRuqKarItems(account.items);
    if (norm.items.length === 0 || norm.totalQty <= 0) {
      return res.status(400).json({ error: 'No items to settle' });
    }

    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);

    var ledgerEntry = new LedgerEntry({
      billNo: generateBillNo(),
      source: 'RUQ_KAR',
      customerName: account.customerName,
      items: norm.items.map(function(i) {
        return {
          itemId: i.itemId,
          name: i.name,
          price: i.price,
          qty: i.qty,
          markdown: i.markdown,
          subtotal: i.subtotal
        };
      }),
      paymentMethod: paymentMethod,
      totalAmount: norm.totalAmount,
      totalQty: norm.totalQty,
      dateStr: getISTDateString()
    });
    await ledgerEntry.save();

    account.status = 'SETTLED';
    account.settledAt = new Date();
    account.updatedAt = new Date();
    await account.save();

    res.json({ success: true, ledgerEntry: ledgerEntry, account: account });
  } catch (err) {
    res.status(500).json({ error: 'Failed to settle Ruq_Kar' });
  }
});

app.delete('/api/ruq-kar/:id', async function(req, res) {
  try {
    var account = await RuqKarAccount.findById(req.params.id);
    if (account && account.status === 'OPEN' && Array.isArray(account.items)) {
      var restores = account.items.map(function(i) {
        return { itemId: i.itemId, name: i.name, price: i.price, delta: Math.abs(Number(i.qty) || 0) };
      });
      await validateAndAdjustInventory(restores);
    }
    await RuqKarAccount.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete Ruq_Kar account' });
  }
});

// --- EXCEL EXPORT ---
app.get('/api/ledger/export', async function(req, res) {
  try {
    var filter = {};
    if (req.query.date) filter.dateStr = String(req.query.date);

    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    entries = filterByTimePeriod(entries, req.query.fromTime, req.query.toTime);
    var expenses = await ExpenseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();

    var totalRevenue = 0;
    var cashRevenue = 0;
    var upiRevenue = 0;
    var totalQty = 0;

    entries.forEach(function(e) {
      var amt = Number(e.totalAmount || 0);
      totalRevenue += amt;
      totalQty += Number(e.totalQty || 0);
      if (normalizePaymentMethod(e.paymentMethod) === 'UPI') upiRevenue += amt;
      else cashRevenue += amt;
    });

    var cashExp = 0;
    var upiExp = 0;
    expenses.forEach(function(ex) {
      var amt = Number(ex.amount || 0);
      if (normalizePaymentMethod(ex.paymentMethod) === 'UPI') upiExp += amt;
      else cashExp += amt;
    });

    var workbook = new ExcelJS.Workbook();
    var summarySheet = workbook.addWorksheet('Summary & Tally');
    summarySheet.columns = [{ width: 32 }, { width: 22 }, { width: 34 }];

    var tRow = summarySheet.addRow([CAFE_BRAND.toUpperCase() + ' - REPORT']);
    summarySheet.mergeCells('A1:C1');
    tRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    tRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    tRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    tRow.height = 30;

    summarySheet.addRow(['Opening Date', OPENING_DATE, 'Configured baseline']);
    summarySheet.addRow(['Date Filter', req.query.date || 'All Dates', 'Generated IST']);
    summarySheet.addRow(['Total Bills', entries.length, 'Completed transactions']);
    summarySheet.addRow(['Total Items Sold', totalQty, 'Units billed']);
    summarySheet.addRow(['Cash Sales (₹)', cashRevenue, 'Settled via Cash']);
    summarySheet.addRow(['UPI Sales (₹)', upiRevenue, 'Settled via UPI']);
    summarySheet.addRow(['Total Sales Revenue (₹)', totalRevenue, 'Cash + UPI Sales']);
    summarySheet.addRow(['Cash Expenses (₹)', cashExp, 'Paid from Cash']);
    summarySheet.addRow(['UPI Expenses (₹)', upiExp, 'Paid via UPI']);
    summarySheet.addRow(['Total Expenses (₹)', cashExp + upiExp, 'Cash + UPI Expenses']);
    summarySheet.addRow(['Net Cash Flow (Sale - Exp) (₹)', cashRevenue - cashExp, 'Before Opening Balance']);
    summarySheet.addRow(['Net UPI Flow (Sale - Exp) (₹)', upiRevenue - upiExp, 'Before Opening Balance']);

    var ledgerSheet = workbook.addWorksheet('Detailed Ledger');
    ledgerSheet.columns = [
      { header: 'Bill No', key: 'billNo', width: 18 },
      { header: 'Date (IST)', key: 'date', width: 14 },
      { header: 'Time (IST)', key: 'time', width: 14 },
      { header: 'Source', key: 'source', width: 14 },
      { header: 'Mode', key: 'mode', width: 12 },
      { header: 'Items', key: 'items', width: 52 },
      { header: 'Qty', key: 'qty', width: 10 },
      { header: 'Amount (₹)', key: 'amount', width: 16 }
    ];

    entries.forEach(function(entry) {
      var timeStr = new Date(entry.createdAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
      });
      var itemsStr = (entry.items || []).map(function(i) {
        return i.name + ' ₹' + i.price + ' x ' + i.qty + (i.markdown > 0 ? ' (-₹' + i.markdown + ')' : '');
      }).join(', ');

      ledgerSheet.addRow({
        billNo: entry.billNo || '-',
        date: entry.dateStr,
        time: timeStr,
        source: entry.source === 'RUQ_KAR' ? ('Ruq_Kar: ' + (entry.customerName || '')) : 'POS',
        mode: normalizePaymentMethod(entry.paymentMethod),
        items: itemsStr,
        qty: entry.totalQty,
        amount: entry.totalAmount
      });
    });

    var expSheet = workbook.addWorksheet('Expenses');
    expSheet.columns = [
      { header: 'Date (IST)', key: 'date', width: 14 },
      { header: 'Time (IST)', key: 'time', width: 14 },
      { header: 'Expense Item', key: 'name', width: 28 },
      { header: 'Category', key: 'type', width: 16 },
      { header: 'Mode', key: 'mode', width: 12 },
      { header: 'Note', key: 'note', width: 28 },
      { header: 'Amount (₹)', key: 'amount', width: 16 }
    ];

    expenses.forEach(function(ex) {
      var timeStr = new Date(ex.createdAt).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
      });
      expSheet.addRow({
        date: ex.dateStr,
        time: timeStr,
        name: ex.rawName,
        type: ex.expenseType,
        mode: normalizePaymentMethod(ex.paymentMethod),
        note: ex.note || '-',
        amount: ex.amount
      });
    });

    var fileName = 'Bangla_Cafe_Ledger_' + (req.query.date || 'All') + '.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="' + fileName + '"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ error: 'Failed to export Excel' });
  }
});

// --- CLIENT FRONTEND ---
const CLIENT_APP_JS = `
var cart = {};
var activeMdItemId = null;
var pendingPaymentConfirm = null;
var ruqKarAccounts = [];
var selectedRuqKarId = null;
var inventoryItems = [];
var audioCtx = null;
var openingTimer = null;
var autoDismissTimer = null;
var soundEnabled = localStorage.getItem('cafe_pos_sound') !== '0';

function byId(id) { return document.getElementById(id); }
function setText(id, text) { var el = byId(id); if (el) el.textContent = text; }

function getTodayIST() {
  var now = new Date();
  var ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
}

function formatISTDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

// --- ACTIVITY-SPECIFIC TOUCH SOUND ENGINE (WEB AUDIO API) ---
function ensureAudioCtx() {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(ctx, opts) {
  var now = ctx.currentTime;
  var t = now + (opts.delay || 0);
  var osc = ctx.createOscillator();
  var gain = ctx.createGain();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freq || 440, t);
  if (opts.endFreq) {
    if (opts.linear) osc.frequency.linearRampToValueAtTime(opts.endFreq, t + (opts.dur || 0.08));
    else osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), t + (opts.dur || 0.08));
  }
  gain.gain.setValueAtTime(opts.vol || 0.14, t);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + (opts.dur || 0.08));
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + (opts.dur || 0.09));
}

function noiseBurst(ctx, opts) {
  var now = ctx.currentTime;
  var t = now + (opts.delay || 0);
  var dur = opts.dur || 0.18;
  var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  var buf = ctx.createBuffer(1, len, ctx.sampleRate);
  var data = buf.getChannelData(0);
  for (var i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, opts.decay || 1.4);
  }
  var src = ctx.createBufferSource();
  src.buffer = buf;

  var filter = ctx.createBiquadFilter();
  filter.type = opts.filterType || 'bandpass';
  filter.frequency.setValueAtTime(opts.freq || 900, t);
  if (opts.endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(80, opts.endFreq), t + dur);
  filter.Q.value = opts.q || 1.2;

  var g = ctx.createGain();
  g.gain.setValueAtTime(opts.vol || 0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(t);
}

function playActivitySound(activity, force) {
  if (!soundEnabled && !force) return;
  try {
    var ctx = ensureAudioCtx();
    if (!ctx) return;

    switch (activity) {
      case 'tap':
        tone(ctx, { type: 'triangle', freq: 540, endFreq: 860, dur: 0.055, vol: 0.18 });
        break;
      case 'add':
        tone(ctx, { type: 'sine', freq: 620, endFreq: 980, dur: 0.07, vol: 0.16 });
        break;
      case 'dec':
        tone(ctx, { type: 'triangle', freq: 380, endFreq: 190, dur: 0.08, vol: 0.16 });
        break;
      case 'md':
        tone(ctx, { type: 'sine', freq: 784, dur: 0.08, vol: 0.14, delay: 0 });
        tone(ctx, { type: 'sine', freq: 1046, dur: 0.12, vol: 0.14, delay: 0.06 });
        break;
      case 'clear':
        tone(ctx, { type: 'sawtooth', freq: 520, endFreq: 150, dur: 0.16, vol: 0.11 });
        break;
      case 'tab':
        tone(ctx, { type: 'sine', freq: 470, endFreq: 560, dur: 0.04, vol: 0.09 });
        break;
      case 'modal':
        tone(ctx, { type: 'triangle', freq: 340, endFreq: 480, dur: 0.05, vol: 0.1 });
        break;
      case 'lock':
        tone(ctx, { type: 'square', freq: 240, endFreq: 110, dur: 0.11, vol: 0.11 });
        tone(ctx, { type: 'triangle', freq: 140, endFreq: 75, dur: 0.14, vol: 0.16, delay: 0.07 });
        break;
      case 'error':
        tone(ctx, { type: 'sawtooth', freq: 155, endFreq: 130, dur: 0.14, vol: 0.16, delay: 0 });
        tone(ctx, { type: 'sawtooth', freq: 130, endFreq: 105, dur: 0.18, vol: 0.16, delay: 0.15 });
        break;
      case 'stockAdd':
        tone(ctx, { type: 'triangle', freq: 260, endFreq: 390, dur: 0.07, vol: 0.18, delay: 0 });
        tone(ctx, { type: 'triangle', freq: 390, endFreq: 585, dur: 0.09, vol: 0.18, delay: 0.075 });
        break;
      case 'stockAdjust':
        tone(ctx, { type: 'square', freq: 420, endFreq: 510, dur: 0.04, vol: 0.08 });
        break;
      case 'ruqKarCreate':
        tone(ctx, { type: 'sine', freq: 660, dur: 0.12, vol: 0.15, delay: 0 });
        tone(ctx, { type: 'sine', freq: 880, dur: 0.18, vol: 0.14, delay: 0.08 });
        break;
      case 'ruqKarAdd':
        noiseBurst(ctx, { filterType: 'bandpass', freq: 1600, endFreq: 900, dur: 0.07, vol: 0.16 });
        tone(ctx, { type: 'triangle', freq: 520, endFreq: 700, dur: 0.07, vol: 0.12, delay: 0.04 });
        break;
      case 'expense':
        tone(ctx, { type: 'sine', freq: 1250, dur: 0.06, vol: 0.14, delay: 0 });
        tone(ctx, { type: 'sine', freq: 920, dur: 0.1, vol: 0.13, delay: 0.065 });
        break;
      case 'tally':
        tone(ctx, { type: 'triangle', freq: 523, dur: 0.09, vol: 0.15, delay: 0 });
        tone(ctx, { type: 'triangle', freq: 659, dur: 0.09, vol: 0.15, delay: 0.08 });
        tone(ctx, { type: 'triangle', freq: 784, dur: 0.16, vol: 0.16, delay: 0.16 });
        break;
      case 'export':
        [587, 740, 880, 1175].forEach(function(f, idx) {
          tone(ctx, { type: 'sine', freq: f, dur: 0.11, vol: 0.12, delay: idx * 0.06 });
        });
        break;
      case 'delete':
        tone(ctx, { type: 'sawtooth', freq: 300, endFreq: 95, dur: 0.16, vol: 0.12 });
        break;
      case 'brandIntro':
        // Warm cafe chime + subtle fire whoosh on zoom-out reveal
        tone(ctx, { type: 'sine', freq: 523.25, dur: 0.22, vol: 0.16, delay: 0 });
        tone(ctx, { type: 'sine', freq: 659.25, dur: 0.25, vol: 0.16, delay: 0.12 });
        tone(ctx, { type: 'sine', freq: 783.99, dur: 0.35, vol: 0.17, delay: 0.24 });
        noiseBurst(ctx, { filterType: 'bandpass', freq: 480, endFreq: 1100, q: 1.5, dur: 0.45, decay: 1.4, vol: 0.22, delay: 0.1 });
        break;
      case 'fireBill':
      default:
        tone(ctx, { type: 'triangle', freq: 160, endFreq: 34, dur: 0.44, vol: 0.55 });
        noiseBurst(ctx, { filterType: 'bandpass', freq: 680, endFreq: 360, q: 1.4, dur: 0.62, decay: 1.35, vol: 0.72 });
        [880, 1320, 1760].forEach(function(freq, idx) {
          tone(ctx, { type: 'sawtooth', freq: freq, endFreq: freq * 1.18, dur: 0.16, vol: 0.13, delay: 0.05 + idx * 0.055 });
        });
        break;
    }
  } catch (e) {}
}

function playStrongFireBillSound() {
  playActivitySound('fireBill', false);
}

function updateSoundToggleBtn() {
  var btn = byId('sound-toggle-btn');
  if (!btn) return;
  btn.textContent = soundEnabled ? 'Sound: ON' : 'Sound: OFF';
  btn.classList.toggle('muted', !soundEnabled);
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem('cafe_pos_sound', soundEnabled ? '1' : '0');
  updateSoundToggleBtn();
  if (soundEnabled) {
    ensureAudioCtx();
    playActivitySound('tally', true);
    showToast('Touch sounds ON');
  } else {
    showToast('Touch sounds OFF');
  }
}

// --- BANGLA THE LAUNG ELAICHI CAFE ZOOM-OUT OPENING ---
function triggerOpeningBrandIntro() {
  var overlay = byId('brand-opening-overlay');
  var card = byId('brand-zoom-card');
  if (!overlay || !card) return;

  overlay.classList.add('open');
  card.classList.remove('zoom-out-run');
  void card.offsetWidth;
  card.classList.add('zoom-out-run');
  playActivitySound('brandIntro', false);

  clearTimeout(openingTimer);
  clearTimeout(autoDismissTimer);

  openingTimer = setTimeout(function() {
    card.classList.add('zoom-out-exit');
  }, 2400);

  autoDismissTimer = setTimeout(function() {
    dismissOpeningBrandIntro();
  }, 3100);
}

function dismissOpeningBrandIntro() {
  playActivitySound('tab');
  clearTimeout(openingTimer);
  clearTimeout(autoDismissTimer);
  var overlay = byId('brand-opening-overlay');
  var card = byId('brand-zoom-card');
  if (card) card.classList.remove('zoom-out-run', 'zoom-out-exit');
  if (overlay) overlay.classList.remove('open');
}

function unlockAppFlow(password) {
  var errEl = byId('lock-error');
  var btn = byId('lock-submit-btn');
  errEl.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Checking...';

  ensureAudioCtx();

  fetch('/api/unlock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: password })
  })
  .then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok || !data.success) throw new Error(data.error || 'Wrong password');
      return data;
    });
  })
  .then(function() {
    sessionStorage.setItem('cafe_pos_unlocked', '1');
    byId('lock-screen').classList.remove('open');
    triggerOpeningBrandIntro();
  })
  .catch(function(err) {
    playActivitySound('error', true);
    errEl.textContent = err.message || 'Invalid password';
    var card = byId('lock-card');
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
  })
  .finally(function() {
    btn.disabled = false;
    btn.textContent = 'Unlock Cafe';
  });
}

function lockApp() {
  playActivitySound('lock', true);
  sessionStorage.removeItem('cafe_pos_unlocked');
  dismissOpeningBrandIntro();
  byId('lock-password').value = '';
  byId('lock-error').textContent = '';
  byId('lock-screen').classList.add('open');
}

// --- INVENTORY HELPERS ---
function getStockRecord(menuId) {
  return inventoryItems.find(function(inv) { return inv.productKey === menuId; }) || null;
}

function getAvailableStock(menuId) {
  var rec = getStockRecord(menuId);
  return rec ? Number(rec.stockQty || 0) : null;
}

function populateInventorySelect() {
  var sel = byId('inv-product-select');
  if (!sel) return;
  sel.innerHTML = MENU_ITEMS.map(function(m) {
    return '<option value="' + m.id + '">' + m.name + ' ₹' + m.price + '</option>';
  }).join('');
}

function renderMenuGrid(containerId, onSelect, isPosCart) {
  var grid = byId(containerId);
  if (!grid) return;
  grid.innerHTML = '';

  MENU_ITEMS.forEach(function(item) {
    var stock = getAvailableStock(item.id);
    var inCartQty = (isPosCart && cart[item.id]) ? Number(cart[item.id].qty || 0) : 0;
    var effectiveLeft = stock !== null ? Math.max(0, stock - inCartQty) : null;
    var isOutOfStock = stock !== null && effectiveLeft <= 0;

    var stockBadge = '';
    if (stock !== null) {
      var cls = effectiveLeft <= 0 ? 'out' : (effectiveLeft <= 5 ? 'low' : 'ok');
      var label = effectiveLeft <= 0 ? 'OUT OF STOCK' : ('Stock: ' + effectiveLeft);
      stockBadge = '<span class="item-stock ' + cls + '">' + label + '</span>';
    }

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-btn' + (isOutOfStock ? ' out-of-stock' : '');
    btn.disabled = isOutOfStock;
    btn.innerHTML =
      '<span class="item-name">' + item.name + '</span>' +
      '<span class="item-price">₹' + item.price + '</span>' +
      stockBadge;

    btn.addEventListener('click', function() {
      if (isOutOfStock) {
        playActivitySound('error');
        showToast(item.name + ' ₹' + item.price + ' is Out of Stock!');
        return;
      }
      playActivitySound('tap');
      onSelect(item);
    });

    grid.appendChild(btn);
  });
}

function renderAllMenus() {
  renderMenuGrid('menu-grid', addToCart, true);
  renderMenuGrid('rk-menu-grid', addItemToSelectedRuqKar, false);
}

// --- POS CART ---
function addToCart(item) {
  var stock = getAvailableStock(item.id);
  var currentQty = cart[item.id] ? cart[item.id].qty : 0;

  if (stock !== null && currentQty + 1 > stock) {
    playActivitySound('error');
    showToast('Out of stock! Only ' + stock + ' available.');
    return;
  }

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
  renderAllMenus();
}

function updateQty(id, delta) {
  if (!cart[id]) return;
  if (delta > 0) {
    var stock = getAvailableStock(id);
    if (stock !== null && cart[id].qty + delta > stock) {
      playActivitySound('error');
      showToast('Max stock reached (' + stock + ')');
      return;
    }
    playActivitySound('add');
  } else {
    playActivitySound('dec');
  }
  cart[id].qty += delta;
  if (cart[id].qty <= 0) {
    delete cart[id];
  } else {
    var gross = cart[id].price * cart[id].qty;
    if (cart[id].markdown > gross) cart[id].markdown = gross;
  }
  renderCart();
  renderAllMenus();
}

function clearCart() {
  playActivitySound('clear');
  cart = {};
  renderCart();
  renderAllMenus();
}

function renderCart() {
  var container = byId('cart-items');
  var saveBtn = byId('save-btn');
  if (!container || !saveBtn) return;

  var keys = Object.keys(cart);
  if (keys.length === 0) {
    container.innerHTML = '<div class="cart-empty">Tap any item to add to bill</div>';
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
      ? ('₹' + sub + ' <span class="md-tag">(-₹' + md + ' MD)</span>')
      : ('₹' + sub);

    html += '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + item.name + ' ₹' + item.price + '</span>' +
        '<span class="cart-row-sub">' + subText + '</span>' +
      '</div>' +
      '<button type="button" class="md-btn ' + (md > 0 ? 'has-md' : '') + '" data-action="md" data-id="' + item.id + '">' +
        (md > 0 ? ('-₹' + md) : 'MD') +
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

function openMdModal(id) {
  var item = cart[id];
  if (!item) return;
  playActivitySound('modal');
  activeMdItemId = id;
  var gross = item.price * item.qty;
  var curMd = Number(item.markdown || 0);
  setText('md-modal-title', 'Discount: ' + item.name + ' ₹' + item.price);
  setText('md-modal-meta', 'Gross: ₹' + gross + ' | Current MD: ₹' + curMd);
  document.querySelectorAll('.md-num-btn').forEach(function(btn) {
    var val = Number(btn.getAttribute('data-val'));
    btn.classList.toggle('selected', val === curMd);
    btn.disabled = val > gross;
  });
  byId('md-modal-backdrop').classList.add('open');
}

function closeMdModal() {
  playActivitySound('modal');
  activeMdItemId = null;
  byId('md-modal-backdrop').classList.remove('open');
}

function applyMarkdownValue(val) {
  playActivitySound(val > 0 ? 'md' : 'dec');
  if (!activeMdItemId || !cart[activeMdItemId]) return closeMdModal();
  var item = cart[activeMdItemId];
  var gross = item.price * item.qty;
  item.markdown = Math.min(gross, Math.max(0, Number(val) || 0));
  closeMdModal();
  renderCart();
}

function openPaymentModal(config) {
  playActivitySound('modal');
  pendingPaymentConfirm = config;
  setText('pay-modal-title', config.title || 'Select Payment Mode');
  setText('pay-modal-meta', config.meta || 'Choose Cash or UPI before saving');
  byId('pay-modal-backdrop').classList.add('open');
}

function closePaymentModal() {
  playActivitySound('modal');
  pendingPaymentConfirm = null;
  byId('pay-modal-backdrop').classList.remove('open');
}

function handlePaymentChoice(method) {
  playActivitySound(method === 'UPI' ? 'tab' : 'add');
  var cfg = pendingPaymentConfirm;
  closePaymentModal();
  if (cfg && typeof cfg.onSelect === 'function') cfg.onSelect(method);
}

function saveToLedger() {
  var keys = Object.keys(cart);
  if (keys.length === 0) return;

  var items = keys.map(function(k) {
    var it = cart[k];
    var gross = it.price * it.qty;
    var md = Math.min(gross, Number(it.markdown || 0));
    return {
      id: it.id,
      name: it.name,
      price: it.price,
      qty: it.qty,
      markdown: md,
      subtotal: gross - md
    };
  });

  var totalAmt = items.reduce(function(s, i) { return s + i.subtotal; }, 0);
  var totalUnits = items.reduce(function(s, i) { return s + i.qty; }, 0);

  openPaymentModal({
    title: 'Save Bill — ₹' + totalAmt + ' (' + totalUnits + ' items)',
    meta: 'Select Cash or UPI to save in Ledger:',
    onSelect: function(method) {
      var saveBtn = byId('save-btn');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      fetch('/api/ledger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items, paymentMethod: method })
      })
      .then(function(res) {
        return res.json().then(function(data) {
          if (!res.ok) throw new Error(data.error || 'Failed to save');
          return data;
        });
      })
      .then(function() {
        playStrongFireBillSound();
        clearCart();
        loadInventory();
        showToast('Bill saved (' + method + ')!');
      })
      .catch(function(err) {
        playActivitySound('error');
        showToast(err.message || 'Error saving bill');
      })
      .finally(function() {
        saveBtn.textContent = 'Save to Ledger';
        saveBtn.disabled = Object.keys(cart).length === 0;
      });
    }
  });
}

// --- INVENTORY ---
function loadInventory() {
  fetch('/api/inventory')
    .then(function(res) { return res.json(); })
    .then(function(data) {
      inventoryItems = data.inventory || [];
      renderInventoryTable();
      renderAllMenus();
    })
    .catch(function() { showToast('Failed to load inventory'); });
}

function renderInventoryTable() {
  var tbody = byId('inventory-body');
  var totalUnits = 0;
  var outCount = 0;

  inventoryItems.forEach(function(it) {
    var q = Number(it.stockQty || 0);
    totalUnits += q;
    if (q <= 0) outCount += 1;
  });

  setText('inv-stat-skus', String(inventoryItems.length));
  setText('inv-stat-units', String(totalUnits));
  setText('inv-stat-out', String(outCount));

  if (!tbody) return;
  if (inventoryItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:20px;">No inventory items added yet. Add stock above to track & enforce stock limits.</td></tr>';
    return;
  }

  tbody.innerHTML = inventoryItems.map(function(it) {
    var q = Number(it.stockQty || 0);
    var badge = q <= 0
      ? '<span class="badge-danger">OUT OF STOCK</span>'
      : (q <= 5 ? '<span class="badge-warn">LOW (' + q + ')</span>' : '<span class="badge-ok">IN STOCK</span>');

    return '<tr>' +
      '<td><strong>' + it.productName + ' ₹' + it.price + '</strong></td>' +
      '<td><strong style="font-size:1rem;">' + q + '</strong></td>' +
      '<td>' + badge + '</td>' +
      '<td style="color:#94a3b8;">' + (it.note || '-') + '</td>' +
      '<td style="white-space:nowrap;">' +
        '<button type="button" class="qty-btn" style="display:inline-flex;margin-right:6px;" data-inv-adj="-1" data-inv-id="' + it._id + '" data-cur="' + q + '">-</button>' +
        '<button type="button" class="qty-btn" style="display:inline-flex;" data-inv-adj="1" data-inv-id="' + it._id + '" data-cur="' + q + '">+</button>' +
      '</td>' +
      '<td><button type="button" class="del-btn" data-inv-del="' + it._id + '">Remove</button></td>' +
    '</tr>';
  }).join('');
}

function handleAddInventory(e) {
  e.preventDefault();
  var product = byId('inv-product-select').value;
  var qty = parseInt(byId('inv-qty').value, 10);
  var note = byId('inv-note').value.trim();
  var dateStr = byId('inv-date').value || getTodayIST();

  if (!product || isNaN(qty) || qty <= 0) {
    playActivitySound('error');
    showToast('Enter valid stock quantity');
    return;
  }

  fetch('/api/inventory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: product, qty: qty, note: note, dateStr: dateStr })
  })
  .then(function(res) { return res.json(); })
  .then(function(data) {
    if (!data.success) throw new Error(data.error || 'Failed');
    playActivitySound('stockAdd');
    byId('inv-qty').value = '';
    byId('inv-note').value = '';
    loadInventory();
    showToast('Stock updated!');
  })
  .catch(function(err) { playActivitySound('error'); showToast(err.message); });
}

// --- RUQ_KAR (CREDIT) ---
function loadRuqKar() {
  var statusFilter = (byId('rk-status-filter') && byId('rk-status-filter').value) || 'OPEN';
  fetch('/api/ruq-kar?status=' + encodeURIComponent(statusFilter))
    .then(function(res) { return res.json(); })
    .then(function(data) {
      ruqKarAccounts = data.accounts || [];
      if (!selectedRuqKarId && ruqKarAccounts.length > 0) {
        selectedRuqKarId = ruqKarAccounts[0]._id;
      }
      renderRuqKarUI();
    })
    .catch(function() { showToast('Failed to load Ruq_Kar'); });
}

function getSelectedRuqKar() {
  if (!selectedRuqKarId) return null;
  return ruqKarAccounts.find(function(a) { return String(a._id) === String(selectedRuqKarId); }) || null;
}

function renderRuqKarUI() {
  var openAccounts = ruqKarAccounts.filter(function(a) { return a.status === 'OPEN'; });
  var totalDue = openAccounts.reduce(function(s, a) { return s + Number(a.totalAmount || 0); }, 0);
  var totalUnits = openAccounts.reduce(function(s, a) { return s + Number(a.totalQty || 0); }, 0);

  setText('rk-stat-customers', String(openAccounts.length));
  setText('rk-stat-qty', String(totalUnits));
  setText('rk-stat-due', '₹' + totalDue);

  var chipsEl = byId('rk-customer-chips');
  if (ruqKarAccounts.length === 0) {
    chipsEl.innerHTML = '<div class="cart-empty" style="padding:8px 0;">No Ruq_Kar tabs in this view.</div>';
  } else {
    chipsEl.innerHTML = ruqKarAccounts.map(function(acc) {
      var active = String(acc._id) === String(selectedRuqKarId);
      var tag = acc.status === 'SETTLED' ? ' (Settled)' : '';
      return '<button type="button" class="rk-chip ' + (active ? 'selected' : '') + '" data-rk-id="' + acc._id + '">' +
        '<span>' + acc.customerName + tag + '</span>' +
        '<span class="rk-chip-amt">₹' + Number(acc.totalAmount || 0) + '</span>' +
      '</button>';
    }).join('');
  }

  var activeAcc = getSelectedRuqKar();
  var itemsEl = byId('rk-active-items');
  var settleBtn = byId('rk-settle-btn');
  var dropBtn = byId('rk-delete-acc-btn');

  if (!activeAcc) {
    setText('rk-active-title', 'Select or Add Customer');
    itemsEl.innerHTML = '<div class="cart-empty">Select a customer tab first</div>';
    setText('rk-active-qty', '0');
    setText('rk-active-total', '0');
    settleBtn.disabled = true;
    dropBtn.disabled = true;
    return;
  }

  setText('rk-active-title', activeAcc.customerName + (activeAcc.phone ? ' (' + activeAcc.phone + ')' : '') + (activeAcc.status === 'SETTLED' ? ' • SETTLED' : ''));
  dropBtn.disabled = false;

  if (!activeAcc.items || activeAcc.items.length === 0) {
    itemsEl.innerHTML = '<div class="cart-empty">Tap any item on left to add to ' + activeAcc.customerName + ' (deducts stock immediately)</div>';
    setText('rk-active-qty', '0');
    setText('rk-active-total', '0');
    settleBtn.disabled = true;
    return;
  }

  itemsEl.innerHTML = activeAcc.items.map(function(it, idx) {
    var stamp = formatISTDateTime(it.addedAt);
    return '<div class="cart-row">' +
      '<div class="cart-row-info">' +
        '<span class="cart-row-title">' + it.name + ' ₹' + it.price + ' × ' + it.qty + ' = ₹' + it.subtotal + '</span>' +
        '<span class="cart-row-sub">Added: ' + stamp + '</span>' +
      '</div>' +
      '<div class="qty-controls">' +
        '<button type="button" class="qty-btn" data-rk-act="dec" data-idx="' + idx + '">-</button>' +
        '<span class="qty-val">' + it.qty + '</span>' +
        '<button type="button" class="qty-btn" data-rk-act="inc" data-idx="' + idx + '">+</button>' +
      '</div>' +
    '</div>';
  }).join('');

  setText('rk-active-qty', String(activeAcc.totalQty || 0));
  setText('rk-active-total', String(activeAcc.totalAmount || 0));
  settleBtn.disabled = activeAcc.status === 'SETTLED' || Number(activeAcc.totalQty || 0) <= 0;
}

function handleCreateRuqKar(e) {
  e.preventDefault();
  var customerName = byId('rk-customer-name').value.trim();
  var phone = byId('rk-customer-phone').value.trim();
  if (!customerName) return;

  fetch('/api/ruq-kar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: customerName, phone: phone })
  })
  .then(function(res) { return res.json(); })
  .then(function(data) {
    if (!data.success) throw new Error(data.error || 'Failed');
    playActivitySound('ruqKarCreate');
    byId('rk-customer-name').value = '';
    byId('rk-customer-phone').value = '';
    selectedRuqKarId = data.account._id;
    byId('rk-status-filter').value = 'OPEN';
    loadRuqKar();
    showToast('Ruq_Kar opened for ' + customerName);
  })
  .catch(function(err) { playActivitySound('error'); showToast(err.message); });
}

function addItemToSelectedRuqKar(item) {
  var acc = getSelectedRuqKar();
  if (!acc || acc.status === 'SETTLED') {
    playActivitySound('error');
    showToast('Select or add an OPEN Ruq_Kar customer first!');
    return;
  }

  fetch('/api/ruq-kar/' + acc._id + '/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ itemId: item.id, name: item.name, price: item.price, qty: 1 }]
    })
  })
  .then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok) throw new Error(data.error || 'Out of stock');
      return data;
    });
  })
  .then(function() {
    playActivitySound('ruqKarAdd');
    loadRuqKar();
    loadInventory();
    showToast('Added ' + item.name + ' ₹' + item.price + ' to ' + acc.customerName);
  })
  .catch(function(err) { playActivitySound('error'); showToast(err.message); });
}

function adjustRuqKarItem(idx, delta) {
  var acc = getSelectedRuqKar();
  if (!acc) return;
  playActivitySound(delta > 0 ? 'add' : 'dec');

  fetch('/api/ruq-kar/' + acc._id + '/items/' + idx, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ delta: delta })
  })
  .then(function(res) {
    return res.json().then(function(data) {
      if (!res.ok) throw new Error(data.error || 'Failed');
      return data;
    });
  })
  .then(function() {
    loadRuqKar();
    loadInventory();
  })
  .catch(function(err) { playActivitySound('error'); showToast(err.message); });
}

function settleRuqKar() {
  var acc = getSelectedRuqKar();
  if (!acc || acc.totalQty <= 0) return;

  openPaymentModal({
    title: 'Settle ' + acc.customerName + ' — ₹' + acc.totalAmount,
    meta: 'Select Cash or UPI to save into Ledger:',
    onSelect: function(method) {
      fetch('/api/ruq-kar/' + acc._id + '/settle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod: method })
      })
      .then(function(res) { return res.json(); })
      .then(function(data) {
        if (!data.success) throw new Error(data.error || 'Settle failed');
        playStrongFireBillSound();
        selectedRuqKarId = null;
        loadRuqKar();
        showToast('Settled ' + acc.customerName + ' (' + method + ')!');
      })
      .catch(function(err) { playActivitySound('error'); showToast(err.message); });
    }
  });
}

function dropRuqKar() {
  var acc = getSelectedRuqKar();
  if (!acc) return;
  playActivitySound('modal');
  if (!confirm('Delete ' + acc.customerName + ' Ruq_Kar tab?')) return;

  playActivitySound('delete');
  fetch('/api/ruq-kar/' + acc._id, { method: 'DELETE' })
    .then(function() {
      selectedRuqKarId = null;
      loadRuqKar();
      loadInventory();
      showToast('Ruq_Kar removed');
    });
}

// --- EXPENSES ---
function loadExpenses() {
  var dateVal = byId('exp-filter-date').value;
  var query = dateVal ? ('?date=' + encodeURIComponent(dateVal)) : '';

  fetch('/api/expenses' + query)
    .then(function(res) { return res.json(); })
    .then(function(data) {
      var list = data.expenses || [];
      var total = 0, cash = 0, upi = 0;

      list.forEach(function(e) {
        var amt = Number(e.amount || 0);
        total += amt;
        if (e.paymentMethod === 'UPI') upi += amt;
        else cash += amt;
      });

      setText('exp-stat-total', '₹' + total);
      setText('exp-stat-cash', '₹' + cash);
      setText('exp-stat-upi', '₹' + upi);

      var tbody = byId('expense-body');
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:20px;">No expenses recorded for this selection.</td></tr>';
        return;
      }

      tbody.innerHTML = list.map(function(ex) {
        var stamp = formatISTDateTime(ex.createdAt);
        var modeBadge = ex.paymentMethod === 'UPI'
          ? '<span class="badge-upi">UPI</span>'
          : '<span class="badge-cash">CASH</span>';

        return '<tr>' +
          '<td style="white-space:nowrap;">' + stamp + '</td>' +
          '<td><strong>' + ex.rawName + '</strong></td>' +
          '<td>' + modeBadge + '</td>' +
          '<td>' + (ex.expenseType || 'Operational') + '</td>' +
          '<td style="color:#f87171;font-weight:700;">₹' + ex.amount + '</td>' +
          '<td><button type="button" class="del-btn" data-exp-del="' + ex._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    });
}

function handleAddExpense(e) {
  e.preventDefault();
  var rawName = byId('exp-name').value.trim();
  var amount = parseFloat(byId('exp-amount').value);
  var paymentMethod = byId('exp-payment-mode').value;
  var note = byId('exp-note').value.trim();
  var dateStr = byId('exp-date').value || getTodayIST();

  if (!rawName || isNaN(amount) || amount <= 0) {
    playActivitySound('error');
    showToast('Enter valid expense name and amount');
    return;
  }

  fetch('/api/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rawName: rawName,
      amount: amount,
      paymentMethod: paymentMethod,
      note: note,
      dateStr: dateStr
    })
  })
  .then(function(res) { return res.json(); })
  .then(function(data) {
    if (!data.success) throw new Error(data.error || 'Failed');
    playActivitySound('expense');
    byId('exp-name').value = '';
    byId('exp-amount').value = '';
    byId('exp-note').value = '';
    loadExpenses();
    showToast('Expense saved (' + paymentMethod + ')!');
  })
  .catch(function(err) { playActivitySound('error'); showToast(err.message); });
}

// --- LEDGER ---
function buildLedgerQuery() {
  var params = [];
  var d = byId('filter-date').value;
  var f = byId('filter-from-time').value;
  var t = byId('filter-to-time').value;
  if (d) params.push('date=' + encodeURIComponent(d));
  if (f) params.push('fromTime=' + encodeURIComponent(f));
  if (t) params.push('toTime=' + encodeURIComponent(t));
  return params.length ? ('?' + params.join('&')) : '';
}

function loadLedger() {
  fetch('/api/ledger' + buildLedgerQuery())
    .then(function(res) { return res.json(); })
    .then(function(data) {
      var entries = data.entries || [];
      var totalRev = 0, cashRev = 0, upiRev = 0, totalQty = 0;

      entries.forEach(function(e) {
        var amt = Number(e.totalAmount || 0);
        totalRev += amt;
        totalQty += Number(e.totalQty || 0);
        if (e.paymentMethod === 'UPI') upiRev += amt;
        else cashRev += amt;
      });

      setText('stat-entries', String(entries.length));
      setText('stat-qty', String(totalQty));
      setText('stat-revenue', '₹' + totalRev);
      setText('stat-cash-rev', '₹' + cashRev);
      setText('stat-upi-rev', '₹' + upiRev);

      var tbody = byId('ledger-body');
      if (entries.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#94a3b8;padding:24px;">No bills recorded for this selection.</td></tr>';
        return;
      }

      tbody.innerHTML = entries.map(function(entry) {
        var stamp = formatISTDateTime(entry.createdAt);
        var modeBadge = entry.paymentMethod === 'UPI'
          ? '<span class="badge-upi">UPI</span>'
          : '<span class="badge-cash">CASH</span>';

        var srcLabel = entry.source === 'RUQ_KAR'
          ? ('<span style="color:#f59e0b;font-size:0.75rem;display:block;">Ruq_Kar: ' + (entry.customerName || '') + '</span>')
          : '';

        var pills = (entry.items || []).map(function(i) {
          var md = Number(i.markdown || 0);
          return '<span class="pill">' + i.name + ' ₹' + i.price + ' × ' + i.qty +
            (md > 0 ? ' (-₹' + md + ')' : '') + ' = ₹' + i.subtotal + '</span>';
        }).join('');

        return '<tr>' +
          '<td><strong>' + (entry.billNo || '-') + '</strong>' + srcLabel + '</td>' +
          '<td style="white-space:nowrap;">' + stamp + '</td>' +
          '<td>' + modeBadge + '</td>' +
          '<td><div class="item-pills">' + pills + '</div></td>' +
          '<td><strong>' + entry.totalQty + '</strong></td>' +
          '<td style="color:#f59e0b;font-weight:700;">₹' + entry.totalAmount + '</td>' +
          '<td><button type="button" class="del-btn" data-ledger-del="' + entry._id + '">Delete</button></td>' +
        '</tr>';
      }).join('');
    });
}

function exportExcel() {
  playActivitySound('export');
  var btn = byId('export-excel-btn');
  btn.disabled = true;
  btn.textContent = 'Exporting...';
  fetch('/api/ledger/export' + buildLedgerQuery())
    .then(function(res) { return res.blob(); })
    .then(function(blob) {
      var url = window.URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'Bangla_Cafe_Ledger_' + (byId('filter-date').value || 'All') + '.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast('Excel downloaded!');
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Export Excel (.xlsx)';
    });
}

// --- DAILY TALLY ---
var currentTallySummary = { cashSale: 0, upiSale: 0, cashExpense: 0, upiExpense: 0 };

function loadTally() {
  var dateStr = byId('tally-date').value || getTodayIST();
  fetch('/api/tally?date=' + encodeURIComponent(dateStr))
    .then(function(res) { return res.json(); })
    .then(function(data) {
      currentTallySummary = data.summary || { cashSale: 0, upiSale: 0, cashExpense: 0, upiExpense: 0 };
      var t = data.tally || {};
      byId('tally-ob-cash').value = t.openingCash || 0;
      byId('tally-ob-upi').value = t.openingUpi || 0;
      byId('tally-physical-cash').value = (t.physicalCashCounted !== null && t.physicalCashCounted !== undefined) ? t.physicalCashCounted : '';
      byId('tally-note').value = t.note || '';
      recalcTallyView();
    });
}

function recalcTallyView() {
  var obCash = parseFloat(byId('tally-ob-cash').value) || 0;
  var obUpi = parseFloat(byId('tally-ob-upi').value) || 0;
  var physRaw = byId('tally-physical-cash').value;
  var hasPhys = physRaw !== '';
  var physCash = parseFloat(physRaw) || 0;

  var cashSale = Number(currentTallySummary.cashSale || 0);
  var upiSale = Number(currentTallySummary.upiSale || 0);
  var cashExp = Number(currentTallySummary.cashExpense || 0);
  var upiExp = Number(currentTallySummary.upiExpense || 0);

  var cashInHand = obCash + cashSale - cashExp;
  var upiInHand = obUpi + upiSale - upiExp;
  var totalInHand = cashInHand + upiInHand;

  setText('tally-cash-sale', '₹' + cashSale.toFixed(2));
  setText('tally-upi-sale', '₹' + upiSale.toFixed(2));
  setText('tally-cash-exp', '₹' + cashExp.toFixed(2));
  setText('tally-upi-exp', '₹' + upiExp.toFixed(2));
  setText('tally-cash-hand', '₹' + cashInHand.toFixed(2));
  setText('tally-upi-hand', '₹' + upiInHand.toFixed(2));
  setText('tally-total-hand', '₹' + totalInHand.toFixed(2));

  var diffEl = byId('tally-cash-diff');
  if (!hasPhys) {
    diffEl.textContent = '-';
    diffEl.style.color = '#94a3b8';
  } else {
    var diff = physCash - cashInHand;
    diffEl.textContent = (diff > 0 ? '+' : '') + '₹' + diff.toFixed(2);
    diffEl.style.color = Math.abs(diff) < 0.01 ? '#10b981' : (diff > 0 ? '#38bdf8' : '#ef4444');
  }
}

function saveTally(e) {
  e.preventDefault();
  var dateStr = byId('tally-date').value || getTodayIST();
  var payload = {
    dateStr: dateStr,
    openingCash: parseFloat(byId('tally-ob-cash').value) || 0,
    openingUpi: parseFloat(byId('tally-ob-upi').value) || 0,
    physicalCashCounted: byId('tally-physical-cash').value === '' ? null : parseFloat(byId('tally-physical-cash').value),
    note: byId('tally-note').value.trim()
  };

  fetch('/api/tally', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
  .then(function(res) { return res.json(); })
  .then(function() {
    playActivitySound('tally');
    loadTally();
    showToast('Daily Tally & Opening Balance saved!');
  });
}

function resetNewDayOB() {
  playActivitySound('modal');
  var dateStr = byId('tally-date').value || getTodayIST();
  var newObCash = prompt('Enter New Day Opening Cash Balance (₹):', '0');
  if (newObCash === null) return;
  var obVal = parseFloat(newObCash) || 0;

  byId('tally-ob-cash').value = obVal;
  byId('tally-ob-upi').value = 0;
  byId('tally-physical-cash').value = '';
  byId('tally-note').value = 'New day opening balance reset';

  fetch('/api/tally', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateStr: dateStr,
      openingCash: obVal,
      openingUpi: 0,
      physicalCashCounted: null,
      note: 'New day opening balance reset'
    })
  })
  .then(function() {
    playActivitySound('tally');
    loadTally();
    showToast('Day reset with Opening Balance ₹' + obVal);
  });
}

// --- NAVIGATION & EVENTS ---
function switchTab(tab) {
  playActivitySound('tab');
  ['pos', 'inventory', 'ruq-kar', 'expenses', 'ledger', 'tally'].forEach(function(t) {
    var btn = byId('tab-' + t);
    var view = byId(t + '-view');
    if (btn) btn.classList.toggle('active', t === tab);
    if (view) view.classList.toggle('active', t === tab);
  });

  if (tab === 'pos') loadInventory();
  if (tab === 'inventory') loadInventory();
  if (tab === 'ruq-kar') { loadInventory(); loadRuqKar(); }
  if (tab === 'expenses') loadExpenses();
  if (tab === 'ledger') loadLedger();
  if (tab === 'tally') loadTally();
}

function showToast(msg) {
  var t = byId('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(function() { t.classList.remove('show'); }, 2400);
}

function loadOpeningInfo() {
  fetch('/api/opening-info')
    .then(function(res) { return res.json(); })
    .then(function(info) {
      if (info && info.openingDate) {
        setText('opening-badge', 'Opened: ' + info.openingDate);
      }
      if (info && typeof info.ledgerTotal === 'number') {
        setText('db-count-badge', 'DB: ' + info.ledgerTotal + ' bills · ' + info.expenseTotal + ' exp · ' + info.ruqKarOpen + ' open credit');
      }
    })
    .catch(function() {});
}

document.addEventListener('DOMContentLoaded', function() {
  var today = getTodayIST();
  byId('inv-date').value = today;
  byId('exp-date').value = today;
  // Default Ledger & Expenses to ALL dates so recorded data from 10 Dec 2026 shows immediately
  byId('exp-filter-date').value = '';
  byId('filter-date').value = '';
  byId('tally-date').value = '2026-12-10';

  updateSoundToggleBtn();
  loadOpeningInfo();
  populateInventorySelect();
  renderAllMenus();
  renderCart();
  loadInventory();

  if (sessionStorage.getItem('cafe_pos_unlocked') !== '1') {
    byId('lock-screen').classList.add('open');
  }
  byId('lock-form').addEventListener('submit', function(e) {
    e.preventDefault();
    unlockAppFlow(byId('lock-password').value);
  });
  byId('lock-app-btn').addEventListener('click', lockApp);
  byId('sound-toggle-btn').addEventListener('click', toggleSound);
  byId('brand-enter-btn').addEventListener('click', dismissOpeningBrandIntro);

  document.querySelectorAll('select').forEach(function(sel) {
    sel.addEventListener('change', function() { playActivitySound('tab'); });
  });

  ['pos', 'inventory', 'ruq-kar', 'expenses', 'ledger', 'tally'].forEach(function(t) {
    byId('tab-' + t).addEventListener('click', function() { switchTab(t); });
  });

  byId('clear-btn').addEventListener('click', clearCart);
  byId('save-btn').addEventListener('click', saveToLedger);
  byId('pay-upi-btn').addEventListener('click', function() { handlePaymentChoice('UPI'); });
  byId('pay-cash-btn').addEventListener('click', function() { handlePaymentChoice('CASH'); });
  byId('pay-cancel-btn').addEventListener('click', closePaymentModal);

  document.querySelectorAll('.md-num-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (!btn.disabled) applyMarkdownValue(Number(btn.getAttribute('data-val')));
    });
  });
  byId('md-clear-btn').addEventListener('click', function() { applyMarkdownValue(0); });
  byId('md-close-btn').addEventListener('click', closeMdModal);

  byId('cart-items').addEventListener('click', function(e) {
    var mdBtn = e.target.closest('.md-btn');
    if (mdBtn) return openMdModal(mdBtn.getAttribute('data-id'));
    var qBtn = e.target.closest('.qty-btn');
    if (qBtn) updateQty(qBtn.getAttribute('data-id'), qBtn.getAttribute('data-action') === 'inc' ? 1 : -1);
  });

  byId('inventory-form').addEventListener('submit', handleAddInventory);
  byId('inventory-body').addEventListener('click', function(e) {
    var adj = e.target.closest('[data-inv-adj]');
    if (adj) {
      var id = adj.getAttribute('data-inv-id');
      var cur = Number(adj.getAttribute('data-cur') || 0);
      var delta = Number(adj.getAttribute('data-inv-adj'));
      playActivitySound('stockAdjust');
      fetch('/api/inventory/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stockQty: Math.max(0, cur + delta) })
      }).then(loadInventory);
      return;
    }
    var del = e.target.closest('[data-inv-del]');
    if (del) {
      playActivitySound('modal');
      if (confirm('Remove item from stock tracking?')) {
        playActivitySound('delete');
        fetch('/api/inventory/' + del.getAttribute('data-inv-del'), { method: 'DELETE' }).then(loadInventory);
      }
    }
  });

  byId('rk-create-form').addEventListener('submit', handleCreateRuqKar);
  byId('rk-status-filter').addEventListener('change', function() {
    selectedRuqKarId = null;
    loadRuqKar();
  });
  byId('rk-customer-chips').addEventListener('click', function(e) {
    var chip = e.target.closest('.rk-chip');
    if (chip) {
      playActivitySound('tab');
      selectedRuqKarId = chip.getAttribute('data-rk-id');
      renderRuqKarUI();
    }
  });
  byId('rk-active-items').addEventListener('click', function(e) {
    var btn = e.target.closest('[data-rk-act]');
    if (btn) {
      adjustRuqKarItem(Number(btn.getAttribute('data-idx')), btn.getAttribute('data-rk-act') === 'inc' ? 1 : -1);
    }
  });
  byId('rk-settle-btn').addEventListener('click', settleRuqKar);
  byId('rk-delete-acc-btn').addEventListener('click', dropRuqKar);

  byId('expense-form').addEventListener('submit', handleAddExpense);
  byId('exp-filter-date').addEventListener('change', function() { playActivitySound('tab'); loadExpenses(); });
  byId('exp-10dec-btn').addEventListener('click', function() { playActivitySound('tab'); byId('exp-filter-date').value = '2026-12-10'; loadExpenses(); });
  byId('exp-all-btn').addEventListener('click', function() { playActivitySound('tab'); byId('exp-filter-date').value = ''; loadExpenses(); });
  byId('expense-body').addEventListener('click', function(e) {
    var del = e.target.closest('[data-exp-del]');
    if (del) {
      playActivitySound('modal');
      if (confirm('Delete this expense?')) {
        playActivitySound('delete');
        fetch('/api/expenses/' + del.getAttribute('data-exp-del'), { method: 'DELETE' }).then(loadExpenses);
      }
    }
  });

  byId('filter-date').addEventListener('change', function() { playActivitySound('tab'); loadLedger(); });
  byId('filter-from-time').addEventListener('change', function() { playActivitySound('tab'); loadLedger(); });
  byId('filter-to-time').addEventListener('change', function() { playActivitySound('tab'); loadLedger(); });
  byId('filter-10dec-btn').addEventListener('click', function() {
    playActivitySound('tab');
    byId('filter-date').value = '2026-12-10';
    byId('filter-from-time').value = '';
    byId('filter-to-time').value = '';
    loadLedger();
  });
  byId('reset-date-btn').addEventListener('click', function() {
    playActivitySound('tab');
    byId('filter-date').value = '';
    byId('filter-from-time').value = '';
    byId('filter-to-time').value = '';
    loadLedger();
  });
  byId('export-excel-btn').addEventListener('click', exportExcel);
  byId('ledger-body').addEventListener('click', function(e) {
    var del = e.target.closest('[data-ledger-del]');
    if (del) {
      playActivitySound('modal');
      if (confirm('Delete this bill from ledger?')) {
        playActivitySound('delete');
        fetch('/api/ledger/' + del.getAttribute('data-ledger-del'), { method: 'DELETE' }).then(loadLedger);
      }
    }
  });

  byId('tally-date').addEventListener('change', function() { playActivitySound('tab'); loadTally(); });
  ['tally-ob-cash', 'tally-ob-upi', 'tally-physical-cash'].forEach(function(id) {
    byId(id).addEventListener('input', recalcTallyView);
  });
  byId('tally-form').addEventListener('submit', saveTally);
  byId('tally-reset-ob-btn').addEventListener('click', resetNewDayOB);
});
`;

app.get('/app.js', function(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send('var MENU_ITEMS = ' + JSON.stringify(MENU_ITEMS) + ';\n' + CLIENT_APP_JS);
});

app.get('/', function(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${CAFE_BRAND} — POS & Ledger</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #162032;
      --surface-light: #26334d;
      --border: rgba(255, 255, 255, 0.1);
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --accent: #f59e0b;
      --success: #10b981;
      --upi: #38bdf8;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; -webkit-tap-highlight-color: transparent; }
    body { background: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; }

    /* PASSWORD GATE */
    .lock-screen {
      position: fixed; inset: 0; z-index: 999;
      background: radial-gradient(circle at 50% 20%, rgba(245, 158, 11, 0.22), #050811 72%);
      display: none; align-items: center; justify-content: center; padding: 20px;
    }
    .lock-screen.open { display: flex; }
    .lock-card {
      width: 100%; max-width: 380px;
      background: rgba(22, 32, 50, 0.96);
      border: 1px solid rgba(245, 158, 11, 0.45);
      border-radius: 20px; padding: 26px 22px; text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    }
    .lock-badge { display: inline-block; background: rgba(245,158,11,0.16); color: var(--accent); border: 1px solid rgba(245,158,11,0.35); padding: 4px 12px; border-radius: 999px; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.8px; margin-bottom: 12px; }
    .lock-title { font-size: 1.35rem; font-weight: 900; color: #fff; margin-bottom: 6px; line-height: 1.25; }
    .lock-sub { font-size: 0.85rem; color: var(--text-muted); margin-bottom: 18px; }
    .lock-input { text-align: center; font-size: 1.05rem; letter-spacing: 1.5px; padding: 12px; margin-bottom: 10px; }
    .lock-btn { width: 100%; padding: 13px; border-radius: 11px; border: none; background: linear-gradient(135deg, #f59e0b, #ef4444); color: #000; font-size: 1rem; font-weight: 900; cursor: pointer; }
    .lock-error { min-height: 20px; color: var(--danger); font-size: 0.84rem; font-weight: 700; margin-top: 8px; }
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-8px); }
      40% { transform: translateX(8px); }
      60% { transform: translateX(-6px); }
      80% { transform: translateX(6px); }
    }
    .shake { animation: shake 0.35s ease; }

    /* BANGLA THE LAUNG ELAICHI CAFE ZOOM-OUT OPENING */
    .brand-overlay {
      position: fixed; inset: 0; z-index: 950;
      background: radial-gradient(circle at center, rgba(245,158,11,0.24), rgba(5,8,17,0.97));
      backdrop-filter: blur(8px);
      display: none; align-items: center; justify-content: center; padding: 20px; overflow: hidden;
    }
    .brand-overlay.open { display: flex; }
    .brand-zoom-card {
      position: relative; text-align: center; max-width: 520px; width: 100%;
      background: linear-gradient(160deg, rgba(22,32,50,0.98), rgba(11,17,32,0.98));
      border: 2px solid var(--accent);
      border-radius: 26px; padding: 36px 28px;
      box-shadow: 0 0 70px rgba(245, 158, 11, 0.35);
      transform: scale(1.65); opacity: 0;
    }
    .brand-zoom-card.zoom-out-run {
      animation: cafeZoomOutIn 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    .brand-zoom-card.zoom-out-exit {
      animation: cafeZoomOutFade 0.65s ease-in forwards;
    }
    @keyframes cafeZoomOutIn {
      0% { transform: scale(1.85); opacity: 0; filter: blur(6px); }
      100% { transform: scale(1); opacity: 1; filter: blur(0); }
    }
    @keyframes cafeZoomOutFade {
      0% { transform: scale(1); opacity: 1; }
      100% { transform: scale(0.72); opacity: 0; }
    }
    .brand-kicker { display: inline-block; font-size: 0.78rem; font-weight: 800; letter-spacing: 1.8px; text-transform: uppercase; color: var(--accent); background: rgba(245,158,11,0.14); border: 1px solid rgba(245,158,11,0.4); padding: 5px 14px; border-radius: 999px; margin-bottom: 14px; }
    .brand-hero-title { font-size: 2rem; font-weight: 900; color: #fff; line-height: 1.18; text-shadow: 0 4px 24px rgba(245,158,11,0.45); }
    .brand-hero-sub { color: #cbd5e1; font-size: 0.96rem; margin: 10px 0 22px; font-weight: 600; }
    .brand-enter-btn { background: var(--accent); color: #000; border: none; padding: 12px 28px; border-radius: 12px; font-weight: 900; font-size: 0.98rem; cursor: pointer; }

    header {
      background: rgba(22, 32, 50, 0.95);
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
    .header-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .brand { font-size: 1rem; font-weight: 800; color: var(--accent); letter-spacing: 0.3px; }
    .opening-pill { background: rgba(245,158,11,0.14); border: 1px solid rgba(245,158,11,0.35); color: var(--accent); padding: 3px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .db-pill { background: rgba(56,189,248,0.14); border: 1px solid rgba(56,189,248,0.35); color: #7dd3fc; padding: 3px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; }
    .sound-btn { background: rgba(16,185,129,0.16); border: 1px solid rgba(16,185,129,0.45); color: #6ee7b7; padding: 4px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; cursor: pointer; }
    .sound-btn.muted { background: rgba(148,163,184,0.16); border-color: rgba(148,163,184,0.35); color: #cbd5e1; }
    .lock-mini-btn { background: rgba(239,68,68,0.16); border: 1px solid rgba(239,68,68,0.45); color: #fca5a5; padding: 4px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; cursor: pointer; }
    .tabs { display: flex; gap: 5px; background: var(--bg); padding: 4px; border-radius: 10px; border: 1px solid var(--border); flex-wrap: wrap; }
    .tab-btn { background: transparent; color: var(--text-muted); border: none; padding: 7px 12px; border-radius: 7px; font-weight: 600; font-size: 0.85rem; cursor: pointer; }
    .tab-btn.active { background: var(--accent); color: #000; font-weight: 700; }

    main { flex: 1; padding: 16px; max-width: 1140px; width: 100%; margin: 0 auto; }
    .view { display: none; }
    .view.active { display: block; }

    .pos-layout { display: grid; grid-template-columns: 1fr 370px; gap: 18px; align-items: start; }
    @media (max-width: 840px) { .pos-layout { grid-template-columns: 1fr; } }

    .menu-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 10px; }
    .item-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 8px;
      color: var(--text);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: transform 0.1s;
    }
    .item-btn:active:not(:disabled) { transform: scale(0.96); background: var(--surface-light); }
    .item-btn.out-of-stock { opacity: 0.38; cursor: not-allowed; border-color: rgba(239, 68, 68, 0.35); }
    .item-name { font-size: 0.96rem; font-weight: 700; text-align: center; }
    .item-price { font-size: 1.08rem; font-weight: 800; color: var(--accent); }
    .item-stock { font-size: 0.7rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--bg); }
    .item-stock.ok { color: var(--success); }
    .item-stock.low { color: var(--accent); }
    .item-stock.out { color: var(--danger); }

    .cart-panel, .panel-card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 16px; margin-bottom: 16px; }
    .cart-panel { position: sticky; top: 74px; }
    .cart-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10px; border-bottom: 1px solid var(--border); margin-bottom: 12px; }
    .cart-header h2 { font-size: 1.05rem; }
    .clear-btn { background: transparent; border: 1px solid var(--danger); color: var(--danger); padding: 4px 10px; border-radius: 6px; font-size: 0.8rem; cursor: pointer; }
    .cart-items { max-height: 330px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px; }
    .cart-empty { text-align: center; color: var(--text-muted); padding: 22px 0; font-size: 0.9rem; }

    .cart-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: var(--bg); padding: 9px 10px; border-radius: 8px; border: 1px solid var(--border); }
    .cart-row-info { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .cart-row-title { font-weight: 600; font-size: 0.9rem; }
    .cart-row-sub { font-size: 0.76rem; color: var(--text-muted); }
    .md-tag { color: var(--accent); font-weight: 700; }

    .md-btn { padding: 4px 8px; border-radius: 6px; border: 1px solid rgba(245,158,11,0.45); background: rgba(245,158,11,0.12); color: var(--accent); font-size: 0.74rem; font-weight: 700; cursor: pointer; }
    .md-btn.has-md { background: var(--accent); color: #000; }
    .qty-controls { display: flex; align-items: center; gap: 6px; }
    .qty-btn { width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface-light); color: var(--text); font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .qty-val { min-width: 18px; text-align: center; font-weight: 700; }

    .cart-summary { border-top: 1px solid var(--border); padding-top: 12px; margin-bottom: 12px; display: flex; justify-content: space-between; font-size: 1.15rem; font-weight: 800; }
    .save-btn { width: 100%; background: var(--success); color: #000; border: none; padding: 13px; border-radius: 10px; font-size: 1rem; font-weight: 800; cursor: pointer; }
    .save-btn:disabled { opacity: 0.4; cursor: not-allowed; }

    .form-grid-4 { display: grid; grid-template-columns: 1.5fr 0.9fr 1fr 1.2fr auto; gap: 8px; align-items: center; }
    .form-grid-3 { display: grid; grid-template-columns: 1.4fr 1fr auto; gap: 8px; align-items: center; }
    @media (max-width: 820px) { .form-grid-4, .form-grid-3 { grid-template-columns: 1fr 1fr; } .form-grid-4 button, .form-grid-3 button { grid-column: span 2; } }

    input, select { background: var(--bg); color: var(--text); border: 1px solid var(--border); padding: 9px 10px; border-radius: 8px; font-size: 0.88rem; width: 100%; }
    .primary-btn { background: var(--accent); color: #000; border: none; padding: 9px 15px; border-radius: 8px; font-weight: 800; font-size: 0.88rem; cursor: pointer; white-space: nowrap; }
    .export-btn { background: var(--success); color: #000; border: none; padding: 9px 15px; border-radius: 8px; font-weight: 800; font-size: 0.88rem; cursor: pointer; }

    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin-bottom: 14px; }
    .stat-box { background: var(--bg); padding: 11px 13px; border-radius: 10px; border: 1px solid var(--border); }
    .stat-label { font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; font-weight: 600; }
    .stat-value { font-size: 1.15rem; font-weight: 800; color: var(--accent); margin-top: 3px; }

    .table-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow-x: auto; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; min-width: 600px; }
    th, td { padding: 11px 13px; text-align: left; border-bottom: 1px solid var(--border); font-size: 0.88rem; }
    th { background: rgba(11, 17, 32, 0.75); color: var(--text-muted); font-size: 0.74rem; text-transform: uppercase; }
    tr:last-child td { border-bottom: none; }

    .badge-cash { background: rgba(16,185,129,0.16); color: var(--success); padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 0.75rem; }
    .badge-upi { background: rgba(56,189,248,0.16); color: var(--upi); padding: 3px 8px; border-radius: 6px; font-weight: 800; font-size: 0.75rem; }
    .badge-ok { color: var(--success); font-weight: 700; }
    .badge-warn { color: var(--accent); font-weight: 700; }
    .badge-danger { color: var(--danger); font-weight: 800; }

    .item-pills { display: flex; flex-wrap: wrap; gap: 5px; }
    .pill { background: var(--bg); border: 1px solid var(--border); padding: 3px 8px; border-radius: 6px; font-size: 0.78rem; }
    .del-btn { background: transparent; border: none; color: var(--danger); cursor: pointer; font-weight: 600; font-size: 0.82rem; }

    .rk-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .rk-chip { background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 7px 12px; border-radius: 999px; font-size: 0.85rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
    .rk-chip.selected { background: rgba(245,158,11,0.18); border-color: var(--accent); color: var(--accent); }
    .rk-chip-amt { background: var(--surface-light); padding: 2px 7px; border-radius: 999px; font-size: 0.76rem; }
    .rk-chip.selected .rk-chip-amt { background: var(--accent); color: #000; font-weight: 800; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.8); backdrop-filter: blur(5px); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 200; }
    .modal-backdrop.open { display: flex; }
    .modal-card { width: 100%; max-width: 340px; background: var(--surface); border: 1px solid rgba(245,158,11,0.4); border-radius: 16px; padding: 18px; }
    .modal-title { font-size: 1.05rem; font-weight: 800; color: var(--accent); margin-bottom: 4px; }
    .modal-meta { font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px; }
    .pay-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    .pay-cash-btn { padding: 14px; border-radius: 10px; border: 1px solid var(--success); background: rgba(16,185,129,0.18); color: var(--success); font-size: 1rem; font-weight: 800; cursor: pointer; }
    .pay-upi-btn { padding: 14px; border-radius: 10px; border: 1px solid var(--upi); background: rgba(56,189,248,0.18); color: var(--upi); font-size: 1rem; font-weight: 800; cursor: pointer; }
    .md-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 12px; }
    .md-num-btn { height: 44px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-weight: 700; cursor: pointer; }
    .md-num-btn.selected { background: var(--accent); color: #000; }
    .md-num-btn:disabled { opacity: 0.25; cursor: not-allowed; }
    .close-btn { width: 100%; padding: 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-light); color: var(--text); font-weight: 700; cursor: pointer; }

    .toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: var(--success); color: #000; padding: 10px 20px; border-radius: 8px; font-weight: 800; font-size: 0.88rem; opacity: 0; pointer-events: none; transition: opacity 0.25s; z-index: 300; }
    .toast.show { opacity: 1; }
  </style>
</head>
<body>

  <!-- PASSWORD GATE -->
  <div class="lock-screen" id="lock-screen">
    <div class="lock-card" id="lock-card">
      <div class="lock-badge">PASSWORD PROTECTED</div>
      <div class="lock-title">${CAFE_BRAND}</div>
      <div class="lock-sub">Opening: ${OPENING_DATE} • Enter password to unlock</div>
      <form id="lock-form">
        <input type="password" id="lock-password" class="lock-input" placeholder="Enter password" autocomplete="current-password" required />
        <button type="submit" id="lock-submit-btn" class="lock-btn">Unlock Cafe</button>
        <div class="lock-error" id="lock-error"></div>
      </form>
    </div>
  </div>

  <!-- ZOOM-OUT BRAND OPENING OVERLAY -->
  <div class="brand-overlay" id="brand-opening-overlay">
    <div class="brand-zoom-card" id="brand-zoom-card">
      <div class="brand-kicker">Welcome To</div>
      <div class="brand-hero-title">${CAFE_BRAND}</div>
      <div class="brand-hero-sub">POS Billing · Ruq_Kar Credit · Daily Tally · Opened ${OPENING_DATE}</div>
      <button type="button" id="brand-enter-btn" class="brand-enter-btn">Enter POS</button>
    </div>
  </div>

  <header>
    <div class="header-left">
      <div class="brand">${CAFE_BRAND}</div>
      <span class="opening-pill" id="opening-badge">Opened: ${OPENING_DATE}</span>
      <span class="db-pill" id="db-count-badge">DB: Checking...</span>
      <button type="button" id="sound-toggle-btn" class="sound-btn">Sound: ON</button>
      <button type="button" id="lock-app-btn" class="lock-mini-btn">Lock</button>
    </div>
    <div class="tabs">
      <button type="button" id="tab-pos" class="tab-btn active">POS Billing</button>
      <button type="button" id="tab-ruq-kar" class="tab-btn">Ruq_Kar (Credit)</button>
      <button type="button" id="tab-inventory" class="tab-btn">Inventory</button>
      <button type="button" id="tab-expenses" class="tab-btn">Expenses</button>
      <button type="button" id="tab-ledger" class="tab-btn">Ledger</button>
      <button type="button" id="tab-tally" class="tab-btn">Daily Tally</button>
    </div>
  </header>

  <main>
    <section id="pos-view" class="view active">
      <div class="pos-layout">
        <div class="menu-grid" id="menu-grid"></div>
        <div class="cart-panel">
          <div class="cart-header">
            <h2>Onscreen Cart</h2>
            <button type="button" id="clear-btn" class="clear-btn">Clear</button>
          </div>
          <div class="cart-items" id="cart-items">
            <div class="cart-empty">Tap any item to add to bill</div>
          </div>
          <div class="cart-summary">
            <span>Total (<span id="cart-qty">0</span>)</span>
            <span>₹<span id="cart-total">0</span></span>
          </div>
          <button type="button" class="save-btn" id="save-btn" disabled>Save to Ledger</button>
        </div>
      </div>
    </section>

    <section id="ruq-kar-view" class="view">
      <div class="panel-card">
        <form class="form-grid-3" id="rk-create-form" style="margin-bottom:12px;">
          <input type="text" id="rk-customer-name" placeholder="Customer Name (e.g., Balaji)" required />
          <input type="text" id="rk-customer-phone" placeholder="Phone / Note (optional)" />
          <button type="submit" class="primary-btn">Open / Select Tab</button>
        </form>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
          <span style="font-size:0.84rem;color:var(--text-muted);">Show Tabs:</span>
          <select id="rk-status-filter" style="width:auto;">
            <option value="OPEN">Open Credit</option>
            <option value="SETTLED">Settled</option>
            <option value="ALL">All Tabs</option>
          </select>
        </div>
        <div class="stats-grid" style="margin-bottom:8px;">
          <div class="stat-box"><div class="stat-label">Open Credit Tabs</div><div class="stat-value" id="rk-stat-customers">0</div></div>
          <div class="stat-box"><div class="stat-label">Pending Items</div><div class="stat-value" id="rk-stat-qty">0</div></div>
          <div class="stat-box"><div class="stat-label">Total Pending Due</div><div class="stat-value" style="color:var(--danger);" id="rk-stat-due">₹0</div></div>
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
            <div class="cart-empty">Select a customer tab first</div>
          </div>
          <div class="cart-summary">
            <span>Due (<span id="rk-active-qty">0</span>)</span>
            <span>₹<span id="rk-active-total">0</span></span>
          </div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
            <button type="button" class="save-btn" id="rk-settle-btn" disabled>Settle to Ledger</button>
            <button type="button" class="clear-btn" id="rk-delete-acc-btn" style="padding:0 12px;border-radius:10px;font-weight:700;" disabled>Drop</button>
          </div>
        </div>
      </div>
    </section>

    <section id="inventory-view" class="view">
      <div class="panel-card">
        <h2 style="font-size:1.05rem;color:var(--accent);margin-bottom:10px;">Stock Inventory (Blocks Billing at 0 Qty)</h2>
        <form class="form-grid-4" id="inventory-form" style="margin-bottom:14px;">
          <select id="inv-product-select" required></select>
          <input type="number" id="inv-qty" placeholder="Add Qty" min="1" step="1" required />
          <input type="date" id="inv-date" />
          <input type="text" id="inv-note" placeholder="Batch / Note (optional)" />
          <button type="submit" class="primary-btn">Add Stock</button>
        </form>
        <div class="stats-grid" style="margin-bottom:0;">
          <div class="stat-box"><div class="stat-label">Tracked Products</div><div class="stat-value" id="inv-stat-skus">0</div></div>
          <div class="stat-box"><div class="stat-label">Total Available Units</div><div class="stat-value" style="color:var(--success);" id="inv-stat-units">0</div></div>
          <div class="stat-box"><div class="stat-label">Out of Stock Items</div><div class="stat-value" style="color:var(--danger);" id="inv-stat-out">0</div></div>
        </div>
      </div>

      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Available Qty</th>
              <th>Status</th>
              <th>Note</th>
              <th>Quick Adjust</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="inventory-body"></tbody>
        </table>
      </div>
    </section>

    <section id="expenses-view" class="view">
      <div class="panel-card">
        <h2 style="font-size:1.05rem;color:var(--accent);margin-bottom:10px;">Add Daily Expense (Cash / UPI)</h2>
        <form class="form-grid-4" id="expense-form" style="margin-bottom:14px;">
          <input type="text" id="exp-name" placeholder="Expense Item (e.g., Milk, Gas, Oil)" required />
          <input type="number" id="exp-amount" placeholder="Amount (₹)" min="0.01" step="0.01" required />
          <select id="exp-payment-mode" required>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
          </select>
          <input type="text" id="exp-note" placeholder="Note (optional)" />
          <input type="date" id="exp-date" style="display:none;" />
          <button type="submit" class="primary-btn">Save Expense</button>
        </form>

        <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap;">
          <span style="font-size:0.84rem;color:var(--text-muted);">Filter Date:</span>
          <input type="date" id="exp-filter-date" style="width:auto;" />
          <button type="button" id="exp-10dec-btn" class="tab-btn" style="background:var(--surface-light);color:var(--accent);">10 Dec 2026</button>
          <button type="button" id="exp-all-btn" class="tab-btn" style="background:var(--surface-light);color:var(--text);">All Dates</button>
        </div>

        <div class="stats-grid" style="margin-bottom:0;">
          <div class="stat-box"><div class="stat-label">Total Expenses</div><div class="stat-value" style="color:var(--danger);" id="exp-stat-total">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Cash Expenses</div><div class="stat-value" style="color:var(--success);" id="exp-stat-cash">₹0</div></div>
          <div class="stat-box"><div class="stat-label">UPI Expenses</div><div class="stat-value" style="color:var(--upi);" id="exp-stat-upi">₹0</div></div>
        </div>
      </div>

      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>Date &amp; Time</th>
              <th>Expense</th>
              <th>Mode</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="expense-body"></tbody>
        </table>
      </div>
    </section>

    <section id="ledger-view" class="view">
      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="date" id="filter-date" style="width:auto;" />
            <input type="time" id="filter-from-time" style="width:auto;" />
            <input type="time" id="filter-to-time" style="width:auto;" />
            <button type="button" id="filter-10dec-btn" class="tab-btn" style="background:var(--surface-light);color:var(--accent);">10 Dec 2026</button>
            <button type="button" id="reset-date-btn" class="tab-btn" style="background:var(--surface-light);color:var(--text);">All</button>
          </div>
          <button type="button" id="export-excel-btn" class="export-btn">Export Excel (.xlsx)</button>
        </div>
        <div class="stats-grid" style="margin-bottom:0;">
          <div class="stat-box"><div class="stat-label">Total Bills</div><div class="stat-value" id="stat-entries">0</div></div>
          <div class="stat-box"><div class="stat-label">Units Sold</div><div class="stat-value" id="stat-qty">0</div></div>
          <div class="stat-box"><div class="stat-label">Cash Sales</div><div class="stat-value" style="color:var(--success);" id="stat-cash-rev">₹0</div></div>
          <div class="stat-box"><div class="stat-label">UPI Sales</div><div class="stat-value" style="color:var(--upi);" id="stat-upi-rev">₹0</div></div>
          <div class="stat-box"><div class="stat-label">Total Revenue</div><div class="stat-value" id="stat-revenue">₹0</div></div>
        </div>
      </div>

      <div class="table-card">
        <table>
          <thead>
            <tr>
              <th>Bill No</th>
              <th>Date &amp; Time</th>
              <th>Mode</th>
              <th>Items Sold</th>
              <th>Qty</th>
              <th>Total</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="ledger-body"></tbody>
        </table>
      </div>
    </section>

    <section id="tally-view" class="view">
      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <h2 style="font-size:1.1rem;color:var(--accent);">Daily Cash &amp; UPI Tally (Sale − Expenses + OB)</h2>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="date" id="tally-date" style="width:auto;" />
            <button type="button" id="tally-reset-ob-btn" class="primary-btn">New Day Reset (Set OB)</button>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-box"><div class="stat-label">Cash Sale (Bills)</div><div class="stat-value" style="color:var(--success);" id="tally-cash-sale">₹0.00</div></div>
          <div class="stat-box"><div class="stat-label">UPI Sale (Bills)</div><div class="stat-value" style="color:var(--upi);" id="tally-upi-sale">₹0.00</div></div>
          <div class="stat-box"><div class="stat-label">Cash Expenses</div><div class="stat-value" style="color:var(--danger);" id="tally-cash-exp">₹0.00</div></div>
          <div class="stat-box"><div class="stat-label">UPI Expenses</div><div class="stat-value" style="color:var(--danger);" id="tally-upi-exp">₹0.00</div></div>
        </div>

        <div class="stats-grid">
          <div class="stat-box" style="border-color:var(--success);"><div class="stat-label">Cash in Hand (OB + Sale − Exp)</div><div class="stat-value" style="color:var(--success);" id="tally-cash-hand">₹0.00</div></div>
          <div class="stat-box" style="border-color:var(--upi);"><div class="stat-label">UPI in Hand (OB + Sale − Exp)</div><div class="stat-value" style="color:var(--upi);" id="tally-upi-hand">₹0.00</div></div>
          <div class="stat-box"><div class="stat-label">Combined Net in Hand</div><div class="stat-value" id="tally-total-hand">₹0.00</div></div>
          <div class="stat-box"><div class="stat-label">Physical Cash Diff</div><div class="stat-value" id="tally-cash-diff">-</div></div>
        </div>

        <form id="tally-form" style="margin-top:14px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:12px;">
            <div>
              <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:4px;">Opening Balance Cash (OB ₹)</label>
              <input type="number" id="tally-ob-cash" step="0.01" placeholder="0" />
            </div>
            <div>
              <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:4px;">Opening Balance UPI (OB ₹)</label>
              <input type="number" id="tally-ob-upi" step="0.01" placeholder="0" />
            </div>
            <div>
              <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:4px;">Physical Drawer Cash Counted (Optional)</label>
              <input type="number" id="tally-physical-cash" step="0.01" placeholder="Leave blank if uncounted" />
            </div>
            <div>
              <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:4px;">Shift Remarks</label>
              <input type="text" id="tally-note" placeholder="Optional note" />
            </div>
          </div>
          <button type="submit" class="export-btn">Save Daily Tally</button>
        </form>
      </div>
    </section>
  </main>

  <div class="modal-backdrop" id="pay-modal-backdrop">
    <div class="modal-card">
      <div class="modal-title" id="pay-modal-title">Select Payment Mode</div>
      <div class="modal-meta" id="pay-modal-meta">Choose Cash or UPI before saving to Ledger</div>
      <div class="pay-grid">
        <button type="button" class="pay-cash-btn" id="pay-cash-btn">CASH</button>
        <button type="button" class="pay-upi-btn" id="pay-upi-btn">UPI</button>
      </div>
      <button type="button" class="close-btn" id="pay-cancel-btn">Cancel</button>
    </div>
  </div>

  <div class="modal-backdrop" id="md-modal-backdrop">
    <div class="modal-card">
      <div class="modal-title" id="md-modal-title">Item Discount</div>
      <div class="modal-meta" id="md-modal-meta">Tap 1–10 to apply discount</div>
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
      <div class="pay-grid">
        <button type="button" class="clear-btn" id="md-clear-btn" style="padding:10px;border-radius:8px;font-weight:700;">Clear MD</button>
        <button type="button" class="close-btn" id="md-close-btn">Cancel</button>
      </div>
    </div>
  </div>

  <div class="toast" id="toast">Saved!</div>
  <script src="/app.js"></script>
</body>
</html>`);
});

app.listen(PORT, function() {
  console.log('Server running on port ' + PORT);
});
