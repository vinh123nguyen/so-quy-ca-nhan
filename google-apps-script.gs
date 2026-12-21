// ==========================================================
// SO QUY CA NHAN - GOOGLE SHEETS SYNC + GMAIL OTP + PHAN QUYEN TUNG MAN HINH
// Tự động tạo / nâng cấp 2 sheet:
//   1. Transactions: id | type | date | amount | currency | createdAt
//   2. Users:
//      email | fullName | viewHome | addDeposit | addWithdraw |
//      viewDepositHistory | deleteDeposit | viewWithdrawHistory | deleteWithdraw |
//      isAdmin | active | createdAt
// ==========================================================

const DEFAULT_OWNER_EMAIL = 'quangvinh24689@gmail.com';
const TX_SHEET_NAME = 'Transactions';
const TX_HEADERS = ['id', 'type', 'date', 'amount', 'currency', 'createdAt', 'reason', 'createdBy', 'withdrawType'];

const USER_SHEET_NAME = 'Users';
const USER_HEADERS = [
  'email',
  'fullName',
  'viewHome',
  'addDeposit',
  'addWithdraw',
  'viewDepositHistory',
  'deleteDeposit',
  'viewWithdrawHistory',
  'deleteWithdraw',
  'isAdmin',
  'active',
  'biometricFingerprint',
  'biometricFace',
  'viewReport6Months',
  'viewReportMonthRatio',
  'viewReportTotalRatio',
  'viewUsers',
  'editUsers',
  'viewLoginHistory',
  'manageGoals',
  'exportStatement',
  'createdAt',
];

const LOGIN_HISTORY_SHEET_NAME = 'LoginHistory';
const LOGIN_HISTORY_HEADERS = ['id', 'email', 'loginAt', 'method'];

const WITHDRAW_TYPE_SHEET_NAME = 'WithdrawTypes';
const WITHDRAW_TYPE_HEADERS = ['name'];
const SEED_WITHDRAW_TYPES = [
  'Chi tiêu cá nhân',
  'Đầu tư',
  'Ăn uống / Sinh hoạt',
  'Hóa đơn / Nhà cửa',
  'Sức khỏe / Giáo dục',
  'Mua sắm / Giải trí',
  'Khác',
];

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày
const OTP_TTL_SECONDS = 300; // 5 phút
const REQ_TTL_MS = 48 * 60 * 60 * 1000; // 48 giờ

function getOwnerEmail() {
  const saved = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  if (saved && isValidEmail(saved)) {
    return String(saved).trim().toLowerCase();
  }
  return DEFAULT_OWNER_EMAIL.trim().toLowerCase();
}

function isTruthy(val) {
  if (val === true) return true;
  const s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'CO' || s === 'CÓ';
}

function getOrCreateTxSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TX_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(TX_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(TX_HEADERS);
    sheet.getRange(1, 1, 1, TX_HEADERS.length).setFontWeight('bold');
  } else {
    // Tự động thêm cột reason (7), createdBy (8) và withdrawType (9) vào sheet Transactions cũ
    if (sheet.getLastColumn() < 7) {
      sheet.getRange(1, 7).setValue('reason').setFontWeight('bold');
    }
    if (sheet.getLastColumn() < 8) {
      sheet.getRange(1, 8).setValue('createdBy').setFontWeight('bold');
    }
    if (sheet.getLastColumn() < 9) {
      sheet.getRange(1, 9).setValue('withdrawType').setFontWeight('bold');
    }
  }
  return sheet;
}

function getOrCreateLoginHistorySheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(LOGIN_HISTORY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOGIN_HISTORY_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(LOGIN_HISTORY_HEADERS);
    sheet.getRange(1, 1, 1, LOGIN_HISTORY_HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function getOrCreateWithdrawTypeSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(WITHDRAW_TYPE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(WITHDRAW_TYPE_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(WITHDRAW_TYPE_HEADERS);
    sheet.getRange(1, 1, 1, WITHDRAW_TYPE_HEADERS.length).setFontWeight('bold');
    const rows = SEED_WITHDRAW_TYPES.map(function (name) { return [name]; });
    sheet.getRange(2, 1, rows.length, 1).setValues(rows);
  }
  return sheet;
}

function readWithdrawTypes() {
  const sheet = getOrCreateWithdrawTypeSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const name = String(values[i][0] || '').trim();
    if (name && list.indexOf(name) === -1) {
      list.push(name);
    }
  }
  return list;
}

function recordLoginHistory(email, method) {
  try {
    const sheet = getOrCreateLoginHistorySheet();
    const id = 'lh_' + Date.now() + '_' + Utilities.getUuid().slice(0, 6);
    const nowStr = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    sheet.appendRow([id, String(email || '').trim().toLowerCase(), "'" + nowStr, String(method || 'email_otp')]);
  } catch (e) {}
}

function readLoginHistory() {
  const sheet = getOrCreateLoginHistorySheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, LOGIN_HISTORY_HEADERS.length).getValues();
  const list = [];
  for (let i = values.length - 1; i >= 0; i--) {
    const row = values[i];
    const id = String(row[0] || '').trim();
    const email = String(row[1] || '').trim().toLowerCase();
    let loginAt = row[2];
    if (loginAt instanceof Date) {
      loginAt = Utilities.formatDate(loginAt, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    } else {
      loginAt = String(loginAt || '').trim();
    }
    const method = String(row[3] || '').trim();
    if (!email) continue;
    list.push({ id, email, loginAt, method });
  }
  return list;
}

function readGoalsConfig() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty('GOALS_CONFIG');
    if (!raw) return { goalName: '', goalAmount: 0, monthlyWithdrawLimit: 0 };
    const p = JSON.parse(raw);
    return {
      goalName: String(p.goalName || ''),
      goalAmount: Number(p.goalAmount) || 0,
      monthlyWithdrawLimit: Number(p.monthlyWithdrawLimit) || 0,
    };
  } catch (e) {
    return { goalName: '', goalAmount: 0, monthlyWithdrawLimit: 0 };
  }
}

function saveGoalsConfigProp(cfg) {
  const clean = {
    goalName: String((cfg && cfg.goalName) || '').trim(),
    goalAmount: Math.max(0, Number((cfg && cfg.goalAmount) || 0) || 0),
    monthlyWithdrawLimit: Math.max(0, Number((cfg && cfg.monthlyWithdrawLimit) || 0) || 0),
  };
  PropertiesService.getScriptProperties().setProperty('GOALS_CONFIG', JSON.stringify(clean));
  return clean;
}

