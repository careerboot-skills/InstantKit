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

const PERSONAL_EXPENSE_KEYWORDS = [
  'personal', 'Food', 'petrol', 'Conveyance', 'kiraya', 'Gaurav', 'Saurabh',
  'Suraj', 'medical', 'petrol personal', 'bike personal', 'gift', 'donation', 'personal expense', 'self'
];

const OPERATIONAL_EXPENSE_KEYWORDS = [
  'operational', 'ops', 'cafe', 'shop', 'store', 'business', 'raw', 'milk',
  'doodh', 'tea', 'chai', 'Chai patti', 'sugar', 'chini', 'adrak', 'ginger',
  'elaichi', 'laung', 'momo', 'momos', 'paneer', 'veg', 'maida', 'atta',
  'oil', 'tel', 'bun', 'makkhan', 'butter', 'cookie', 'cookies', 'biscuit',
  'cigarette', 'cig', 'pani', 'water', 'bottle', 'gas', 'cylinder', 'lpg',
  'electricity', 'bijli', 'bill', 'rent', 'staff', 'salary', 'wage', 'cup',
  'cups', 'kullhad', 'kulhad', 'plate', 'plates', 'tissue', 'napkin', 'bag',
  'carry bag', 'packaging', 'cleaning', 'soap', 'dishwash', 'trash', 'garbage',
  'maintenance', 'repair', 'ice', 'chutney', 'sauce', 'masala', 'spices'
];

const REGEX_SPECIAL_CHARS = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\'];

function escapeRegex(str) {
  var s = String(str || '');
  var out = '';
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    if (REGEX_SPECIAL_CHARS.indexOf(ch) !== -1) {
      out += '\\' + ch;
    } else {
      out += ch;
    }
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

  var hasPersonal = PERSONAL_EXPENSE_KEYWORDS.some(function(kw) {
    return containsWholePhrase(combined, kw);
  });
  var hasOperational = OPERATIONAL_EXPENSE_KEYWORDS.some(function(kw) {
    return containsWholePhrase(combined, kw);
  });

  if (hasPersonal && !hasOperational) {
    return { type: 'Personal', reason: 'Matched personal expense keyword' };
  }
  if (hasOperational && !hasPersonal) {
    return { type: 'Operational', reason: 'Matched operational/cafe keyword' };
  }
  if (hasPersonal && hasOperational) {
    if (combined.indexOf('personal') !== -1 || combined.indexOf('home') !== -1 || combined.indexOf('ghar') !== -1) {
      return { type: 'Personal', reason: 'Prioritized personal context' };
    }
    return { type: 'Operational', reason: 'Prioritized operational context' };
  }

  return { type: 'Operational', reason: 'Default cafe/business expense' };
}

function extractMenuMatchesFromText(text) {
  var rawText = String(text || '').trim();
  if (!rawText) return [];

  var lowerText = rawText.toLowerCase();
  var qtyMatch = lowerText.match(/(?:qty|q|x|\*|\bpcs\b|\bpc\b|\bpack\b|\bbox\b)?\s*[:=-]?\s*(\d{1,5})(?:\s*(?:qty|pcs|pc|pack|packs|box|boxes|units|unit|x))?/i);
  var parsedQty = 1;
  var qtyNumMatch = lowerText.match(/\b(\d{1,4})\b/);
  if (qtyMatch && Number(qtyMatch[1]) > 0 && Number(qtyMatch[1]) <= 10000) {
    parsedQty = Number(qtyMatch[1]);
  } else if (qtyNumMatch && Number(qtyNumMatch[1]) > 0 && Number(qtyNumMatch[1]) <= 10000) {
    parsedQty = Number(qtyNumMatch[1]);
  }

  var priceMatch = lowerText.match(/(?:₹|rs\.?|inr|\@)\s*(\d+(?:\.\d+)?)|(\d+)\s*(?:rs|₹)/i);
  var explicitPrice = null;
  if (priceMatch) {
    explicitPrice = Number(priceMatch[1] || priceMatch[2]);
  }

  var directMatches = MENU_ITEMS.filter(function(m) {
    var cleanMenuName = m.name.replace(/[²³]/g, '').trim();
    return containsWholePhrase(lowerText, m.name) ||
      (cleanMenuName && containsWholePhrase(lowerText, cleanMenuName)) ||
      containsWholePhrase(lowerText, m.id);
  });

  if (directMatches.length > 0) {
    if (explicitPrice !== null) {
      var exactPriceMatches = directMatches.filter(function(m) { return Number(m.price) === explicitPrice; });
      if (exactPriceMatches.length > 0) {
        return exactPriceMatches.map(function(m) {
          return { menuItem: m, qty: parsedQty };
        });
      }
    }
    return directMatches.map(function(m) {
      return { menuItem: m, qty: parsedQty };
    });
  }

  var categoryFallbackMap = [
    { keyword: 'chai', menuId: 'cutting chai-6' },
    { keyword: 'momo', menuId: 'veg.momo-30' },
    { keyword: 'momos', menuId: 'veg.momo-30' },
    { keyword: 'cookie', menuId: explicitPrice === 10 ? 'cookie-10' : 'cookie-5' },
    { keyword: 'cookies', menuId: explicitPrice === 10 ? 'cookie-10' : 'cookie-5' },
    { keyword: 'bun', menuId: 'bun makkhan-30' },
    { keyword: 'cigarette', menuId: explicitPrice === 15 ? 'cigarette-15' : 'cigarette-10' },
    { keyword: 'pani', menuId: explicitPrice === 20 ? 'pani-20' : 'pani-10' }
  ];

  var results = [];
  categoryFallbackMap.forEach(function(entry) {
    if (containsWholePhrase(lowerText, entry.keyword)) {
      var found = MENU_ITEMS.find(function(m) { return m.id === entry.menuId; });
      if (found && !results.some(function(r) { return r.menuItem.id === found.id; })) {
        results.push({ menuItem: found, qty: parsedQty });
      }
    }
  });

  return results;
}

