// =====================================================
// GR MANAGEMENT SYSTEM - Code.gs
// บริษัทกระจายสินค้า FMCG - ระบบจัดการรับสินค้า
// =====================================================

const SS = SpreadsheetApp.getActiveSpreadsheet();

const SHEET = {
  PO: 'PO', SUPPLIERS: 'Suppliers', APPOINTMENTS: 'Appointments',
  GR_RECORDS: 'GR_Records', HOLIDAYS: 'Holidays', PALETTE_PRICE: 'PalettePrice',
  CUSTOM_COLUMNS: 'CustomColumns', USERS: 'Users', SESSIONS: 'Sessions'
};

// ==================== WEB APP ENTRY ====================
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('ระบบจัดการรับสินค้า | GR Management')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

// ==================== SETUP (Run Once) ====================
function setupSheets() {
  const defs = [
    { name: SHEET.PO, headers: ['PO_ID','Supplier_Code','Supplier_Name','PO_Date','Description','Amount','Status','Created_By','Created_At'] },
    { name: SHEET.SUPPLIERS, headers: ['Supplier_Code','Supplier_Name','Contact_Person','Phone','Email','Password','Active'] },
    { name: SHEET.APPOINTMENTS, headers: ['Appt_ID','Supplier_Code','Supplier_Name','Appt_Date','Time_Slot','Warehouse','PO_IDs','Status','Note','Created_At'] },
    { name: SHEET.GR_RECORDS, headers: ['GR_ID','Appt_ID','Supplier_Code','Supplier_Name','PO_IDs','Driver_FirstName','Driver_LastName','Driver_Phone','Driver_ID_Card','Pallet_Price','Pallet_Count','Pallet_Total','Unload_Fee','Film_Fee','Total_Cost','Receiver','Start_Time','End_Time','Warehouse','Status','Notes','Created_By','Created_At'] },
    { name: SHEET.HOLIDAYS, headers: ['Date','Description','Type'] },
    { name: SHEET.PALETTE_PRICE, headers: ['Price','Label','Active'] },
    { name: SHEET.CUSTOM_COLUMNS, headers: ['Column_ID','Column_Name','Column_Type','Options','Required','Active','Sort_Order'] },
    { name: SHEET.USERS, headers: ['User_ID','Username','Password','Role','Name','Email','Active'] },
    { name: SHEET.SESSIONS, headers: ['Token','User_ID','Role','Name','Expires'] }
  ];
  defs.forEach(def => {
    let sheet = SS.getSheetByName(def.name);
    if (!sheet) sheet = SS.insertSheet(def.name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers])
        .setBackground('#1B2B5E').setFontColor('#FFFFFF').setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  seedDefaultData();
  Logger.log('✅ Setup complete!');
}

function seedDefaultData() {
  const u = SS.getSheetByName(SHEET.USERS);
  if (u.getLastRow() < 2) {
    u.appendRow(['U001','admin','admin1234','admin','ผู้ดูแลระบบ','admin@company.com','TRUE']);
    u.appendRow(['U002','gr01','gr1234','gr','ทีม GR นครปฐม','gr@company.com','TRUE']);
  }
  const p = SS.getSheetByName(SHEET.PALETTE_PRICE);
  if (p.getLastRow() < 2) {
    [[40,'พาเลท 40 บาท'],[60,'พาเลท 60 บาท'],[80,'พาเลท 80 บาท']].forEach(r => p.appendRow([...r,'TRUE']));
  }
  const h = SS.getSheetByName(SHEET.HOLIDAYS);
  if (h.getLastRow() < 2) {
    getThaiHolidayList().forEach(hol => h.appendRow([hol.date, hol.description, 'thai']));
  }
}

// ==================== AUTH ====================
function login(username, password) {
  // Supplier login
  const supData = SS.getSheetByName(SHEET.SUPPLIERS).getDataRange().getValues();
  for (let i = 1; i < supData.length; i++) {
    if (String(supData[i][0]) === String(username) && String(supData[i][5]) === String(password) && String(supData[i][6]) === 'TRUE') {
      const token = createSession(supData[i][0], 'supplier', supData[i][1]);
      return { success: true, token, role: 'supplier', name: supData[i][1], code: String(supData[i][0]) };
    }
  }
  // Staff login
  const userData = SS.getSheetByName(SHEET.USERS).getDataRange().getValues();
  for (let i = 1; i < userData.length; i++) {
    if (String(userData[i][1]) === String(username) && String(userData[i][2]) === String(password) && String(userData[i][6]) === 'TRUE') {
      const token = createSession(userData[i][0], userData[i][3], userData[i][4]);
      return { success: true, token, role: userData[i][3], name: userData[i][4] };
    }
  }
  return { success: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
}

function createSession(userId, role, name) {
  const token = Utilities.getUuid();
  const expires = new Date(Date.now() + 12 * 3600000).toISOString();
  SS.getSheetByName(SHEET.SESSIONS).appendRow([token, String(userId), role, name, expires]);
  return token;
}

function validateSession(token) {
  if (!token) return null;
  const data = SS.getSheetByName(SHEET.SESSIONS).getDataRange().getValues();
  const now = new Date();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === token && new Date(data[i][4]) > now)
      return { userId: String(data[i][1]), role: data[i][2], name: data[i][3] };
  }
  return null;
}