function readReportRecipients() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty('REPORT_RECIPIENTS');
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) return arr;
    }
  } catch (e) {}
  return [getOwnerEmail()];
}

function saveReportRecipients(rawList) {
  const tokens = Array.isArray(rawList)
    ? rawList
    : String(rawList || '').split(/[,;\n\r]+/);
  const unique = [];
  for (let i = 0; i < tokens.length; i++) {
    const em = String(tokens[i] || '').trim().toLowerCase();
    if (isValidEmail(em) && unique.indexOf(em) === -1) {
      unique.push(em);
    }
  }
  if (unique.length === 0) {
    unique.push(getOwnerEmail());
  }
  PropertiesService.getScriptProperties().setProperty('REPORT_RECIPIENTS', JSON.stringify(unique));
  return unique;
}

function readReportSchedule() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty('REPORT_SCHEDULE');
    if (raw) {
      const parsed = JSON.parse(raw);
      const dayVal = String(parsed.day || 'LAST');
      const validDay = (dayVal === 'LAST' || ['28', '29', '30', '31'].indexOf(dayVal) !== -1) ? dayVal : 'LAST';
      return { enabled: Boolean(parsed.enabled), day: validDay };
    }
  } catch (e) {}
  return { enabled: false, day: 'LAST' };
}

function saveReportSchedule(enabled, day) {
  const dayStr = String(day || 'LAST').trim().toUpperCase();
  const validDay = (dayStr === 'LAST' || ['28', '29', '30', '31'].indexOf(dayStr) !== -1) ? dayStr : 'LAST';
  const cfg = { enabled: Boolean(enabled), day: validDay };
  PropertiesService.getScriptProperties().setProperty('REPORT_SCHEDULE', JSON.stringify(cfg));
  syncMonthlyReportTrigger(cfg.enabled);
  return cfg;
}

function syncMonthlyReportTrigger(enabled) {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runScheduledMonthlyReport') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  if (enabled) {
    // Kiểm tra lúc 20h mỗi ngày, chỉ gửi đúng ngày cuối tháng đã chọn
    ScriptApp.newTrigger('runScheduledMonthlyReport')
      .timeBased()
      .everyDays(1)
      .atHour(20)
      .create();
  }
}

function getOrCreateUserSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(USER_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(USER_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(USER_HEADERS);
    sheet.getRange(1, 1, 1, USER_HEADERS.length).setFontWeight('bold');
    const ownerEmail = getOwnerEmail();
    if (ownerEmail) {
      sheet.appendRow([
        ownerEmail, 'Chủ tài khoản',
        true, true, true, true, true, true, true, true, true,
        false, false,
        true, true, true,
        true, true, true,
        true, true,
        new Date().toISOString(),
      ]);
    }
    return sheet;
  }

  // Tự động nâng cấp nếu sheet Users chưa có cột manageGoals (cột 20)
  const col20Header = sheet.getLastColumn() >= 20 ? String(sheet.getRange(1, 20).getValue() || '').trim() : '';
  if (col20Header !== 'manageGoals') {
    const lastRow = sheet.getLastRow();
    const oldCols = sheet.getLastColumn();
    const migrated = [];
    if (lastRow > 1) {
      const oldRows = sheet.getRange(2, 1, lastRow - 1, oldCols).getValues();
      const hasPerScreen = oldCols >= 12 && String(sheet.getRange(1, 3).getValue() || '').trim() === 'viewHome';
      const hasBio = oldCols >= 14 && String(sheet.getRange(1, 12).getValue() || '').trim() === 'biometricFingerprint';
      const hasReports = oldCols >= 17 && String(sheet.getRange(1, 14).getValue() || '').trim() === 'viewReport6Months';
      const hasAdminTabs = oldCols >= 20 && String(sheet.getRange(1, 17).getValue() || '').trim() === 'viewUsers';
      for (let i = 0; i < oldRows.length; i++) {
        const r = oldRows[i];
        const em = String(r[0] || '').trim().toLowerCase();
        if (!em) continue;
        const name = String(r[1] || em).trim();
        const isOwner = em === getOwnerEmail();
        if (hasPerScreen) {
          const vHome = isOwner ? true : isTruthy(r[2]);
          const isAdm = isOwner ? true : isTruthy(r[9]);
          const bioFp = hasBio ? isTruthy(r[11]) : false;
          const bioFace = hasBio ? isTruthy(r[12]) : false;
          const r6 = isOwner ? true : (hasReports ? isTruthy(r[13]) : vHome);
          const rm = isOwner ? true : (hasReports ? isTruthy(r[14]) : vHome);
          const rt = isOwner ? true : (hasReports ? isTruthy(r[15]) : vHome);
          const vU = isOwner ? true : (hasAdminTabs ? isTruthy(r[16]) : isAdm);
          const eU = isOwner ? true : (hasAdminTabs ? isTruthy(r[17]) : isAdm);
          const vLH = isOwner ? true : (hasAdminTabs ? isTruthy(r[18]) : isAdm);
          const created = String(r[oldCols - 1] || new Date().toISOString());
          migrated.push([
            em, name,
            vHome,
            isOwner ? true : isTruthy(r[3]),
            isOwner ? true : isTruthy(r[4]),
            isOwner ? true : isTruthy(r[5]),
            isOwner ? true : isTruthy(r[6]),
            isOwner ? true : isTruthy(r[7]),
            isOwner ? true : isTruthy(r[8]),
            isAdm,
            isOwner ? true : isTruthy(r[10]),
            bioFp, bioFace,
            r6, rm, rt,
            vU, eU, vLH,
            isOwner, isOwner,
            created,
          ]);
        } else {
          const oldView = isOwner ? true : isTruthy(r[2]);
          const oldAdd = isOwner ? true : isTruthy(r[3]);
          const oldDel = isOwner ? true : isTruthy(r[4]);
          const oldAdmin = isOwner ? true : (oldCols >= 8 ? isTruthy(r[5]) : false);
          const oldActive = isOwner ? true : (oldCols >= 8 ? isTruthy(r[6]) : isTruthy(r[5]));
          const created = String(r[oldCols - 1] || new Date().toISOString());
          migrated.push([
            em, name,
            oldView, oldAdd, oldAdd,
            oldView, oldDel,
            oldView, oldDel,
            oldAdmin, oldActive,
            false, false,
            oldView, oldView, oldView,
            oldAdmin, oldAdmin, oldAdmin,
            isOwner, isOwner,
            created,
          ]);
        }
      }
    }
    sheet.clear();
    sheet.getRange(1, 1, 1, USER_HEADERS.length).setValues([USER_HEADERS]).setFontWeight('bold');
    if (migrated.length > 0) {
      sheet.getRange(2, 1, migrated.length, USER_HEADERS.length).setValues(migrated);
    }
  }

  return sheet;
}

