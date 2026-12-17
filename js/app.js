/* UI layer: routing, rendering, CRUD forms. */
let db = load();
let currentPage = "dashboard";
let searchQuery = "";

const $main = document.getElementById("main");
const $title = document.getElementById("pageTitle");
const PAGES = { dashboard: "Dashboard", customers: "Customers", inventory: "Inventory", reports: "Monthly report" };

/* ---------- helpers ---------- */
function toast(msg, type) {
  const el = document.createElement("div");
  el.className = "toast" + (type === "error" ? " error" : "");
  el.textContent = msg;
  document.getElementById("toasts").appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
function esc(s) { const d = document.createElement("span"); d.textContent = s ?? ""; return d.innerHTML; }
function itemById(id) { return db.inventory.find((i) => i.id === id); }
function custById(id) { return db.customers.find((c) => c.id === id); }

/* ---------- routing ---------- */
document.querySelectorAll(".nav-link").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentPage = btn.dataset.page;
    searchQuery = "";
    document.querySelectorAll(".nav-link").forEach((b) => b.classList.toggle("active", b === btn));
    $title.textContent = PAGES[currentPage];
    closeSidebar();
    render();
  });
});
const $sidebar = document.getElementById("sidebar");
document.getElementById("menuBtn").addEventListener("click", () => {
  const open = $sidebar.classList.toggle("open");
  document.getElementById("menuBtn").setAttribute("aria-expanded", String(open));
});
function closeSidebar() { $sidebar.classList.remove("open"); }

/* ---------- render dispatch ---------- */
function render() {
  if (currentPage === "dashboard") renderDashboard();
  else if (currentPage === "customers") renderCustomers();
  else if (currentPage === "inventory") renderInventory();
  else renderReports();
}

/* ---------- dashboard ---------- */
function renderDashboard() {
  const totals = db.sales.reduce(
    (acc, s) => {
      const m = saleMath(s, itemById(s.itemId));
      acc.revenue += m.paid;
      acc.outstanding += m.remaining;
      acc.profit += m.profit;
      return acc;
    },
    { revenue: 0, outstanding: 0, profit: 0 }
  );
  const stockUnits = db.inventory.reduce((a, i) => a + i.stock, 0);
  $main.innerHTML = `
    <div class="grid kpis">
      <div class="card kpi"><small>Amount collected</small><strong>${money(totals.revenue)}</strong><div class="sub">All sales to date</div></div>
      <div class="card kpi"><small>Outstanding instalments</small><strong>${money(totals.outstanding)}</strong><div class="sub">Remaining to collect</div></div>
      <div class="card kpi"><small>Profit booked</small><strong>${money(totals.profit)}</strong><div class="sub">Cash and instalment plans</div></div>
      <div class="card kpi"><small>Stock on hand</small><strong>${stockUnits}</strong><div class="sub">${db.inventory.length} products</div></div>
    </div>
    <div class="grid" style="margin-top:16px; grid-template-columns: repeat(auto-fit, minmax(0, 1fr));">
      <div class="card">
        <h3 style="font-size:17px; margin-bottom:12px;">How the 12-instalment plan works</h3>
        <p style="font-size:14.5px; color:var(--muted);">
          Instalment price is the cash price plus 12%. The customer pays 2 instalments in advance,
          then 1 instalment each month for the next 10 months. Record each monthly payment from the
          Monthly report page.
        </p>
      </div>
      <div class="card">
        <h3 style="font-size:17px; margin-bottom:12px;">Recent sales</h3>
        ${recentSalesTable()}
      </div>
    </div>`;
}

