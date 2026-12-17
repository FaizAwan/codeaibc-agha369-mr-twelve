/* Data layer: localStorage persistence for Mr. Twelve.
   Business rule: instalment plan = 12 instalments; 2 paid in advance,
   10 collected monthly. Instalment price = cash price + 12% markup. */
const KEY = "mrTwelve.v1";

const money = (n) => "Rs " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 0 });

function defaults() {
  return {
    customers: [],
    inventory: [],
    sales: [],
    nextId: 1,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return { ...defaults(), ...JSON.parse(raw) };
  } catch {
    return defaults();
  }
}

function save(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    toast("Could not save data (storage full or blocked)", "error");
  }
}

/* Demo data, clearly labelled as demo */
function demoData() {
  const db = defaults();
  const inv = [
    { id: 1, name: "Haier Refrigerator 12 cu ft", category: "Appliance", purchaseCost: 62000, cashPrice: 72000, stock: 4 },
    { id: 2, name: "Gree AC 1.5 Ton Inverter", category: "Appliance", purchaseCost: 98000, cashPrice: 112000, stock: 3 },
    { id: 3, name: "Metro E-Scooty T9", category: "Scooty", purchaseCost: 105000, cashPrice: 125000, stock: 5 },
    { id: 4, name: "Anmol Washing Machine", category: "Appliance", purchaseCost: 45000, cashPrice: 54000, stock: 2 },
  ];
  const cust = [
    { id: 1, name: "Ayesha Khan", phone: "0301-2345678", address: "Model Town, Lahore", cnic: "35202-1234567-1" },
    { id: 2, name: "Bilal Ahmed", phone: "0333-9876543", address: "Gulberg, Lahore", cnic: "35201-7654321-8" },
    { id: 3, name: "Sana Riaz", phone: "0345-1122334", address: "DHA Phase 5, Karachi", cnic: "42101-5544332-2" },
  ];
  const monthsAgo = (n) => {
    const d = new Date();
    d.setMonth(d.getMonth() - n);
    return d.toISOString().slice(0, 10);
  };
  const sales = [
    { id: 1, customerId: 1, itemId: 1, plan: "instalment", date: monthsAgo(3), instalmentsPaid: 5 },
    { id: 2, customerId: 2, itemId: 3, plan: "cash", date: monthsAgo(1), instalmentsPaid: 0 },
    { id: 3, customerId: 3, itemId: 2, plan: "instalment", date: monthsAgo(6), instalmentsPaid: 8 },
  ];
  db.inventory = inv;
  db.customers = cust;
  db.sales = sales;
  db.nextId = 4;
  return db;
}

/* Finance math for one sale */
function saleMath(sale, item) {
  const cash = item ? item.cashPrice : 0;
  const cost = item ? item.purchaseCost : 0;
  const instPrice = Math.round(cash * 1.12);
  const perInst = Math.round(instPrice / 12);
  const advance = perInst * 2; // 2 instalments in advance
  if (sale.plan === "cash") {
    return { cash, cost, instPrice, perInst, advance, paid: cash, remaining: 0, profit: cash - cost, monthsPaid: 0 };
  }
  const monthsPaid = Math.max(0, Math.min(10, sale.instalmentsPaid || 0));
  const paid = advance + perInst * monthsPaid;
  const remaining = instPrice - paid;
  return { cash, cost, instPrice, perInst, advance, paid, remaining, profit: instPrice - cost, monthsPaid };
}