function jsonOutput(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function htmlPage(title, heading, message, isSuccess) {
  const color = isSuccess ? '#006837' : '#c62828';
  const bg = isSuccess ? '#eef9f2' : '#fdeeee';
  const html = '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + '</title>'
    + '<style>body{font-family:-apple-system,Segoe UI,sans-serif;background:#f1f5f3;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;}'
    + '.card{max-width:440px;width:100%;background:#fff;border-radius:18px;padding:28px 24px;text-align:center;box-shadow:0 12px 32px rgba(0,50,25,.12);}'
    + '.badge{display:inline-block;padding:8px 16px;border-radius:999px;background:' + bg + ';color:' + color + ';font-weight:700;font-size:13px;margin-bottom:14px;}'
    + 'h1{margin:0 0 10px;font-size:20px;color:#10241b;}p{margin:0;font-size:14px;color:#4a6056;line-height:1.55;}</style>'
    + '</head><body><div class="card"><div class="badge">Sổ Quỹ Cá Nhân</div>'
    + '<h1>' + heading + '</h1><p>' + message + '</p></div></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title);
}

function normalizeDateCell(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val || '').trim();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function readAllUsers() {
  const sheet = getOrCreateUserSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, USER_HEADERS.length).getValues();
  const ownerEmail = getOwnerEmail();
  const list = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const rowEmail = String(row[0] || '').trim().toLowerCase();
    if (!rowEmail) continue;
    const isOwner = rowEmail === ownerEmail;
    list.push({
      rowIndex: i + 2,
      email: rowEmail,
      fullName: String(row[1] || rowEmail).trim(),
      viewHome: isOwner ? true : isTruthy(row[2]),
      addDeposit: isOwner ? true : isTruthy(row[3]),
      addWithdraw: isOwner ? true : isTruthy(row[4]),
      viewDepositHistory: isOwner ? true : isTruthy(row[5]),
      deleteDeposit: isOwner ? true : isTruthy(row[6]),
      viewWithdrawHistory: isOwner ? true : isTruthy(row[7]),
      deleteWithdraw: isOwner ? true : isTruthy(row[8]),
      isAdmin: isOwner ? true : isTruthy(row[9]),
      active: isOwner ? true : isTruthy(row[10]),
      biometricFingerprint: isTruthy(row[11]),
      biometricFace: isTruthy(row[12]),
      viewReport6Months: isOwner ? true : isTruthy(row[13]),
      viewReportMonthRatio: isOwner ? true : isTruthy(row[14]),
      viewReportTotalRatio: isOwner ? true : isTruthy(row[15]),
      viewUsers: isOwner ? true : isTruthy(row[16]),
      editUsers: isOwner ? true : isTruthy(row[17]),
      viewLoginHistory: isOwner ? true : isTruthy(row[18]),
      manageGoals: isOwner ? true : isTruthy(row[19]),
      exportStatement: isOwner ? true : isTruthy(row[20]),
      isOwner: isOwner,
      createdAt: String(row[21] || ''),
    });
  }
  return list;
}

function findUserByEmail(email) {
  const target = String(email || '').trim().toLowerCase();
  const users = readAllUsers();
  for (let i = 0; i < users.length; i++) {
    if (users[i].email === target) return users[i];
  }
  return null;
}

function toPublicUser(user) {
  return {
    email: user.email,
    fullName: user.fullName,
    viewHome: Boolean(user.viewHome),
    addDeposit: Boolean(user.addDeposit),
    addWithdraw: Boolean(user.addWithdraw),
    viewDepositHistory: Boolean(user.viewDepositHistory),
    deleteDeposit: Boolean(user.deleteDeposit),
    viewWithdrawHistory: Boolean(user.viewWithdrawHistory),
    deleteWithdraw: Boolean(user.deleteWithdraw),
    isAdmin: Boolean(user.isAdmin || user.viewUsers || user.viewLoginHistory),
    active: Boolean(user.active),
    biometricFingerprint: Boolean(user.biometricFingerprint),
    biometricFace: Boolean(user.biometricFace),
    viewReport6Months: Boolean(user.viewReport6Months),
    viewReportMonthRatio: Boolean(user.viewReportMonthRatio),
    viewReportTotalRatio: Boolean(user.viewReportTotalRatio),
    viewUsers: Boolean(user.viewUsers),
    editUsers: Boolean(user.editUsers),
    viewLoginHistory: Boolean(user.viewLoginHistory),
    manageGoals: Boolean(user.manageGoals),
    exportStatement: Boolean(user.exportStatement),
    isOwner: Boolean(user.isOwner),
  };
}

function upsertApprovedUser(email, fullName, perms) {
  const sheet = getOrCreateUserSheet();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(fullName || cleanEmail).trim();

  const rowData = [
    cleanName,
    Boolean(perms.viewHome),
    Boolean(perms.addDeposit),
    Boolean(perms.addWithdraw),
    Boolean(perms.viewDepositHistory),
    Boolean(perms.deleteDeposit),
    Boolean(perms.viewWithdrawHistory),
    Boolean(perms.deleteWithdraw),
    Boolean(perms.isAdmin || perms.viewUsers || perms.viewLoginHistory),
    true,
  ];
  const extraData = [
    Boolean(perms.viewReport6Months),
    Boolean(perms.viewReportMonthRatio),
    Boolean(perms.viewReportTotalRatio),
    Boolean(perms.viewUsers),
    Boolean(perms.editUsers),
    Boolean(perms.viewLoginHistory),
    Boolean(perms.manageGoals),
    Boolean(perms.exportStatement),
  ];

  const existing = findUserByEmail(cleanEmail);
  if (existing) {
    sheet.getRange(existing.rowIndex, 2, 1, rowData.length).setValues([rowData]);
    sheet.getRange(existing.rowIndex, 14, 1, extraData.length).setValues([extraData]);
  } else {
    sheet.appendRow([cleanEmail].concat(rowData).concat([false, false]).concat(extraData).concat([new Date().toISOString()]));
  }
}

function revokeUserSessions(email) {
  const target = String(email || '').trim().toLowerCase();
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  const keys = Object.keys(all);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k.indexOf('SESSION_') !== 0) continue;
    try {
      const sess = JSON.parse(all[k]);
      if (sess && String(sess.email || '').trim().toLowerCase() === target) {
        props.deleteProperty(k);
      }
    } catch (e) {}
  }
  CacheService.getScriptCache().remove('OTP_' + target);
}