function logout(token) {
  const sheet = SS.getSheetByName(SHEET.SESSIONS);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === token) { sheet.deleteRow(i + 1); return { success: true }; }
  }
  return { success: false };
}

// ==================== PO ====================
function getPOs(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const data = SS.getSheetByName(SHEET.PO).getDataRange().getValues();
  if (data.length < 2) return { success: true, data: [] };
  const headers = data[0];
  const now = new Date();
  const hour = now.getHours();
  const todayStr = fmtDate(now);
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = {}; headers.forEach((h, j) => row[h] = String(data[i][j] ?? '')); row._row = i + 1;
    if (sess.role === 'supplier') {
      if (row.Supplier_Code !== sess.userId) continue;
      const poDate = row.PO_Date.split('T')[0];
      if (poDate === todayStr && hour < 17) continue;
      if (poDate > todayStr) continue;
    }
    rows.push(row);
  }
  return { success: true, data: rows };
}

function createPO(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role === 'supplier') return { error: 'ไม่มีสิทธิ์' };
  const id = 'PO' + Date.now();
  SS.getSheetByName(SHEET.PO).appendRow([id, d.supplierCode, d.supplierName, d.poDate, d.description || '', d.amount || 0, 'รอนัดหมาย', sess.name, new Date().toISOString()]);
  return { success: true, id };
}

function updatePOStatus(poIds, status) {
  if (!poIds || !poIds.length) return;
  const sheet = SS.getSheetByName(SHEET.PO);
  const data = sheet.getDataRange().getValues();
  poIds.forEach(pid => {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(pid).trim()) { sheet.getRange(i+1,7).setValue(status); break; }
    }
  });
}

// ==================== SUPPLIERS ====================
function getSuppliers(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const data = SS.getSheetByName(SHEET.SUPPLIERS).getDataRange().getValues();
  if (data.length < 2) return { success: true, data: [] };
  const headers = data[0]; const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = {}; headers.forEach((h, j) => { if (h !== 'Password') row[h] = String(data[i][j] ?? ''); }); row._row = i+1; rows.push(row);
  }
  return { success: true, data: rows };
}

function createSupplier(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.SUPPLIERS).appendRow([d.code, d.name, d.contactPerson||'', d.phone||'', d.email||'', d.password, 'TRUE']);
  return { success: true };
}

function updateSupplier(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.SUPPLIERS); const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(d.code)) {
      sheet.getRange(i+1,2).setValue(d.name); sheet.getRange(i+1,3).setValue(d.contactPerson||'');
      sheet.getRange(i+1,4).setValue(d.phone||''); sheet.getRange(i+1,5).setValue(d.email||'');
      if (d.password) sheet.getRange(i+1,6).setValue(d.password);
      sheet.getRange(i+1,7).setValue(d.active ? 'TRUE' : 'FALSE');
      return { success: true };
    }
  }
  return { error: 'ไม่พบ Supplier' };
}

