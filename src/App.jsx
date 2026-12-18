import React, { useState, useEffect, useContext, createContext } from 'react';
import * as XLSX from 'xlsx';
import { C, CATEGORY_COLORS, SCHEDULE_INFO, ALL_CATEGORIES, Icon } from './lib/constants.jsx';
import { supabase, tbl, MULTI_SHOP, OPENED_FROM_RECOVERY_LINK } from './lib/supabaseClient.js';
import {
  rowToBill, rowToPurchase, rowToOrder, orderToRow, rowToManualSale, manualSaleToRow, rowToReorder, reorderToRow,
  rowToDoctor, doctorToRow, rowToCustomer, customerToRow, rowToSupplier, supplierToRow, rowToCompanyProfile, companyProfileToRow,
  rowToWriteOff, writeOffToRow,
} from './lib/mappers.js';
import LoginScreen, { NewPasswordScreen } from './components/LoginScreen.jsx';
import ShopSetupWizard from './components/ShopSetupWizard.jsx';
import ReportsCenter from './components/ReportsCenter.jsx';
import CameraCaptureModal from './components/CameraCaptureModal.jsx';
import { buildReceiptEscPos, buildPlainTextEscPos, shopHeaderLines, printViaBluetooth, printViaUsb, isBluetoothSupported, isUsbSupported } from './lib/printing.js';
import { istToday, istDay, recordIstDay, manualSaleIstDay } from './lib/dates.js';
import { billGst } from './lib/gst.js';
import { lookupProduct, readBillPhoto, readProductPhotos, cleanDrugInfo, isPdfDataUrl, openPdfDataUrl } from './lib/ai.js';

// The current shop's profile, for screens deep in the tree (share text, order page).
const ShopContext = createContext({});

// ============ ROOT APP — auth gate + Supabase-backed data ============
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = checking, null = signed out
  const [role, setRole] = useState(null); // null = PIN not entered yet, 'admin' | 'pharmacist'
  // Multi-shop mode only: undefined = checking, null = this login has no shop yet (show setup)
  const [shopState, setShopState] = useState(undefined);
  const [shopReload, setShopReload] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState('');

  const [screen, setScreen] = useState('home');
  const [stock, setStock] = useState([]);
  const [bills, setBills] = useState([]);
  const [scanState, setScanState] = useState('idle');
  const [scannedItems, setScannedItems] = useState([]);
  const [scannedSupplier, setScannedSupplier] = useState(null);
  const [scannedPhoto, setScannedPhoto] = useState(null);
  const [addedCount, setAddedCount] = useState(0);
  const [stockFilter, setStockFilter] = useState(null); // drill-down from Home: 'low' | 'expiring' | null
  const [purchases, setPurchases] = useState([]);
  const [cart, setCart] = useState([]);
  const [rxWarning, setRxWarning] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [companyProfile, setCompanyProfile] = useState({ name: MULTI_SHOP ? '' : 'மணி பார்மசி', tagline: MULTI_SHOP ? '' : 'உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு', gstin: '', address: '', phone: '', logo: null });
  const [customerName, setCustomerName] = useState('');
  const [customerAge, setCustomerAge] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [printMode, setPrintMode] = useState('bluetooth');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [lastBill, setLastBill] = useState(null);
  const [showCoach, setShowCoach] = useState(true);
  const [showA4Print, setShowA4Print] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const [manualSales, setManualSales] = useState([]);
  const [catalogueProduct, setCatalogueProduct] = useState(null);
  const [orders, setOrders] = useState([]);
  const [reorderList, setReorderList] = useState([]);
  const [writeOffs, setWriteOffs] = useState([]);

  // ---- auth ----
  // Opened from a password-reset email: ask for a new password first.
  const [recovering, setRecovering] = useState(OPENED_FROM_RECOVERY_LINK);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(newSession);
      if (!newSession) setRole(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Browser tab title follows the shop's own name in multi-shop mode.
  useEffect(() => {
    if (MULTI_SHOP) document.title = companyProfile.name || 'Pharmacy Billing';
  }, [companyProfile.name]);

  // ---- multi-shop: does this login have a shop yet? ----
  useEffect(() => {
    if (!MULTI_SHOP || !session) return;
    let cancelled = false;
    setShopState(undefined);
    supabase.from(tbl('shops')).select('*').maybeSingle().then(({ data, error }) => {
      if (cancelled) return;
      if (error) { console.error(error); setDataError(error.message); setShopState(null); return; }
      setShopState(data || null);
      if (data) setCompanyProfile(rowToCompanyProfile(data));
    });
    return () => { cancelled = true; };
  }, [session, shopReload]);

  // ---- initial data fetch, once logged in ----
  useEffect(() => {
    if (!session) return;
    if (MULTI_SHOP && !shopState) return;
    let cancelled = false;
    (async () => {
      setDataLoading(true);
      setDataError('');
      const [stockRes, billsRes, purchasesRes, expensesRes, manualSalesRes, ordersRes, reorderRes, doctorsRes, customersRes, suppliersRes, profileRes, writeOffsRes] = await Promise.all([
        supabase.from(tbl('stock')).select('*').order('id'),
        supabase.from(tbl('bills')).select('*').order('created_at', { ascending: false }),
        supabase.from(tbl('purchases')).select('*').order('created_at', { ascending: false }),
        supabase.from(tbl('expenses')).select('*').order('id'),
        supabase.from(tbl('manual_sales')).select('*').order('created_at', { ascending: false }),
        supabase.from(tbl('orders')).select('*').order('created_at', { ascending: false }),
        supabase.from(tbl('reorder_list')).select('*'),
        supabase.from(tbl('doctors')).select('*').order('id'),
        supabase.from(tbl('customers')).select('*').order('id'),
        supabase.from(tbl('suppliers')).select('*').order('id'),
        MULTI_SHOP
          ? supabase.from(tbl('shops')).select('*').maybeSingle()
          : supabase.from(tbl('company_profile')).select('*').eq('id', 1).maybeSingle(),
        supabase.from(tbl('write_offs')).select('*').order('created_at', { ascending: false }),
      ]);
      if (cancelled) return;
      const firstError = [stockRes, billsRes, purchasesRes, expensesRes, manualSalesRes, ordersRes, reorderRes, doctorsRes, customersRes, suppliersRes, profileRes, writeOffsRes].find(r => r.error);
      if (firstError) {
        console.error(firstError.error);
        setDataError(firstError.error.message);
        setDataLoading(false);
        return;
      }
      setStock(stockRes.data || []);
      setBills((billsRes.data || []).map(rowToBill));
      setPurchases((purchasesRes.data || []).map(rowToPurchase));
      setExpenses(expensesRes.data || []);
      setManualSales((manualSalesRes.data || []).map(rowToManualSale));
      setOrders((ordersRes.data || []).map(rowToOrder));
      setReorderList((reorderRes.data || []).map(rowToReorder));
      const loadedDoctors = (doctorsRes.data || []).map(rowToDoctor);
      setDoctors(loadedDoctors);
      const walkIn = loadedDoctors.find(d => d.name === 'Walk-in Customer');
      setSelectedDoctor(walkIn ? walkIn.name : (loadedDoctors[0]?.name || ''));
      setCustomers((customersRes.data || []).map(rowToCustomer));
      setSuppliers((suppliersRes.data || []).map(rowToSupplier));
      if (profileRes.data) setCompanyProfile(rowToCompanyProfile(profileRes.data));
      setWriteOffs((writeOffsRes.data || []).map(rowToWriteOff));
      setDataLoading(false);
    })();
    return () => { cancelled = true; };
  }, [session, MULTI_SHOP ? shopState?.id : null]);

  // Postgres rejects '' for a date column, so blank dates are saved as null.
  const fixDates = (row) => {
    const out = { ...row };
    ['expiry', 'reminder_date', 'purchase_date'].forEach(k => { if (k in out && !out[k]) out[k] = null; });
    return out;
  };

  const simulateScan = (photoDataUrl) => {
    setScannedPhoto(photoDataUrl || null);
    setScanState('scanning');
    setTimeout(() => {
      setScannedItems([
        { name: 'Fenlong MR Roll-On', mfr: 'SKN', batch: 'FRN276', hsn: '30049021', pack: '50ML', qty: 5, mrp: 89.06, rate: 67.86, gst: 5, expiry: '2027-04-01', schedule: 'None', rack: 'A3', confidence: 97 },
        { name: 'Eldervit-12 Inj', mfr: 'TORR', batch: 'IEW-1583', hsn: '30049099', pack: '1S', qty: 6, mrp: 30.00, rate: 22.75, gst: 5, expiry: '2027-02-01', schedule: 'H', rack: 'C1', confidence: 94 },
        { name: 'Digene Tablet (15s)', mfr: 'IND', batch: 'DGN0344', hsn: '30049099', pack: '15S', qty: 150, mrp: 22.0, rate: 17.5, gst: 5, expiry: '2026-10-15', schedule: 'None', rack: 'A2', confidence: 99 },
      ]);
      setScannedSupplier({ name: 'AGS PHARMACEUTICALS PVT LTD', gstin: '33AAGCA1234B1ZP', address: 'Tirupattur, Tamil Nadu', invoiceNo: 'INV-2607-0512', invoiceDate: new Date().toLocaleDateString('ta-IN') });
      setScanState('review');
    }, 1700);
  };

  const confirmScannedStock = async () => {
    const rowsToInsert = scannedItems.map(({ confidence, ...rest }) => rest);
    const { data: insertedStock, error: stockErr } = await supabase.from(tbl('stock')).insert(rowsToInsert).select();
    if (stockErr) { console.error(stockErr); alert('Stock சேர்க்க முடியவில்லை: ' + stockErr.message); return; }
    setStock(prev => [...prev, ...insertedStock]);

    const purchaseTotal = scannedItems.reduce((s, it) => s + it.rate * it.qty, 0);
    const purchaseRow = {
      id: 'PUR' + (200 + purchases.length + 1),
      supplier: scannedSupplier,
      items: scannedItems.map(it => ({ name: it.name, qty: it.qty, rate: it.rate })),
      total: purchaseTotal,
      purchase_date: new Date().toLocaleDateString('ta-IN'),
    };
    const { data: insertedPurchase, error: purchaseErr } = await supabase.from(tbl('purchases')).insert(purchaseRow).select().single();
    if (purchaseErr) console.error(purchaseErr);
    else setPurchases(prev => [rowToPurchase(insertedPurchase), ...prev]);

    setAddedCount(scannedItems.length);
    setScanState('idle');
    setScannedItems([]);
    setScannedSupplier(null);
    setScreen('added');
  };

  // Manual Purchase Entry — each line either restocks an existing product
  // (matchedId set) or introduces a brand-new one (matchedId null).
  const confirmManualPurchase = async (supplier, lineItems) => {
    const updates = [];
    const newRows = [];
    for (const line of lineItems) {
      if (line.matchedId) {
        const current = stock.find(s => s.id === line.matchedId);
        const newQty = (current?.qty || 0) + line.qty;
        updates.push({ id: line.matchedId, fields: { qty: newQty, rate: line.rate, batch: line.batch || current?.batch, expiry: line.expiry || current?.expiry } });
      } else {
        newRows.push({
          name: line.name, category: line.category || 'Other', composition: line.composition || '',
          mfr: line.mfr || '', batch: line.batch || '', hsn: line.hsn || '', pack: line.pack || '',
          qty: line.qty, mrp: line.mrp, rate: line.rate, gst: line.gst || 5,
          expiry: line.expiry || null, schedule: line.schedule || 'None', rack: line.rack || '', catalogue: false,
        });
      }
    }

    await Promise.all(updates.map(u => supabase.from(tbl('stock')).update(fixDates(u.fields)).eq('id', u.id)));
    setStock(prev => prev.map(s => {
      const u = updates.find(x => x.id === s.id);
      return u ? { ...s, ...u.fields } : s;
    }));

    if (newRows.length > 0) {
      const { data: insertedStock, error: stockErr } = await supabase.from(tbl('stock')).insert(newRows).select();
      if (stockErr) { console.error(stockErr); alert('புது Products சேர்க்க முடியவில்லை: ' + stockErr.message); return; }
      setStock(prev => [...prev, ...insertedStock]);
    }

    const purchaseTotal = lineItems.reduce((s, it) => s + it.rate * it.qty, 0);
    const purchaseRow = {
      id: 'PUR' + (200 + purchases.length + 1),
      supplier,
      items: lineItems.map(it => ({ name: it.name, qty: it.qty, rate: it.rate })),
      total: purchaseTotal,
      purchase_date: new Date().toLocaleDateString('ta-IN'),
    };
    const { data: insertedPurchase, error: purchaseErr } = await supabase.from(tbl('purchases')).insert(purchaseRow).select().single();
    if (purchaseErr) { console.error(purchaseErr); alert('Purchase Save ஆகவில்லை: ' + purchaseErr.message); return; }
    setPurchases(prev => [rowToPurchase(insertedPurchase), ...prev]);

    setAddedCount(lineItems.length);
    setScreen('added');
  };

  const addToCart = (item) => {
    const existing = cart.find(c => c.id === item.id);
    if (existing) { setCart(cart.map(c => c.id === item.id ? { ...c, saleQty: c.saleQty + (item.saleQty || 1) } : c)); return; }
    if ((item.schedule === 'H' || item.schedule === 'H1' || item.schedule === 'X') && !item.rxConfirmed) {
      setRxWarning(item);
      return;
    }
    setCart([...cart, { ...item, saleQty: item.saleQty || 1 }]);
  };
  const confirmRxAndAdd = (rxData) => {
    setCart([...cart, { ...rxWarning, saleQty: 1, rxConfirmed: true, rxPhoto: rxData.photo, rxNumber: rxData.number }]);
    setRxWarning(null);
  };
  const updateCartQty = (id, delta) => setCart(cart.map(c => c.id === id ? { ...c, saleQty: Math.max(1, c.saleQty + delta) } : c));
  const removeFromCart = (id) => setCart(cart.filter(c => c.id !== id));
  const cartTotal = cart.reduce((s, c) => s + c.mrp * c.saleQty, 0);

  // Bill numbers: shop prefix + running number. Uses the highest number so far,
  // so a deleted bill never makes the next number repeat an existing one.
  const nextBillId = () => {
    const prefix = MULTI_SHOP ? (companyProfile.billPrefix || 'B') : 'MP';
    const used = bills.map(b => String(b.id)).filter(id => id.startsWith(prefix)).map(id => parseInt(id.slice(prefix.length), 10)).filter(n => !isNaN(n));
    // Numbers start at 001 (MP001, MP002 ... MP999, MP1000).
    return prefix + String(Math.max(0, ...used) + 1).padStart(3, '0');
  };

  const finalizeBill = async () => {
    const billRow = {
      id: nextBillId(),
      bill_date: new Date().toLocaleDateString('ta-IN'),
      bill_time: new Date().toLocaleTimeString('ta-IN', { hour: '2-digit', minute: '2-digit' }),
      doctor: selectedDoctor,
      customer_name: customerName.trim(),
      customer_age: customerAge.trim(),
      customer_phone: customerPhone.trim() || null,
      items: cart,
      total: cartTotal,
    };
    const { data: insertedBill, error: billErr } = await supabase.from(tbl('bills')).insert(billRow).select().single();
    if (billErr) { console.error(billErr); alert('Bill Save ஆகவில்லை: ' + billErr.message); return; }

    await Promise.all(cart.map(c => {
      const current = stock.find(s => s.id === c.id);
      const newQty = current ? current.qty - c.saleQty : 0;
      return supabase.from(tbl('stock')).update({ qty: newQty }).eq('id', c.id);
    }));

    const bill = rowToBill(insertedBill);
    setBills(prev => [bill, ...prev]);
    setLastBill(bill);
    setStock(prev => prev.map(s => { const sold = cart.find(c => c.id === s.id); return sold ? { ...s, qty: s.qty - sold.saleQty } : s; }));
    setCart([]);
    // A new customer with a phone number is saved, so next time typing the number or name finds them.
    const phone = customerPhone.trim();
    if (phone && customerName.trim() && !customers.some(c => (c.phone || '') === phone)) {
      addCustomer({ name: customerName.trim(), age: customerAge.trim(), phone });
    }
    setCustomerName('');
    setCustomerAge('');
    setCustomerPhone('');
    setShowPrintPreview(true);
  };

  const addExpense = async (exp) => {
    const { data, error } = await supabase.from(tbl('expenses')).insert(exp).select().single();
    if (error) { console.error(error); alert('Expense சேர்க்க முடியவில்லை: ' + error.message); return; }
    setExpenses(prev => [...prev, data]);
  };
  const removeExpense = async (id) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    const { error } = await supabase.from(tbl('expenses')).delete().eq('id', id);
    if (error) console.error(error);
  };

  const addManualSale = async (entry) => {
    const { data, error } = await supabase.from(tbl('manual_sales')).insert(manualSaleToRow(entry)).select().single();
    if (error) { console.error(error); alert('Sales Entry Save ஆகவில்லை: ' + error.message); return; }
    setManualSales(prev => [rowToManualSale(data), ...prev]);
  };
  const removeManualSale = async (id) => {
    setManualSales(prev => prev.filter(m => m.id !== id));
    const { error } = await supabase.from(tbl('manual_sales')).delete().eq('id', id);
    if (error) console.error(error);
  };

  const toggleCatalogue = async (id) => {
    const target = stock.find(s => s.id === id);
    if (!target) return;
    const newVal = !target.catalogue;
    setStock(prev => prev.map(s => s.id === id ? { ...s, catalogue: newVal } : s));
    const { error } = await supabase.from(tbl('stock')).update({ catalogue: newVal }).eq('id', id);
    if (error) { console.error(error); setStock(prev => prev.map(s => s.id === id ? { ...s, catalogue: !newVal } : s)); }
  };

  const addToReorder = async (item) => {
    if (reorderList.find(r => r.productId === item.id)) return;
    const entry = { productId: item.id, name: item.name, currentQty: item.qty, orderQty: item.qty || 1, supplier: '', reminderDate: '' };
    setReorderList(prev => [...prev, entry]);
    const { error } = await supabase.from(tbl('reorder_list')).insert(fixDates(reorderToRow(entry)));
    if (error) console.error(error);
  };
  const removeFromReorder = async (productId) => {
    setReorderList(prev => prev.filter(r => r.productId !== productId));
    const { error } = await supabase.from(tbl('reorder_list')).delete().eq('product_id', productId);
    if (error) console.error(error);
  };
  const updateReorder = async (productId, patch) => {
    setReorderList(prev => prev.map(r => r.productId === productId ? { ...r, ...patch } : r));
    const { error } = await supabase.from(tbl('reorder_list')).update(fixDates(reorderToRow(patch))).eq('product_id', productId);
    if (error) console.error(error);
  };

  const markOrderFulfilled = async (id) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status: 'fulfilled' } : o));
    const { error } = await supabase.from(tbl('orders')).update({ status: 'fulfilled' }).eq('id', id);
    if (error) console.error(error);
  };
  const placeOrder = async (orderData) => {
    const nums = orders.map(o => parseInt(String(o.id).replace(/^ORD/, ''), 10)).filter(n => !isNaN(n));
    const row = orderToRow({ ...orderData, id: 'ORD' + (Math.max(500, ...nums) + 1) });
    const { data, error } = await supabase.from(tbl('orders')).insert(row).select().single();
    if (error) { console.error(error); alert('Order Save ஆகவில்லை: ' + error.message); return; }
    setOrders(prev => [rowToOrder(data), ...prev]);
  };

  const addDoctor = async (doc) => {
    const { data, error } = await supabase.from(tbl('doctors')).insert(doctorToRow(doc)).select().single();
    if (error) { console.error(error); alert('Doctor சேர்க்க முடியவில்லை: ' + error.message); return null; }
    const added = rowToDoctor(data);
    setDoctors(prev => [...prev, added]);
    return added;
  };

  const addCustomer = async (cust) => {
    const { data, error } = await supabase.from(tbl('customers')).insert(customerToRow(cust)).select().single();
    if (error) { console.error(error); alert('Customer சேர்க்க முடியவில்லை: ' + error.message); return null; }
    const added = rowToCustomer(data);
    setCustomers(prev => [...prev, added]);
    return added;
  };

  const addSupplier = async (sup) => {
    const { data, error } = await supabase.from(tbl('suppliers')).insert(supplierToRow(sup)).select().single();
    if (error) { console.error(error); alert('Supplier சேர்க்க முடியவில்லை: ' + error.message); return null; }
    setSuppliers(prev => [...prev, rowToSupplier(data)]);
  };

  const updateCompanyProfile = async (profile) => {
    profile = { ...companyProfile, ...profile };
    setCompanyProfile(profile);
    const { error } = MULTI_SHOP
      ? await supabase.from(tbl('shops')).update(companyProfileToRow(profile, true)).eq('id', companyProfile.id)
      : await supabase.from(tbl('company_profile')).upsert({ id: 1, ...companyProfileToRow(profile) });
    if (error) { console.error(error); alert('Profile Save ஆகவில்லை: ' + error.message); }
  };

  const addProduct = async (product) => {
    const { data, error } = await supabase.from(tbl('stock')).insert(fixDates(product)).select().single();
    if (error) { console.error(error); alert('Product சேர்க்க முடியவில்லை: ' + error.message); return null; }
    setStock(prev => [...prev, data]);
    return data;
  };

  const updateStockQty = async (id, newQty) => {
    setStock(prev => prev.map(s => s.id === id ? { ...s, qty: newQty } : s));
    const { error } = await supabase.from(tbl('stock')).update({ qty: newQty }).eq('id', id);
    if (error) console.error(error);
  };

  const updateProduct = async (id, fields) => {
    fields = fixDates(fields);
    setStock(prev => prev.map(s => s.id === id ? { ...s, ...fields } : s));
    const { error } = await supabase.from(tbl('stock')).update(fields).eq('id', id);
    if (error) { console.error(error); alert('Product Update ஆகவில்லை: ' + error.message); }
  };

  // Expired/Damaged/Sample stock — deducts real inventory and records
  // the purchase-cost and lost-sales-value of the write-off for later
  // monthly loss reporting.
  const submitWriteOff = async (product, qty, reason, purchaseDate, note) => {
    const newQty = Math.max(0, product.qty - qty);
    setStock(prev => prev.map(s => s.id === product.id ? { ...s, qty: newQty } : s));
    const { error: stockErr } = await supabase.from(tbl('stock')).update({ qty: newQty }).eq('id', product.id);
    if (stockErr) { console.error(stockErr); alert('Stock Update ஆகவில்லை: ' + stockErr.message); return; }

    const entry = {
      productId: product.id, productName: product.name, qty, reason,
      purchaseDate: purchaseDate || '', note,
      purchaseValue: qty * product.rate, salesValueLost: qty * product.mrp,
    };
    const { data, error } = await supabase.from(tbl('write_offs')).insert(writeOffToRow(entry)).select().single();
    if (error) { console.error(error); alert('Write-off Save ஆகவில்லை: ' + error.message); return; }
    setWriteOffs(prev => [rowToWriteOff(data), ...prev]);
  };

  const updateProductImage = async (id, imageDataUrl) => {
    setStock(prev => prev.map(s => s.id === id ? { ...s, image: imageDataUrl } : s));
    const { error } = await supabase.from(tbl('stock')).update({ image: imageDataUrl }).eq('id', id);
    if (error) console.error(error);
  };

  const importExcelProducts = async (rows) => {
    const { data, error } = await supabase.from(tbl('stock')).insert(rows.map(fixDates)).select();
    if (error) { console.error(error); alert('Excel Import முடியவில்லை: ' + error.message); return; }
    setStock(prev => [...prev, ...data]);
  };

  // Editing/deleting a finalized bill restores the previously-sold quantity back
  // to stock before applying the new quantity, keeping inventory correct.
  const updateBillItemQty = async (billId, itemIdx, newQty) => {
    const bill = bills.find(b => b.id === billId);
    if (!bill) return;
    const oldItem = bill.items[itemIdx];
    const qtyDelta = oldItem.saleQty - Math.max(0, newQty);
    const newItems = bill.items
      .map((it, i) => i === itemIdx ? { ...it, saleQty: newQty } : it)
      .filter(it => it.saleQty > 0);
    const newTotal = newItems.reduce((s, it) => s + it.mrp * it.saleQty, 0);

    setBills(prev => prev.map(b => b.id === billId ? { ...b, items: newItems, total: newTotal } : b));
    if (qtyDelta !== 0) {
      const stockItem = stock.find(s => s.id === oldItem.id);
      if (stockItem) {
        const restoredQty = stockItem.qty + qtyDelta;
        setStock(prev => prev.map(s => s.id === oldItem.id ? { ...s, qty: restoredQty } : s));
        await supabase.from(tbl('stock')).update({ qty: restoredQty }).eq('id', oldItem.id);
      }
    }
    const { error } = await supabase.from(tbl('bills')).update({ items: newItems, total: newTotal }).eq('id', billId);
    if (error) console.error(error);
  };

  const deleteBill = async (billId) => {
    const bill = bills.find(b => b.id === billId);
    if (!bill) return;
    setBills(prev => prev.filter(b => b.id !== billId));
    await Promise.all(bill.items.map(it => {
      const stockItem = stock.find(s => s.id === it.id);
      if (!stockItem) return null;
      const restoredQty = stockItem.qty + it.saleQty;
      setStock(prev => prev.map(s => s.id === it.id ? { ...s, qty: restoredQty } : s));
      return supabase.from(tbl('stock')).update({ qty: restoredQty }).eq('id', it.id);
    }));
    const { error } = await supabase.from(tbl('bills')).delete().eq('id', billId);
    if (error) console.error(error);
  };

  const handleSignOut = () => { supabase.auth.signOut(); setRole(null); };

  if (session === undefined) return <SplashScreen text="ஏற்றுகிறது..." />;
  if (!session) return <LoginScreen />;
  if (recovering) return <NewPasswordScreen onDone={() => setRecovering(false)} />;
  if (MULTI_SHOP && dataError && !shopState) return <SplashScreen text={`Error: ${dataError}`} isError />;
  if (MULTI_SHOP && shopState === undefined && !dataError) return <SplashScreen text="கடை விவரம் ஏற்றுகிறது..." />;
  if (MULTI_SHOP && shopState === null && !dataError) return <ShopSetupWizard onDone={() => setShopReload(n => n + 1)} onSignOut={handleSignOut} />;
  if (!role) return <PinGateScreen onUnlock={setRole} shopName={MULTI_SHOP ? companyProfile.name : null} onSignOut={handleSignOut} />;
  if (dataLoading) return <SplashScreen text="Data ஏற்றுகிறது..." />;
  if (dataError) return <SplashScreen text={`Error: ${dataError}`} isError />;

  return (
    <ShopContext.Provider value={companyProfile}>
    <div style={{ minHeight: '100vh', background: C.cream, fontFamily: "'Poppins', system-ui, sans-serif", color: C.ink }}>
      {/* Compositions already saved, offered while typing a composition anywhere */}
      <datalist id="composition-list">
        {[...new Set(stock.map(s => (s.composition || '').trim()).filter(Boolean))].sort().map(c => <option key={c} value={c} />)}
      </datalist>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&display=swap');
        * { box-sizing: border-box; }
        button { font-family: inherit; transition: transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease; }
        button:not(:disabled):hover { filter: brightness(1.06); }
        button:not(:disabled):active { transform: scale(0.96); }
        a { transition: filter 0.12s ease, transform 0.12s ease; }
        a:hover { filter: brightness(1.06); }
        a:active { transform: scale(0.97); }
      `}</style>

      {screen === 'home' && (
        <HomeScreen stock={stock} bills={bills} setScreen={setScreen} showCoach={showCoach} setShowCoach={setShowCoach} onSignOut={handleSignOut} companyProfile={companyProfile} role={role}
          onOpenStock={(filter) => { setStockFilter(filter); setScreen('stock'); }} />
      )}
      {screen === 'profile' && <CompanyProfileScreen profile={companyProfile} onSave={updateCompanyProfile} onBack={() => setScreen('home')} />}
      {screen === 'purchase' && (
        <PurchaseScreen scanState={scanState} scannedItems={scannedItems} scannedSupplier={scannedSupplier} scannedPhoto={scannedPhoto} onScan={simulateScan} onConfirm={confirmScannedStock}
          stock={stock} suppliers={suppliers} onSubmitManualPurchase={confirmManualPurchase}
          onBack={() => { setScreen('home'); setScanState('idle'); setScannedItems([]); setScannedSupplier(null); setScannedPhoto(null); }} />
      )}
      {screen === 'added' && <AddedSuccessScreen count={addedCount} onDone={() => setScreen('home')} />}
      {screen === 'billing' && (
        <BillingScreen stock={stock} cart={cart} addToCart={addToCart} updateCartQty={updateCartQty} removeFromCart={removeFromCart}
          doctors={doctors} onAddDoctor={addDoctor} selectedDoctor={selectedDoctor} setSelectedDoctor={setSelectedDoctor}
          customers={customers} onAddCustomer={addCustomer}
          customerName={customerName} setCustomerName={setCustomerName}
          customerAge={customerAge} setCustomerAge={setCustomerAge} customerPhone={customerPhone} setCustomerPhone={setCustomerPhone} cartTotal={cartTotal}
          finalizeBill={finalizeBill} onBack={() => setScreen('home')}
          rxWarning={rxWarning} setRxWarning={setRxWarning} confirmRxAndAdd={confirmRxAndAdd}
          onOpenPrescriptionBill={() => setScreen('prescription-bill')} onAddProduct={addProduct} />
      )}
      {screen === 'prescription-bill' && (
        <PrescriptionBillScreen stock={stock} onBack={() => setScreen('billing')}
          onAddAllToCart={(items) => { items.forEach(it => addToCart(it)); setScreen('billing'); }} />
      )}
      {screen === 'stock' && <StockScreen stock={stock} bills={bills} initialFilter={stockFilter} onBack={() => { setStockFilter(null); setScreen('home'); }} reorderList={reorderList} addToReorder={addToReorder} removeFromReorder={removeFromReorder} updateReorder={updateReorder}
        suppliers={suppliers} onAddSupplier={addSupplier} customers={customers} onAddCustomer={addCustomer}
        onAddProduct={addProduct} onUpdateStockQty={updateStockQty} onUpdateProduct={updateProduct} onImportExcel={importExcelProducts}
        onSubmitWriteOff={submitWriteOff} onOpenWriteOffs={() => setScreen('writeoffs')} />}
      {screen === 'writeoffs' && <WriteOffListScreen writeOffs={writeOffs} onBack={() => setScreen('stock')} />}
      {screen === 'catalogue' && <CatalogueScreen stock={stock} onToggleCatalogue={toggleCatalogue} onUpdateImage={updateProductImage} onBack={() => setScreen('home')} onOpenProduct={(p) => { setCatalogueProduct(p); setScreen('product-detail'); }} />}
      {screen === 'product-detail' && catalogueProduct && (
        <ProductDetailScreen product={catalogueProduct} onBack={() => setScreen('catalogue')} onPlaceOrder={placeOrder} />
      )}
      {screen === 'orders' && <OrdersScreen orders={orders} onMarkFulfilled={markOrderFulfilled} onBack={() => setScreen('home')} />}
      {screen === 'reports-center' && (role === 'admin' ? (
        <ReportsCenter bills={bills} purchases={purchases} stock={stock} customers={customers} manualSales={manualSales} companyProfile={companyProfile} onBack={() => setScreen('reports')} />
      ) : null)}
      {screen === 'reports' && (role === 'admin' ? (
        <ReportsScreen bills={bills} stock={stock} expenses={expenses} onAddExpense={addExpense} onRemoveExpense={removeExpense} manualSales={manualSales} addManualSale={addManualSale} removeManualSale={removeManualSale} onBack={() => setScreen('home')} onOpenA4={() => setShowA4Print(true)} onOpenReports={() => setScreen('reports-center')} deleteBill={deleteBill} updateBillItemQty={updateBillItemQty} purchases={purchases} companyProfile={companyProfile} />
      ) : (
        <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, textAlign: 'center' }}>
          <Icon name="alert" size={36} color={C.coral} />
          <div style={{ fontSize: 15, fontWeight: 700, marginTop: 14, marginBottom: 6 }}>Access இல்லை</div>
          <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 22 }}>Reports Admin மட்டும் பார்க்க முடியும்</div>
          <button onClick={() => setScreen('home')} style={{ background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: '12px 28px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>முகப்புக்கு செல்</button>
        </div>
      ))}

      {showPrintPreview && lastBill && (
        <PrintPreviewModal bill={lastBill} printMode={printMode} setPrintMode={setPrintMode} onClose={() => { setShowPrintPreview(false); setScreen('home'); }} companyProfile={companyProfile} />
      )}
      {showA4Print && <A4PrintModal bills={bills} stock={stock} purchases={purchases} onClose={() => setShowA4Print(false)} companyProfile={companyProfile} />}
    </div>
    </ShopContext.Provider>
  );
}

function SplashScreen({ text, isError }) {
  return (
    <div style={{ minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, fontFamily: "'Poppins', system-ui, sans-serif" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      {!isError && <div style={{ width: 40, height: 40, borderRadius: '50%', border: `4px solid ${C.lavender}`, borderTopColor: C.blue, animation: 'spin 0.8s linear infinite' }} />}
      <div style={{ fontSize: 13.5, color: isError ? C.coral : C.grey, fontWeight: 600, maxWidth: 320, textAlign: 'center', padding: '0 20px' }}>{text}</div>
    </div>
  );
}

// ============ PIN GATE — Admin (full access) vs Pharmacist (no Reports) ============
// Both modes check the PIN on the server, where it is stored only as a hash
// (5 wrong tries lock the screen for 15 minutes). No PIN is kept in this code.
function PinGateScreen({ onUnlock, shopName, onSignOut }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [needsFirstPins, setNeedsFirstPins] = useState(false);

  const fail = (msg) => { setError(msg); setTimeout(() => setPin(''), 400); };

  const checkPin = async (value) => {
    setChecking(true);
    const { data, error: rpcErr } = await supabase.rpc(MULTI_SHOP ? tbl('verify_pin') : 'mani_verify_pin', { p_pin: value });
    setChecking(false);
    if (rpcErr) { console.error(rpcErr); fail('Server-ஐ அணுக முடியவில்லை — Internet பார்த்து மீண்டும் முயற்சி பண்ணுங்க'); return; }
    if (data === 'admin' || data === 'pharmacist') onUnlock(data);
    else if (data === 'unset') { setPin(''); setNeedsFirstPins(true); }
    else if (data === 'locked') fail('பல தவறான PIN — 15 நிமிடம் கழித்து முயற்சி பண்ணுங்க');
    else fail('தவறான PIN — மீண்டும் முயற்சி பண்ணுங்க');
  };

  const handleDigit = (d) => {
    if (pin.length >= 4 || checking) return;
    const next = pin + d;
    setError('');
    setPin(next);
    if (next.length === 4) checkPin(next);
  };
  const handleBackspace = () => { setError(''); setPin(pin.slice(0, -1)); };

  if (needsFirstPins) return <FirstPinSetup onDone={() => setNeedsFirstPins(false)} />;

  return (
    <div style={{ minHeight: '100vh', background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Poppins', system-ui, sans-serif" }}>
      <style>{`
        button { transition: transform 0.12s ease, filter 0.12s ease; }
        button:not(:disabled):hover { filter: brightness(1.06); }
        button:not(:disabled):active { transform: scale(0.96); }
      `}</style>
      <div style={{ width: '100%', maxWidth: 340, background: C.white, borderRadius: 24, padding: '32px 28px', boxShadow: '0 20px 60px rgba(0,0,0,0.35)', textAlign: 'center' }}>
        {shopName && <div style={{ fontSize: 12.5, fontWeight: 700, color: C.indigo, marginBottom: 6 }}>{shopName}</div>}
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 18, fontWeight: 700, color: C.ink, marginBottom: 4 }}>PIN Enter பண்ணுங்க</div>
        <div style={{ color: C.grey, fontSize: 12, marginBottom: 20 }}>Admin அல்லது Pharmacist PIN Type பண்ணுங்க</div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 16 }}>
          {[0, 1, 2, 3].map(i => (
            <div key={i} style={{ width: 16, height: 16, borderRadius: '50%', border: `2px solid ${C.indigo}`, background: pin.length > i ? C.indigo : 'transparent' }} />
          ))}
        </div>

        {error && <div style={{ background: '#FDEDEA', color: C.coral, fontSize: 12, fontWeight: 600, borderRadius: 10, padding: '9px 12px', marginBottom: 16 }}>{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
            <button key={d} onClick={() => handleDigit(d)} style={{ padding: '16px 0', borderRadius: 14, border: `1.5px solid #EEF0F4`, background: C.cream, fontSize: 18, fontWeight: 700, color: C.ink, cursor: 'pointer' }}>{d}</button>
          ))}
          <div />
          <button onClick={() => handleDigit('0')} style={{ padding: '16px 0', borderRadius: 14, border: `1.5px solid #EEF0F4`, background: C.cream, fontSize: 18, fontWeight: 700, color: C.ink, cursor: 'pointer' }}>0</button>
          <button onClick={handleBackspace} style={{ padding: '16px 0', borderRadius: 14, border: 'none', background: 'none', fontSize: 15, fontWeight: 700, color: C.grey, cursor: 'pointer' }}>⌫</button>
        </div>
        {MULTI_SHOP && onSignOut && (
          <button onClick={onSignOut} style={{ marginTop: 18, background: 'none', border: 'none', color: C.grey, fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>வேறு Account-ல் Sign In</button>
        )}
      </div>
    </div>
  );
}