function createSessionToken(user) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SESSION_' + token, JSON.stringify({
    email: user.email,
    exp: Date.now() + TOKEN_TTL_MS,
  }));
  return token;
}

function validateSessionToken(token) {
  if (!token) return null;
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('SESSION_' + String(token).trim());
  if (!raw) return null;

  try {
    const sess = JSON.parse(raw);
    if (!sess || !sess.email || Date.now() > Number(sess.exp || 0)) {
      props.deleteProperty('SESSION_' + String(token).trim());
      return null;
    }
    const user = findUserByEmail(sess.email);
    if (!user || !user.active) {
      props.deleteProperty('SESSION_' + String(token).trim());
      return null;
    }
    return user;
  } catch (e) {
    return null;
  }
}

function readAllTransactions() {
  const sheet = getOrCreateTxSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, TX_HEADERS.length).getValues();
  const data = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const id = String(row[0] || '').trim();
    const type = String(row[1] || '').trim();
    const date = normalizeDateCell(row[2]);
    const amount = Number(row[3]);
    const currency = String(row[4] || 'VND').trim().toUpperCase();
    const createdAt = Number(row[5]) || Date.now();
    const reason = String(row[6] || '').trim();
    const createdBy = String(row[7] || '').trim().toLowerCase();
    const rawWithdrawType = String(row[8] || '').trim();
    const withdrawType = type === 'withdraw' ? (rawWithdrawType || 'Chi tiêu cá nhân') : '';

    if (!id || (type !== 'deposit' && type !== 'withdraw') || !date || !isFinite(amount) || amount <= 0) {
      continue;
    }
    data.push({ id, type, date, amount, currency, createdAt, reason, createdBy, withdrawType });
  }
  return data;
}

function getTransactionsForUser(user) {
  if (!user) return [];
  const all = readAllTransactions();
  if (user.viewHome || user.viewReportMonthRatio || user.viewReportTotalRatio) return all;
  return all.filter(function (tx) {
    if (tx.type === 'deposit') return Boolean(user.viewDepositHistory || user.viewReport6Months);
    if (tx.type === 'withdraw') return Boolean(user.viewWithdrawHistory);
    return false;
  });
}

function resolvePresetPermissions(preset) {
  if (preset === 'access_only') {
    return {
      viewHome: false, addDeposit: false, addWithdraw: false,
      viewDepositHistory: false, deleteDeposit: false,
      viewWithdrawHistory: false, deleteWithdraw: false,
      viewReport6Months: false, viewReportMonthRatio: false, viewReportTotalRatio: false,
      isAdmin: false,
      label: 'Chỉ vào (Tất cả quyền đang tắt — Admin tự cấp sau)',
    };
  }
  if (preset === 'full') {
    return {
      viewHome: true, addDeposit: true, addWithdraw: true,
      viewDepositHistory: true, deleteDeposit: true,
      viewWithdrawHistory: true, deleteWithdraw: true,
      viewReport6Months: true, viewReportMonthRatio: true, viewReportTotalRatio: true,
      isAdmin: false,
      label: 'Toàn quyền sử dụng (Tất cả màn hình)',
    };
  }
  if (preset === 'add_only') {
    return {
      viewHome: false, addDeposit: true, addWithdraw: true,
      viewDepositHistory: false, deleteDeposit: false,
      viewWithdrawHistory: false, deleteWithdraw: false,
      viewReport6Months: false, viewReportMonthRatio: false, viewReportTotalRatio: false,
      isAdmin: false,
      label: 'Chỉ thêm Gửi/Rút (Ẩn số dư & lịch sử)',
    };
  }
  return {
    viewHome: true, addDeposit: false, addWithdraw: false,
    viewDepositHistory: true, deleteDeposit: false,
    viewWithdrawHistory: true, deleteWithdraw: false,
    viewReport6Months: true, viewReportMonthRatio: true, viewReportTotalRatio: true,
    isAdmin: false,
    label: 'Chỉ xem',
  };
}