// ==================== APPOINTMENTS ====================
// Warehouse mapping (code → province name)
const WAREHOUSE_MAP = {
  'W1': { code: 'W1', name: 'สมุทรสงคราม' },
  'W2': { code: 'W2', name: 'สุพรรณบุรี' },
  'W3': { code: 'W3', name: 'ราชบุรี' },
  'W4': { code: 'W4', name: 'นครปฐม' }
};

function getWarehouses() {
  return { success: true, data: Object.values(WAREHOUSE_MAP) };
}

// Slots are per (date + warehouse) — completely independent
function getTimeSlots(token, date, warehouse) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  if (!warehouse) return { error: 'กรุณาระบุคลังสินค้า' };
  const d = new Date(date + 'T00:00:00');
  if (d.getDay() === 0) return { error: 'ไม่สามารถนัดหมายวันอาทิตย์ได้' };
  if (getHolidayDateList().includes(date)) return { error: 'วันที่เลือกเป็นวันหยุดนักขัตฤกษ์' };

  // Generate 08:30 – 15:00 every 15 min
  const slots = []; let h = 8, m = 30;
  while (h < 15 || (h === 15 && m === 0)) {
    slots.push({ time: pad(h)+':'+pad(m), available: true, bookedBy: null });
    m += 15; if (m >= 60) { h++; m = 0; }
  }

  // Mark booked slots — filter by BOTH date AND warehouse
  const apptData = SS.getSheetByName(SHEET.APPOINTMENTS).getDataRange().getValues();
  for (let i = 1; i < apptData.length; i++) {
    const rowDate = String(apptData[i][3]).split('T')[0];
    const rowWarehouse = String(apptData[i][5]);   // col 5 = Warehouse
    const rowStatus   = String(apptData[i][7]);    // col 7 = Status
    if (rowDate === date && rowWarehouse === warehouse && rowStatus !== 'ยกเลิก') {
      const s = slots.find(x => x.time === String(apptData[i][4]));
      if (s) { s.available = false; s.bookedBy = String(apptData[i][2]); }
    }
  }
  return { success: true, data: slots };
}

function createAppointment(token, d) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const today = new Date(); today.setHours(0,0,0,0);
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate()+1);
  const apptDay = new Date(d.date + 'T00:00:00');
  if (apptDay < tomorrow) return { error: 'ต้องนัดหมายล่วงหน้าอย่างน้อย 1 วัน' };
  if (apptDay.getDay() === 0) return { error: 'ไม่สามารถนัดหมายวันอาทิตย์ได้' };
  if (getHolidayDateList().includes(d.date)) return { error: 'วันที่เลือกเป็นวันหยุดนักขัตฤกษ์' };
  const wh = d.warehouse || 'W4';
  const sheet = SS.getSheetByName(SHEET.APPOINTMENTS);
  const data = sheet.getDataRange().getValues();
  // Slot check: blocked only if same date + same time + same warehouse
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][3]).split('T')[0] === d.date &&
        String(data[i][4]) === d.timeSlot &&
        String(data[i][5]) === wh &&
        String(data[i][7]) !== 'ยกเลิก')
      return { error: 'ช่วงเวลานี้ถูกจองแล้วสำหรับคลังนี้ กรุณาเลือกเวลาอื่น' };
  }
  const supplierCode = sess.role === 'supplier' ? sess.userId : d.supplierCode;
  const supplierName = sess.role === 'supplier' ? sess.name : d.supplierName;
  const poIdsArr = Array.isArray(d.poIds) ? d.poIds : [d.poIds];
  const id = 'APPT' + Date.now();
  // Cols: Appt_ID, Supplier_Code, Supplier_Name, Appt_Date, Time_Slot, Warehouse, PO_IDs, Status, Note, Created_At
  sheet.appendRow([id, supplierCode, supplierName, d.date, d.timeSlot, wh, poIdsArr.join(','), 'ยืนยัน', d.note||'', new Date().toISOString()]);
  updatePOStatus(poIdsArr, 'นัดหมายแล้ว');
  return { success: true, id };
}