function recentSalesTable() {
  if (!db.sales.length) return `<p class="empty">No sales recorded yet.</p>`;
  const rows = [...db.sales]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
    .map((s) => {
      const m = saleMath(s, itemById(s.itemId));
      const c = custById(s.customerId);
      return `<tr><td>${esc(c ? c.name : "—")}</td><td>${esc(itemById(s.itemId)?.name || "—")}</td>
        <td>${s.plan === "cash" ? '<span class="tag tag-cash">Cash</span>' : '<span class="tag tag-due">Instalment</span>'}</td>
        <td class="num">${money(m.paid)}</td><td class="num">${money(m.remaining)}</td></tr>`;
    })
    .join("");
  return `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Item</th><th>Plan</th><th class="num">Collected</th><th class="num">Remaining</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---------- customers ---------- */
function renderCustomers() {
  const q = searchQuery.toLowerCase();
  const list = db.customers.filter((c) => c.name.toLowerCase().includes(q) || (c.phone || "").includes(q));
  $main.innerHTML = `
    <div class="toolbar">
      <h2>All customers (${db.customers.length})</h2>
      <input class="search" id="search" type="search" placeholder="Search name or phone" value="${esc(searchQuery)}" aria-label="Search customers" />
      <button class="btn btn-accent" id="addCust">Add customer</button>
    </div>
    ${list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Name</th><th>Phone</th><th>CNIC</th><th>Address</th><th>Actions</th></tr></thead>
      <tbody>${list.map(customerRow).join("")}</tbody></table></div>`
      : `<div class="card empty"><p>No customers${searchQuery ? " match your search" : " yet"}.</p><button class="btn" id="addCust2">Add first customer</button></div>`}`;
  bindSearch();
  document.getElementById("addCust")?.addEventListener("click", () => customerForm());
  document.getElementById("addCust2")?.addEventListener("click", () => customerForm());
  $main.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => customerForm(db.customers.find((c) => c.id === +b.dataset.edit))));
  $main.querySelectorAll("[data-del]").forEach((b) =>
    b.addEventListener("click", () => {
      const c = db.customers.find((x) => x.id === +b.dataset.del);
      const hasSales = db.sales.some((s) => s.customerId === c.id);
      confirmDialog(`Delete ${c.name}?${hasSales ? " Their sales records will also be deleted." : ""}`, () => {
        db.sales = db.sales.filter((s) => s.customerId !== c.id);
        db.customers = db.customers.filter((x) => x.id !== c.id);
        save(db); toast("Customer deleted"); render();
      });
    })
  );
}
function customerRow(c) {
  return `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.phone)}</td><td>${esc(c.cnic)}</td><td>${esc(c.address)}</td>
    <td><button class="btn btn-sm" data-edit="${c.id}">Edit</button> <button class="btn btn-sm" style="background:var(--danger)" data-del="${c.id}">Delete</button></td></tr>`;
}
function customerForm(c) {
  openModal(c ? "Edit customer" : "Add customer", [
    { name: "name", label: "Full name", type: "text", required: true, value: c?.name },
    { name: "phone", label: "Phone", type: "text", required: true, value: c?.phone },
    { name: "cnic", label: "CNIC", type: "text", value: c?.cnic },
    { name: "address", label: "Address", type: "text", value: c?.address },
  ], (vals) => {
    if (c) Object.assign(c, vals);
    else db.customers.push({ id: db.nextId++, ...vals });
    save(db); toast(c ? "Customer updated" : "Customer added"); render();
  });
}