function doGet(e) {
  try {
    getOrCreateUserSheet();
    getOrCreateTxSheet();
    getOrCreateWithdrawTypeSheet();

    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || '').trim();

    if (action === 'approve' || action === 'reject') {
      const reqToken = String(params.req || '').trim();
      const props = PropertiesService.getScriptProperties();
      const key = 'ACCESS_REQ_' + reqToken;
      const raw = props.getProperty(key);

      if (!raw) {
        return htmlPage(
          'Yêu cầu không tồn tại',
          'Liên kết đã hết hạn hoặc đã được xử lý',
          'Yêu cầu cấp quyền này không còn hiệu lực.',
          false
        );
      }

      const reqData = JSON.parse(raw);
      props.deleteProperty(key);

      if (Date.now() > Number(reqData.exp || 0)) {
        return htmlPage(
          'Yêu cầu đã hết hạn',
          'Liên kết duyệt đã hết hạn',
          'Vui lòng yêu cầu người dùng gửi lại yêu cầu mới.',
          false
        );
      }

      if (action === 'reject') {
        return htmlPage(
          'Đã từ chối yêu cầu',
          'Đã từ chối cấp quyền',
          'Email <strong>' + reqData.email + '</strong> không được thêm vào hệ thống.',
          false
        );
      }

      const preset = resolvePresetPermissions(String(params.preset || 'view_only'));
      upsertApprovedUser(reqData.email, reqData.fullName, preset);

      try {
        MailApp.sendEmail({
          to: reqData.email,
          subject: '[Sổ Quỹ] Tài khoản của bạn đã được cấp quyền truy cập',
          htmlBody: '<div style="font-family:Arial,sans-serif;max-width:480px;padding:20px;border:1px solid #e3ebe6;border-radius:14px;">'
            + '<h2 style="color:#006837;margin-top:0;">Cấp quyền thành công!</h2>'
            + '<p>Email <strong>' + reqData.email + '</strong> đã được duyệt quyền: <strong>' + preset.label + '</strong>.</p>'
            + '<p>Bạn có thể quay lại web Sổ Quỹ và đăng nhập bằng Gmail ngay bây giờ.</p>'
            + '</div>',
        });
      } catch (mailErr) {}

      return htmlPage(
        'Đã duyệt cấp quyền',
        'Cấp quyền truy cập thành công!',
        'Đã lưu <strong>' + reqData.email + '</strong> với quyền <strong>' + preset.label + '</strong> vào sheet <code>Users</code>.',
        true
      );
    }

    const token = String(params.token || '').trim();
    const user = validateSessionToken(token);
    if (!user) {
      return jsonOutput({ ok: false, unauthorized: true, error: 'Tài khoản không còn quyền truy cập hoặc phiên đã hết hạn.' });
    }

    return jsonOutput({
      ok: true,
      user: toPublicUser(user),
      data: getTransactionsForUser(user),
      withdrawTypes: readWithdrawTypes(),
      goals: readGoalsConfig(),
      reportRecipients: user.isOwner ? readReportRecipients() : [],
      reportSchedule: user.isOwner ? readReportSchedule() : { enabled: false, day: 'LAST' },
    });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    getOrCreateUserSheet();
    const sheet = getOrCreateTxSheet();
    getOrCreateWithdrawTypeSheet();

    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = payload.action;

    // 0. Đăng nhập 1 chạm bằng Google (Sign in with Google ID Token)
    if (action === 'google_login') {
      const idToken = String(payload.idToken || '').trim();
      if (!idToken) {
        return jsonOutput({ ok: false, error: 'Thiếu mã xác thực Google.' });
      }

      const resp = UrlFetchApp.fetch(
        'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
        { muteHttpExceptions: true }
      );
      if (resp.getResponseCode() !== 200) {
        return jsonOutput({ ok: false, error: 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn.' });
      }

      const info = JSON.parse(resp.getContentText() || '{}');
      const email = String(info.email || '').trim().toLowerCase();
      const verified = String(info.email_verified || '').toLowerCase() === 'true';
      if (!email || !verified) {
        return jsonOutput({ ok: false, error: 'Không xác thực được Gmail từ Google.' });
      }

      const user = findUserByEmail(email);
      if (!user) {
        return jsonOutput({
          ok: false,
          notRegistered: true,
          email: email,
          error: 'Gmail này chưa được cấp quyền truy cập.',
        });
      }
      if (!user.active) {
        return jsonOutput({ ok: false, error: 'Tài khoản Gmail này hiện đang bị khóa.' });
      }

      const token = createSessionToken(user);
      recordLoginHistory(user.email, 'google');
      return jsonOutput({
        ok: true,
        token: token,
        user: toPublicUser(user),
        data: getTransactionsForUser(user),
        withdrawTypes: readWithdrawTypes(),
      });
    }

    if (action === 'send_otp') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        return jsonOutput({ ok: false, error: 'Vui lòng nhập địa chỉ Gmail hợp lệ.' });
      }

      const user = findUserByEmail(email);
      if (!user) {
        return jsonOutput({
          ok: false,
          notRegistered: true,
          email: email,
          error: 'Gmail này chưa được cấp quyền truy cập.',
        });
      }
      if (!user.active) {
        return jsonOutput({ ok: false, error: 'Tài khoản Gmail này hiện đang bị khóa.' });
      }

      const otp = String(Math.floor(100000 + Math.random() * 900000));
      CacheService.getScriptCache().put('OTP_' + email, otp, OTP_TTL_SECONDS);

      MailApp.sendEmail({
        to: email,
        subject: '[Sổ Quỹ] Mã xác thực đăng nhập (OTP): ' + otp,
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:460px;padding:20px;border:1px solid #e3ebe6;border-radius:14px;">'
          + '<h2 style="color:#006837;margin-top:0;">Sổ Quỹ - Mã xác thực OTP</h2>'
          + '<p>Mã OTP đăng nhập cho tài khoản <strong>' + email + '</strong> là:</p>'
          + '<div style="font-size:32px;font-weight:800;letter-spacing:6px;color:#006837;background:#eef9f2;padding:14px;border-radius:10px;text-align:center;margin:14px 0;">' + otp + '</div>'
          + '<p style="font-size:12px;color:#5b7267;">Mã có hiệu lực trong 5 phút. Không chia sẻ mã này cho người khác.</p>'
          + '</div>',
      });

      return jsonOutput({ ok: true, email: email, message: 'Đã gửi mã OTP 6 số về Gmail của bạn.' });
    }

    if (action === 'verify_otp') {
      const email = String(payload.email || '').trim().toLowerCase();
      const otp = String(payload.otp || '').trim();
      if (!email || !otp) {
        return jsonOutput({ ok: false, error: 'Vui lòng nhập mã OTP 6 số.' });
      }

      const cachedOtp = CacheService.getScriptCache().get('OTP_' + email);
      if (!cachedOtp || cachedOtp !== otp) {
        return jsonOutput({ ok: false, error: 'Mã OTP không đúng hoặc đã hết hạn.' });
      }

      const user = findUserByEmail(email);
      if (!user || !user.active) {
        return jsonOutput({ ok: false, error: 'Tài khoản không có quyền truy cập.' });
      }

      CacheService.getScriptCache().remove('OTP_' + email);
      const token = createSessionToken(user);
      recordLoginHistory(user.email, 'email_otp');
      return jsonOutput({
        ok: true,
        token: token,
        user: toPublicUser(user),
        data: getTransactionsForUser(user),
        withdrawTypes: readWithdrawTypes(),
      });
    }

    if (action === 'request_access') {
      const email = String(payload.email || '').trim().toLowerCase();
      const fullName = email;
      if (!isValidEmail(email)) {
        return jsonOutput({ ok: false, error: 'Địa chỉ Gmail không hợp lệ.' });
      }

      const existing = findUserByEmail(email);
      if (existing && existing.active) {
        return jsonOutput({ ok: true, alreadyApproved: true, message: 'Gmail này đã có quyền truy cập, bạn có thể đăng nhập ngay.' });
      }

      const ownerEmail = getOwnerEmail();
      const webAppUrl = ScriptApp.getService().getUrl();
      const reqToken = Utilities.getUuid().replace(/-/g, '');

      PropertiesService.getScriptProperties().setProperty('ACCESS_REQ_' + reqToken, JSON.stringify({
        email: email,
        fullName: fullName,
        exp: Date.now() + REQ_TTL_MS,
      }));

      const urlAccessOnly = webAppUrl + '?action=approve&preset=access_only&req=' + encodeURIComponent(reqToken);
      const urlFull = webAppUrl + '?action=approve&preset=full&req=' + encodeURIComponent(reqToken);
      const urlViewOnly = webAppUrl + '?action=approve&preset=view_only&req=' + encodeURIComponent(reqToken);
      const urlAddOnly = webAppUrl + '?action=approve&preset=add_only&req=' + encodeURIComponent(reqToken);
      const urlReject = webAppUrl + '?action=reject&req=' + encodeURIComponent(reqToken);

      MailApp.sendEmail({
        to: ownerEmail,
        subject: '[Sổ Quỹ] Yêu cầu cấp quyền truy cập từ ' + email,
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:540px;padding:22px;border:1px solid #e3ebe6;border-radius:16px;background:#ffffff;">'
          + '<h2 style="color:#006837;margin-top:0;">Yêu cầu cấp quyền truy cập mới</h2>'
          + '<p>Có người dùng muốn đăng nhập vào web <strong>Sổ Quỹ</strong>:</p>'
          + '<div style="background:#f5faf7;border-radius:10px;padding:12px 14px;margin:12px 0;">'
          + '<div><strong>Gmail:</strong> ' + email + '</div>'
          + '<div style="margin-top:4px;"><strong>Tên hiển thị:</strong> ' + fullName + '</div>'
          + '</div>'
          + '<p>Bấm chọn mức quyền để <strong>duyệt và lưu vào sheet Users</strong> (sau đó có thể chỉnh chi tiết từng màn hình trong Quản lý User):</p>'
          + '<div style="margin:18px 0;">'
          + '<a href="' + urlAccessOnly + '" style="display:inline-block;padding:10px 15px;background:#475569;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;margin:0 8px 8px 0;">Chỉ vào (Tắt hết quyền)</a>'
          + '<a href="' + urlFull + '" style="display:inline-block;padding:10px 15px;background:#006837;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;margin:0 8px 8px 0;">Toàn quyền</a>'
          + '<a href="' + urlViewOnly + '" style="display:inline-block;padding:10px 15px;background:#1e6fb8;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;margin:0 8px 8px 0;">Chỉ xem</a>'
          + '<a href="' + urlAddOnly + '" style="display:inline-block;padding:10px 15px;background:#d97706;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;margin:0 8px 8px 0;">Chỉ thêm (Ẩn số dư)</a>'
          + '<a href="' + urlReject + '" style="display:inline-block;padding:10px 15px;background:#fdecec;color:#c62828;text-decoration:none;border-radius:10px;font-weight:700;margin-bottom:8px;">Từ chối</a>'
          + '</div>'
          + '<p style="font-size:12px;color:#6c8076;">Liên kết có hiệu lực trong 48 giờ.</p>'
          + '</div>',
      });

      return jsonOutput({
        ok: true,
        message: 'Đã gửi yêu cầu cấp quyền về Gmail của quản trị viên. Sau khi được duyệt bạn sẽ nhận email thông báo!',
      });
    }

    if (action === 'logout') {
      if (payload.token) {
        PropertiesService.getScriptProperties().deleteProperty('SESSION_' + String(payload.token).trim());
      }
      return jsonOutput({ ok: true });
    }

    const user = validateSessionToken(payload.token);
    if (!user) {
      return jsonOutput({ ok: false, unauthorized: true, error: 'Tài khoản đã bị thu hồi quyền hoặc phiên đăng nhập hết hạn.' });
    }

    // Lưu trạng thái bật/tắt đăng nhập Vân tay & Khuôn mặt vào sheet Users
    if (action === 'update_biometric') {
      const userSheet = getOrCreateUserSheet();
      const nextFp = Boolean(payload.biometricFingerprint);
      const nextFace = Boolean(payload.biometricFace);
      userSheet.getRange(user.rowIndex, 12, 1, 2).setValues([[nextFp, nextFace]]);
      const refreshed = findUserByEmail(user.email);
      return jsonOutput({
        ok: true,
        user: refreshed ? toPublicUser(refreshed) : toPublicUser(user),
      });
    }

    // Ghi nhận lịch sử đăng nhập bằng Face ID / Vân tay
    if (action === 'log_biometric_login') {
      const m = String(payload.method || '').trim().toLowerCase();
      const method = (m === 'face_id' || m === 'fingerprint') ? m : 'fingerprint';
      recordLoginHistory(user.email, method);
      return jsonOutput({ ok: true });
    }

    // Lưu Mục tiêu tiết kiệm & Hạn mức rút tháng (yêu cầu quyền manageGoals)
    if (action === 'save_goals') {
      if (!user.manageGoals && !user.isOwner) {
        return jsonOutput({ ok: false, error: 'Bạn chưa có quyền chỉnh sửa Mục tiêu & Hạn mức.' });
      }
      const saved = saveGoalsConfigProp(payload.goals || {});
      return jsonOutput({ ok: true, goals: saved });
    }

    // Lưu danh sách email nhận báo cáo tổng kết tháng (chỉ Chủ hệ thống)
    if (action === 'save_report_recipients') {
      if (!user.isOwner) {
        return jsonOutput({ ok: false, error: 'Chỉ Chủ hệ thống mới được cài đặt danh sách mail nhận báo cáo.' });
      }
      const savedList = saveReportRecipients(payload.recipients || '');
      return jsonOutput({ ok: true, reportRecipients: savedList, message: 'Đã lưu ' + savedList.length + ' email nhận báo cáo tổng kết!' });
    }

    // Gửi email tổng kết tháng về Gmail Chủ hệ thống (chỉ Chủ hệ thống)
    if (action === 'send_monthly_report') {
      if (!user.isOwner) {
        return jsonOutput({ ok: false, error: 'Chỉ Chủ hệ thống mới được gửi báo cáo tổng kết qua Gmail.' });
      }
      const ym = String(payload.yearMonth || '').trim();
      const sentInfo = sendMonthlySummaryEmail(ym);
      return jsonOutput({ ok: true, message: 'Đã gửi báo cáo tổng kết ' + sentInfo.label + ' về ' + sentInfo.to + '!' });
    }

    // Bật/tắt & chọn ngày gửi báo cáo tự động cuối tháng (chỉ Chủ hệ thống)
    if (action === 'save_report_schedule') {
      if (!user.isOwner) {
        return jsonOutput({ ok: false, error: 'Chỉ Chủ hệ thống mới được cài đặt lịch gửi tự động.' });
      }
      const saved = saveReportSchedule(Boolean(payload.enabled), payload.day);
      const dayText = saved.day === 'LAST' ? 'ngày cuối cùng của tháng' : ('ngày ' + saved.day + ' cuối tháng');
      return jsonOutput({
        ok: true,
        reportSchedule: saved,
        message: saved.enabled
          ? ('Đã kích hoạt tự động gửi báo cáo lúc 20h vào ' + dayText + '!')
          : 'Đã tắt tự động gửi báo cáo cuối tháng.',
      });
    }

    // ==================== ADMIN USER MANAGEMENT ====================
    if (action === 'list_login_history') {
      if (!user.viewLoginHistory && !user.isOwner) {
        return jsonOutput({ ok: false, error: 'Bạn chưa có quyền xem Lịch sử đăng nhập.' });
      }
      return jsonOutput({
        ok: true,
        history: readLoginHistory(),
      });
    }

    if (action === 'list_users') {
      if (!user.viewUsers && !user.isOwner) {
        return jsonOutput({ ok: false, error: 'Bạn chưa có quyền xem Quản lý User.' });
      }
      return jsonOutput({
        ok: true,
        users: readAllUsers().map(toPublicUser),
      });
    }

    if (action === 'update_user') {
      if (!user.editUsers && !user.isOwner) {
        return jsonOutput({ ok: false, error: 'Bạn chưa có quyền Sửa phân quyền User.' });
      }
      const targetEmail = String(payload.email || '').trim().toLowerCase();
      if (!targetEmail) {
        return jsonOutput({ ok: false, error: 'Thiếu email user cần cập nhật.' });
      }
      if (targetEmail === getOwnerEmail()) {
        return jsonOutput({ ok: false, error: 'Không thể sửa hoặc khóa tài khoản Chủ hệ thống.' });
      }
      const targetUser = findUserByEmail(targetEmail);
      if (!targetUser) {
        return jsonOutput({ ok: false, error: 'Không tìm thấy user trong hệ thống.' });
      }

      const nextActive = payload.active === undefined ? targetUser.active : Boolean(payload.active);
      const nextViewUsers = Boolean(payload.viewUsers);
      const nextEditUsers = Boolean(payload.editUsers);
      const nextViewLH = Boolean(payload.viewLoginHistory);
      const userSheet = getOrCreateUserSheet();
      userSheet.getRange(targetUser.rowIndex, 2, 1, 10).setValues([[
        String(payload.fullName || targetUser.fullName).trim(),
        Boolean(payload.viewHome),
        Boolean(payload.addDeposit),
        Boolean(payload.addWithdraw),
        Boolean(payload.viewDepositHistory),
        Boolean(payload.deleteDeposit),
        Boolean(payload.viewWithdrawHistory),
        Boolean(payload.deleteWithdraw),
        Boolean(nextViewUsers || nextEditUsers || nextViewLH),
        nextActive,
      ]]);
      userSheet.getRange(targetUser.rowIndex, 14, 1, 8).setValues([[
        Boolean(payload.viewReport6Months),
        Boolean(payload.viewReportMonthRatio),
        Boolean(payload.viewReportTotalRatio),
        nextViewUsers,
        nextEditUsers,
        nextViewLH,
        Boolean(payload.manageGoals),
        Boolean(payload.exportStatement),
      ]]);

      if (!nextActive) {
        revokeUserSessions(targetEmail);
      }

      return jsonOutput({
        ok: true,
        users: readAllUsers().map(toPublicUser),
      });
    }

    if (action === 'delete_user') {
      if (!user.editUsers && !user.isOwner) {
        return jsonOutput({ ok: false, error: 'Bạn chưa có quyền xóa User.' });
      }
      const targetEmail = String(payload.email || '').trim().toLowerCase();
      if (!targetEmail) {
        return jsonOutput({ ok: false, error: 'Thiếu email user cần xóa.' });
      }
      if (targetEmail === getOwnerEmail()) {
        return jsonOutput({ ok: false, error: 'Không thể xóa tài khoản Chủ hệ thống.' });
      }
      const targetUser = findUserByEmail(targetEmail);
      if (!targetUser) {
        return jsonOutput({ ok: false, error: 'User không tồn tại.' });
      }

      const userSheet = getOrCreateUserSheet();
      userSheet.deleteRow(targetUser.rowIndex);
      revokeUserSessions(targetEmail);

      return jsonOutput({
        ok: true,
        users: readAllUsers().map(toPublicUser),
      });
    }

    if (action === 'change_owner') {
      if (!user.isOwner) {
        return jsonOutput({ ok: false, error: 'Chỉ Chủ hệ thống hiện tại mới được đổi tài khoản chủ.' });
      }
      const newOwnerEmail = String(payload.newOwnerEmail || '').trim().toLowerCase();
      if (!isValidEmail(newOwnerEmail)) {
        return jsonOutput({ ok: false, error: 'Vui lòng nhập địa chỉ Gmail hợp lệ cho tài khoản chủ mới.' });
      }

      PropertiesService.getScriptProperties().setProperty('OWNER_EMAIL', newOwnerEmail);
      upsertApprovedUser(newOwnerEmail, payload.newOwnerName || newOwnerEmail, {
        viewHome: true,
        addDeposit: true,
        addWithdraw: true,
        viewDepositHistory: true,
        deleteDeposit: true,
        viewWithdrawHistory: true,
        deleteWithdraw: true,
        viewReport6Months: true,
        viewReportMonthRatio: true,
        viewReportTotalRatio: true,
        viewUsers: true,
        editUsers: true,
        viewLoginHistory: true,
        manageGoals: true,
        exportStatement: true,
        isAdmin: true,
      });

      const refreshedMe = findUserByEmail(user.email);
      return jsonOutput({
        ok: true,
        ownerEmail: newOwnerEmail,
        user: refreshedMe ? toPublicUser(refreshedMe) : toPublicUser(user),
        users: readAllUsers().map(toPublicUser),
      });
    }

    // ==================== TRANSACTIONS ====================
    if (action === 'list') {
      return jsonOutput({
        ok: true,
        user: toPublicUser(user),
        data: getTransactionsForUser(user),
        withdrawTypes: readWithdrawTypes(),
      });
    }

    if (action === 'add' && payload.tx) {
      const tx = payload.tx;
      if (tx.type === 'deposit' && !user.addDeposit) {
        return jsonOutput({ ok: false, error: 'Tài khoản chưa có quyền Thêm ở màn hình Gửi tiền.' });
      }
      if (tx.type === 'withdraw' && !user.addWithdraw) {
        return jsonOutput({ ok: false, error: 'Tài khoản chưa có quyền Thêm ở màn hình Rút tiền.' });
      }
      const withdrawType = tx.type === 'withdraw'
        ? (String(tx.withdrawType || '').trim() || 'Chi tiêu cá nhân')
        : '';
      sheet.appendRow([
        String(tx.id),
        String(tx.type),
        "'" + String(tx.date),
        Number(tx.amount),
        String(tx.currency || 'VND').toUpperCase(),
        Number(tx.createdAt) || Date.now(),
        String(tx.reason || '').trim(),
        user.email,
        withdrawType,
      ]);
      return jsonOutput({ ok: true, action: 'add', id: tx.id, createdBy: user.email, withdrawType: withdrawType });
    }

    if (action === 'delete' && payload.id) {
      const targetId = String(payload.id);
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
        for (let i = rows.length - 1; i >= 0; i--) {
          if (String(rows[i][0]).trim() === targetId) {
            const txType = String(rows[i][1]).trim();
            if (txType === 'deposit' && !user.deleteDeposit) {
              return jsonOutput({ ok: false, error: 'Tài khoản chưa có quyền Xóa ở Lịch sử Gửi tiền.' });
            }
            if (txType === 'withdraw' && !user.deleteWithdraw) {
              return jsonOutput({ ok: false, error: 'Tài khoản chưa có quyền Xóa ở Lịch sử Rút tiền.' });
            }
            sheet.deleteRow(i + 2);
            return jsonOutput({ ok: true, action: 'delete', deleted: true });
          }
        }
      }
      return jsonOutput({ ok: true, action: 'delete', deleted: false });
    }

    if (action === 'sync_all' && Array.isArray(payload.transactions)) {
      if (!user.isAdmin) {
        return jsonOutput({ ok: false, error: 'Chỉ Admin mới được đồng bộ ghi đè toàn bộ.' });
      }
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.deleteRows(2, lastRow - 1);
      }
      const rows = payload.transactions.map(function (tx) {
        const txType = String(tx.type);
        const withdrawType = txType === 'withdraw'
          ? (String(tx.withdrawType || '').trim() || 'Chi tiêu cá nhân')
          : '';
        return [
          String(tx.id),
          txType,
          "'" + String(tx.date),
          Number(tx.amount),
          String(tx.currency || 'VND').toUpperCase(),
          Number(tx.createdAt) || Date.now(),
          String(tx.reason || '').trim(),
          String(tx.createdBy || user.email || '').trim().toLowerCase(),
          withdrawType,
        ];
      });
      if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, TX_HEADERS.length).setValues(rows);
      }
      return jsonOutput({ ok: true, action: 'sync_all', count: rows.length });
    }

    return jsonOutput({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err) });
  }
}

