// Converters between Supabase row shape (snake_case columns) and the
// camelCase shape the UI components expect (matches the original
// mani-pharmacy-app-v3.jsx demo state shape exactly).

export function rowToBill(row) {
  return {
    id: row.id,
    date: row.bill_date,
    createdAt: row.created_at || '',
    dateISO: row.created_at ? row.created_at.split('T')[0] : '',
    time: row.bill_time,
    doctor: row.doctor,
    customerName: row.customer_name || '',
    customerAge: row.customer_age || '',
    customerPhone: row.customer_phone || '',
    items: row.items || [],
    total: Number(row.total),
  };
}

export function rowToPurchase(row) {
  return {
    id: row.id,
    supplier: row.supplier,
    items: row.items || [],
    total: Number(row.total),
    date: row.purchase_date,
    createdAt: row.created_at || '',
    dateISO: row.created_at ? row.created_at.split('T')[0] : '',
  };
}

export function rowToOrder(row) {
  return {
    id: row.id,
    productName: row.product_name,
    customerName: row.customer_name,
    phone: row.phone || '',
    amount: Number(row.amount),
    delivery: row.delivery,
    paymentMethod: row.payment_method || 'upi',
    status: row.status,
    date: row.order_date,
  };
}

export function orderToRow(o) {
  return {
    id: o.id,
    product_name: o.productName,
    customer_name: o.customerName,
    phone: o.phone || null,
    amount: o.amount,
    delivery: o.delivery,
    payment_method: o.paymentMethod || 'upi',
    status: o.status || 'paid',
    order_date: o.date,
  };
}

export function rowToManualSale(row) {
  return { id: row.id, date: row.sale_date, amount: Number(row.amount), note: row.note || '', createdAt: row.created_at || '' };
}

export function manualSaleToRow(m) {
  return { sale_date: m.date, amount: m.amount, note: m.note || null };
}

export function rowToReorder(row) {
  return {
    productId: row.product_id,
    name: row.name,
    currentQty: row.current_qty,
    orderQty: row.order_qty,
    supplier: row.supplier || '',
    reminderDate: row.reminder_date || '',
  };
}

// Works for both a full entry (insert) and a partial patch (update) —
// only the keys present on `entry` are translated to columns.
export function reorderToRow(entry) {
  const row = {};
  if (entry.productId !== undefined) row.product_id = entry.productId;
  if (entry.name !== undefined) row.name = entry.name;
  if (entry.currentQty !== undefined) row.current_qty = entry.currentQty;
  if (entry.orderQty !== undefined) row.order_qty = entry.orderQty;
  if (entry.supplier !== undefined) row.supplier = entry.supplier;
  if (entry.reminderDate !== undefined) row.reminder_date = entry.reminderDate || null;
  return row;
}

export function rowToDoctor(row) {
  return { id: row.id, name: row.name, regNo: row.reg_no || '', phone: row.phone || '' };
}
export function doctorToRow(d) {
  return { name: d.name, reg_no: d.regNo || null, phone: d.phone || null };
}

export function rowToCustomer(row) {
  return { id: row.id, name: row.name, age: row.age || '', phone: row.phone || '' };
}
export function customerToRow(c) {
  return { name: c.name, age: c.age || null, phone: c.phone || null };
}

export function rowToSupplier(row) {
  return { id: row.id, name: row.name, gstin: row.gstin || '', address: row.address || '', phone: row.phone || '' };
}
export function supplierToRow(s) {
  return { name: s.name, gstin: s.gstin || null, address: s.address || null, phone: s.phone || null };
}

export function rowToCompanyProfile(row) {
  return {
    id: row.id ?? null,
    name: row.name,
    tagline: row.tagline || '',
    gstin: row.gstin || '',
    address: row.address || '',
    phone: row.phone || '',
    logo: row.logo || null,
    // Multi-shop fields (absent in the single-shop company_profile table)
    town: row.town || '',
    district: row.district || '',
    state: row.state || '',
    pincode: row.pincode || '',
    email: row.email || '',
    dlNo20: row.dl_no_20 || '',
    dlNo21: row.dl_no_21 || '',
    pharmacistName: row.pharmacist_name || '',
    pharmacistRegNo: row.pharmacist_reg_no || '',
    language: row.language || 'ta-en',
    billPaper: row.bill_paper || 'thermal',
    billPrefix: row.bill_prefix || 'MP',
  };
}
export function companyProfileToRow(p, multiShop = false) {
  const row = {
    name: p.name,
    tagline: p.tagline || null,
    gstin: p.gstin || null,
    address: p.address || null,
    phone: p.phone || null,
    logo: p.logo || null,
    updated_at: new Date().toISOString(),
  };
  if (multiShop) {
    Object.assign(row, {
      town: p.town || null,
      district: p.district || null,
      state: p.state || null,
      pincode: p.pincode || null,
      email: p.email || null,
      dl_no_20: p.dlNo20 || null,
      dl_no_21: p.dlNo21 || null,
      pharmacist_name: p.pharmacistName || null,
      pharmacist_reg_no: p.pharmacistRegNo || null,
      language: p.language || 'ta-en',
      bill_paper: p.billPaper || 'thermal',
    });
  }
  return row;
}

export function rowToWriteOff(row) {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    qty: row.qty,
    reason: row.reason,
    purchaseDate: row.purchase_date || '',
    note: row.note || '',
    purchaseValue: Number(row.purchase_value),
    salesValueLost: Number(row.sales_value_lost),
    dateISO: row.created_at ? row.created_at.split('T')[0] : '',
  };
}
export function writeOffToRow(w) {
  return {
    product_id: w.productId,
    product_name: w.productName,
    qty: w.qty,
    reason: w.reason,
    purchase_date: w.purchaseDate || null,
    note: w.note || null,
    purchase_value: w.purchaseValue,
    sales_value_lost: w.salesValueLost,
  };
}
