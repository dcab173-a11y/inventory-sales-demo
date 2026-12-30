const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("./ledger.js");
const clock = "2026-01-15T15:00:00.000Z";
const make = () => L.seed(clock);
const product = (s, sku) => s.products.find(p => p.sku === sku);

test("fixture is valid, clearly structured, and totals are exact", () => {
  const s = make();
  assert.equal(L.isValidState(s), true);
  assert.deepEqual(L.summary(s), {
    skuCount: 8, units: 242, lowStock: 3, outOfStock: 1,
    valueCents: 49775, revenueCents: 3080, salesCount: 2, unitsSold: 7
  });
});

test("a multi-product sale records immutable line prices and movements", () => {
  const s = make();
  const sale = L.postSale(s, [{sku:"NT-001",qty:3},{sku:"PN-001",qty:2}],clock);
  assert.equal(sale.totalCents,3050);
  assert.equal(sale.items[0].unitCents,850);
  assert.equal(product(s,"NT-001").stock,45);
  assert.equal(product(s,"PN-001").stock,114);
  assert.equal(s.sales[0].id,sale.id);
  assert.equal(s.movements[0].reference,sale.id);
  assert.equal(s.movements[1].reference,sale.id);
  assert.equal(L.summary(s).revenueCents,6130);
  assert.equal(L.isValidState(s),true);
});

test("duplicate SKUs in a sale are combined", () => {
  const s = make();
  const sale = L.postSale(s,[{sku:"NT-001",qty:2},{sku:"NT-001",qty:1}],clock);
  assert.equal(sale.items.length,1);
  assert.equal(sale.items[0].qty,3);
  assert.equal(product(s,"NT-001").stock,45);
});

test("overselling is rejected atomically, including combined duplicates", () => {
  let s = make(), snapshot = JSON.stringify(s);
  assert.throws(()=>L.postSale(s,[{sku:"PN-001",qty:1},{sku:"DT-002",qty:4}],clock),/3 units available/);
  assert.equal(JSON.stringify(s),snapshot);
  assert.throws(()=>L.postSale(s,[{sku:"DT-002",qty:2},{sku:"DT-002",qty:2}],clock),/3 units available/);
  assert.equal(JSON.stringify(s),snapshot);
});

test("invalid and unknown sale inputs make no mutation", () => {
  const s = make(), snapshot = JSON.stringify(s);
  for (const cart of [[],null,[{sku:"BAD",qty:1}],[{sku:"NT-001",qty:0}],[{sku:"NT-001",qty:1.5}],[{sku:"NT-001",qty:-1}]]) {
    assert.throws(()=>L.postSale(s,cart,clock));
    assert.equal(JSON.stringify(s),snapshot);
  }
});

test("physical count accepts zero and records exact before/after quantities", () => {
  const s = make();
  const movement = L.postCount(s,"DT-002",0,"Shelf count",clock);
  assert.equal(movement.before,3);
  assert.equal(movement.after,0);
  assert.equal(movement.delta,-3);
  assert.equal(movement.type,"Count");
  assert.equal(product(s,"DT-002").stock,0);
  assert.equal(L.status(product(s,"DT-002")),"Out of stock");
  assert.equal(L.isValidState(s),true);
});

test("receipts add stock and clear a reorder alert when above minimum", () => {
  const s = make();
  const m = L.receiveStock(s,"AC-002",30,"PO-105",clock);
  assert.equal(m.delta,30);
  assert.equal(m.after,30);
  assert.equal(L.status(product(s,"AC-002")),"In stock");
  assert.equal(L.summary(s).lowStock,2);
  assert.equal(L.isValidState(s),true);
});

test("movement validations reject invalid quantities and empty references", () => {
  const s = make(), snapshot = JSON.stringify(s);
  assert.throws(()=>L.postCount(s,"NT-001",-1,"Test",clock));
  assert.throws(()=>L.postCount(s,"NT-001",12," ",clock));
  assert.throws(()=>L.receiveStock(s,"NT-001",0,"PO",clock));
  assert.throws(()=>L.receiveStock(s,"NT-001",3,"",clock));
  assert.equal(JSON.stringify(s),snapshot);
});

test("restore keeps valid persisted transactions and replaces corrupt storage", () => {
  const s = make();
  L.receiveStock(s,"AC-002",12,"PO-105",clock);
  const r = L.restore(JSON.stringify(s),clock);
  assert.deepEqual(s,r);
  assert.notEqual(s,r);
  const corrupt = JSON.parse(JSON.stringify(s));
  corrupt.products[0].stock = -1;
  assert.deepEqual(L.restore(JSON.stringify(corrupt),clock),make());
  assert.deepEqual(L.restore("not JSON",clock),make());
});

test("CSV exports include data and protect against spreadsheet formula injection", () => {
  const s = make();
  L.postCount(s,"NT-001",0,'=HYPERLINK("fake")',clock);
  const inventory = L.inventoryCsv(s);
  assert.match(inventory,/SKU,Product,Category,Stock/);
  assert.match(inventory,/NT-001,A5 dotted notebook,Stationery,0/);
  assert.match(L.salesCsv(s),/SALE-0002/);
  assert.match(L.movementsCsv(s),/\x27=HYPERLINK/);
  assert.equal(L.toCsv([["with,comma",'a"b',-1]]),'"with,comma","a""b",-1\r\n');
});