function getAppointments(token, filters) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const data = SS.getSheetByName(SHEET.APPOINTMENTS).getDataRange().getValues();
  if (data.length < 2) return { success: true, data: [] };
  const headers = data[0]; const rows = []; filters = filters || {};
  for (let i = 1; i < data.length; i++) {
    const row = {}; headers.forEach((h,j) => row[h] = String(data[i][j] ?? '')); row._row = i+1;
    if (sess.role === 'supplier' && row.Supplier_Code !== sess.userId) continue;
    if (filters.date && row.Appt_Date.split('T')[0] !== filters.date) continue;
    if (filters.month && !row.Appt_Date.split('T')[0].startsWith(filters.month)) continue;
    rows.push(row);
  }
  rows.sort((a,b) => a.Appt_Date.localeCompare(b.Appt_Date) || a.Time_Slot.localeCompare(b.Time_Slot));
  return { success: true, data: rows };
}

function cancelAppointment(token, apptId) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const sheet = SS.getSheetByName(SHEET.APPOINTMENTS); const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(apptId)) {
      if (sess.role === 'supplier' && String(data[i][1]) !== sess.userId) return { error: 'ไม่มีสิทธิ์' };
      sheet.getRange(i+1, 8).setValue('ยกเลิก');              // col 8 = Status
      updatePOStatus(String(data[i][6]).split(','), 'รอนัดหมาย'); // col 6 = PO_IDs (0-indexed)
      return { success: true };
    }
  }
  return { error: 'ไม่พบการนัดหมาย' };
}

// ==================== GR RECORDS ====================
function createGRRecord(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role === 'supplier') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.GR_RECORDS);
  const id = 'GR' + Date.now();
  const palletTotal = (Number(d.palletPrice)||0) * (Number(d.palletCount)||0);
  const totalCost = palletTotal + (Number(d.unloadFee)||0) + (Number(d.filmFee)||0);
  const baseRow = [id, d.apptId, d.supplierCode, d.supplierName, d.poIds,
    d.driverFirstName, d.driverLastName, d.driverPhone, d.driverIdCard,
    d.palletPrice, d.palletCount, palletTotal, d.unloadFee||0, d.filmFee||0, totalCost,
    d.receiver, d.startTime, d.endTime||'', d.warehouse||'W4', 'รับสินค้าแล้ว', d.notes||'', sess.name, new Date().toISOString()];
  _getCustomColumnsData().forEach(col => baseRow.push(d.custom ? (d.custom[col.Column_ID]||'') : ''));
  sheet.appendRow(baseRow);
  if (d.apptId) {
    const aSheet = SS.getSheetByName(SHEET.APPOINTMENTS); const aData = aSheet.getDataRange().getValues();
    for (let i = 1; i < aData.length; i++) {
      if (String(aData[i][0]) === String(d.apptId)) { aSheet.getRange(i+1,8).setValue('รับสินค้าแล้ว'); break; } // col 8 = Status
    }
  }
  if (d.poIds) updatePOStatus(String(d.poIds).split(','), 'รับสินค้าแล้ว');
  return { success: true, id };
}

function getGRRecords(token) {
  const sess = validateSession(token);
  if (!sess || sess.role === 'supplier') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.GR_RECORDS); const data = sheet.getDataRange().getValues();
  if (data.length < 2) return { success: true, data: [], headers: [] };
  const headers = data[0]; const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = {}; headers.forEach((h,j) => row[h] = String(data[i][j] ?? '')); rows.push(row);
  }
  return { success: true, data: rows, headers };
}