function normalizePaymentMethod(rawMethod) {
  var m = String(rawMethod || '').trim().toUpperCase();
  if (m === 'ONLINE' || m === 'UPI') return 'ONLINE';
  return 'CASH';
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
  paymentMethod: { type: String, enum: ['CASH', 'ONLINE'], default: 'CASH' },
  totalAmount: { type: Number, required: true },
  totalQty: { type: Number, required: true },
  dateStr: { type: String, required: true },
  timeStr: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

const purchaseEntrySchema = new mongoose.Schema({
  rawName: { type: String, required: true },
  amount: { type: Number, required: true },
  note: { type: String, default: '' },
  expenseType: { type: String, enum: ['Personal', 'Operational'], default: 'Operational' },
  paymentMethod: { type: String, enum: ['CASH', 'ONLINE'], default: 'CASH' },
  dateStr: { type: String, required: true },
  timeStr: { type: String, default: '' },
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
const TallyEntry = mongoose.model('TallyEntry', tallyEntrySchema);
const RuqKarAccount = mongoose.model('RuqKarAccount', ruqKarAccountSchema);
const InventoryStock = mongoose.model('InventoryStock', inventoryStockSchema);

function getISTDateString(date) {
  var d = date || new Date();
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  return istTime.toISOString().slice(0, 10);
}

function getISTDateTimeParts(date) {
  var d = new Date(date);
  if (isNaN(d.getTime())) {
    return { dateStr: '', timeStr: '' };
  }
  var istTime = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));
  var iso = istTime.toISOString();
  return {
    dateStr: iso.slice(0, 10),
    timeStr: iso.slice(11, 16)
  };
}

function getISTTimeString(date) {
  return getISTDateTimeParts(date || new Date()).timeStr;
}

function buildCreatedAtFromIST(dateStr, timeStr) {
  var cleanDate = String(dateStr || '').slice(0, 10);
  var cleanTime = String(timeStr || '').slice(0, 5);
  if (!cleanDate) return new Date();
  if (!cleanTime) {
    var nowParts = getISTDateTimeParts(new Date());
    if (cleanDate === nowParts.dateStr) {
      return new Date();
    }
    cleanTime = nowParts.timeStr || '12:00';
  }
  var parsed = new Date(cleanDate + 'T' + cleanTime + ':00+05:30');
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

function formatISTDateTimeDisplay(createdAt, fallbackDateStr, fallbackTimeStr) {
  if (createdAt) {
    var d = new Date(createdAt);
    if (!isNaN(d.getTime())) {
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    }
  }
  return (fallbackDateStr || '') + (fallbackTimeStr ? (' ' + fallbackTimeStr) : '');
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

function normalizeFilterQueryParams(query) {
  var q = query || {};
  var legacyDate = q.date ? String(q.date).slice(0, 10) : '';
  var fromDate = q.fromDate ? String(q.fromDate).slice(0, 10) : legacyDate;
  var toDate = q.toDate ? String(q.toDate).slice(0, 10) : legacyDate;
  var fromTime = q.fromTime ? String(q.fromTime).slice(0, 5) : '';
  var toTime = q.toTime ? String(q.toTime).slice(0, 5) : '';
  return {
    fromDate: fromDate,
    toDate: toDate,
    fromTime: fromTime,
    toTime: toTime
  };
}

function filterByDateTimeWindow(entries, params) {
  var p = params || {};
  var fromDate = p.fromDate || '';
  var toDate = p.toDate || '';
  var fromTime = p.fromTime || '';
  var toTime = p.toTime || '';

  if (!fromDate && !toDate && !fromTime && !toTime) return entries;

  var startKey = fromDate ? (fromDate + 'T' + (fromTime || '00:00')) : '';
  var endKey = toDate ? (toDate + 'T' + (toTime || '23:59')) : '';

  return entries.filter(function(entry) {
    var parts = getISTDateTimeParts(entry.createdAt);
    var entryDate = parts.dateStr || String(entry.dateStr || '').slice(0, 10);
    var entryTime = String(entry.timeStr || '').slice(0, 5) || parts.timeStr || '00:00';
    var entryKey = entryDate + 'T' + entryTime;

    if (startKey && entryKey < startKey) return false;
    if (endKey && entryKey > endKey) return false;

    if (!fromDate && !toDate) {
      if (fromTime && toTime && fromTime > toTime) {
        if (entryTime < fromTime && entryTime > toTime) return false;
      } else {
        if (fromTime && entryTime < fromTime) return false;
        if (toTime && entryTime > toTime) return false;
      }
    }
    return true;
  });
}

function buildMongoDateBoundsFilter(params) {
  var p = params || {};
  var filter = {};
  if (p.fromDate && p.toDate) {
    filter.dateStr = { $gte: p.fromDate, $lte: p.toDate };
  } else if (p.fromDate) {
    filter.dateStr = { $gte: p.fromDate };
  } else if (p.toDate) {
    filter.dateStr = { $lte: p.toDate };
  }
  return filter;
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
  var key = resolvedName.toLowerCase() + (cleanPrice > 0 ? ('-' + cleanPrice) : '');
  return {
    productKey: key,
    productName: resolvedName,
    price: cleanPrice
  };
}

async function addStockToInventoryItem(menuItem, qty, note, dateStr) {
  var addQty = Number(qty) || 0;
  if (!menuItem || addQty <= 0) return null;

  var existing = await InventoryStock.findOne({ productKey: menuItem.id });
  if (existing) {
    existing.stockQty = Number(existing.stockQty || 0) + addQty;
    existing.price = menuItem.price;
    if (note) existing.note = note;
    existing.dateStr = dateStr || getISTDateString();
    existing.updatedAt = new Date();
    await existing.save();
    return existing;
  }

  var created = new InventoryStock({
    productKey: menuItem.id,
    productName: menuItem.name,
    price: menuItem.price,
    stockQty: addQty,
    note: note || 'Auto-added from Expenses',
    dateStr: dateStr || getISTDateString()
  });
  await created.save();
  return created;
}

async function syncPurchaseToInventory(rawName, note, dateStr) {
  var matches = extractMenuMatchesFromText(String(rawName || '') + ' ' + String(note || ''));
  var added = [];
  for (var i = 0; i < matches.length; i++) {
    var m = matches[i];
    var saved = await addStockToInventoryItem(
      m.menuItem,
      m.qty,
      note ? ('Expense: ' + note) : ('Expense: ' + rawName),
      dateStr
    );
    if (saved) {
      added.push({
        productKey: m.menuItem.id,
        productName: m.menuItem.name,
        price: m.menuItem.price,
        qty: m.qty,
        stockQty: saved.stockQty
      });
    }
  }
  return added;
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
        productName: new RegExp('^' + escapeRegex(meta.productName) + '$', 'i')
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

function computeAnalyticsFromEntries(salesEntries, purchaseEntries, anchorDateStr, fromTime, toTime) {
  var filteredSales = filterByDateTimeWindow(salesEntries, { fromTime: fromTime, toTime: toTime });
  var filteredPurchases = filterByDateTimeWindow(purchaseEntries || [], { fromTime: fromTime, toTime: toTime });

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

  filteredPurchases.forEach(function(p) {
    var d = p.dateStr;
    var amt = Number(p.amount || 0);
    if (d === anchorDateStr) curDayPur += amt;
    if (d >= monSunWeek.start && d <= monSunWeek.end) curWeekPur += amt;
    if (d >= curMonthStart && d <= anchorDateStr) curMonthPur += amt;
  });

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
        netProfit: curDayRev - curDayPur
      },
      weekly: {
        start: monSunWeek.start,
        end: monSunWeek.end,
        sales: curWeekRev,
        purchases: curWeekPur,
        netProfit: curWeekRev - curWeekPur
      },
      monthly: {
        sales: curMonthRev,
        purchases: curMonthPur,
        netProfit: curMonthRev - curMonthPur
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

    var meta = resolveProductKeyAndMeta(rawProduct, body.price);
    var existing = await InventoryStock.findOne({ productKey: meta.productKey });

    if (existing) {
      existing.stockQty = Number(existing.stockQty || 0) + qty;
      if (meta.price > 0) existing.price = meta.price;
      if (note) existing.note = note;
      existing.dateStr = dateStr;
      existing.updatedAt = new Date();
      await existing.save();
      return res.status(200).json({ success: true, item: existing });
    }

    var created = new InventoryStock({
      productKey: meta.productKey,
      productName: meta.productName,
      price: meta.price,
      stockQty: qty,
      note: note,
      dateStr: dateStr
    });
    await created.save();
    res.status(201).json({ success: true, item: created });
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

app.post('/api/ledger', async function(req, res) {
  try {
    var items = req.body && req.body.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    var paymentMethod = normalizePaymentMethod(req.body && req.body.paymentMethod);
    var now = new Date();
    var parts = getISTDateTimeParts(now);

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
      dateStr: parts.dateStr || getISTDateString(now),
      timeStr: parts.timeStr || getISTTimeString(now),
      createdAt: now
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
    var params = normalizeFilterQueryParams(req.query);
    var filter = buildMongoDateBoundsFilter(params);
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    entries = filterByDateTimeWindow(entries, params).map(function(entry) {
      var parts = getISTDateTimeParts(entry.createdAt);
      return Object.assign({}, entry, {
        dateStr: entry.dateStr || parts.dateStr,
        timeStr: entry.timeStr || parts.timeStr,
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
    var rawName = String(body.rawName || '').trim();
    var amount = Number(body.amount);
    var note = String(body.note || '').trim();
    var nowParts = getISTDateTimeParts(new Date());
    var dateStr = body.dateStr ? String(body.dateStr).slice(0, 10) : nowParts.dateStr;
    var timeStr = body.timeStr ? String(body.timeStr).slice(0, 5) : nowParts.timeStr;
    var createdAt = buildCreatedAtFromIST(dateStr, timeStr);
    var paymentMethod = normalizePaymentMethod(body.paymentMethod);

    if (!rawName || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Expense name and positive amount are required' });
    }

    var expClass = classifyExpenseType(rawName, note);
    var requestedType = String(body.expenseType || '').trim();
    var finalType = (requestedType === 'Personal' || requestedType === 'Operational') ? requestedType : expClass.type;

    var purchase = new PurchaseEntry({
      rawName: rawName,
      amount: Math.round(amount * 100) / 100,
      note: note,
      expenseType: finalType,
      paymentMethod: paymentMethod,
      dateStr: dateStr,
      timeStr: timeStr,
      createdAt: createdAt
    });

    await purchase.save();
    var addedInventory = await syncPurchaseToInventory(rawName, note, dateStr);
    res.status(201).json({
      success: true,
      purchase: purchase,
      addedInventory: addedInventory
    });
  } catch (err) {
    console.error('Expense save error:', err);
    res.status(500).json({ error: 'Failed to save expense entry' });
  }
});

app.get('/api/purchases', async function(req, res) {
  try {
    var params = normalizeFilterQueryParams(req.query);
    var filter = buildMongoDateBoundsFilter(params);
    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(2000).lean();
    purchases = filterByDateTimeWindow(purchases, params).map(function(p) {
      var cls = classifyExpenseType(p.rawName, p.note);
      var parts = getISTDateTimeParts(p.createdAt);
      return Object.assign({}, p, {
        dateStr: p.dateStr || parts.dateStr,
        timeStr: p.timeStr || parts.timeStr,
        expenseType: p.expenseType || cls.type,
        paymentMethod: normalizePaymentMethod(p.paymentMethod)
      });
    });
    res.json({ purchases: purchases });
  } catch (err) {
    console.error('Expense fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

app.delete('/api/purchases/:id', async function(req, res) {
  try {
    await PurchaseEntry.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Expense delete error:', err);
    res.status(500).json({ error: 'Failed to delete expense entry' });
  }
});

app.get('/api/tally', async function(req, res) {
  try {
    var params = normalizeFilterQueryParams(req.query);
    var dateStr = params.fromDate || params.toDate || getISTDateString();
    var tally = await TallyEntry.findOne({ dateStr: dateStr }).lean();

    var filter = buildMongoDateBoundsFilter(params);
    var ledgerEntries = await LedgerEntry.find(filter).lean();
    ledgerEntries = filterByDateTimeWindow(ledgerEntries, params);

    var purchaseEntries = await PurchaseEntry.find(filter).lean();
    purchaseEntries = filterByDateTimeWindow(purchaseEntries, params);

    var ledgerSale = 0;
    var cashSale = 0;
    var upiSale = 0;
    ledgerEntries.forEach(function(e) {
      var amt = Number(e.totalAmount || 0);
      var method = normalizePaymentMethod(e.paymentMethod);
      ledgerSale += amt;
      if (method === 'ONLINE') upiSale += amt;
      else cashSale += amt;
    });

    var cashExpenses = 0;
    var onlineExpenses = 0;
    purchaseEntries.forEach(function(p) {
      var amt = Number(p.amount || 0);
      var method = normalizePaymentMethod(p.paymentMethod);
      if (method === 'ONLINE') onlineExpenses += amt;
      else cashExpenses += amt;
    });

    res.json({
      tally: tally || null,
      summary: {
        ledgerSale: ledgerSale,
        cashSale: cashSale,
        upiSale: upiSale,
        cashExpenses: cashExpenses,
        onlineExpenses: onlineExpenses,
        cashInHand: cashSale - cashExpenses
      }
    });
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
    var now = new Date();
    var parts = getISTDateTimeParts(now);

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
      dateStr: parts.dateStr || getISTDateString(now),
      timeStr: parts.timeStr || getISTTimeString(now),
      createdAt: now
    });
    await ledgerEntry.save();
    await deductSoldItemsFromInventory(norm.items);

    account.status = 'SETTLED';
    account.settledAt = now;
    account.updatedAt = now;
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
    var params = normalizeFilterQueryParams(req.query);
    var anchorDate = params.toDate || params.fromDate || getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var salesEntries = await LedgerEntry.find({
      dateStr: { $gte: minDate, $lte: anchorDate }
    }).lean();
    var purchaseEntries = await PurchaseEntry.find({
      dateStr: { $gte: shiftDateStr(anchorDate, -29), $lte: anchorDate }
    }).lean();

    var analytics = computeAnalyticsFromEntries(
      salesEntries,
      purchaseEntries,
      anchorDate,
      params.fromTime,
      params.toTime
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
    var params = normalizeFilterQueryParams(req.query);
    var filter = buildMongoDateBoundsFilter(params);
    var entries = await LedgerEntry.find(filter).sort({ createdAt: -1 }).limit(3000).lean();
    entries = filterByDateTimeWindow(entries, params);

    var purchases = await PurchaseEntry.find(filter).sort({ createdAt: -1 }).limit(3000).lean();
    purchases = filterByDateTimeWindow(purchases, params);

    var anchorDate = params.toDate || params.fromDate || getISTDateString();
    var minDate = shiftDateStr(anchorDate, -59);
    var growthSales = await LedgerEntry.find({
      dateStr: { $gte: minDate, $lte: anchorDate }
    }).lean();
    var growthPurchases = await PurchaseEntry.find({
      dateStr: { $gte: shiftDateStr(anchorDate, -29), $lte: anchorDate }
    }).lean();

    var analytics = computeAnalyticsFromEntries(
      growthSales,
      growthPurchases,
      anchorDate,
      params.fromTime,
      params.toTime
    );

    var totalBills = entries.length;
    var totalQty = 0;
    var totalRevenue = 0;
    var totalMarkdown = 0;
    var cashRevenue = 0;
    var onlineRevenue = 0;
    var itemMap = {};
    var categoryMap = {};

    entries.forEach(function(entry) {
      var amt = Number(entry.totalAmount || 0);
      var method = normalizePaymentMethod(entry.paymentMethod);
      totalQty += Number(entry.totalQty || 0);
      totalRevenue += amt;
      if (method === 'ONLINE') onlineRevenue += amt;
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

    var classifiedPurchases = purchases.map(function(p) {
      var cls = classifyExpenseType(p.rawName, p.note);
      var expType = p.expenseType || cls.type;
      var payMode = normalizePaymentMethod(p.paymentMethod);
      return Object.assign({}, p, {
        expenseType: expType,
        paymentMethod: payMode,
        classificationNote: cls.reason
      });
    });

    var personalExpenseTotal = classifiedPurchases
      .filter(function(p) { return p.expenseType === 'Personal'; })
      .reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);

    var operationalExpenseTotal = classifiedPurchases
      .filter(function(p) { return p.expenseType === 'Operational'; })
      .reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);

    var cashExpenseTotal = classifiedPurchases
      .filter(function(p) { return p.paymentMethod === 'CASH'; })
      .reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);

    var onlineExpenseTotal = classifiedPurchases
      .filter(function(p) { return p.paymentMethod === 'ONLINE'; })
      .reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);

    var totalPurchaseCost = personalExpenseTotal + operationalExpenseTotal;
    var periodProfit = totalRevenue - totalPurchaseCost;
    var cashInHand = cashRevenue - cashExpenseTotal;

    var abv = totalBills > 0 ? Number((totalRevenue / totalBills).toFixed(2)) : 0;
    var upt = totalBills > 0 ? Number((totalQty / totalBills).toFixed(2)) : 0;

    var workbook = new ExcelJS.Workbook();
    workbook.creator = 'Daily Sales Ledger';
    workbook.created = new Date();

    var summarySheet = workbook.addWorksheet('KPIs & Summary', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    summarySheet.columns = [
      { width: 34 },
      { width: 20 },
      { width: 42 },
      { width: 22 }
    ];

    var titleRow = summarySheet.addRow(['DAILY SALES LEDGER - KPI, PROFIT & EXPENSE REPORT']);
    summarySheet.mergeCells('A1:D1');
    titleRow.height = 32;
    titleRow.getCell(1).font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
    titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var fromDisplay = (params.fromDate || 'Beginning') + ' ' + (params.fromTime || '00:00');
    var toDisplay = (params.toDate || 'Latest') + ' ' + (params.toTime || '23:59');
    var filterLabel = 'From: ' + fromDisplay + '  |  To: ' + toDisplay;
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
      ['Total Sales (₹)', totalRevenue, 'Net sales after markdown', 'INR'],
      ['Total Qty Sold (Units)', totalQty, 'Sum of all quantities', 'Volume'],
      ['Total Bills (Entries)', totalBills, 'Completed transactions', 'Active'],
      ['Operational Expenses (₹)', operationalExpenseTotal, 'Business/raw/ops expenses', 'Operational'],
      ['Personal Expenses (₹)', personalExpenseTotal, 'Personal/home expenses', 'Personal'],
      ['Total Expenses (₹)', totalPurchaseCost, 'Operational + Personal expenses', 'Outgo'],
      ['Profit (Sale - Expenses) (₹)', periodProfit, 'Filtered Sales - Filtered Expenses', periodProfit >= 0 ? 'Profit' : 'Loss'],
      ['Cash Sale (₹)', cashRevenue, 'Bills settled via Cash', 'CASH'],
      ['UPI / Online Sale (₹)', onlineRevenue, 'Bills settled via Online/UPI', 'ONLINE'],
      ['Cash Expenses (₹)', cashExpenseTotal, 'Expenses paid in Cash', 'CASH OUT'],
      ['Online Expenses (₹)', onlineExpenseTotal, 'Expenses paid Online/UPI', 'ONLINE OUT'],
      ['Cash in Hand (Cash Sale - Cash Exp) (₹)', cashInHand, 'Net physical cash balance for period', cashInHand >= 0 ? 'Positive' : 'Deficit'],
      ['Total Markdown (₹)', totalMarkdown, 'Manual item discounts', 'Discount'],
      ['Daily Profit (₹)', analytics.profit.daily.netProfit, anchorDate + ': Sales ₹' + analytics.profit.daily.sales + ' - Exp ₹' + analytics.profit.daily.purchases, analytics.profit.daily.netProfit >= 0 ? 'Profit' : 'Loss'],
      ['Weekly Profit - Mon-Sun (₹)', analytics.profit.weekly.netProfit, 'Mon-Sun (' + analytics.profit.weekly.start + ' to ' + analytics.profit.weekly.end + '): Sales ₹' + analytics.profit.weekly.sales + ' - Exp ₹' + analytics.profit.weekly.purchases, analytics.profit.weekly.netProfit >= 0 ? 'Profit' : 'Loss'],
      ['Monthly Profit - 30d (₹)', analytics.profit.monthly.netProfit, '30d Sales ₹' + analytics.profit.monthly.sales + ' - 30d Exp ₹' + analytics.profit.monthly.purchases, analytics.profit.monthly.netProfit >= 0 ? 'Profit' : 'Loss'],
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
          if (idx === 6 || idx === 11 || (idx >= 13 && idx <= 15)) {
            fontColor = Number(r[1]) >= 0 ? 'FF059669' : 'FFDC2626';
          } else if (idx >= 18) {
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

    var expSheet = workbook.addWorksheet('Expenses Analysis', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    expSheet.columns = [
      { width: 26 },
      { width: 16 },
      { width: 16 },
      { width: 20 },
      { width: 18 },
      { width: 42 }
    ];

    var expTitleRow = expSheet.addRow(['EXPENSES ANALYSIS (OPERATIONAL VS PERSONAL | CASH VS ONLINE)']);
    expSheet.mergeCells('A1:F1');
    expTitleRow.height = 30;
    expTitleRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    expTitleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    expTitleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    var expSubRow = expSheet.addRow([filterLabel]);
    expSheet.mergeCells('A2:F2');
    expSubRow.height = 20;
    expSubRow.getCell(1).font = { italic: true, size: 10, color: { argb: 'FFE2E8F0' } };
    expSubRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    expSubRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

    expSheet.addRow([]).height = 10;

    var expSumHeader = expSheet.addRow(['Category / Mode', 'Entries', 'Cash (₹)', 'Online (₹)', 'Total Amount (₹)', 'Notes']);
    expSumHeader.height = 24;
    expSumHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C2D12' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    var opEntries = classifiedPurchases.filter(function(p) { return p.expenseType === 'Operational'; });
    var perEntries = classifiedPurchases.filter(function(p) { return p.expenseType === 'Personal'; });

    var opCash = opEntries.filter(function(p) { return p.paymentMethod === 'CASH'; }).reduce(function(a, b) { return a + Number(b.amount || 0); }, 0);
    var opOnline = opEntries.filter(function(p) { return p.paymentMethod === 'ONLINE'; }).reduce(function(a, b) { return a + Number(b.amount || 0); }, 0);
    var perCash = perEntries.filter(function(p) { return p.paymentMethod === 'CASH'; }).reduce(function(a, b) { return a + Number(b.amount || 0); }, 0);
    var perOnline = perEntries.filter(function(p) { return p.paymentMethod === 'ONLINE'; }).reduce(function(a, b) { return a + Number(b.amount || 0); }, 0);

    [
      ['Operational Expenses', opEntries.length, opCash, opOnline, operationalExpenseTotal, 'Cafe, raw material, rent, utilities, staff'],
      ['Personal Expenses', perEntries.length, perCash, perOnline, personalExpenseTotal, 'Home, family, personal, medical, self'],
      ['TOTAL EXPENSES', classifiedPurchases.length, cashExpenseTotal, onlineExpenseTotal, totalPurchaseCost, 'Sum of Operational & Personal expenses']
    ].forEach(function(r, idx) {
      var row = expSheet.addRow(r);
      row.height = 22;
      var isTotal = idx === 2;
      row.eachCell(function(cell, colNumber) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isTotal ? 'FFF59E0B' : (idx === 0 ? 'FFECFDF5' : 'FFFFF7ED') }
        };
        cell.font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: (colNumber === 1 || colNumber === 6) ? 'left' : 'center'
        };
      });
    });

    expSheet.addRow([]).height = 12;

    var expDetailHeader = expSheet.addRow(['Date & Time (IST)', 'Expense Name', 'Category', 'Payment Mode', 'Amount (₹)', 'Note']);
    expDetailHeader.height = 24;
    expDetailHeader.eachCell(function(cell) {
      cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
    });

    classifiedPurchases.forEach(function(p, idx) {
      var dtLabel = formatISTDateTimeDisplay(p.createdAt, p.dateStr, p.timeStr);
      var row = expSheet.addRow([
        dtLabel,
        p.rawName,
        p.expenseType,
        p.paymentMethod,
        Number(p.amount || 0),
        p.note || '-'
      ]);
      row.height = 22;
      var rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.font = {
          size: 11,
          bold: colNumber === 3 || colNumber === 4 || colNumber === 5,
          color: {
            argb: colNumber === 3
              ? (p.expenseType === 'Personal' ? 'FFB45309' : 'FF047857')
              : (colNumber === 4 ? (p.paymentMethod === 'ONLINE' ? 'FF0284C7' : 'FF059669') : 'FF0F172A')
          }
        };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: (colNumber === 2 || colNumber === 6) ? 'left' : 'center'
        };
      });
    });

    var ledgerSheet = workbook.addWorksheet('Detailed Ledger', {
      views: [{ state: 'frozen', ySplit: 1 }]
    });

    ledgerSheet.columns = [
      { header: 'Date (IST)', key: 'date', width: 15 },
      { header: 'Time (IST)', key: 'time', width: 15 },
      { header: 'Payment Method', key: 'paymentMethod', width: 16 },
      { header: 'Sold Items', key: 'items', width: 54 },
      { header: 'Total Qty', key: 'qty', width: 15 },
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
      var method = normalizePaymentMethod(entry.paymentMethod);
      var itemsText = (entry.items || []).map(function(i) {
        var exactName = resolveMenuItemName(i.name, i.price);
        var md = Number(i.markdown || 0);
        var mdText = md > 0 ? ' (-₹' + md + ' MD)' : '';
        return exactName + ' ₹' + i.price + ' x ' + i.qty + mdText;
      }).join(', ');

      var row = ledgerSheet.addRow({
        date: entry.dateStr,
        time: timeStr,
        paymentMethod: method,
        items: itemsText,
        qty: entry.totalQty,
        amount: entry.totalAmount
      });
      row.height = 22;

      var rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9';
      row.eachCell(function(cell, colNumber) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.font = {
          size: 11,
          bold: colNumber === 3,
          color: { argb: colNumber === 3 ? (method === 'ONLINE' ? 'FF0284C7' : 'FF059669') : 'FF0F172A' }
        };
        cell.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
        if (colNumber === 4) {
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

    var rangeTag = (params.fromDate && params.toDate)
      ? (params.fromDate === params.toDate ? params.fromDate : (params.fromDate + '_to_' + params.toDate))
      : (params.fromDate || params.toDate || 'All');
    var fileName = 'Sales_Ledger_' + rangeTag + '.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="' + fileName + '"');

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('Excel export error:', err);
    res.status(500).json({ error: 'Failed to export Excel' });
  }
});

const CLIENT_APP_JS = [
  "var STORAGE_KEY = 'cafe_ledger_backup_v1';",
  "var PURCHASE_STORAGE_KEY = 'cafe_purchase_book_v1';",
  "var TALLY_STORAGE_KEY = 'cafe_cash_upi_tally_v1';",
  "var RUQ_KAR_STORAGE_KEY = 'cafe_ruq_kar_v1';",
  "var INVENTORY_STORAGE_KEY = 'cafe_pos_inventory_v1';",
  "",
  "var cart = {};",
  "var activeMdItemId = null;",
  "var pendingPaymentConfirm = null;",
  "var ruqKarAccounts = [];",
  "var selectedRuqKarId = null;",
  "var inventoryItems = [];",
  "var cachedLedgerSalesSum = 0;",
  "var cachedExpenseTotalSum = 0;",
  "var cachedOperationalExpSum = 0;",
  "var cachedPersonalExpSum = 0;",
  "",
  "function byId(id) {",
  "  return document.getElementById(id);",
  "}",
  "",
  "function setText(id, text) {",
  "  var el = byId(id);",
  "  if (el) el.textContent = text;",
  "}",
  "",
  "function getItemSubtotal(item) {",
  "  var gross = Number(item.price || 0) * Number(item.qty || 0);",
  "  var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));",
  "  return Math.max(0, gross - md);",
  "}",
  "",
  "function getTodayIST() {",
  "  var now = new Date();",
  "  var ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));",
  "  return ist.toISOString().slice(0, 10);",
  "}",
  "",
  "function getCurrentTimeIST() {",
  "  var now = new Date();",
  "  var ist = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));",
  "  return ist.toISOString().slice(11, 16);",
  "}",
  "",
  "function getISTDateAndTimeClient(dateStr) {",
  "  var d = new Date(dateStr);",
  "  if (isNaN(d.getTime())) {",
  "    return { dateStr: '', timeStr: '' };",
  "  }",
  "  var ist = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));",
  "  var iso = ist.toISOString();",
  "  return {",
  "    dateStr: iso.slice(0, 10),",
  "    timeStr: iso.slice(11, 16)",
  "  };",
  "}",
  "",
  "function getISTTimeHHMM(dateStr) {",
  "  return getISTDateAndTimeClient(dateStr).timeStr;",
  "}",
  "",
  "function buildCreatedAtISOClient(dateStr, timeStr) {",
  "  var cleanD = String(dateStr || '').slice(0, 10) || getTodayIST();",
  "  var cleanT = String(timeStr || '').slice(0, 5) || getCurrentTimeIST();",
  "  var dt = new Date(cleanD + 'T' + cleanT + ':00+05:30');",
  "  return isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();",
  "}",
  "",
  "function formatDateTimeBadge(entry) {",
  "  if (entry && entry.createdAt) {",
  "    var d = new Date(entry.createdAt);",
  "    if (!isNaN(d.getTime())) {",
  "      return d.toLocaleString('en-IN', {",
  "        timeZone: 'Asia/Kolkata',",
  "        day: '2-digit',",
  "        month: 'short',",
  "        year: 'numeric',",
  "        hour: '2-digit',",
  "        minute: '2-digit',",
  "        hour12: true",
  "      });",
  "    }",
  "  }",
  "  return (entry.dateStr || '') + (entry.timeStr ? (' ' + entry.timeStr) : '');",
  "}",
  "",
  "function getLedgerFilterState() {",
  "  var fromDate = byId('filter-from-date') ? byId('filter-from-date').value : '';",
  "  var fromTime = byId('filter-from-time') ? byId('filter-from-time').value : '';",
  "  var toDate = byId('filter-to-date') ? byId('filter-to-date').value : '';",
  "  var toTime = byId('filter-to-time') ? byId('filter-to-time').value : '';",
  "  return {",
  "    fromDate: fromDate,",
  "    fromTime: fromTime,",
  "    toDate: toDate,",
  "    toTime: toTime",
  "  };",
  "}",
  "",
  "function getExpenseFilterState() {",
  "  var fromDate = byId('exp-filter-from-date') ? byId('exp-filter-from-date').value : '';",
  "  var fromTime = byId('exp-filter-from-time') ? byId('exp-filter-from-time').value : '';",
  "  var toDate = byId('exp-filter-to-date') ? byId('exp-filter-to-date').value : '';",
  "  var toTime = byId('exp-filter-to-time') ? byId('exp-filter-to-time').value : '';",
  "  return {",
  "    fromDate: fromDate,",
  "    fromTime: fromTime,",
  "    toDate: toDate,",
  "    toTime: toTime",
  "  };",
  "}",
  "",
  "function getTallyFilterState() {",
  "  var fromDate = byId('tally-from-date') ? byId('tally-from-date').value : '';",
  "  var fromTime = byId('tally-from-time') ? byId('tally-from-time').value : '';",
  "  var toDate = byId('tally-to-date') ? byId('tally-to-date').value : '';",
  "  var toTime = byId('tally-to-time') ? byId('tally-to-time').value : '';",
  "  return {",
  "    fromDate: fromDate,",
  "    fromTime: fromTime,",
  "    toDate: toDate,",
  "    toTime: toTime",
  "  };",
  "}",
  "",
  "function buildQueryFromState(state) {",
  "  var params = [];",
  "  var s = state || {};",
  "  if (s.fromDate) params.push('fromDate=' + encodeURIComponent(s.fromDate));",
  "  if (s.fromTime) params.push('fromTime=' + encodeURIComponent(s.fromTime));",
  "  if (s.toDate) params.push('toDate=' + encodeURIComponent(s.toDate));",
  "  if (s.toTime) params.push('toTime=' + encodeURIComponent(s.toTime));",
  "  return params.length > 0 ? '?' + params.join('&') : '';",
  "}",
  "",
  "function matchesDateTimeWindowClient(entry, state) {",
  "  var s = state || {};",
  "  var parts = getISTDateAndTimeClient(entry.createdAt);",
  "  var entryDate = parts.dateStr || String(entry.dateStr || '').slice(0, 10);",
  "  var entryTime = String(entry.timeStr || '').slice(0, 5) || parts.timeStr || '00:00';",
  "  var entryKey = entryDate + 'T' + entryTime;",
  "",
  "  var startKey = s.fromDate ? (s.fromDate + 'T' + (s.fromTime || '00:00')) : '';",
  "  var endKey = s.toDate ? (s.toDate + 'T' + (s.toTime || '23:59')) : '';",
  "",
  "  if (startKey && entryKey < startKey) return false;",
  "  if (endKey && entryKey > endKey) return false;",
  "",
  "  if (!s.fromDate && !s.toDate) {",
  "    if (s.fromTime && s.toTime && s.fromTime > s.toTime) {",
  "      if (entryTime < s.fromTime && entryTime > s.toTime) return false;",
  "    } else {",
  "      if (s.fromTime && entryTime < s.fromTime) return false;",
  "      if (s.toTime && entryTime > s.toTime) return false;",
  "    }",
  "  }",
  "  return true;",
  "}",
  "",
  "function shiftDateStrClient(dateStr, deltaDays) {",
  "  var parts = dateStr.split('-').map(Number);",
  "  var utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + (deltaDays * 24 * 60 * 60 * 1000);",
  "  return new Date(utc).toISOString().slice(0, 10);",
  "}",
  "",
  "function getMonSunWeekRangeClient(dateStr) {",
  "  var parts = dateStr.split('-').map(Number);",
  "  var utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));",
  "  var dayOfWeek = utcDate.getUTCDay();",
  "  var daysSinceMonday = (dayOfWeek + 6) % 7;",
  "  var start = shiftDateStrClient(dateStr, -daysSinceMonday);",
  "  var end = shiftDateStrClient(start, 6);",
  "  return { start: start, end: end };",
  "}",
  "",
  "function calcGrowthClient(currentVal, prevVal) {",
  "  if (prevVal === 0) {",
  "    if (currentVal === 0) return { label: '0.0%', status: 'Flat' };",
  "    return { label: 'N/A', status: 'New' };",
  "  }",
  "  var pct = ((currentVal - prevVal) / prevVal) * 100;",
  "  var sign = pct > 0 ? '+' : '';",
  "  return {",
  "    label: sign + pct.toFixed(1) + '%',",
  "    status: pct > 0 ? 'Up' : (pct < 0 ? 'Down' : 'Flat')",
  "  };",
  "}",
  "",
  "var SPECIAL_CHARS = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']'];",
  "function escapeRegExpClient(str) {",
  "  var s = String(str || '');",
  "  var out = '';",
  "  for (var i = 0; i < s.length; i++) {",
  "    var ch = s.charAt(i);",
  "    if (ch.charCodeAt(0) === 92 || SPECIAL_CHARS.indexOf(ch) !== -1) {",
  "      out += String.fromCharCode(92) + ch;",
  "    } else {",
  "      out += ch;",
  "    }",
  "  }",
  "  return out;",
  "}",
  "",
  "function containsPhraseClient(haystack, phrase) {",
  "  var cleanP = String(phrase || '').toLowerCase().trim();",
  "  if (!cleanP) return false;",
  "  var re = new RegExp('(^|[^a-z0-9])' + escapeRegExpClient(cleanP) + '([^a-z0-9]|$)', 'i');",
  "  return re.test(String(haystack || '').toLowerCase());",
  "}",
  "",
  "function classifyExpenseClient(rawName, note) {",
  "  var combined = (String(rawName || '') + ' ' + String(note || '')).toLowerCase();",
  "  var personalWords = ['personal', 'home', 'ghar', 'room rent', 'kiraya', 'family', 'kharcha', 'medicine', 'medical', 'doctor', 'hospital', 'health', 'gym', 'clothes', 'kapde', 'shoe', 'shoes', 'haircut', 'salon', 'recharge', 'gift', 'self'];",
  "  var operationalWords = ['operational', 'ops', 'cafe', 'shop', 'store', 'business', 'raw', 'milk', 'doodh', 'tea', 'chai', 'patti', 'sugar', 'chini', 'adrak', 'ginger', 'elaichi', 'laung', 'momo', 'momos', 'paneer', 'veg', 'maida', 'atta', 'oil', 'tel', 'bun', 'makkhan', 'butter', 'cookie', 'cookies', 'biscuit', 'cigarette', 'cig', 'pani', 'water', 'bottle', 'gas', 'cylinder', 'lpg', 'electricity', 'bijli', 'rent', 'staff', 'salary', 'cup', 'cups', 'kullhad', 'kulhad', 'plate', 'tissue', 'bag', 'cleaning'];",
  "",
  "  var isPer = personalWords.some(function(w) { return containsPhraseClient(combined, w); });",
  "  var isOp = operationalWords.some(function(w) { return containsPhraseClient(combined, w); });",
  "",
  "  if (isPer && !isOp) return 'Personal';",
  "  if (isOp && !isPer) return 'Operational';",
  "  if (isPer && isOp && (combined.indexOf('personal') !== -1 || combined.indexOf('home') !== -1 || combined.indexOf('ghar') !== -1)) {",
  "    return 'Personal';",
  "  }",
  "  return 'Operational';",
  "}",
  "",
  "function extractMenuMatchesClient(text) {",
  "  var lower = String(text || '').toLowerCase().trim();",
  "  if (!lower) return [];",
  "",
  "  var qtyMatch = lower.match(/(?:qty|q|x|\\*|\\bpcs\\b|\\bpc\\b|\\bpack\\b|\\bbox\\b)?\\s*[:=-]?\\s*(\\d{1,5})(?:\\s*(?:qty|pcs|pc|pack|packs|box|boxes|units|unit|x))?/i);",
  "  var numMatch = lower.match(/\\b(\\d{1,4})\\b/);",
  "  var qty = 1;",
  "  if (qtyMatch && Number(qtyMatch[1]) > 0 && Number(qtyMatch[1]) <= 10000) {",
  "    qty = Number(qtyMatch[1]);",
  "  } else if (numMatch && Number(numMatch[1]) > 0 && Number(numMatch[1]) <= 10000) {",
  "    qty = Number(numMatch[1]);",
  "  }",
  "",
  "  var priceMatch = lower.match(/(?:₹|rs\\.?|inr|\\@)\\s*(\\d+(?:\\.\\d+)?)|(\\d+)\\s*(?:rs|₹)/i);",
  "  var explicitPrice = priceMatch ? Number(priceMatch[1] || priceMatch[2]) : null;",
  "",
  "  var matches = MENU_ITEMS.filter(function(m) {",
  "    var cleanName = m.name.replace(/[²³]/g, '').trim();",
  "    return containsPhraseClient(lower, m.name) ||",
  "      (cleanName && containsPhraseClient(lower, cleanName)) ||",
  "      containsPhraseClient(lower, m.id);",
  "  });",
  "",
  "  if (matches.length > 0) {",
  "    if (explicitPrice !== null) {",
  "      var priceFiltered = matches.filter(function(m) { return Number(m.price) === explicitPrice; });",
  "      if (priceFiltered.length > 0) {",
  "        return priceFiltered.map(function(m) { return { menuItem: m, qty: qty }; });",
  "      }",
  "    }",
  "    return matches.map(function(m) { return { menuItem: m, qty: qty }; });",
  "  }",
  "",
  "  var fallbacks = [",
  "    { kw: 'chai', id: 'cutting chai-6' },",
  "    { kw: 'momo', id: 'veg.momo-30' },",
  "    { kw: 'momos', id: 'veg.momo-30' },",
  "    { kw: 'cookie', id: explicitPrice === 10 ? 'cookie-10' : 'cookie-5' },",
  "    { kw: 'cookies', id: explicitPrice === 10 ? 'cookie-10' : 'cookie-5' },",
  "    { kw: 'bun', id: 'bun makkhan-30' },",
  "    { kw: 'cigarette', id: explicitPrice === 15 ? 'cigarette-15' : 'cigarette-10' },",
  "    { kw: 'pani', id: explicitPrice === 20 ? 'pani-20' : 'pani-10' }",
  "  ];",
  "",
  "  var out = [];",
  "  fallbacks.forEach(function(fb) {",
  "    if (containsPhraseClient(lower, fb.kw)) {",
  "      var found = MENU_ITEMS.find(function(m) { return m.id === fb.id; });",
  "      if (found && !out.some(function(o) { return o.menuItem.id === found.id; })) {",
  "        out.push({ menuItem: found, qty: qty });",
  "      }",
  "    }",
  "  });",
  "  return out;",
  "}",
  "",
  "function getLocalEntries() {",
  "  try {",
  "    var raw = localStorage.getItem(STORAGE_KEY);",
  "    return raw ? JSON.parse(raw) : [];",
  "  } catch (e) {",
  "    return [];",
  "  }",
  "}",
  "",
  "function saveLocalEntry(items, paymentMethod) {",
  "  var entries = getLocalEntries();",
  "  var totalAmount = 0;",
  "  var totalQty = 0;",
  "  var formattedItems = items.map(function(item) {",
  "    var price = Number(item.price) || 0;",
  "    var qty = Number(item.qty) || 0;",
  "    var gross = price * qty;",
  "    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));",
  "    var subtotal = Math.max(0, gross - md);",
  "    totalAmount += subtotal;",
  "    totalQty += qty;",
  "    return {",
  "      name: String(item.name),",
  "      price: price,",
  "      qty: qty,",
  "      markdown: md,",
  "      subtotal: subtotal",
  "    };",
  "  });",
  "",
  "  var now = new Date();",
  "  var parts = getISTDateAndTimeClient(now.toISOString());",
  "  var newEntry = {",
  "    _id: 'local_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),",
  "    items: formattedItems,",
  "    paymentMethod: paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH',",
  "    totalAmount: totalAmount,",
  "    totalQty: totalQty,",
  "    dateStr: parts.dateStr || getTodayIST(),",
  "    timeStr: parts.timeStr || getCurrentTimeIST(),",
  "    createdAt: now.toISOString()",
  "  };",
  "",
  "  entries.unshift(newEntry);",
  "  try {",
  "    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));",
  "  } catch (e) {}",
  "  return newEntry;",
  "}",
  "",
  "function deleteLocalEntry(id) {",
  "  var entries = getLocalEntries().filter(function(e) { return e._id !== id; });",
  "  try {",
  "    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));",
  "  } catch (e) {}",
  "}",
  "",
  "function getLocalPurchases() {",
  "  try {",
  "    var raw = localStorage.getItem(PURCHASE_STORAGE_KEY);",
  "    return raw ? JSON.parse(raw) : [];",
  "  } catch (e) {",
  "    return [];",
  "  }",
  "}",
  "",
  "function saveLocalPurchase(rawName, amount, note, dateStr, timeStr, expenseType, paymentMethod) {",
  "  var list = getLocalPurchases();",
  "  var cleanD = dateStr || getTodayIST();",
  "  var cleanT = timeStr || getCurrentTimeIST();",
  "  var entry = {",
  "    _id: 'local_pur_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),",
  "    rawName: rawName,",
  "    amount: Number(amount),",
  "    note: note || '',",
  "    expenseType: expenseType || classifyExpenseClient(rawName, note),",
  "    paymentMethod: paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH',",
  "    dateStr: cleanD,",
  "    timeStr: cleanT,",
  "    createdAt: buildCreatedAtISOClient(cleanD, cleanT)",
  "  };",
  "  list.unshift(entry);",
  "  try {",
  "    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(list));",
  "  } catch (e) {}",
  "  return entry;",
  "}",
  "",
  "function deleteLocalPurchase(id) {",
  "  var list = getLocalPurchases().filter(function(p) { return p._id !== id; });",
  "  try {",
  "    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(list));",
  "  } catch (e) {}",
  "}",
  "",
  "function getLocalTallyMap() {",
  "  try {",
  "    var raw = localStorage.getItem(TALLY_STORAGE_KEY);",
  "    return raw ? JSON.parse(raw) : {};",
  "  } catch (e) {",
  "    return {};",
  "  }",
  "}",
  "",
  "function saveLocalTally(dateStr, tallyObj) {",
  "  var map = getLocalTallyMap();",
  "  map[dateStr] = Object.assign({}, tallyObj, { dateStr: dateStr, updatedAt: new Date().toISOString() });",
  "  try {",
  "    localStorage.setItem(TALLY_STORAGE_KEY, JSON.stringify(map));",
  "  } catch (e) {}",
  "}",
  "",
  "function getLocalRuqKar() {",
  "  try {",
  "    var raw = localStorage.getItem(RUQ_KAR_STORAGE_KEY);",
  "    return raw ? JSON.parse(raw) : [];",
  "  } catch (e) {",
  "    return [];",
  "  }",
  "}",
  "",
  "function saveLocalRuqKar(list) {",
  "  try {",
  "    localStorage.setItem(RUQ_KAR_STORAGE_KEY, JSON.stringify(list));",
  "  } catch (e) {}",
  "}",
  "",
  "function getLocalInventory() {",
  "  try {",
  "    var raw = localStorage.getItem(INVENTORY_STORAGE_KEY);",
  "    return raw ? JSON.parse(raw) : [];",
  "  } catch (e) {",
  "    return [];",
  "  }",
  "}",
  "",
  "function saveLocalInventory(list) {",
  "  try {",
  "    localStorage.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(list));",
  "  } catch (e) {}",
  "}",
  "",
  "function findMenuItemByAny(idOrName, price) {",
  "  var targetId = String(idOrName || '').toLowerCase();",
  "  return MENU_ITEMS.find(function(m) {",
  "    return m.id === targetId ||",
  "      (m.name.toLowerCase() === targetId && (price ? Number(m.price) === Number(price) : true));",
  "  }) || null;",
  "}",
  "",
  "function getStockForMenuItem(item) {",
  "  var found = inventoryItems.find(function(inv) {",
  "    return inv.productKey === item.id ||",
  "      (inv.productName && inv.productName.toLowerCase() === item.name.toLowerCase() && Number(inv.price || 0) === Number(item.price));",
  "  });",
  "  return found ? Number(found.stockQty || 0) : null;",
  "}",
  "",
  "function addMatchesToInventoryLocally(matches, note, dateStr) {",
  "  if (!Array.isArray(matches) || matches.length === 0) return [];",
  "  var list = getLocalInventory();",
  "  if (list.length === 0 && inventoryItems.length > 0) {",
  "    list = inventoryItems.map(function(i) { return Object.assign({}, i); });",
  "  }",
  "  var addedNames = [];",
  "  matches.forEach(function(m) {",
  "    var menuItem = m.menuItem;",
  "    var addQty = Number(m.qty) || 1;",
  "    if (!menuItem || addQty <= 0) return;",
  "",
  "    var existing = list.find(function(inv) { return inv.productKey === menuItem.id; });",
  "    if (existing) {",
  "      existing.stockQty = Number(existing.stockQty || 0) + addQty;",
  "      existing.price = menuItem.price;",
  "      if (note) existing.note = 'Expense: ' + note;",
  "      existing.dateStr = dateStr || getTodayIST();",
  "      existing.updatedAt = new Date().toISOString();",
  "    } else {",
  "      list.unshift({",
  "        _id: 'local_inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),",
  "        productKey: menuItem.id,",
  "        productName: menuItem.name,",
  "        price: menuItem.price,",
  "        stockQty: addQty,",
  "        note: note ? ('Expense: ' + note) : 'Auto-added from Expenses',",
  "        dateStr: dateStr || getTodayIST(),",
  "        updatedAt: new Date().toISOString()",
  "      });",
  "    }",
  "    addedNames.push('+' + addQty + ' ' + menuItem.name);",
  "  });",
  "",
  "  inventoryItems = list;",
  "  saveLocalInventory(list);",
  "  renderInventoryUI();",
  "  renderMenu();",
  "  renderRuqKarMenu();",
  "  return addedNames;",
  "}",
  "",
  "function deductInventoryLocally(soldItems) {",
  "  if (!Array.isArray(soldItems) || soldItems.length === 0) return;",
  "  var list = getLocalInventory();",
  "  if (list.length === 0 && inventoryItems.length > 0) {",
  "    list = inventoryItems.map(function(i) { return Object.assign({}, i); });",
  "  }",
  "  soldItems.forEach(function(sold) {",
  "    var qty = Number(sold.qty) || 0;",
  "    if (qty <= 0) return;",
  "    var menuMatch = findMenuItemByAny(sold.id || sold.name, sold.price);",
  "    var key = menuMatch ? menuMatch.id : (String(sold.name || '').toLowerCase() + (sold.price ? ('-' + sold.price) : ''));",
  "    var target = list.find(function(inv) {",
  "      return inv.productKey === key ||",
  "        (menuMatch && inv.productName && inv.productName.toLowerCase() === menuMatch.name.toLowerCase() && Number(inv.price || 0) === Number(menuMatch.price));",
  "    });",
  "    if (target) {",
  "      target.stockQty = Math.max(0, Number(target.stockQty || 0) - qty);",
  "      target.updatedAt = new Date().toISOString();",
  "    }",
  "  });",
  "  inventoryItems = list;",
  "  saveLocalInventory(list);",
  "  renderMenu();",
  "  renderRuqKarMenu();",
  "  renderInventoryUI();",
  "}",
  "",
  "function mergeInventoryWithLocal(serverList, localList) {",
  "  var map = {};",
  "  (localList || []).forEach(function(item) {",
  "    var k = item.productKey || String(item._id);",
  "    map[k] = Object.assign({}, item);",
  "  });",
  "  (serverList || []).forEach(function(item) {",
  "    var k = item.productKey || String(item._id);",
  "    map[k] = Object.assign({}, item);",
  "  });",
  "  return Object.values(map).sort(function(a, b) {",
  "    return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);",
  "  });",
  "}",
  "",
  "function populateInventoryProductSelect() {",
  "  var select = byId('inv-product-select');",
  "  if (!select) return;",
  "  var currentVal = select.value;",
  "  var optionsHtml = MENU_ITEMS.map(function(m) {",
  "    return '<option value=\"' + m.id + '\">' + m.name + ' (₹' + m.price + ')</option>';",
  "  }).join('');",
  "  select.innerHTML = optionsHtml;",
  "  if (currentVal && MENU_ITEMS.some(function(m) { return m.id === currentVal; })) {",
  "    select.value = currentVal;",
  "  }",
  "}",
  "",
  "function renderInventoryUI() {",
  "  var tbody = byId('inventory-body');",
  "  var totalSkus = inventoryItems.length;",
  "  var totalUnits = 0;",
  "  var lowStockCount = 0;",
  "",
  "  inventoryItems.forEach(function(it) {",
  "    var q = Number(it.stockQty || 0);",
  "    totalUnits += q;",
  "    if (q <= 5) lowStockCount += 1;",
  "  });",
  "",
  "  setText('inv-stat-skus', String(totalSkus));",
  "  setText('inv-stat-units', String(totalUnits));",
  "  setText('inv-stat-low', String(lowStockCount));",
  "",
  "  if (!tbody) return;",
  "  if (inventoryItems.length === 0) {",
  "    tbody.innerHTML = '<tr><td colspan=\"6\" style=\"text-align:center;color:#94a3b8;padding:20px;\">No stock added yet. Select a product and Qty above to add stock for POS billing.</td></tr>';",
  "    return;",
  "  }",
  "",
  "  tbody.innerHTML = inventoryItems.map(function(it) {",
  "    var q = Number(it.stockQty || 0);",
  "    var statusBadge = q <= 0",
  "      ? '<span style=\"color:#ef4444;font-weight:700;\">Out of Stock</span>'",
  "      : (q <= 5",
  "        ? '<span style=\"color:#f59e0b;font-weight:700;\">Low Stock</span>'",
  "        : '<span style=\"color:#10b981;font-weight:700;\">In Stock</span>');",
  "",
  "    return '<tr>' +",
  "      '<td><strong>' + it.productName + '</strong>' + (it.price ? (' <span style=\"color:#94a3b8;\">(₹' + it.price + ')</span>') : '') + '</td>' +",
  "      '<td><strong>' + q + '</strong></td>' +",
  "      '<td>' + statusBadge + '</td>' +",
  "      '<td style=\"color:#94a3b8;\">' + (it.note || '-') + '</td>' +",
  "      '<td style=\"white-space:nowrap;\">' +",
  "        '<button type=\"button\" class=\"qty-btn\" style=\"display:inline-flex;margin-right:4px;\" data-inv-action=\"dec\" data-inv-key=\"' + it.productKey + '\">-</button>' +",
  "        '<button type=\"button\" class=\"qty-btn\" style=\"display:inline-flex;\" data-inv-action=\"inc\" data-inv-key=\"' + it.productKey + '\">+</button>' +",
  "      '</td>' +",
  "      '<td><button type=\"button\" class=\"del-btn\" data-inv-del-key=\"' + it.productKey + '\" data-inv-id=\"' + (it._id || '') + '\">Delete</button></td>' +",
  "    '</tr>';",
  "  }).join('');",
  "}",
  "",
  "function loadInventory() {",
  "  inventoryItems = mergeInventoryWithLocal([], getLocalInventory());",
  "  renderInventoryUI();",
  "  renderMenu();",
  "  renderRuqKarMenu();",
  "",
  "  fetch('/api/inventory')",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Inventory fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      var serverList = data.inventory || [];",
  "      inventoryItems = mergeInventoryWithLocal(serverList, getLocalInventory());",
  "      saveLocalInventory(inventoryItems);",
  "      renderInventoryUI();",
  "      renderMenu();",
  "      renderRuqKarMenu();",
  "    })",
  "    .catch(function() {",
  "      inventoryItems = mergeInventoryWithLocal([], getLocalInventory());",
  "      renderInventoryUI();",
  "      renderMenu();",
  "      renderRuqKarMenu();",
  "    });",
  "}",
  "",
  "function menuItemPrice(m) {",
  "  return m && m.price ? Number(m.price) : 0;",
  "}",
  "",
  "function addInventoryStock(e) {",
  "  e.preventDefault();",
  "  var selectEl = byId('inv-product-select');",
  "  var qtyEl = byId('inv-qty');",
  "  var noteEl = byId('inv-note');",
  "  var dateEl = byId('inv-date');",
  "",
  "  var selectedId = selectEl ? selectEl.value : '';",
  "  var qty = qtyEl ? parseInt(qtyEl.value, 10) : NaN;",
  "  var note = noteEl ? noteEl.value.trim() : '';",
  "  var dateStr = (dateEl && dateEl.value) || getTodayIST();",
  "",
  "  var menuObj = MENU_ITEMS.find(function(m) { return m.id === selectedId; });",
  "  if (!menuObj || isNaN(qty) || qty <= 0) {",
  "    showToast('Select product & valid Qty');",
  "    return;",
  "  }",
  "",
  "  var btn = byId('inv-add-btn');",
  "  if (btn) btn.disabled = true;",
  "",
  "  var payload = {",
  "    product: menuObj.id,",
  "    productName: menuObj.name,",
  "    price: menuObj.price,",
  "    qty: qty,",
  "    note: note,",
  "    dateStr: dateStr",
  "  };",
  "",
  "  fetch('/api/inventory', {",
  "    method: 'POST',",
  "    headers: { 'Content-Type': 'application/json' },",
  "    body: JSON.stringify(payload)",
  "  })",
  "  .then(function(res) {",
  "    if (!res.ok) throw new Error('Save failed');",
  "    return res.json();",
  "  })",
  "  .then(function(data) {",
  "    if (data && data.item) {",
  "      inventoryItems = mergeInventoryWithLocal([data.item], inventoryItems);",
  "    } else {",
  "      inventoryItems = mergeInventoryWithLocal([], inventoryItems);",
  "    }",
  "    saveLocalInventory(inventoryItems);",
  "    if (qtyEl) qtyEl.value = '';",
  "    if (noteEl) noteEl.value = '';",
  "    renderInventoryUI();",
  "    renderMenu();",
  "    renderRuqKarMenu();",
  "    showToast('Added ' + qty + ' ' + menuObj.name + ' to stock!');",
  "  })",
  "  .catch(function() {",
  "    var existing = inventoryItems.find(function(i) { return i.productKey === menuObj.id; });",
  "    if (existing) {",
  "      existing.stockQty = Number(existing.stockQty || 0) + qty;",
  "      if (note) existing.note = note;",
  "      existing.dateStr = dateStr;",
  "      existing.updatedAt = new Date().toISOString();",
  "    } else {",
  "      inventoryItems.unshift({",
  "        _id: 'local_inv_' + Date.now(),",
  "        productKey: menuObj.id,",
  "        productName: menuObj.name,",
  "        price: menuItemPrice(menuObj),",
  "        stockQty: qty,",
  "        note: note,",
  "        dateStr: dateStr,",
  "        updatedAt: new Date().toISOString()",
  "      });",
  "    }",
  "    saveLocalInventory(inventoryItems);",
  "    if (qtyEl) qtyEl.value = '';",
  "    if (noteEl) noteEl.value = '';",
  "    renderInventoryUI();",
  "    renderMenu();",
  "    renderRuqKarMenu();",
  "    showToast('Stock saved locally for ' + menuObj.name);",
  "  })",
  "  .finally(function() {",
  "    if (btn) btn.disabled = false;",
  "  });",
  "}",
  "",
  "function adjustInventoryStock(productKey, delta) {",
  "  var target = inventoryItems.find(function(i) { return i.productKey === productKey; });",
  "  if (!target) return;",
  "  var nextQty = Math.max(0, Number(target.stockQty || 0) + delta);",
  "  target.stockQty = nextQty;",
  "  target.updatedAt = new Date().toISOString();",
  "  saveLocalInventory(inventoryItems);",
  "  renderInventoryUI();",
  "  renderMenu();",
  "  renderRuqKarMenu();",
  "",
  "  if (target._id && String(target._id).indexOf('local_inv_') !== 0) {",
  "    fetch('/api/inventory/' + target._id, {",
  "      method: 'PATCH',",
  "      headers: { 'Content-Type': 'application/json' },",
  "      body: JSON.stringify({ stockQty: nextQty })",
  "    }).catch(function() {});",
  "  }",
  "}",
  "",
  "function deleteInventoryStock(productKey, id) {",
  "  if (!confirm('Remove this item from inventory?')) return;",
  "  inventoryItems = inventoryItems.filter(function(i) { return i.productKey !== productKey; });",
  "  saveLocalInventory(inventoryItems);",
  "  renderInventoryUI();",
  "  renderMenu();",
  "  renderRuqKarMenu();",
  "  showToast('Inventory item removed');",
  "",
  "  if (id && String(id).indexOf('local_inv_') !== 0) {",
  "    fetch('/api/inventory/' + id, { method: 'DELETE' }).catch(function() {});",
  "  }",
  "}",
  "",
  "function recomputeAccountTotals(acc) {",
  "  var totalAmount = 0;",
  "  var totalQty = 0;",
  "  acc.items = (acc.items || []).filter(function(i) { return Number(i.qty || 0) > 0; }).map(function(i) {",
  "    var price = Number(i.price || 0);",
  "    var qty = Number(i.qty || 0);",
  "    var gross = price * qty;",
  "    var md = Math.max(0, Math.min(gross, Number(i.markdown || 0)));",
  "    var sub = Math.max(0, gross - md);",
  "    totalAmount += sub;",
  "    totalQty += qty;",
  "    return Object.assign({}, i, { price: price, qty: qty, markdown: md, subtotal: sub });",
  "  });",
  "  acc.totalAmount = totalAmount;",
  "  acc.totalQty = totalQty;",
  "  return acc;",
  "}",
  "",
  "function mergeAccountsWithLocal(serverList, localList) {",
  "  var map = {};",
  "  (localList || []).forEach(function(a) {",
  "    map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a));",
  "  });",
  "  (serverList || []).forEach(function(a) {",
  "    map[String(a._id)] = recomputeAccountTotals(Object.assign({}, a));",
  "  });",
  "  return Object.values(map).sort(function(a, b) {",
  "    return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);",
  "  });",
  "}",
  "",
  "function renderMenuInto(containerId, onSelect) {",
  "  var menuGrid = byId(containerId);",
  "  if (!menuGrid) return;",
  "  menuGrid.innerHTML = '';",
  "",
  "  MENU_ITEMS.forEach(function(item) {",
  "    var stockVal = getStockForMenuItem(item);",
  "    var stockBadge = stockVal !== null",
  "      ? ('<span class=\"item-stock ' + (stockVal <= 0 ? 'out' : (stockVal <= 5 ? 'low' : 'ok')) + '\">Stock: ' + stockVal + '</span>')",
  "      : '';",
  "",
  "    var btn = document.createElement('button');",
  "    btn.type = 'button';",
  "    btn.className = 'item-btn';",
  "    btn.innerHTML = '<span class=\"item-name\">' + item.name + '</span><span class=\"item-price\">₹' + item.price + '</span>' + stockBadge;",
  "    btn.addEventListener('click', function() {",
  "      onSelect(item);",
  "    });",
  "    menuGrid.appendChild(btn);",
  "  });",
  "}",
  "",
  "function renderMenu() {",
  "  renderMenuInto('menu-grid', addToCart);",
  "}",
  "",
  "function renderRuqKarMenu() {",
  "  renderMenuInto('rk-menu-grid', addItemToSelectedRuqKar);",
  "}",
  "",
  "function addToCart(item) {",
  "  if (cart[item.id]) {",
  "    cart[item.id].qty += 1;",
  "  } else {",
  "    cart[item.id] = {",
  "      id: item.id,",
  "      name: item.name,",
  "      price: item.price,",
  "      qty: 1,",
  "      markdown: 0",
  "    };",
  "  }",
  "  renderCart();",
  "}",
  "",
  "function updateQty(id, delta) {",
  "  if (!cart[id]) return;",
  "  cart[id].qty += delta;",
  "  if (cart[id].qty <= 0) {",
  "    delete cart[id];",
  "  } else {",
  "    var gross = cart[id].price * cart[id].qty;",
  "    if (cart[id].markdown > gross) {",
  "      cart[id].markdown = gross;",
  "    }",
  "  }",
  "  renderCart();",
  "}",
  "",
  "function openMdModal(id) {",
  "  var item = cart[id];",
  "  if (!item) return;",
  "  activeMdItemId = id;",
  "",
  "  var gross = item.price * item.qty;",
  "  var curMd = Number(item.markdown || 0);",
  "",
  "  setText('md-modal-title', 'Markdown: ' + item.name + ' ₹' + item.price);",
  "  setText('md-modal-meta', 'Gross: ₹' + gross + ' | Current MD: ₹' + curMd + ' | Tap 1–10 to apply');",
  "",
  "  var numBtns = document.querySelectorAll('.md-num-btn');",
  "  numBtns.forEach(function(btn) {",
  "    var val = Number(btn.getAttribute('data-val'));",
  "    btn.classList.toggle('selected', val === curMd);",
  "    btn.disabled = val > gross;",
  "  });",
  "",
  "  var backdrop = byId('md-modal-backdrop');",
  "  if (backdrop) backdrop.classList.add('open');",
  "}",
  "",
  "function closeMdModal() {",
  "  activeMdItemId = null;",
  "  var backdrop = byId('md-modal-backdrop');",
  "  if (backdrop) backdrop.classList.remove('open');",
  "}",
  "",
  "function applyMarkdownValue(val) {",
  "  var id = activeMdItemId;",
  "  if (!id || !cart[id]) {",
  "    closeMdModal();",
  "    return;",
  "  }",
  "  var item = cart[id];",
  "  var gross = item.price * item.qty;",
  "  var num = Math.max(0, Number(val) || 0);",
  "  var clamped = Math.min(gross, num);",
  "",
  "  item.markdown = clamped;",
  "  closeMdModal();",
  "  renderCart();",
  "  showToast(clamped > 0 ? ('Markdown ₹' + clamped + ' applied') : 'Markdown cleared');",
  "}",
  "",
  "function openPaymentModal(config) {",
  "  pendingPaymentConfirm = config;",
  "  setText('pay-modal-title', config.title || 'Choose Payment Method');",
  "  setText('pay-modal-meta', config.meta || 'Select Online or Cash');",
  "  if (byId('pay-online-btn')) byId('pay-online-btn').textContent = config.onlineLabel || 'Online / UPI';",
  "  if (byId('pay-cash-btn')) byId('pay-cash-btn').textContent = config.cashLabel || 'Cash';",
  "  var backdrop = byId('pay-modal-backdrop');",
  "  if (backdrop) backdrop.classList.add('open');",
  "}",
  "",
  "function closePaymentModal() {",
  "  pendingPaymentConfirm = null;",
  "  var backdrop = byId('pay-modal-backdrop');",
  "  if (backdrop) backdrop.classList.remove('open');",
  "}",
  "",
  "function handlePaymentChoice(method) {",
  "  var cfg = pendingPaymentConfirm;",
  "  closePaymentModal();",
  "  if (cfg && typeof cfg.onSelect === 'function') {",
  "    cfg.onSelect(method);",
  "  }",
  "}",
  "",
  "function clearCart() {",
  "  cart = {};",
  "  renderCart();",
  "}",
  "",
  "function renderCart() {",
  "  var container = byId('cart-items');",
  "  var saveBtn = byId('save-btn');",
  "  if (!container || !saveBtn) return;",
  "",
  "  var keys = Object.keys(cart);",
  "  if (keys.length === 0) {",
  "    container.innerHTML = '<div class=\"cart-empty\">Tap any item to add</div>';",
  "    setText('cart-qty', '0');",
  "    setText('cart-total', '0');",
  "    saveBtn.disabled = true;",
  "    return;",
  "  }",
  "",
  "  var totalQty = 0;",
  "  var totalAmount = 0;",
  "  var html = '';",
  "",
  "  keys.forEach(function(k) {",
  "    var item = cart[k];",
  "    var gross = item.price * item.qty;",
  "    var md = Math.max(0, Math.min(gross, Number(item.markdown || 0)));",
  "    var sub = Math.max(0, gross - md);",
  "    totalQty += item.qty;",
  "    totalAmount += sub;",
  "",
  "    var subText = md > 0",
  "      ? ('Subtotal: ₹' + sub + ' <span class=\"md-tag\">(-₹' + md + ' MD)</span>')",
  "      : ('Subtotal: ₹' + sub);",
  "",
  "    html += '<div class=\"cart-row\">' +",
  "      '<div class=\"cart-row-info\">' +",
  "        '<span class=\"cart-row-title\">' + item.name + ' ₹' + item.price + '</span>' +",
  "        '<span class=\"cart-row-sub\">' + subText + '</span>' +",
  "      '</div>' +",
  "      '<button type=\"button\" class=\"md-btn ' + (md > 0 ? 'has-md' : '') + '\" data-action=\"md\" data-id=\"' + item.id + '\" title=\"Manual Markdown\">' +",
  "        (md > 0 ? ('MD -₹' + md) : 'MD') +",
  "      '</button>' +",
  "      '<div class=\"qty-controls\">' +",
  "        '<button type=\"button\" class=\"qty-btn\" data-action=\"dec\" data-id=\"' + item.id + '\">-</button>' +",
  "        '<span class=\"qty-val\">' + item.qty + '</span>' +",
  "        '<button type=\"button\" class=\"qty-btn\" data-action=\"inc\" data-id=\"' + item.id + '\">+</button>' +",
  "      '</div>' +",
  "    '</div>';",
  "  });",
  "",
  "  container.innerHTML = html;",
  "  setText('cart-qty', String(totalQty));",
  "  setText('cart-total', String(totalAmount));",
  "  saveBtn.disabled = false;",
  "}",
  "",
  "function executePosSave(items, paymentMethod) {",
  "  var saveBtn = byId('save-btn');",
  "  if (saveBtn) {",
  "    saveBtn.disabled = true;",
  "    saveBtn.textContent = 'Saving...';",
  "  }",
  "",
  "  fetch('/api/ledger', {",
  "    method: 'POST',",
  "    headers: { 'Content-Type': 'application/json' },",
  "    body: JSON.stringify({ items: items, paymentMethod: paymentMethod })",
  "  })",
  "  .then(function(res) {",
  "    if (!res.ok) throw new Error('Server save failed');",
  "    return res.json();",
  "  })",
  "  .then(function() {",
  "    deductInventoryLocally(items);",
  "    clearCart();",
  "    showToast('Saved (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ') at ' + getCurrentTimeIST() + '!');",
  "  })",
  "  .catch(function() {",
  "    saveLocalEntry(items, paymentMethod);",
  "    deductInventoryLocally(items);",
  "    clearCart();",
  "    showToast('Saved (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ') locally!');",
  "  })",
  "  .finally(function() {",
  "    if (saveBtn) {",
  "      saveBtn.textContent = 'Save to Ledger';",
  "      saveBtn.disabled = Object.keys(cart).length === 0;",
  "    }",
  "  });",
  "}",
  "",
  "function saveToLedger() {",
  "  var keys = Object.keys(cart);",
  "  if (keys.length === 0) return;",
  "",
  "  var items = keys.map(function(k) {",
  "    var it = cart[k];",
  "    return {",
  "      id: it.id,",
  "      name: it.name,",
  "      price: it.price,",
  "      qty: it.qty,",
  "      markdown: Number(it.markdown || 0),",
  "      subtotal: getItemSubtotal(it)",
  "    };",
  "  });",
  "",
  "  var totalAmt = items.reduce(function(sum, i) { return sum + Number(i.subtotal || 0); }, 0);",
  "  var totalUnits = items.reduce(function(sum, i) { return sum + Number(i.qty || 0); }, 0);",
  "",
  "  openPaymentModal({",
  "    title: 'POS Bill — ₹' + totalAmt + ' (' + totalUnits + ' items)',",
  "    meta: 'Choose Online (UPI) or Cash — auto-syncs to Ledger & Tally:',",
  "    onlineLabel: 'Online / UPI',",
  "    cashLabel: 'Cash',",
  "    onSelect: function(method) {",
  "      executePosSave(items, method);",
  "    }",
  "  });",
  "}",
  "",
  "function getSelectedRuqKarAccount() {",
  "  if (!selectedRuqKarId) return null;",
  "  return ruqKarAccounts.find(function(a) { return String(a._id) === String(selectedRuqKarId); }) || null;",
  "}",
  "",
  "function renderRuqKarUI() {",
  "  var openAccounts = ruqKarAccounts.filter(function(a) { return a.status === 'OPEN'; });",
  "  if (!selectedRuqKarId && openAccounts.length > 0) {",
  "    selectedRuqKarId = openAccounts[0]._id;",
  "  }",
  "",
  "  var totalPendingAmount = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalAmount || 0); }, 0);",
  "  var totalPendingQty = openAccounts.reduce(function(sum, a) { return sum + Number(a.totalQty || 0); }, 0);",
  "",
  "  setText('rk-stat-customers', String(openAccounts.length));",
  "  setText('rk-stat-qty', String(totalPendingQty));",
  "  setText('rk-stat-due', '₹' + totalPendingAmount);",
  "",
  "  var chipsEl = byId('rk-customer-chips');",
  "  if (chipsEl) {",
  "    if (openAccounts.length === 0) {",
  "      chipsEl.innerHTML = '<div class=\"cart-empty\" style=\"padding:10px 0;\">No open Ruq_Kar accounts yet. Add Balaji or any customer above.</div>';",
  "    } else {",
  "      chipsEl.innerHTML = openAccounts.map(function(acc) {",
  "        var isSelected = String(acc._id) === String(selectedRuqKarId);",
  "        return '<button type=\"button\" class=\"rk-chip ' + (isSelected ? 'selected' : '') + '\" data-rk-id=\"' + acc._id + '\">' +",
  "          '<span>' + acc.customerName + '</span>' +",
  "          '<span class=\"rk-chip-amt\">₹' + Number(acc.totalAmount || 0) + '</span>' +",
  "        '</button>';",
  "      }).join('');",
  "    }",
  "  }",
  "",
  "  var activeAcc = getSelectedRuqKarAccount();",
  "  var itemsEl = byId('rk-active-items');",
  "  var settleBtn = byId('rk-settle-btn');",
  "  var deleteAccBtn = byId('rk-delete-acc-btn');",
  "",
  "  if (!activeAcc) {",
  "    setText('rk-active-title', 'Select or Add Customer (e.g., Balaji)');",
  "    if (itemsEl) itemsEl.innerHTML = '<div class=\"cart-empty\">No customer selected</div>';",
  "    setText('rk-active-qty', '0');",
  "    setText('rk-active-total', '0');",
  "    if (settleBtn) settleBtn.disabled = true;",
  "    if (deleteAccBtn) deleteAccBtn.disabled = true;",
  "    return;",
  "  }",
  "",
  "  setText('rk-active-title', activeAcc.customerName + (activeAcc.phone ? (' (' + activeAcc.phone + ')') : ''));",
  "  if (deleteAccBtn) deleteAccBtn.disabled = false;",
  "",
  "  if (!activeAcc.items || activeAcc.items.length === 0) {",
  "    if (itemsEl) itemsEl.innerHTML = '<div class=\"cart-empty\">Tap menu items to add to ' + activeAcc.customerName + '\\'s Ruq_Kar</div>';",
  "    setText('rk-active-qty', '0');",
  "    setText('rk-active-total', '0');",
  "    if (settleBtn) settleBtn.disabled = true;",
  "    return;",
  "  }",
  "",
  "  var html = activeAcc.items.map(function(it, idx) {",
  "    var subText = Number(it.markdown || 0) > 0",
  "      ? ('Subtotal: ₹' + it.subtotal + ' <span class=\"md-tag\">(-₹' + it.markdown + ' MD)</span>')",
  "      : ('Subtotal: ₹' + it.subtotal);",
  "",
  "    return '<div class=\"cart-row\">' +",
  "      '<div class=\"cart-row-info\">' +",
  "        '<span class=\"cart-row-title\">' + it.name + ' ₹' + it.price + '</span>' +",
  "        '<span class=\"cart-row-sub\">' + subText + '</span>' +",
  "      '</div>' +",
  "      '<div class=\"qty-controls\">' +",
  "        '<button type=\"button\" class=\"qty-btn\" data-rk-action=\"dec\" data-idx=\"' + idx + '\">-</button>' +",
  "        '<span class=\"qty-val\">' + it.qty + '</span>' +",
  "        '<button type=\"button\" class=\"qty-btn\" data-rk-action=\"inc\" data-idx=\"' + idx + '\">+</button>' +",
  "      '</div>' +",
  "    '</div>';",
  "  }).join('');",
  "",
  "  if (itemsEl) itemsEl.innerHTML = html;",
  "  setText('rk-active-qty', String(activeAcc.totalQty || 0));",
  "  setText('rk-active-total', String(activeAcc.totalAmount || 0));",
  "  if (settleBtn) settleBtn.disabled = Number(activeAcc.totalQty || 0) <= 0;",
  "}",
  "",
  "function loadRuqKarAccounts() {",
  "  var localList = getLocalRuqKar();",
  "  ruqKarAccounts = mergeAccountsWithLocal([], localList);",
  "  renderRuqKarUI();",
  "",
  "  fetch('/api/ruq-kar?status=OPEN')",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      var serverOpen = data.accounts || [];",
  "      var localOpen = localList.filter(function(a) { return a.status === 'OPEN'; });",
  "      ruqKarAccounts = mergeAccountsWithLocal(serverOpen, localOpen);",
  "      saveLocalRuqKar(ruqKarAccounts);",
  "      renderRuqKarUI();",
  "    })",
  "    .catch(function() {",
  "      ruqKarAccounts = mergeAccountsWithLocal([], localList.filter(function(a) { return a.status === 'OPEN'; }));",
  "      renderRuqKarUI();",
  "    });",
  "}",
  "",
  "function createOrSelectRuqKarCustomer(e) {",
  "  e.preventDefault();",
  "  var nameInput = byId('rk-customer-name');",
  "  var phoneInput = byId('rk-customer-phone');",
  "  var customerName = nameInput ? nameInput.value.trim() : '';",
  "  var phone = phoneInput ? phoneInput.value.trim() : '';",
  "",
  "  if (!customerName) {",
  "    showToast('Enter customer name (e.g., Balaji)');",
  "    return;",
  "  }",
  "",
  "  var btn = byId('rk-create-btn');",
  "  if (btn) btn.disabled = true;",
  "",
  "  fetch('/api/ruq-kar', {",
  "    method: 'POST',",
  "    headers: { 'Content-Type': 'application/json' },",
  "    body: JSON.stringify({ customerName: customerName, phone: phone })",
  "  })",
  "  .then(function(res) {",
  "    if (!res.ok) throw new Error('Create failed');",
  "    return res.json();",
  "  })",
  "  .then(function(data) {",
  "    if (nameInput) nameInput.value = '';",
  "    if (phoneInput) phoneInput.value = '';",
  "    if (data.account && data.account._id) {",
  "      selectedRuqKarId = data.account._id;",
  "    }",
  "    showToast('Ruq_Kar ready for ' + customerName);",
  "    loadRuqKarAccounts();",
  "  })",
  "  .catch(function() {",
  "    var existing = ruqKarAccounts.find(function(a) {",
  "      return a.status === 'OPEN' && a.customerName.toLowerCase() === customerName.toLowerCase();",
  "    });",
  "    if (existing) {",
  "      if (phone) existing.phone = phone;",
  "      existing.updatedAt = new Date().toISOString();",
  "      selectedRuqKarId = existing._id;",
  "    } else {",
  "      var newAcc = {",
  "        _id: 'local_rk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),",
  "        customerName: customerName,",
  "        phone: phone,",
  "        status: 'OPEN',",
  "        items: [],",
  "        totalAmount: 0,",
  "        totalQty: 0,",
  "        dateStr: getTodayIST(),",
  "        createdAt: new Date().toISOString(),",
  "        updatedAt: new Date().toISOString()",
  "      };",
  "      ruqKarAccounts.unshift(newAcc);",
  "      selectedRuqKarId = newAcc._id;",
  "    }",
  "    saveLocalRuqKar(ruqKarAccounts);",
  "    if (nameInput) nameInput.value = '';",
  "    if (phoneInput) phoneInput.value = '';",
  "    renderRuqKarUI();",
  "    showToast('Ruq_Kar saved locally for ' + customerName);",
  "  })",
  "  .finally(function() {",
  "    if (btn) btn.disabled = false;",
  "  });",
  "}",
  "",
  "function addItemToSelectedRuqKar(item) {",
  "  var acc = getSelectedRuqKarAccount();",
  "  if (!acc) {",
  "    showToast('Select or add a customer first (e.g., Balaji)');",
  "    return;",
  "  }",
  "",
  "  var updatedItems = (acc.items || []).map(function(i) { return Object.assign({}, i); });",
  "  var existing = updatedItems.find(function(i) {",
  "    return (i.itemId && i.itemId === item.id) || (i.name === item.name && Number(i.price) === Number(item.price));",
  "  });",
  "",
  "  if (existing) {",
  "    existing.qty += 1;",
  "    existing.subtotal = Math.max(0, (existing.price * existing.qty) - Number(existing.markdown || 0));",
  "  } else {",
  "    updatedItems.push({",
  "      itemId: item.id,",
  "      name: item.name,",
  "      price: item.price,",
  "      qty: 1,",
  "      markdown: 0,",
  "      subtotal: item.price",
  "    });",
  "  }",
  "",
  "  acc.items = updatedItems;",
  "  acc.updatedAt = new Date().toISOString();",
  "  recomputeAccountTotals(acc);",
  "  saveLocalRuqKar(ruqKarAccounts);",
  "  renderRuqKarUI();",
  "  showToast('Added ' + item.name + ' to ' + acc.customerName);",
  "",
  "  if (String(acc._id).indexOf('local_rk_') !== 0) {",
  "    fetch('/api/ruq-kar/' + acc._id + '/items', {",
  "      method: 'POST',",
  "      headers: { 'Content-Type': 'application/json' },",
  "      body: JSON.stringify({",
  "        items: [{ itemId: item.id, name: item.name, price: item.price, qty: 1, markdown: 0 }]",
  "      })",
  "    })",
  "    .then(function(res) { return res.ok ? res.json() : null; })",
  "    .then(function(data) {",
  "      if (data && data.account) {",
  "        ruqKarAccounts = mergeAccountsWithLocal([data.account], ruqKarAccounts);",
  "        saveLocalRuqKar(ruqKarAccounts);",
  "        renderRuqKarUI();",
  "      }",
  "    })",
  "    .catch(function() {});",
  "  }",
  "}",
  "",
  "function adjustRuqKarItemQty(idx, delta) {",
  "  var acc = getSelectedRuqKarAccount();",
  "  if (!acc || !acc.items || !acc.items[idx]) return;",
  "",
  "  var target = acc.items[idx];",
  "  target.qty += delta;",
  "  if (target.qty <= 0) {",
  "    acc.items.splice(idx, 1);",
  "  } else {",
  "    var gross = target.price * target.qty;",
  "    if (target.markdown > gross) target.markdown = gross;",
  "    target.subtotal = Math.max(0, gross - target.markdown);",
  "  }",
  "",
  "  acc.updatedAt = new Date().toISOString();",
  "  recomputeAccountTotals(acc);",
  "  saveLocalRuqKar(ruqKarAccounts);",
  "  renderRuqKarUI();",
  "",
  "  if (String(acc._id).indexOf('local_rk_') !== 0) {",
  "    fetch('/api/ruq-kar/' + acc._id + '/items', {",
  "      method: 'PATCH',",
  "      headers: { 'Content-Type': 'application/json' },",
  "      body: JSON.stringify({ items: acc.items })",
  "    })",
  "    .then(function(res) { return res.ok ? res.json() : null; })",
  "    .then(function(data) {",
  "      if (data && data.account) {",
  "        ruqKarAccounts = mergeAccountsWithLocal([data.account], ruqKarAccounts);",
  "        saveLocalRuqKar(ruqKarAccounts);",
  "        renderRuqKarUI();",
  "      }",
  "    })",
  "    .catch(function() {});",
  "  }",
  "}",
  "",
  "function executeRuqKarSettle(acc, payloadItems, paymentMethod) {",
  "  var settleBtn = byId('rk-settle-btn');",
  "  if (settleBtn) {",
  "    settleBtn.disabled = true;",
  "    settleBtn.textContent = 'Settling...';",
  "  }",
  "",
  "  var isLocalAcc = String(acc._id).indexOf('local_rk_') === 0;",
  "",
  "  function finishSettle() {",
  "    deductInventoryLocally(payloadItems);",
  "    ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(acc._id); });",
  "    saveLocalRuqKar(ruqKarAccounts);",
  "    selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;",
  "    renderRuqKarUI();",
  "    if (settleBtn) {",
  "      settleBtn.textContent = 'Settle to Ledger';",
  "      settleBtn.disabled = false;",
  "    }",
  "  }",
  "",
  "  if (!isLocalAcc) {",
  "    fetch('/api/ruq-kar/' + acc._id + '/settle', {",
  "      method: 'POST',",
  "      headers: { 'Content-Type': 'application/json' },",
  "      body: JSON.stringify({ paymentMethod: paymentMethod })",
  "    })",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Settle failed');",
  "      return res.json();",
  "    })",
  "    .then(function() {",
  "      finishSettle();",
  "      showToast('Settled ' + acc.customerName + ' (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ')!');",
  "    })",
  "    .catch(function() {",
  "      fetch('/api/ledger', {",
  "        method: 'POST',",
  "        headers: { 'Content-Type': 'application/json' },",
  "        body: JSON.stringify({ items: payloadItems, paymentMethod: paymentMethod })",
  "      }).catch(function() {",
  "        saveLocalEntry(payloadItems, paymentMethod);",
  "      });",
  "      finishSettle();",
  "      showToast('Settled (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ') to Ledger!');",
  "    });",
  "  } else {",
  "    fetch('/api/ledger', {",
  "      method: 'POST',",
  "      headers: { 'Content-Type': 'application/json' },",
  "      body: JSON.stringify({ items: payloadItems, paymentMethod: paymentMethod })",
  "    })",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Ledger save failed');",
  "      return res.json();",
  "    })",
  "    .then(function() {",
  "      finishSettle();",
  "      showToast('Settled ' + acc.customerName + ' (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ')!');",
  "    })",
  "    .catch(function() {",
  "      saveLocalEntry(payloadItems, paymentMethod);",
  "      finishSettle();",
  "      showToast('Settled (' + (paymentMethod === 'ONLINE' ? 'UPI / Online' : 'Cash') + ') locally!');",
  "    });",
  "  }",
  "}",
  "",
  "function settleSelectedRuqKarToLedger() {",
  "  var acc = getSelectedRuqKarAccount();",
  "  if (!acc) return;",
  "  recomputeAccountTotals(acc);",
  "  if (!acc.items || acc.items.length === 0 || acc.totalQty <= 0) {",
  "    showToast('No items to settle');",
  "    return;",
  "  }",
  "",
  "  var payloadItems = acc.items.map(function(i) {",
  "    return {",
  "      id: i.itemId || '',",
  "      name: i.name,",
  "      price: i.price,",
  "      qty: i.qty,",
  "      markdown: Number(i.markdown || 0),",
  "      subtotal: Number(i.subtotal || 0)",
  "    };",
  "  });",
  "",
  "  openPaymentModal({",
  "    title: 'Settle ' + acc.customerName + ' — ₹' + acc.totalAmount,",
  "    meta: 'Choose Online (UPI) or Cash before settling to Ledger:',",
  "    onlineLabel: 'Online / UPI',",
  "    cashLabel: 'Cash',",
  "    onSelect: function(method) {",
  "      executeRuqKarSettle(acc, payloadItems, method);",
  "    }",
  "  });",
  "}",
  "",
  "function deleteSelectedRuqKarAccount() {",
  "  var acc = getSelectedRuqKarAccount();",
  "  if (!acc) return;",
  "  if (!confirm('Remove ' + acc.customerName + '\\'s Ruq_Kar tab without adding to Ledger?')) return;",
  "",
  "  var targetId = acc._id;",
  "  ruqKarAccounts = ruqKarAccounts.filter(function(a) { return String(a._id) !== String(targetId); });",
  "  saveLocalRuqKar(ruqKarAccounts);",
  "  selectedRuqKarId = ruqKarAccounts.length > 0 ? ruqKarAccounts[0]._id : null;",
  "  renderRuqKarUI();",
  "  showToast('Removed ' + acc.customerName);",
  "",
  "  if (String(targetId).indexOf('local_rk_') !== 0) {",
  "    fetch('/api/ruq-kar/' + targetId, { method: 'DELETE' }).catch(function() {});",
  "  }",
  "}",
  "",
  "function switchTab(tab) {",
  "  var map = {",
  "    'pos': { btn: 'tab-pos', view: 'pos-view' },",
  "    'inventory': { btn: 'tab-inventory', view: 'inventory-view' },",
  "    'ruq-kar': { btn: 'tab-ruq-kar', view: 'ruq-kar-view' },",
  "    'expenses': { btn: 'tab-expenses', view: 'expenses-view' },",
  "    'ledger': { btn: 'tab-ledger', view: 'ledger-view' },",
  "    'tally': { btn: 'tab-tally', view: 'tally-view' }",
  "  };",
  "",
  "  Object.keys(map).forEach(function(key) {",
  "    var btn = byId(map[key].btn);",
  "    var view = byId(map[key].view);",
  "    if (btn) btn.classList.remove('active');",
  "    if (view) view.classList.remove('active');",
  "  });",
  "",
  "  var active = map[tab] || map['pos'];",
  "  var activeBtn = byId(active.btn);",
  "  var activeView = byId(active.view);",
  "  if (activeBtn) activeBtn.classList.add('active');",
  "  if (activeView) activeView.classList.add('active');",
  "",
  "  if (tab === 'pos') {",
  "    renderMenu();",
  "  } else if (tab === 'inventory') {",
  "    loadInventory();",
  "  } else if (tab === 'ruq-kar') {",
  "    loadRuqKarAccounts();",
  "  } else if (tab === 'expenses') {",
  "    if (byId('pur-time') && !byId('pur-time').value) byId('pur-time').value = getCurrentTimeIST();",
  "    loadExpensesSection();",
  "  } else if (tab === 'tally') {",
  "    loadTallySection();",
  "  } else if (tab === 'ledger') {",
  "    loadLedger();",
  "  }",
  "}",
  "",
  "function recalculateTallyUI() {",
  "  var openingCash = parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0;",
  "  var cashCounted = parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0;",
  "  var upiReceived = parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0;",
  "",
  "  var cashInHandEl = byId('tally-cash-in-hand');",
  "  var upiSaleEl = byId('tally-upi-sale');",
  "  var expectedCashInHand = parseFloat(cashInHandEl && cashInHandEl.getAttribute('data-val')) || 0;",
  "  var expectedUpiSale = parseFloat(upiSaleEl && upiSaleEl.getAttribute('data-val')) || 0;",
  "",
  "  var physicalDrawerNet = cashCounted - openingCash;",
  "  var cashVariance = physicalDrawerNet - expectedCashInHand;",
  "  var upiVariance = upiReceived - expectedUpiSale;",
  "  var totalVariance = cashVariance + upiVariance;",
  "",
  "  setText('tally-drawer-net', '₹' + physicalDrawerNet.toFixed(2));",
  "",
  "  var diffEl = byId('tally-difference');",
  "  if (diffEl) {",
  "    var sign = totalVariance > 0 ? '+' : '';",
  "    diffEl.textContent = sign + '₹' + totalVariance.toFixed(2);",
  "    if (Math.abs(totalVariance) < 0.01) {",
  "      diffEl.style.color = '#10b981';",
  "    } else if (totalVariance > 0) {",
  "      diffEl.style.color = '#38bdf8';",
  "    } else {",
  "      diffEl.style.color = '#ef4444';",
  "    }",
  "  }",
  "}",
  "",
  "function applyTallyCards(ledgerSale, cashSale, upiSale, cashExpenses) {",
  "  var cashInHand = cashSale - cashExpenses;",
  "",
  "  var ledgerEl = byId('tally-ledger-sale');",
  "  if (ledgerEl) {",
  "    ledgerEl.setAttribute('data-val', String(ledgerSale));",
  "    ledgerEl.textContent = '₹' + ledgerSale.toFixed(2);",
  "  }",
  "",
  "  var cashSaleEl = byId('tally-cash-sale');",
  "  if (cashSaleEl) {",
  "    cashSaleEl.setAttribute('data-val', String(cashSale));",
  "    cashSaleEl.textContent = '₹' + cashSale.toFixed(2);",
  "  }",
  "",
  "  var upiSaleEl = byId('tally-upi-sale');",
  "  if (upiSaleEl) {",
  "    upiSaleEl.setAttribute('data-val', String(upiSale));",
  "    upiSaleEl.textContent = '₹' + upiSale.toFixed(2);",
  "  }",
  "",
  "  var cashInHandEl = byId('tally-cash-in-hand');",
  "  if (cashInHandEl) {",
  "    cashInHandEl.setAttribute('data-val', String(cashInHand));",
  "    cashInHandEl.textContent = '₹' + cashInHand.toFixed(2);",
  "    cashInHandEl.style.color = cashInHand >= 0 ? '#10b981' : '#ef4444';",
  "  }",
  "",
  "  setText('tally-cash-exp-note', 'Cash Sale ₹' + cashSale.toFixed(0) + ' - Cash Exp ₹' + cashExpenses.toFixed(0));",
  "",
  "  var upiInput = byId('tally-upi-received');",
  "  if (upiInput && !upiInput.getAttribute('data-manual')) {",
  "    upiInput.value = upiSale > 0 ? upiSale.toFixed(2) : '';",
  "  }",
  "",
  "  recalculateTallyUI();",
  "}",
  "",
  "function loadTallySection() {",
  "  var state = getTallyFilterState();",
  "  var query = buildQueryFromState(state);",
  "",
  "  var localEntries = getLocalEntries().filter(function(e) {",
  "    return matchesDateTimeWindowClient(e, state);",
  "  });",
  "  var localPurchases = getLocalPurchases().filter(function(p) {",
  "    return matchesDateTimeWindowClient(p, state);",
  "  });",
  "",
  "  var localLedgerSale = 0, localCashSale = 0, localUpiSale = 0;",
  "  localEntries.forEach(function(e) {",
  "    var a = Number(e.totalAmount || 0);",
  "    var m = (String(e.paymentMethod || 'CASH').toUpperCase() === 'ONLINE') ? 'ONLINE' : 'CASH';",
  "    localLedgerSale += a;",
  "    if (m === 'ONLINE') localUpiSale += a;",
  "    else localCashSale += a;",
  "  });",
  "",
  "  var localCashExp = localPurchases",
  "    .filter(function(p) { return (String(p.paymentMethod || 'CASH').toUpperCase() !== 'ONLINE'); })",
  "    .reduce(function(acc, p) { return acc + Number(p.amount || 0); }, 0);",
  "",
  "  var anchorDate = state.fromDate || state.toDate || getTodayIST();",
  "  var localMap = getLocalTallyMap();",
  "  var fallbackTally = localMap[anchorDate] || null;",
  "",
  "  fetch('/api/tally' + query)",
  "    .then(function(res) { return res.ok ? res.json() : null; })",
  "    .then(function(data) {",
  "      var sum = (data && data.summary) || { ledgerSale: 0, cashSale: 0, upiSale: 0, cashExpenses: 0 };",
  "      var totalLedgerSale = Number(sum.ledgerSale || 0) + localLedgerSale;",
  "      var totalCashSale = Number(sum.cashSale || 0) + localCashSale;",
  "      var totalUpiSale = Number(sum.upiSale || 0) + localUpiSale;",
  "      var totalCashExp = Number(sum.cashExpenses || 0) + localCashExp;",
  "",
  "      var t = (data && data.tally) || fallbackTally;",
  "      if (byId('tally-opening-cash')) byId('tally-opening-cash').value = t ? (t.openingCash || '') : '';",
  "      if (byId('tally-cash-counted')) byId('tally-cash-counted').value = t ? (t.cashCounted || '') : '';",
  "      var upiInput = byId('tally-upi-received');",
  "      if (upiInput) {",
  "        if (t && Number(t.upiReceived || 0) > 0) {",
  "          upiInput.value = t.upiReceived;",
  "          upiInput.setAttribute('data-manual', '1');",
  "        } else {",
  "          upiInput.removeAttribute('data-manual');",
  "        }",
  "      }",
  "      if (byId('tally-note')) byId('tally-note').value = t ? (t.note || '') : '';",
  "",
  "      applyTallyCards(totalLedgerSale, totalCashSale, totalUpiSale, totalCashExp);",
  "    })",
  "    .catch(function() {",
  "      if (byId('tally-opening-cash')) byId('tally-opening-cash').value = fallbackTally ? (fallbackTally.openingCash || '') : '';",
  "      if (byId('tally-cash-counted')) byId('tally-cash-counted').value = fallbackTally ? (fallbackTally.cashCounted || '') : '';",
  "      var upiInput = byId('tally-upi-received');",
  "      if (upiInput) {",
  "        if (fallbackTally && Number(fallbackTally.upiReceived || 0) > 0) {",
  "          upiInput.value = fallbackTally.upiReceived;",
  "          upiInput.setAttribute('data-manual', '1');",
  "        } else {",
  "          upiInput.removeAttribute('data-manual');",
  "        }",
  "      }",
  "      if (byId('tally-note')) byId('tally-note').value = fallbackTally ? (fallbackTally.note || '') : '';",
  "",
  "      applyTallyCards(localLedgerSale, localCashSale, localUpiSale, localCashExp);",
  "    });",
  "}",
  "",
  "function setTallyTodayPreset() {",
  "  var today = getTodayIST();",
  "  if (byId('tally-from-date')) byId('tally-from-date').value = today;",
  "  if (byId('tally-from-time')) byId('tally-from-time').value = '';",
  "  if (byId('tally-to-date')) byId('tally-to-date').value = today;",
  "  if (byId('tally-to-time')) byId('tally-to-time').value = '';",
  "  loadTallySection();",
  "}",
  "",
  "function setTallyShiftPreset() {",
  "  var today = getTodayIST();",
  "  var tomorrow = shiftDateStrClient(today, 1);",
  "  if (byId('tally-from-date')) byId('tally-from-date').value = today;",
  "  if (byId('tally-from-time')) byId('tally-from-time').value = '06:00';",
  "  if (byId('tally-to-date')) byId('tally-to-date').value = tomorrow;",
  "  if (byId('tally-to-time')) byId('tally-to-time').value = '02:00';",
  "  loadTallySection();",
  "}",
  "",
  "function resetTallyFilters() {",
  "  if (byId('tally-from-date')) byId('tally-from-date').value = '';",
  "  if (byId('tally-from-time')) byId('tally-from-time').value = '';",
  "  if (byId('tally-to-date')) byId('tally-to-date').value = '';",
  "  if (byId('tally-to-time')) byId('tally-to-time').value = '';",
  "  loadTallySection();",
  "}",
  "",
  "function saveTallySection(e) {",
  "  e.preventDefault();",
  "  var state = getTallyFilterState();",
  "  var dateStr = state.fromDate || state.toDate || getTodayIST();",
  "  var payload = {",
  "    dateStr: dateStr,",
  "    openingCash: parseFloat(byId('tally-opening-cash') && byId('tally-opening-cash').value) || 0,",
  "    cashCounted: parseFloat(byId('tally-cash-counted') && byId('tally-cash-counted').value) || 0,",
  "    upiReceived: parseFloat(byId('tally-upi-received') && byId('tally-upi-received').value) || 0,",
  "    note: byId('tally-note') ? byId('tally-note').value.trim() : ''",
  "  };",
  "",
  "  var btn = byId('tally-save-btn');",
  "  if (btn) {",
  "    btn.disabled = true;",
  "    btn.textContent = 'Saving...';",
  "  }",
  "",
  "  fetch('/api/tally', {",
  "    method: 'POST',",
  "    headers: { 'Content-Type': 'application/json' },",
  "    body: JSON.stringify(payload)",
  "  })",
  "  .then(function(res) {",
  "    if (!res.ok) throw new Error('Tally save failed');",
  "    return res.json();",
  "  })",
  "  .then(function() {",
  "    saveLocalTally(dateStr, payload);",
  "    showToast('Cash/UPI Tally saved!');",
  "    recalculateTallyUI();",
  "  })",
  "  .catch(function() {",
  "    saveLocalTally(dateStr, payload);",
  "    showToast('Saved Tally locally');",
  "    recalculateTallyUI();",
  "  })",
  "  .finally(function() {",
  "    if (btn) {",
  "      btn.disabled = false;",
  "      btn.textContent = 'Save Tally';",
  "    }",
  "  });",
  "}",
  "",
  "function resetFilters() {",
  "  if (byId('filter-from-date')) byId('filter-from-date').value = '';",
  "  if (byId('filter-from-time')) byId('filter-from-time').value = '';",
  "  if (byId('filter-to-date')) byId('filter-to-date').value = '';",
  "  if (byId('filter-to-time')) byId('filter-to-time').value = '';",
  "  loadLedger();",
  "}",
  "",
  "function setTodayFilterPreset() {",
  "  var today = getTodayIST();",
  "  if (byId('filter-from-date')) byId('filter-from-date').value = today;",
  "  if (byId('filter-from-time')) byId('filter-from-time').value = '';",
  "  if (byId('filter-to-date')) byId('filter-to-date').value = today;",
  "  if (byId('filter-to-time')) byId('filter-to-time').value = '';",
  "  loadLedger();",
  "}",
  "",
  "function setShopShiftPreset() {",
  "  var today = getTodayIST();",
  "  var tomorrow = shiftDateStrClient(today, 1);",
  "  if (byId('filter-from-date')) byId('filter-from-date').value = today;",
  "  if (byId('filter-from-time')) byId('filter-from-time').value = '06:00';",
  "  if (byId('filter-to-date')) byId('filter-to-date').value = tomorrow;",
  "  if (byId('filter-to-time')) byId('filter-to-time').value = '02:00';",
  "  loadLedger();",
  "}",
  "",
  "function updateLedgerPrimaryCards() {",
  "  var profit = cachedLedgerSalesSum - cachedExpenseTotalSum;",
  "  setText('stat-revenue', String(cachedLedgerSalesSum));",
  "  setText('stat-purchases', String(cachedExpenseTotalSum));",
  "  setText('stat-exp-split-note', 'Op: ₹' + cachedOperationalExpSum + ' + Per: ₹' + cachedPersonalExpSum);",
  "",
  "  var profitEl = byId('stat-net-profit');",
  "  if (profitEl) {",
  "    var sign = profit > 0 ? '+' : '';",
  "    profitEl.textContent = sign + '₹' + profit;",
  "    profitEl.style.color = profit > 0 ? '#10b981' : (profit < 0 ? '#ef4444' : '#94a3b8');",
  "  }",
  "}",
  "",
  "function renderLedgerRows(entries) {",
  "  var totalRevenue = 0;",
  "  var totalQty = 0;",
  "  var tbody = byId('ledger-body');",
  "",
  "  if (tbody) {",
  "    if (!entries || entries.length === 0) {",
  "      tbody.innerHTML = '<tr><td colspan=\"6\" style=\"text-align:center;color:#94a3b8;padding:24px;\">No entries found for this period.</td></tr>';",
  "    } else {",
  "      tbody.innerHTML = entries.map(function(entry) {",
  "        totalRevenue += Number(entry.totalAmount || 0);",
  "        totalQty += Number(entry.totalQty || 0);",
  "        var method = (String(entry.paymentMethod || 'CASH').toUpperCase() === 'ONLINE') ? 'ONLINE' : 'CASH';",
  "        var methodLabel = method === 'ONLINE' ? 'UPI / ONLINE' : 'CASH';",
  "        var methodColor = method === 'ONLINE' ? '#38bdf8' : '#10b981';",
  "        var timeStr = formatDateTimeBadge(entry);",
  "",
  "        var pills = (entry.items || []).map(function(i) {",
  "          var md = Number(i.markdown || 0);",
  "          var mdBadge = md > 0 ? (' <strong style=\"color:#fbbf24;\">(-₹' + md + ' MD)</strong>') : '';",
  "          return '<span class=\"pill\">' + i.name + ' ₹' + i.price + ' × ' + i.qty + mdBadge + ' = ₹' + i.subtotal + '</span>';",
  "        }).join('');",
  "",
  "        return '<tr>' +",
  "          '<td style=\"white-space:nowrap;\">' + timeStr + '</td>' +",
  "          '<td><span style=\"color:' + methodColor + ';font-weight:700;font-size:0.78rem;\">' + methodLabel + '</span></td>' +",
  "          '<td><div class=\"item-pills\">' + pills + '</div></td>' +",
  "          '<td><strong>' + entry.totalQty + '</strong></td>' +",
  "          '<td style=\"color:#f59e0b;font-weight:700;\">₹' + entry.totalAmount + '</td>' +",
  "          '<td><button type=\"button\" class=\"del-btn\" data-id=\"' + entry._id + '\">Delete</button></td>' +",
  "        '</tr>';",
  "      }).join('');",
  "    }",
  "  }",
  "",
  "  var billCount = entries ? entries.length : 0;",
  "  var abv = billCount > 0 ? (totalRevenue / billCount).toFixed(2) : '0.00';",
  "  var upt = billCount > 0 ? (totalQty / billCount).toFixed(2) : '0.00';",
  "",
  "  cachedLedgerSalesSum = totalRevenue;",
  "  setText('stat-entries', String(billCount));",
  "  setText('stat-qty', String(totalQty));",
  "  setText('stat-abv', String(abv));",
  "  setText('stat-upt', String(upt));",
  "  updateLedgerPrimaryCards();",
  "}",
  "",
  "function applyGrowthStat(elId, obj) {",
  "  var el = byId(elId);",
  "  if (!el || !obj) return;",
  "  el.textContent = obj.label;",
  "  if (obj.status === 'Up') el.style.color = '#10b981';",
  "  else if (obj.status === 'Down') el.style.color = '#ef4444';",
  "  else el.style.color = '#94a3b8';",
  "}",
  "",
  "function applyProfitStat(elId, netProfit) {",
  "  var el = byId(elId);",
  "  if (!el) return;",
  "  var val = Number(netProfit || 0);",
  "  var sign = val > 0 ? '+' : '';",
  "  el.textContent = sign + '₹' + val;",
  "  if (val > 0) el.style.color = '#10b981';",
  "  else if (val < 0) el.style.color = '#ef4444';",
  "  else el.style.color = '#94a3b8';",
  "}",
  "",
  "function loadGrowthAndProfit(combinedSales) {",
  "  var state = getLedgerFilterState();",
  "  var fromTime = state.fromTime;",
  "  var toTime = state.toTime;",
  "  var anchorDate = state.toDate || state.fromDate || getTodayIST();",
  "  var monSunWeek = getMonSunWeekRangeClient(anchorDate);",
  "",
  "  fetch('/api/ledger/growth' + buildFilterQuery())",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Growth fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      applyGrowthStat('stat-growth-sdlw', data.sameDayLastWeek);",
  "      applyGrowthStat('stat-growth-lw', data.lastWeek);",
  "      applyGrowthStat('stat-growth-lm', data.lastMonth);",
  "",
  "      var localSales = getLocalEntries().filter(function(e) {",
  "        var hhmm = getISTTimeHHMM(e.createdAt);",
  "        if (fromTime && hhmm < fromTime) return false;",
  "        if (toTime && hhmm > toTime) return false;",
  "        return true;",
  "      });",
  "      var localPur = getLocalPurchases().filter(function(p) {",
  "        var hhmm = String(p.timeStr || '').slice(0, 5) || getISTTimeHHMM(p.createdAt);",
  "        if (fromTime && hhmm < fromTime) return false;",
  "        if (toTime && hhmm > toTime) return false;",
  "        return true;",
  "      });",
  "      var curM = shiftDateStrClient(anchorDate, -29);",
  "",
  "      var addLocalSalesD = 0, addLocalSalesW = 0, addLocalSalesM = 0;",
  "      localSales.forEach(function(e) {",
  "        var d = e.dateStr;",
  "        var a = Number(e.totalAmount || 0);",
  "        if (d === anchorDate) addLocalSalesD += a;",
  "        if (d >= monSunWeek.start && d <= monSunWeek.end) addLocalSalesW += a;",
  "        if (d >= curM && d <= anchorDate) addLocalSalesM += a;",
  "      });",
  "",
  "      var addLocalPurD = 0, addLocalPurW = 0, addLocalPurM = 0;",
  "      localPur.forEach(function(p) {",
  "        var d = p.dateStr;",
  "        var a = Number(p.amount || 0);",
  "        if (d === anchorDate) addLocalPurD += a;",
  "        if (d >= monSunWeek.start && d <= monSunWeek.end) addLocalPurW += a;",
  "        if (d >= curM && d <= anchorDate) addLocalPurM += a;",
  "      });",
  "",
  "      var dProfit = ((data.profit && data.profit.daily && data.profit.daily.netProfit) || 0) + addLocalSalesD - addLocalPurD;",
  "      var wProfit = ((data.profit && data.profit.weekly && data.profit.weekly.netProfit) || 0) + addLocalSalesW - addLocalPurW;",
  "      var mProfit = ((data.profit && data.profit.monthly && data.profit.monthly.netProfit) || 0) + addLocalSalesM - addLocalPurM;",
  "",
  "      applyProfitStat('stat-profit-daily', dProfit);",
  "      applyProfitStat('stat-profit-weekly', wProfit);",
  "      applyProfitStat('stat-profit-monthly', mProfit);",
  "    })",
  "    .catch(function() {",
  "      var salesList = combinedSales || getLocalEntries();",
  "      var purList = getLocalPurchases();",
  "      var sdlwDate = shiftDateStrClient(anchorDate, -7);",
  "      var prevWS = shiftDateStrClient(monSunWeek.start, -7);",
  "      var prevWE = shiftDateStrClient(monSunWeek.end, -7);",
  "      var curM = shiftDateStrClient(anchorDate, -29);",
  "      var prevMS = shiftDateStrClient(anchorDate, -59);",
  "      var prevME = shiftDateStrClient(anchorDate, -30);",
  "",
  "      var cD = 0, pD = 0, cW = 0, pW = 0, cM = 0, pM = 0;",
  "      salesList.forEach(function(e) {",
  "        var hhmm = getISTTimeHHMM(e.createdAt);",
  "        if (fromTime && hhmm < fromTime) return;",
  "        if (toTime && hhmm > toTime) return;",
  "        var d = e.dateStr;",
  "        var a = Number(e.totalAmount || 0);",
  "        if (d === anchorDate) cD += a;",
  "        if (d === sdlwDate) pD += a;",
  "        if (d >= monSunWeek.start && d <= monSunWeek.end) cW += a;",
  "        if (d >= prevWS && d <= prevWE) pW += a;",
  "        if (d >= curM && d <= anchorDate) cM += a;",
  "        if (d >= prevMS && d <= prevME) pM += a;",
  "      });",
  "",
  "      var purD = 0, purW = 0, purM = 0;",
  "      purList.forEach(function(p) {",
  "        var hhmm = String(p.timeStr || '').slice(0, 5) || getISTTimeHHMM(p.createdAt);",
  "        if (fromTime && hhmm < fromTime) return;",
  "        if (toTime && hhmm > toTime) return;",
  "        var d = p.dateStr;",
  "        var a = Number(p.amount || 0);",
  "        if (d === anchorDate) purD += a;",
  "        if (d >= monSunWeek.start && d <= monSunWeek.end) purW += a;",
  "        if (d >= curM && d <= anchorDate) purM += a;",
  "      });",
  "",
  "      applyGrowthStat('stat-growth-sdlw', calcGrowthClient(cD, pD));",
  "      applyGrowthStat('stat-growth-lw', calcGrowthClient(cW, pW));",
  "      applyGrowthStat('stat-growth-lm', calcGrowthClient(cM, pM));",
  "      applyProfitStat('stat-profit-daily', cD - purD);",
  "      applyProfitStat('stat-profit-weekly', cW - purW);",
  "      applyProfitStat('stat-profit-monthly', cM - purM);",
  "    });",
  "}",
  "",
  "function renderExpenseRows(expenses) {",
  "  var tbody = byId('expense-body');",
  "  var totalExp = 0;",
  "  var opSum = 0;",
  "  var perSum = 0;",
  "  var cashExpSum = 0;",
  "  var onlineExpSum = 0;",
  "",
  "  if (tbody) {",
  "    if (!expenses || expenses.length === 0) {",
  "      tbody.innerHTML = '<tr><td colspan=\"7\" style=\"text-align:center;color:#94a3b8;padding:20px;\">No expenses recorded for this period.</td></tr>';",
  "    } else {",
  "      tbody.innerHTML = expenses.map(function(p) {",
  "        var amt = Number(p.amount || 0);",
  "        var expType = p.expenseType || classifyExpenseClient(p.rawName, p.note);",
  "        var payMode = (String(p.paymentMethod || 'CASH').toUpperCase() === 'ONLINE') ? 'ONLINE' : 'CASH';",
  "        totalExp += amt;",
  "        if (expType === 'Personal') perSum += amt;",
  "        else opSum += amt;",
  "        if (payMode === 'ONLINE') onlineExpSum += amt;",
  "        else cashExpSum += amt;",
  "",
  "        var badgeColor = expType === 'Personal' ? '#f59e0b' : '#10b981';",
  "        var modeColor = payMode === 'ONLINE' ? '#38bdf8' : '#10b981';",
  "        var dtBadge = formatDateTimeBadge(p);",
  "",
  "        return '<tr>' +",
  "          '<td style=\"white-space:nowrap;\">' + dtBadge + '</td>' +",
  "          '<td><strong>' + p.rawName + '</strong></td>' +",
  "          '<td><span style=\"color:' + badgeColor + ';font-weight:700;font-size:0.78rem;\">' + expType + '</span></td>' +",
  "          '<td><span style=\"color:' + modeColor + ';font-weight:700;font-size:0.78rem;\">' + (payMode === 'ONLINE' ? 'ONLINE / UPI' : 'CASH') + '</span></td>' +",
  "          '<td style=\"color:#94a3b8;\">' + (p.note || '-') + '</td>' +",
  "          '<td style=\"color:#f87171;font-weight:700;\">₹' + amt + '</td>' +",
  "          '<td><button type=\"button\" class=\"del-btn\" data-pur-id=\"' + p._id + '\">Delete</button></td>' +",
  "        '</tr>';",
  "      }).join('');",
  "    }",
  "  }",
  "",
  "  setText('exp-stat-total', String(totalExp));",
  "  setText('exp-stat-op', String(opSum));",
  "  setText('exp-stat-per', String(perSum));",
  "  setText('exp-stat-cash', String(cashExpSum));",
  "  setText('exp-stat-online', String(onlineExpSum));",
  "}",
  "",
  "function loadExpensesForLedgerCards() {",
  "  var state = getLedgerFilterState();",
  "  var query = buildQueryFromState(state);",
  "",
  "  var localPur = getLocalPurchases().filter(function(p) {",
  "    return matchesDateTimeWindowClient(p, state);",
  "  });",
  "",
  "  function applySums(list) {",
  "    var totalExp = 0;",
  "    var opSum = 0;",
  "    var perSum = 0;",
  "    (list || []).forEach(function(p) {",
  "      var amt = Number(p.amount || 0);",
  "      var expType = p.expenseType || classifyExpenseClient(p.rawName, p.note);",
  "      totalExp += amt;",
  "      if (expType === 'Personal') perSum += amt;",
  "      else opSum += amt;",
  "    });",
  "    cachedExpenseTotalSum = totalExp;",
  "    cachedOperationalExpSum = opSum;",
  "    cachedPersonalExpSum = perSum;",
  "    updateLedgerPrimaryCards();",
  "  }",
  "",
  "  fetch('/api/purchases' + query)",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Expense fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      var serverPur = data.purchases || [];",
  "      applySums(serverPur.concat(localPur));",
  "    })",
  "    .catch(function() {",
  "      applySums(localPur);",
  "    });",
  "}",
  "",
  "function loadExpensesSection() {",
  "  var state = getExpenseFilterState();",
  "  var query = buildQueryFromState(state);",
  "",
  "  var localPur = getLocalPurchases().filter(function(p) {",
  "    return matchesDateTimeWindowClient(p, state);",
  "  });",
  "",
  "  fetch('/api/purchases' + query)",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Expense fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      var serverPur = data.purchases || [];",
  "      var combined = serverPur.concat(localPur);",
  "      combined.sort(function(a, b) {",
  "        return new Date(b.createdAt) - new Date(a.createdAt);",
  "      });",
  "      renderExpenseRows(combined);",
  "    })",
  "    .catch(function() {",
  "      renderExpenseRows(localPur);",
  "    });",
  "}",
  "",
  "function setExpenseTodayPreset() {",
  "  var today = getTodayIST();",
  "  if (byId('exp-filter-from-date')) byId('exp-filter-from-date').value = today;",
  "  if (byId('exp-filter-from-time')) byId('exp-filter-from-time').value = '';",
  "  if (byId('exp-filter-to-date')) byId('exp-filter-to-date').value = today;",
  "  if (byId('exp-filter-to-time')) byId('exp-filter-to-time').value = '';",
  "  loadExpensesSection();",
  "}",
  "",
  "function setExpenseShiftPreset() {",
  "  var today = getTodayIST();",
  "  var tomorrow = shiftDateStrClient(today, 1);",
  "  if (byId('exp-filter-from-date')) byId('exp-filter-from-date').value = today;",
  "  if (byId('exp-filter-from-time')) byId('exp-filter-from-time').value = '06:00';",
  "  if (byId('exp-filter-to-date')) byId('exp-filter-to-date').value = tomorrow;",
  "  if (byId('exp-filter-to-time')) byId('exp-filter-to-time').value = '02:00';",
  "  loadExpensesSection();",
  "}",
  "",
  "function resetExpenseFilters() {",
  "  if (byId('exp-filter-from-date')) byId('exp-filter-from-date').value = '';",
  "  if (byId('exp-filter-from-time')) byId('exp-filter-from-time').value = '';",
  "  if (byId('exp-filter-to-date')) byId('exp-filter-to-date').value = '';",
  "  if (byId('exp-filter-to-time')) byId('exp-filter-to-time').value = '';",
  "  loadExpensesSection();",
  "}",
  "",
  "function executeExpenseSave(payload, menuMatches) {",
  "  var btn = byId('pur-add-btn');",
  "  if (btn) btn.disabled = true;",
  "",
  "  fetch('/api/purchases', {",
  "    method: 'POST',",
  "    headers: { 'Content-Type': 'application/json' },",
  "    body: JSON.stringify(payload)",
  "  })",
  "  .then(function(res) {",
  "    if (!res.ok) throw new Error('Save failed');",
  "    return res.json();",
  "  })",
  "  .then(function(data) {",
  "    if (byId('pur-raw-name')) byId('pur-raw-name').value = '';",
  "    if (byId('pur-amount')) byId('pur-amount').value = '';",
  "    if (byId('pur-note')) byId('pur-note').value = '';",
  "    if (byId('pur-time')) byId('pur-time').value = getCurrentTimeIST();",
  "",
  "    var modeTag = payload.paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH';",
  "    if (data && Array.isArray(data.addedInventory) && data.addedInventory.length > 0) {",
  "      var summary = data.addedInventory.map(function(x) { return '+' + x.qty + ' ' + x.productName; }).join(', ');",
  "      showToast('Expense saved (' + payload.expenseType + ' | ' + modeTag + ') & Stock: ' + summary);",
  "      loadInventory();",
  "    } else {",
  "      showToast('Expense saved (' + payload.expenseType + ' | ' + modeTag + ') at ' + payload.timeStr + '!');",
  "    }",
  "    loadExpensesSection();",
  "    loadExpensesForLedgerCards();",
  "  })",
  "  .catch(function() {",
  "    saveLocalPurchase(",
  "      payload.rawName,",
  "      payload.amount,",
  "      payload.note,",
  "      payload.dateStr,",
  "      payload.timeStr,",
  "      payload.expenseType,",
  "      payload.paymentMethod",
  "    );",
  "    var localAdded = addMatchesToInventoryLocally(menuMatches, payload.note || payload.rawName, payload.dateStr);",
  "    if (byId('pur-raw-name')) byId('pur-raw-name').value = '';",
  "    if (byId('pur-amount')) byId('pur-amount').value = '';",
  "    if (byId('pur-note')) byId('pur-note').value = '';",
  "    if (byId('pur-time')) byId('pur-time').value = getCurrentTimeIST();",
  "",
  "    var modeTag = payload.paymentMethod === 'ONLINE' ? 'ONLINE' : 'CASH';",
  "    if (localAdded.length > 0) {",
  "      showToast('Saved locally (' + modeTag + ') & Stock: ' + localAdded.join(', '));",
  "    } else {",
  "      showToast('Expense saved locally (' + payload.expenseType + ' | ' + modeTag + ')');",
  "    }",
  "    loadExpensesSection();",
  "    loadExpensesForLedgerCards();",
  "  })",
  "  .finally(function() {",
  "    if (btn) btn.disabled = false;",
  "  });",
  "}",
  "",
  "function addExpenseEntry(e) {",
  "  e.preventDefault();",
  "  var nameInput = byId('pur-raw-name');",
  "  var amtInput = byId('pur-amount');",
  "  var typeSelect = byId('pur-expense-type');",
  "  var noteInput = byId('pur-note');",
  "  var dateInput = byId('pur-date');",
  "  var timeInput = byId('pur-time');",
  "",
  "  var rawName = nameInput ? nameInput.value.trim() : '';",
  "  var amount = amtInput ? parseFloat(amtInput.value) : NaN;",
  "  var note = noteInput ? noteInput.value.trim() : '';",
  "  var dateStr = (dateInput && dateInput.value) || getTodayIST();",
  "  var timeStr = (timeInput && timeInput.value) || getCurrentTimeIST();",
  "",
  "  if (!rawName || isNaN(amount) || amount <= 0) {",
  "    showToast('Enter expense description & valid amount');",
  "    return;",
  "  }",
  "",
  "  var selectedType = typeSelect ? typeSelect.value : 'AUTO';",
  "  var expType = (selectedType === 'Personal' || selectedType === 'Operational')",
  "    ? selectedType",
  "    : classifyExpenseClient(rawName, note);",
  "  var menuMatches = extractMenuMatchesClient(rawName + ' ' + note);",
  "",
  "  openPaymentModal({",
  "    title: expType + ' Expense — ₹' + amount,",
  "    meta: 'Mark whether this expense was paid Online or Cash:',",
  "    onlineLabel: 'Online / UPI',",
  "    cashLabel: 'Cash',",
  "    onSelect: function(method) {",
  "      executeExpenseSave({",
  "        rawName: rawName,",
  "        amount: amount,",
  "        expenseType: expType,",
  "        paymentMethod: method,",
  "        note: note,",
  "        dateStr: dateStr,",
  "        timeStr: timeStr",
  "      }, menuMatches);",
  "    }",
  "  });",
  "}",
  "",
  "function buildFilterQuery() {",
  "  return buildQueryFromState(getLedgerFilterState());",
  "}",
  "",
  "function loadLedger() {",
  "  var state = getLedgerFilterState();",
  "  var url = '/api/ledger' + buildFilterQuery();",
  "",
  "  var localEntries = getLocalEntries().filter(function(e) {",
  "    return matchesDateTimeWindowClient(e, state);",
  "  });",
  "",
  "  fetch(url)",
  "    .then(function(res) {",
  "      if (!res.ok) throw new Error('Fetch failed');",
  "      return res.json();",
  "    })",
  "    .then(function(data) {",
  "      var serverEntries = data.entries || [];",
  "      var combined = serverEntries.concat(localEntries);",
  "      combined.sort(function(a, b) {",
  "        return new Date(b.createdAt) - new Date(a.createdAt);",
  "      });",
  "      renderLedgerRows(combined);",
  "      loadGrowthAndProfit(combined);",
  "    })",
  "    .catch(function() {",
  "      renderLedgerRows(localEntries);",
  "      loadGrowthAndProfit(localEntries);",
  "    });",
  "",
  "  loadExpensesForLedgerCards();",
  "}",
  "",
  "function exportExcel() {",
  "  var url = '/api/ledger/export' + buildFilterQuery();",
  "  var btn = byId('export-excel-btn');",
  "  if (btn) {",
  "    btn.disabled = true;",
  "    btn.textContent = 'Exporting...';",
  "  }",
  "  showToast('Preparing Excel...');",
  "",
  "  fetch(url)",
  "    .then(function(res) {",
  "      if (!res.ok) {",
  "        return res.json().catch(function() { return {}; }).then(function(err) {",
  "          throw new Error(err.error || ('Export failed (' + res.status + ')'));",
  "        });",
  "      }",
  "      return res.blob();",
  "    })",
  "    .then(function(blob) {",
  "      var state = getLedgerFilterState();",
  "      var rangeTag = (state.fromDate && state.toDate)",
  "        ? (state.fromDate === state.toDate ? state.fromDate : (state.fromDate + '_to_' + state.toDate))",
  "        : (state.fromDate || state.toDate || 'All');",
  "      var downloadUrl = window.URL.createObjectURL(blob);",
  "      var a = document.createElement('a');",
  "      a.href = downloadUrl;",
  "      a.download = 'Sales_Ledger_' + rangeTag + '.xlsx';",
  "      document.body.appendChild(a);",
  "      a.click();",
  "      a.remove();",
  "      setTimeout(function() {",
  "        window.URL.revokeObjectURL(downloadUrl);",
  "      }, 1000);",
  "      showToast('Excel downloaded!');",
  "    })",
  "    .catch(function(err) {",
  "      showToast(err.message || 'Excel export failed');",
  "    })",
  "    .finally(function() {",
  "      if (btn) {",
  "        btn.disabled = false;",
  "        btn.textContent = 'Export Excel (.xlsx)';",
  "      }",
  "    });",
  "}",
  "",
  "function showToast(msg) {",
  "  var toast = byId('toast');",
  "  if (!toast) return;",
  "  toast.textContent = msg;",
  "  toast.classList.add('show');",
  "  setTimeout(function() {",
  "    toast.classList.remove('show');",
  "  }, 2400);",
  "}",
  "",
  "function on(id, eventName, handler) {",
  "  var el = byId(id);",
  "  if (el) el.addEventListener(eventName, handler);",
  "}",
  "",
  "document.addEventListener('DOMContentLoaded', function() {",
  "  try {",
  "    var today = getTodayIST();",
  "    var nowTime = getCurrentTimeIST();",
  "    if (byId('filter-from-date')) byId('filter-from-date').value = today;",
  "    if (byId('filter-to-date')) byId('filter-to-date').value = today;",
  "    if (byId('exp-filter-from-date')) byId('exp-filter-from-date').value = today;",
  "    if (byId('exp-filter-to-date')) byId('exp-filter-to-date').value = today;",
  "    if (byId('tally-from-date')) byId('tally-from-date').value = today;",
  "    if (byId('tally-to-date')) byId('tally-to-date').value = today;",
  "    if (byId('pur-date')) byId('pur-date').value = today;",
  "    if (byId('pur-time')) byId('pur-time').value = nowTime;",
  "    if (byId('inv-date')) byId('inv-date').value = today;",
  "",
  "    populateInventoryProductSelect();",
  "    inventoryItems = mergeInventoryWithLocal([], getLocalInventory());",
  "    renderMenu();",
  "    renderRuqKarMenu();",
  "    renderCart();",
  "    renderInventoryUI();",
  "",
  "    fetch('/api/inventory')",
  "      .then(function(res) { return res.ok ? res.json() : null; })",
  "      .then(function(data) {",
  "        if (data && data.inventory) {",
  "          inventoryItems = mergeInventoryWithLocal(data.inventory, getLocalInventory());",
  "          saveLocalInventory(inventoryItems);",
  "          renderMenu();",
  "          renderRuqKarMenu();",
  "          renderInventoryUI();",
  "        }",
  "      })",
  "      .catch(function() {});",
  "",
  "    on('tab-pos', 'click', function() { switchTab('pos'); });",
  "    on('tab-inventory', 'click', function() { switchTab('inventory'); });",
  "    on('tab-ruq-kar', 'click', function() { switchTab('ruq-kar'); });",
  "    on('tab-expenses', 'click', function() { switchTab('expenses'); });",
  "    on('tab-ledger', 'click', function() { switchTab('ledger'); });",
  "    on('tab-tally', 'click', function() { switchTab('tally'); });",
  "",
  "    on('pay-online-btn', 'click', function() { handlePaymentChoice('ONLINE'); });",
  "    on('pay-cash-btn', 'click', function() { handlePaymentChoice('CASH'); });",
  "    on('pay-cancel-btn', 'click', closePaymentModal);",
  "    on('pay-modal-backdrop', 'click', function(e) {",
  "      if (e.target === this) closePaymentModal();",
  "    });",
  "",
  "    on('inventory-form', 'submit', addInventoryStock);",
  "    on('inventory-body', 'click', function(e) {",
  "      var adjBtn = e.target.closest('[data-inv-action]');",
  "      if (adjBtn) {",
  "        var k = adjBtn.getAttribute('data-inv-key');",
  "        var d = adjBtn.getAttribute('data-inv-action') === 'inc' ? 1 : -1;",
  "        adjustInventoryStock(k, d);",
  "        return;",
  "      }",
  "",
  "      var delBtn = e.target.closest('[data-inv-del-key]');",
  "      if (delBtn) {",
  "        deleteInventoryStock(delBtn.getAttribute('data-inv-del-key'), delBtn.getAttribute('data-inv-id'));",
  "      }",
  "    });",
  "",
  "    on('clear-btn', 'click', clearCart);",
  "    on('save-btn', 'click', saveToLedger);",
  "    on('filter-from-date', 'change', function() {",
  "      var fromD = byId('filter-from-date').value;",
  "      var toEl = byId('filter-to-date');",
  "      if (fromD && toEl && (!toEl.value || toEl.value < fromD)) {",
  "        toEl.value = fromD;",
  "      }",
  "      loadLedger();",
  "    });",
  "    on('filter-from-time', 'change', loadLedger);",
  "    on('filter-to-date', 'change', loadLedger);",
  "    on('filter-to-time', 'change', loadLedger);",
  "    on('today-date-btn', 'click', setTodayFilterPreset);",
  "    on('shift-date-btn', 'click', setShopShiftPreset);",
  "    on('reset-date-btn', 'click', resetFilters);",
  "    on('export-excel-btn', 'click', exportExcel);",
  "",
  "    on('exp-filter-from-date', 'change', function() {",
  "      var fromD = byId('exp-filter-from-date').value;",
  "      var toEl = byId('exp-filter-to-date');",
  "      if (fromD && toEl && (!toEl.value || toEl.value < fromD)) {",
  "        toEl.value = fromD;",
  "      }",
  "      loadExpensesSection();",
  "    });",
  "    on('exp-filter-from-time', 'change', loadExpensesSection);",
  "    on('exp-filter-to-date', 'change', loadExpensesSection);",
  "    on('exp-filter-to-time', 'change', loadExpensesSection);",
  "    on('exp-today-btn', 'click', setExpenseTodayPreset);",
  "    on('exp-shift-btn', 'click', setExpenseShiftPreset);",
  "    on('exp-reset-btn', 'click', resetExpenseFilters);",
  "    on('purchase-form', 'submit', addExpenseEntry);",
  "",
  "    on('rk-create-form', 'submit', createOrSelectRuqKarCustomer);",
  "    on('rk-settle-btn', 'click', settleSelectedRuqKarToLedger);",
  "    on('rk-delete-acc-btn', 'click', deleteSelectedRuqKarAccount);",
  "",
  "    on('rk-customer-chips', 'click', function(e) {",
  "      var chip = e.target.closest('.rk-chip');",
  "      if (!chip) return;",
  "      selectedRuqKarId = chip.getAttribute('data-rk-id');",
  "      renderRuqKarUI();",
  "    });",
  "",
  "    on('rk-active-items', 'click', function(e) {",
  "      var btn = e.target.closest('[data-rk-action]');",
  "      if (!btn) return;",
  "      var idx = Number(btn.getAttribute('data-idx'));",
  "      var delta = btn.getAttribute('data-rk-action') === 'inc' ? 1 : -1;",
  "      adjustRuqKarItemQty(idx, delta);",
  "    });",
  "",
  "    on('tally-from-date', 'change', function() {",
  "      var fromD = byId('tally-from-date').value;",
  "      var toEl = byId('tally-to-date');",
  "      if (fromD && toEl && (!toEl.value || toEl.value < fromD)) {",
  "        toEl.value = fromD;",
  "      }",
  "      loadTallySection();",
  "    });",
  "    on('tally-from-time', 'change', loadTallySection);",
  "    on('tally-to-date', 'change', loadTallySection);",
  "    on('tally-to-time', 'change', loadTallySection);",
  "    on('tally-today-btn', 'click', setTallyTodayPreset);",
  "    on('tally-shift-btn', 'click', setTallyShiftPreset);",
  "    on('tally-reset-btn', 'click', resetTallyFilters);",
  "    on('tally-upi-received', 'input', function() {",
  "      this.setAttribute('data-manual', '1');",
  "      recalculateTallyUI();",
  "    });",
  "    ['tally-opening-cash', 'tally-cash-counted'].forEach(function(id) {",
  "      on(id, 'input', recalculateTallyUI);",
  "    });",
  "    on('tally-form', 'submit', saveTallySection);",
  "",
  "    document.querySelectorAll('.md-num-btn').forEach(function(btn) {",
  "      btn.addEventListener('click', function() {",
  "        if (btn.disabled) return;",
  "        applyMarkdownValue(Number(btn.getAttribute('data-val')));",
  "      });",
  "    });",
  "",
  "    on('md-clear-btn', 'click', function() { applyMarkdownValue(0); });",
  "    on('md-close-btn', 'click', closeMdModal);",
  "    on('md-modal-backdrop', 'click', function(e) {",
  "      if (e.target === this) closeMdModal();",
  "    });",
  "",
  "    on('cart-items', 'click', function(e) {",
  "      var mdBtn = e.target.closest('.md-btn');",
  "      if (mdBtn) {",
  "        openMdModal(mdBtn.getAttribute('data-id'));",
  "        return;",
  "      }",
  "",
  "      var btn = e.target.closest('.qty-btn');",
  "      if (!btn) return;",
  "      var id = btn.getAttribute('data-id');",
  "      var delta = btn.getAttribute('data-action') === 'inc' ? 1 : -1;",
  "      updateQty(id, delta);",
  "    });",
  "",
  "    on('ledger-body', 'click', function(e) {",
  "      var btn = e.target.closest('.del-btn');",
  "      if (!btn) return;",
  "      var id = btn.getAttribute('data-id');",
  "      if (!confirm('Delete this ledger entry?')) return;",
  "",
  "      if (String(id).indexOf('local_') === 0) {",
  "        deleteLocalEntry(id);",
  "        loadLedger();",
  "        return;",
  "      }",
  "",
  "      fetch('/api/ledger/' + id, { method: 'DELETE' }).then(function() {",
  "        loadLedger();",
  "      });",
  "    });",
  "",
  "    on('expense-body', 'click', function(e) {",
  "      var btn = e.target.closest('.del-btn');",
  "      if (!btn) return;",
  "      var id = btn.getAttribute('data-pur-id');",
  "      if (!id || !confirm('Delete this expense entry?')) return;",
  "",
  "      if (String(id).indexOf('local_pur_') === 0) {",
  "        deleteLocalPurchase(id);",
  "        loadExpensesSection();",
  "        loadExpensesForLedgerCards();",
  "        return;",
  "      }",
  "",
  "      fetch('/api/purchases/' + id, { method: 'DELETE' }).then(function() {",
  "        loadExpensesSection();",
  "        loadExpensesForLedgerCards();",
  "      });",
  "    });",
  "  } catch (err) {",
  "    console.error('UI init error:', err);",
  "  }",
  "});"
].join('\n');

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
      max-width: 1120px;
      width: 100%;
      margin: 0 auto;
    }

    .view {
      display: none;
    }

    .view.active {
      display: block;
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
      margin-bottom: 14px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }

    .tally-header h2 {
      font-size: 1.15rem;
      color: var(--accent);
    }

    .tally-primary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }

    .tally-form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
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

    .pay-choice-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }

    .pay-online-btn {
      padding: 14px 10px;
      border-radius: 11px;
      border: 1px solid rgba(56, 189, 248, 0.5);
      background: rgba(56, 189, 248, 0.16);
      color: #7dd3fc;
      font-size: 0.98rem;
      font-weight: 800;
      cursor: pointer;
    }

    .pay-online-btn:active {
      transform: scale(0.96);
      background: #0284c7;
      color: #fff;
    }

    .pay-cash-btn {
      padding: 14px 10px;
      border-radius: 11px;
      border: 1px solid rgba(16, 185, 129, 0.5);
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
      font-size: 0.98rem;
      font-weight: 800;
      cursor: pointer;
    }

    .pay-cash-btn:active {
      transform: scale(0.96);
      background: #10b981;
      color: #000;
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
      gap: 10px;
      flex-wrap: wrap;
    }

    .dt-range-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--bg);
      border: 1px solid var(--border);
      padding: 6px 10px;
      border-radius: 10px;
      flex-wrap: wrap;
    }

    .dt-group-badge {
      font-size: 0.72rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--accent);
      margin-right: 2px;
    }

    .filter-label {
      font-size: 0.82rem;
      color: var(--text-muted);
      font-weight: 600;
    }

    .preset-btn {
      background: var(--surface-light);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }

    .preset-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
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

    .primary-kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
      gap: 10px;
    }

    .primary-kpi-grid .stat-box {
      border-color: rgba(245, 158, 11, 0.3);
      padding: 12px 14px;
    }

    .primary-kpi-grid .stat-value {
      font-size: 1.25rem;
    }

    .stat-sub {
      font-size: 0.72rem;
      color: var(--text-muted);
      margin-top: 3px;
    }

    .ledger-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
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
      font-weight: 600;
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

    .purchase-header h2,
    .purchase-header h3 {
      font-size: 1.08rem;
      color: var(--accent);
    }

    .purchase-sub {
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .expense-form {
      display: grid;
      grid-template-columns: 1.4fr 0.8fr 1fr 1.1fr 0.9fr 0.8fr auto;
      gap: 8px;
      align-items: center;
    }

    @media (max-width: 960px) {
      .expense-form {
        grid-template-columns: 1fr 1fr;
      }
      .expense-form .pur-submit {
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
      min-width: 620px;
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
      <button type="button" id="tab-expenses" class="tab-btn">Expenses</button>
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
          <span class="purchase-sub">Add Product &amp; Qty — auto-adds from Expenses &amp; deducts when billed</span>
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

    <section id="expenses-view" class="view">
      <div class="purchase-panel">
        <div class="purchase-header">
          <h2>Expenses (Operational &amp; Personal)</h2>
          <span class="purchase-sub">Every entry adds a Date-Time stamp and asks Online or Cash</span>
        </div>
        <form class="expense-form" id="purchase-form">
          <input type="text" id="pur-raw-name" placeholder="Expense item (e.g., Milk, Gas, Ghar Kiraya)" required />
          <input type="number" id="pur-amount" placeholder="Amount (₹)" min="0.01" step="0.01" required />
          <select id="pur-expense-type" title="Expense Category">
            <option value="AUTO">Auto (Ops / Personal)</option>
            <option value="Operational">Operational Expense</option>
            <option value="Personal">Personal Expense</option>
          </select>
          <input type="text" id="pur-note" placeholder="Note (optional)" />
          <input type="date" id="pur-date" />
          <input type="time" id="pur-time" />
          <button type="submit" id="pur-add-btn" class="pur-submit">Add Expense</button>
        </form>
      </div>

      <div class="ledger-controls">
        <div class="filter-row">
          <div class="date-filter">
            <div class="dt-range-group">
              <span class="dt-group-badge">From</span>
              <span class="filter-label">Date from:</span>
              <input type="date" id="exp-filter-from-date" />
              <span class="filter-label">Time from:</span>
              <input type="time" id="exp-filter-from-time" />
            </div>
            <div class="dt-range-group">
              <span class="dt-group-badge">To</span>
              <span class="filter-label">Date to:</span>
              <input type="date" id="exp-filter-to-date" />
              <span class="filter-label">Time to:</span>
              <input type="time" id="exp-filter-to-time" />
            </div>
            <button type="button" id="exp-today-btn" class="preset-btn">Today</button>
            <button type="button" id="exp-shift-btn" class="preset-btn">Shop Shift (6AM–2AM)</button>
            <button type="button" id="exp-reset-btn" class="preset-btn">Show All</button>
          </div>
        </div>

        <div class="ledger-stats">
          <div class="stat-box">
            <div class="stat-label">Total Expenses</div>
            <div class="stat-value" style="color:#f87171;">₹<span id="exp-stat-total">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Operational Expenses</div>
            <div class="stat-value" style="color:#10b981;">₹<span id="exp-stat-op">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Personal Expenses</div>
            <div class="stat-value" style="color:#f59e0b;">₹<span id="exp-stat-per">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Cash Expenses</div>
            <div class="stat-value" style="color:#34d399;">₹<span id="exp-stat-cash">0</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Online Expenses</div>
            <div class="stat-value" style="color:#38bdf8;">₹<span id="exp-stat-online">0</span></div>
          </div>
        </div>
      </div>

      <div class="ledger-card">
        <table>
          <thead>
            <tr>
              <th>Date &amp; Time (IST)</th>
              <th>Expense</th>
              <th>Category</th>
              <th>Mode</th>
              <th>Note</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="expense-body">
            <tr><td colspan="7" style="text-align:center;color:#94a3b8;">Loading expenses...</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="ledger-view" class="view">
      <div class="ledger-controls">
        <div class="filter-row">
          <div class="date-filter">
            <div class="dt-range-group">
              <span class="dt-group-badge">From</span>
              <span class="filter-label">Date from:</span>
              <input type="date" id="filter-from-date" />
              <span class="filter-label">Time from:</span>
              <input type="time" id="filter-from-time" />
            </div>
            <div class="dt-range-group">
              <span class="dt-group-badge">To</span>
              <span class="filter-label">Date to:</span>
              <input type="date" id="filter-to-date" />
              <span class="filter-label">Time to:</span>
              <input type="time" id="filter-to-time" />
            </div>
            <button type="button" id="today-date-btn" class="preset-btn">Today</button>
            <button type="button" id="shift-date-btn" class="preset-btn">Shop Shift (6AM–2AM)</button>
            <button type="button" id="reset-date-btn" class="preset-btn">Show All</button>
          </div>
          <button type="button" id="export-excel-btn" class="export-btn">Export Excel (.xlsx)</button>
        </div>

        <div class="primary-kpi-grid">
          <div class="stat-box">
            <div class="stat-label">Sale (Total Revenue)</div>
            <div class="stat-value" style="color:#10b981;">₹<span id="stat-revenue">0</span></div>
            <div class="stat-sub">Filtered period sales</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Expenses (Op + Per)</div>
            <div class="stat-value" style="color:#f87171;">₹<span id="stat-purchases">0</span></div>
            <div class="stat-sub" id="stat-exp-split-note">Op: ₹0 + Per: ₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Profit (Sale - Expenses)</div>
            <div class="stat-value" id="stat-net-profit">₹0</div>
            <div class="stat-sub">Net earnings for period</div>
          </div>
        </div>

        <div class="ledger-stats">
          <div class="stat-box">
            <div class="stat-label">Daily Profit</div>
            <div class="stat-value" id="stat-profit-daily">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Weekly Profit (Mon–Sun)</div>
            <div class="stat-value" id="stat-profit-weekly">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Monthly Profit (30d)</div>
            <div class="stat-value" id="stat-profit-monthly">₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Total Bills</div>
            <div class="stat-value" id="stat-entries">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Items Sold</div>
            <div class="stat-value" id="stat-qty">0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">ABV (Avg Bill)</div>
            <div class="stat-value">₹<span id="stat-abv">0.00</span></div>
          </div>
          <div class="stat-box">
            <div class="stat-label">UPT (Units/Bill)</div>
            <div class="stat-value" id="stat-upt">0.00</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">vs Same Day Last Wk</div>
            <div class="stat-value" id="stat-growth-sdlw">0.0%</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">vs Last Week (Mon–Sun)</div>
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
              <th>Date &amp; Time (IST)</th>
              <th>Mode</th>
              <th>Items Sold</th>
              <th>Total Qty</th>
              <th>Amount</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="ledger-body">
            <tr><td colspan="6" style="text-align:center;color:#94a3b8;">Loading...</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="tally-view" class="view">
      <div class="tally-card">
        <div class="tally-header">
          <h2>Cash &amp; UPI Tally</h2>
          <div class="date-filter">
            <div class="dt-range-group">
              <span class="dt-group-badge">From</span>
              <span class="filter-label">Date from:</span>
              <input type="date" id="tally-from-date" />
              <span class="filter-label">Time from:</span>
              <input type="time" id="tally-from-time" />
            </div>
            <div class="dt-range-group">
              <span class="dt-group-badge">To</span>
              <span class="filter-label">Date to:</span>
              <input type="date" id="tally-to-date" />
              <span class="filter-label">Time to:</span>
              <input type="time" id="tally-to-time" />
            </div>
            <button type="button" id="tally-today-btn" class="preset-btn">Today</button>
            <button type="button" id="tally-shift-btn" class="preset-btn">Shop Shift (6AM–2AM)</button>
            <button type="button" id="tally-reset-btn" class="preset-btn">Show All</button>
          </div>
        </div>

        <div class="tally-primary-grid">
          <div class="stat-box" style="border-color:rgba(16,185,129,0.4);">
            <div class="stat-label">Cash in Hand (Net Cash)</div>
            <div class="stat-value" style="font-size:1.3rem;color:#10b981;" id="tally-cash-in-hand" data-val="0">₹0.00</div>
            <div class="stat-sub" id="tally-cash-exp-note">Cash Sale ₹0 - Cash Exp ₹0</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Cash Sale (POS)</div>
            <div class="stat-value" style="color:#34d399;" id="tally-cash-sale" data-val="0">₹0.00</div>
            <div class="stat-sub">Bills marked Cash</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">UPI / Online Sale (POS)</div>
            <div class="stat-value" style="color:#38bdf8;" id="tally-upi-sale" data-val="0">₹0.00</div>
            <div class="stat-sub">Bills marked Online / UPI</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Total Ledger Sale</div>
            <div class="stat-value" id="tally-ledger-sale" data-val="0">₹0.00</div>
            <div class="stat-sub">Cash Sale + Online Sale</div>
          </div>
        </div>

        <form id="tally-form">
          <div class="tally-form-grid">
            <div class="field-group">
              <label for="tally-opening-cash">Opening Cash Drawer (₹)</label>
              <input type="number" id="tally-opening-cash" step="0.01" placeholder="0.00" />
            </div>
            <div class="field-group">
              <label for="tally-cash-counted">Closing Cash Counted (₹)</label>
              <input type="number" id="tally-cash-counted" step="0.01" placeholder="0.00" />
            </div>
            <div class="field-group">
              <label for="tally-upi-received">UPI / QR App Received (₹)</label>
              <input type="number" id="tally-upi-received" step="0.01" placeholder="0.00" />
            </div>
            <div class="field-group">
              <label for="tally-note">Tally Note</label>
              <input type="text" id="tally-note" placeholder="e.g., Matched Paytm/PhonePe & cash box" />
            </div>
          </div>

          <div class="ledger-stats" style="margin-bottom:14px;">
            <div class="stat-box">
              <div class="stat-label">Physical Drawer Net (Closing - Opening)</div>
              <div class="stat-value" id="tally-drawer-net">₹0.00</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Overall Tally Difference (Short / Excess)</div>
              <div class="stat-value" id="tally-difference">₹0.00</div>
            </div>
          </div>

          <button type="submit" id="tally-save-btn" class="save-btn">Save Tally</button>
        </form>
      </div>
    </section>
  </main>

  <div class="md-modal-backdrop" id="pay-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="pay-modal-title">Choose Payment Mode</div>
      <div class="md-modal-meta" id="pay-modal-meta">Select Online or Cash</div>

      <div class="pay-choice-grid">
        <button type="button" class="pay-online-btn" id="pay-online-btn">Online / UPI</button>
        <button type="button" class="pay-cash-btn" id="pay-cash-btn">Cash</button>
      </div>

      <button type="button" class="md-close-btn" id="pay-cancel-btn" style="width:100%;">Cancel</button>
    </div>
  </div>

  <div class="md-modal-backdrop" id="md-modal-backdrop">
    <div class="md-modal-card">
      <div class="md-modal-title" id="md-modal-title">Markdown</div>
      <div class="md-modal-meta" id="md-modal-meta">Tap 1–10 to apply discount</div>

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
        <button type="button" class="md-clear-btn" id="md-clear-btn">Clear (₹0)</button>
        <button type="button" class="md-close-btn" id="md-close-btn">Cancel</button>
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
```[cite: 5]
