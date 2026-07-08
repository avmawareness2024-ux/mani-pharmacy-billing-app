// Converters between Supabase row shape (snake_case columns) and the
// camelCase shape the UI components expect (matches the original
// mani-pharmacy-app-v3.jsx demo state shape exactly).

export function rowToBill(row) {
  return {
    id: row.id,
    date: row.bill_date,
    time: row.bill_time,
    doctor: row.doctor,
    customerName: row.customer_name || '',
    customerAge: row.customer_age || '',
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
    status: o.status || 'paid',
    order_date: o.date,
  };
}

export function rowToManualSale(row) {
  return { id: row.id, date: row.sale_date, amount: Number(row.amount), note: row.note || '' };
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