function getGRByAppt(token, apptId) {
  const sess = validateSession(token);
  if (!sess || sess.role === 'supplier') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.GR_RECORDS); const data = sheet.getDataRange().getValues();
  if (data.length < 2) return { success: true, data: null };
  const headers = data[0];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]) === String(apptId)) {
      const row = {}; headers.forEach((h,j) => row[h] = String(data[i][j] ?? '')); return { success: true, data: row };
    }
  }
  return { success: true, data: null };
}

// ==================== HOLIDAYS ====================
function getHolidays(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const data = SS.getSheetByName(SHEET.HOLIDAYS).getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < data.length; i++) rows.push({ date: String(data[i][0]).split('T')[0], description: String(data[i][1]), type: String(data[i][2]) });
  rows.sort((a,b) => a.date.localeCompare(b.date));
  return { success: true, data: rows };
}

function getHolidayDateList() {
  const data = SS.getSheetByName(SHEET.HOLIDAYS).getDataRange().getValues();
  const list = [];
  for (let i = 1; i < data.length; i++) list.push(String(data[i][0]).split('T')[0]);
  return list;
}

function addHoliday(token, date, description) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.HOLIDAYS).appendRow([date, description, 'custom']);
  return { success: true };
}

function deleteHoliday(token, date) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.HOLIDAYS); const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).split('T')[0] === date) { sheet.deleteRow(i+1); return { success: true }; }
  }
  return { error: 'ไม่พบข้อมูล' };
}

function getThaiHolidaySuggestions() { return { success: true, data: getThaiHolidayList() }; }

function getThaiHolidayList() {
  return [
    {date:'2025-01-01',description:'วันขึ้นปีใหม่'},{date:'2025-02-12',description:'วันมาฆบูชา'},
    {date:'2025-04-06',description:'วันจักรี'},{date:'2025-04-13',description:'วันสงกรานต์'},
    {date:'2025-04-14',description:'วันสงกรานต์'},{date:'2025-04-15',description:'วันสงกรานต์'},
    {date:'2025-05-01',description:'วันแรงงานแห่งชาติ'},{date:'2025-05-05',description:'วันฉัตรมงคล'},
    {date:'2025-05-11',description:'วันวิสาขบูชา'},{date:'2025-06-03',description:'วันเฉลิมพระชนมพรรษา สมเด็จพระนางเจ้าฯ'},
    {date:'2025-07-10',description:'วันอาสาฬหบูชา'},{date:'2025-07-11',description:'วันเข้าพรรษา'},
    {date:'2025-07-28',description:'วันเฉลิมพระชนมพรรษา รัชกาลที่ 10'},{date:'2025-08-12',description:'วันแม่แห่งชาติ'},
    {date:'2025-10-13',description:'วันคล้ายวันสวรรคต รัชกาลที่ 9'},{date:'2025-10-23',description:'วันปิยมหาราช'},
    {date:'2025-12-05',description:'วันพ่อแห่งชาติ'},{date:'2025-12-10',description:'วันรัฐธรรมนูญ'},
    {date:'2025-12-31',description:'วันสิ้นปี'},{date:'2026-01-01',description:'วันขึ้นปีใหม่'},
    {date:'2026-04-06',description:'วันจักรี'},{date:'2026-04-13',description:'วันสงกรานต์'},
    {date:'2026-04-14',description:'วันสงกรานต์'},{date:'2026-04-15',description:'วันสงกรานต์'},
    {date:'2026-05-01',description:'วันแรงงานแห่งชาติ'},{date:'2026-05-04',description:'วันฉัตรมงคล'},
    {date:'2026-07-28',description:'วันเฉลิมพระชนมพรรษา รัชกาลที่ 10'},{date:'2026-08-12',description:'วันแม่แห่งชาติ'},
    {date:'2026-10-23',description:'วันปิยมหาราช'},{date:'2026-12-05',description:'วันพ่อแห่งชาติ'},
    {date:'2026-12-10',description:'วันรัฐธรรมนูญ'},{date:'2026-12-31',description:'วันสิ้นปี'}
  ];
}