// ==================== BAO CAO TONG KET THANG TU DONG QUA GMAIL ====================
function formatVndSimple(n) {
  return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function sendMonthlySummaryEmail(targetYearMonth) {
  const now = new Date();
  let ym = String(targetYearMonth || '').trim();
  if (!/^\d{4}-\d{2}$/.test(ym)) {
    // Mặc định tổng kết tháng hiện tại (hoặc tháng trước nếu chạy ngày 1)
    const ref = now.getDate() === 1 ? new Date(now.getFullYear(), now.getMonth() - 1, 1) : now;
    ym = ref.getFullYear() + '-' + ('0' + (ref.getMonth() + 1)).slice(-2);
  }
  const parts = ym.split('-');
  const label = 'Tháng ' + Number(parts[1]) + '/' + parts[0];

  const all = readAllTransactions();
  let monthDep = 0;
  let monthWdr = 0;
  let totalDep = 0;
  let totalWdr = 0;
  const reasonMap = {};

  for (let i = 0; i < all.length; i++) {
    const tx = all[i];
    if (tx.currency !== 'VND') continue;
    if (tx.type === 'deposit') {
      totalDep += tx.amount;
      if (tx.date.slice(0, 7) === ym) monthDep += tx.amount;
    } else if (tx.type === 'withdraw') {
      totalWdr += tx.amount;
      if (tx.date.slice(0, 7) === ym) {
        monthWdr += tx.amount;
        const r = tx.reason || 'Khác';
        reasonMap[r] = (reasonMap[r] || 0) + tx.amount;
      }
    }
  }

  const topReasons = Object.keys(reasonMap)
    .map(function (k) { return { name: k, total: reasonMap[k] }; })
    .sort(function (a, b) { return b.total - a.total; })
    .slice(0, 5);

  const reasonsHtml = topReasons.length
    ? topReasons.map(function (r) {
        return '<li style="margin:4px 0;"><strong>' + r.name + ':</strong> ' + formatVndSimple(r.total) + ' VND</li>';
      }).join('')
    : '<li style="color:#666;">Không có khoản rút nào trong tháng.</li>';

  const recipients = readReportRecipients();
  const toHeader = recipients.join(', ');
  const balance = totalDep - totalWdr;
  const monthNet = monthDep - monthWdr;

  MailApp.sendEmail({
    to: toHeader,
    subject: '[Sổ Quỹ] Báo cáo tổng kết ' + label,
    htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;padding:22px;border:1px solid #e3ebe6;border-radius:16px;background:#ffffff;color:#10241b;">'
      + '<h2 style="color:#006837;margin-top:0;">Báo cáo Tổng kết ' + label + '</h2>'
      + '<div style="background:#f3faf6;border-radius:12px;padding:14px;margin:12px 0;">'
      + '<div>Tổng tiền gửi ' + label + ': <strong style="color:#006837;">+' + formatVndSimple(monthDep) + ' VND</strong></div>'
      + '<div style="margin-top:6px;">Tổng tiền rút ' + label + ': <strong style="color:#c62828;">−' + formatVndSimple(monthWdr) + ' VND</strong></div>'
      + '<div style="margin-top:6px;">Chênh lệch tháng: <strong>' + formatVndSimple(monthNet) + ' VND</strong></div>'
      + '<hr style="border:none;border-top:1px dashed #d5e4dc;margin:10px 0;">'
      + '<div>Số dư VND hiện còn: <strong style="font-size:17px;color:#006837;">' + formatVndSimple(balance) + ' VND</strong></div>'
      + '</div>'
      + '<h3 style="font-size:14px;color:#004d28;margin:14px 0 6px;">Top lý do rút tiền trong tháng</h3>'
      + '<ul style="padding-left:18px;margin:0;font-size:13px;">' + reasonsHtml + '</ul>'
      + '</div>',
  });

  return { to: toHeader, label: label };
}

function runScheduledMonthlyReport() {
  const cfg = readReportSchedule();
  if (!cfg.enabled) return;

  const now = new Date();
  const tz = 'Asia/Ho_Chi_Minh';
  const y = Number(Utilities.formatDate(now, tz, 'yyyy'));
  const m = Number(Utilities.formatDate(now, tz, 'MM'));
  const d = Number(Utilities.formatDate(now, tz, 'dd'));
  const lastDayOfMonth = new Date(y, m, 0).getDate();

  const targetDay = cfg.day === 'LAST'
    ? lastDayOfMonth
    : Math.min(Number(cfg.day) || lastDayOfMonth, lastDayOfMonth);

  if (d !== targetDay) return;

  const ym = y + '-' + ('0' + m).slice(-2);
  sendMonthlySummaryEmail(ym);
}
