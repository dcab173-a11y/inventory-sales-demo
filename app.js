(() => {
  "use strict";
  const L = window.StockLedger;
  const STORE_KEY = "stock-ledger-synthetic-v1";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch]);
  const fmt = n => new Intl.NumberFormat("en-US").format(n);
  const dateFmt = date => new Intl.DateTimeFormat("en-US", { month:"short", day:"numeric", hour:"numeric", minute:"2-digit" }).format(new Date(date));
  const signed = n => (n > 0 ? "+" : "") + fmt(n);
  const dateOrder = (a, b) => new Date(b.date) - new Date(a.date);
  const VIEWS = { overview:"Overview", inventory:"Inventory", sales:"Record sale", counts:"Stock movements", activity:"History & exports" };
  let state;
  let cart = [];
  let mode = "count";
  let toastTimer;
  let storageAvailable = true;

  function store() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (_) {
      storageAvailable = false;
      $("#storage-notice").hidden = false;
    }
  }
  try { state = L.restore(localStorage.getItem(STORE_KEY)); }
  catch (_) { state = L.seed(); storageAvailable = false; }
  if (!storageAvailable) $("#storage-notice").hidden = false;
  store();
  $("#date-label").textContent = new Intl.DateTimeFormat("en-US", { weekday:"short", month:"short", day:"numeric", year:"numeric" }).format(new Date());

  function notify(message, error = false) {
    const toast = $("#toast");
    toast.classList.toggle("error", error);
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 4000);
  }
  function showError(id, message) {
    const el = $("#" + id);
    if (el) { el.textContent = message; el.hidden = false; }
  }
  function clearError(id) {
    const el = $("#" + id);
    if (el) { el.textContent = ""; el.hidden = true; }
  }
  function download(filename, csv) {
    const blob = new Blob(["\ufeff", csv], {type:"text/csv;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(filename + " exported.");
  }
  function heading(label, title, detail, actions = "") {
    return `<section class="page-heading"><div><span class="eyebrow">${label}</span><h1>${title}</h1><p>${detail}</p></div><div class="actions">${actions}</div></section>`;
  }
  function btn(text, action, primary = false) {
    return `<button type="button" class="btn${primary ? " btn-primary" : ""}" data-action="${action}">${text}</button>`;
  }
  function badge(p) {
    const status = L.status(p);
    return `<span class="pill ${p.stock === 0 ? "empty" : p.stock <= p.minimum ? "low" : "good"}">${status}</span>`;
  }
  function productCell(p) {
    return `<div class="product-cell"><span class="product-icon" aria-hidden="true">${esc(p.sku.split("-")[0])}</span><div><strong>${esc(p.name)}</strong><small>${esc(p.sku)}</small></div></div>`;
  }
  function tableRows(products, expanded) {
    if (!products.length) return `<tr><td colspan="${expanded ? 6 : 4}" class="empty-state">No matching products.</td></tr>`;
    return products.map(p => `<tr><td>${productCell(p)}</td>${expanded ? `<td>${esc(p.category)}</td>` : ""}<td class="num"><strong>${fmt(p.stock)}</strong></td>${expanded ? `<td class="num">${fmt(p.minimum)}</td>` : ""}<td class="num">${L.currency(p.priceCents)}</td><td>${badge(p)}</td></tr>`).join("");
  }
  const tableHeaders = expanded => `<thead><tr><th scope="col">Product</th>${expanded ? '<th scope="col">Category</th>' : ""}<th scope="col" class="num">On hand</th>${expanded ? '<th scope="col" class="num">Reorder at</th>' : ""}<th scope="col" class="num">Retail</th><th scope="col">Status</th></tr></thead>`;
  function skuOptions(availableOnly = false) {
    return state.products.map(p => `<option value="${esc(p.sku)}"${availableOnly && p.stock === 0 ? " disabled" : ""}>${esc(p.sku)} · ${esc(p.name)} (${fmt(p.stock)} in stock)</option>`).join("");
  }
  function movementList(movements) {
    if (!movements.length) return '<p class="empty-state">No movements recorded.</p>';
    return movements.map(m => `<div class="list-item"><div><strong>${esc(m.name)}</strong><small>${esc(m.type)} · ${esc(m.reference)}<br>${dateFmt(m.date)}</small></div><span class="qty ${m.delta > 0 ? "pos" : m.delta < 0 ? "neg" : ""}">${signed(m.delta)}</span></div>`).join("");
  }

  function overview() {
    const s = L.summary(state);
    const metrics = [
      ["Stock units", fmt(s.units), fmt(s.skuCount) + " active SKUs", "▦", ""],
      ["Inventory at cost", L.currency(s.valueCents), "Current stock × unit cost", "$", ""],
      ["Sales revenue", L.currency(s.revenueCents), fmt(s.salesCount) + " recorded sales", "↗", ""],
      ["Reorder alerts", fmt(s.lowStock), fmt(s.outOfStock) + " out of stock", "!", "warn"]
    ];
    const low = state.products.filter(p => p.stock <= p.minimum).sort((a,b)=>a.stock-b.stock);
    $("#view").innerHTML =
      heading("STOCK CONTROL", "Inventory overview", "Monitor availability, sales and stock movement in one workspace.",
        btn("Export inventory", "export-inventory") + btn("+ Record sale", "go-sales", true)) +
      `<div class="kpi-grid">${metrics.map(m => `<div class="kpi"><div class="kpi-top"><span>${m[0]}</span><span class="kpi-icon ${m[4]}" aria-hidden="true">${m[3]}</span></div><strong>${m[1]}</strong><small>${m[2]}</small></div>`).join("")}</div>
      <div class="dashboard-grid">
        <section class="card"><div class="card-head"><div><h2>Stock availability</h2><p>Current quantity and retail price by SKU</p></div>${btn("View inventory", "go-inventory")}</div><div class="table-wrap"><table>${tableHeaders(false)}<tbody>${tableRows(state.products, false)}</tbody></table></div></section>
        <div class="stack"><section class="card"><div class="card-head"><div><h2>Reorder queue</h2><p>At or below minimum stock</p></div><span class="pill low">${fmt(low.length)} alerts</span></div><div class="list">${low.length ? low.map(p=>`<div class="list-item"><div><strong>${esc(p.name)}</strong><small>Minimum: ${fmt(p.minimum)}</small></div><span class="qty ${p.stock === 0 ? "neg" : ""}">${fmt(p.stock)} left</span></div>`).join("") : '<p class="empty-state">All products are above their minimums.</p>'}</div></section>
        <section class="card"><div class="card-head"><div><h2>Recent movement</h2><p>Latest inventory adjustments</p></div></div><div class="list">${movementList([...state.movements].sort(dateOrder).slice(0,3))}</div></section></div>
      </div>`;
  }

  function inventory() {
    const categories = [...new Set(state.products.map(p => p.category))].sort();
    $("#view").innerHTML =
      heading("PRODUCT REGISTER", "Inventory", "Search product records, check thresholds and export a spreadsheet-ready stock report.",
        btn("Export CSV", "export-inventory") + btn("Receive / count stock", "go-counts", true)) +
      `<section class="card">
        <div class="card-head"><div><h2>Product register</h2><p id="inventory-result">${state.products.length} products</p></div></div>
        <div class="toolbar"><input aria-label="Find product" id="search" class="input" type="search" placeholder="Search name or SKU"><select aria-label="Category" id="category"><option value="">All categories</option>${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select><select aria-label="Availability" id="stock-status"><option value="">All statuses</option><option>In stock</option><option>Low stock</option><option>Out of stock</option></select><select aria-label="Sort order" id="sort"><option value="sku">SKU order</option><option value="stock">Stock: low to high</option><option value="name">Product name</option></select></div>
        <div class="table-wrap"><table>${tableHeaders(true)}<tbody id="inventory-rows"></tbody></table></div>
      </section>`;
    const filter = () => {
      const query = $("#search").value.trim().toLowerCase();
      const category = $("#category").value;
      const status = $("#stock-status").value;
      const sort = $("#sort").value;
      const result = state.products.filter(p => (!query || `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(query)) && (!category || p.category === category) && (!status || L.status(p) === status));
      result.sort(sort === "stock" ? (a,b)=>a.stock-b.stock : sort === "name" ? (a,b)=>a.name.localeCompare(b.name) : (a,b)=>a.sku.localeCompare(b.sku));
      $("#inventory-result").textContent = fmt(result.length) + " of " + fmt(state.products.length) + " products";
      $("#inventory-rows").innerHTML = tableRows(result, true);
    };
    $("#search").addEventListener("input", filter);
    ["category", "stock-status", "sort"].forEach(id => $("#" + id).addEventListener("change", filter));
    filter();
  }

  function renderCart() {
    const holder = $("#cart");
    if (!holder) return;
    const total = cart.reduce((sum,line)=>sum + state.products.find(p => p.sku === line.sku).priceCents * line.qty, 0);
    holder.innerHTML = cart.length ? cart.map(line => {
      const p = state.products.find(p => p.sku === line.sku);
      return `<div class="sale-line"><div><strong>${esc(p.name)}</strong><small>${esc(p.sku)} · ${L.currency(p.priceCents)} each</small></div><div class="line-control"><input class="input cart-qty" aria-label="Quantity of ${esc(p.name)}" data-sku="${esc(p.sku)}" type="number" min="1" max="${p.stock}" step="1" value="${line.qty}"><button class="btn btn-small btn-danger" data-remove="${esc(p.sku)}" aria-label="Remove ${esc(p.name)}">×</button></div></div>`;
    }).join("") : '<div class="empty-state">No items yet. Select a product to start the sale.</div>';
    $("#sale-total").textContent = L.currency(total);
    $("#post-sale").disabled = !cart.length;
    $all(".cart-qty", holder).forEach(input => input.addEventListener("change", () => {
      const line = cart.find(x => x.sku === input.dataset.sku);
      const p = state.products.find(x => x.sku === line.sku);
      const qty = input.valueAsNumber;
      if (!Number.isSafeInteger(qty) || qty < 1 || qty > p.stock) {
        showError("sale-error", "Enter a valid quantity between 1 and " + fmt(p.stock) + ".");
        input.value = line.qty;
      } else {
        clearError("sale-error"); line.qty = qty;
      }
      renderCart();
    }));
    $all("[data-remove]", holder).forEach(button => button.addEventListener("click", () => {
      cart = cart.filter(line => line.sku !== button.dataset.remove);
      clearError("sale-error"); renderCart(); updateSaleProduct();
    }));
  }
  function updateSaleProduct() {
    const select = $("#sale-sku");
    const p = state.products.find(x => x.sku === select?.value);
    if (!p) return;
    const inCart = cart.find(x=>x.sku === p.sku)?.qty || 0;
    const remaining = p.stock - inCart;
    $("#sale-available").textContent = fmt(remaining) + " available to add · " + L.currency(p.priceCents) + " each";
    $("#sale-qty").max = Math.max(0, remaining);
    $("#sale-qty").disabled = remaining < 1;
    $("#add-line").disabled = remaining < 1;
  }
  function sales() {
    $("#view").innerHTML =
      heading("POINT OF SALE", "Record a sale", "Create a multi-item sale. Stock is deducted only after the transaction is validated.", btn("View sales history", "go-activity")) +
      `<div class="detail-grid"><section class="card"><div class="card-head"><div><h2>Add products</h2><p>Select a SKU and quantity.</p></div></div>
      <div class="card-body"><form id="add-form"><div class="form-grid"><div class="field full"><label for="sale-sku">Product</label><select id="sale-sku" required>${skuOptions(true)}</select><p class="card-sub" id="sale-available"></p></div><div class="field"><label for="sale-qty">Quantity</label><input class="input" id="sale-qty" type="number" min="1" step="1" value="1" required></div></div><div class="form-actions"><button class="btn btn-primary" id="add-line" type="submit">Add to sale</button></div></form><p class="notice">Stock availability is checked at every step. Posting a sale records its unit prices and adds a movement for each SKU.</p><p class="alert" id="sale-error" role="alert" hidden></p></div></section>
      <section class="card"><div class="card-head"><div><h2>Current sale</h2><p>Review quantities before posting.</p></div></div><div class="card-body"><div id="cart"></div><div class="total-row"><span>Total (USD)</span><strong id="sale-total">$0.00</strong></div><button type="button" class="btn btn-primary" id="post-sale" style="width:100%" disabled>Confirm sale</button></div></section></div>`;
    updateSaleProduct();
    renderCart();
    $("#sale-sku").addEventListener("change", updateSaleProduct);
    $("#add-form").addEventListener("submit", e => {
      e.preventDefault(); clearError("sale-error");
      const sku = $("#sale-sku").value;
      const qty = $("#sale-qty").valueAsNumber;
      const p = state.products.find(x=>x.sku === sku);
      const current = cart.find(x=>x.sku === sku);
      if (!p || !Number.isSafeInteger(qty) || qty < 1 || qty + (current?.qty||0) > p.stock) {
        showError("sale-error", "Invalid quantity or insufficient stock."); return;
      }
      if (current) current.qty += qty;
      else cart.push({sku,qty});
      $("#sale-qty").value = 1; renderCart(); updateSaleProduct();
    });
    $("#post-sale").addEventListener("click", () => {
      clearError("sale-error");
      try {
        const sale = L.postSale(state, cart);
        cart = []; store(); sales();
        notify(sale.id + " recorded · " + L.currency(sale.totalCents));
      } catch (e) { showError("sale-error", e.message); }
    });
  }

  function counts() {
    const isCount = mode === "count";
    $("#view").innerHTML =
      heading("INVENTORY CONTROL", "Stock movements", "Reconcile system stock with a physical count or record incoming units.", btn("View movement history", "go-activity")) +
      `<div class="detail-grid"><section class="card"><div class="card-head"><div><h2>New movement</h2><p>Every adjustment creates a ledger entry.</p></div></div><div class="card-body">
        <div class="mode-switch" aria-label="Movement type"><button type="button" aria-pressed="${isCount}" data-mode="count">Physical count</button><button type="button" aria-pressed="${!isCount}" data-mode="receipt">Receive stock</button></div>
        <form id="movement-form"><div class="form-grid two"><div class="field full"><label for="movement-sku">Product</label><select id="movement-sku" required>${skuOptions()}</select></div><div class="field"><label for="movement-qty">${isCount ? "Counted units" : "Received units"}</label><input class="input" id="movement-qty" type="number" step="1" min="${isCount ? 0 : 1}" required></div><div class="field"><label for="movement-reference">${isCount ? "Count reference / reason" : "Receipt reference"}</label><input class="input" type="text" id="movement-reference" maxlength="120" placeholder="${isCount ? "Shelf count" : "PO-104"}" required></div></div><p class="notice">${isCount ? "The actual count replaces the current quantity. A zero count is valid. A positive or negative difference will be recorded." : "Received units are added to the current balance. Use a purchase order or goods receipt reference."}</p><div class="form-actions"><button class="btn btn-primary" type="submit">Post ${isCount ? "count" : "receipt"}</button></div></form>
        <p class="alert" id="movement-error" role="alert" hidden></p></div></section>
        <div class="stack"><section class="card"><div class="card-head"><div><h2>Stock impact</h2><p id="impact-name"></p></div></div><div class="card-body"><div class="quantity-preview"><div><span>Current quantity</span><strong id="impact-before">—</strong></div><div><span>New quantity</span><strong id="impact-after">—</strong></div></div><div class="total-row"><span>Net change</span><strong id="impact-delta">—</strong></div></div></section><section class="card"><div class="card-head"><h2>Recent adjustments</h2></div><div class="list">${movementList([...state.movements].filter(m => m.type !== "Sale").sort(dateOrder).slice(0,4))}</div></section></div>
      </div>`;
    const update = () => {
      const p = state.products.find(x => x.sku === $("#movement-sku").value);
      const qty = $("#movement-qty").valueAsNumber;
      $("#impact-name").textContent = p.name;
      $("#impact-before").textContent = fmt(p.stock);
      if (Number.isSafeInteger(qty) && qty >= (isCount ? 0 : 1)) {
        const after = isCount ? qty : p.stock + qty;
        $("#impact-after").textContent = Number.isSafeInteger(after) ? fmt(after) : "—";
        $("#impact-delta").textContent = Number.isSafeInteger(after) ? signed(after-p.stock) : "—";
      } else { $("#impact-after").textContent = "—"; $("#impact-delta").textContent = "—"; }
    };
    $all("[data-mode]").forEach(button => button.addEventListener("click", () => { mode = button.dataset.mode; counts(); }));
    $("#movement-sku").addEventListener("change", update); $("#movement-qty").addEventListener("input", update);
    update();
    $("#movement-form").addEventListener("submit", e => {
      e.preventDefault(); clearError("movement-error");
      try {
        const sku = $("#movement-sku").value;
        const qty = $("#movement-qty").valueAsNumber;
        const note = $("#movement-reference").value;
        const m = isCount ? L.postCount(state,sku,qty,note) : L.receiveStock(state,sku,qty,note);
        // A count might invalidate an unfinished cart; discard only affected lines with insufficient stock.
        const countBefore = cart.length;
        cart = cart.filter(line => state.products.find(p => p.sku === line.sku).stock >= line.qty);
        store(); counts();
        notify(m.type + " posted · " + signed(m.delta) + " units" + (cart.length < countBefore ? " · affected cart line cleared" : ""));
      } catch(e) { showError("movement-error",e.message); }
    });
  }

  function activity() {
    const sales = [...state.sales].sort(dateOrder);
    const movements = [...state.movements].sort(dateOrder);
    $("#view").innerHTML =
      heading("AUDIT & REPORTING", "History & exports", "Review sales and stock movements, then export them for analysis in Excel or another spreadsheet.", btn("Export movements", "export-movements") + btn("Export sales", "export-sales", true)) +
      `<div class="history-grid"><section class="card"><div class="card-head"><div><h2>Sales register</h2><p>${fmt(sales.length)} sales · ${L.currency(L.summary(state).revenueCents)} total revenue</p></div>${btn("Export CSV", "export-sales")}</div><div class="table-wrap"><table><thead><tr><th scope="col">Sale ID</th><th scope="col">Date</th><th scope="col">Items</th><th scope="col" class="num">Units</th><th scope="col" class="num">Total</th></tr></thead><tbody>
      ${sales.length ? sales.map(s=>`<tr><td><strong>${esc(s.id)}</strong></td><td>${dateFmt(s.date)}</td><td>${esc(s.items.map(it => it.name + " × " + it.qty).join("; "))}</td><td class="num">${fmt(s.items.reduce((sum,it)=>sum+it.qty,0))}</td><td class="num"><strong>${L.currency(s.totalCents)}</strong></td></tr>`).join("") : '<tr><td colspan="5" class="empty-state">No sales recorded.</td></tr>'}
      </tbody></table></div></section><section class="card"><div class="card-head"><div><h2>Stock ledger</h2><p>Previous and resulting quantities for every movement</p></div>${btn("Export CSV", "export-movements")}</div><div class="toolbar"><select id="activity-filter" aria-label="Filter movement type"><option value="">All movement types</option><option>Sale</option><option>Count</option><option>Receipt</option></select></div><div class="table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">SKU</th><th scope="col">Reference</th><th scope="col" class="num">Before</th><th scope="col" class="num">Change</th><th scope="col" class="num">After</th></tr></thead><tbody id="movement-rows"></tbody></table></div></section></div>`;
    const filter = () => {
      const type = $("#activity-filter").value;
      const result = movements.filter(m=>!type || m.type===type);
      $("#movement-rows").innerHTML = result.length ? result.map(m=>`<tr><td>${dateFmt(m.date)}</td><td>${esc(m.type)}</td><td>${esc(m.sku)}</td><td>${esc(m.reference)}</td><td class="num">${fmt(m.before)}</td><td class="num"><strong class="qty ${m.delta < 0 ? "neg" : m.delta > 0 ? "pos" : ""}">${signed(m.delta)}</strong></td><td class="num">${fmt(m.after)}</td></tr>`).join("") : '<tr><td colspan="7" class="empty-state">No matching movements.</td></tr>';
    };
    $("#activity-filter").addEventListener("change", filter); filter();
  }

  function navigate(view) {
    if (!VIEWS[view]) view = "overview";
    if (window.location.hash !== "#" + view) { window.location.hash = view; }
    else renderView();
  }
  function renderView() {
    const view = window.location.hash.slice(1);
    const active = VIEWS[view] ? view : "overview";
    $all(".nav button").forEach(button => {
      if (button.dataset.view === active) button.setAttribute("aria-current","page");
      else button.removeAttribute("aria-current");
    });
    $("#breadcrumb").textContent = VIEWS[active];
    ({ overview, inventory, sales, counts, activity }[active])();
    window.scrollTo(0, 0);
  }
  $all(".nav button").forEach(button => button.addEventListener("click", () => navigate(button.dataset.view)));
  $("#view").addEventListener("click", e => {
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    if (action.startsWith("go-")) { navigate(action.slice(3)); return; }
    const exporters = { "export-inventory":["inventory.csv",L.inventoryCsv], "export-sales":["sales.csv",L.salesCsv], "export-movements":["stock-movements.csv",L.movementsCsv] };
    if (exporters[action]) download(exporters[action][0], exporters[action][1](state));
  });
  $("#reset-demo").addEventListener("click", () => {
    if (!window.confirm("Restore fictional sample data? Your local demo changes will be cleared.")) return;
    state = L.seed(); cart = []; store(); renderView(); notify("Fictional sample data restored.");
  });
  window.addEventListener("hashchange", renderView);
  renderView();
})();