// ==================== PALETTE PRICES ====================
function getPalettePrices(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const data = SS.getSheetByName(SHEET.PALETTE_PRICE).getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][2]) === 'TRUE') rows.push({ price: Number(data[i][0]), label: String(data[i][1]), _row: i+1 });
  }
  return { success: true, data: rows };
}

function addPalettePrice(token, price, label) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.PALETTE_PRICE).appendRow([Number(price), label, 'TRUE']);
  return { success: true };
}

function deletePalettePrice(token, row) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.PALETTE_PRICE).deleteRow(Number(row));
  return { success: true };
}

// ==================== CUSTOM COLUMNS ====================
function getCustomColumns(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  return { success: true, data: _getCustomColumnsData() };
}

function _getCustomColumnsData() {
  const data = SS.getSheetByName(SHEET.CUSTOM_COLUMNS).getDataRange().getValues();
  if (data.length < 2) return [];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][5]) === 'TRUE') rows.push({ Column_ID: String(data[i][0]), Column_Name: String(data[i][1]), Column_Type: String(data[i][2]), Options: String(data[i][3]), Required: String(data[i][4]) === 'TRUE', Sort_Order: Number(data[i][6]), _row: i+1 });
  }
  return rows.sort((a,b) => a.Sort_Order - b.Sort_Order);
}

function addCustomColumn(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  const sheet = SS.getSheetByName(SHEET.CUSTOM_COLUMNS);
  const id = 'COL' + Date.now();
  sheet.appendRow([id, d.name, d.type, d.options||'', d.required ? 'TRUE' : 'FALSE', 'TRUE', sheet.getLastRow()]);
  const grSheet = SS.getSheetByName(SHEET.GR_RECORDS);
  grSheet.getRange(1, grSheet.getLastColumn()+1).setValue(d.name).setBackground('#1B2B5E').setFontColor('#FFFFFF').setFontWeight('bold');
  return { success: true };
}

function deleteCustomColumn(token, row) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.CUSTOM_COLUMNS).getRange(Number(row), 6).setValue('FALSE');
  return { success: true };
}

// ==================== USERS ====================
function getUsers(token) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  const data = SS.getSheetByName(SHEET.USERS).getDataRange().getValues();
  if (data.length < 2) return { success: true, data: [] };
  const headers = data[0]; const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = {}; headers.forEach((h,j) => { if (h !== 'Password') row[h] = String(data[i][j] ?? ''); }); row._row = i+1; rows.push(row);
  }
  return { success: true, data: rows };
}

function createUser(token, d) {
  const sess = validateSession(token);
  if (!sess || sess.role !== 'admin') return { error: 'ไม่มีสิทธิ์' };
  SS.getSheetByName(SHEET.USERS).appendRow(['U'+Date.now(), d.username, d.password, d.role, d.name, d.email||'', 'TRUE']);
  return { success: true };
}

function getDashboardStats(token) {
  const sess = validateSession(token);
  if (!sess) return { error: 'กรุณาเข้าสู่ระบบ' };
  const today = fmtDate(new Date()); const monthPrefix = today.substring(0,7);
  const aData = SS.getSheetByName(SHEET.APPOINTMENTS).getDataRange().getValues();
  let todayAppts=0, pendingAppts=0, thisMonthAppts=0;
  for (let i = 1; i < aData.length; i++) {
    const rowDate = String(aData[i][3]).split('T')[0]; const status = String(aData[i][7]); // col 7 = Status
    if (status === 'ยกเลิก') continue;
    if (rowDate === today) todayAppts++;
    if (status === 'ยืนยัน') pendingAppts++;
    if (rowDate.startsWith(monthPrefix)) thisMonthAppts++;
  }
  const pData = SS.getSheetByName(SHEET.PO).getDataRange().getValues();
  let pendingPOs = 0;
  for (let i = 1; i < pData.length; i++) { if (String(pData[i][6]) === 'รอนัดหมาย') pendingPOs++; }
  return { success: true, todayAppts, pendingAppts, thisMonthAppts, pendingPOs, today };
}

function pad(n) { return String(n).padStart(2,'0'); }
function fmtDate(d) { return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