// First time only (single-shop): no PINs are saved on the server yet, so the
// owner chooses the Admin and Pharmacist PINs. After this, the normal PIN screen shows.
function FirstPinSetup({ onDone }) {
  const [adminPin, setAdminPin] = useState('');
  const [pharmPin, setPharmPin] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const digits = (v) => v.replace(/[^0-9]/g, '').slice(0, 4);
  const ready = adminPin.length === 4 && pharmPin.length === 4 && adminPin !== pharmPin;
  const save = async () => {
    setSaving(true); setMsg('');
    const { data, error } = await supabase.rpc('mani_set_first_pins', { p_admin_pin: adminPin, p_pharmacist_pin: pharmPin });
    setSaving(false);
    if (error) { console.error(error); setMsg('Server-ஐ அணுக முடியவில்லை — Internet பார்த்து மீண்டும் முயற்சி பண்ணுங்க'); return; }
    if (data) onDone();
    else setMsg('Save ஆகவில்லை — PIN-கள் ஏற்கனவே அமைக்கப்பட்டிருக்கலாம். பின்னால போய் PIN போடுங்க.');
  };
  return (
    <div style={{ minHeight: '100vh', background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Poppins', system-ui, sans-serif" }}>
      <div style={{ width: '100%', maxWidth: 340, background: C.white, borderRadius: 24, padding: '28px 24px', boxShadow: '0 20px 60px rgba(0,0,0,0.35)' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 18, fontWeight: 700, color: C.ink, marginBottom: 4, textAlign: 'center' }}>புது PIN அமையுங்க</div>
        <div style={{ color: C.grey, fontSize: 12, marginBottom: 18, textAlign: 'center' }}>முதல் தடவை மட்டும். பழைய PIN இனி வேலை செய்யாது.</div>
        <FieldInput numeric label="Admin PIN (4 எண்)" value={adminPin} onChange={v => setAdminPin(digits(v))} placeholder="••••" />
        <FieldInput numeric label="Pharmacist PIN (4 எண்)" value={pharmPin} onChange={v => setPharmPin(digits(v))} placeholder="••••" />
        {adminPin.length === 4 && adminPin === pharmPin && <div style={{ fontSize: 11.5, color: C.coral, marginBottom: 8 }}>இரண்டு PIN-உம் வேற வேறயா இருக்கணும்</div>}
        {msg && <div style={{ fontSize: 11.5, color: C.coral, marginBottom: 8 }}>{msg}</div>}
        <button type="button" disabled={!ready || saving} onClick={save} style={{ width: '100%', background: ready ? C.indigo : '#C3C8D6', color: C.white, border: 'none', borderRadius: 12, padding: 12, fontSize: 13.5, fontWeight: 700, cursor: ready ? 'pointer' : 'default' }}>{saving ? 'Save ஆகுது...' : 'PIN Save'}</button>
      </div>
    </div>
  );
}

// ============ SHARED: TOP BAR ============
function TopBar({ title, onBack, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px', background: C.white, borderBottom: `1px solid #EEF0F4` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {onBack && (
          <button onClick={onBack} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="back" size={17} color={C.indigo} />
          </button>
        )}
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 19, fontWeight: 700, color: C.ink }}>{title}</div>
      </div>
      {right}
    </div>
  );
}

