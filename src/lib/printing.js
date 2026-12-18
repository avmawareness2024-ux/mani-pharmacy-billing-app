import { billGst } from './gst.js';
// Real thermal-printer support: ESC/POS command building + Web Bluetooth / WebUSB
// transport. No backend involved — everything happens directly from the browser.
//
// Caveat worth knowing: most cheap ESC/POS thermal printers only understand
// Latin codepages (437/850) and will print Tamil text as garbled boxes unless
// the specific printer model has a Unicode/Tamil font built in. We still send
// UTF-8 bytes (some newer printers do support it) but this is a real hardware
// limitation, not a bug in this code.

const ESC = 0x1b;
const GS = 0x1d;

function bytes(str) {
  return new TextEncoder().encode(str);
}

function concatBytes(arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

const CMD = {
  init: new Uint8Array([ESC, 0x40]),
  alignLeft: new Uint8Array([ESC, 0x61, 0]),
  alignCenter: new Uint8Array([ESC, 0x61, 1]),
  boldOn: new Uint8Array([ESC, 0x45, 1]),
  boldOff: new Uint8Array([ESC, 0x45, 0]),
  cut: new Uint8Array([GS, 0x56, 0x42, 0x00]),
  feed: (lines = 1) => new Uint8Array([ESC, 0x64, lines]),
};

const LINE_WIDTH = 32; // chars per line on a standard 58mm/80mm thermal roll

function priceLine(label, amount) {
  const right = `Rs.${amount.toFixed(2)}`;
  const padding = Math.max(1, LINE_WIDTH - label.length - right.length);
  return `${label}${' '.repeat(padding)}${right}\n`;
}

// Header lines come from the shop's own profile, so every shop prints its own
// name, address, phone, GSTIN and Drug Licence numbers.
export function shopHeaderLines(profile = {}) {
  const lines = [];
  const place = [profile.address, profile.town, profile.pincode].filter(Boolean).join(', ');
  if (place) lines.push(place);
  if (profile.phone) lines.push(`Ph: ${profile.phone}`);
  if (profile.gstin) lines.push(`GSTIN: ${profile.gstin}`);
  const dl = [profile.dlNo20, profile.dlNo21].filter(Boolean).join(' / ');
  if (dl) lines.push(`DL No: ${dl}`);
  return lines;
}

export function buildReceiptEscPos(bill, profile = {}) {
  const divider = '-'.repeat(LINE_WIDTH) + '\n';
  const parts = [
    CMD.init,
    CMD.alignCenter,
    CMD.boldOn,
    bytes(`${profile.name || 'Pharmacy'}\n`),
    CMD.boldOff,
  ];
  if (profile.tagline) parts.push(bytes(`${profile.tagline}\n`));
  shopHeaderLines(profile).forEach((line) => parts.push(bytes(`${line}\n`)));
  parts.push(
    bytes(divider),
    CMD.alignLeft,
    bytes(`Bill: ${bill.id}   ${bill.date}\n`),
  );
  if (bill.customerName) {
    parts.push(bytes(`Customer: ${bill.customerName}${bill.customerAge ? ` (${bill.customerAge}y)` : ''}\n`));
  }
  parts.push(bytes(`${bill.doctor}\n`));
  parts.push(bytes(divider));
  bill.items.forEach((it) => {
    const label = it.schedule && it.schedule !== 'None' ? `${it.name} x${it.saleQty} [${it.schedule}]` : `${it.name} x${it.saleQty}`;
    parts.push(bytes(priceLine(label.slice(0, LINE_WIDTH - 10), it.mrp * it.saleQty)));
  });
  parts.push(bytes(divider));
  const gst = billGst(bill);
  parts.push(bytes(priceLine('CGST', gst.cgst)));
  parts.push(bytes(priceLine('SGST', gst.sgst)));
  parts.push(bytes(divider));
  parts.push(CMD.boldOn, bytes(priceLine('TOTAL', bill.total)), CMD.boldOff);
  if (profile.pharmacistName) parts.push(bytes(`Pharmacist: ${profile.pharmacistName}\n`));
  parts.push(CMD.feed(3), CMD.cut);
  return concatBytes(parts);
}

export function buildPlainTextEscPos(title, lines) {
  const parts = [CMD.init, CMD.alignCenter, CMD.boldOn, bytes(`${title}\n`), CMD.boldOff, bytes('-'.repeat(LINE_WIDTH) + '\n'), CMD.alignLeft];
  lines.forEach((line) => parts.push(bytes(`${line}\n`)));
  parts.push(CMD.feed(3), CMD.cut);
  return concatBytes(parts);
}

export function isBluetoothSupported() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

export function isUsbSupported() {
  return typeof navigator !== 'undefined' && !!navigator.usb;
}

const UNSUPPORTED_MESSAGE = {
  bluetooth: 'இந்த Browser-ல் Bluetooth Printing Support இல்லை. Chrome/Edge (Android அல்லது Desktop) பயன்படுத்துங்க — Safari/iOS-ல் இது வேலை செய்யாது. / Web Bluetooth isn\'t supported in this browser — use Chrome or Edge (it does not work on Safari/iOS).',
  usb: 'இந்த Browser-ல் USB Printing Support இல்லை. Chrome/Edge (Desktop) பயன்படுத்துங்க. / WebUSB isn\'t supported in this browser — use Chrome or Edge on desktop.',
};

async function findWritableCharacteristic(server) {
  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties.write || ch.properties.writeWithoutResponse) return ch;
    }
  }
  throw new Error('இந்த Bluetooth Device-ல் Print பண்ண ஏற்ற Characteristic கிடைக்கவில்லை. / No writable characteristic found on this Bluetooth device.');
}

export async function printViaBluetooth(payloadBytes) {
  if (!isBluetoothSupported()) throw new Error(UNSUPPORTED_MESSAGE.bluetooth);
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [0x18f0, '000018f0-0000-1000-8000-00805f9b34fb', 'battery_service', 'device_information'],
  });
  const server = await device.gatt.connect();
  try {
    const characteristic = await findWritableCharacteristic(server);
    const chunkSize = 180; // stay under typical BLE MTU
    for (let i = 0; i < payloadBytes.length; i += chunkSize) {
      const chunk = payloadBytes.slice(i, i + chunkSize);
      if (characteristic.properties.writeWithoutResponse) {
        await characteristic.writeValueWithoutResponse(chunk);
      } else {
        await characteristic.writeValue(chunk);
      }
    }
  } finally {
    device.gatt.disconnect();
  }
}

export async function printViaUsb(payloadBytes) {
  if (!isUsbSupported()) throw new Error(UNSUPPORTED_MESSAGE.usb);
  const device = await navigator.usb.requestDevice({ filters: [] });
  await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);
  const iface = device.configuration.interfaces[0];
  await device.claimInterface(iface.interfaceNumber);
  const outEndpoint = iface.alternates[0].endpoints.find((e) => e.direction === 'out');
  if (!outEndpoint) throw new Error('இந்த USB Device-ல் Print Output Endpoint கிடைக்கவில்லை. / No USB OUT endpoint found on this device.');
  try {
    await device.transferOut(outEndpoint.endpointNumber, payloadBytes);
  } finally {
    await device.close();
  }
}
