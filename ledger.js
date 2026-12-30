/*
 * Stock Ledger demo — original, dependency-free business logic.
 * Monetary values are integer cents; quantities are whole units.
 * All sample data is fictional. No client data or proprietary code is included.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.StockLedger = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PRODUCTS = [
    { sku: "NT-001", name: "A5 dotted notebook", category: "Stationery", priceCents: 850, costCents: 320, stock: 48, minimum: 12 },
    { sku: "NT-002", name: "Weekly desk planner", category: "Stationery", priceCents: 1200, costCents: 470, stock: 7, minimum: 10 },
    { sku: "PN-001", name: "Gel pen · black", category: "Writing", priceCents: 250, costCents: 85, stock: 116, minimum: 30 },
    { sku: "PN-002", name: "Highlighter set", category: "Writing", priceCents: 600, costCents: 240, stock: 23, minimum: 8 },
    { sku: "DT-001", name: "Desk organizer", category: "Workspace", priceCents: 1650, costCents: 720, stock: 14, minimum: 5 },
    { sku: "DT-002", name: "Document tray", category: "Workspace", priceCents: 940, costCents: 390, stock: 3, minimum: 6 },
    { sku: "AC-001", name: "Binder clips · 20 pack", category: "Accessories", priceCents: 380, costCents: 145, stock: 31, minimum: 10 },
    { sku: "AC-002", name: "Sticky notes · pastel", category: "Accessories", priceCents: 480, costCents: 190, stock: 0, minimum: 8 }
  ];

  const clone = value => JSON.parse(JSON.stringify(value));
  const isInt = value => Number.isSafeInteger(value);
  const nonnegative = (value, label) => {
    if (!isInt(value) || value < 0) throw new Error(label + " must be a whole number of 0 or more.");
    return value;
  };
  function positive(value, label) {
    nonnegative(value, label);
    if (value === 0) throw new Error(label + " must be at least 1.");
    return value;
  }
  function skuFor(state, sku) {
    const product = state.products.find(p => p.sku === sku);
    if (!product) throw new Error("The selected product could not be found.");
    return product;
  }
  const id = (state, prefix) => prefix + "-" + String(state.nextId++).padStart(4, "0");
  const isoNow = now => (now ? new Date(now) : new Date()).toISOString();
  const currency = cents => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

  function seed(now = new Date()) {
    const base = new Date(now);
    const at = offset => new Date(base.getTime() - offset * 60000).toISOString();
    return {
      version: 1,
      nextId: 4,
      products: clone(PRODUCTS),
      sales: [
        { id: "SALE-0002", date: at(45), items: [{ sku: "PN-001", name: "Gel pen · black", qty: 4, unitCents: 250 }], totalCents: 1000 },
        { id: "SALE-0001", date: at(135), items: [{ sku: "NT-001", name: "A5 dotted notebook", qty: 2, unitCents: 850 }, { sku: "AC-001", name: "Binder clips · 20 pack", qty: 1, unitCents: 380 }], totalCents: 2080 }
      ],
      movements: [
        { id: "MOVE-0003", date: at(12), type: "Count", sku: "DT-002", name: "Document tray", delta: -1, before: 4, after: 3, reference: "Opening shelf count" },
        { id: "MOVE-0002", date: at(45), type: "Sale", sku: "PN-001", name: "Gel pen · black", delta: -4, before: 120, after: 116, reference: "SALE-0002" },
        { id: "MOVE-0001", date: at(135), type: "Sale", sku: "NT-001", name: "A5 dotted notebook", delta: -2, before: 50, after: 48, reference: "SALE-0001" },
        { id: "MOVE-0000", date: at(135), type: "Sale", sku: "AC-001", name: "Binder clips · 20 pack", delta: -1, before: 32, after: 31, reference: "SALE-0001" }
      ]
    };
  }

  function isValidState(state) {
    if (!(state && state.version === 1 && isInt(state.nextId) && state.nextId > 0 &&
          Array.isArray(state.products) && Array.isArray(state.sales) && Array.isArray(state.movements))) return false;
    try {
      let seen = new Set();
      state.products.forEach(p => {
        if (!p || typeof p.sku !== "string" || !p.sku || seen.has(p.sku) ||
            typeof p.name !== "string" || !p.name || typeof p.category !== "string") throw new Error("Invalid product");
        seen.add(p.sku);
        [p.stock, p.minimum, p.priceCents, p.costCents].forEach(v => nonnegative(v, "value"));
      });
      for (const sale of state.sales) {
        if (!sale || typeof sale.id !== "string" || !Number.isFinite(Date.parse(sale.date)) ||
            !Array.isArray(sale.items) || !sale.items.length) return false;
        for (const it of sale.items) {
          if (!it || !seen.has(it.sku) || typeof it.name !== "string") return false;
          positive(it.qty, "Quantity"); nonnegative(it.unitCents, "Unit price");
        }
        if (sale.totalCents !== sale.items.reduce((sum, it) => sum + it.qty * it.unitCents, 0)) return false;
      }
      for (const m of state.movements) {
        if (!m || typeof m.id !== "string" || !seen.has(m.sku) || typeof m.name !== "string" ||
            !Number.isFinite(Date.parse(m.date)) || !["Sale", "Count", "Receipt"].includes(m.type) ||
            typeof m.reference !== "string" || !isInt(m.delta)) return false;
        nonnegative(m.before, "Before"); nonnegative(m.after, "After");
        if (m.after - m.before !== m.delta) return false;
      }
      return state.products.length > 0;
    } catch (_) { return false; }
  }

  function restore(serialized, now) {
    try {
      const parsed = JSON.parse(serialized);
      if (isValidState(parsed)) return parsed;
    } catch (_) { /* Fresh demo state on invalid or missing storage. */ }
    return seed(now);
  }

  function summary(state) {
    return {
      skuCount: state.products.length,
      units: state.products.reduce((sum, p) => sum + p.stock, 0),
      lowStock: state.products.filter(p => p.stock <= p.minimum).length,
      outOfStock: state.products.filter(p => p.stock === 0).length,
      valueCents: state.products.reduce((sum, p) => sum + p.stock * p.costCents, 0),
      revenueCents: state.sales.reduce((sum, sale) => sum + sale.totalCents, 0),
      salesCount: state.sales.length,
      unitsSold: state.sales.reduce((sum, sale) => sum + sale.items.reduce((n, it) => n + it.qty, 0), 0)
    };
  }
  const status = p => p.stock === 0 ? "Out of stock" : p.stock <= p.minimum ? "Low stock" : "In stock";

  function stockMovement(state, p, newStock, type, reference, date) {
    const before = p.stock;
    p.stock = newStock;
    state.movements.unshift({
      id: id(state, "MOVE"), date, type, sku: p.sku, name: p.name,
      delta: newStock - before, before, after: newStock, reference
    });
  }

  function postSale(state, cart, now) {
    if (!Array.isArray(cart) || !cart.length) throw new Error("Add at least one product to the sale.");
    const map = new Map();
    cart.forEach(line => {
      const qty = positive(line.qty, "Quantity");
      const sku = skuFor(state, line.sku).sku;
      const total = (map.get(sku) || 0) + qty;
      positive(total, "Combined quantity");
      map.set(sku, total);
    });
    // Read-only validation pass: every line must be valid before a stock change is made.
    const items = Array.from(map, ([sku, qty]) => {
      const p = skuFor(state, sku);
      if (qty > p.stock) throw new Error(p.name + ": only " + p.stock + " units available.");
      if (!isInt(qty * p.priceCents)) throw new Error("Sale amount is too large.");
      return { sku, qty, name: p.name, unitCents: p.priceCents };
    });
    const totalCents = items.reduce((sum, it) => sum + it.qty * it.unitCents, 0);
    if (!isInt(totalCents)) throw new Error("Sale amount is too large.");
    const date = isoNow(now);
    const sale = { id: id(state, "SALE"), date, items, totalCents };
    items.forEach(it => {
      const p = skuFor(state, it.sku);
      stockMovement(state, p, p.stock - it.qty, "Sale", sale.id, date);
    });
    state.sales.unshift(sale);
    return clone(sale);
  }

  function postCount(state, sku, actual, reason, now) {
    const p = skuFor(state, sku);
    nonnegative(actual, "Physical quantity");
    reason = String(reason || "").trim();
    if (!reason) throw new Error("Please enter a count reference or reason.");
    if (reason.length > 120) throw new Error("The count reference is too long.");
    const date = isoNow(now);
    stockMovement(state, p, actual, "Count", reason, date);
    return clone(state.movements[0]);
  }

  function receiveStock(state, sku, qty, reference, now) {
    const p = skuFor(state, sku);
    positive(qty, "Received quantity");
    reference = String(reference || "").trim();
    if (!reference) throw new Error("Please enter a goods receipt reference.");
    if (reference.length > 120) throw new Error("The receipt reference is too long.");
    const after = nonnegative(p.stock + qty, "New quantity");
    stockMovement(state, p, after, "Receipt", reference, isoNow(now));
    return clone(state.movements[0]);
  }

  function csvCell(value) {
    let s = String(value ?? "");
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  const toCsv = rows => rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";

  function inventoryCsv(state) {
    return toCsv([["SKU", "Product", "Category", "Stock", "Reorder threshold", "Unit cost (USD)", "Unit retail (USD)", "Status"],
      ...state.products.map(p => [p.sku, p.name, p.category, p.stock, p.minimum, (p.costCents / 100).toFixed(2), (p.priceCents / 100).toFixed(2), status(p)])]);
  }
  function salesCsv(state) {
    return toCsv([["Sale ID", "Date UTC", "SKU", "Product", "Quantity", "Unit price (USD)", "Line total (USD)"],
      ...state.sales.flatMap(s => s.items.map(it => [s.id, s.date, it.sku, it.name, it.qty, (it.unitCents / 100).toFixed(2), (it.qty * it.unitCents / 100).toFixed(2)]))]);
  }
  function movementsCsv(state) {
    return toCsv([["Movement ID", "Date UTC", "Type", "SKU", "Product", "Before", "Change", "After", "Reference"],
      ...state.movements.map(m => [m.id, m.date, m.type, m.sku, m.name, m.before, m.delta, m.after, m.reference])]);
  }

  return { seed, restore, isValidState, summary, status, currency, postSale, postCount, receiveStock, inventoryCsv, salesCsv, movementsCsv, toCsv };
});