// ============ HOME ============
function HomeScreen({ stock, bills, setScreen, showCoach, setShowCoach, onSignOut, companyProfile, onOpenStock, role }) {
  const soldLast30 = computeSoldLast30Days(bills);
  const lowStock = stock.filter(s => s.qty < (soldLast30[s.id] || 0)).length;
  const expiring = stock.filter(s => (new Date(s.expiry) - new Date()) / 86400000 < EXPIRY_WARNING_DAYS).length;
  const today = istToday();
  const todaySales = bills.filter(b => recordIstDay(b) === today).reduce((s, b) => s + b.total, 0);
  const isAdmin = role === 'admin';

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, padding: '28px 20px 60px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'rgba(66,133,241,0.18)' }} />
        <div style={{ position: 'absolute', bottom: -50, left: -20, width: 100, height: 100, borderRadius: '50%', background: 'rgba(240,166,35,0.14)' }} />
        <div style={{ position: 'absolute', top: 40, right: 60, width: 8, height: 8, borderRadius: '50%', background: 'rgba(240,166,35,0.6)' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <button onClick={() => setScreen('profile')} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: companyProfile.logo ? 'transparent' : `linear-gradient(135deg, ${C.gold}, ${C.orange})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, color: C.indigoDeep, boxShadow: '0 4px 12px rgba(240,166,35,0.4)', overflow: 'hidden' }}>
              {companyProfile.logo ? <img src={companyProfile.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '℞'}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: C.white, fontFamily: "'Baloo 2', sans-serif", fontSize: 19, fontWeight: 700 }}>{companyProfile.name}</span>
                <Icon name="edit" size={11} color="rgba(255,255,255,0.5)" />
              </div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11.5 }}>{companyProfile.tagline}</div>
            </div>
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.85)', background: 'rgba(255,255,255,0.14)', padding: '4px 9px', borderRadius: 20 }}>{isAdmin ? 'Admin' : 'Pharmacist'}</span>
            <button onClick={onSignOut} title="வெளியேறு" style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: 'rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
              <Icon name="logout" size={16} color={C.white} />
            </button>
          </div>
        </div>
      </div>

      <div style={{ padding: '0 16px', marginTop: -40, position: 'relative', display: 'flex', gap: 10 }}>
        <MiniStat label="இன்று Sales" value={`₹${todaySales.toFixed(0)}`} icon="money" accent={C.blue} onClick={isAdmin ? () => setScreen('reports') : undefined} />
        <MiniStat label="Low Stock" value={lowStock} icon="alert" accent={C.orange} warn={lowStock > 0} onClick={() => onOpenStock('low')} />
        <MiniStat label="Expiry Soon" value={expiring} icon="alert" accent={C.coral} warn={expiring > 0} onClick={() => onOpenStock('expiring')} />
      </div>

      {showCoach && (
        <div style={{ margin: '20px 16px 0', background: C.lavender, border: `1.5px dashed ${C.indigo}55`, borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="sparkle" size={18} color={C.indigo} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, marginBottom: 2 }}>எப்படி Use பண்றது?</div>
            <div style={{ fontSize: 12, color: '#4A4560', lineHeight: 1.5 }}>Bill வந்தா → "Photo எடு" Button அழுத்துங்க. விற்கணுமா → "புதிய Bill" அழுத்துங்க. அவ்வளவுதான்! 😊</div>
          </div>
          <button onClick={() => setShowCoach(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={14} color="#B0A8CC" /></button>
        </div>
      )}

      <div style={{ padding: '20px 16px 8px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <BigAction icon="camera" title="Purchase Bill Photo எடு" desc="புது Stock வந்ததா? Photo எடுத்தா போதும்" bg={C.blue} iconBg="rgba(255,255,255,0.22)" onClick={() => setScreen('purchase')} />
        <BigAction icon="bill" title="புதிய Bill போடு" desc="Customer-க்கு Billing செய்யுங்க" bg={C.gold} gradientEnd={C.orange} textColor={C.indigoDeep} iconBg="rgba(45,20,80,0.12)" iconColor={C.indigoDeep} onClick={() => setScreen('billing')} />
      </div>

      <div style={{ padding: '10px 16px 100px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <SmallCard icon="box" label="Stock பார்க்க" sub={`${stock.length} Products`} onClick={() => onOpenStock(null)} accent={C.green} />
        {isAdmin && <SmallCard icon="trend" label="Reports & Profit" sub={`${bills.length} Bills இன்று`} onClick={() => setScreen('reports')} accent={C.indigo} />}
        <SmallCard icon="store" label="Online Catalogue" sub="Social Media Share" onClick={() => setScreen('catalogue')} accent={C.gold} />
        <SmallCard icon="handshake" label="Online Orders" sub="Customer Orders" onClick={() => setScreen('orders')} accent={C.blue} />
      </div>

      <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: '1px solid #EEF0F4', display: 'flex', padding: '10px 8px', boxShadow: '0 -4px 16px rgba(0,0,0,0.04)' }}>
        <NavBtn icon="home" label="முகப்பு" active onClick={() => {}} />
        <NavBtn icon="camera" label="Purchase" onClick={() => setScreen('purchase')} />
        <NavBtn icon="bill" label="Billing" onClick={() => setScreen('billing')} />
        <NavBtn icon="box" label="Stock" onClick={() => onOpenStock(null)} />
      </div>
    </div>
  );
}

function MiniStat({ label, value, icon, warn, accent, onClick }) {
  return (
    <button onClick={onClick} disabled={!onClick} style={{ flex: 1, background: C.white, border: 'none', borderRadius: 16, padding: '14px 12px', boxShadow: '0 8px 20px rgba(45,20,80,0.10)', cursor: onClick ? 'pointer' : 'default', textAlign: 'left' }}>
      <Icon name={icon} size={16} color={warn ? C.coral : accent} />
      <div style={{ fontSize: 18, fontWeight: 800, color: warn ? C.coral : C.ink, marginTop: 6, fontFamily: "'Baloo 2', sans-serif" }}>{value}</div>
      <div style={{ fontSize: 10, color: C.grey, marginTop: 1 }}>{label}</div>
    </button>
  );
}

function BigAction({ icon, title, desc, bg, gradientEnd, textColor = C.white, iconBg, iconColor = C.white, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 16, background: gradientEnd ? `linear-gradient(135deg, ${bg}, ${gradientEnd})` : bg, border: 'none', borderRadius: 18, padding: '18px 18px', cursor: 'pointer', textAlign: 'left', boxShadow: `0 10px 24px ${bg}44` }}>
      <div style={{ width: 48, height: 48, borderRadius: 14, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={22} color={iconColor} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ color: textColor, fontSize: 15.5, fontWeight: 700 }}>{title}</div>
        <div style={{ color: textColor === C.white ? 'rgba(255,255,255,0.85)' : '#5A5270', fontSize: 12, marginTop: 2 }}>{desc}</div>
      </div>
      <Icon name="arrow" size={18} color={textColor === C.white ? 'rgba(255,255,255,0.85)' : C.indigoDeep} />
    </button>
  );
}

function SmallCard({ icon, label, sub, onClick, accent }) {
  return (
    <button onClick={onClick} style={{ background: C.white, border: '1.5px solid #EEF0F4', borderRadius: 16, padding: '16px 14px', cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: accent + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
        <Icon name={icon} size={17} color={accent} />
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{label}</div>
      <div style={{ fontSize: 11, color: C.grey, marginTop: 2 }}>{sub}</div>
    </button>
  );
}

function NavBtn({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick} style={{ flex: 1, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '4px 0' }}>
      <Icon name={icon} size={20} color={active ? C.blue : '#C3C8D6'} />
      <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: active ? C.blue : '#C3C8D6' }}>{label}</span>
    </button>
  );
}

// ============ SHARED: FIELD INPUT (used by several add/edit forms) ============
function FieldInput({ label, value, onChange, placeholder, flex, numeric }) {
  return (
    <div style={{ flex: flex ? 1 : undefined, marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>{label}</div>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} inputMode={numeric ? 'decimal' : 'text'}
        style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
    </div>
  );
}

// Composition field: suggests compositions already saved while typing, and an
// "AI-ல் தேடு" button that asks Gemini (read-bill function, kind 'lookup') for
// the composition, category and schedule. onLookup receives all three.
// Search a medicine by brand name or by composition, so every brand with the
// same composition shows up. Spaces and punctuation are ignored ("para 650"
// finds "PARACETAMOL 650"); brand-name matches come first.
const squash = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF]+/g, '');
function matchStock(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  const words = q.split(/\s+/).map(squash).filter(Boolean);
  const hits = (text) => { const t = squash(text); return words.every(w => t.includes(w)); };
  const byName = list.filter(s => s.name.toLowerCase().includes(q) || hits(s.name));
  const byComp = list.filter(s => !byName.includes(s) && hits(s.composition));
  return [...byName, ...byComp];
}

function CompositionField({ value, onChange, productName, flex, placeholder, onLookup }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const handleLookup = async () => {
    if (!productName || !productName.trim()) { setErr('முதலில் Product Name Type பண்ணுங்க'); return; }
    setErr('');
    setLoading(true);
    try {
      const info = await lookupProduct(productName.trim());
      if (info.composition) onChange(info.composition);
      onLookup?.(info);
      if (!info.composition) setErr('AI-ல் Composition கிடைக்கல் — நேரடியா Type பண்ணுங்க');
    } catch (e) {
      setErr(e.message || 'AI Lookup தோல்வி — நேரடியா Type பண்ணுங்க');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ flex: flex ? 1 : undefined, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey }}>Composition</div>
        <button type="button" onClick={handleLookup} disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: C.blue, fontSize: 10.5, fontWeight: 700, cursor: loading ? 'default' : 'pointer', padding: 0 }}>
          <Icon name="sparkle" size={11} color={C.blue} /> {loading ? 'தேடுது...' : 'AI-ல் தேடு'}
        </button>
      </div>
      <input value={value} onChange={e => onChange(e.target.value)} list="composition-list" placeholder={placeholder || 'உதா: Paracetamol (650mg)'}
        style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
      {err && <div style={{ fontSize: 10, color: C.coral, marginTop: 4 }}>{err}</div>}
    </div>
  );
}

// ============ COMPANY PROFILE EDIT ============
// Admin changes the Admin or Pharmacist PIN (needs the current Admin PIN).
function PinChangeBox() {
  const [open, setOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [who, setWho] = useState('pharmacist');
  const [newPin, setNewPin] = useState('');
  const [msg, setMsg] = useState('');
  const digits = (v) => v.replace(/[^0-9]/g, '').slice(0, 4);
  const submit = async () => {
    setMsg('');
    const { data, error } = await supabase.rpc(MULTI_SHOP ? tbl('change_pin') : 'mani_change_pin', { p_admin_pin: adminPin, p_role: who, p_new_pin: newPin });
    if (error) { console.error(error); setMsg('Server-ஐ அணுக முடியவில்லை'); return; }
    if (data) { setMsg('PIN மாற்றப்பட்டது'); setAdminPin(''); setNewPin(''); }
    else setMsg('மாற்ற முடியவில்லை — Admin PIN சரியா, புது PIN மற்ற PIN-ஐ விட வேறா என்று பாருங்க');
  };
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} style={{ width: '100%', background: C.lavender, color: C.indigo, border: 'none', borderRadius: 12, padding: 11, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginBottom: 12 }}>PIN மாற்று</button>
  );
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: 12, marginBottom: 12, border: '1.5px solid #EEF0F4' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        {[['pharmacist', 'Pharmacist PIN'], ['admin', 'Admin PIN']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setWho(k)} style={{ flex: 1, padding: 8, borderRadius: 10, border: `1.5px solid ${who === k ? C.blue : '#EEF0F4'}`, background: who === k ? '#EFF4FE' : C.white, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>{l}</button>
        ))}
      </div>
      <FieldInput numeric label="இப்போதைய Admin PIN" value={adminPin} onChange={v => setAdminPin(digits(v))} placeholder="••••" />
      <FieldInput numeric label="புது PIN (4 எண்)" value={newPin} onChange={v => setNewPin(digits(v))} placeholder="••••" />
      {msg && <div style={{ fontSize: 11.5, color: C.indigo, marginBottom: 8 }}>{msg}</div>}
      <button type="button" disabled={adminPin.length !== 4 || newPin.length !== 4} onClick={submit} style={{ width: '100%', background: adminPin.length === 4 && newPin.length === 4 ? C.indigo : '#C3C8D6', color: C.white, border: 'none', borderRadius: 10, padding: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>PIN Save</button>
    </div>
  );
}

function CompanyProfileScreen({ profile, onSave, onBack }) {
  const [form, setForm] = useState({ ...profile });
  const [saved, setSaved] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const set = (k, v) => setForm({ ...form, [k]: v });

  const handleSave = () => {
    onSave(form);
    setSaved(true);
    setTimeout(() => { setSaved(false); onBack(); }, 1100);
  };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Pharmacy Profile" onBack={onBack} />
      <div style={{ padding: 16 }}>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <button onClick={() => setShowCamera(true)} style={{ width: 84, height: 84, borderRadius: 20, background: form.logo ? 'transparent' : `linear-gradient(135deg, ${C.gold}, ${C.orange})`, border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', boxShadow: '0 8px 20px rgba(240,166,35,0.25)', overflow: 'hidden' }}>
            {form.logo ? <img src={form.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (
              <>
                <Icon name="camera" size={24} color={C.indigoDeep} />
                <span style={{ fontSize: 9.5, fontWeight: 700, color: C.indigoDeep }}>Logo சேர்</span>
              </>
            )}
          </button>
        </div>
        {showCamera && (
          <CameraCaptureModal title="Pharmacy Logo எடு" onCapture={(dataUrl) => { set('logo', dataUrl); setShowCamera(false); }} onClose={() => setShowCamera(false)} />
        )}

        <FieldInput label="கடை பெயர் *" value={form.name} onChange={v => set('name', v)} placeholder="கடை பெயர்" />
        <FieldInput label="Tagline" value={form.tagline} onChange={v => set('tagline', v)} placeholder="உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு" />
        <FieldInput label="GSTIN" value={form.gstin} onChange={v => set('gstin', v)} placeholder="33ABCDE1234F1Z5" />
        <FieldInput label="முகவரி (Address)" value={form.address} onChange={v => set('address', v)} placeholder="ஊர், Landmark" />
        <FieldInput label="Phone Number" value={form.phone} onChange={v => set('phone', v.replace(/[^0-9]/g, ''))} placeholder="9876543210" />
        {MULTI_SHOP && (
          <>
            <div style={{ display: 'flex', gap: 10 }}>
              <FieldInput flex label="ஊர் (Town)" value={form.town} onChange={v => set('town', v)} placeholder="ஊர்" />
              <FieldInput flex label="Pincode" value={form.pincode} onChange={v => set('pincode', v.replace(/[^0-9]/g, '').slice(0, 6))} placeholder="632000" />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <FieldInput flex label="மாவட்டம் (District)" value={form.district} onChange={v => set('district', v)} placeholder="மாவட்டம்" />
              <FieldInput flex label="மாநிலம் (State)" value={form.state} onChange={v => set('state', v)} placeholder="Tamil Nadu" />
            </div>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.indigo, margin: '8px 0 10px' }}>Drug Licence & Pharmacist</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <FieldInput flex label="DL No. (Form 20)" value={form.dlNo20} onChange={v => set('dlNo20', v)} placeholder="TN-XX-20-XXXX" />
              <FieldInput flex label="DL No. (Form 21)" value={form.dlNo21} onChange={v => set('dlNo21', v)} placeholder="TN-XX-21-XXXX" />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <FieldInput flex label="Pharmacist பெயர்" value={form.pharmacistName} onChange={v => set('pharmacistName', v)} placeholder="பெயர்" />
              <FieldInput flex label="Pharmacist Reg. No." value={form.pharmacistRegNo} onChange={v => set('pharmacistRegNo', v)} placeholder="Reg. No." />
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Bill Paper (default)</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              {[['thermal', 'Thermal Roll'], ['half', 'Half A4'], ['a4', 'A4']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => set('billPaper', k)} style={{ flex: 1, padding: '9px 4px', borderRadius: 10, border: `1.5px solid ${form.billPaper === k ? C.blue : '#EEF0F4'}`, background: form.billPaper === k ? '#EFF4FE' : C.white, fontSize: 11.5, fontWeight: 700, color: C.ink, cursor: 'pointer' }}>{l}</button>
              ))}
            </div>
          </>
        )}
        <PinChangeBox />

        <button disabled={!form.name} onClick={handleSave} style={{ width: '100%', background: !form.name ? '#C3C8D6' : C.blue, color: C.white, border: 'none', borderRadius: 14, padding: '14px', fontSize: 14, fontWeight: 700, cursor: !form.name ? 'default' : 'pointer', marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {saved ? <><Icon name="check" size={16} color={C.white} /> Save ஆனது!</> : 'Profile Save பண்ணு'}
        </button>
        <div style={{ fontSize: 10.5, color: '#B0B8C4', marginTop: 12, textAlign: 'center' }}>💡 இந்த Details Bill Print, A4 Report எல்லாவற்றிலும் காட்டும்</div>
      </div>
    </div>
  );
}

// ============ PURCHASE ============
function PurchaseScreen({ scanState, scannedItems, scannedSupplier, scannedPhoto, onScan, onConfirm, onBack, stock, suppliers, onSubmitManualPurchase }) {
  const [showCamera, setShowCamera] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  // The bill photo or PDF stays on screen; manual entry fills itself from it with AI.
  const [billPhoto, setBillPhoto] = useState(null);
  // Product pack photos (up to 3 sides): AI fills one product line from them.
  const [productPhotos, setProductPhotos] = useState(null);
  const [showProductCamera, setShowProductCamera] = useState(false);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Purchase Bill Photo" onBack={onBack} />
      <div style={{ padding: 20 }}>
        {billPhoto && (
          <div style={{ background: C.white, borderRadius: 14, padding: 10, marginBottom: 14, boxShadow: '0 4px 14px rgba(0,0,0,0.06)' }}>
            {isPdfDataUrl(billPhoto)
              ? <PdfBillChip dataUrl={billPhoto} />
              : <img src={billPhoto} alt="Bill" style={{ width: '100%', borderRadius: 10, maxHeight: 260, objectFit: 'contain', background: '#F4F5F8' }} />}
            <div style={{ fontSize: 11.5, color: C.grey, marginTop: 8, lineHeight: 1.5 }}>AI நிரப்பிய Items-ஐ Bill-ஓட ஒப்பிட்டு சரிபார்த்துட்டு Save பண்ணுங்க.</div>
          </div>
        )}
        {scanState === 'idle' && (
          <>
            <div onClick={() => setShowCamera(true)} style={{ border: `2.5px dashed ${C.blue}55`, borderRadius: 20, padding: '54px 24px', textAlign: 'center', cursor: 'pointer', background: '#EFF4FE', marginBottom: 14 }}>
              <div style={{ width: 76, height: 76, borderRadius: '50%', background: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px', boxShadow: '0 8px 20px rgba(66,133,241,0.22)' }}>
                <Icon name="camera" size={32} color={C.blue} />
              </div>
              <div style={{ fontSize: 16.5, fontWeight: 700, color: C.ink, marginBottom: 6 }}>Bill-ஐ Photo எடுங்க</div>
              <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 22 }}>Table Mேல வையுங்க, தெளிவா Photo எடுங்க</div>
              <button style={{ background: C.blue, color: C.white, border: 'none', borderRadius: 26, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={(e) => { e.stopPropagation(); setShowCamera(true); }}>
                <Icon name="camera" size={16} color={C.white} /> Photo எடு
              </button>
            </div>

            <button onClick={() => setShowProductCamera(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${C.green}33`, background: C.mint, cursor: 'pointer', textAlign: 'left', marginBottom: 14 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: C.green, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="camera" size={16} color={C.white} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>Product Photo (3 பக்கம் வரை)</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>Pack-ன் பக்கங்களை எடுங்க: Name, Batch, Expiry, MRP, Composition AI நிரப்பும்</div>
              </div>
              <Icon name="arrow" size={16} color={C.green} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0 14px' }}>
              <div style={{ flex: 1, height: 1, background: '#EEF0F4' }} />
              <span style={{ fontSize: 11, color: '#B0B8C4' }}>அல்லது</span>
              <div style={{ flex: 1, height: 1, background: '#EEF0F4' }} />
            </div>

            <button onClick={() => { setBillPhoto(null); setProductPhotos(null); setShowManualEntry(true); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${C.indigo}33`, background: C.lavender, cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: C.indigo, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="edit" size={16} color={C.white} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>மேனுவலாக Purchase Entry போடு</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>Supplier, Invoice, Products எல்லாம் நேரடியா Type பண்ணுங்க</div>
              </div>
              <Icon name="arrow" size={16} color={C.indigo} />
            </button>
          </>
        )}

        {showCamera && (
          <CameraCaptureModal
            title="Purchase Bill Photo எடு"
            allowPdf
            onCapture={(dataUrl) => {
              setShowCamera(false);
              // Keep the photo or PDF on screen; manual entry reads it with AI.
              setProductPhotos(null); setBillPhoto(dataUrl); setShowManualEntry(true);
            }}
            onClose={() => setShowCamera(false)}
          />
        )}

        {showProductCamera && (
          <CameraCaptureModal
            title="Product Photo — 3 பக்கம் வரை"
            maxPhotos={3}
            onCapture={(list) => {
              setShowProductCamera(false);
              if (!list?.length) return;
              setBillPhoto(null); setProductPhotos(list); setShowManualEntry(true);
            }}
            onClose={() => setShowProductCamera(false)}
          />
        )}

        {showManualEntry && (
          <ManualPurchaseEntryModal photo={billPhoto} productPhotos={productPhotos} stock={stock} suppliers={suppliers}
            onSubmit={async (supplier, lineItems) => { await onSubmitManualPurchase(supplier, lineItems); setShowManualEntry(false); }}
            onClose={() => setShowManualEntry(false)} />
        )}

        {scanState === 'scanning' && (
          <div style={{ background: C.white, borderRadius: 20, padding: '56px 24px', textAlign: 'center' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', border: `4px solid #EFF4FE`, borderTopColor: C.blue, margin: '0 auto 20px', animation: 'spin 0.8s linear infinite' }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 4 }}>ஒரு நிமிடம்... படிக்கிறோம்</div>
            <div style={{ fontSize: 12, color: C.grey }}>Product பெயர், Quantity, Rate எல்லாம் எடுக்கிறோம்</div>
          </div>
        )}

        {scanState === 'review' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, padding: '11px 14px', background: C.mint, borderRadius: 12 }}>
              {scannedPhoto && <img src={scannedPhoto} alt="purchase bill" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />}
              <Icon name="check" size={16} color={C.green} />
              <span style={{ fontSize: 13, fontWeight: 700, color: C.green }}>{scannedItems.length} Products கிடைச்சது!</span>
            </div>

            {scannedSupplier && (
              <div style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 14, border: `1.5px solid ${C.indigo}22` }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: C.indigo, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Icon name="store" size={13} color={C.indigo} /> SUPPLIER DETAILS
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{scannedSupplier.name}</div>
                <div style={{ fontSize: 11.5, color: C.grey, marginTop: 2 }}>{scannedSupplier.address}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8, fontSize: 11 }}>
                  <span style={{ color: C.grey }}>GSTIN: <b style={{ color: C.ink }}>{scannedSupplier.gstin}</b></span>
                  <span style={{ color: C.grey }}>Invoice: <b style={{ color: C.ink }}>{scannedSupplier.invoiceNo}</b></span>
                </div>
              </div>
            )}
            {scannedItems.map((item, i) => (
              <div key={i} style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 10, border: '1.5px solid #EEF0F4' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{item.name}</div>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: C.blue, background: '#EFF4FE', padding: '3px 8px', borderRadius: 20 }}>{item.confidence}%</span>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                  {SCHEDULE_INFO[item.schedule] && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '2px 8px', borderRadius: 20 }}>{SCHEDULE_INFO[item.schedule].label}</span>
                  )}
                  <span style={{ fontSize: 10, fontWeight: 700, color: C.gold, background: '#FEF3E0', padding: '2px 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 3 }}>
                    <Icon name="pin" size={10} color={C.gold} /> Rack {item.rack}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 9, fontSize: 11.5, color: C.grey }}>
                  <span>MFR: <b style={{ color: C.ink }}>{item.mfr}</b></span>
                  <span>Pack: <b style={{ color: C.ink }}>{item.pack}</b></span>
                  <span>Qty: <b style={{ color: C.ink }}>{item.qty}</b></span>
                  <span>Rate: <b style={{ color: C.ink }}>₹{item.rate}</b></span>
                  <span>MRP: <b style={{ color: C.ink }}>₹{item.mrp}</b></span>
                  <span>GST: <b style={{ color: C.ink }}>{item.gst}%</b></span>
                </div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 6, borderTop: '1px dashed #EEF0F4', paddingTop: 6 }}>
                  HSN: {item.hsn} · Batch: {item.batch} · Expiry: {item.expiry}
                </div>
              </div>
            ))}
            <button onClick={onConfirm} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 700, cursor: 'pointer', marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icon name="check" size={17} color={C.white} /> Stock-ல் சேர்க்கவும்
            </button>
            <div style={{ marginTop: 14, fontSize: 11, color: '#B0B8AE', textAlign: 'center' }}>💡 Demo Simulation — Stage 2-ல் Real AI Reading வேலை செய்யும்</div>
          </div>
        )}
      </div>
    </div>
  );
}

// A PDF bill can't be shown as a picture here: show a card that opens it.
function PdfBillChip({ dataUrl }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, background: '#F4F5F8' }}>
      <div style={{ width: 40, height: 48, borderRadius: 6, background: C.coral, color: C.white, fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>PDF</div>
      <div style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: C.ink }}>PDF Bill சேர்த்தாச்சு</div>
      <button onClick={(e) => { e.stopPropagation(); openPdfDataUrl(dataUrl); }} style={{ background: C.white, border: `1.5px solid ${C.indigo}33`, color: C.indigo, borderRadius: 10, padding: '8px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>திற</button>
    </div>
  );
}