/* ---------- inventory ---------- */
function renderInventory() {
  const q = searchQuery.toLowerCase();
  const list = db.inventory.filter((i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
  $main.innerHTML = `
    <div class="toolbar">
      <h2>Inventory (${db.inventory.length} products)</h2>
      <input class="search" id="search" type="search" placeholder="Search product or category" value="${esc(searchQuery)}" aria-label="Search inventory" />
      <button class="btn btn-accent" id="addItem">Add product</button>
      <button class="btn" id="newSale">Record sale</button>
    </div>
    ${list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Product</th><th>Category</th><th class="num">Purchase cost</th><th class="num">Cash price</th><th class="num">Instalment price</th><th class="num">Stock</th><th>Actions</th></tr></thead>
      <tbody>${list.map(itemRow).join("")}</tbody></table></div>`
      : `<div class="card empty"><p>No products${searchQuery ? " match your search" : " yet"}.</p><button class="btn" id="addItem2">Add first product</button></div>`}`;
  bindSearch();
  document.getElementById("addItem")?.addEventListener("click", () => itemForm());
  document.getElementById("addItem2")?.addEventListener("click", () => itemForm());
  document.getElementById("newSale")?.addEventListener("click", saleForm);
  $main.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => itemForm(db.inventory.find((i) => i.id === +b.dataset.edit))));
  $main.querySelectorAll("[data-del]").forEach((b) =>
    b.addEventListener("click", () => {
      const it = db.inventory.find((x) => x.id === +b.dataset.del);
      confirmDialog(`Delete ${it.name}?`, () => {
        db.sales = db.sales.filter((s) => s.itemId !== it.id);
        db.inventory = db.inventory.filter((x) => x.id !== it.id);
        save(db); toast("Product deleted"); render();
      });
    })
  );
}
function itemRow(i) {
  const inst = Math.round(i.cashPrice * 1.12);
  return `<tr><td><strong>${esc(i.name)}</strong></td><td>${esc(i.category)}</td>
    <td class="num">${money(i.purchaseCost)}</td><td class="num">${money(i.cashPrice)}</td>
    <td class="num">${money(inst)}</td><td class="num">${i.stock}</td>
    <td><button class="btn btn-sm" data-edit="${i.id}">Edit</button> <button class="btn btn-sm" style="background:var(--danger)" data-del="${i.id}">Delete</button></td></tr>`;
}
function itemForm(i) {
  openModal(i ? "Edit product" : "Add product", [
    { name: "name", label: "Product name", type: "text", required: true, value: i?.name },
    { name: "category", label: "Category", type: "select", options: ["Appliance", "Scooty", "Other"], value: i?.category },
    { name: "purchaseCost", label: "Purchase cost (Rs)", type: "number", required: true, value: i?.purchaseCost },
    { name: "cashPrice", label: "Cash price (Rs)", type: "number", required: true, value: i?.cashPrice },
    { name: "stock", label: "Stock units", type: "number", required: true, value: i?.stock },
  ], (vals) => {
    const clean = { ...vals, purchaseCost: +vals.purchaseCost, cashPrice: +vals.cashPrice, stock: +vals.stock };
    if (clean.cashPrice <= clean.purchaseCost) { toast("Cash price should be above purchase cost", "error"); return false; }
    if (i) Object.assign(i, clean);
    else db.inventory.push({ id: db.nextId++, ...clean });
    save(db); toast(i ? "Product updated" : "Product added"); render();
  });
}

/* ---------- sales + reports ---------- */
function saleForm() {
  if (!db.customers.length || !db.inventory.length) { toast("Add a customer and a product first", "error"); return; }
  openModal("Record sale", [
    { name: "customerId", label: "Customer", type: "select", required: true,
      options: db.customers.map((c) => ({ value: c.id, label: c.name })) },
    { name: "itemId", label: "Product", type: "select", required: true,
      options: db.inventory.map((i) => ({ value: i.id, label: `${i.name} — ${money(i.cashPrice)}` })) },
    { name: "plan", label: "Payment plan", type: "select", options: [
      { value: "cash", label: "Cash" }, { value: "instalment", label: "12 instalments (2 in advance)" }] },
    { name: "date", label: "Sale date", type: "date", required: true, value: new Date().toISOString().slice(0, 10) },
  ], (vals) => {
    const item = itemById(+vals.itemId);
    if (item.stock < 1) { toast("Not enough stock", "error"); return false; }
    item.stock -= 1;
    db.sales.push({ id: db.nextId++, customerId: +vals.customerId, itemId: +vals.itemId, plan: vals.plan, date: vals.date, instalmentsPaid: 0 });
    save(db); toast("Sale recorded"); render();
  });
}

function renderReports() {
  const rows = db.sales.map((s) => {
    const m = saleMath(s, itemById(s.itemId));
    const c = custById(s.customerId), it = itemById(s.itemId);
    const done = s.plan === "cash" || m.remaining === 0;
    return { s, m, c, it, done };
  });
  const totalProfit = rows.reduce((a, r) => a + r.m.profit, 0);
  const totalRemaining = rows.reduce((a, r) => a + r.m.remaining, 0);
  $main.innerHTML = `
    <div class="toolbar">
      <h2>Monthly report</h2>
      <button class="btn btn-accent" id="newSale">Record sale</button>
    </div>
    <div class="grid kpis" style="margin-bottom:16px;">
      <div class="card kpi"><small>Total profit (all sales)</small><strong>${money(totalProfit)}</strong></div>
      <div class="card kpi"><small>Remaining to collect</small><strong>${money(totalRemaining)}</strong></div>
    </div>
    ${rows.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Customer</th><th>Item</th><th>Plan</th>
        <th class="num">Purchase cost</th><th class="num">Cash price</th><th class="num">Instalment price</th>
        <th class="num">Profit</th><th class="num">Advance (2 inst.)</th><th class="num">Per instalment</th>
        <th class="num">Instalments paid</th><th class="num">Remaining</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.map(reportRow).join("")}</tbody></table></div>`
      : `<div class="card empty"><p>No sales recorded yet. Record a sale to see the monthly report.</p></div>`}`;
  document.getElementById("newSale")?.addEventListener("click", saleForm);
  $main.querySelectorAll("[data-pay]").forEach((b) =>
    b.addEventListener("click", () => {
      const s = db.sales.find((x) => x.id === +b.dataset.pay);
      if (s.instalmentsPaid >= 10) { toast("All 10 monthly instalments already collected", "error"); return; }
      s.instalmentsPaid += 1;
      save(db); toast("Monthly instalment recorded"); render();
    })
  );
  $main.querySelectorAll("[data-del]").forEach((b) =>
    b.addEventListener("click", () => confirmDialog("Delete this sale record?", () => {
      db.sales = db.sales.filter((x) => x.id !== +b.dataset.del);
      save(db); toast("Sale deleted"); render();
    }))
  );
}
function reportRow({ s, m, c, it, done }) {
  return `<tr>
    <td>${esc(c?.name || "—")}</td><td>${esc(it?.name || "—")}</td>
    <td>${s.plan === "cash" ? '<span class="tag tag-cash">Cash</span>' : '<span class="tag tag-due">Instalment</span>'}</td>
    <td class="num">${money(m.cost)}</td><td class="num">${money(m.cash)}</td><td class="num">${money(m.instPrice)}</td>
    <td class="num">${money(m.profit)}</td><td class="num">${money(m.advance)}</td><td class="num">${money(m.perInst)}</td>
    <td class="num">${s.plan === "cash" ? "—" : `${m.monthsPaid} / 10`}</td>
    <td class="num">${money(m.remaining)}</td>
    <td>${done ? '<span class="tag tag-paid">Settled</span>' : '<span class="tag tag-over">Due</span>'}</td>
    <td>${s.plan === "instalment" && !done
      ? `<button class="btn btn-sm btn-accent" data-pay="${s.id}">Collect 1 month</button>`
      : `<button class="btn btn-sm" style="background:var(--danger)" data-del="${s.id}">Delete</button>`}</td>
  </tr>`;
}

/* ---------- shared UI ---------- */
function bindSearch() {
  const el = document.getElementById("search");
  el?.addEventListener("input", () => { searchQuery = el.value; render(); const n = document.getElementById("search"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
}

const $back = document.getElementById("modalBackdrop");
const $form = document.getElementById("modalForm");
document.getElementById("modalClose").addEventListener("click", closeModal);
$back.addEventListener("click", (e) => { if (e.target === $back) closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); closeSidebar(); } });

function openModal(title, fields, onSubmit) {
  document.getElementById("modalTitle").textContent = title;
  $form.innerHTML =
    fields.map((f) => {
      const val = f.value !== undefined ? `value="${esc(String(f.value ?? ""))}"` : "";
      let control;
      if (f.type === "select") {
        const opts = f.options.map((o) =>
          typeof o === "string"
            ? `<option ${f.value === o ? "selected" : ""}>${esc(o)}</option>`
            : `<option value="${o.value}" ${String(f.value) === String(o.value) || (!f.value && o.value === f.options[0].value) ? "selected" : ""}>${esc(o.label)}</option>`
        ).join("");
        control = `<select id="f-${f.name}" ${f.required ? "required" : ""}>${opts}</select>`;
      } else {
        control = `<input id="f-${f.name}" type="${f.type}" ${val} ${f.required ? "required" : ""} />`;
      }
      return `<div class="field"><label for="f-${f.name}">${f.label}</label>${control}${f.hint ? `<div class="hint">${f.hint}</div>` : ""}</div>`;
    }).join("") + `<p class="form-error" id="formError"></p><button class="btn btn-accent" type="submit">Save</button>`;
  $form.onsubmit = (e) => {
    e.preventDefault();
    const vals = {};
    fields.forEach((f) => (vals[f.name] = document.getElementById("f-" + f.name).value.trim()));
    const missing = fields.find((f) => f.required && !vals[f.name]);
    if (missing) { const err = document.getElementById("formError"); err.textContent = `${missing.label} is required.`; err.classList.add("show"); return; }
    onSubmit(vals);
    if (onSubmit.length === 0 || true) closeModal();
  };
  $back.hidden = false;
  document.getElementById("f-" + fields[0].name).focus();
}
function closeModal() { $back.hidden = true; }

function confirmDialog(message, onYes) {
  openModal("Please confirm", [{ name: "msg", label: message, type: "note" }], () => { onYes(); });
  $form.onsubmit = (e) => { e.preventDefault(); onYes(); closeModal(); };
}

/* ---------- data buttons ---------- */
document.getElementById("seedBtn").addEventListener("click", () => {
  db = demoData(); save(db); toast("Demo data loaded (labelled as demo)"); render();
});
document.getElementById("wipeBtn").addEventListener("click", () => {
  confirmDialog("Delete ALL customers, inventory and sales? This cannot be undone.", () => {
    db = defaults(); save(db); toast("All data cleared"); render();
  });
});

render();