// ============ MANUAL PURCHASE ENTRY (no photo — type everything directly) ============
function ManualPurchaseEntryModal({ stock, suppliers, onSubmit, onClose, photo, productPhotos }) {
  const [photoBig, setPhotoBig] = useState(false);
  const [supplierId, setSupplierId] = useState('new');
  const [newSupplier, setNewSupplier] = useState({ name: '', gstin: '', address: '', phone: '' });
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [lineItems, setLineItems] = useState([
    { key: Date.now(), name: '', matchedId: null, qty: '', rate: '', mrp: '', category: 'Other', gst: '5', schedule: 'None', batch: '', expiry: '', pack: '', hsn: '', mfr: '', composition: '', rack: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  // AI reading of the bill photo: idle | reading | done | error code
  const [aiState, setAiState] = useState(photo || productPhotos?.length ? 'reading' : 'idle');

  // Product pack photos (1-3 sides): fill the first line from what the pack shows.
  useEffect(() => {
    if (!productPhotos?.length) return;
    let cancelled = false;
    (async () => {
      const { result, error } = await readProductPhotos(productPhotos);
      if (cancelled) return;
      if (error || !result) { setAiState(error || 'ai_failed'); return; }
      if (!result.is_product || !(result.name || '').trim()) { setAiState('not_product'); return; }
      const norm = (v) => String(v || '').trim().toLowerCase();
      const matched = stock.find(st => norm(st.name) === norm(result.name));
      const info = cleanDrugInfo(result);
      const num = (v) => (Number(v) > 0 ? String(v) : '');
      setLineItems([{
        key: Date.now(), name: result.name.trim(), matchedId: matched ? matched.id : null, qty: '', rate: '',
        mrp: num(result.mrp) || (matched ? String(matched.mrp) : ''), category: matched?.category || info.category || 'Other', gst: matched ? String(matched.gst) : '5',
        schedule: matched?.schedule || info.schedule || 'None', batch: result.batch || '',
        expiry: /^\d{4}-\d{2}-\d{2}$/.test(result.expiry || '') ? result.expiry : '', pack: result.pack || '', hsn: result.hsn || '',
        mfr: result.mfr || '', composition: matched?.composition || info.composition, rack: matched?.rack || '', fromAi: true,
      }]);
      setAiState('done_product');
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productPhotos]);

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    (async () => {
      const { result, error } = await readBillPhoto(photo);
      if (cancelled) return;
      if (error || !result) { setAiState(error || 'ai_failed'); return; }
      if (!result.is_bill || !(result.items || []).length) { setAiState('not_bill'); return; }
      const sup = result.supplier || {};
      const norm = (v) => String(v || '').trim().toLowerCase();
      const known = suppliers.find(x => (sup.gstin && norm(x.gstin) === norm(sup.gstin)) || (sup.name && norm(x.name) === norm(sup.name)));
      if (known) setSupplierId(String(known.id));
      else if (sup.name) { setSupplierId('new'); setNewSupplier({ name: sup.name || '', gstin: sup.gstin || '', address: sup.address || '', phone: sup.phone || '' }); }
      if (sup.invoice_no) setInvoiceNo(sup.invoice_no);
      if (/^\d{4}-\d{2}-\d{2}$/.test(sup.invoice_date || '')) setInvoiceDate(sup.invoice_date);
      const num = (v) => (Number(v) > 0 ? String(v) : '');
      setLineItems(result.items.filter(it => (it.name || '').trim()).map((it, i) => {
        const matched = stock.find(st => norm(st.name) === norm(it.name));
        const info = cleanDrugInfo(it);
        return {
          key: Date.now() + i, name: it.name.trim(), matchedId: matched ? matched.id : null,
          qty: num((Number(it.qty) || 0) + (Number(it.free_qty) || 0)), rate: num(it.rate), mrp: num(it.mrp) || (matched ? String(matched.mrp) : ''),
          category: matched?.category || info.category || 'Other', gst: num(it.gst) || '5', schedule: matched?.schedule || info.schedule || 'None',
          batch: it.batch || '', expiry: /^\d{4}-\d{2}-\d{2}$/.test(it.expiry || '') ? it.expiry : '', pack: it.pack || '', hsn: it.hsn || '',
          mfr: it.mfr || '', composition: matched?.composition || info.composition, rack: matched?.rack || '', fromAi: true,
        };
      }));
      setAiState('done');
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  const selectedSupplier = suppliers.find(s => String(s.id) === supplierId);
  const supplierValid = supplierId === 'new' ? !!newSupplier.name : !!selectedSupplier;

  const updateLine = (key, patch) => setLineItems(prev => prev.map(l => l.key === key ? { ...l, ...patch } : l));
  const handleNameChange = (key, value) => {
    const matched = stock.find(s => s.name.toLowerCase() === value.trim().toLowerCase());
    updateLine(key, {
      name: value,
      matchedId: matched ? matched.id : null,
      ...(matched ? { mrp: matched.mrp, category: matched.category, gst: matched.gst, schedule: matched.schedule, rack: matched.rack } : {}),
    });
  };
  const addLine = () => setLineItems(prev => [...prev, { key: Date.now(), name: '', matchedId: null, qty: '', rate: '', mrp: '', category: 'Other', gst: '5', schedule: 'None', batch: '', expiry: '', pack: '', hsn: '', mfr: '', composition: '', rack: '' }]);
  const removeLine = (key) => setLineItems(prev => prev.filter(l => l.key !== key));
  // A new product typed by hand: look up composition, category and schedule once.
  const autoLookup = async (line) => {
    if (line.matchedId || line.composition.trim() || line.name.trim().length < 3 || line.lookedUp) return;
    updateLine(line.key, { lookedUp: true });
    try {
      const info = await lookupProduct(line.name.trim());
      setLineItems(prev => prev.map(l => l.key !== line.key || l.composition.trim() ? l : {
        ...l, composition: info.composition || l.composition,
        category: l.category === 'Other' && info.category ? info.category : l.category,
        schedule: l.schedule === 'None' && info.schedule ? info.schedule : l.schedule,
      }));
    } catch { /* the AI-ல் தேடு button is still there */ }
  };

  const total = lineItems.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const linesValid = lineItems.length > 0 && lineItems.every(l => l.name.trim() && Number(l.qty) > 0 && Number(l.rate) > 0 && (l.matchedId || Number(l.mrp) > 0));
  const canSubmit = supplierValid && invoiceNo.trim() && linesValid && !submitting;

  const handleSubmit = async () => {
    setSubmitting(true);
    const supplier = supplierId === 'new'
      ? { name: newSupplier.name, gstin: newSupplier.gstin, address: newSupplier.address, invoiceNo, invoiceDate }
      : { name: selectedSupplier.name, gstin: selectedSupplier.gstin, address: selectedSupplier.address, invoiceNo, invoiceDate };
    const preparedLines = lineItems.map(l => ({
      name: l.name.trim(), matchedId: l.matchedId, qty: Number(l.qty), rate: Number(l.rate), mrp: l.matchedId ? undefined : Number(l.mrp),
      category: l.category, gst: Number(l.gst), schedule: l.schedule, batch: l.batch, expiry: l.expiry || null, pack: l.pack, hsn: l.hsn, mfr: l.mfr, composition: l.composition, rack: l.rack,
    }));
    await onSubmit(supplier, preparedLines);
    setSubmitting(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>மேனுவலாக Purchase Entry</div>
        {photo && isPdfDataUrl(photo) && <div style={{ marginBottom: 14 }}><PdfBillChip dataUrl={photo} /></div>}
        {productPhotos?.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            {productPhotos.map((u, i) => <img key={i} src={u} alt={`Product ${i + 1}`} onClick={() => setPhotoBig(b => !b)} style={{ flex: 1, minWidth: 0, maxHeight: photoBig ? 'none' : 120, objectFit: 'contain', borderRadius: 10, background: '#F4F5F8', cursor: 'zoom-in' }} />)}
          </div>
        )}
        {photo && !isPdfDataUrl(photo) && (
          <div onClick={() => setPhotoBig(b => !b)} style={{ marginBottom: 14, cursor: 'zoom-in' }}>
            <img src={photo} alt="Bill photo" style={{ width: '100%', maxHeight: photoBig ? 'none' : 220, objectFit: 'contain', borderRadius: 12, background: '#F4F5F8' }} />
            <div style={{ fontSize: 10.5, color: C.grey, marginTop: 4 }}>Bill photo · {photoBig ? 'சிறிதாக்க' : 'பெரிதாக்க'} தொடுங்க</div>
          </div>
        )}
        {(photo || productPhotos?.length > 0) && aiState !== 'idle' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, padding: '10px 12px', marginBottom: 14, fontSize: 12, lineHeight: 1.5,
            background: aiState === 'done' || aiState === 'done_product' ? C.mint : aiState === 'reading' ? '#EFF4FE' : '#FFF4E5', color: C.ink }}>
            {aiState === 'reading' && <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #C9D6F5', borderTopColor: C.blue, animation: 'spin 0.8s linear infinite', flexShrink: 0 }} />}
            <span>{{
              reading: productPhotos?.length ? 'AI Product photo-வை படிக்குது… (10-20 வினாடி)' : 'AI Bill-ஐ படிக்குது… (10-20 வினாடி)',
              done_product: 'AI நிரப்பியிருக்கு. Supplier, Invoice, Qty, Rate-ஐ நீங்க போடுங்க. மத்ததை சரிபார்த்துட்டு Save பண்ணுங்க.',
              not_product: 'இது மருந்து pack photo மாதிரி தெரியல. தெளிவான photo எடுங்க, இல்லைன்னா Manual-ஆ போடுங்க.',
              done: 'AI நிரப்பியிருக்கு. ஒவ்வொரு வரியையும் Bill-ஓட ஒப்பிட்டு சரிபார்த்துட்டு Save பண்ணுங்க. Composition, Category, Schedule AI கணிப்பு, அதையும் பாருங்க.',
              not_bill: 'இது Purchase Bill மாதிரி தெரியல. தெளிவான photo அல்லது சரியான PDF கொடுங்க, இல்லைன்னா கீழே Manual-ஆ போடுங்க.',
              no_key: 'AI இன்னும் இணைக்கப்படல (Gemini key சேர்க்கணும்). இப்போதைக்கு கீழே Manual-ஆ போடுங்க.',
              busy: 'AI இப்போ busy. கொஞ்ச நேரம் கழிச்சு மீண்டும் photo எடுங்க, இல்லைன்னா Manual-ஆ போடுங்க.',
              network: 'Internet பிரச்சனை. Manual-ஆ போடுங்க அல்லது மீண்டும் முயற்சி பண்ணுங்க.',
              key_or_request: 'Gemini key சரியா இல்லை போல. Supabase-ல GEMINI_API_KEY-ஐ சரிபாருங்க. இப்போதைக்கு Manual-ஆ போடுங்க.',
              too_big: 'File ரொம்ப பெருசு (6 MB-க்கு மேல). சின்ன PDF அல்லது photo கொடுங்க, இல்லைன்னா Manual-ஆ போடுங்க.',
            }[aiState] || 'AI படிக்க முடியல. கீழே Manual-ஆ போடுங்க.'}</span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Supplier</div>
        <select value={supplierId} onChange={e => setSupplierId(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 10, background: C.white }}>
          <option value="new">+ புது Supplier Type பண்ணு</option>
          {suppliers.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
        {supplierId === 'new' && (
          <>
            <FieldInput label="Supplier பெயர் *" value={newSupplier.name} onChange={v => setNewSupplier({ ...newSupplier, name: v })} placeholder="AGS Pharmaceuticals" />
            <div style={{ display: 'flex', gap: 8 }}>
              <FieldInput label="GSTIN" value={newSupplier.gstin} onChange={v => setNewSupplier({ ...newSupplier, gstin: v })} flex />
              <FieldInput label="Phone" value={newSupplier.phone} onChange={v => setNewSupplier({ ...newSupplier, phone: v.replace(/[^0-9]/g, '') })} flex numeric />
            </div>
            <FieldInput label="Address" value={newSupplier.address} onChange={v => setNewSupplier({ ...newSupplier, address: v })} />
          </>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Invoice Number *" value={invoiceNo} onChange={setInvoiceNo} placeholder="INV-2607-0512" flex />
          <div style={{ flex: 1, marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Invoice Date</div>
            <input type="date" value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
          </div>
        </div>

        <div style={{ height: 1, background: '#EEF0F4', margin: '6px 0 14px' }} />
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, marginBottom: 10 }}>Products</div>

        {lineItems.map((line, idx) => (
          <div key={line.key} style={{ background: '#F7F7F9', borderRadius: 14, padding: 14, marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 8 }}>
              <div style={{ flex: 1 }}>
                <input value={line.name} onChange={e => handleNameChange(line.key, e.target.value)} onBlur={() => autoLookup(line)} placeholder="Product பெயர் (உதா: Paracetamol 500mg)"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, background: C.white }} />
                {line.name.trim() && (
                  <div style={{ fontSize: 10, fontWeight: 700, marginTop: 4, color: line.matchedId ? C.green : C.orange }}>
                    {line.matchedId ? '✓ Stock-ல் உண்டு — Qty Add ஆகும்' : '+ புது Product — Stock-ல் இல்லை'}
                  </div>
                )}
              </div>
              {lineItems.length > 1 && (
                <button onClick={() => removeLine(line.key)} style={{ width: 30, height: 30, borderRadius: 8, border: 'none', background: '#FDEDEA', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                  <Icon name="x" size={13} color={C.coral} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <FieldInput label="Qty *" value={line.qty} onChange={v => updateLine(line.key, { qty: v.replace(/[^0-9]/g, '') })} flex numeric />
              <FieldInput label="Rate (Purchase) *" value={line.rate} onChange={v => updateLine(line.key, { rate: v })} flex numeric />
              {!line.matchedId && <FieldInput label="MRP *" value={line.mrp} onChange={v => updateLine(line.key, { mrp: v })} flex numeric />}
            </div>

            {!line.matchedId && (
              <>
                <CompositionField value={line.composition} onChange={v => updateLine(line.key, { composition: v })} productName={line.name}
                  onLookup={info => updateLine(line.key, { ...(info.category ? { category: info.category } : {}), ...(info.schedule ? { schedule: info.schedule } : {}) })} />
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <FieldInput label="MFR" value={line.mfr} onChange={v => updateLine(line.key, { mfr: v })} flex />
                  <FieldInput label="Batch" value={line.batch} onChange={v => updateLine(line.key, { batch: v })} flex />
                  <FieldInput label="Rack" value={line.rack} onChange={v => updateLine(line.key, { rack: v })} flex />
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Category</div>
                    <select value={line.category} onChange={e => updateLine(line.key, { category: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 9, border: `1.5px solid #EEF0F4`, fontSize: 12, background: C.white }}>
                      {ALL_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Schedule</div>
                    <select value={line.schedule} onChange={e => updateLine(line.key, { schedule: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 9, border: `1.5px solid #EEF0F4`, fontSize: 12, background: C.white }}>
                      {['None', 'H', 'H1', 'X'].map(s => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Expiry</div>
                    <input type="date" value={line.expiry} onChange={e => updateLine(line.key, { expiry: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', padding: '9px 10px', borderRadius: 9, border: `1.5px solid #EEF0F4`, fontSize: 12 }} />
                  </div>
                  <FieldInput label="Pack" value={line.pack} onChange={v => updateLine(line.key, { pack: v })} flex />
                  <FieldInput label="HSN" value={line.hsn} onChange={v => updateLine(line.key, { hsn: v })} flex />
                </div>
              </>
            )}
            {line.matchedId && (line.qty && line.rate) ? (
              <div style={{ fontSize: 11, color: C.grey, textAlign: 'right' }}>Line Total: <b style={{ color: C.indigo }}>₹{((Number(line.qty) || 0) * (Number(line.rate) || 0)).toFixed(2)}</b></div>
            ) : null}
          </div>
        ))}

        <button onClick={addLine} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px dashed ${C.blue}55`, background: '#EFF4FE', color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginBottom: 16 }}>
          <Icon name="plus" size={14} color={C.blue} /> இன்னும் ஒரு Product Line சேர்
        </button>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 4px', fontSize: 15, fontWeight: 800 }}>
          <span>Total</span><span style={{ color: C.indigo }}>₹{total.toFixed(2)}</span>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '13px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!canSubmit} onClick={handleSubmit} style={{ flex: 1, padding: '13px', borderRadius: 12, border: 'none', background: !canSubmit ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !canSubmit ? 'default' : 'pointer' }}>
            {submitting ? 'Save ஆகுது...' : 'Purchase Save பண்ணு'}
          </button>
        </div>
      </div>
    </div>
  );
}

function AddedSuccessScreen({ count, onDone }) {
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, textAlign: 'center' }}>
      <div style={{ width: 90, height: 90, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 22 }}>
        <Icon name="check" size={40} color={C.green} />
      </div>
      <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Super! Stock சேர்த்தாச்சு</div>
      <div style={{ fontSize: 13.5, color: C.grey, marginBottom: 30 }}>{count} Products உங்கள் Stock-ல் Update ஆனது</div>
      <button onClick={onDone} style={{ background: C.blue, color: C.white, border: 'none', borderRadius: 26, padding: '13px 32px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>முகப்புக்கு செல்</button>
    </div>
  );
}

// ============ BILLING ============
function BillingScreen({ stock, cart, addToCart, updateCartQty, removeFromCart, doctors, onAddDoctor, selectedDoctor, setSelectedDoctor, customers, onAddCustomer, customerName, setCustomerName, customerAge, setCustomerAge, customerPhone = '', setCustomerPhone = () => {}, cartTotal, finalizeBill, onBack, rxWarning, setRxWarning, confirmRxAndAdd, onOpenPrescriptionBill, onAddProduct }) {
  const [search, setSearch] = useState('');
  const [showCustomerSuggest, setShowCustomerSuggest] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const filtered = matchStock(stock.filter(s => s.qty > 0), search);

  const quickAddAndCart = async (product) => {
    const created = await onAddProduct(product);
    if (created) addToCart(created);
    setShowQuickAdd(false);
  };

  // Suggest earlier customers while typing the phone number or the name, showing both,
  // so two people with the same name can be told apart.
  const [suggestFrom, setSuggestFrom] = useState('name'); // name | phone
  const phoneQ = customerPhone.replace(/[^0-9]/g, '');
  const nameQ = customerName.trim().toLowerCase();
  const customerSuggestions = (suggestFrom === 'phone'
    ? (phoneQ.length >= 3 ? customers.filter(c => String(c.phone || '').replace(/[^0-9]/g, '').includes(phoneQ)) : [])
    : (nameQ ? customers.filter(c => c.name.toLowerCase().includes(nameQ) || String(c.phone || '').includes(nameQ)) : [])
  ).slice(0, 8);

  const pickCustomer = (c) => { setCustomerName(c.name); setCustomerAge(c.age || ''); setCustomerPhone(c.phone || ''); setShowCustomerSuggest(false); };
  const addNewCustomer = async (c) => {
    const added = await onAddCustomer(c);
    if (added) { setCustomerName(added.name); setCustomerAge(added.age || ''); setCustomerPhone(added.phone || ''); }
    setShowAddCustomer(false);
  };
  const addNewDoctor = async (d) => {
    const added = await onAddDoctor(d);
    if (added) setSelectedDoctor(added.name);
    setShowAddDoctor(false);
  };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: cart.length ? 190 : 20 }}>
      <TopBar title="புதிய Bill" onBack={onBack} />
      <div style={{ padding: 16 }}>
        <button onClick={onOpenPrescriptionBill} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${C.orange}44`, background: '#FEF3E0', cursor: 'pointer', marginBottom: 14, textAlign: 'left' }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: C.orange, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="camera" size={17} color={C.white} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>Prescription Photo எடுத்து Bill போடு</div>
            <div style={{ fontSize: 10.5, color: C.grey }}>Doctor Prescription-ல் இருந்து Medicine Add பண்ணுங்க</div>
          </div>
          <Icon name="arrow" size={16} color={C.orange} />
        </button>

        <div style={{ position: 'relative', marginBottom: showCustomerSuggest && customerSuggestions.length ? 0 : 10 }}>
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <div style={{ position: 'absolute', left: 14, top: 13 }}><Icon name="phone" size={15} color={C.grey} /></div>
            <input value={customerPhone} inputMode="numeric" maxLength={10}
              onChange={e => { setCustomerPhone(e.target.value.replace(/[^0-9]/g, '')); setSuggestFrom('phone'); setShowCustomerSuggest(true); }}
              onFocus={() => { setSuggestFrom('phone'); setShowCustomerSuggest(true); }}
              placeholder="Phone Number (பழைய Customer தானா வரும்)"
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px 12px 38px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink, letterSpacing: 0.5 }} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 2, position: 'relative' }}>
              <input value={customerName}
                onChange={e => { setCustomerName(e.target.value); setSuggestFrom('name'); setShowCustomerSuggest(true); }}
                onFocus={() => { setSuggestFrom('name'); setShowCustomerSuggest(true); }}
                placeholder="Customer பெயர் (உதா: ராமு)"
                style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink }} />
            </div>
            <input value={customerAge} onChange={e => setCustomerAge(e.target.value.replace(/[^0-9]/g, ''))} placeholder="வயது" inputMode="numeric"
              style={{ flex: 1, boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink }} />
          </div>

          {showCustomerSuggest && customerSuggestions.length > 0 && (
            <div style={{ background: C.white, borderRadius: 14, border: `1.5px solid ${C.blue}33`, marginTop: 8, overflow: 'hidden', boxShadow: '0 8px 20px rgba(0,0,0,0.08)' }}>
              {customerSuggestions.map(c => (
                <button key={c.id} onClick={() => pickCustomer(c)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', border: 'none', borderBottom: '1px solid #F5F2E8', background: C.white, cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>{c.name} {c.age && `(${c.age})`}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: C.indigo, letterSpacing: 0.5 }}>{c.phone || 'Phone இல்லை'}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button onClick={() => setShowAddCustomer(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', color: C.blue, fontSize: 11, fontWeight: 700, cursor: 'pointer', marginBottom: 10, padding: '2px 0' }}>
          <Icon name="plus" size={12} color={C.blue} /> புதிய Customer சேர் (ஊர், Phone உடன்)
        </button>

        <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <select value={selectedDoctor} onChange={e => setSelectedDoctor(e.target.value)} style={{ flex: 1, padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink }}>
            {doctors.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
          <button onClick={() => setShowAddDoctor(true)} style={{ width: 44, borderRadius: 14, border: `1.5px solid ${C.blue}44`, background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <Icon name="plus" size={16} color={C.blue} />
          </button>
        </div>
        <div style={{ fontSize: 10, color: '#B0B8C4', marginBottom: 12 }}>+ Click பண்ணி புதிய Doctor சேர்க்கலாம் (Reg No, Phone உடன்)</div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <div style={{ position: 'absolute', left: 14, top: 13 }}><Icon name="search" size={16} color={C.grey} /></div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Medicine பெயர் அல்லது Composition Type பண்ணுங்க..." style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px 12px 40px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white }} />
          </div>
          <button onClick={() => setShowQuickAdd(true)} title="புது Medicine உடனே சேர்" style={{ width: 44, borderRadius: 14, border: 'none', background: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <Icon name="plus" size={18} color={C.white} />
          </button>
        </div>

        {filtered.map(item => (
          <div key={item.id} onClick={() => addToCart(item)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 14, padding: '13px 16px', marginBottom: 8, cursor: 'pointer', border: '1.5px solid #EEF0F4' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.name}</div>
                {SCHEDULE_INFO[item.schedule] && (
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '1px 6px', borderRadius: 20 }}>{item.schedule}</span>
                )}
              </div>
              <div style={{ fontSize: 10.5, color: '#A8AFBB', marginTop: 1, fontStyle: 'italic' }}>{item.composition}</div>
              <div style={{ fontSize: 11, color: C.grey, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Stock: {item.qty} · ₹{item.mrp}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 2, color: C.gold, fontWeight: 700 }}><Icon name="pin" size={10} color={C.gold} />{item.rack}</span>
              </div>
            </div>
            <div style={{ width: 30, height: 30, borderRadius: 9, background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={15} color={C.blue} />
            </div>
          </div>
        ))}

        {rxWarning && <PrescriptionModal item={rxWarning} onCancel={() => setRxWarning(null)} onConfirm={confirmRxAndAdd} />}
        {showAddCustomer && <AddCustomerModal onAdd={addNewCustomer} onClose={() => setShowAddCustomer(false)} />}
        {showAddDoctor && <AddDoctorModal onAdd={addNewDoctor} onClose={() => setShowAddDoctor(false)} />}
        {showQuickAdd && <AddProductModal onAdd={quickAddAndCart} onClose={() => setShowQuickAdd(false)} />}
      </div>

      {cart.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 16, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <div style={{ maxHeight: 110, overflowY: 'auto', marginBottom: 10 }}>
            {cart.map(item => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0' }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>{item.name}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button onClick={() => updateCartQty(item.id, -1)} style={qBtn}>−</button>
                  <span style={{ fontSize: 12, width: 16, textAlign: 'center' }}>{item.saleQty}</span>
                  <button onClick={() => updateCartQty(item.id, 1)} style={qBtn}>+</button>
                  <span style={{ fontSize: 12.5, fontWeight: 700, width: 46, textAlign: 'right' }}>₹{(item.mrp * item.saleQty).toFixed(0)}</span>
                  <button onClick={() => removeFromCart(item.id)} style={{ width: 22, height: 22, borderRadius: 6, border: 'none', background: '#FDEDEA', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                    <Icon name="x" size={11} color={C.coral} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 13, color: C.grey, fontWeight: 600 }}>Total</span>
            <span style={{ fontSize: 20, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif" }}>₹{cartTotal.toFixed(2)}</span>
          </div>
          <button onClick={finalizeBill} style={{ width: '100%', background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="printer" size={17} color={C.indigoDeep} /> Bill Print பண்ணு
          </button>
        </div>
      )}
    </div>
  );
}
const qBtn = { width: 24, height: 24, borderRadius: 7, border: `1px solid #DDE1EA`, background: C.white, cursor: 'pointer', fontSize: 13 };

// ============ INLINE ADD CUSTOMER (from Billing screen) ============
function AddCustomerModal({ onAdd, onClose }) {
  const [form, setForm] = useState({ name: '', age: '', phone: '' });
  const set = (k, v) => setForm({ ...form, [k]: v });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 250, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>புதிய Customer சேர்</div>
        <FieldInput label="பெயர் *" value={form.name} onChange={v => set('name', v)} placeholder="உதா: ராமு" />
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="வயது" value={form.age} onChange={v => set('age', v.replace(/[^0-9]/g, ''))} placeholder="45" flex numeric />
          <FieldInput label="Phone" value={form.phone} onChange={v => set('phone', v.replace(/[^0-9]/g, ''))} placeholder="9876543210" flex numeric />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!form.name} onClick={() => onAdd(form)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !form.name ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !form.name ? 'default' : 'pointer' }}>சேர்த்து Select பண்ணு</button>
        </div>
      </div>
    </div>
  );
}

// ============ INLINE ADD DOCTOR (from Billing screen) ============
function AddDoctorModal({ onAdd, onClose }) {
  const [form, setForm] = useState({ name: '', regNo: '', phone: '' });
  const set = (k, v) => setForm({ ...form, [k]: v });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 250, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>புதிய Doctor சேர்</div>
        <FieldInput label="Doctor பெயர் *" value={form.name} onChange={v => set('name', v)} placeholder="உதா: Dr. Anand MBBS" />
        <FieldInput label="Registration Number" value={form.regNo} onChange={v => set('regNo', v)} placeholder="உதா: TNMC-51234" />
        <FieldInput label="Phone" value={form.phone} onChange={v => set('phone', v.replace(/[^0-9]/g, ''))} placeholder="9876543210" />
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!form.name} onClick={() => onAdd(form)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !form.name ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !form.name ? 'default' : 'pointer' }}>சேர்த்து Select பண்ணு</button>
        </div>
      </div>
    </div>
  );
}

// ============ PRESCRIPTION CAPTURE (Photo required + Number optional) ============
function PrescriptionModal({ item, onCancel, onConfirm }) {
  const [photoData, setPhotoData] = useState(null);
  const [showCamera, setShowCamera] = useState(false);
  const [rxNumber, setRxNumber] = useState('');
  const photoTaken = !!photoData;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#FDEDEA', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
          <Icon name="alert" size={24} color={C.coral} />
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{SCHEDULE_INFO[item.schedule].label} மருந்து!</div>
        <div style={{ fontSize: 12.5, color: C.grey, lineHeight: 1.6, marginBottom: 4 }}>
          <b style={{ color: C.ink }}>{item.name}</b> — Prescription இருக்கா?
        </div>
        <div style={{ fontSize: 11, color: '#B0B8C4', marginBottom: 16 }}>{SCHEDULE_INFO[item.schedule].desc}</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Prescription Photo (கட்டாயம்)</div>
        {!photoTaken && (
          <button onClick={() => setShowCamera(true)} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '16px 10px', borderRadius: 14, border: `2px dashed ${C.blue}55`, background: '#EFF4FE', cursor: 'pointer', marginBottom: 14 }}>
            <Icon name="camera" size={20} color={C.blue} />
            <span style={{ fontSize: 12, fontWeight: 700, color: C.blue }}>Photo எடு / Gallery</span>
          </button>
        )}
        {photoTaken && (
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 14, background: C.mint, marginBottom: 14 }}>
            <img src={photoData} alt="prescription" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green, flex: 1 }}>Prescription Photo Save ஆனது!</span>
            <button onClick={() => setShowCamera(true)} style={{ background: 'none', border: 'none', color: C.blue, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>மாற்று</button>
          </div>
        )}
        {showCamera && (
          <CameraCaptureModal
            title="Prescription Photo எடு"
            onCapture={(dataUrl) => { setPhotoData(dataUrl); setShowCamera(false); }}
            onClose={() => setShowCamera(false)}
          />
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Prescription Number (Optional)</div>
        <input value={rxNumber} onChange={e => setRxNumber(e.target.value)} placeholder="உதா: RX-2026-0451"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 20 }} />

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!photoTaken}
            onClick={() => onConfirm({ photo: photoData, number: rxNumber })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !photoTaken ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !photoTaken ? 'default' : 'pointer' }}
          >Add பண்ணு</button>
        </div>
        {!photoTaken && <div style={{ fontSize: 10.5, color: '#C3C8D6', marginTop: 8, textAlign: 'center' }}>Photo எடுத்த பிறகுதான் Continue பண்ண முடியும்</div>}
      </div>
    </div>
  );
}

// ============ PRESCRIPTION → BILL (Photo + Manual Medicine Entry + Stock Match) ============
function PrescriptionBillScreen({ stock, onBack, onAddAllToCart }) {
  const [photoData, setPhotoData] = useState(null);
  const [showCamera, setShowCamera] = useState(false);
  const [medInput, setMedInput] = useState('');
  const [rxItems, setRxItems] = useState([]); // { name, matched: stockItem|null, editedPrice, qty }
  const photoTaken = !!photoData;

  const addMedicine = () => {
    if (!medInput.trim()) return;
    const matched = stock.find(s => s.name.toLowerCase().includes(medInput.trim().toLowerCase()));
    setRxItems([...rxItems, { key: Date.now(), name: medInput.trim(), matched: matched || null, editedPrice: matched ? matched.mrp : 0, qty: 1 }]);
    setMedInput('');
  };
  const removeItem = (key) => setRxItems(rxItems.filter(r => r.key !== key));
  const updatePrice = (key, price) => setRxItems(rxItems.map(r => r.key === key ? { ...r, editedPrice: price } : r));
  const updateQty = (key, delta) => setRxItems(rxItems.map(r => r.key === key ? { ...r, qty: Math.max(1, r.qty + delta) } : r));

  const total = rxItems.reduce((s, r) => s + r.editedPrice * r.qty, 0);
  const availableCount = rxItems.filter(r => r.matched).length;
  const unavailableCount = rxItems.filter(r => !r.matched).length;

  const handleAddAll = () => {
    const cartItems = rxItems.filter(r => r.matched).map(r => ({ ...r.matched, mrp: r.editedPrice, saleQty: r.qty, rxConfirmed: true, rxPhoto: photoData }));
    onAddAllToCart(cartItems);
  };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: rxItems.length ? 100 : 20 }}>
      <TopBar title="Prescription Bill" onBack={onBack} />
      <div style={{ padding: 16 }}>

        {!photoTaken && (
          <div onClick={() => setShowCamera(true)} style={{ border: `2.5px dashed ${C.orange}55`, borderRadius: 18, padding: '36px 20px', textAlign: 'center', cursor: 'pointer', background: '#FEF3E0', marginBottom: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', boxShadow: '0 6px 16px rgba(238,125,31,0.2)' }}>
              <Icon name="camera" size={26} color={C.orange} />
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink, marginBottom: 4 }}>Doctor Prescription Photo எடுங்க</div>
            <div style={{ fontSize: 11.5, color: C.grey }}>Reference-க்காக Save ஆகும்</div>
          </div>
        )}
        {photoTaken && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 14, background: C.mint, marginBottom: 18 }}>
            <img src={photoData} alt="prescription" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green, flex: 1 }}>Prescription Photo Save ஆனது</span>
            <button onClick={() => setShowCamera(true)} style={{ background: 'none', border: 'none', color: C.orange, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>மாற்று</button>
          </div>
        )}
        {showCamera && (
          <CameraCaptureModal
            title="Doctor Prescription Photo எடு"
            onCapture={(dataUrl) => { setPhotoData(dataUrl); setShowCamera(false); }}
            onClose={() => setShowCamera(false)}
          />
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Medicine பெயர்களை Type பண்ணுங்க</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <input value={medInput} onChange={e => setMedInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMedicine()}
            placeholder="உதா: Paracetamol"
            style={{ flex: 1, boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, background: C.white }} />
          <button onClick={addMedicine} style={{ width: 44, borderRadius: 12, border: 'none', background: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="plus" size={18} color={C.white} />
          </button>
        </div>

        {rxItems.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: C.green, background: C.mint, padding: '4px 10px', borderRadius: 20 }}>✓ {availableCount} Stock-ல் உண்டு</span>
            {unavailableCount > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: C.coral, background: '#FDEDEA', padding: '4px 10px', borderRadius: 20 }}>✕ {unavailableCount} இல்லை</span>}
          </div>
        )}

        {rxItems.map(r => (
          <div key={r.key} style={{ background: C.white, borderRadius: 14, padding: '13px 14px', marginBottom: 9, border: `1.5px solid ${r.matched ? '#EEF0F4' : C.coral + '44'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.matched ? r.matched.name : r.name}</div>
                {r.matched ? (
                  <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>Stock: {r.matched.qty} · {r.matched.composition}</div>
                ) : (
                  <div style={{ fontSize: 10.5, color: C.coral, marginTop: 2, fontWeight: 600 }}>Stock-ல் இல்லை — Available இல்லை</div>
                )}
              </div>
              <button onClick={() => removeItem(r.key)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={14} color="#C3C8D6" /></button>
            </div>

            {r.matched && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button onClick={() => updateQty(r.key, -1)} style={qBtn}>−</button>
                  <span style={{ fontSize: 12, width: 16, textAlign: 'center' }}>{r.qty}</span>
                  <button onClick={() => updateQty(r.key, 1)} style={qBtn}>+</button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
                  <span style={{ fontSize: 12, color: C.grey }}>₹</span>
                  <input type="number" value={r.editedPrice} onChange={e => updatePrice(r.key, Number(e.target.value))}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: 8, border: `1.5px solid #EEF0F4`, fontSize: 12.5, fontWeight: 700 }} />
                </div>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: C.indigo, width: 55, textAlign: 'right' }}>₹{(r.editedPrice * r.qty).toFixed(0)}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {rxItems.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 16, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: C.grey, fontWeight: 600 }}>Total ({availableCount} Available)</span>
            <span style={{ fontSize: 18, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif" }}>₹{total.toFixed(2)}</span>
          </div>
          <button disabled={availableCount === 0} onClick={handleAddAll} style={{ width: '100%', background: availableCount === 0 ? '#C3C8D6' : C.blue, color: C.white, border: 'none', borderRadius: 14, padding: '14px', fontSize: 14, fontWeight: 700, cursor: availableCount === 0 ? 'default' : 'pointer' }}>
            Available Items-ஐ Bill-ல் சேர்க்கவும்
          </button>
        </div>
      )}
    </div>
  );
}

// ============ STOCK — AI Category Grouping + Reorder Selection ============
const EXPIRY_WARNING_DAYS = 90; // 3 months

// Units sold per product across bills from the last 30 days — the basis
// for a demand-aware low-stock flag instead of one fixed magic number.
function computeSoldLast30Days(bills) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffISO = cutoff.toISOString().split('T')[0];
  const sold = {};
  bills.forEach(b => {
    if (b.dateISO && b.dateISO < cutoffISO) return;
    b.items.forEach(it => { sold[it.id] = (sold[it.id] || 0) + it.saleQty; });
  });
  return sold;
}

function StockScreen({ stock, bills, onBack, initialFilter, reorderList, addToReorder, removeFromReorder, updateReorder, suppliers, onAddSupplier, customers, onAddCustomer, onAddProduct, onUpdateStockQty, onUpdateProduct, onImportExcel, onSubmitWriteOff, onOpenWriteOffs }) {
  const [openCategory, setOpenCategory] = useState(null);
  const [showReorderCart, setShowReorderCart] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showExcelUpload, setShowExcelUpload] = useState(false);
  const [showManagePeople, setShowManagePeople] = useState(false);
  const [showWriteOff, setShowWriteOff] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState(initialFilter || null); // 'low' | 'expiring' | null
  const categories = [...new Set(stock.map(s => s.category))];
  const soldLast30 = computeSoldLast30Days(bills);
  const isLow = (item) => item.qty < (soldLast30[item.id] || 0);
  const expiryDays = (item) => Math.round((new Date(item.expiry) - new Date()) / 86400000);

  const searching = search.trim().length > 0;
  const flatFiltered = searching
    ? matchStock(stock, search)
    : quickFilter === 'low' ? stock.filter(isLow)
    : quickFilter === 'expiring' ? stock.filter(s => expiryDays(s) < EXPIRY_WARNING_DAYS)
    : null;

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: reorderList.length ? 90 : 20 }}>
      <TopBar title="Stock" onBack={onBack} />
      <div style={{ padding: 16 }}>

        <div style={{ position: 'relative', marginBottom: 12 }}>
          <div style={{ position: 'absolute', left: 14, top: 13 }}><Icon name="search" size={16} color={C.grey} /></div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Product பெயர் Search பண்ணுங்க..."
            style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px 12px 40px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white }} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
          <button onClick={() => setShowAddProduct(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: 'none', background: C.blue, color: C.white, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="plus" size={14} color={C.white} /> புதிய Product
          </button>
          <button onClick={() => setShowExcelUpload(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid ${C.green}44`, background: C.mint, color: C.green, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="upload" size={14} color={C.green} /> Excel Upload
          </button>
        </div>
        <button onClick={() => setShowManagePeople(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid ${C.indigo}33`, background: C.lavender, color: C.indigo, fontSize: 12, fontWeight: 700, cursor: 'pointer', marginBottom: 10 }}>
          <Icon name="handshake" size={14} color={C.indigo} /> Supplier / Customer சேர்க்க
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
          <button onClick={() => setShowWriteOff(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid ${C.coral}44`, background: '#FDEDEA', color: C.coral, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="trash" size={14} color={C.coral} /> Expired/Damage/Sample
          </button>
          <button onClick={onOpenWriteOffs} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, color: C.grey, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="grid" size={14} color={C.grey} /> Write-off List
          </button>
        </div>

        {!searching && quickFilter && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: C.lavender, borderRadius: 14, padding: '11px 14px', marginBottom: 14 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.indigo }}>{quickFilter === 'low' ? 'Low Stock Products' : 'Expiry Soon Products'} ({flatFiltered.length})</span>
            <button onClick={() => setQuickFilter(null)} style={{ background: 'none', border: 'none', color: C.indigo, fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>Clear ✕</button>
          </div>
        )}

        {!searching && !quickFilter && (
          <div style={{ background: C.lavender, borderRadius: 14, padding: '11px 14px', marginBottom: 14, fontSize: 11.5, color: '#4A4560' }}>
            🤖 AI Category-வாரியாக பிரிக்கப்பட்டுள்ளது — Category Click பண்ணா Products வரும்
          </div>
        )}

        {flatFiltered ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {flatFiltered.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '30px 0' }}>Products எதுவும் கிடைக்கவில்லை</div>}
            {flatFiltered.map(item => (
              <StockItemRow key={item.id} item={item} low={isLow(item)} days={expiryDays(item)}
                inReorder={!!reorderList.find(r => r.productId === item.id)}
                onEdit={() => setEditItem(item)} onToggleReorder={() => reorderList.find(r => r.productId === item.id) ? removeFromReorder(item.id) : addToReorder(item)} />
            ))}
          </div>
        ) : categories.map(cat => {
          const items = stock.filter(s => s.category === cat);
          const lowCount = items.filter(isLow).length;
          const isOpen = openCategory === cat;
          return (
            <div key={cat} style={{ marginBottom: 10 }}>
              <button onClick={() => setOpenCategory(isOpen ? null : cat)} style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 16px',
                borderRadius: 14, border: `1.5px solid ${isOpen ? CATEGORY_COLORS[cat] : '#EEF0F4'}`,
                background: isOpen ? CATEGORY_COLORS[cat] + '12' : C.white, cursor: 'pointer',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: CATEGORY_COLORS[cat] }} />
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{cat}</span>
                  <span style={{ fontSize: 10.5, color: C.grey }}>({items.length})</span>
                  {lowCount > 0 && <span style={{ fontSize: 9.5, fontWeight: 700, color: C.coral, background: '#FDEDEA', padding: '2px 7px', borderRadius: 20 }}>{lowCount} Low</span>}
                </div>
                <Icon name="arrow" size={15} color={isOpen ? CATEGORY_COLORS[cat] : '#C3C8D6'} />
              </button>

              {isOpen && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {items.map(item => (
                    <StockItemRow key={item.id} item={item} low={isLow(item)} days={expiryDays(item)}
                      inReorder={!!reorderList.find(r => r.productId === item.id)}
                      onEdit={() => setEditItem(item)} onToggleReorder={() => reorderList.find(r => r.productId === item.id) ? removeFromReorder(item.id) : addToReorder(item)} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {reorderList.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 14, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <button onClick={() => setShowReorderCart(true)} style={{ width: '100%', background: C.orange, color: C.white, border: 'none', borderRadius: 14, padding: '13px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="box" size={16} color={C.white} /> Reorder List பாருங்க ({reorderList.length} Products)
          </button>
        </div>
      )}

      {showReorderCart && <ReorderCartModal reorderList={reorderList} updateReorder={updateReorder} removeFromReorder={removeFromReorder} suppliers={suppliers} onClose={() => setShowReorderCart(false)} />}
      {showAddProduct && <AddProductModal onAdd={(p) => { onAddProduct(p); setShowAddProduct(false); }} onClose={() => setShowAddProduct(false)} />}
      {showExcelUpload && <ExcelUploadModal onClose={() => setShowExcelUpload(false)} onImport={(items) => { onImportExcel(items); setShowExcelUpload(false); }} />}
      {showManagePeople && <ManagePeopleModal suppliers={suppliers} onAddSupplier={onAddSupplier} customers={customers} onAddCustomer={onAddCustomer} onClose={() => setShowManagePeople(false)} />}
      {editItem && <EditProductModal item={editItem} onSave={(fields) => { onUpdateProduct(editItem.id, fields); setEditItem(null); }} onClose={() => setEditItem(null)} />}
      {showWriteOff && <WriteOffModal stock={stock} onSubmit={async (product, qty, reason, purchaseDate, note) => { await onSubmitWriteOff(product, qty, reason, purchaseDate, note); setShowWriteOff(false); }} onClose={() => setShowWriteOff(false)} />}
    </div>
  );
}

function StockItemRow({ item, low, days, inReorder, onEdit, onToggleReorder }) {
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: '12px 14px', border: `1.5px solid ${low ? C.coral + '44' : '#EEF0F4'}`, marginLeft: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>{item.name}</div>
          {SCHEDULE_INFO[item.schedule] && (
            <span style={{ fontSize: 9, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '1px 6px', borderRadius: 20 }}>{item.schedule}</span>
          )}
          <span style={{ fontSize: 9, fontWeight: 700, color: C.gold, background: '#FEF3E0', padding: '1px 6px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 2 }}>
            <Icon name="pin" size={9} color={C.gold} />{item.rack}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: low ? C.coral : C.ink }}>{item.qty} units</div>
          <button onClick={onEdit} style={{ width: 24, height: 24, borderRadius: 7, border: 'none', background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="edit" size={12} color={C.blue} />
          </button>
        </div>
      </div>
      <div style={{ fontSize: 10, color: '#A8AFBB', marginTop: 3, fontStyle: 'italic' }}>{item.composition}</div>
      <div style={{ fontSize: 10.5, color: days < EXPIRY_WARNING_DAYS ? C.coral : C.grey, marginTop: 3 }}>MFR: {item.mfr} · Batch: {item.batch} · Expiry: {item.expiry} {days < EXPIRY_WARNING_DAYS && '⚠️'}</div>
      <button onClick={onToggleReorder} style={{
        marginTop: 8, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px', borderRadius: 10,
        border: 'none', background: inReorder ? C.mint : '#FEF3E0', color: inReorder ? C.green : C.orange, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
      }}>
        {inReorder ? <><Icon name="check" size={13} color={C.green} /> Reorder List-ல் சேர்த்தாச்சு</> : <><Icon name="plus" size={13} color={C.orange} /> Reorder List-ல் சேர்</>}
      </button>
    </div>
  );
}

const WRITE_OFF_REASONS = ['Expired', 'Damaged', 'Sample Given', 'Other'];

// Records expired/damaged/sample-given stock as a real deduction from
// inventory, with a purchase-cost + lost-sales-value snapshot for the
// Write-off List's monthly loss report.
function WriteOffModal({ stock, onSubmit, onClose }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('Expired');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const suggestions = search.trim() && !selected ? matchStock(stock, search).slice(0, 8) : [];
  const pickProduct = (p) => { setSelected(p); setSearch(p.name); };
  const qtyNum = Number(qty);
  const canSubmit = selected && qtyNum > 0 && qtyNum <= selected.qty && !submitting;

  const handleSubmit = async () => {
    setSubmitting(true);
    await onSubmit(selected, qtyNum, reason, purchaseDate, note);
    setSubmitting(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Expired / Damaged / Sample Stock</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 16 }}>இதை Select பண்ணா Stock-ல் இருந்து Quantity கழிச்சு, Loss ஆக Record ஆகும்</div>

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Product *</div>
        <input value={search} onChange={e => { setSearch(e.target.value); setSelected(null); }} placeholder="Product பெயர் Type பண்ணுங்க..."
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 8 }} />
        {suggestions.length > 0 && (
          <div style={{ background: '#F7F7F9', borderRadius: 12, marginBottom: 12, overflow: 'hidden' }}>
            {suggestions.map(s => (
              <button key={s.id} onClick={() => pickProduct(s)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', borderBottom: '1px solid #EEF0F4' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{s.name}</span>
                <span style={{ fontSize: 11, color: C.grey }}>Stock: {s.qty}</span>
              </button>
            ))}
          </div>
        )}
        {selected && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.mint, borderRadius: 12, padding: '10px 14px', marginBottom: 12 }}>
            <Icon name="check" size={14} color={C.green} />
            <span style={{ fontSize: 12, fontWeight: 700, color: C.green, flex: 1 }}>{selected.name} — தற்போதைய Stock: {selected.qty}</span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Quantity *" value={qty} onChange={v => setQty(v.replace(/[^0-9]/g, ''))} flex numeric />
          <div style={{ flex: 1, marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Purchase Date (Optional)</div>
            <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
          </div>
        </div>
        {selected && qtyNum > selected.qty && <div style={{ fontSize: 11, color: C.coral, marginTop: -8, marginBottom: 12 }}>Stock-ல் இருக்குறதை விட Quantity அதிகமா இருக்கு</div>}

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Reason</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
          {WRITE_OFF_REASONS.map(r => (
            <button key={r} onClick={() => setReason(r)} style={{ padding: '8px 12px', borderRadius: 20, border: `1.5px solid ${reason === r ? C.coral : '#EEF0F4'}`, background: reason === r ? '#FDEDEA' : C.white, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', color: reason === r ? C.coral : C.grey }}>{r}</button>
          ))}
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>குறிப்பு (Note) — எத்தனை நாள் Move ஆகாம இருந்தது, ஏன் Waste ஆனது</div>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="உதா: 45 நாளா Sale ஆகாம Rack-ல் இருந்தது, Expiry ஆகிடுச்சு"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 18, fontFamily: 'inherit', resize: 'vertical' }} />

        {selected && qtyNum > 0 && qtyNum <= selected.qty && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.grey, marginBottom: 14, padding: '0 2px' }}>
            <span>Purchase Value Loss: <b style={{ color: C.coral }}>₹{(qtyNum * selected.rate).toFixed(2)}</b></span>
            <span>Sales Value Loss: <b style={{ color: C.coral }}>₹{(qtyNum * selected.mrp).toFixed(2)}</b></span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '13px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!canSubmit} onClick={handleSubmit} style={{ flex: 1, padding: '13px', borderRadius: 12, border: 'none', background: !canSubmit ? '#C3C8D6' : C.coral, color: C.white, fontSize: 13, fontWeight: 700, cursor: !canSubmit ? 'default' : 'pointer' }}>
            {submitting ? 'Save ஆகுது...' : 'Write-off பண்ணு'}
          </button>
        </div>
      </div>
    </div>
  );
}

function WriteOffListScreen({ writeOffs, onBack }) {
  const now = new Date();
  const thisMonth = writeOffs.filter(w => {
    if (!w.dateISO) return false;
    const d = new Date(w.dateISO);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const monthPurchaseLoss = thisMonth.reduce((s, w) => s + w.purchaseValue, 0);
  const monthSalesLoss = thisMonth.reduce((s, w) => s + w.salesValueLost, 0);
  const reasonIcon = { Expired: 'alert', Damaged: 'trash', 'Sample Given': 'gallery', Other: 'grid' };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Write-off List" onBack={onBack} />
      <div style={{ padding: 16 }}>
        <div style={{ background: `linear-gradient(135deg, ${C.indigo}, ${C.indigoDeep})`, borderRadius: 20, padding: 18, marginBottom: 16 }}>
          <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)', fontWeight: 600, marginBottom: 10 }}>இந்த மாதம் நஷ்டம் (This Month's Loss)</div>
          <div style={{ display: 'flex', gap: 16 }}>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, color: C.white, fontFamily: "'Baloo 2', sans-serif" }}>₹{monthPurchaseLoss.toFixed(0)}</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.65)' }}>Purchase Value</div>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, color: C.gold, fontFamily: "'Baloo 2', sans-serif" }}>₹{monthSalesLoss.toFixed(0)}</div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.65)' }}>Sales Value Lost</div>
            </div>
          </div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 8 }}>{thisMonth.length} Write-off Entries இந்த மாதம்</div>
        </div>

        {writeOffs.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '40px 0' }}>இன்னும் Write-off Entries இல்லை</div>}
        {writeOffs.map(w => (
          <div key={w.id} style={{ background: C.white, borderRadius: 14, padding: '13px 16px', marginBottom: 10, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 30, height: 30, borderRadius: 9, background: '#FDEDEA', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon name={reasonIcon[w.reason] || 'grid'} size={14} color={C.coral} />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{w.productName}</div>
                  <div style={{ fontSize: 10.5, color: C.grey }}>{w.reason} · {w.qty} units · {w.dateISO}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.coral }}>-₹{w.purchaseValue.toFixed(0)}</div>
                <div style={{ fontSize: 9.5, color: C.grey }}>Sales: ₹{w.salesValueLost.toFixed(0)}</div>
              </div>
            </div>
            {w.purchaseDate && <div style={{ fontSize: 10.5, color: C.grey, marginTop: 6 }}>வாங்கிய தேதி: {w.purchaseDate}</div>}
            {w.note && <div style={{ fontSize: 11, color: '#4A4560', marginTop: 6, fontStyle: 'italic', background: '#F7F7F9', borderRadius: 8, padding: '6px 10px' }}>{w.note}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Quick qty edit up top (the common daily action), with an expandable
// section below for editing every other product field.
function EditProductModal({ item, onSave, onClose }) {
  const [qty, setQty] = useState(item.qty);
  const [showMore, setShowMore] = useState(false);
  const [form, setForm] = useState({
    name: item.name, category: item.category || 'Other', composition: item.composition || '',
    mfr: item.mfr || '', batch: item.batch || '', hsn: item.hsn || '', pack: item.pack || '',
    mrp: item.mrp, rate: item.rate, gst: item.gst, expiry: item.expiry || '', schedule: item.schedule || 'None', rack: item.rack || '',
  });
  const set = (k, v) => setForm({ ...form, [k]: v });
  const valid = form.name && form.mrp !== '' && form.rate !== '';

  const handleSave = () => {
    onSave({
      qty: Number(qty), name: form.name, category: form.category, composition: form.composition,
      mfr: form.mfr, batch: form.batch, hsn: form.hsn, pack: form.pack,
      mrp: Number(form.mrp), rate: Number(form.rate), gst: Number(form.gst),
      expiry: form.expiry, schedule: form.schedule, rack: form.rack,
    });
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{item.name}</div>
        <div style={{ fontSize: 11.5, color: C.grey, marginBottom: 16 }}>Quantity Edit பண்ணுங்க</div>
        <input type="number" value={qty} onChange={e => setQty(e.target.value)} autoFocus
          style={{ width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 18, fontWeight: 700, textAlign: 'center', marginBottom: 14 }} />

        {!showMore ? (
          <button onClick={() => setShowMore(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'none', border: 'none', color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: '6px 0 18px' }}>
            <Icon name="edit" size={12} color={C.blue} /> மேலும் Details Edit பண்ணு
          </button>
        ) : (
          <div style={{ marginBottom: 6 }}>
            <FieldInput label="Product Name *" value={form.name} onChange={v => set('name', v)} />
            <CompositionField value={form.composition} onChange={v => set('composition', v)} productName={form.name} />
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Category</div>
            <select value={form.category} onChange={e => set('category', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12, background: C.white }}>
              {ALL_CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              <FieldInput label="MFR" value={form.mfr} onChange={v => set('mfr', v)} flex />
              <FieldInput label="Batch" value={form.batch} onChange={v => set('batch', v)} flex />
              <FieldInput label="Rack" value={form.rack} onChange={v => set('rack', v)} flex />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <FieldInput label="Pack" value={form.pack} onChange={v => set('pack', v)} flex />
              <FieldInput label="HSN Code" value={form.hsn} onChange={v => set('hsn', v)} flex />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <FieldInput label="GST %" value={String(form.gst)} onChange={v => set('gst', v.replace(/[^0-9]/g, ''))} flex numeric />
              <FieldInput label="Rate (Purchase) *" value={String(form.rate)} onChange={v => set('rate', v)} flex numeric />
              <FieldInput label="MRP *" value={String(form.mrp)} onChange={v => set('mrp', v)} flex numeric />
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Expiry Date</div>
            <input type="date" value={form.expiry} onChange={e => set('expiry', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12 }} />
            <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Schedule Type</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
              {['None', 'H', 'H1', 'X'].map(s => (
                <button key={s} onClick={() => set('schedule', s)} style={{ flex: 1, padding: '9px', borderRadius: 9, border: `1.5px solid ${form.schedule === s ? C.blue : '#EEF0F4'}`, background: form.schedule === s ? '#EFF4FE' : C.white, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', color: form.schedule === s ? C.blue : C.grey }}>{s}</button>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!valid} onClick={handleSave} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !valid ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !valid ? 'default' : 'pointer' }}>Save பண்ணு</button>
        </div>
      </div>
    </div>
  );
}

function AddProductModal({ onAdd, onClose }) {
  const [form, setForm] = useState({ name: '', category: 'Other', composition: '', mfr: '', batch: '', hsn: '', pack: '', qty: '', mrp: '', rate: '', gst: '5', expiry: '', schedule: 'None', rack: '' });
  const set = (k, v) => setForm({ ...form, [k]: v });
  const valid = form.name && form.qty && form.mrp && form.rate;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>புதிய Product சேர்</div>

        <FieldInput label="Product Name *" value={form.name} onChange={v => set('name', v)} placeholder="உதா: Dolo 650" />
        <CompositionField value={form.composition} onChange={v => set('composition', v)} productName={form.name} placeholder="உதா: Paracetamol (650mg)" />

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Category</div>
        <select value={form.category} onChange={e => set('category', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12, background: C.white }}>
          {ALL_CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>

        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="MFR" value={form.mfr} onChange={v => set('mfr', v)} placeholder="CIP" flex />
          <FieldInput label="Batch" value={form.batch} onChange={v => set('batch', v)} placeholder="PCM01" flex />
          <FieldInput label="Rack" value={form.rack} onChange={v => set('rack', v)} placeholder="A1" flex />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Pack" value={form.pack} onChange={v => set('pack', v)} placeholder="10S" flex />
          <FieldInput label="HSN Code" value={form.hsn} onChange={v => set('hsn', v)} placeholder="30049099" flex />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Quantity *" value={form.qty} onChange={v => set('qty', v.replace(/[^0-9]/g, ''))} placeholder="100" flex numeric />
          <FieldInput label="GST %" value={form.gst} onChange={v => set('gst', v.replace(/[^0-9]/g, ''))} placeholder="5" flex numeric />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Rate (Purchase) *" value={form.rate} onChange={v => set('rate', v)} placeholder="10.00" flex numeric />
          <FieldInput label="MRP *" value={form.mrp} onChange={v => set('mrp', v)} placeholder="15.00" flex numeric />
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Expiry Date</div>
        <input type="date" value={form.expiry} onChange={e => set('expiry', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12 }} />

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Schedule Type</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
          {['None', 'H', 'H1', 'X'].map(s => (
            <button key={s} onClick={() => set('schedule', s)} style={{ flex: 1, padding: '9px', borderRadius: 9, border: `1.5px solid ${form.schedule === s ? C.blue : '#EEF0F4'}`, background: form.schedule === s ? '#EFF4FE' : C.white, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', color: form.schedule === s ? C.blue : C.grey }}>{s}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '13px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!valid} onClick={() => onAdd({ ...form, qty: Number(form.qty), mrp: Number(form.mrp), rate: Number(form.rate), gst: Number(form.gst), catalogue: false })}
            style={{ flex: 1, padding: '13px', borderRadius: 12, border: 'none', background: !valid ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !valid ? 'default' : 'pointer' }}>
            Product சேர்க்கவும்
          </button>
        </div>
      </div>
    </div>
  );
}

// Real .xlsx/.csv parsing via SheetJS — matches columns case-insensitively
// against the stock schema, so any reasonable header spelling works.
function parseStockWorkbook(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File படிக்க முடியவில்லை'));
    reader.onload = (e) => {
      try {
        const workbook = XLSX.read(e.target.result, { type: 'binary' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        const fieldMap = { name: 'name', category: 'category', composition: 'composition', mfr: 'mfr', batch: 'batch', hsn: 'hsn', pack: 'pack', qty: 'qty', mrp: 'mrp', rate: 'rate', gst: 'gst', expiry: 'expiry', schedule: 'schedule', rack: 'rack' };
        const products = rows.map(row => {
          const normalized = {};
          for (const key of Object.keys(row)) normalized[key.trim().toLowerCase()] = row[key];
          const product = {};
          for (const [field] of Object.entries(fieldMap)) {
            product[field] = normalized[field] !== undefined ? normalized[field] : '';
          }
          product.qty = Number(product.qty) || 0;
          product.mrp = Number(product.mrp) || 0;
          product.rate = Number(product.rate) || 0;
          product.gst = Number(product.gst) || 0;
          product.category = product.category || 'Other';
          product.schedule = product.schedule || 'None';
          product.catalogue = false;
          return product;
        }).filter(p => p.name);
        resolve(products);
      } catch (err) {
        reject(new Error('Excel File படிக்க முடியவில்லை — Format சரியா இருக்கான்னு பாருங்க'));
      }
    };
    reader.readAsBinaryString(file);
  });
}

function ExcelUploadModal({ onClose, onImport }) {
  const [uploading, setUploading] = useState(false);
  const [parsedProducts, setParsedProducts] = useState(null);
  const [error, setError] = useState('');
  const fileInputRef = React.useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const products = await parseStockWorkbook(file);
      if (products.length === 0) throw new Error('Products எதுவும் கிடைக்கவில்லை — Column Headers சரி பாருங்க (name, qty, mrp, rate...)');
      setParsedProducts(products);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Excel Sheet Upload</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>Columns: name, category, composition, mfr, batch, hsn, pack, qty, mrp, rate, gst, expiry, schedule, rack</div>

        <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} style={{ display: 'none' }} />

        {!uploading && !parsedProducts && !error && (
          <div onClick={() => fileInputRef.current?.click()} style={{ border: `2px dashed ${C.green}55`, borderRadius: 16, padding: '30px 20px', textAlign: 'center', cursor: 'pointer', background: C.mint, marginBottom: 16 }}>
            <Icon name="upload" size={28} color={C.green} />
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, marginTop: 10 }}>Excel File Select பண்ணுங்க</div>
            <div style={{ fontSize: 10.5, color: C.grey, marginTop: 4 }}>.xlsx அல்லது .csv Format</div>
          </div>
        )}
        {uploading && (
          <div style={{ textAlign: 'center', padding: '24px 0', marginBottom: 16 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', border: `3px solid ${C.mint}`, borderTopColor: C.green, margin: '0 auto 12px', animation: 'spin 0.8s linear infinite' }} />
            <div style={{ fontSize: 12.5, color: C.grey }}>Products படிக்கிறோம்...</div>
          </div>
        )}
        {error && (
          <div style={{ background: '#FDEDEA', borderRadius: 14, padding: 14, marginBottom: 16, fontSize: 11.5, color: C.coral }}>{error}</div>
        )}
        {parsedProducts && (
          <div style={{ background: C.mint, borderRadius: 14, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Icon name="check" size={15} color={C.green} />
              <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green }}>{parsedProducts.length} Products கிடைச்சது!</span>
            </div>
            <div style={{ fontSize: 11, color: '#4A5A52' }}>{parsedProducts.slice(0, 3).map(p => p.name).join(', ')}{parsedProducts.length > 3 ? '...' : ''}</div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          {parsedProducts && (
            <button onClick={() => onImport(parsedProducts)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: C.green, color: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Stock-ல் சேர்க்கவும்</button>
          )}
        </div>
      </div>
    </div>
  );
}

function ManagePeopleModal({ suppliers, onAddSupplier, customers, onAddCustomer, onClose }) {
  const [tab, setTab] = useState('supplier');
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({ name: '', gstin: '', address: '', phone: '', age: '' });

  const submit = async () => {
    if (tab === 'supplier') await onAddSupplier({ name: form.name, gstin: form.gstin, address: form.address, phone: form.phone });
    else await onAddCustomer({ name: form.name, age: form.age, phone: form.phone });
    setForm({ name: '', gstin: '', address: '', phone: '', age: '' });
    setShowAddForm(false);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Supplier / Customer</div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button onClick={() => { setTab('supplier'); setShowAddForm(false); }} style={{ flex: 1, padding: '10px', borderRadius: 12, border: `1.5px solid ${tab === 'supplier' ? C.indigo : '#EEF0F4'}`, background: tab === 'supplier' ? C.lavender : C.white, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: tab === 'supplier' ? C.indigo : C.grey }}>Suppliers</button>
          <button onClick={() => { setTab('customer'); setShowAddForm(false); }} style={{ flex: 1, padding: '10px', borderRadius: 12, border: `1.5px solid ${tab === 'customer' ? C.indigo : '#EEF0F4'}`, background: tab === 'customer' ? C.lavender : C.white, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: tab === 'customer' ? C.indigo : C.grey }}>Customers</button>
        </div>

        {!showAddForm && (
          <>
            {tab === 'supplier' && suppliers.map(s => (
              <div key={s.id} style={{ background: '#F7F7F9', borderRadius: 12, padding: '11px 14px', marginBottom: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{s.name}</div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>GSTIN: {s.gstin} · {s.phone}</div>
              </div>
            ))}
            {tab === 'customer' && customers.map(c => (
              <div key={c.id} style={{ background: '#F7F7F9', borderRadius: 12, padding: '11px 14px', marginBottom: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{c.name} {c.age && `(${c.age})`}</div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>{c.phone}</div>
              </div>
            ))}
            <button onClick={() => setShowAddForm(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '12px', borderRadius: 12, border: `1.5px dashed ${C.blue}55`, background: '#EFF4FE', color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginTop: 10 }}>
              <Icon name="plus" size={14} color={C.blue} /> புதிய {tab === 'supplier' ? 'Supplier' : 'Customer'} சேர்
            </button>
          </>
        )}

        {showAddForm && (
          <>
            <FieldInput label="பெயர்" value={form.name} onChange={v => setForm({ ...form, name: v })} placeholder="பெயர்" />
            {tab === 'supplier' ? (
              <>
                <FieldInput label="GSTIN" value={form.gstin} onChange={v => setForm({ ...form, gstin: v })} placeholder="33ABCDE1234F1Z5" />
                <FieldInput label="Address" value={form.address} onChange={v => setForm({ ...form, address: v })} placeholder="ஊர்" />
              </>
            ) : (
              <FieldInput label="வயது" value={form.age} onChange={v => setForm({ ...form, age: v.replace(/[^0-9]/g, '') })} placeholder="வயது" />
            )}
            <FieldInput label="Phone" value={form.phone} onChange={v => setForm({ ...form, phone: v.replace(/[^0-9]/g, '') })} placeholder="9876543210" />
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button onClick={() => setShowAddForm(false)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
              <button disabled={!form.name} onClick={submit} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !form.name ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !form.name ? 'default' : 'pointer' }}>சேர்க்கவும்</button>
            </div>
          </>
        )}

        {!showAddForm && <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '16px 0 4px', cursor: 'pointer' }}>மூடு</button>}
      </div>
    </div>
  );
}

// Opens Google Calendar's "add event" page pre-filled — no OAuth/API key
// needed, the user just clicks Save on Google's own page for a real
// notification. Works with any Google account signed in in the browser.
function buildGoogleCalendarUrl(title, dateISO, details) {
  const start = dateISO.replace(/-/g, '');
  const endDate = new Date(dateISO);
  endDate.setDate(endDate.getDate() + 1);
  const end = endDate.toISOString().split('T')[0].replace(/-/g, '');
  const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${start}/${end}`, details });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function ReorderCartModal({ reorderList, updateReorder, removeFromReorder, suppliers, onClose }) {
  const [saved, setSaved] = useState(false);

  const handleSave = () => { setSaved(true); setTimeout(() => { setSaved(false); onClose(); }, 1300); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Order List — Reorder Plan</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>Quantity, Supplier, Reminder Date Set பண்ணுங்க</div>

        {!saved ? (
          <>
            {reorderList.map(r => (
              <div key={r.productId} style={{ background: '#F7F7F9', borderRadius: 14, padding: 14, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{r.name}</div>
                  <button onClick={() => removeFromReorder(r.productId)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><Icon name="x" size={14} color="#C3C8D6" /></button>
                </div>
                <div style={{ fontSize: 10.5, color: C.grey, marginBottom: 8 }}>தற்போதைய Stock: {r.currentQty} units</div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Order Quantity</div>
                    <input type="number" value={r.orderQty} onChange={e => updateReorder(r.productId, { orderQty: Number(e.target.value) })}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Reminder Date</div>
                    <input type="date" value={r.reminderDate} onChange={e => updateReorder(r.productId, { reminderDate: e.target.value })}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
                  </div>
                </div>

                <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Supplier</div>
                <select value={r.supplier} onChange={e => updateReorder(r.productId, { supplier: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, background: C.white, marginBottom: r.reminderDate ? 10 : 0 }}>
                  <option value="">Select பண்ணுங்க</option>
                  {suppliers.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                </select>
                {r.reminderDate && (
                  <a href={buildGoogleCalendarUrl(`Reorder: ${r.name}`, r.reminderDate, `${r.name} — ${r.orderQty} units order பண்ணணும்.${r.supplier ? ` Supplier: ${r.supplier}` : ''}`)}
                    target="_blank" rel="noopener noreferrer"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px', borderRadius: 10, background: '#EFF4FE', color: C.blue, fontSize: 11, fontWeight: 700, textDecoration: 'none' }}>
                    <Icon name="calendar" size={12} color={C.blue} /> Google Calendar-ல் Reminder சேர்
                  </a>
                )}
              </div>
            ))}

            {(() => {
              const supplierGroups = reorderList.reduce((acc, r) => {
                if (!r.supplier) return acc;
                (acc[r.supplier] = acc[r.supplier] || []).push(r);
                return acc;
              }, {});
              const supplierNames = Object.keys(supplierGroups);
              if (supplierNames.length === 0) return null;
              return (
                <>
                  <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 14.5, fontWeight: 700, color: C.ink, margin: '20px 0 10px' }}>Supplier-வாரியாக Order Summary</div>
                  <div style={{ fontSize: 11, color: C.grey, marginBottom: 12 }}>ஒரு Supplier-க்கு ஒரே Call-ல் எல்லா Products-ஐயும் Order பண்ண, ஒரே Reminder Button பயன்படுத்துங்க</div>
                  {supplierNames.map(supplierName => {
                    const items = supplierGroups[supplierName];
                    const datedItems = items.filter(it => it.reminderDate);
                    const earliestDate = datedItems.length > 0 ? datedItems.map(it => it.reminderDate).sort()[0] : '';
                    const detailsText = items.map(it => `${it.name} — ${it.orderQty} units`).join('\n');
                    return (
                      <div key={supplierName} style={{ background: C.lavender, borderRadius: 14, padding: 14, marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                          <Icon name="truck" size={14} color={C.indigo} />
                          <div style={{ fontSize: 13, fontWeight: 700, color: C.indigo }}>{supplierName}</div>
                        </div>
                        {items.map(it => (
                          <div key={it.productId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: C.ink, padding: '3px 0' }}>
                            <span>{it.name}</span><span style={{ fontWeight: 700 }}>{it.orderQty} units</span>
                          </div>
                        ))}
                        {earliestDate ? (
                          <a href={buildGoogleCalendarUrl(`Reorder: ${supplierName}`, earliestDate, `${supplierName} இடம் இருந்து இந்த Products Order பண்ணணும்:\n${detailsText}`)}
                            target="_blank" rel="noopener noreferrer"
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px', borderRadius: 10, background: C.blue, color: C.white, fontSize: 11.5, fontWeight: 700, textDecoration: 'none', marginTop: 10 }}>
                            <Icon name="calendar" size={13} color={C.white} /> {supplierName}-க்கு ஒரே Reminder சேர் ({items.length} Products)
                          </a>
                        ) : (
                          <div style={{ fontSize: 10.5, color: C.grey, marginTop: 8, textAlign: 'center' }}>மேலே இந்த Supplier-ன் ஒரு Product-க்காவது Reminder Date Set பண்ணுங்க</div>
                        )}
                      </div>
                    );
                  })}
                </>
              );
            })()}

            <button onClick={handleSave} style={{ width: '100%', background: C.orange, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 6 }}>
              Order Plan Save + Reminder Set
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 18 }}>
            <Icon name="check" size={18} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Reminder Set ஆனது!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

// ============ REPORTS + PROFIT/LOSS DASHBOARD (with expenses) ============
function ReportsScreen({ bills, stock, expenses, onAddExpense, onRemoveExpense, manualSales, addManualSale, removeManualSale, onBack, onOpenA4, onOpenReports, deleteBill, updateBillItemQty, purchases, companyProfile }) {
  const [editBillTarget, setEditBillTarget] = useState(null);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showSalesForm, setShowSalesForm] = useState(false);

  // This screen is "today": today's bills and manual sales (India time) against today's share of expenses.
  const today = istToday();
  const todayBills = bills.filter(b => recordIstDay(b) === today);
  const todayManual = manualSales.filter(m => manualSaleIstDay(m) === today);
  const billSales = todayBills.reduce((s, b) => s + b.total, 0);
  const manualSalesTotal = todayManual.reduce((s, m) => s + m.amount, 0);
  const totalSales = billSales + manualSalesTotal;
  const stockValue = stock.reduce((s, x) => s + x.qty * x.rate, 0);

  const billCogs = todayBills.reduce((sum, b) => sum + b.items.reduce((s, it) => {
    const stockItem = stock.find(x => x.id === it.id);
    return s + (stockItem ? stockItem.rate * it.saleQty : it.mrp * 0.75 * it.saleQty);
  }, 0), 0);
  const manualCogs = manualSalesTotal * 0.75; // estimated cost ratio for manually entered sales
  const cogs = billCogs + manualCogs;
  const grossProfit = totalSales - cogs;

  // Normalize all expenses to "today's share"
  const dailyExpenseTotal = expenses.reduce((s, e) => s + (e.freq === 'monthly' ? e.amount / 30 : e.amount), 0);
  const monthlyExpenseTotal = expenses.reduce((s, e) => s + (e.freq === 'monthly' ? e.amount : e.amount * 30), 0);
  const netProfit = grossProfit - dailyExpenseTotal;
  const netMarginPct = totalSales > 0 ? (netProfit / totalSales * 100) : 0;

  // Real sales for the last 7 days (today last)
  const trend = Array.from({ length: 7 }, (_, i) => {
    const day = istDay(new Date(Date.now() - (6 - i) * 86400000));
    return bills.filter(b => recordIstDay(b) === day).reduce((s, b) => s + b.total, 0);
  });
  const trendMax = Math.max(...trend, 1);

  const addExpense = (exp) => { onAddExpense(exp); setShowExpenseForm(false); };
  const removeExpense = (id) => onRemoveExpense(id);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Reports & Profit/Loss" onBack={onBack} right={
        <button onClick={() => setShowShare(true)} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon name="share" size={16} color={C.indigo} />
        </button>
      } />
      <div style={{ padding: 16 }}>
        <button onClick={onOpenReports} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, background: C.white, border: `1.5px solid ${C.blue}44`, borderRadius: 16, padding: '13px 14px', marginBottom: 14, cursor: 'pointer', textAlign: 'left', boxShadow: '0 4px 14px rgba(66,133,241,0.12)' }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="calendar" size={18} color={C.blue} /></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>எல்லா Reports-உம் (தேதி வாரியாக)</div>
            <div style={{ fontSize: 11, color: C.grey }}>Sales, Purchase, Customer, Stock, Schedule · Dashboard · Excel / PDF</div>
          </div>
          <Icon name="arrow" size={16} color={C.blue} />
        </button>

        {/* Net Profit hero card with mini trend */}
        <div style={{ background: `linear-gradient(135deg, ${C.indigo}, ${C.indigoDeep})`, borderRadius: 20, padding: 20, marginBottom: 14, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -20, right: -20, width: 90, height: 90, borderRadius: '50%', background: 'rgba(240,166,35,0.15)' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Icon name="trend" size={16} color={C.gold} />
                <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>நிகர லாபம் (Net Profit)</span>
              </div>
              <div style={{ fontSize: 30, fontWeight: 800, color: netProfit >= 0 ? C.white : '#FF9B8F', fontFamily: "'Baloo 2', sans-serif" }}>
                {netProfit >= 0 ? '₹' : '-₹'}{Math.abs(netProfit).toFixed(0)}
              </div>
              <div style={{ fontSize: 12, color: C.gold, fontWeight: 700, marginTop: 2 }}>{netMarginPct.toFixed(1)}% Net Margin</div>
            </div>
            {/* Mini 7-bar trend */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 50 }}>
              {trend.map((v, i) => (
                <div key={i} style={{
                  width: 7, height: Math.max(6, (v / trendMax) * 50), borderRadius: 3,
                  background: i === trend.length - 1 ? C.gold : 'rgba(255,255,255,0.35)',
                }} />
              ))}
            </div>
          </div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 10, position: 'relative' }}>கடந்த 7 நாட்கள் Trend · இன்று Highlight</div>
        </div>

        {/* Sales - Expense - Profit breakdown */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
          <StatBox label={`இன்று Sales${manualSalesTotal > 0 ? ' (+Manual)' : ''}`} value={`₹${totalSales.toFixed(0)}`} accent={C.blue} icon="trend" />
          <StatBox label="Purchase Cost" value={`₹${cogs.toFixed(0)}`} accent={C.orange} icon="box" />
          <StatBox label="இன்று Expense" value={`₹${dailyExpenseTotal.toFixed(0)}`} accent={C.coral} icon="money" />
          <StatBox label="Stock Value" value={`₹${stockValue.toFixed(0)}`} accent={C.green} icon="box" />
        </div>

        {/* Monthly overview strip */}
        <div style={{ background: C.white, borderRadius: 16, border: '1.5px solid #EEF0F4', padding: '14px 16px', marginBottom: 14 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>மாத மதிப்பீடு (Monthly Estimate)</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0' }}>
            <span style={{ color: C.grey }}>Sales × 30</span><span style={{ fontWeight: 700 }}>₹{(totalSales * 30).toFixed(0)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0' }}>
            <span style={{ color: C.grey }}>மொத்த Monthly Expense</span><span style={{ fontWeight: 700, color: C.coral }}>₹{monthlyExpenseTotal.toFixed(0)}</span>
          </div>
          <div style={{ height: 1, background: '#EEF0F4', margin: '6px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span style={{ fontWeight: 700 }}>மதிப்பீடு நிகர லாபம்/மாதம்</span>
            <span style={{ fontWeight: 800, color: C.green }}>₹{((totalSales * 30) - cogs * 30 - monthlyExpenseTotal).toFixed(0)}</span>
          </div>
        </div>

        {/* Expenses list */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey }}>Expenses</div>
          <button onClick={() => setShowExpenseForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#EFF4FE', border: 'none', borderRadius: 20, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, color: C.blue, cursor: 'pointer' }}>
            <Icon name="plus" size={12} color={C.blue} /> Expense சேர்
          </button>
        </div>
        {expenses.map(e => (
          <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 12, padding: '11px 14px', marginBottom: 7, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: '#FEF3E0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={e.icon} size={14} color={C.orange} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{e.type}</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>{e.freq === 'monthly' ? 'மாதம்' : 'தினமும்'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.coral }}>₹{e.amount}</div>
              <button onClick={() => removeExpense(e.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={13} color="#C3C8D6" /></button>
            </div>
          </div>
        ))}

        {/* Manual Sales Entry */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey }}>Manual Sales Entry</div>
          <button onClick={() => setShowSalesForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.mint, border: 'none', borderRadius: 20, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, color: C.green, cursor: 'pointer' }}>
            <Icon name="plus" size={12} color={C.green} /> Sales சேர்
          </button>
        </div>
        {manualSales.length === 0 && (
          <div style={{ fontSize: 11.5, color: '#B0B8C4', textAlign: 'center', padding: '10px 0 16px' }}>Bill போடாம நேரடியா Sales Amount பதிவிட "Sales சேர்" Click பண்ணுங்க</div>
        )}
        {manualSales.map(m => (
          <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 12, padding: '11px 14px', marginBottom: 7, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="calendar" size={14} color={C.green} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m.date}</div>
                {m.note && <div style={{ fontSize: 10.5, color: C.grey }}>{m.note}</div>}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.green }}>₹{m.amount}</div>
              <button onClick={() => removeManualSale(m.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={13} color="#C3C8D6" /></button>
            </div>
          </div>
        ))}

        <button onClick={onOpenA4} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.white, border: `1.5px solid ${C.indigo}33`, borderRadius: 14, padding: '13px', fontSize: 13.5, fontWeight: 700, color: C.indigo, cursor: 'pointer', margin: '18px 0' }}>
          <Icon name="printer" size={16} color={C.indigo} /> A4 Report Print பண்ணு
        </button>

        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey, marginBottom: 10 }}>சமீபத்திய Bills</div>
        {bills.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '30px 0' }}>இன்னும் Bills இல்லை</div>}
        {bills.map(b => (
          <div key={b.id} style={{ background: C.white, borderRadius: 12, padding: '12px 16px', marginBottom: 8, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{b.id}{b.customerName ? ` · ${b.customerName}` : ''}</div>
                <div style={{ fontSize: 11, color: C.grey }}>{b.doctor} · {b.date} {b.time}</div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: C.indigo }}>₹{b.total.toFixed(2)}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button onClick={() => setEditBillTarget(b.id)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '7px', borderRadius: 9, border: 'none', background: '#EFF4FE', color: C.blue, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                <Icon name="edit" size={11} color={C.blue} /> Modify
              </button>
              <button onClick={() => { if (window.confirm(`${b.id} Bill-ஐ Delete பண்ணலாமா? Stock Quantity Restore ஆகும்.`)) deleteBill(b.id); }} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '7px', borderRadius: 9, border: 'none', background: '#FDEDEA', color: C.coral, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                <Icon name="trash" size={11} color={C.coral} /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {editBillTarget && (
        <EditBillModal bill={bills.find(b => b.id === editBillTarget)} updateBillItemQty={updateBillItemQty} onClose={() => setEditBillTarget(null)} companyProfile={companyProfile} />
      )}
      {showExpenseForm && <ExpenseFormModal onAdd={addExpense} onClose={() => setShowExpenseForm(false)} />}
      {showSalesForm && <SalesEntryModal onAdd={(e) => { addManualSale(e); setShowSalesForm(false); }} onClose={() => setShowSalesForm(false)} />}
      {showShare && <ShareReportModal onClose={() => setShowShare(false)} netProfit={netProfit} totalSales={totalSales} />}
    </div>
  );
}

// ============ EDIT PRINTED BILL — Modify Quantities ============
// `bill` is looked up live from the parent's `bills` array each render (by id),
// so quantity changes reflect immediately instead of showing a stale snapshot.
function EditBillModal({ bill, updateBillItemQty, onClose, companyProfile }) {
  const [showPrint, setShowPrint] = useState(false);
  const [printMode, setPrintMode] = useState('bluetooth');
  if (!bill) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{bill.id} — Bill Modify பண்ணு</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 16 }}>{bill.customerName || 'Walk-in Customer'} · {bill.date}</div>

        {bill.items.map((it, idx) => (
          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F7F7F9', borderRadius: 12, padding: '11px 14px', marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{it.name}</div>
              <div style={{ fontSize: 10.5, color: C.grey }}>₹{it.mrp} × {it.saleQty} = ₹{(it.mrp * it.saleQty).toFixed(2)}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button onClick={() => updateBillItemQty(bill.id, idx, it.saleQty - 1)} style={qBtn}>−</button>
              <span style={{ fontSize: 13, width: 18, textAlign: 'center', fontWeight: 700 }}>{it.saleQty}</span>
              <button onClick={() => updateBillItemQty(bill.id, idx, it.saleQty + 1)} style={qBtn}>+</button>
            </div>
          </div>
        ))}
        {bill.items.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 12.5, padding: '16px 0' }}>எல்லா Items-உம் Remove ஆயிடுச்சு</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0 4px', fontSize: 15, fontWeight: 800 }}>
          <span>New Total</span><span style={{ color: C.indigo }}>₹{bill.total.toFixed(2)}</span>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <button onClick={() => setShowPrint(true)} disabled={bill.items.length === 0} style={{ flex: 1, background: bill.items.length === 0 ? '#C3C8D6' : C.indigo, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: bill.items.length === 0 ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="printer" size={16} color={C.white} /> Print
          </button>
          <button onClick={onClose} style={{ flex: 1, background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>முடிந்தது</button>
        </div>
      </div>
      {showPrint && (
        <PrintPreviewModal bill={bill} printMode={printMode} setPrintMode={setPrintMode} onClose={() => setShowPrint(false)} companyProfile={companyProfile} />
      )}
    </div>
  );
}

function StatBox({ label, value, accent, icon }) {
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: '13px 14px', border: '1.5px solid #EEF0F4', borderLeft: `3px solid ${accent}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        {icon && <Icon name={icon} size={11} color={accent} />}
        <div style={{ fontSize: 10.5, color: C.grey, fontWeight: 600 }}>{label}</div>
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, fontFamily: "'Baloo 2', sans-serif" }}>{value}</div>
    </div>
  );
}

function SalesEntryModal({ onAdd, onClose }) {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Manual Sales பதிவு</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>Bill போடாம மொத்த Sales Amount பதிவு பண்ணுங்க</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி</div>
        <input type="date" value={date} onChange={e => setDate(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>மொத்த Sales Amount (₹)</div>
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" inputMode="numeric"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>குறிப்பு (Optional)</div>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="உதா: மதியம் Cash Sales"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 20 }} />

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!amount}
            onClick={() => onAdd({ date: new Date(date).toLocaleDateString('ta-IN'), amount: Number(amount), note })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !amount ? '#C3C8D6' : C.green, color: C.white, fontSize: 13, fontWeight: 700, cursor: !amount ? 'default' : 'pointer' }}
          >பதிவு செய்</button>
        </div>
      </div>
    </div>
  );
}

function ExpenseFormModal({ onAdd, onClose }) {
  const [type, setType] = useState('');
  const [amount, setAmount] = useState('');
  const [freq, setFreq] = useState('monthly');
  const presets = ['கடை வாடகை', 'சம்பளம் (Staff)', 'மின்சாரம்', 'Transport', 'இதர செலவுகள்'];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 16 }}>புதிய Expense சேர்</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>வகை (Type)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {presets.map(p => (
            <button key={p} onClick={() => setType(p)} style={{ fontSize: 11, padding: '6px 10px', borderRadius: 20, border: `1.5px solid ${type === p ? C.blue : '#EEF0F4'}`, background: type === p ? '#EFF4FE' : C.white, color: type === p ? C.blue : C.grey, cursor: 'pointer', fontWeight: 600 }}>{p}</button>
          ))}
        </div>
        <input value={type} onChange={e => setType(e.target.value)} placeholder="அல்லது Type செய்யவும்"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தொகை (₹)</div>
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" inputMode="numeric"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>எப்போதும்</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <button onClick={() => setFreq('daily')} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${freq === 'daily' ? C.blue : '#EEF0F4'}`, background: freq === 'daily' ? '#EFF4FE' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', color: freq === 'daily' ? C.blue : C.grey }}>தினமும்</button>
          <button onClick={() => setFreq('monthly')} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${freq === 'monthly' ? C.blue : '#EEF0F4'}`, background: freq === 'monthly' ? '#EFF4FE' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', color: freq === 'monthly' ? C.blue : C.grey }}>மாதம்</button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!type || !amount}
            onClick={() => onAdd({ type, amount: Number(amount), freq, icon: 'money' })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: (!type || !amount) ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: (!type || !amount) ? 'default' : 'pointer' }}
          >சேர்க்கவும்</button>
        </div>
      </div>
    </div>
  );
}

function ShareReportModal({ onClose, netProfit, totalSales }) {
  const [sent, setSent] = useState(false);
  const handleAction = () => { setSent(true); setTimeout(() => { setSent(false); onClose(); }, 1300); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Report Share பண்ணு</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 4 }}>இன்று Sales ₹{totalSales.toFixed(0)} · Net Profit ₹{netProfit.toFixed(0)}</div>
        <div style={{ fontSize: 11, color: '#B0B8C4', marginBottom: 20 }}>ஆடிட்டருக்கு அனுப்ப அல்லது Save பண்ண Select பண்ணுங்க</div>

        {!sent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <ShareOption icon="share" label="ஆடிட்டருக்கு WhatsApp அனுப்பு" sub="PDF ஆக Share ஆகும்" onClick={handleAction} color={C.green} />
            <ShareOption icon="share" label="Email மூலம் அனுப்பு" sub="ஆடிட்டர் Email-க்கு" onClick={handleAction} color={C.blue} />
            <ShareOption icon="download" label="PDF Download பண்ணு" sub="Phone-ல் Save ஆகும்" onClick={handleAction} color={C.indigo} />
            <ShareOption icon="grid" label="Excel/CSV Download" sub="Accounting-க்கு ஏற்றது" onClick={handleAction} color={C.orange} />
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 18 }}>
            <Icon name="check" size={18} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Ready ஆகிவிட்டது!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '16px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

function ShareOption({ icon, label, sub, onClick, color }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: '1.5px solid #EEF0F4', background: C.white, cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 38, height: 38, borderRadius: 11, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={color} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 11, color: C.grey }}>{sub}</div>
      </div>
      <Icon name="arrow" size={15} color="#C3C8D6" />
    </button>
  );
}

// ============ PRINT PREVIEW (thermal receipt) ============
function PrintPreviewModal({ bill, printMode, setPrintMode, onClose, companyProfile }) {
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);
  const [printError, setPrintError] = useState('');
  const [paperSize, setPaperSize] = useState(['a4', 'half', 'thermal'].includes(companyProfile?.billPaper) ? companyProfile.billPaper : 'thermal'); // a4, half, thermal
  const PAPER_SIZES = [
    { key: 'a4', label: 'A4 Landscape', sub: '297 × 210mm' },
    { key: 'half', label: 'Half A4 (A5)', sub: '210 × 148mm' },
    { key: 'thermal', label: 'Thermal Roll', sub: '80mm / 58mm' },
  ];

  const handlePrint = async () => {
    setPrintError('');
    if (paperSize !== 'thermal') {
      window.print();
      setPrinted(true);
      return;
    }
    setPrinting(true);
    try {
      const payload = buildReceiptEscPos(bill, companyProfile);
      if (printMode === 'bluetooth') await printViaBluetooth(payload);
      else await printViaUsb(payload);
      setPrinted(true);
    } catch (err) {
      if (err.name === 'NotFoundError') {
        // User cancelled the device picker — not a real error, just let them retry.
      } else {
        setPrintError(err.message || String(err));
      }
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: C.cream, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ width: 60, height: 60, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
            <Icon name="check" size={26} color={C.green} />
          </div>
          <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700 }}>Bill Ready! ₹{bill.total.toFixed(2)}</div>
        </div>

        {paperSize === 'thermal' ? (
          <div id="receipt-printable-area" style={{ background: C.white, borderRadius: 4, padding: '20px 18px', fontFamily: 'monospace', fontSize: 12, maxWidth: 280, margin: '0 auto 20px' }}>
            <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 13 }}>{companyProfile?.name || 'Pharmacy'}</div>
            {companyProfile?.tagline && <div style={{ textAlign: 'center', fontSize: 9.5, color: '#888' }}>{companyProfile.tagline}</div>}
            {shopHeaderLines(companyProfile).map((line, i) => <div key={i} style={{ textAlign: 'center', fontSize: 9.5, color: '#666' }}>{line}</div>)}
            <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
            <div>Bill: {bill.id} · {bill.date}</div>
            {bill.customerName && <div>Customer: {bill.customerName}{bill.customerAge ? ` (${bill.customerAge} yrs)` : ''}</div>}
            <div>{bill.doctor}</div>
            <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
            {bill.items.map((it, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{it.name} x{it.saleQty}{it.schedule && it.schedule !== 'None' ? ` [${it.schedule}]` : ''}</span><span>₹{(it.mrp * it.saleQty).toFixed(0)}</span></div>
            ))}
            <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#666' }}><span>CGST</span><span>₹{billGst(bill).cgst.toFixed(2)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#666' }}><span>SGST</span><span>₹{billGst(bill).sgst.toFixed(2)}</span></div>
            <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>TOTAL</span><span>₹{bill.total.toFixed(2)}</span></div>
            {companyProfile?.pharmacistName && <div style={{ fontSize: 10, color: '#666', marginTop: 6 }}>Pharmacist: {companyProfile.pharmacistName}</div>}
          </div>
        ) : (
          <div id="receipt-printable-area" style={{ background: C.white, borderRadius: 8, padding: paperSize === 'half' ? '18px 20px' : '24px 28px', margin: '0 auto 20px', boxShadow: '0 4px 16px rgba(0,0,0,0.08)', fontFamily: "'Poppins', sans-serif" }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: `3px solid ${C.indigo}`, paddingBottom: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: paperSize === 'half' ? 15 : 18, fontWeight: 700, color: C.indigo }}>{companyProfile?.name || 'Pharmacy'}</div>
                <div style={{ fontSize: 10, color: C.grey }}>{shopHeaderLines(companyProfile).join(' · ')}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>Bill: {bill.id}</div>
                <div style={{ fontSize: 10, color: C.grey }}>{bill.date} · {bill.time}</div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: C.grey, marginBottom: 12 }}>
              <span>Customer: <b style={{ color: C.ink }}>{bill.customerName || 'Walk-in'}{bill.customerAge ? ` (${bill.customerAge}y)` : ''}</b></span>
              <span>{bill.doctor}</span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, marginBottom: 12 }}>
              <thead><tr style={{ background: C.lavender }}>{['Item', 'Qty', 'MRP', 'Amount'].map(h => <th key={h} style={{ padding: '6px 8px', textAlign: h === 'Item' ? 'left' : 'right', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
              <tbody>{bill.items.map((it, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #EEF0F4' }}>
                  <td style={{ padding: '6px 8px' }}>{it.name}{it.schedule && it.schedule !== 'None' ? ` [${it.schedule}]` : ''}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>{it.saleQty}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹{it.mrp}</td>
                  <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹{(it.mrp * it.saleQty).toFixed(2)}</td>
                </tr>
              ))}</tbody>
            </table>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end', fontSize: 11.5 }}>
              <div style={{ display: 'flex', gap: 20, color: C.grey }}><span>CGST</span><span>₹{billGst(bill).cgst.toFixed(2)}</span></div>
              <div style={{ display: 'flex', gap: 20, color: C.grey }}><span>SGST</span><span>₹{billGst(bill).sgst.toFixed(2)}</span></div>
              <div style={{ display: 'flex', gap: 20, fontWeight: 800, fontSize: 14, color: C.indigo, marginTop: 4 }}><span>TOTAL</span><span>₹{bill.total.toFixed(2)}</span></div>
            </div>
            <div style={{ marginTop: 16, fontSize: 9.5, color: C.grey, textAlign: 'center' }}>{companyProfile?.tagline || 'உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு'}</div>
          </div>
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8, paddingLeft: 4 }}>① Paper / Print Size</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
          {PAPER_SIZES.map(p => (
            <button key={p.key} onClick={() => setPaperSize(p.key)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', borderRadius: 14, border: `1.5px solid ${paperSize === p.key ? C.blue : '#EEF0F4'}`, background: paperSize === p.key ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: paperSize === p.key ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="printer" size={14} color={paperSize === p.key ? C.white : C.grey} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{p.label}</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>{p.sub}</div>
              </div>
              {paperSize === p.key && <Icon name="check" size={14} color={C.blue} />}
            </button>
          ))}
        </div>

        {paperSize === 'thermal' && (
          <>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8, paddingLeft: 4 }}>② Printer Connection எப்படி?</div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
              <PrintOption active={printMode === 'bluetooth'} icon="bluetooth" label="Bluetooth" sub="Wireless Printer" onClick={() => setPrintMode('bluetooth')} />
              <PrintOption active={printMode === 'usb'} icon="usb" label="USB Cable" sub="Wired Printer" onClick={() => setPrintMode('usb')} />
            </div>
          </>
        )}

        {printError && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#FDEDEA', borderRadius: 14, padding: '12px 14px', marginBottom: 12 }}>
            <Icon name="alert" size={16} color={C.coral} />
            <span style={{ fontSize: 11.5, color: C.coral, lineHeight: 1.5 }}>{printError}</span>
          </div>
        )}
        {!printed ? (
          <button onClick={handlePrint} disabled={printing} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 16, padding: 15, fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: printing ? 0.7 : 1 }}>
            {printing ? (printMode === 'bluetooth' ? 'Bluetooth Device தேடுது...' : 'USB Device தேடுது...') : 'Print பண்ணு'}
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 15 }}>
            <Icon name="check" size={16} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Print வெற்றி!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #receipt-printable-area, #receipt-printable-area * { visibility: visible; }
          #receipt-printable-area { position: absolute; top: 0; left: 0; width: 100%; box-shadow: none !important; }
          @page { size: ${paperSize === 'half' ? 'A5' : 'A4'} landscape; margin: 10mm; }
        }
      `}</style>
    </div>
  );
}

function PrintOption({ active, icon, label, sub, onClick }) {
  return (
    <button onClick={onClick} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '13px', borderRadius: 14, border: `1.5px solid ${active ? C.blue : '#EEF0F4'}`, background: active ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
      <Icon name={icon} size={18} color={active ? C.blue : C.grey} />
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 10, color: C.grey }}>{sub}</div>
      </div>
    </button>
  );
}

// ============ ONLINE CATALOGUE (Social Media Product Showcase) ============
function CatalogueScreen({ stock, onToggleCatalogue, onUpdateImage, onBack, onOpenProduct }) {
  const catalogueItems = stock.filter(s => s.catalogue);
  const [showManage, setShowManage] = useState(false);
  const [imageTarget, setImageTarget] = useState(null);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Online Catalogue" onBack={onBack} right={
        <button onClick={() => setShowManage(true)} style={{ fontSize: 11.5, fontWeight: 700, color: C.blue, background: '#EFF4FE', border: 'none', borderRadius: 20, padding: '7px 12px', cursor: 'pointer' }}>Manage</button>
      } />
      <div style={{ padding: 16 }}>
        <div style={{ background: C.lavender, borderRadius: 14, padding: '12px 14px', marginBottom: 16, fontSize: 12, color: '#4A4560', lineHeight: 1.6 }}>
          💡 Product-ஐ தொட்டு WhatsApp-ல share பண்ணலாம். Customer phone-ல order சொன்னா, அதே Product-ல "Order பதிவு பண்ணு" அழுத்தி இங்கே பதிவு பண்ணுங்க.
        </div>

        {catalogueItems.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: C.grey, fontSize: 13 }}>
            இன்னும் Products எதுவும் Catalogue-ல் இல்லை. "Manage" Click பண்ணி சேர்க்கவும்.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {catalogueItems.map(item => (
            <div key={item.id} style={{ background: C.white, borderRadius: 16, border: '1.5px solid #EEF0F4', overflow: 'hidden' }}>
              <div onClick={() => onOpenProduct(item)} style={{ height: 100, background: item.image ? `url(${item.image}) center/cover` : `linear-gradient(135deg, ${C.mint}, #DCEEDF)`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', position: 'relative' }}>
                {!item.image && <Icon name="box" size={34} color={C.green} />}
                <button onClick={(e) => { e.stopPropagation(); setImageTarget(item); }} style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 8, border: 'none', background: 'rgba(255,255,255,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,0.15)' }}>
                  <Icon name="camera" size={13} color={C.green} />
                </button>
              </div>
              <button onClick={() => onOpenProduct(item)} style={{ padding: '10px 12px', border: 'none', background: 'none', width: '100%', textAlign: 'left', cursor: 'pointer' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>{item.name}</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.indigo, marginTop: 4, fontFamily: "'Baloo 2', sans-serif" }}>₹{item.mrp}</div>
              </button>
            </div>
          ))}
        </div>
      </div>

      {imageTarget && (
        <CameraCaptureModal title={`${imageTarget.name} — Photo எடு`}
          onCapture={(dataUrl) => { onUpdateImage(imageTarget.id, dataUrl); setImageTarget(null); }}
          onClose={() => setImageTarget(null)} />
      )}

      {showManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
          <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '80vh', overflowY: 'auto', padding: 20 }}>
            <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
            <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Catalogue Products Select பண்ணுங்க</div>
            {stock.length === 0 && (
              <div style={{ textAlign: 'center', color: C.grey, fontSize: 12.5, padding: '18px 8px', lineHeight: 1.6 }}>
                Stock-ல் இன்னும் Products இல்லை. முதலில் Purchase அல்லது Stock-ல் Products சேருங்க, அப்புறம் இங்கே தேர்ந்தெடுக்கலாம்.
              </div>
            )}
            {stock.map(item => (
              <div key={item.id} onClick={() => onToggleCatalogue(item.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderRadius: 12, background: item.catalogue ? C.mint : '#F7F7F9', marginBottom: 8, cursor: 'pointer' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                <div style={{ width: 22, height: 22, borderRadius: 7, border: `2px solid ${item.catalogue ? C.green : '#C3C8D6'}`, background: item.catalogue ? C.green : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {item.catalogue && <Icon name="check" size={13} color={C.white} />}
                </div>
              </div>
            ))}
            <button onClick={() => setShowManage(false)} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}>முடிந்தது</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ PRODUCT DETAIL — Customer view + Order/Payment ============
function ProductDetailScreen({ product, onBack, onPlaceOrder }) {
  const [showOrder, setShowOrder] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Product" onBack={onBack} right={
        <button onClick={() => setShowShare(true)} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon name="share" size={16} color={C.indigo} />
        </button>
      } />

      <div style={{ height: 220, background: product.image ? `url(${product.image}) center/cover` : `linear-gradient(135deg, ${C.mint}, #DCEEDF)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {!product.image && <Icon name="box" size={64} color={C.green} />}
      </div>

      <div style={{ padding: 20 }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{product.name}</div>
        <div style={{ fontSize: 12.5, color: '#A8AFBB', fontStyle: 'italic', marginBottom: 10 }}>{product.composition}</div>
        <div style={{ fontSize: 26, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif", marginBottom: 16 }}>₹{product.mrp}</div>

        <div style={{ background: C.white, borderRadius: 14, padding: 14, border: '1.5px solid #EEF0F4', marginBottom: 20 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Pack Size</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{product.pack}</div>
        </div>

        <button onClick={() => setShowOrder(true)} style={{ width: '100%', background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 16, padding: '16px', fontSize: 15, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="plus" size={18} color={C.indigoDeep} /> Customer Order பதிவு பண்ணு
        </button>
      </div>

      {showShare && <ProductShareModal product={product} onClose={() => setShowShare(false)} />}
      {showOrder && !orderPlaced && (
        <OrderPaymentModal product={product} onClose={() => setShowOrder(false)}
          onPlaced={async (order) => { await onPlaceOrder(order); setOrderPlaced(true); }} />
      )}
      {orderPlaced && <OrderSuccessModal onClose={() => { setOrderPlaced(false); setShowOrder(false); }} />}
    </div>
  );
}

function ProductShareModal({ product, onClose }) {
  const shop = useContext(ShopContext);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const shareText = `${product.name} — ₹${product.mrp}\n${shop.name || 'எங்கள் கடை'}-ல் இருந்து நேரடியாக Order பண்ணுங்க! இந்த Product Photo-வுடன் இந்த Message-ஐ Send பண்ணுங்க.`;

  const handleCopy = async () => {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      setCopyError('Copy ஆகவில்லை — கீழே இருக்கிற Text-ஐ கை-யால Select பண்ணி Copy பண்ணுங்க.');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Share பண்ணு</div>
        <div style={{ background: '#F7F7F9', borderRadius: 12, padding: 14, fontSize: 12.5, color: C.ink, lineHeight: 1.7, marginBottom: 8, whiteSpace: 'pre-line', userSelect: 'text' }}>{shareText}</div>
        {product.image && <div style={{ fontSize: 10.5, color: '#B0B8C4', marginBottom: 16 }}>💡 Product-க்கு Photo இருக்கு — Catalogue Screen-ல் இருந்து அந்த Photo-வையும் தனியா Save பண்ணி WhatsApp-ல் இணைத்து அனுப்பலாம் (Message மட்டும்தான் இங்க இருந்து Share ஆகும்).</div>}

        <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"
          style={{ width: '100%', boxSizing: 'border-box', background: C.green, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8, textDecoration: 'none' }}>
          <Icon name="share" size={16} color={C.white} /> WhatsApp-க்கு Share பண்ணு
        </a>
        <button onClick={handleCopy} style={{ width: '100%', background: '#EFF4FE', color: C.blue, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
          {copied ? <><Icon name="check" size={16} color={C.blue} /> Copied!</> : <><Icon name="share" size={16} color={C.blue} /> Text Copy பண்ணு</>}
        </button>
        {copyError && <div style={{ fontSize: 11, color: C.coral, textAlign: 'center', marginBottom: 8 }}>{copyError}</div>}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '8px 0', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

function OrderPaymentModal({ product, onClose, onPlaced }) {
  const shop = useContext(ShopContext);
  const [step, setStep] = useState('details'); // details, paying
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState('pickup');
  const [paymentMethod, setPaymentMethod] = useState('upi'); // upi, cod
  const deliveryOptions = [
    { id: 'pickup', icon: 'store', label: 'கடையில் நேரில் வந்து வாங்கிக்கொள்ள', sub: `${shop.name || 'கடை'}-க்கு நேரடியாக வாருங்க` },
    { id: 'courier', icon: 'truck', label: 'Courier மூலம்', sub: 'உங்க முகவரிக்கு அனுப்பப்படும்' },
    { id: 'bus', icon: 'bus', label: 'ஊருக்கு செல்லும் பஸ் மூலம்', sub: 'Bus Stand-ல் Driver-இடம் வாங்கிக்கொள்ளலாம்' },
    { id: 'known', icon: 'handshake', label: 'தெரிந்தவர் மூலம்', sub: 'உங்க பரிச்சயமானவர் வந்து வாங்கிக்கொள்வார்' },
  ];

  const handlePay = () => {
    if (paymentMethod === 'cod') {
      onPlaced({ productName: product.name, customerName: name, phone, amount: product.mrp, delivery, paymentMethod: 'cod', status: 'pending-cod', date: new Date().toLocaleDateString('ta-IN') });
      return;
    }
    // No payment happens in the app: the order waits until the shop sees the money and marks it done.
    onPlaced({ productName: product.name, customerName: name, phone, amount: product.mrp, delivery, paymentMethod: 'upi', status: 'pending-upi', date: new Date().toLocaleDateString('ta-IN') });
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />

        {step === 'details' && (
          <>
            <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{product.name}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: C.indigo, marginBottom: 18, fontFamily: "'Baloo 2', sans-serif" }}>₹{product.mrp}</div>

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Customer பெயர்</div>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="பெயர்"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Phone Number</div>
            <input value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} placeholder="9876543210" inputMode="numeric"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 16 }} />

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>பொருளை எப்படி பெறுவது?</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {deliveryOptions.map(d => (
                <button key={d.id} onClick={() => setDelivery(d.id)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: `1.5px solid ${delivery === d.id ? C.blue : '#EEF0F4'}`, background: delivery === d.id ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: delivery === d.id ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={d.icon} size={16} color={delivery === d.id ? C.white : C.grey} />
                  </div>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{d.label}</div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{d.sub}</div>
                  </div>
                </button>
              ))}
            </div>

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>பணம் எப்படி வரும்?</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <button onClick={() => setPaymentMethod('upi')} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px', borderRadius: 14, border: `1.5px solid ${paymentMethod === 'upi' ? C.green : '#EEF0F4'}`, background: paymentMethod === 'upi' ? C.mint : C.white, cursor: 'pointer' }}>
                <Icon name="qr" size={16} color={paymentMethod === 'upi' ? C.green : C.grey} />
                <span style={{ fontSize: 12.5, fontWeight: 700, color: paymentMethod === 'upi' ? C.green : C.grey }}>UPI-ல் அனுப்புவார்</span>
              </button>
              <button onClick={() => setPaymentMethod('cod')} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px', borderRadius: 14, border: `1.5px solid ${paymentMethod === 'cod' ? C.orange : '#EEF0F4'}`, background: paymentMethod === 'cod' ? '#FEF3E0' : C.white, cursor: 'pointer' }}>
                <Icon name="money" size={16} color={paymentMethod === 'cod' ? C.orange : C.grey} />
                <span style={{ fontSize: 12.5, fontWeight: 700, color: paymentMethod === 'cod' ? C.orange : C.grey }}>Cash on Delivery</span>
              </button>
            </div>

            <button disabled={!name || !phone} onClick={handlePay} style={{ width: '100%', background: (!name || !phone) ? '#C3C8D6' : (paymentMethod === 'cod' ? C.orange : C.green), color: C.white, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 800, cursor: (!name || !phone) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {paymentMethod === 'cod' ? <><Icon name="handshake" size={17} color={C.white} /> Order Confirm பண்ணு (COD)</> : <><Icon name="check" size={17} color={C.white} /> Order பதிவு பண்ணு (UPI)</>}
            </button>
            <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>Cancel</button>
          </>
        )}

        {step === 'paying' && (
          <div style={{ textAlign: 'center', padding: '30px 10px' }}>
            <div style={{ width: 180, height: 180, background: '#F4F5F8', borderRadius: 16, margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="qr" size={80} color={C.indigo} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>UPI QR Scan பண்ணுங்க</div>
            <div style={{ fontSize: 12, color: C.grey, marginBottom: 16 }}>₹{product.mrp} — GPay/PhonePe/Paytm</div>
            <div style={{ width: 32, height: 32, borderRadius: '50%', border: `3px solid ${C.mint}`, borderTopColor: C.green, margin: '0 auto', animation: 'spin 0.8s linear infinite' }} />
            <div style={{ fontSize: 11.5, color: C.grey, marginTop: 12 }}>Payment நடக்கிறது...</div>
          </div>
        )}
      </div>
    </div>
  );
}

function OrderSuccessModal({ onClose }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 30, maxWidth: 340, width: '100%', textAlign: 'center' }}>
        <div style={{ width: 70, height: 70, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
          <Icon name="check" size={32} color={C.green} />
        </div>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Order பதிவாச்சு</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 22, lineHeight: 1.6 }}>Online Orders-ல இது காட்டும். பணம் உங்க account-க்கு வந்ததை சரிபார்த்து, பொருள் கொடுத்ததும் "Mark Done" அழுத்துங்க.</div>
        <button onClick={onClose} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>சரி</button>
      </div>
    </div>
  );
}

// ============ ORDERS (Owner view of incoming online orders) ============
function OrdersScreen({ orders, onMarkFulfilled, onBack }) {
  const deliveryLabel = { pickup: 'கடையில் நேரில்', courier: 'Courier', bus: 'பஸ் மூலம்', known: 'தெரிந்தவர் மூலம்' };
  const deliveryIcon = { pickup: 'store', courier: 'truck', bus: 'bus', known: 'handshake' };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Online Orders" onBack={onBack} />
      <div style={{ padding: 16 }}>
        {orders.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '40px 0' }}>இன்னும் Online Orders இல்லை</div>}
        {orders.map(o => (
          <div key={o.id} style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 10, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{o.productName}</div>
                <div style={{ fontSize: 11.5, color: C.grey, marginTop: 2 }}>{o.customerName} {o.phone ? `· ${o.phone}` : ''}</div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: C.indigo }}>₹{o.amount}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              {o.status === 'pending-cod' ? (
                <span style={{ fontSize: 10, fontWeight: 700, color: C.orange, background: '#FEF3E0', padding: '3px 8px', borderRadius: 20 }}>💵 Cash on Delivery — Pending</span>
              ) : o.status === 'pending-upi' ? (
                <span style={{ fontSize: 10, fontWeight: 700, color: C.orange, background: '#FEF3E0', padding: '3px 8px', borderRadius: 20 }}>UPI பணம் வரணும் — சரிபாருங்க</span>
              ) : (
                <span style={{ fontSize: 10, fontWeight: 700, color: C.green, background: C.mint, padding: '3px 8px', borderRadius: 20 }}>✓ UPI Payment Received</span>
              )}
              <span style={{ fontSize: 10, fontWeight: 700, color: C.blue, background: '#EFF4FE', padding: '3px 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 3 }}>
                <Icon name={deliveryIcon[o.delivery]} size={10} color={C.blue} /> {deliveryLabel[o.delivery]}
              </span>
              {o.status === 'fulfilled' && <span style={{ fontSize: 10, fontWeight: 700, color: C.grey, background: '#F4F5F8', padding: '3px 8px', borderRadius: 20 }}>Delivered</span>}
            </div>
            {o.status !== 'fulfilled' && (
              <button onClick={() => onMarkFulfilled(o.id)} style={{ marginTop: 10, width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 12, padding: '9px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                {o.status === 'pending-cod' || o.status === 'pending-upi' ? 'பணம் வந்தாச்சு, பொருள் கொடுத்தாச்சு — Mark Done' : 'பொருள் கொடுத்தாச்சு — Mark Done'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============ PRINT — FILTERS + SIZE OPTIONS (A4 / Half-A4 / Thermal) ============
function A4PrintModal({ bills, stock, purchases, onClose, companyProfile }) {
  const [mode, setMode] = useState('bill'); // bill, date, schedule, customer
  const [selectedSchedule, setSelectedSchedule] = useState('H');
  const [customerQuery, setCustomerQuery] = useState('');
  const [billQuery, setBillQuery] = useState('');
  const [selectedBillId, setSelectedBillId] = useState(null);
  const [printSize, setPrintSize] = useState('a4');
  const [showPreview, setShowPreview] = useState(false);
  const [dateFrom, setDateFrom] = useState(new Date().toISOString().split('T')[0]);
  const [dateTo, setDateTo] = useState(new Date().toISOString().split('T')[0]);
  const [includeSales, setIncludeSales] = useState(true);
  const [includePurchase, setIncludePurchase] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState('');

  const inRange = (dISO) => {
    if (!dISO) return true;
    if (dateFrom && dISO < dateFrom) return false;
    if (dateTo && dISO > dateTo) return false;
    return true;
  };
  const rangedBills = bills.filter(b => inRange(b.dateISO));
  const rangedPurchases = purchases.filter(p => inRange(p.dateISO));
  const customerBills = bills.filter(b => b.customerName && b.customerName.toLowerCase().includes(customerQuery.toLowerCase()) && inRange(b.dateISO));
  const matchingBills = billQuery.trim()
    ? bills.filter(b => b.id.toLowerCase().includes(billQuery.trim().toLowerCase()) || (b.customerName || '').toLowerCase().includes(billQuery.trim().toLowerCase()))
    : bills.slice(0, 20);
  const selectedBill = bills.find(b => b.id === selectedBillId) || null;

  // Legally-required audit trail — one row per dispensed Schedule H/H1/X
  // line item (not just current stock), with the Bill/Doctor/Patient it
  // was sold under, inside the selected date range.
  const scheduleBillLines = rangedBills.flatMap(b => (b.items || [])
    .filter(it => it.schedule === selectedSchedule)
    .map(it => ({ ...it, billId: b.id, billDate: b.date, doctor: b.doctor, customerName: b.customerName, customerAge: b.customerAge })));

  // Same per-line breakdown for the Date-wise Sales report — every product
  // sold, not just a one-row-per-bill summary.
  const dateSaleLines = rangedBills.flatMap(b => (b.items || [])
    .map(it => ({ ...it, billId: b.id, billDate: b.date, doctor: b.doctor, customerName: b.customerName, customerAge: b.customerAge })));

  // 'Standard Bill' mode always keeps a valid selection (defaults to the
  // most recent matching bill) so Preview/Print never looks stuck.
  useEffect(() => {
    if (mode !== 'bill') return;
    const stillValid = matchingBills.some(b => b.id === selectedBillId);
    if (!stillValid && matchingBills.length > 0) setSelectedBillId(matchingBills[0].id);
  }, [mode, billQuery, bills]);

  const PRINT_SIZES = {
    a4: { label: 'A4 Landscape', sub: '297 × 210mm — Full Page Report', ratio: '297/210' },
    a4portrait: { label: 'A4 Portrait', sub: '210 × 297mm — நேர்நிலை Report', ratio: '210/297' },
    half: { label: 'Half A4 (A5)', sub: '210 × 148mm — சிறிய Report', ratio: '210/148' },
    thermal: { label: 'Thermal/Thermocol Printer', sub: '80mm/58mm Roll — Receipt Style', ratio: 'thermal' },
  };
  const pageSizeCss = printSize === 'half' ? 'A5 landscape' : printSize === 'a4portrait' ? 'A4 portrait' : 'A4 landscape';

  const thermalTitle = mode === 'bill' ? `Bill ${selectedBill?.id || ''}` : mode === 'date' ? `${dateFrom}${dateTo !== dateFrom ? ' to ' + dateTo : ''} Report` : mode === 'schedule' ? `Schedule ${selectedSchedule} Register` : 'Customer History';
  const buildThermalLines = () => {
    const lines = [];
    if (mode === 'bill' && selectedBill) selectedBill.items.forEach(it => lines.push(`${it.name} x${it.saleQty}  Rs.${(it.mrp * it.saleQty).toFixed(0)}`));
    if (mode === 'date' && includeSales) rangedBills.forEach(b => lines.push(`${b.id} ${b.customerName || ''}  Rs.${b.total.toFixed(0)}`));
    if (mode === 'date' && includePurchase) rangedPurchases.forEach(p => lines.push(`${p.supplier?.name || ''} · ${p.date}  Rs.${p.total.toFixed(0)}`));
    if (mode === 'schedule') scheduleBillLines.forEach(l => lines.push(`${l.billId} ${l.name} x${l.saleQty}  Rs.${(l.mrp * l.saleQty).toFixed(0)}`));
    if (mode === 'customer') (customerQuery ? customerBills : rangedBills).forEach(b => lines.push(`${b.customerName || '-'}  Rs.${b.total.toFixed(0)}`));
    return lines;
  };

  const handlePrintClick = async () => {
    setPrintError('');
    if (printSize === 'thermal') {
      setPrinting(true);
      try {
        const payload = buildPlainTextEscPos(thermalTitle, buildThermalLines());
        if (isBluetoothSupported()) await printViaBluetooth(payload);
        else if (isUsbSupported()) await printViaUsb(payload);
        else throw new Error('இந்த Browser-ல் Bluetooth அல்லது USB Printing Support இல்லை. Chrome/Edge பயன்படுத்துங்க. / Neither Bluetooth nor USB printing is supported in this browser — use Chrome or Edge.');
      } catch (err) {
        if (err.name !== 'NotFoundError') setPrintError(err.message || String(err));
      } finally {
        setPrinting(false);
      }
    } else {
      window.print();
    }
  };

  if (showPreview) {
    const isThermal = printSize === 'thermal';
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.7)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ background: C.white, borderRadius: 12, width: '100%', maxWidth: isThermal ? 420 : printSize === 'a4portrait' ? 650 : 900, maxHeight: '90vh', overflow: 'auto', padding: 0 }}>
          <div style={{ background: '#E9EBEF', padding: 24 }}>
            {isThermal ? (
              <div style={{ background: C.white, width: 300, margin: '0 auto', padding: '20px 16px', fontFamily: 'monospace', fontSize: 11, boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
                <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 12.5 }}>{companyProfile?.name || 'Pharmacy'}</div>
                <div style={{ textAlign: 'center', fontSize: 9.5, color: '#888' }}>
                  {mode === 'bill' && `Bill ${selectedBill?.id || ''} · ${selectedBill?.customerName || 'Walk-in'}`}
                  {mode === 'date' && `${dateFrom}${dateTo !== dateFrom ? ' to ' + dateTo : ''}${includeSales && includePurchase ? ' (Sales+Purchase)' : includePurchase ? ' (Purchase)' : ' (Sales)'}`}
                  {mode === 'schedule' && `Schedule ${selectedSchedule} Register`}
                  {mode === 'customer' && 'Customer History'}
                </div>
                <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
                {mode === 'bill' && selectedBill && selectedBill.items.map((it, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{it.name} x{it.saleQty}</span><span>₹{(it.mrp * it.saleQty).toFixed(0)}</span></div>
                ))}
                {mode === 'date' && includeSales && rangedBills.map(b => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{b.id} {b.customerName || ''}</span><span>₹{b.total.toFixed(0)}</span></div>
                ))}
                {mode === 'date' && includePurchase && rangedPurchases.map(p => (
                  <div key={p.id} style={{ padding: '4px 0', borderBottom: '1px dashed #ddd' }}>
                    <div>{p.supplier?.name}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{p.date}</span><span>₹{p.total.toFixed(0)}</span></div>
                  </div>
                ))}
                {mode === 'schedule' && scheduleBillLines.map((l, i) => (
                  <div key={i} style={{ padding: '3px 0', borderBottom: '1px dashed #ddd' }}>
                    <div>{l.billId} · {l.name}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{l.customerName || '-'} x{l.saleQty}</span><span>₹{(l.mrp * l.saleQty).toFixed(0)}</span></div>
                  </div>
                ))}
                {mode === 'customer' && (customerQuery ? customerBills : rangedBills).map(b => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{b.customerName || '-'}</span><span>₹{b.total.toFixed(0)}</span></div>
                ))}
                <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
                <div style={{ textAlign: 'center', fontSize: 9 }}>உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு</div>
              </div>
            ) : (
              <div id="a4-printable-report" style={{ background: C.white, aspectRatio: printSize === 'half' ? '210/148' : printSize === 'a4portrait' ? '210/297' : '297/210', width: '100%', padding: printSize === 'half' ? '20px 26px' : '28px 36px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontFamily: "'Poppins', sans-serif" }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: `3px solid ${C.indigo}`, paddingBottom: 12, marginBottom: 16 }}>
                  <div>
                    <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: printSize === 'half' ? 17 : 22, fontWeight: 700, color: C.indigo }}>{companyProfile?.name || 'Pharmacy'}</div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{shopHeaderLines(companyProfile).join(' · ')}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: printSize === 'half' ? 13 : 15, fontWeight: 700, color: C.ink }}>
                      {mode === 'bill' && `Bill: ${selectedBill?.id || ''}`}
                      {mode === 'date' && `${dateFrom}${dateTo !== dateFrom ? ' to ' + dateTo : ''} Report`}
                      {mode === 'schedule' && `Schedule ${selectedSchedule} Drug Register`}
                      {mode === 'customer' && 'Customer Purchase History'}
                    </div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{new Date().toLocaleDateString('en-IN')}</div>
                  </div>
                </div>

                {mode === 'bill' && selectedBill && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: C.grey, marginBottom: 12 }}>
                      <span>Patient: <b style={{ color: C.ink }}>{selectedBill.customerName || 'Walk-in Customer'}{selectedBill.customerAge ? ` (${selectedBill.customerAge}y)` : ''}</b></span>
                      <span>Doctor: <b style={{ color: C.ink }}>{selectedBill.doctor}</b></span>
                      <span>Date: <b style={{ color: C.ink }}>{selectedBill.date}</b></span>
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, marginBottom: 12 }}>
                      <thead><tr style={{ background: C.lavender }}>{['Product Detail', 'Pack', 'Batch', 'Expiry', 'Qty', 'Rate', 'Total'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: h === 'Product Detail' ? 'left' : 'right', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                      <tbody>{selectedBill.items.map((it, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '7px 10px' }}>{it.name}{it.composition ? <div style={{ fontSize: 9.5, color: C.grey, fontStyle: 'italic' }}>{it.composition}</div> : null}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right' }}>{it.pack || '-'}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right' }}>{it.batch || '-'}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right' }}>{it.expiry || '-'}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right' }}>{it.saleQty}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right' }}>₹{it.mrp}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700 }}>₹{(it.mrp * it.saleQty).toFixed(2)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: 14, fontWeight: 800, color: C.indigo, marginBottom: 8 }}>
                      Total: ₹{selectedBill.total.toFixed(2)}
                    </div>
                  </>
                )}
                {mode === 'bill' && !selectedBill && (
                  <div style={{ padding: 40, textAlign: 'center', color: C.grey }}>ஒரு Bill Select பண்ணவில்லை</div>
                )}

                {mode === 'date' && includeSales && (
                  <div style={{ marginBottom: includePurchase ? 20 : 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.blue, marginBottom: 6 }}>Sales</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10.5 }}>
                      <thead><tr style={{ background: C.lavender }}>{['Bill No', 'Date', 'Doctor', 'Patient', 'Product', 'Pack', 'Batch', 'Expiry', 'Qty', 'Rate', 'Total'].map(h => <th key={h} style={{ padding: '7px 8px', textAlign: ['Bill No', 'Date', 'Doctor', 'Patient', 'Product'].includes(h) ? 'left' : 'right', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                      <tbody>{dateSaleLines.map((l, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '6px 8px' }}>{l.billId}</td>
                          <td style={{ padding: '6px 8px' }}>{l.billDate}</td>
                          <td style={{ padding: '6px 8px' }}>{l.doctor}</td>
                          <td style={{ padding: '6px 8px' }}>{l.customerName || '-'}{l.customerAge ? ` (${l.customerAge}y)` : ''}</td>
                          <td style={{ padding: '6px 8px' }}>{l.name}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.pack || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.batch || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.expiry || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.saleQty}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹{l.mrp}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹{(l.mrp * l.saleQty).toFixed(2)}</td>
                        </tr>
                      ))}
                      {dateSaleLines.length === 0 && <tr><td colSpan={11} style={{ padding: 16, textAlign: 'center', color: C.grey }}>இந்த Date Range-ல் Sales இல்லை</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}

                {mode === 'date' && includePurchase && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.orange, marginBottom: 6 }}>Purchase (Supplier Details)</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                      <thead><tr style={{ background: C.lavender }}>{['Purchase ID', 'Date', 'Supplier', 'GSTIN', 'Invoice No', 'Amount'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                      <tbody>{rangedPurchases.map(p => (
                        <tr key={p.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '7px 10px' }}>{p.id}</td><td style={{ padding: '7px 10px' }}>{p.date}</td><td style={{ padding: '7px 10px' }}>{p.supplier?.name}</td>
                          <td style={{ padding: '7px 10px' }}>{p.supplier?.gstin}</td><td style={{ padding: '7px 10px' }}>{p.supplier?.invoiceNo}</td>
                          <td style={{ padding: '7px 10px', fontWeight: 700 }}>₹{p.total.toFixed(2)}</td>
                        </tr>
                      ))}
                      {rangedPurchases.length === 0 && <tr><td colSpan={6} style={{ padding: 16, textAlign: 'center', color: C.grey }}>இந்த Date Range-ல் Purchase இல்லை</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}

                {mode === 'schedule' && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10.5 }}>
                    <thead><tr style={{ background: C.lavender }}>{['Bill No', 'Date', 'Doctor', 'Patient', 'Product', 'Pack', 'Batch', 'Expiry', 'Qty', 'Rate', 'Total'].map(h => <th key={h} style={{ padding: '7px 8px', textAlign: ['Bill No', 'Date', 'Doctor', 'Patient', 'Product'].includes(h) ? 'left' : 'right', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {scheduleBillLines.map((l, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '6px 8px' }}>{l.billId}</td>
                          <td style={{ padding: '6px 8px' }}>{l.billDate}</td>
                          <td style={{ padding: '6px 8px' }}>{l.doctor}</td>
                          <td style={{ padding: '6px 8px' }}>{l.customerName || '-'}{l.customerAge ? ` (${l.customerAge}y)` : ''}</td>
                          <td style={{ padding: '6px 8px' }}>{l.name}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.pack || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.batch || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.expiry || '-'}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{l.saleQty}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>₹{l.mrp}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>₹{(l.mrp * l.saleQty).toFixed(2)}</td>
                        </tr>
                      ))}
                      {scheduleBillLines.length === 0 && <tr><td colSpan={11} style={{ padding: 20, textAlign: 'center', color: C.grey }}>இந்த Date Range-ல் Schedule {selectedSchedule} Sales இல்லை</td></tr>}
                    </tbody>
                  </table>
                )}

                {mode === 'customer' && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead><tr style={{ background: C.lavender }}>{['Bill No', 'Date', 'Customer', 'Age', 'Doctor', 'Amount'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                    <tbody>{(customerQuery ? customerBills : rangedBills).map(b => (
                      <tr key={b.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                        <td style={{ padding: '7px 10px' }}>{b.id}</td><td style={{ padding: '7px 10px' }}>{b.date}</td>
                        <td style={{ padding: '7px 10px' }}>{b.customerName || '-'}</td><td style={{ padding: '7px 10px' }}>{b.customerAge || '-'}</td>
                        <td style={{ padding: '7px 10px' }}>{b.doctor}</td><td style={{ padding: '7px 10px', fontWeight: 700 }}>₹{b.total.toFixed(2)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                )}

                {(mode === 'bill' || mode === 'schedule') && (
                  <div style={{ marginTop: 40, display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ borderTop: '1.5px solid #333', width: 180, marginBottom: 4 }} />
                      <div style={{ fontSize: 10.5, color: C.grey }}>Pharmacist Signature</div>
                    </div>
                  </div>
                )}

                <div style={{ marginTop: 24, fontSize: 9.5, color: C.grey, textAlign: 'center' }}>{companyProfile?.tagline || 'உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு'} · {PRINT_SIZES[printSize].label} Print</div>
              </div>
            )}
          </div>
          {printError && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#FDEDEA', margin: '0 24px', padding: '12px 14px', borderRadius: 12 }}>
              <Icon name="alert" size={16} color={C.coral} />
              <span style={{ fontSize: 11.5, color: C.coral, lineHeight: 1.5 }}>{printError}</span>
            </div>
          )}
          <div style={{ padding: '16px 24px', display: 'flex', gap: 10, justifyContent: 'flex-end', background: C.white }}>
            <button onClick={() => setShowPreview(false)} style={{ padding: '10px 20px', borderRadius: 10, border: `1.5px solid #EEF0F4`, background: C.white, fontWeight: 700, fontSize: 13, cursor: 'pointer', color: C.grey }}>Back</button>
            <button onClick={handlePrintClick} disabled={printing} style={{ padding: '10px 20px', borderRadius: 10, border: 'none', background: C.blue, color: C.white, fontWeight: 700, fontSize: 13, cursor: printing ? 'default' : 'pointer', opacity: printing ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="printer" size={15} color={C.white} /> {printing ? 'Device தேடுது...' : `${PRINT_SIZES[printSize].label} Print பண்ணு`}
            </button>
          </div>
        </div>
        <style>{`
          @media print {
            body * { visibility: hidden; }
            #a4-printable-report, #a4-printable-report * { visibility: visible; }
            #a4-printable-report { position: absolute; top: 0; left: 0; width: 100%; box-shadow: none !important; }
            @page { size: ${pageSizeCss}; margin: 10mm; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 20 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 380, width: '100%', maxHeight: '88vh', overflowY: 'auto' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Report Print பண்ணு</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 16 }}>எப்படி Print பண்ணணும் என்று Select பண்ணுங்க</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          <ModeOption active={mode === 'bill'} icon="bill" label="Standard Bill" sub="ஒரு குறிப்பிட்ட Bill முழுவதும் Print" onClick={() => setMode('bill')} />
          <ModeOption active={mode === 'date'} icon="calendar" label="தேதி வாரியாக" sub="குறிப்பிட்ட தேதியில் Purchase/Sales" onClick={() => setMode('date')} />
          <ModeOption active={mode === 'schedule'} icon="filter" label="Schedule Drug வாரியாக" sub="H / H1 / X மருந்துகள் — Bill History உடன்" onClick={() => setMode('schedule')} />
          <ModeOption active={mode === 'customer'} icon="grid" label="Customer வாரியாக" sub="ஒரு Customer-இன் History" onClick={() => setMode('customer')} />
        </div>

        {mode === 'bill' && (
          <div style={{ marginBottom: 16 }}>
            <input value={billQuery} onChange={e => setBillQuery(e.target.value)} placeholder="Bill No அல்லது Customer பெயர் Type பண்ணுங்க..."
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 10 }} />
            <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {matchingBills.map(b => (
                <button key={b.id} onClick={() => setSelectedBillId(b.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${selectedBillId === b.id ? C.blue : '#EEF0F4'}`, background: selectedBillId === b.id ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{b.id} · {b.customerName || 'Walk-in'}</div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{b.date}</div>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: C.indigo }}>₹{b.total.toFixed(2)}</div>
                </button>
              ))}
              {matchingBills.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 12, padding: '14px 0' }}>Bill கிடைக்கவில்லை</div>}
            </div>
          </div>
        )}

        {mode === 'date' && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி Range Select பண்ணுங்க</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>From</div>
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>To</div>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>எதை Include பண்ணணும்? (இரண்டையும் Select பண்ணலாம்)</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setIncludeSales(!includeSales)} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '11px 12px', borderRadius: 12, border: `1.5px solid ${includeSales ? C.blue : '#EEF0F4'}`, background: includeSales ? '#EFF4FE' : C.white, cursor: 'pointer' }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${includeSales ? C.blue : '#C3C8D6'}`, background: includeSales ? C.blue : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {includeSales && <Icon name="check" size={11} color={C.white} />}
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: includeSales ? C.blue : C.grey }}>Sales</span>
              </button>
              <button onClick={() => setIncludePurchase(!includePurchase)} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '11px 12px', borderRadius: 12, border: `1.5px solid ${includePurchase ? C.orange : '#EEF0F4'}`, background: includePurchase ? '#FEF3E0' : C.white, cursor: 'pointer' }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${includePurchase ? C.orange : '#C3C8D6'}`, background: includePurchase ? C.orange : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {includePurchase && <Icon name="check" size={11} color={C.white} />}
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: includePurchase ? C.orange : C.grey }}>Purchase</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'schedule' && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி Range (Optional — Purchase Records-க்கு)</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>From</div>
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>To</div>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
            </div>
          </div>
        )}

        {mode === 'schedule' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {['H', 'H1', 'X'].map(sc => (
              <button key={sc} onClick={() => setSelectedSchedule(sc)} style={{
                flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${selectedSchedule === sc ? SCHEDULE_INFO[sc].color : '#EEF0F4'}`,
                background: selectedSchedule === sc ? SCHEDULE_INFO[sc].color + '18' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
                color: selectedSchedule === sc ? SCHEDULE_INFO[sc].color : C.grey,
              }}>{sc}</button>
            ))}
          </div>
        )}

        {mode === 'customer' && (
          <div style={{ marginBottom: 16 }}>
            <input value={customerQuery} onChange={e => setCustomerQuery(e.target.value)} placeholder="Customer பெயர் Type பண்ணுங்க..."
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி Range (Optional)</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>From</div>
                <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 10, color: C.grey, marginBottom: 4 }}>To</div>
                <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
              </div>
            </div>
          </div>
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Print Size / Printer</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {Object.entries(PRINT_SIZES).map(([key, val]) => (
            <button key={key} onClick={() => setPrintSize(key)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: `1.5px solid ${printSize === key ? C.blue : '#EEF0F4'}`, background: printSize === key ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: printSize === key ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="printer" size={16} color={printSize === key ? C.white : C.grey} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{val.label}</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>{val.sub}</div>
              </div>
            </button>
          ))}
        </div>

        <button onClick={() => setShowPreview(true)} disabled={mode === 'bill' && !selectedBill}
          style={{ width: '100%', background: (mode === 'bill' && !selectedBill) ? '#C3C8D6' : C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: (mode === 'bill' && !selectedBill) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="printer" size={16} color={C.white} /> Preview பாருங்க
        </button>
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 2px', cursor: 'pointer' }}>Cancel</button>
      </div>
    </div>
  );
}

function ModeOption({ active, icon, label, sub, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${active ? C.blue : '#EEF0F4'}`, background: active ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: active ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={active ? C.white : C.grey} />
      </div>
      <div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 11, color: C.grey }}>{sub}</div>
      </div>
    </button>
  );
}
