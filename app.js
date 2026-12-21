(() => {
  'use strict';

  const STORAGE_KEY = 'vcb_digibank_transactions_v1';
  const SHEETS_URL_KEY = 'vcb_digibank_sheets_url_v1';
  const GOOGLE_CLIENT_ID_KEY = 'vcb_digibank_google_client_id_v1';
  const SESSION_KEY = 'vcb_digibank_session_v1';
  const LAST_ACTIVE_KEY = 'vcb_digibank_last_active_v1';
  const AUTO_LOGOUT_MINUTES_KEY = 'vcb_digibank_auto_logout_min_v1';
  const DEFAULT_AUTO_LOGOUT_MINUTES = 5;
  const BIO_STORAGE_KEY = 'vcb_digibank_biometric_v1';
  const GOALS_STORAGE_KEY = 'vcb_digibank_goals_v1';
  const WITHDRAW_TYPES_STORAGE_KEY = 'vcb_digibank_withdraw_types_v1';
  const THEME_STORAGE_KEY = 'vcb_digibank_theme_v1';
  const FX_RATES_TO_VND = { VND: 1, USD: 25400, EUR: 27200, JPY: 168, GBP: 32000 };
  const DEFAULT_SHEETS_URL = 'https://script.google.com/macros/s/AKfycbxgyrrIY1afz3zBgbK1Ue7rc4hIB6IVo-DQTm6aDy9nAwYFt0BD7RBCJLGz3QWHM7nGjA/exec';
  const DEFAULT_GOOGLE_CLIENT_ID = '1085692691129-g9o80h2162es5f955pjbht2mkldrl01l.apps.googleusercontent.com';
  const SUPPORTED_CURRENCIES = ['VND', 'USD', 'EUR', 'JPY', 'GBP'];
  const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY']);
  const DEFAULT_WITHDRAW_TYPE = 'Chi tiêu cá nhân';
  const INVEST_WITHDRAW_TYPE = 'Đầu tư';

  const QUICK_AMOUNTS = {
    VND: [100000, 500000, 1000000, 5000000, 10000000],
    USD: [50, 100, 500, 1000, 5000],
    EUR: [50, 100, 500, 1000, 5000],
    JPY: [5000, 10000, 50000, 100000, 500000],
    GBP: [50, 100, 500, 1000, 5000],
  };

  // App State
  let transactions = loadTransactions();
  let withdrawTypes = loadWithdrawTypes();
  let goalsConfig = loadGoalsConfig();
  let reportRecipients = [];
  let reportSchedule = { enabled: false, day: 'LAST' };
  let deferredPwaPrompt = null;
  let sheetsUrl = loadSheetsUrl();
  let googleClientId = loadGoogleClientId();
  let autoLogoutMinutes = loadAutoLogoutMinutes();
  let lastActiveAt = Date.now();
  let lastActivityWriteAt = 0;
  let idleCheckTimer = null;
  let session = loadSession(); // { token, user: { email, fullName, canView, canAdd, canDelete, isAdmin }, offline?: boolean }
  let pendingLoginEmail = '';
  let managedUsers = [];
  let loginHistoryList = [];
  let activeAdminTab = 'users';
  let heartbeatTimer = null;
  let currentScreen = 'home';
  let hideBalance = false;
  let selectedHomeCurrency = 'VND';
  const _initNow = new Date();
  let selectedReport12mYear = _initNow.getFullYear();
  let selectedReportRatioMonth = _initNow.getMonth() + 1;
  let selectedReportRatioYear = _initNow.getFullYear();
  let selectedReportTotalYear = 'ALL';
  let pendingDeleteId = null;
  let toastTimer = null;

  // DOM References
  const el = {
    // Login Shell
    loginShell: document.getElementById('loginShell'),
    btnLoginSettings: document.getElementById('btnLoginSettings'),
    appShell: document.getElementById('appShell'),
    loginForm: document.getElementById('loginForm'),
    loginInviteBanner: document.getElementById('loginInviteBanner'),
    loginInviteTitle: document.getElementById('loginInviteTitle'),
    loginInviteDesc: document.getElementById('loginInviteDesc'),
    loginStepEmail: document.getElementById('loginStepEmail'),
    loginStepOtp: document.getElementById('loginStepOtp'),
    loginStepRequest: document.getElementById('loginStepRequest'),
    loginEmail: document.getElementById('loginEmail'),
    biometricLoginWrap: document.getElementById('biometricLoginWrap'),
    btnBiometricLogin: document.getElementById('btnBiometricLogin'),
    biometricLoginTitle: document.getElementById('biometricLoginTitle'),
    biometricAccountHint: document.getElementById('biometricAccountHint'),
    googleSignInWrap: document.getElementById('googleSignInWrap'),
    googleSignInBtn: document.getElementById('googleSignInBtn'),
    loginSheetsDetails: document.getElementById('loginSheetsDetails'),
    loginSheetsUrl: document.getElementById('loginSheetsUrl'),
    loginGoogleClientId: document.getElementById('loginGoogleClientId'),
    btnSaveLoginConfig: document.getElementById('btnSaveLoginConfig'),
    btnSendOtp: document.getElementById('btnSendOtp'),
    otpEmailDisplay: document.getElementById('otpEmailDisplay'),
    loginOtpInput: document.getElementById('loginOtpInput'),
    btnVerifyOtp: document.getElementById('btnVerifyOtp'),
    btnResendOtp: document.getElementById('btnResendOtp'),
    btnBackToEmail: document.getElementById('btnBackToEmail'),
    reqEmailDisplay: document.getElementById('reqEmailDisplay'),
    btnRequestAccess: document.getElementById('btnRequestAccess'),
    btnReqBackToEmail: document.getElementById('btnReqBackToEmail'),
    loginError: document.getElementById('loginError'),
    loginSuccess: document.getElementById('loginSuccess'),
    btnUseOffline: document.getElementById('btnUseOffline'),

    headerDate: document.getElementById('headerDate'),
    headerBrand: document.getElementById('headerBrand'),
    btnHeaderBack: document.getElementById('btnHeaderBack'),
    btnOpenUsers: document.getElementById('btnOpenUsers'),
    btnOpenDataInline: document.getElementById('btnOpenDataInline'),
    btnSeedDemo: document.getElementById('btnSeedDemo'),
    btnLogout: document.getElementById('btnLogout'),
    accountUserLabel: document.getElementById('accountUserLabel'),
    accountRoleBadge: document.getElementById('accountRoleBadge'),
    btnOpenQrFromUsers: document.getElementById('btnOpenQrFromUsers'),
    btnRefreshUsers: document.getElementById('btnRefreshUsers'),
    tabBtnUsers: document.getElementById('tabBtnUsers'),
    tabBtnLoginHistory: document.getElementById('tabBtnLoginHistory'),
    adminPanelUsers: document.getElementById('adminPanelUsers'),
    adminPanelLoginHistory: document.getElementById('adminPanelLoginHistory'),
    loginHistoryContainer: document.getElementById('loginHistoryContainer'),
    ownerSettingsCard: document.getElementById('ownerSettingsCard'),
    ownerSheetsSettingsCard: document.getElementById('ownerSheetsSettingsCard'),
    ownerDataSettingsCard: document.getElementById('ownerDataSettingsCard'),
    ownerEmailReportCard: document.getElementById('ownerEmailReportCard'),
    currentOwnerEmailLabel: document.getElementById('currentOwnerEmailLabel'),
    newOwnerEmailInput: document.getElementById('newOwnerEmailInput'),
    btnChangeOwner: document.getElementById('btnChangeOwner'),
    usersListContainer: document.getElementById('usersListContainer'),

    // Home
    homeCurrencySelect: document.getElementById('homeCurrencySelect'),
    btnToggleBalance: document.getElementById('btnToggleBalance'),
    iconEyeOpen: document.getElementById('iconEyeOpen'),
    iconEyeClosed: document.getElementById('iconEyeClosed'),
    homeMainBalance: document.getElementById('homeMainBalance'),
    homeMainCurrency: document.getElementById('homeMainCurrency'),
    otherCurrenciesBar: document.getElementById('otherCurrenciesBar'),
    convertedTotalBar: document.getElementById('convertedTotalBar'),
    homeTotalDeposit: document.getElementById('homeTotalDeposit'),
    homeTotalWithdraw: document.getElementById('homeTotalWithdraw'),
    homeGoalCard: document.getElementById('homeGoalCard'),
    homeGoalTitle: document.getElementById('homeGoalTitle'),
    homeGoalPct: document.getElementById('homeGoalPct'),
    homeGoalFill: document.getElementById('homeGoalFill'),
    homeGoalCurrent: document.getElementById('homeGoalCurrent'),
    homeGoalTarget: document.getElementById('homeGoalTarget'),
    recentCount: document.getElementById('recentCount'),
    recentTransactionsList: document.getElementById('recentTransactionsList'),
    report6mCurrency: document.getElementById('report6mCurrency'),
    report12mYearSelect: document.getElementById('report12mYearSelect'),
    reportRatioMonthSelect: document.getElementById('reportRatioMonthSelect'),
    reportRatioYearSelect: document.getElementById('reportRatioYearSelect'),
    reportTotalYearSelect: document.getElementById('reportTotalYearSelect'),
    reportChart6Months: document.getElementById('reportChart6Months'),
    reportChartMonthRatio: document.getElementById('reportChartMonthRatio'),
    reportChartTotalRatio: document.getElementById('reportChartTotalRatio'),
    reportReasonsScope: document.getElementById('reportReasonsScope'),
    reportTopReasons: document.getElementById('reportTopReasons'),

    // Deposit Form
    depositLockBanner: document.getElementById('depositLockBanner'),
    depositForm: document.getElementById('depositForm'),
    depositDate: document.getElementById('depositDate'),
    depositCurrency: document.getElementById('depositCurrency'),
    depositCurrencyChips: document.getElementById('depositCurrencyChips'),
    depositAmount: document.getElementById('depositAmount'),
    depositSource: document.getElementById('depositSource'),
    depositSourceTags: document.getElementById('depositSourceTags'),
    depositAmountSuffix: document.getElementById('depositAmountSuffix'),
    depositQuickAmounts: document.getElementById('depositQuickAmounts'),
    depositError: document.getElementById('depositError'),

    // Withdraw Form
    withdrawLockBanner: document.getElementById('withdrawLockBanner'),
    withdrawForm: document.getElementById('withdrawForm'),
    withdrawDate: document.getElementById('withdrawDate'),
    withdrawCurrency: document.getElementById('withdrawCurrency'),
    withdrawCurrencyChips: document.getElementById('withdrawCurrencyChips'),
    withdrawAmount: document.getElementById('withdrawAmount'),
    withdrawType: document.getElementById('withdrawType'),
    withdrawReason: document.getElementById('withdrawReason'),
    withdrawAmountSuffix: document.getElementById('withdrawAmountSuffix'),
    withdrawQuickAmounts: document.getElementById('withdrawQuickAmounts'),
    withdrawLimitWarning: document.getElementById('withdrawLimitWarning'),
    withdrawError: document.getElementById('withdrawError'),

    // Deposit History
    depositSearchInput: document.getElementById('depositSearchInput'),
    btnPrintDepositStatement: document.getElementById('btnPrintDepositStatement'),
    depositHistoryCount: document.getElementById('depositHistoryCount'),
    depositHistoryGrandTotal: document.getElementById('depositHistoryGrandTotal'),
    depositFilterMonth: document.getElementById('depositFilterMonth'),
    depositFilterCurrency: document.getElementById('depositFilterCurrency'),
    depositHistoryContainer: document.getElementById('depositHistoryContainer'),

    // Withdraw History
    withdrawSearchInput: document.getElementById('withdrawSearchInput'),
    btnPrintWithdrawStatement: document.getElementById('btnPrintWithdrawStatement'),
    withdrawHistoryCount: document.getElementById('withdrawHistoryCount'),
    withdrawHistoryGrandTotal: document.getElementById('withdrawHistoryGrandTotal'),
    withdrawFilterMonth: document.getElementById('withdrawFilterMonth'),
    withdrawFilterCurrency: document.getElementById('withdrawFilterCurrency'),
    withdrawFilterType: document.getElementById('withdrawFilterType'),
    withdrawHistoryContainer: document.getElementById('withdrawHistoryContainer'),

    // Modal & Settings & Toast
    deleteModal: document.getElementById('deleteModal'),
    deleteModalDesc: document.getElementById('deleteModalDesc'),
    btnCancelDelete: document.getElementById('btnCancelDelete'),
    btnConfirmDelete: document.getElementById('btnConfirmDelete'),
    sheetsUrlInput: document.getElementById('sheetsUrlInput'),
    sheetsStatusBadge: document.getElementById('sheetsStatusBadge'),
    btnSaveAndPullSheets: document.getElementById('btnSaveAndPullSheets'),
    btnPushSheets: document.getElementById('btnPushSheets'),
    btnExportExcel: document.getElementById('btnExportExcel'),
    btnExportTxt: document.getElementById('btnExportTxt'),
    importFileInput: document.getElementById('importFileInput'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    bioSettingsCard: document.getElementById('bioSettingsCard'),
    pcSettingsInfoCard: document.getElementById('pcSettingsInfoCard'),
    bioRowFingerprint: document.getElementById('bioRowFingerprint'),
    bioRowFaceId: document.getElementById('bioRowFaceId'),
    bioFaceTitle: document.getElementById('bioFaceTitle'),
    toggleFingerprintSwitch: document.getElementById('toggleFingerprintSwitch'),
    toggleFaceSwitch: document.getElementById('toggleFaceSwitch'),
    bioFingerprintStatus: document.getElementById('bioFingerprintStatus'),
    bioFaceStatus: document.getElementById('bioFaceStatus'),
    bioSettingNote: document.getElementById('bioSettingNote'),
    autoLogoutSelect: document.getElementById('autoLogoutSelect'),
    goalSettingsCard: document.getElementById('goalSettingsCard'),
    appUtilsSettingsCard: document.getElementById('appUtilsSettingsCard'),
    inviteQrSettingsCard: document.getElementById('inviteQrSettingsCard'),
    btnShowInviteQr: document.getElementById('btnShowInviteQr'),
    btnCopyInviteLinkQuick: document.getElementById('btnCopyInviteLinkQuick'),
    qrInviteModal: document.getElementById('qrInviteModal'),
    qrInviteCanvas: document.getElementById('qrInviteCanvas'),
    qrInviteFallbackImg: document.getElementById('qrInviteFallbackImg'),
    qrInviteLinkText: document.getElementById('qrInviteLinkText'),
    btnDownloadQrPng: document.getElementById('btnDownloadQrPng'),
    btnShareInviteQr: document.getElementById('btnShareInviteQr'),
    btnCloseQrModal: document.getElementById('btnCloseQrModal'),
    toggleDarkModeSwitch: document.getElementById('toggleDarkModeSwitch'),
    darkModeStatus: document.getElementById('darkModeStatus'),
    goalNameInput: document.getElementById('goalNameInput'),
    goalAmountInput: document.getElementById('goalAmountInput'),
    monthlyLimitInput: document.getElementById('monthlyLimitInput'),
    btnSaveGoals: document.getElementById('btnSaveGoals'),
    btnInstallPwa: document.getElementById('btnInstallPwa'),
    btnPrintFullStatement: document.getElementById('btnPrintFullStatement'),
    reportRecipientsInput: document.getElementById('reportRecipientsInput'),
    btnAddReportRecipient: document.getElementById('btnAddReportRecipient'),
    reportRecipientsChips: document.getElementById('reportRecipientsChips'),
    toggleAutoReportSwitch: document.getElementById('toggleAutoReportSwitch'),
    autoReportStatus: document.getElementById('autoReportStatus'),
    autoReportDaySelect: document.getElementById('autoReportDaySelect'),
    btnSendMonthlyReport: document.getElementById('btnSendMonthlyReport'),
    pwaInstallHint: document.getElementById('pwaInstallHint'),
    toast: document.getElementById('toast'),
  };

  // ==================== STORAGE ====================
  function loadTransactions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveTransactions() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  }

  function loadWithdrawTypes() {
    try {
      const raw = localStorage.getItem(WITHDRAW_TYPES_STORAGE_KEY);
      if (!raw) return [DEFAULT_WITHDRAW_TYPE];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((s) => String(s || '').trim()).filter(Boolean);
      }
      return [DEFAULT_WITHDRAW_TYPE];
    } catch {
      return [DEFAULT_WITHDRAW_TYPE];
    }
  }

  function saveWithdrawTypes(list) {
    const clean = Array.isArray(list)
      ? [...new Set(list.map((s) => String(s || '').trim()).filter(Boolean))]
      : [];
    withdrawTypes = clean.length > 0 ? clean : [DEFAULT_WITHDRAW_TYPE];
    try {
      localStorage.setItem(WITHDRAW_TYPES_STORAGE_KEY, JSON.stringify(withdrawTypes));
    } catch {}
    renderWithdrawTypeSelect();
  }

  function renderWithdrawTypeSelect() {
    if (!el.withdrawType) return;
    const list = withdrawTypes.length > 0 ? withdrawTypes : [DEFAULT_WITHDRAW_TYPE];
    const prev = el.withdrawType.value;
    el.withdrawType.innerHTML = list
      .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join('');
    if (prev && list.includes(prev)) {
      el.withdrawType.value = prev;
    } else if (list.includes(DEFAULT_WITHDRAW_TYPE)) {
      el.withdrawType.value = DEFAULT_WITHDRAW_TYPE;
    } else {
      el.withdrawType.value = list[0];
    }
  }

  function loadGoalsConfig() {
    try {
      const raw = localStorage.getItem(GOALS_STORAGE_KEY);
      if (!raw) return { goalName: '', goalAmount: 0, monthlyWithdrawLimit: 0 };
      const parsed = JSON.parse(raw);
      return {
        goalName: String(parsed.goalName || ''),
        goalAmount: Number(parsed.goalAmount) || 0,
        monthlyWithdrawLimit: Number(parsed.monthlyWithdrawLimit) || 0,
      };
    } catch {
      return { goalName: '', goalAmount: 0, monthlyWithdrawLimit: 0 };
    }
  }

  function saveGoalsConfig(nextCfg) {
    goalsConfig = nextCfg;
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goalsConfig));
  }

  function renderReportRecipientsChips() {
    if (!el.reportRecipientsChips) return;
    if (!reportRecipients.length) {
      el.reportRecipientsChips.innerHTML = `<span class="form-hint" style="margin-top:0;">Chưa có email nào (mặc định gửi về Gmail chủ).</span>`;
      return;
    }
    el.reportRecipientsChips.innerHTML = reportRecipients.map((em) => `
      <span class="email-chip-item">
        <span class="email-chip-text">${escapeHtml(em)}</span>
        <button type="button" class="email-chip-remove" data-remove-recipient="${escapeHtml(em)}" title="Xóa ${escapeHtml(em)}" aria-label="Xóa ${escapeHtml(em)}">&times;</button>
      </span>
    `).join('');
  }

  async function persistReportRecipients(nextList, successMsg) {
    if (!sheetsUrl || !session || !session.token) return;
    showLoading('Đang cập nhật danh sách email...');
    try {
      const json = await apiPost({ action: 'save_report_recipients', token: session.token, recipients: nextList });
      if (!json || !json.ok) throw new Error((json && json.error) || 'Lưu danh sách thất bại');
      reportRecipients = Array.isArray(json.reportRecipients) ? json.reportRecipients : nextList;
      renderReportRecipientsChips();
      showToast(successMsg || json.message || 'Đã cập nhật danh sách email!', 'success');
    } catch (err) {
      showToast((err && err.message) || 'Lỗi lưu danh sách email.', 'error');
    } finally {
      hideLoading();
    }
  }

  async function handleAddReportRecipient() {
    const email = (el.reportRecipientsInput.value || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Vui lòng nhập địa chỉ Gmail hợp lệ.', 'error');
      el.reportRecipientsInput.focus();
      return;
    }
    if (reportRecipients.includes(email)) {
      showToast('Gmail này đã có trong danh sách.', 'error');
      el.reportRecipientsInput.value = '';
      return;
    }
    const nextList = [...reportRecipients, email];
    el.reportRecipientsInput.value = '';
    await persistReportRecipients(nextList, `Đã thêm ${email} vào danh sách nhận báo cáo!`);
  }

  async function handleRemoveReportRecipient(email) {
    if (reportRecipients.length <= 1) {
      showToast('Cần giữ ít nhất 1 email nhận báo cáo.', 'error');
      return;
    }
    const nextList = reportRecipients.filter((em) => em !== email);
    await persistReportRecipients(nextList, `Đã xóa ${email} khỏi danh sách nhận báo cáo.`);
  }

  function renderAutoReportScheduleUI() {
    if (!el.toggleAutoReportSwitch || !el.autoReportDaySelect) return;
    const enabled = Boolean(reportSchedule && reportSchedule.enabled);
    const day = (reportSchedule && reportSchedule.day) || 'LAST';
    el.toggleAutoReportSwitch.checked = enabled;
    el.autoReportDaySelect.value = day;
    const dayLabel = day === 'LAST' ? 'Ngày cuối tháng (20h)' : `Ngày ${day} hàng tháng (20h)`;
    el.autoReportStatus.textContent = enabled ? `Đang bật — ${dayLabel}` : 'Đang tắt';
    el.autoReportStatus.className = enabled ? 'bio-setting-status active' : 'bio-setting-status';
  }

  async function persistAutoReportSchedule() {
    if (!sheetsUrl || !session || !session.token) return;
    const enabled = Boolean(el.toggleAutoReportSwitch.checked);
    const day = el.autoReportDaySelect.value || 'LAST';
    showLoading('Đang lưu lịch gửi báo cáo...');
    try {
      const json = await apiPost({
        action: 'save_report_schedule',
        token: session.token,
        enabled,
        day,
      });
      if (!json || !json.ok) throw new Error((json && json.error) || 'Không lưu được lịch gửi tự động');
      reportSchedule = json.reportSchedule || { enabled, day };
      renderAutoReportScheduleUI();
      showToast(json.message || 'Đã cập nhật lịch gửi báo cáo cuối tháng!', 'success');
    } catch (err) {
      renderAutoReportScheduleUI();
      showToast((err && err.message) || 'Lỗi lưu lịch gửi tự động.', 'error');
    } finally {
      hideLoading();
    }
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    if (el.toggleDarkModeSwitch) el.toggleDarkModeSwitch.checked = isDark;
    if (el.darkModeStatus) {
      el.darkModeStatus.textContent = isDark ? 'Đang bật (Chế độ tối)' : 'Đang tắt (Sáng)';
      el.darkModeStatus.className = isDark ? 'bio-setting-status active' : 'bio-setting-status';
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  }

  function loadSheetsUrl() {
    try {
      return (localStorage.getItem(SHEETS_URL_KEY) || DEFAULT_SHEETS_URL || '').trim();
    } catch {
      return DEFAULT_SHEETS_URL || '';
    }
  }

  function loadGoogleClientId() {
    try {
      return (localStorage.getItem(GOOGLE_CLIENT_ID_KEY) || DEFAULT_GOOGLE_CLIENT_ID || '').trim();
    } catch {
      return DEFAULT_GOOGLE_CLIENT_ID || '';
    }
  }

  function saveGoogleClientId(cid) {
    googleClientId = (cid || '').trim();
    if (googleClientId) {
      localStorage.setItem(GOOGLE_CLIENT_ID_KEY, googleClientId);
    } else {
      localStorage.removeItem(GOOGLE_CLIENT_ID_KEY);
    }
    initGoogleSignInButton();
  }

  function initGoogleSignInButton() {
    if (!googleClientId || location.protocol === 'file:') {
      el.googleSignInWrap.classList.add('hidden');
      return;
    }
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      setTimeout(initGoogleSignInButton, 400);
      return;
    }
    el.googleSignInWrap.classList.remove('hidden');
    el.googleSignInBtn.innerHTML = '';
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: handleGoogleCredentialResponse,
    });
    window.google.accounts.id.renderButton(el.googleSignInBtn, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      locale: 'vi',
      width: 320,
    });
  }

  async function handleGoogleCredentialResponse(response) {
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');

    if (!sheetsUrl) {
      el.loginSheetsDetails.classList.remove('hidden');
      showError(el.loginError, 'Vui lòng cấu hình link Web App Google Sheets trước.');
      return;
    }

    const idToken = response && response.credential;
    if (!idToken) {
      showError(el.loginError, 'Không nhận được xác thực từ Google.');
      return;
    }

    showLoading('Đang đăng nhập bằng Google...');
    try {
      const json = await apiPost({ action: 'google_login', idToken });
      if (json && json.ok && json.token) {
        saveSession({ token: json.token, user: json.user, offline: false });
        if (Array.isArray(json.withdrawTypes)) {
          saveWithdrawTypes(json.withdrawTypes);
        }
        if (Array.isArray(json.data)) {
          transactions = json.data;
          saveTransactions();
        }
        showAppScreen();
        showToast(`Xin chào ${json.user.email}!`, 'success');
      } else if (json && json.notRegistered && json.email) {
        pendingLoginEmail = json.email;
        el.reqEmailDisplay.textContent = json.email;
        setLoginStep('request');
      } else {
        showError(el.loginError, (json && json.error) || 'Không thể đăng nhập bằng Google.');
      }
    } catch {
      showError(el.loginError, 'Lỗi kết nối Google Sheets Web App.');
    } finally {
      hideLoading();
    }
  }

  function loadAutoLogoutMinutes() {
    try {
      const val = Number(localStorage.getItem(AUTO_LOGOUT_MINUTES_KEY));
      return [3, 5, 10, 15, 30].includes(val) ? val : DEFAULT_AUTO_LOGOUT_MINUTES;
    } catch {
      return DEFAULT_AUTO_LOGOUT_MINUTES;
    }
  }

  function saveAutoLogoutMinutes(minutes) {
    const val = [3, 5, 10, 15, 30].includes(Number(minutes)) ? Number(minutes) : DEFAULT_AUTO_LOGOUT_MINUTES;
    autoLogoutMinutes = val;
    try {
      localStorage.setItem(AUTO_LOGOUT_MINUTES_KEY, String(val));
    } catch {}
    touchUserActivity(true);
  }

  function touchUserActivity(force = false) {
    const now = Date.now();
    lastActiveAt = now;
    if (force || now - lastActivityWriteAt >= 5000) {
      lastActivityWriteAt = now;
      try {
        sessionStorage.setItem(LAST_ACTIVE_KEY, String(now));
      } catch {}
    }
  }

  function loadSession() {
    try {
      // Xóa phiên cũ từng lưu trong localStorage (nâng cấp sang sessionStorage)
      localStorage.removeItem(SESSION_KEY);
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.user) return null;

      // Kiểm tra nếu phiên đã vượt quá thời gian tự động đăng xuất
      const lastRaw = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || 0);
      const limitMs = autoLogoutMinutes * 60 * 1000;
      if (lastRaw > 0 && Date.now() - lastRaw >= limitMs) {
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(LAST_ACTIVE_KEY);
        return null;
      }
      lastActiveAt = lastRaw > 0 ? lastRaw : Date.now();
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSession(nextSession) {
    session = nextSession;
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
    if (session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      touchUserActivity(true);
      // Nếu thiết bị đã bật vân tay cho đúng email này, cập nhật lại token/user mới nhất
      const bio = loadBiometricRecord();
      if (bio && session.user && bio.email === session.user.email && !session.offline && session.token) {
        saveBiometricRecord({ ...bio, token: session.token, user: session.user });
      }
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(LAST_ACTIVE_KEY);
    }
  }

  function performAutoLogout() {
    if (!session || !session.user) return;
    const prevSession = session;
    const bio = loadBiometricRecord();
    const keepForBiometric = Boolean(bio && prevSession.user && bio.email === prevSession.user.email && !prevSession.offline);

    if (sheetsUrl && prevSession.token && !prevSession.offline && !keepForBiometric) {
      apiPost({ action: 'logout', token: prevSession.token }).catch(() => {});
    }
    saveSession(null);
    showLoginScreen();
    showToast(
      keepForBiometric
        ? `Tự động khóa sau ${autoLogoutMinutes} phút không thao tác — chạm Vân tay / Khuôn mặt để mở lại.`
        : `Đã tự động đăng xuất sau ${autoLogoutMinutes} phút không thao tác.`,
      'error'
    );
  }

  function checkIdleTimeout() {
    if (!session || !session.user) return;
    let storedLast = lastActiveAt;
    try {
      const fromStorage = Number(sessionStorage.getItem(LAST_ACTIVE_KEY) || 0);
      if (fromStorage > storedLast) storedLast = fromStorage;
    } catch {}
    if (Date.now() - storedLast >= autoLogoutMinutes * 60 * 1000) {
      performAutoLogout();
    }
  }

  function startIdleWatcher() {
    stopIdleWatcher();
    if (!session || !session.user) return;
    touchUserActivity(true);
    idleCheckTimer = setInterval(checkIdleTimeout, 15000);
  }

  function stopIdleWatcher() {
    if (idleCheckTimer) {
      clearInterval(idleCheckTimer);
      idleCheckTimer = null;
    }
  }

  // ==================== BIOMETRIC (WEBAUTHN: FINGERPRINT / FACE ID) ====================
  function loadBiometricRecord() {
    try {
      const raw = localStorage.getItem(BIO_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.credentialIdB64 && parsed.email ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveBiometricRecord(record) {
    if (record) {
      localStorage.setItem(BIO_STORAGE_KEY, JSON.stringify(record));
    } else {
      localStorage.removeItem(BIO_STORAGE_KEY);
    }
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function getBiometricDeviceInfo() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isMobileUA = Boolean((navigator.userAgentData && navigator.userAgentData.mobile) || isIOS || isAndroid);
    if (isIOS) {
      return { isMobile: true, isIOS: true, label: 'Face ID (Khuôn mặt)', shortLabel: 'Face ID' };
    }
    if (isAndroid || isMobileUA) {
      return { isMobile: true, isIOS: false, label: 'Vân tay / Khuôn mặt', shortLabel: 'Vân tay' };
    }
    return { isMobile: false, isIOS: false, label: '', shortLabel: '' };
  }

  async function isBiometricAvailable() {
    const dev = getBiometricDeviceInfo();
    if (!dev.isMobile) return false;
    if (!window.PublicKeyCredential || !navigator.credentials) return false;
    if (location.protocol === 'file:') return false;
    try {
      if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      }
      return true;
    } catch {
      return false;
    }
  }

  function getBiometricLoginLabel(bio, dev) {
    const hasFp = Boolean(bio && bio.fingerprintEnabled);
    const hasFace = Boolean(bio && bio.faceEnabled);
    if (dev.isIOS || (hasFace && !hasFp)) return 'Đăng nhập bằng Face ID (Khuôn mặt)';
    if (hasFp && !hasFace) return 'Đăng nhập bằng Vân tay';
    return 'Đăng nhập bằng Vân tay / Khuôn mặt';
  }

  async function refreshBiometricLoginButton() {
    const dev = getBiometricDeviceInfo();
    const bio = loadBiometricRecord();
    const supported = await isBiometricAvailable();
    const anyEnabled = Boolean(bio && (bio.fingerprintEnabled || bio.faceEnabled || (!('fingerprintEnabled' in bio) && !('faceEnabled' in bio))));
    if (dev.isMobile && bio && bio.token && anyEnabled && supported) {
      el.biometricLoginTitle.textContent = getBiometricLoginLabel(bio, dev);
      el.biometricAccountHint.textContent = bio.email;
      el.biometricLoginWrap.classList.remove('hidden');
    } else {
      el.biometricLoginWrap.classList.add('hidden');
    }
  }

  async function renderSettingsScreen() {
    el.sheetsUrlInput.value = sheetsUrl;
    updateSheetsStatusUI();

    el.goalNameInput.value = goalsConfig.goalName || '';
    el.goalAmountInput.value = goalsConfig.goalAmount > 0 ? formatNumber(goalsConfig.goalAmount, 'VND') : '';
    el.monthlyLimitInput.value = goalsConfig.monthlyWithdrawLimit > 0 ? formatNumber(goalsConfig.monthlyWithdrawLimit, 'VND') : '';

    const isOwnerUser = Boolean(session && session.user && session.user.isOwner && !session.offline);
    const perms = getUserPerms();
    const canInviteQr = Boolean((isOwnerUser || perms.editUsers) && session && !session.offline);
    el.goalSettingsCard.classList.toggle('hidden', !perms.manageGoals);
    el.appUtilsSettingsCard.classList.toggle('hidden', !perms.exportStatement);
    if (el.inviteQrSettingsCard) el.inviteQrSettingsCard.classList.toggle('hidden', !canInviteQr);
    el.ownerSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerSheetsSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerDataSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerEmailReportCard.classList.toggle('hidden', !isOwnerUser);
    if (isOwnerUser) {
      el.currentOwnerEmailLabel.textContent = `Hiện tại: ${session.user.email || ''}`;
      if (!reportRecipients.length && session.user.email) {
        reportRecipients = [session.user.email];
      }
      renderReportRecipientsChips();
      renderAutoReportScheduleUI();
    }

    if (el.autoLogoutSelect) {
      el.autoLogoutSelect.value = String(autoLogoutMinutes);
    }

    const dev = getBiometricDeviceInfo();
    el.bioSettingsCard.classList.remove('hidden');
    el.pcSettingsInfoCard.classList.add('hidden');
    if (!dev.isMobile) {
      el.bioRowFingerprint.classList.add('hidden');
      el.bioRowFaceId.classList.add('hidden');
      el.bioSettingNote.textContent = 'Đăng nhập nhanh bằng Face ID / Vân tay chỉ hiển thị trên điện thoại (iOS / Android).';
      return;
    }

    el.bioRowFaceId.classList.remove('hidden');
    // Trên iPhone chỉ hiện Khuôn mặt (Face ID); trên Android hiện tách riêng cả Vân tay & Khuôn mặt
    el.bioRowFingerprint.classList.toggle('hidden', dev.isIOS);
    el.bioFaceTitle.textContent = dev.isIOS ? 'Đăng nhập bằng Face ID (Khuôn mặt)' : 'Đăng nhập bằng Khuôn mặt';

    const supported = await isBiometricAvailable();
    const bio = loadBiometricRecord();
    const currentEmail = session && session.user && session.user.email;
    const isForMe = Boolean(bio && currentEmail && bio.email === currentEmail);

    // Đọc trạng thái bật/tắt trực tiếp từ sheet Users (session.user)
    const fpOn = Boolean(session && session.user && session.user.biometricFingerprint);
    const faceOn = Boolean(session && session.user && session.user.biometricFace);

    // Đồng bộ lại trạng thái local theo sheet Users
    if (isForMe) {
      if (!fpOn && !faceOn) {
        saveBiometricRecord(null);
      } else if (bio.fingerprintEnabled !== fpOn || bio.faceEnabled !== faceOn) {
        saveBiometricRecord({ ...bio, fingerprintEnabled: fpOn, faceEnabled: faceOn });
      }
    }

    if (!supported) {
      el.toggleFingerprintSwitch.checked = false;
      el.toggleFingerprintSwitch.disabled = true;
      el.toggleFaceSwitch.checked = false;
      el.toggleFaceSwitch.disabled = true;
      el.bioFingerprintStatus.textContent = 'Thiết bị chưa hỗ trợ';
      el.bioFaceStatus.textContent = 'Thiết bị chưa hỗ trợ';
      el.bioFingerprintStatus.className = 'bio-setting-status';
      el.bioFaceStatus.className = 'bio-setting-status';
      el.bioSettingNote.textContent = 'Tính năng sinh trắc học cần mở bằng link HTTPS (Vercel) trên điện thoại đã bật khóa màn hình.';
      return;
    }

    if (session && session.offline) {
      el.toggleFingerprintSwitch.checked = false;
      el.toggleFingerprintSwitch.disabled = true;
      el.toggleFaceSwitch.checked = false;
      el.toggleFaceSwitch.disabled = true;
      el.bioFingerprintStatus.textContent = 'Cần đăng nhập Google Sheets';
      el.bioFaceStatus.textContent = 'Cần đăng nhập Google Sheets';
      return;
    }

    el.toggleFingerprintSwitch.disabled = false;
    el.toggleFaceSwitch.disabled = false;
    el.toggleFingerprintSwitch.checked = fpOn;
    el.toggleFaceSwitch.checked = faceOn;
    const hasLocalKey = Boolean(isForMe && bio.credentialIdB64);
    el.bioFingerprintStatus.textContent = fpOn
      ? (hasLocalKey ? `Đang bật (${currentEmail})` : 'Đang bật trên Sheets (cần kích hoạt lại trên máy này)')
      : 'Đang tắt';
    el.bioFingerprintStatus.className = fpOn ? 'bio-setting-status active' : 'bio-setting-status';
    el.bioFaceStatus.textContent = faceOn
      ? (hasLocalKey ? `Đang bật (${currentEmail})` : 'Đang bật trên Sheets (cần kích hoạt lại trên máy này)')
      : 'Đang tắt';
    el.bioFaceStatus.className = faceOn ? 'bio-setting-status active' : 'bio-setting-status';
    el.bioSettingNote.textContent = 'Trạng thái được tải trực tiếp từ sheet Users. Khi bật, lần sau bạn chỉ cần quét sinh trắc học để vào thẳng app.';
  }

  async function syncBiometricToSheet(nextFp, nextFace) {
    if (!sheetsUrl || !session || session.offline || !session.token) return;
    showLoading('Đang lưu cài đặt sinh trắc học...');
    try {
      const json = await apiPost({
        action: 'update_biometric',
        token: session.token,
        biometricFingerprint: Boolean(nextFp),
        biometricFace: Boolean(nextFace),
      });
      if (json && json.ok && json.user) {
        saveSession({ token: session.token, user: json.user, offline: false });
      }
    } catch {
      // Giữ trạng thái trên máy nếu mất mạng tạm thời
    } finally {
      hideLoading();
    }
  }

  async function handleToggleBiometricMode(mode) {
    const isFp = mode === 'fingerprint';
    const switchEl = isFp ? el.toggleFingerprintSwitch : el.toggleFaceSwitch;
    const labelText = isFp ? 'Vân tay' : 'Khuôn mặt';
    const wantEnable = switchEl.checked;

    const existing = loadBiometricRecord();
    const currentEmail = session && session.user && session.user.email;
    const isForMe = Boolean(existing && currentEmail && existing.email === currentEmail);

    if (!wantEnable) {
      const nextFp = isFp ? false : Boolean(isForMe && existing.fingerprintEnabled);
      const nextFace = isFp ? Boolean(isForMe && existing.faceEnabled) : false;
      if (isForMe) {
        if (!nextFp && !nextFace) {
          saveBiometricRecord(null);
        } else {
          saveBiometricRecord({ ...existing, fingerprintEnabled: nextFp, faceEnabled: nextFace });
        }
      }
      await syncBiometricToSheet(nextFp, nextFace);
      renderSettingsScreen();
      showToast(`Đã tắt đăng nhập bằng ${labelText}.`, 'success');
      return;
    }

    if (!session || !session.user || !session.token || session.offline) {
      switchEl.checked = false;
      showToast('Vui lòng đăng nhập tài khoản trước khi bật sinh trắc học.', 'error');
      return;
    }

    try {
      let credentialIdB64 = isForMe && existing.credentialIdB64 ? existing.credentialIdB64 : '';

      if (!credentialIdB64) {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const userIdBytes = new TextEncoder().encode(session.user.email).slice(0, 64);

        const cred = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'Sổ Quỹ Cá Nhân', id: location.hostname },
            user: {
              id: userIdBytes,
              name: session.user.email,
              displayName: session.user.fullName || session.user.email,
            },
            pubKeyCredParams: [
              { alg: -7, type: 'public-key' },
              { alg: -257, type: 'public-key' },
            ],
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              userVerification: 'required',
            },
            timeout: 60000,
          },
        });

        if (!cred || !cred.rawId) {
          throw new Error('Không tạo được khóa sinh trắc học');
        }
        credentialIdB64 = bytesToBase64(cred.rawId);
      }

      const nextFp = isFp ? true : Boolean(isForMe && existing.fingerprintEnabled);
      const nextFace = isFp ? Boolean(isForMe && existing.faceEnabled) : true;

      saveBiometricRecord({
        credentialIdB64,
        email: session.user.email,
        token: session.token,
        user: session.user,
        fingerprintEnabled: nextFp,
        faceEnabled: nextFace,
      });

      await syncBiometricToSheet(nextFp, nextFace);
      renderSettingsScreen();
      showToast(`Đã bật đăng nhập bằng ${labelText} và lưu lên Google Sheets!`, 'success');
    } catch {
      switchEl.checked = false;
      renderSettingsScreen();
      showToast(`Chưa xác thực được ${labelText}. Vui lòng thử lại.`, 'error');
    }
  }

  async function handleBiometricLogin() {
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');
    const bio = loadBiometricRecord();
    if (!bio || !bio.credentialIdB64 || !bio.token) {
      showError(el.loginError, 'Chưa thiết lập Vân tay / Khuôn mặt trên thiết bị này.');
      return;
    }

    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          rpId: location.hostname,
          allowCredentials: [
            { id: base64ToBytes(bio.credentialIdB64), type: 'public-key' },
          ],
          userVerification: 'required',
          timeout: 60000,
        },
      });

      if (!assertion) {
        throw new Error('Xác thực sinh trắc học thất bại');
      }

      saveSession({ token: bio.token, user: bio.user, offline: false });
      showLoading('Đang đăng nhập bằng sinh trắc học...');
      const ok = await pullFromSheets({ silent: false });
      hideLoading();
      if (ok) {
        const dev = getBiometricDeviceInfo();
        const bioMethod = (dev.isIOS || (bio.faceEnabled && !bio.fingerprintEnabled)) ? 'face_id' : 'fingerprint';
        apiPost({ action: 'log_biometric_login', token: bio.token, method: bioMethod }).catch(() => {});
        showAppScreen();
        showToast(`Xin chào ${bio.user.email}!`, 'success');
      } else {
        // Nếu phiên hết hạn hoặc bị Admin xóa user -> xóa luôn sinh trắc học cũ
        saveBiometricRecord(null);
        refreshBiometricLoginButton();
      }
    } catch {
      hideLoading();
      showError(el.loginError, 'Xác thực Vân tay / Khuôn mặt đã bị hủy hoặc không khớp.');
    }
  }

  function getUserPerms() {
    if (!session || !session.user) {
      return {
        viewHome: false,
        addDeposit: false,
        addWithdraw: false,
        viewDepositHistory: false,
        deleteDeposit: false,
        viewWithdrawHistory: false,
        deleteWithdraw: false,
        viewReport6Months: false,
        viewReportMonthRatio: false,
        viewReportTotalRatio: false,
        viewUsers: false,
        editUsers: false,
        viewLoginHistory: false,
        manageGoals: false,
        exportStatement: false,
        isAdmin: false,
      };
    }
    if (session.offline) {
      return {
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
        viewUsers: false,
        editUsers: false,
        viewLoginHistory: false,
        manageGoals: true,
        exportStatement: true,
        isAdmin: false,
      };
    }
    const u = session.user;
    const isOwner = Boolean(u.isOwner);
    const viewUsers = isOwner || Boolean(u.viewUsers);
    const editUsers = isOwner || Boolean(u.editUsers);
    const viewLoginHistory = isOwner || Boolean(u.viewLoginHistory);
    return {
      viewHome: Boolean(u.viewHome),
      addDeposit: Boolean(u.addDeposit),
      addWithdraw: Boolean(u.addWithdraw),
      viewDepositHistory: Boolean(u.viewDepositHistory),
      deleteDeposit: Boolean(u.deleteDeposit),
      viewWithdrawHistory: Boolean(u.viewWithdrawHistory),
      deleteWithdraw: Boolean(u.deleteWithdraw),
      viewReport6Months: Boolean(u.viewReport6Months),
      viewReportMonthRatio: Boolean(u.viewReportMonthRatio),
      viewReportTotalRatio: Boolean(u.viewReportTotalRatio),
      viewUsers,
      editUsers,
      viewLoginHistory,
      manageGoals: isOwner || Boolean(u.manageGoals),
      exportStatement: isOwner || Boolean(u.exportStatement),
      isAdmin: viewUsers || viewLoginHistory || isOwner,
    };
  }

  function applyRolePermissionsUI() {
    const perms = getUserPerms();
    const user = session && session.user;

    if (user) {
      el.accountUserLabel.textContent = user.fullName || user.email || 'Tài khoản Quỹ cá nhân';
      el.accountRoleBadge.classList.remove('hidden');
      if (session.offline) {
        el.accountRoleBadge.textContent = 'Offline';
        el.accountRoleBadge.className = 'role-badge';
      } else if (perms.isAdmin) {
        el.accountRoleBadge.textContent = 'Admin';
        el.accountRoleBadge.className = 'role-badge';
      } else {
        el.accountRoleBadge.textContent = 'Thành viên';
        el.accountRoleBadge.className = 'role-badge viewer';
      }
    } else {
      el.accountUserLabel.textContent = 'Tài khoản Quỹ cá nhân';
      el.accountRoleBadge.classList.add('hidden');
    }

    // Chỉ người có quyền Xem Quản lý User hoặc Xem LS Đăng nhập mới thấy icon Quản lý
    const showAdminUsers = (perms.viewUsers || perms.viewLoginHistory) && !session.offline;
    el.btnOpenUsers.classList.toggle('hidden', !showAdminUsers);
    el.tabBtnUsers.classList.toggle('hidden', !perms.viewUsers);
    el.tabBtnLoginHistory.classList.toggle('hidden', !perms.viewLoginHistory);
    if (!showAdminUsers && currentScreen === 'users') {
      navigateTo('home');
    } else if (currentScreen === 'users') {
      if (activeAdminTab === 'users' && !perms.viewUsers && perms.viewLoginHistory) {
        switchAdminTab('login-history');
      } else if (activeAdminTab === 'login-history' && !perms.viewLoginHistory && perms.viewUsers) {
        switchAdminTab('users');
      }
    }

    // Phân quyền riêng từng màn hình Gửi tiền & Rút tiền (làm mờ không cho thao tác)
    const lockDeposit = !perms.addDeposit;
    const lockWithdraw = !perms.addWithdraw;
    el.depositLockBanner.classList.toggle('hidden', !lockDeposit);
    el.withdrawLockBanner.classList.toggle('hidden', !lockWithdraw);
    el.depositForm.classList.toggle('form-locked', lockDeposit);
    el.withdrawForm.classList.toggle('form-locked', lockWithdraw);

    el.depositForm.querySelectorAll('input, button, select').forEach((ctrl) => {
      ctrl.disabled = lockDeposit;
    });
    el.withdrawForm.querySelectorAll('input, button, select').forEach((ctrl) => {
      ctrl.disabled = lockWithdraw;
    });

    // Nút con mắt ở Màn hình chính bị khóa nếu không có quyền Xem Màn hình chính
    el.btnToggleBalance.classList.toggle('locked', !perms.viewHome);
    el.btnToggleBalance.disabled = !perms.viewHome;
    if (!perms.viewHome) {
      el.iconEyeOpen.classList.add('hidden');
      el.iconEyeClosed.classList.remove('hidden');
    } else {
      el.iconEyeOpen.classList.toggle('hidden', hideBalance);
      el.iconEyeClosed.classList.toggle('hidden', !hideBalance);
    }

    const isOwnerUser = Boolean(user && user.isOwner && !session.offline);
    const canInviteQr = Boolean((isOwnerUser || perms.editUsers) && !session.offline);
    el.btnOpenDataInline.classList.toggle('hidden', !isOwnerUser);
    if (el.btnOpenQrFromUsers) el.btnOpenQrFromUsers.classList.toggle('hidden', !canInviteQr);
    if (el.inviteQrSettingsCard) el.inviteQrSettingsCard.classList.toggle('hidden', !canInviteQr);
    el.goalSettingsCard.classList.toggle('hidden', !perms.manageGoals);
    el.appUtilsSettingsCard.classList.toggle('hidden', !perms.exportStatement);
    el.btnPrintDepositStatement.classList.toggle('hidden', !perms.exportStatement);
    el.btnPrintWithdrawStatement.classList.toggle('hidden', !perms.exportStatement);
    el.ownerSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerSheetsSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerDataSettingsCard.classList.toggle('hidden', !isOwnerUser);
    el.ownerEmailReportCard.classList.toggle('hidden', !isOwnerUser);
    if (isOwnerUser) {
      el.currentOwnerEmailLabel.textContent = `Hiện tại: ${user.email || ''}`;
    }
  }

  function startSessionHeartbeat() {
    stopSessionHeartbeat();
    if (!sheetsUrl || !session || session.offline || !session.token) return;
    heartbeatTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        pullFromSheets({ silent: true });
      }
    }, 20000);
  }

  function stopSessionHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function showLoginScreen() {
    stopSessionHeartbeat();
    stopIdleWatcher();
    el.appShell.classList.add('hidden');
    el.loginShell.classList.remove('hidden');
    el.loginSheetsUrl.value = sheetsUrl;
    el.loginGoogleClientId.value = googleClientId;
    // Luôn ẩn hộp cấu hình mặc định, chỉ mở khi bấm icon Settings góc trái
    el.loginSheetsDetails.classList.add('hidden');
    setLoginStep('email');
    initGoogleSignInButton();
    refreshBiometricLoginButton();
  }

  function showAppScreen() {
    el.loginShell.classList.add('hidden');
    el.appShell.classList.remove('hidden');
    applyRolePermissionsUI();
    updateSheetsStatusUI();
    renderAll();
    startSessionHeartbeat();
    startIdleWatcher();
  }

  function setLoginStep(step) {
    el.loginStepEmail.classList.toggle('hidden', step !== 'email');
    el.loginStepOtp.classList.toggle('hidden', step !== 'otp');
    el.loginStepRequest.classList.toggle('hidden', step !== 'request');
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');
  }

  function showLoginSuccess(msg) {
    el.loginSuccess.textContent = msg;
    el.loginSuccess.classList.remove('hidden');
  }

  function showLoading(message = 'Đang xử lý...') {
    el.loadingText.textContent = message;
    el.loadingOverlay.classList.remove('hidden');
  }

  function hideLoading() {
    el.loadingOverlay.classList.add('hidden');
  }

  async function apiPost(payload) {
    const res = await fetch(sheetsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  }

  async function handleSendOtp() {
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');

    const urlVal = el.loginSheetsUrl.value.trim();
    if (urlVal) saveSheetsUrl(urlVal);

    if (!sheetsUrl) {
      el.loginSheetsDetails.classList.remove('hidden');
      showError(el.loginError, 'Vui lòng dán link Web App Google Sheets trước khi đăng nhập bằng Gmail.');
      el.loginSheetsUrl.focus();
      return;
    }

    const email = el.loginEmail.value.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError(el.loginError, 'Vui lòng nhập địa chỉ Gmail hợp lệ.');
      el.loginEmail.focus();
      return;
    }

    pendingLoginEmail = email;
    el.btnSendOtp.disabled = true;
    el.btnSendOtp.querySelector('span').textContent = 'Đang kiểm tra Gmail...';
    showLoading('Đang kiểm tra Gmail...');

    try {
      const json = await apiPost({ action: 'send_otp', email });
      if (json && json.ok) {
        el.otpEmailDisplay.textContent = email;
        el.loginOtpInput.value = '';
        setLoginStep('otp');
        showLoginSuccess('Đã gửi mã OTP 6 số về Gmail của bạn. Kiểm tra hộp thư nhé!');
        el.loginOtpInput.focus();
      } else if (json && json.notRegistered) {
        el.reqEmailDisplay.textContent = email;
        setLoginStep('request');
      } else {
        showError(el.loginError, (json && json.error) || 'Không thể gửi mã OTP.');
      }
    } catch {
      showError(el.loginError, 'Không kết nối được Google Sheets Web App. Kiểm tra lại link Deploy (Who has access: Anyone).');
    } finally {
      hideLoading();
      el.btnSendOtp.disabled = false;
      el.btnSendOtp.querySelector('span').textContent = 'Tiếp tục bằng Gmail';
    }
  }

  async function handleVerifyOtp() {
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');

    const otp = el.loginOtpInput.value.trim();
    if (!/^\d{6}$/.test(otp)) {
      showError(el.loginError, 'Vui lòng nhập đủ 6 chữ số mã OTP.');
      el.loginOtpInput.focus();
      return;
    }

    el.btnVerifyOtp.disabled = true;
    el.btnVerifyOtp.querySelector('span').textContent = 'Đang xác thực...';
    showLoading('Đang xác thực OTP...');

    try {
      const json = await apiPost({ action: 'verify_otp', email: pendingLoginEmail, otp });
      if (json && json.ok && json.token) {
        saveSession({ token: json.token, user: json.user, offline: false });
        if (Array.isArray(json.withdrawTypes)) {
          saveWithdrawTypes(json.withdrawTypes);
        }
        if (Array.isArray(json.data)) {
          transactions = json.data;
          saveTransactions();
        }
        showAppScreen();
        showToast(`Xin chào ${json.user.fullName || json.user.email}!`, 'success');
      } else {
        showError(el.loginError, (json && json.error) || 'Mã OTP không đúng hoặc đã hết hạn.');
      }
    } catch {
      showError(el.loginError, 'Lỗi kết nối khi xác thực OTP.');
    } finally {
      hideLoading();
      el.btnVerifyOtp.disabled = false;
      el.btnVerifyOtp.querySelector('span').textContent = 'Xác nhận đăng nhập';
    }
  }

  async function handleRequestAccess() {
    hideError(el.loginError);
    el.loginSuccess.classList.add('hidden');

    const fullName = pendingLoginEmail;
    el.btnRequestAccess.disabled = true;
    el.btnRequestAccess.querySelector('span').textContent = 'Đang gửi yêu cầu...';
    showLoading('Đang gửi yêu cầu cấp quyền...');

    try {
      const json = await apiPost({
        action: 'request_access',
        email: pendingLoginEmail,
        fullName,
      });
      if (json && json.ok) {
        showLoginSuccess(json.message || 'Đã gửi yêu cầu cấp quyền về Gmail quản trị viên!');
      } else {
        showError(el.loginError, (json && json.error) || 'Không gửi được yêu cầu cấp quyền.');
      }
    } catch {
      showError(el.loginError, 'Lỗi kết nối khi gửi yêu cầu cấp quyền.');
    } finally {
      hideLoading();
      el.btnRequestAccess.disabled = false;
      el.btnRequestAccess.querySelector('span').textContent = 'Cấp quyền truy cập';
    }
  }

  async function handleLogout() {
    const bio = loadBiometricRecord();
    const keepForBiometric = Boolean(bio && session && session.user && bio.email === session.user.email && !session.offline);

    if (sheetsUrl && session && session.token && !session.offline && !keepForBiometric) {
      showLoading('Đang đăng xuất...');
      try {
        await apiPost({ action: 'logout', token: session.token });
      } catch {
        // Ignore network errors on logout
      } finally {
        hideLoading();
      }
    }
    saveSession(null);
    showLoginScreen();
    showToast(keepForBiometric ? 'Đã khóa ứng dụng — chạm Vân tay / Khuôn mặt để mở lại.' : 'Đã đăng xuất.', 'success');
  }

  function saveSheetsUrl(url) {
    sheetsUrl = (url || '').trim();
    if (sheetsUrl) {
      localStorage.setItem(SHEETS_URL_KEY, sheetsUrl);
    } else {
      localStorage.removeItem(SHEETS_URL_KEY);
    }
    updateSheetsStatusUI();
  }

  function updateSheetsStatusUI(state) {
    const isConnected = Boolean(sheetsUrl);
    if (state === 'syncing') {
      el.sheetsStatusBadge.textContent = 'Đang đồng bộ...';
      el.sheetsStatusBadge.className = 'sheets-status-badge syncing';
      el.btnOpenDataInline.textContent = 'Đang đồng bộ...';
      el.btnOpenDataInline.className = 'storage-pill syncing';
      return;
    }
    if (isConnected) {
      el.sheetsStatusBadge.textContent = 'Đã kết nối';
      el.sheetsStatusBadge.className = 'sheets-status-badge connected';
      el.btnOpenDataInline.textContent = 'Sheets ● Online';
      el.btnOpenDataInline.className = 'storage-pill connected';
    } else {
      el.sheetsStatusBadge.textContent = 'Chưa kết nối';
      el.sheetsStatusBadge.className = 'sheets-status-badge';
      el.btnOpenDataInline.textContent = 'Google Sheets / Excel';
      el.btnOpenDataInline.className = 'storage-pill';
    }
  }

  async function pullFromSheets({ silent = false, toastOnSuccess = true, loadingMsg = 'Đang tải dữ liệu từ Sheets...' } = {}) {
    if (!sheetsUrl || !session || session.offline || !session.token) return false;
    updateSheetsStatusUI('syncing');
    if (!silent) showLoading(loadingMsg);
    try {
      const sep = sheetsUrl.includes('?') ? '&' : '?';
      const urlWithToken = `${sheetsUrl}${sep}token=${encodeURIComponent(session.token)}&_t=${Date.now()}`;
      const res = await fetch(urlWithToken, { method: 'GET', cache: 'no-store' });
      const json = await res.json();
      if (json && json.unauthorized) {
        saveSession(null);
        saveBiometricRecord(null);
        showLoginScreen();
        showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
        return false;
      }
      if (!json || !json.ok || !Array.isArray(json.data)) {
        throw new Error((json && json.error) || 'Phản hồi không hợp lệ');
      }
      if (json.user) {
        saveSession({ token: session.token, user: json.user, offline: false });
        applyRolePermissionsUI();
      }
      if (json.goals && typeof json.goals === 'object') {
        saveGoalsConfig({
          goalName: String(json.goals.goalName || ''),
          goalAmount: Number(json.goals.goalAmount) || 0,
          monthlyWithdrawLimit: Number(json.goals.monthlyWithdrawLimit) || 0,
        });
      }
      if (Array.isArray(json.withdrawTypes)) {
        saveWithdrawTypes(json.withdrawTypes);
      }
      if (Array.isArray(json.reportRecipients)) {
        reportRecipients = json.reportRecipients;
      }
      if (json.reportSchedule && typeof json.reportSchedule === 'object') {
        reportSchedule = {
          enabled: Boolean(json.reportSchedule.enabled),
          day: String(json.reportSchedule.day || 'LAST'),
        };
      }
      transactions = json.data;
      saveTransactions();
      renderAll();
      updateSheetsStatusUI();
      if (!silent && toastOnSuccess) {
        showToast(`Đã tải ${transactions.length} giao dịch từ Google Sheets!`, 'success');
      }
      return true;
    } catch (err) {
      updateSheetsStatusUI();
      if (!silent) {
        showToast('Không kết nối được Google Sheets. Kiểm tra lại link Web App.', 'error');
      }
      return false;
    } finally {
      if (!silent) hideLoading();
    }
  }

  async function pushActionToSheets(payload, { silent = true, loadingMsg = 'Đang đồng bộ...' } = {}) {
    if (!sheetsUrl || !session || session.offline || !session.token) return false;
    updateSheetsStatusUI('syncing');
    if (!silent) showLoading(loadingMsg);
    try {
      const json = await apiPost({ ...payload, token: session.token });
      if (json && json.unauthorized) {
        saveSession(null);
        saveBiometricRecord(null);
        showLoginScreen();
        showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
        return false;
      }
      if (!json || !json.ok) {
        throw new Error((json && json.error) || 'Lỗi ghi Google Sheets');
      }
      updateSheetsStatusUI();
      if (!silent) {
        showToast('Đã đồng bộ dữ liệu lên Google Sheets!', 'success');
      }
      return true;
    } catch (err) {
      updateSheetsStatusUI();
      showToast((err && err.message) || 'Lưu máy thành công nhưng đồng bộ Sheets bị lỗi.', 'error');
      return false;
    } finally {
      if (!silent) hideLoading();
    }
  }

  // ==================== FORMATTERS ====================
  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate || !isoDate.includes('-')) return isoDate || '';
    const [y, m, d] = isoDate.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatMonthLabel(yearMonth) {
    const [y, m] = yearMonth.split('-');
    return `Tháng ${Number(m)}/${y}`;
  }

  function formatNumber(amount, currency = 'VND') {
    const isZeroDecimal = ZERO_DECIMAL_CURRENCIES.has(currency);
    return new Intl.NumberFormat('vi-VN', {
      minimumFractionDigits: isZeroDecimal ? 0 : (Number.isInteger(amount) ? 0 : 2),
      maximumFractionDigits: isZeroDecimal ? 0 : 2,
    }).format(amount);
  }

  function formatMoney(amount, currency = 'VND') {
    return `${formatNumber(amount, currency)} ${currency}`;
  }

  function parseAmountInput(raw, currency) {
    if (!raw) return NaN;
    const str = String(raw).trim();
    if (ZERO_DECIMAL_CURRENCIES.has(currency)) {
      const cleaned = str.replace(/[^\d]/g, '');
      return cleaned ? Number(cleaned) : NaN;
    }
    // Allow dot or comma as decimal separator; strip thousand separators
    let normalized = str.replace(/\s/g, '');
    const lastComma = normalized.lastIndexOf(',');
    const lastDot = normalized.lastIndexOf('.');
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > lastComma) {
      // If dot is followed by 3 digits and there is no comma, could be thousand sep or decimal
      if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
        normalized = normalized.replace(/\./g, '');
      } else {
        normalized = normalized.replace(/,/g, '');
      }
    }
    const num = Number(normalized);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
  }

  function formatAmountInputLive(inputEl, currency) {
    const val = inputEl.value;
    if (ZERO_DECIMAL_CURRENCIES.has(currency)) {
      const digits = val.replace(/[^\d]/g, '');
      if (!digits) {
        inputEl.value = '';
        return;
      }
      inputEl.value = new Intl.NumberFormat('vi-VN').format(Number(digits));
    } else {
      // Keep digits and at most one decimal dot/comma
      const cleaned = val.replace(/[^\d.,]/g, '');
      inputEl.value = cleaned;
    }
  }

  // ==================== NAVIGATION ====================
  function navigateTo(screenName) {
    if (screenName === 'users' && !getUserPerms().isAdmin) {
      showToast('Chỉ Admin mới được truy cập màn hình Quản lý User.', 'error');
      return;
    }

    currentScreen = screenName;
    const isSubScreen = screenName !== 'home';
    el.btnHeaderBack.classList.toggle('hidden', !isSubScreen);
    el.headerBrand.classList.toggle('hidden', isSubScreen);

    document.querySelectorAll('.screen').forEach((sec) => {
      sec.classList.toggle('active', sec.dataset.screen === screenName);
    });
    document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === screenName);
    });

    // Reset default dates to today when opening Deposit/Withdraw forms
    if (screenName === 'deposit' && !el.depositDate.value) {
      el.depositDate.value = getTodayISO();
    }
    if (screenName === 'withdraw' && !el.withdrawDate.value) {
      el.withdrawDate.value = getTodayISO();
    }
    if (screenName === 'users') {
      const perms = getUserPerms();
      if (activeAdminTab === 'users' && !perms.viewUsers && perms.viewLoginHistory) {
        switchAdminTab('login-history');
      } else if (activeAdminTab === 'login-history' && !perms.viewLoginHistory && perms.viewUsers) {
        switchAdminTab('users');
      } else if (activeAdminTab === 'login-history') {
        loadLoginHistory();
      } else {
        loadUsersList();
      }
    }
    if (screenName === 'settings') {
      renderSettingsScreen();
      if (sheetsUrl && session && !session.offline && session.token) {
        pullFromSheets({ silent: false }).then(() => renderSettingsScreen());
      }
    }

    renderAll();
    if (sheetsUrl && session && !session.offline && session.token) {
      if (screenName === 'home' || screenName === 'deposit-history' || screenName === 'withdraw-history') {
        const loadingLabel = screenName === 'deposit-history'
          ? 'Đang tải lịch sử gửi...'
          : screenName === 'withdraw-history'
            ? 'Đang tải lịch sử rút...'
            : 'Đang tải dữ liệu mới nhất...';
        pullFromSheets({ silent: false, toastOnSuccess: false, loadingMsg: loadingLabel });
      } else if (screenName !== 'users' && screenName !== 'settings') {
        pullFromSheets({ silent: true });
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==================== CALCULATIONS ====================
  function computeTotalsByCurrency(list) {
    const map = {};
    for (const tx of list) {
      const cur = tx.currency || 'VND';
      if (!map[cur]) {
        map[cur] = { deposit: 0, withdraw: 0, balance: 0 };
      }
      if (tx.type === 'deposit') {
        map[cur].deposit += tx.amount;
      } else if (tx.type === 'withdraw') {
        map[cur].withdraw += tx.amount;
      }
      map[cur].balance = Math.round((map[cur].deposit - map[cur].withdraw) * 100) / 100;
    }
    return map;
  }

  function sumByCurrency(list) {
    const sums = {};
    for (const tx of list) {
      const cur = tx.currency || 'VND';
      sums[cur] = Math.round(((sums[cur] || 0) + tx.amount) * 100) / 100;
    }
    return sums;
  }

  function sortTransactionsDesc(list) {
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  // ==================== RENDER HOME ====================
  function renderHome() {
    const perms = getUserPerms();
    const forceMask = !perms.viewHome;
    const masked = forceMask || hideBalance;

    const totalsMap = computeTotalsByCurrency(transactions);
    const activeCurrencies = Object.keys(totalsMap);
    const dropdownCurrencies = activeCurrencies.length > 0
      ? [...new Set(['VND', ...activeCurrencies])]
      : ['VND'];

    if (!dropdownCurrencies.includes(selectedHomeCurrency)) {
      selectedHomeCurrency = dropdownCurrencies[0];
    }

    el.homeCurrencySelect.innerHTML = dropdownCurrencies
      .map((c) => `<option value="${c}" ${c === selectedHomeCurrency ? 'selected' : ''}>${c}</option>`)
      .join('');
    el.homeCurrencySelect.disabled = forceMask;

    const curStats = totalsMap[selectedHomeCurrency] || { deposit: 0, withdraw: 0, balance: 0 };

    if (masked) {
      el.homeMainBalance.textContent = '********';
      el.homeMainBalance.classList.remove('negative');
      el.homeTotalDeposit.textContent = '******';
      el.homeTotalWithdraw.textContent = '******';
    } else {
      el.homeMainBalance.textContent = formatNumber(curStats.balance, selectedHomeCurrency);
      el.homeMainBalance.classList.toggle('negative', curStats.balance < 0);
      el.homeTotalDeposit.textContent = formatMoney(curStats.deposit, selectedHomeCurrency);
      el.homeTotalWithdraw.textContent = formatMoney(curStats.withdraw, selectedHomeCurrency);
    }
    el.homeMainCurrency.textContent = forceMask ? '***' : selectedHomeCurrency;

    // Show other currencies pills + Converted total in VND if user has foreign currencies
    const otherCurrencies = activeCurrencies.filter((c) => c !== selectedHomeCurrency);
    if (!forceMask && otherCurrencies.length > 0) {
      el.otherCurrenciesBar.classList.remove('hidden');
      el.otherCurrenciesBar.innerHTML = otherCurrencies
        .map((c) => {
          const val = hideBalance ? '****' : formatMoney(totalsMap[c].balance, c);
          return `<button type="button" class="other-currency-pill" data-switch-currency="${c}">${val}</button>`;
        })
        .join('');
    } else {
      el.otherCurrenciesBar.classList.add('hidden');
      el.otherCurrenciesBar.innerHTML = '';
    }

    const hasForeign = activeCurrencies.some((c) => c !== 'VND');
    if (!forceMask && !hideBalance && hasForeign) {
      let totalVndConverted = 0;
      for (const [cur, st] of Object.entries(totalsMap)) {
        const rate = FX_RATES_TO_VND[cur] || 1;
        totalVndConverted += st.balance * rate;
      }
      el.convertedTotalBar.textContent = `Tổng tài sản quy đổi ≈ ${formatMoney(Math.round(totalVndConverted), 'VND')}`;
      el.convertedTotalBar.classList.remove('hidden');
    } else {
      el.convertedTotalBar.classList.add('hidden');
    }

    // Render Saving Goal card (VND)
    renderHomeGoalCard(perms, totalsMap);

    // Render 3 independent permission-gated report charts
    renderHomeReports(perms, selectedHomeCurrency);

    // Recent transactions (latest 5)
    if (forceMask) {
      el.recentCount.textContent = '***';
      el.recentTransactionsList.innerHTML = `
        <div class="tx-row">
          <div class="tx-left">
            <div class="tx-badge-icon deposit">**</div>
            <div class="tx-meta">
              <span class="tx-type">**********</span>
              <span class="tx-date">**/**/****</span>
            </div>
          </div>
          <div class="tx-right deposit">********</div>
        </div>
        <div class="tx-row">
          <div class="tx-left">
            <div class="tx-badge-icon withdraw">**</div>
            <div class="tx-meta">
              <span class="tx-type">**********</span>
              <span class="tx-date">**/**/****</span>
            </div>
          </div>
          <div class="tx-right withdraw">********</div>
        </div>
        <div class="masked-notice">Tài khoản chưa có quyền Xem — toàn bộ số dư và giao dịch chỉ hiển thị dấu sao (*).</div>
      `;
      return;
    }

    const sorted = sortTransactionsDesc(transactions);
    el.recentCount.textContent = `${transactions.length} giao dịch`;

    if (sorted.length === 0) {
      el.recentTransactionsList.innerHTML = `
        <div class="empty-state-inline">
          Chưa có giao dịch nào. Bấm <strong>Gửi tiền</strong> hoặc <strong>Rút tiền</strong> để bắt đầu.
        </div>
      `;
      return;
    }

    el.recentTransactionsList.innerHTML = sorted
      .slice(0, 5)
      .map((tx) => {
        const isDeposit = tx.type === 'deposit';
        const sign = isDeposit ? '+' : '−';
        const label = isDeposit ? 'Gửi tiền vào' : 'Rút tiền ra';
        const iconSvg = isDeposit
          ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>';
        const wType = !isDeposit ? (tx.withdrawType || DEFAULT_WITHDRAW_TYPE) : '';
        const isInvest = !isDeposit && wType === INVEST_WITHDRAW_TYPE;
        const wTypeHtml = !isDeposit
          ? `<span class="withdraw-type-pill ${isInvest ? 'is-invest' : ''}">${escapeHtml(wType)}</span>`
          : '';
        const reasonHtml = tx.reason
          ? `<span class="tx-reason">${isDeposit ? 'Nguồn:' : 'Lý do:'} ${escapeHtml(tx.reason)}</span>`
          : '';
        const actorHtml = tx.createdBy
          ? `<span class="tx-actor">Thực hiện: ${escapeHtml(tx.createdBy)}</span>`
          : '';
        return `
          <div class="tx-row">
            <div class="tx-left">
              <div class="tx-badge-icon ${tx.type}">${iconSvg}</div>
              <div class="tx-meta">
                <span class="tx-type">${label}</span>
                <span class="tx-date">${formatDisplayDate(tx.date)}</span>
                ${wTypeHtml}
                ${reasonHtml}
                ${actorHtml}
              </div>
            </div>
            <div class="tx-right ${tx.type}">${sign}${formatMoney(tx.amount, tx.currency)}</div>
          </div>
        `;
      })
      .join('');
  }

  // ==================== SAVING GOAL, LIMIT WARNING, PWA & STATEMENT PDF ====================
  function renderHomeGoalCard(perms, totalsMap) {
    if (!goalsConfig.goalAmount || goalsConfig.goalAmount <= 0) {
      el.homeGoalCard.classList.add('hidden');
      return;
    }
    el.homeGoalCard.classList.remove('hidden');
    el.homeGoalTitle.textContent = goalsConfig.goalName || 'Mục tiêu tiết kiệm';

    if (!perms.viewHome || hideBalance) {
      el.homeGoalPct.textContent = '***%';
      el.homeGoalFill.style.width = '0%';
      el.homeGoalCurrent.textContent = '********';
      el.homeGoalTarget.textContent = 'Mục tiêu: ********';
      return;
    }

    const vndBalance = Math.max(0, (totalsMap.VND && totalsMap.VND.balance) || 0);
    const pct = Math.min(100, Math.round((vndBalance / goalsConfig.goalAmount) * 1000) / 10);
    el.homeGoalPct.textContent = `${pct}%`;
    el.homeGoalFill.style.width = `${pct}%`;
    el.homeGoalCurrent.textContent = `Hiện có: ${formatMoney(vndBalance, 'VND')}`;
    el.homeGoalTarget.textContent = `Mục tiêu: ${formatMoney(goalsConfig.goalAmount, 'VND')}`;
  }

  function getMonthlyWithdrawTotalVnd(isoDate) {
    const ym = (isoDate || getTodayISO()).slice(0, 7);
    let total = 0;
    for (const tx of transactions) {
      if (tx.type === 'withdraw' && (tx.currency || 'VND') === 'VND' && tx.date && tx.date.slice(0, 7) === ym) {
        total += tx.amount;
      }
    }
    return total;
  }

  function checkWithdrawLimitLive() {
    const limit = Number(goalsConfig.monthlyWithdrawLimit) || 0;
    const currency = el.withdrawCurrency.value || 'VND';
    if (!limit || currency !== 'VND') {
      el.withdrawLimitWarning.classList.add('hidden');
      return { exceeded: false };
    }
    const amt = parseAmountInput(el.withdrawAmount.value, 'VND');
    const used = getMonthlyWithdrawTotalVnd(el.withdrawDate.value);
    const projected = used + (Number.isFinite(amt) && amt > 0 ? amt : 0);

    if (projected > limit) {
      el.withdrawLimitWarning.textContent = `Cảnh báo vượt hạn mức tháng (${formatMoney(limit, 'VND')}): Đã rút ${formatMoney(used, 'VND')}, sau giao dịch này sẽ là ${formatMoney(projected, 'VND')}.`;
      el.withdrawLimitWarning.classList.remove('hidden');
      return { exceeded: true, used, projected, limit };
    }
    el.withdrawLimitWarning.classList.add('hidden');
    return { exceeded: false, used, projected, limit };
  }

  async function handleSaveGoals() {
    if (!getUserPerms().manageGoals) {
      showToast('Bạn chưa có quyền chỉnh sửa Mục tiêu & Hạn mức.', 'error');
      return;
    }
    const goalName = (el.goalNameInput.value || '').trim();
    const goalAmt = parseAmountInput(el.goalAmountInput.value, 'VND');
    const limitAmt = parseAmountInput(el.monthlyLimitInput.value, 'VND');

    const nextCfg = {
      goalName,
      goalAmount: Number.isFinite(goalAmt) && goalAmt > 0 ? goalAmt : 0,
      monthlyWithdrawLimit: Number.isFinite(limitAmt) && limitAmt > 0 ? limitAmt : 0,
    };

    saveGoalsConfig(nextCfg);
    renderHome();
    checkWithdrawLimitLive();

    if (sheetsUrl && session && !session.offline && session.token) {
      await pushActionToSheets(
        { action: 'save_goals', goals: nextCfg },
        { silent: false, loadingMsg: 'Đang lưu mục tiêu & hạn mức...' }
      );
    }
    showToast('Đã lưu mục tiêu & hạn mức rút tháng!', 'success');
  }

  async function handleInstallPwa() {
    if (deferredPwaPrompt) {
      deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice;
      deferredPwaPrompt = null;
      if (choice && choice.outcome === 'accepted') {
        showToast('Đang cài ứng dụng Sổ Quỹ ra màn hình chính!', 'success');
      }
      return;
    }
    const dev = getBiometricDeviceInfo();
    if (dev.isIOS) {
      showToast('iPhone: Bấm nút Chia sẻ (↑) dưới Safari → chọn "Thêm vào MH chính".', 'success');
    } else {
      showToast('Mở menu trình duyệt (⋮) → chọn "Cài đặt ứng dụng" / "Thêm vào màn hình chính".', 'success');
    }
  }

  function printBankStatement(scope) {
    const perms = getUserPerms();
    if (!perms.exportStatement) {
      showToast('Bạn chưa có quyền Xuất Sao kê PDF.', 'error');
      return;
    }
    if (scope === 'deposit' && !perms.viewDepositHistory) {
      showToast('Bạn chưa có quyền xem Lịch sử gửi tiền.', 'error');
      return;
    }
    if (scope === 'withdraw' && !perms.viewWithdrawHistory) {
      showToast('Bạn chưa có quyền xem Lịch sử rút tiền.', 'error');
      return;
    }
    if (scope === 'all' && !perms.viewHome) {
      showToast('Bạn chưa có quyền xem Sao kê tổng.', 'error');
      return;
    }

    let list = sortTransactionsDesc(transactions);
    let title = 'SAO KÊ TỔNG HỢP GIAO DỊCH';
    let periodLabel = 'Tất cả thời gian';

    if (scope === 'deposit') {
      title = 'SAO KÊ TIỀN GỬI VÀO';
      const m = el.depositFilterMonth.value;
      const c = el.depositFilterCurrency.value;
      if (m !== 'ALL') periodLabel = formatMonthLabel(m);
      list = list.filter((tx) => tx.type === 'deposit'
        && (m === 'ALL' || tx.date.slice(0, 7) === m)
        && (c === 'ALL' || tx.currency === c));
    } else if (scope === 'withdraw') {
      const m = el.withdrawFilterMonth.value;
      const c = el.withdrawFilterCurrency.value;
      const wt = el.withdrawFilterType ? el.withdrawFilterType.value : 'ALL';
      title = wt !== 'ALL' ? `SAO KÊ TIỀN RÚT RA (${wt.toUpperCase()})` : 'SAO KÊ TIỀN RÚT RA';
      if (m !== 'ALL') periodLabel = formatMonthLabel(m);
      list = list.filter((tx) => tx.type === 'withdraw'
        && (m === 'ALL' || tx.date.slice(0, 7) === m)
        && (c === 'ALL' || tx.currency === c)
        && (wt === 'ALL' || (tx.withdrawType || DEFAULT_WITHDRAW_TYPE) === wt));
    }

    const totals = computeTotalsByCurrency(list);
    const summaryRows = Object.entries(totals).map(([cur, st]) => `
      <tr>
        <td><strong>${cur}</strong></td>
        <td style="color:#006837;font-weight:700;">+${formatMoney(st.deposit, cur)}</td>
        <td style="color:#c62828;font-weight:700;">−${formatMoney(st.withdraw, cur)}</td>
        <td style="font-weight:800;">${formatMoney(st.balance, cur)}</td>
      </tr>
    `).join('') || '<tr><td colspan="4" style="text-align:center;color:#666;">Không có giao dịch</td></tr>';

    const detailRows = list.map((tx, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${formatDisplayDate(tx.date)}</td>
        <td>${tx.type === 'deposit' ? 'Gửi vào' : `Rút ra (${escapeHtml(tx.withdrawType || DEFAULT_WITHDRAW_TYPE)})`}</td>
        <td>${escapeHtml(tx.reason || '—')}</td>
        <td>${escapeHtml(tx.createdBy || '—')}</td>
        <td style="text-align:right;font-weight:700;color:${tx.type === 'deposit' ? '#006837' : '#c62828'};">
          ${tx.type === 'deposit' ? '+' : '−'}${formatNumber(tx.amount, tx.currency)} ${tx.currency}
        </td>
      </tr>
    `).join('') || '<tr><td colspan="6" style="text-align:center;color:#666;">Không có dữ liệu</td></tr>';

    const accountEmail = (session && session.user && session.user.email) || 'Cá nhân';
    const printWin = window.open('', '_blank', 'width=860,height=720');
    if (!printWin) {
      showToast('Trình duyệt đang chặn popup in sao kê. Hãy cho phép popup rồi thử lại.', 'error');
      return;
    }

    printWin.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>${title}</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;color:#10241b;margin:28px;font-size:13px;}
        .head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #006837;padding-bottom:12px;margin-bottom:18px;}
        .brand{font-size:20px;font-weight:800;color:#006837;}
        .meta{font-size:12px;color:#5b7267;text-align:right;}
        h2{font-size:15px;margin:18px 0 8px;color:#006837;}
        table{width:100%;border-collapse:collapse;margin-bottom:16px;}
        th,td{border:1px solid #d9e5de;padding:8px 10px;text-align:left;}
        th{background:#eef7f2;font-weight:700;color:#004d28;}
        @media print{.no-print{display:none;}}
      </style></head><body>
      <div class="head">
        <div><div class="brand">SỔ QUỸ CÁ NHÂN</div><div style="font-weight:700;margin-top:4px;">${title}</div></div>
        <div class="meta"><div>Tài khoản: <strong>${escapeHtml(accountEmail)}</strong></div><div>Kỳ báo cáo: <strong>${periodLabel}</strong></div><div>Ngày xuất: ${formatDisplayDate(getTodayISO())}</div></div>
      </div>
      <h2>Tổng hợp theo loại tiền</h2>
      <table><thead><tr><th>Loại tiền</th><th>Tổng gửi vào</th><th>Tổng rút ra</th><th>Chênh lệch</th></tr></thead><tbody>${summaryRows}</tbody></table>
      <h2>Chi tiết giao dịch (${list.length} dòng)</h2>
      <table><thead><tr><th style="width:42px;">STT</th><th style="width:96px;">Ngày</th><th style="width:80px;">Loại</th><th>Nguồn / Lý do</th><th>Tài khoản</th><th style="text-align:right;">Số tiền</th></tr></thead><tbody>${detailRows}</tbody></table>
      <script>window.onload=function(){window.print();};</script>
      </body></html>`);
    printWin.document.close();
  }

  // ==================== RENDER HOME REPORTS (3 CHARTS) ====================
  function formatCompactMoney(amount, currency) {
    if (!amount) return '0';
    if (currency === 'VND') {
      if (amount >= 1e9) return `${(amount / 1e9).toFixed(1).replace(/\.0$/, '')}Tỷ`;
      if (amount >= 1e6) return `${(amount / 1e6).toFixed(1).replace(/\.0$/, '')}Tr`;
      if (amount >= 1e3) return `${Math.round(amount / 1e3)}K`;
      return String(amount);
    }
    if (amount >= 1e6) return `${(amount / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (amount >= 1e3) return `${(amount / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    return formatNumber(amount, currency);
  }

  function renderLockedReport(message) {
    return `
      <div class="report-locked">
        <span class="report-locked-stars">********</span>
        <span class="report-locked-text">${message}</span>
      </div>
    `;
  }

  function renderDonutReport(depositAmt, withdrawAmt, currency) {
    const dep = Math.max(0, depositAmt);
    const wdr = Math.max(0, withdrawAmt);
    const ratioPct = dep > 0 ? Math.round((wdr / dep) * 1000) / 10 : (wdr > 0 ? 100 : 0);
    const clampedPct = Math.min(100, Math.max(0, ratioPct));
    const ringStyle = (dep === 0 && wdr === 0)
      ? 'background: #e5eee9;'
      : `background: conic-gradient(#d63638 0% ${clampedPct}%, #006837 ${clampedPct}% 100%);`;

    return `
      <div class="donut-report">
        <div class="donut-ring" style="${ringStyle}">
          <div class="donut-hole">
            <span class="donut-pct">${ratioPct}%</span>
            <span class="donut-sub">Đã rút</span>
          </div>
        </div>
        <div class="donut-legend">
          <div class="legend-item">
            <span class="legend-left"><span class="legend-dot deposit"></span>Đã gửi</span>
            <span class="legend-val deposit">${formatMoney(dep, currency)}</span>
          </div>
          <div class="legend-item">
            <span class="legend-left"><span class="legend-dot withdraw"></span>Đã rút</span>
            <span class="legend-val withdraw">${formatMoney(wdr, currency)}</span>
          </div>
        </div>
      </div>
    `;
  }

  function getAvailableReportYears() {
    const curYear = new Date().getFullYear();
    const years = new Set([curYear, curYear - 1, curYear - 2]);
    for (const tx of transactions) {
      if (tx.date && /^\d{4}/.test(tx.date)) {
        years.add(Number(tx.date.slice(0, 4)));
      }
    }
    return [...years].sort((a, b) => b - a);
  }

  function syncReportFilterControls(perms) {
    const years = getAvailableReportYears();

    if (!years.includes(selectedReport12mYear)) selectedReport12mYear = years[0];
    if (!years.includes(selectedReportRatioYear)) selectedReportRatioYear = years[0];
    if (selectedReportTotalYear !== 'ALL' && !years.includes(Number(selectedReportTotalYear))) {
      selectedReportTotalYear = 'ALL';
    }

    el.report12mYearSelect.innerHTML = years
      .map((y) => `<option value="${y}" ${y === selectedReport12mYear ? 'selected' : ''}>Năm ${y}</option>`)
      .join('');
    el.report12mYearSelect.disabled = !perms.viewReport6Months;

    el.reportRatioMonthSelect.innerHTML = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      return `<option value="${m}" ${m === selectedReportRatioMonth ? 'selected' : ''}>Tháng ${m}</option>`;
    }).join('');
    el.reportRatioMonthSelect.disabled = !perms.viewReportMonthRatio;

    el.reportRatioYearSelect.innerHTML = years
      .map((y) => `<option value="${y}" ${y === selectedReportRatioYear ? 'selected' : ''}>${y}</option>`)
      .join('');
    el.reportRatioYearSelect.disabled = !perms.viewReportMonthRatio;

    el.reportTotalYearSelect.innerHTML = `<option value="ALL" ${selectedReportTotalYear === 'ALL' ? 'selected' : ''}>Tất cả năm</option>`
      + years.map((y) => `<option value="${y}" ${String(y) === String(selectedReportTotalYear) ? 'selected' : ''}>Năm ${y}</option>`).join('');
    el.reportTotalYearSelect.disabled = !perms.viewReportTotalRatio;
  }

  function renderHomeReports(perms, currency) {
    syncReportFilterControls(perms);

    el.report6mCurrency.textContent = perms.viewReport6Months ? currency : '***';

    const txCur = transactions.filter((t) => (t.currency || 'VND') === currency);

    // 1. Chart 1: 12-Month Deposit Column Chart grouped into 4 Quarters (Q1..Q4)
    if (!perms.viewReport6Months) {
      el.reportChart6Months.innerHTML = renderLockedReport('Bạn chưa có quyền xem báo cáo tiền gửi 12 tháng.');
    } else {
      const yr = Number(selectedReport12mYear);
      const months = [];
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, '0')}`;
        months.push({ ym, label: `T${m}`, total: 0 });
      }
      const monthMap = new Map(months.map((m) => [m.ym, m]));
      for (const tx of txCur) {
        if (tx.type !== 'deposit' || !tx.date) continue;
        const bucket = monthMap.get(tx.date.slice(0, 7));
        if (bucket) bucket.total += tx.amount;
      }
      const maxVal = Math.max(...months.map((m) => m.total), 1);

      const quarters = [0, 1, 2, 3].map((qIdx) => {
        const qMonths = months.slice(qIdx * 3, qIdx * 3 + 3);
        const qTotal = qMonths.reduce((sum, item) => sum + item.total, 0);
        return {
          name: `Quý ${qIdx + 1}`,
          total: qTotal,
          months: qMonths,
        };
      });

      el.reportChart6Months.innerHTML = `
        <div class="quarters-grid">
          ${quarters.map((q) => `
            <div class="quarter-box">
              <div class="quarter-head">
                <span class="quarter-name">${q.name}</span>
                <span class="quarter-total" title="${q.name}: ${formatMoney(q.total, currency)}">${formatCompactMoney(q.total, currency)}</span>
              </div>
              <div class="quarter-bars">
                ${q.months.map((m) => {
                  const pct = m.total > 0 ? Math.max(8, Math.round((m.total / maxVal) * 100)) : 4;
                  return `
                    <div class="bar-col" title="${formatMonthLabel(m.ym)}: ${formatMoney(m.total, currency)}">
                      <span class="bar-val">${formatCompactMoney(m.total, currency)}</span>
                      <div class="bar-track">
                        <div class="bar-fill ${m.total === 0 ? 'zero' : ''}" style="height:${pct}%"></div>
                      </div>
                      <span class="bar-label">${m.label}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    // 2. Chart 2: Withdraw vs Deposit for selected Month + Year
    if (!perms.viewReportMonthRatio) {
      el.reportChartMonthRatio.innerHTML = renderLockedReport('Bạn chưa có quyền xem báo cáo Rút/Gửi theo tháng.');
    } else {
      const targetYM = `${selectedReportRatioYear}-${String(selectedReportRatioMonth).padStart(2, '0')}`;
      let monthDep = 0;
      let monthWdr = 0;
      for (const tx of txCur) {
        if (!tx.date || tx.date.slice(0, 7) !== targetYM) continue;
        if (tx.type === 'deposit') monthDep += tx.amount;
        else if (tx.type === 'withdraw') monthWdr += tx.amount;
      }
      el.reportChartMonthRatio.innerHTML = renderDonutReport(monthDep, monthWdr, currency);
    }

    // 3. Chart 3: Total Withdraw vs Total Deposit (ALL years or selected Year)
    if (!perms.viewReportTotalRatio) {
      el.reportChartTotalRatio.innerHTML = renderLockedReport('Bạn chưa có quyền xem báo cáo Tổng Rút/Tổng Gửi.');
      el.reportTopReasons.innerHTML = renderLockedReport('Bạn chưa có quyền xem phân tích Top lý do rút.');
      el.reportReasonsScope.textContent = '***';
    } else {
      let totalDep = 0;
      let totalWdr = 0;
      const reasonTotals = {};
      for (const tx of txCur) {
        if (selectedReportTotalYear !== 'ALL' && (!tx.date || tx.date.slice(0, 4) !== String(selectedReportTotalYear))) {
          continue;
        }
        if (tx.type === 'deposit') {
          totalDep += tx.amount;
        } else if (tx.type === 'withdraw') {
          totalWdr += tx.amount;
          const label = (tx.reason || '').trim() || 'Chưa ghi lý do';
          reasonTotals[label] = (reasonTotals[label] || 0) + tx.amount;
        }
      }
      el.reportChartTotalRatio.innerHTML = renderDonutReport(totalDep, totalWdr, currency);

      // 4. Chart 4: Top 5 Withdrawal Reasons
      el.reportReasonsScope.textContent = selectedReportTotalYear === 'ALL' ? 'Tất cả năm' : `Năm ${selectedReportTotalYear}`;
      const ranked = Object.entries(reasonTotals)
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

      if (ranked.length === 0) {
        el.reportTopReasons.innerHTML = `<div class="empty-state-inline">Chưa có giao dịch rút tiền trong giai đoạn này.</div>`;
      } else {
        const sumWdr = totalWdr || 1;
        el.reportTopReasons.innerHTML = `
          <div class="top-reasons-list">
            ${ranked.map((item) => {
              const pct = Math.round((item.total / sumWdr) * 1000) / 10;
              return `
                <div class="reason-rank-row">
                  <div class="reason-rank-head">
                    <span class="reason-rank-name">${escapeHtml(item.name)}</span>
                    <span class="reason-rank-val">${formatMoney(item.total, currency)} (${pct}%)</span>
                  </div>
                  <div class="reason-rank-track">
                    <div class="reason-rank-fill" style="width:${Math.min(100, pct)}%"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      }
    }
  }

  // ==================== RENDER HISTORY (DEPOSIT / WITHDRAW) ====================
  function renderHistoryTab(type) {
    const perms = getUserPerms();
    const isDeposit = type === 'deposit';
    const canViewTab = isDeposit ? perms.viewDepositHistory : perms.viewWithdrawHistory;
    const allowDelete = isDeposit ? perms.deleteDeposit : perms.deleteWithdraw;
    const countEl = isDeposit ? el.depositHistoryCount : el.withdrawHistoryCount;
    const grandTotalEl = isDeposit ? el.depositHistoryGrandTotal : el.withdrawHistoryGrandTotal;
    const monthFilterEl = isDeposit ? el.depositFilterMonth : el.withdrawFilterMonth;
    const currencyFilterEl = isDeposit ? el.depositFilterCurrency : el.withdrawFilterCurrency;
    const typeFilterEl = !isDeposit ? el.withdrawFilterType : null;
    const searchInputEl = isDeposit ? el.depositSearchInput : el.withdrawSearchInput;
    const printBtnEl = isDeposit ? el.btnPrintDepositStatement : el.btnPrintWithdrawStatement;
    const containerEl = isDeposit ? el.depositHistoryContainer : el.withdrawHistoryContainer;

    if (!canViewTab) {
      countEl.textContent = '***';
      grandTotalEl.innerHTML = `<span>********</span>`;
      monthFilterEl.disabled = true;
      currencyFilterEl.disabled = true;
      if (typeFilterEl) typeFilterEl.disabled = true;
      searchInputEl.disabled = true;
      printBtnEl.disabled = true;
      const datePrefix = isDeposit ? 'Ngày gửi:' : 'Ngày rút:';
      const monthTotalPrefix = isDeposit ? 'Tổng gửi tháng' : 'Tổng rút tháng';
      containerEl.innerHTML = `
        <article class="month-group">
          <div class="month-header ${isDeposit ? '' : 'withdraw-header'}">
            <div class="month-title-wrap">
              <span class="month-title">Tháng **/****</span>
              <span class="month-count">*** giao dịch</span>
            </div>
            <div class="month-total-wrap">
              <span class="month-total-label">${monthTotalPrefix}</span>
              <span class="month-total-val ${type}">********</span>
            </div>
          </div>
          <div class="month-items">
            <div class="timeline-item">
              <span class="timeline-dot ${type}" aria-hidden="true"></span>
              <div class="timeline-info">
                <span class="timeline-date">${datePrefix} **/**/****</span>
                <div class="timeline-amount-line">
                  <span class="timeline-amount ${type}">********</span>
                  <span class="timeline-currency">***</span>
                </div>
              </div>
            </div>
            <div class="timeline-item">
              <span class="timeline-dot ${type}" aria-hidden="true"></span>
              <div class="timeline-info">
                <span class="timeline-date">${datePrefix} **/**/****</span>
                <div class="timeline-amount-line">
                  <span class="timeline-amount ${type}">********</span>
                  <span class="timeline-currency">***</span>
                </div>
              </div>
            </div>
          </div>
          <div class="masked-notice" style="padding-bottom:14px;">Bạn chưa có quyền Xem — toàn bộ lịch sử chỉ hiển thị dấu sao (*).</div>
        </article>
      `;
      return;
    }

    monthFilterEl.disabled = false;
    currencyFilterEl.disabled = false;
    if (typeFilterEl) typeFilterEl.disabled = false;
    searchInputEl.disabled = false;
    printBtnEl.disabled = false;

    const allOfType = sortTransactionsDesc(transactions.filter((t) => t.type === type));

    // Populate filter dropdowns while preserving current selection
    const prevMonth = monthFilterEl.value || 'ALL';
    const prevCur = currencyFilterEl.value || 'ALL';
    const prevWType = typeFilterEl ? (typeFilterEl.value || 'ALL') : 'ALL';

    const months = [...new Set(allOfType.map((t) => t.date.slice(0, 7)))].sort((a, b) => b.localeCompare(a));
    const currencies = [...new Set(allOfType.map((t) => t.currency))];

    monthFilterEl.innerHTML = `<option value="ALL">Tất cả các tháng</option>` +
      months.map((m) => `<option value="${m}">${formatMonthLabel(m)}</option>`).join('');
    monthFilterEl.value = months.includes(prevMonth) ? prevMonth : 'ALL';

    currencyFilterEl.innerHTML = `<option value="ALL">Tất cả loại tiền</option>` +
      currencies.map((c) => `<option value="${c}">${c}</option>`).join('');
    currencyFilterEl.value = currencies.includes(prevCur) ? prevCur : 'ALL';

    if (typeFilterEl) {
      const sheetTypes = withdrawTypes.length > 0 ? withdrawTypes : [DEFAULT_WITHDRAW_TYPE];
      const existingTypes = allOfType.map((t) => t.withdrawType || DEFAULT_WITHDRAW_TYPE);
      const uniqueTypes = [...new Set([...sheetTypes, ...existingTypes])].filter(Boolean);
      typeFilterEl.innerHTML = `<option value="ALL">Tất cả loại rút</option>` +
        uniqueTypes.map((wt) => `<option value="${escapeHtml(wt)}">${escapeHtml(wt)}</option>`).join('');
      typeFilterEl.value = uniqueTypes.includes(prevWType) ? prevWType : 'ALL';
    }

    const selectedWType = typeFilterEl ? typeFilterEl.value : 'ALL';
    const keyword = (searchInputEl.value || '').trim().toLowerCase();
    const filtered = allOfType.filter((tx) => {
      if (monthFilterEl.value !== 'ALL' && tx.date.slice(0, 7) !== monthFilterEl.value) return false;
      if (currencyFilterEl.value !== 'ALL' && tx.currency !== currencyFilterEl.value) return false;
      if (selectedWType !== 'ALL' && (tx.withdrawType || DEFAULT_WITHDRAW_TYPE) !== selectedWType) return false;
      if (keyword) {
        const hay = `${formatDisplayDate(tx.date)} ${tx.date} ${tx.amount} ${formatNumber(tx.amount, tx.currency)} ${tx.currency} ${tx.withdrawType || ''} ${tx.reason || ''} ${tx.createdBy || ''}`.toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    // Summary total: when filtering by Loại rút / tháng / tiền / từ khóa, show filtered total so it's crystal clear
    const isFiltering = !isDeposit && (selectedWType !== 'ALL' || monthFilterEl.value !== 'ALL' || currencyFilterEl.value !== 'ALL' || Boolean(keyword));
    const summaryList = isFiltering ? filtered : allOfType;
    const grandSums = sumByCurrency(summaryList);
    const grandEntries = Object.entries(grandSums);
    countEl.textContent = isFiltering
      ? `${filtered.length}/${allOfType.length} giao dịch`
      : `${allOfType.length} giao dịch`;

    if (grandEntries.length === 0) {
      grandTotalEl.innerHTML = `<span>0 VND</span>`;
    } else {
      grandTotalEl.innerHTML = grandEntries
        .map(([cur, sum], idx) => {
          const cls = idx === 0 ? '' : 'summary-total-sub';
          return `<span class="${cls}">${formatMoney(sum, cur)}</span>`;
        })
        .join('');
    }

    if (filtered.length === 0) {
      const emptyText = isDeposit ? 'Chưa có lịch sử gửi tiền' : 'Chưa có lịch sử rút tiền';
      const emptySub = isDeposit
        ? 'Các khoản gửi tiền vào sẽ hiển thị theo từng tháng tại đây.'
        : selectedWType !== 'ALL'
          ? `Không có giao dịch nào thuộc loại "${escapeHtml(selectedWType)}".`
          : 'Các khoản rút tiền ra sẽ hiển thị theo từng tháng tại đây.';
      containerEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
          </div>
          <div class="empty-title">${emptyText}</div>
          <div class="empty-desc">${emptySub}</div>
        </div>
      `;
      return;
    }

    // Group filtered transactions by YYYY-MM
    const grouped = new Map();
    for (const tx of filtered) {
      const ym = tx.date.slice(0, 7);
      if (!grouped.has(ym)) grouped.set(ym, []);
      grouped.get(ym).push(tx);
    }

    const sign = isDeposit ? '+' : '−';
    const datePrefix = isDeposit ? 'Ngày gửi:' : 'Ngày rút:';
    const monthTotalPrefix = isDeposit ? 'Tổng gửi tháng' : 'Tổng rút tháng';

    const html = [];
    for (const [ym, items] of grouped.entries()) {
      const monthSums = sumByCurrency(items);
      const monthTotalsHtml = Object.entries(monthSums)
        .map(([cur, sum]) => `<span class="month-total-val ${type}">${sign}${formatMoney(sum, cur)}</span>`)
        .join('');

      const itemsHtml = items
        .map((tx) => {
          const wType = !isDeposit ? (tx.withdrawType || DEFAULT_WITHDRAW_TYPE) : '';
          const isInvTag = !isDeposit && wType === INVEST_WITHDRAW_TYPE;
          const typeBadgeHtml = !isDeposit
            ? `<span class="withdraw-type-pill ${isInvTag ? 'is-invest' : ''}">${escapeHtml(wType)}</span>`
            : '';
          return `
          <div class="timeline-item">
            <span class="timeline-dot ${type}" aria-hidden="true"></span>
            <div class="timeline-info">
              <span class="timeline-date">${datePrefix} ${formatDisplayDate(tx.date)}</span>
              <div class="timeline-amount-line">
                <span class="timeline-amount ${type}">${sign}${formatNumber(tx.amount, tx.currency)}</span>
                <span class="timeline-currency">${tx.currency}</span>
              </div>
              ${typeBadgeHtml}
              ${tx.reason ? `<span class="timeline-reason">${isDeposit ? 'Nguồn:' : 'Lý do:'} ${escapeHtml(tx.reason)}</span>` : ''}
              ${tx.createdBy ? `<span class="timeline-actor">Tài khoản: ${escapeHtml(tx.createdBy)}</span>` : ''}
            </div>
            <button
              type="button"
              class="btn-delete-item ${allowDelete ? '' : 'locked'}"
              data-delete-id="${tx.id}"
              ${allowDelete ? '' : 'disabled'}
              title="${allowDelete ? 'Xóa giao dịch' : 'Chưa có quyền xóa'}"
              aria-label="Xóa giao dịch ngày ${formatDisplayDate(tx.date)}"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                <line x1="10" y1="11" x2="10" y2="17"/>
                <line x1="14" y1="11" x2="14" y2="17"/>
              </svg>
            </button>
          </div>
        `;
        })
        .join('');

      html.push(`
        <article class="month-group">
          <div class="month-header ${isDeposit ? '' : 'withdraw-header'}">
            <div class="month-title-wrap">
              <span class="month-title">${formatMonthLabel(ym)}</span>
              <span class="month-count">${items.length} giao dịch</span>
            </div>
            <div class="month-total-wrap">
              <span class="month-total-label">${monthTotalPrefix}</span>
              ${monthTotalsHtml}
            </div>
          </div>
          <div class="month-items">
            ${itemsHtml}
          </div>
        </article>
      `);
    }

    containerEl.innerHTML = html.join('');
  }

  function renderQuickAmounts(container, currency, inputEl) {
    const list = QUICK_AMOUNTS[currency] || QUICK_AMOUNTS.VND;
    container.innerHTML = list
      .map((amt) => `<button type="button" class="quick-amt-btn" data-amt="${amt}">${formatNumber(amt, currency)}</button>`)
      .join('');

    container.querySelectorAll('.quick-amt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const amt = Number(btn.dataset.amt);
        inputEl.value = formatNumber(amt, currency);
        inputEl.focus();
      });
    });
  }

  function renderAll() {
    renderHome();
    renderHistoryTab('deposit');
    renderHistoryTab('withdraw');
  }

  // ==================== FORM SUBMISSIONS ====================
  async function handleTransactionSubmit(type) {
    const perms = getUserPerms();
    const isDeposit = type === 'deposit';
    if (isDeposit && !perms.addDeposit) {
      showToast('Tài khoản của bạn chưa có quyền Thêm ở màn hình Gửi tiền.', 'error');
      return;
    }
    if (!isDeposit && !perms.addWithdraw) {
      showToast('Tài khoản của bạn chưa có quyền Thêm ở màn hình Rút tiền.', 'error');
      return;
    }
    const dateInput = isDeposit ? el.depositDate : el.withdrawDate;
    const currencyInput = isDeposit ? el.depositCurrency : el.withdrawCurrency;
    const amountInput = isDeposit ? el.depositAmount : el.withdrawAmount;
    const errorEl = isDeposit ? el.depositError : el.withdrawError;

    const dateVal = dateInput.value;
    const currencyVal = currencyInput.value || 'VND';
    const amountVal = parseAmountInput(amountInput.value, currencyVal);

    if (!dateVal) {
      showError(errorEl, isDeposit ? 'Vui lòng chọn ngày gửi.' : 'Vui lòng chọn ngày rút.');
      return;
    }

    if (!Number.isFinite(amountVal) || amountVal <= 0) {
      showError(errorEl, isDeposit ? 'Vui lòng nhập số tiền gửi lớn hơn 0.' : 'Vui lòng nhập số tiền rút lớn hơn 0.');
      amountInput.focus();
      return;
    }

    hideError(errorEl);

    // Cảnh báo nếu rút vượt hạn mức tháng (VND)
    if (!isDeposit) {
      const limitCheck = checkWithdrawLimitLive();
      if (limitCheck.exceeded) {
        const proceed = window.confirm(
          `Cảnh báo: Giao dịch này sẽ nâng tổng rút tháng lên ${formatMoney(limitCheck.projected, 'VND')}, vượt hạn mức ${formatMoney(limitCheck.limit, 'VND')}.\nBạn vẫn muốn tiếp tục rút?`
        );
        if (!proceed) return;
      }
    }

    const withdrawTypeVal = isDeposit
      ? ''
      : ((el.withdrawType && el.withdrawType.value) || DEFAULT_WITHDRAW_TYPE);

    const reasonVal = isDeposit
      ? (el.depositSource.value || '').trim()
      : (el.withdrawReason.value || '').trim();

    const actorEmail = (session && session.user && session.user.email && !session.offline)
      ? session.user.email
      : '';

    const newTx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      date: dateVal,
      amount: amountVal,
      currency: currencyVal,
      withdrawType: withdrawTypeVal,
      reason: reasonVal,
      createdBy: actorEmail,
      createdAt: Date.now(),
    };

    transactions.push(newTx);
    saveTransactions();

    // Switch Home display currency to the currency just transacted so user sees updated balance right away
    selectedHomeCurrency = currencyVal;

    // Reset amount & source/reason, keep date defaulted to today
    amountInput.value = '';
    if (isDeposit) el.depositSource.value = '';
    else {
      el.withdrawReason.value = '';
      if (el.withdrawType) el.withdrawType.value = DEFAULT_WITHDRAW_TYPE;
    }
    dateInput.value = getTodayISO();

    renderAll();

    await pushActionToSheets(
      { action: 'add', tx: newTx },
      { silent: false, loadingMsg: isDeposit ? 'Đang gửi tiền...' : 'Đang rút tiền...' }
    );

    const actionText = isDeposit ? 'Đã gửi vào' : 'Đã rút ra';
    showToast(`${actionText} ${formatMoney(amountVal, currencyVal)} — Đã cập nhật số dư!`, 'success');
  }

  function showError(errorEl, msg) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }

  function hideError(errorEl) {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  // ==================== DELETE FLOW ====================
  function openDeleteModal(txId) {
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return;
    const perms = getUserPerms();
    if (tx.type === 'deposit' && !perms.deleteDeposit) {
      showToast('Tài khoản chưa có quyền Xóa ở Lịch sử Gửi tiền.', 'error');
      return;
    }
    if (tx.type === 'withdraw' && !perms.deleteWithdraw) {
      showToast('Tài khoản chưa có quyền Xóa ở Lịch sử Rút tiền.', 'error');
      return;
    }
    if (!tx) return;
    pendingDeleteId = txId;
    const typeLabel = tx.type === 'deposit' ? 'Gửi tiền vào' : 'Rút tiền ra';
    el.deleteModalDesc.innerHTML = `
      Bạn có chắc muốn xóa giao dịch <strong>${typeLabel}</strong> ngày
      <strong>${formatDisplayDate(tx.date)}</strong> với số tiền
      <strong>${formatMoney(tx.amount, tx.currency)}</strong>?
    `;
    el.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    pendingDeleteId = null;
    el.deleteModal.classList.add('hidden');
  }

  async function confirmDelete() {
    if (!pendingDeleteId) return;
    const deletedId = pendingDeleteId;
    const tx = transactions.find((t) => t.id === deletedId);
    transactions = transactions.filter((t) => t.id !== deletedId);
    saveTransactions();
    closeDeleteModal();
    renderAll();
    await pushActionToSheets(
      { action: 'delete', id: deletedId },
      { silent: false, loadingMsg: 'Đang xóa giao dịch...' }
    );
    if (tx) {
      showToast(`Đã xóa giao dịch ${formatMoney(tx.amount, tx.currency)} — Đã tính lại số dư`, 'success');
    }
  }

  // ==================== ADMIN USER MANAGEMENT & LOGIN HISTORY ====================
  function switchAdminTab(tabName) {
    activeAdminTab = tabName;
    const isUsers = tabName === 'users';
    el.tabBtnUsers.classList.toggle('active', isUsers);
    el.tabBtnLoginHistory.classList.toggle('active', !isUsers);
    el.adminPanelUsers.classList.toggle('hidden', !isUsers);
    el.adminPanelLoginHistory.classList.toggle('hidden', isUsers);
    if (isUsers) {
      loadUsersList();
    } else {
      loadLoginHistory();
    }
  }

  function formatLoginMethod(method) {
    switch (method) {
      case 'google':
        return { label: 'Google', cls: 'lh-method-google' };
      case 'face_id':
        return { label: 'Face ID', cls: 'lh-method-face_id' };
      case 'fingerprint':
        return { label: 'Vân tay', cls: 'lh-method-fingerprint' };
      default:
        return { label: 'Gmail OTP', cls: 'lh-method-email_otp' };
    }
  }

  function formatLoginDateTime(raw) {
    if (!raw) return '';
    // Input: YYYY-MM-DD HH:mm:ss
    const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (m) return `${m[4]} — ${m[3]}/${m[2]}/${m[1]}`;
    return String(raw);
  }

  async function loadLoginHistory() {
    if (!getUserPerms().isAdmin || !sheetsUrl || !session || !session.token) return;
    showLoading('Đang tải lịch sử đăng nhập...');
    try {
      const json = await apiPost({ action: 'list_login_history', token: session.token });
      if (json && json.unauthorized) {
        saveSession(null);
        showLoginScreen();
        return;
      }
      if (!json || !json.ok || !Array.isArray(json.history)) {
        throw new Error((json && json.error) || 'Không tải được lịch sử đăng nhập');
      }
      loginHistoryList = json.history;
      renderLoginHistory();
    } catch (err) {
      el.loginHistoryContainer.innerHTML = `<div class="empty-state"><div class="empty-desc">${(err && err.message) || 'Lỗi tải lịch sử đăng nhập.'}</div></div>`;
    } finally {
      hideLoading();
    }
  }

  function renderLoginHistory() {
    if (!loginHistoryList.length) {
      el.loginHistoryContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-title">Chưa có lịch sử đăng nhập</div>
          <div class="empty-desc">Mọi lượt đăng nhập bằng Google, Gmail OTP, Face ID hoặc Vân tay sẽ hiển thị tại đây.</div>
        </div>
      `;
      return;
    }

    el.loginHistoryContainer.innerHTML = loginHistoryList.map((item) => {
      const badge = formatLoginMethod(item.method);
      return `
        <article class="lh-card">
          <div class="lh-info">
            <span class="lh-email">${item.email}</span>
            <span class="lh-time">${formatLoginDateTime(item.loginAt)}</span>
          </div>
          <span class="lh-method-badge ${badge.cls}">${badge.label}</span>
        </article>
      `;
    }).join('');
  }

  async function loadUsersList() {
    if (!getUserPerms().isAdmin || !sheetsUrl || !session || !session.token) return;
    showLoading('Đang tải danh sách User...');
    try {
      const json = await apiPost({ action: 'list_users', token: session.token });
      if (json && json.unauthorized) {
        saveSession(null);
        showLoginScreen();
        return;
      }
      if (!json || !json.ok || !Array.isArray(json.users)) {
        throw new Error((json && json.error) || 'Không tải được danh sách User');
      }
      managedUsers = json.users;
      renderUsersList();
    } catch (err) {
      el.usersListContainer.innerHTML = `<div class="empty-state"><div class="empty-desc">${(err && err.message) || 'Lỗi tải danh sách User.'}</div></div>`;
    } finally {
      hideLoading();
    }
  }

  function renderUsersList() {
    if (!managedUsers.length) {
      el.usersListContainer.innerHTML = `<div class="empty-state"><div class="empty-title">Chưa có User nào</div></div>`;
      return;
    }

    const canEditAnyUser = getUserPerms().editUsers;

    el.usersListContainer.innerHTML = managedUsers.map((u) => {
      const lockOwner = Boolean(u.isOwner);
      const readOnly = lockOwner || !canEditAnyUser;
      const dis = readOnly ? 'disabled' : '';
      const disCls = readOnly ? 'disabled' : '';
      return `
        <article class="user-card" data-user-email="${u.email}">
          <div class="user-card-head">
            <div class="user-card-identity">
              <div class="user-card-name">
                <span>${u.fullName || u.email}</span>
                ${lockOwner ? '<span class="owner-tag">Chủ hệ thống</span>' : ((u.viewUsers || u.viewLoginHistory) ? '<span class="owner-tag">Quản trị</span>' : '')}
              </div>
              <span class="user-card-email">${u.email}</span>
            </div>
          </div>
          <div class="perm-screen-list">
            <div class="perm-screen-row">
              <span class="perm-screen-name">Màn hình chính</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewHome" ${u.viewHome ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Màn hình Gửi tiền</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="addDeposit" ${u.addDeposit ? 'checked' : ''} ${dis} />
                  <span>Thêm</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Màn hình Rút tiền</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="addWithdraw" ${u.addWithdraw ? 'checked' : ''} ${dis} />
                  <span>Thêm</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">LS Tiền gửi</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewDepositHistory" ${u.viewDepositHistory ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="deleteDeposit" ${u.deleteDeposit ? 'checked' : ''} ${dis} />
                  <span>Xóa</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">LS Tiền rút</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewWithdrawHistory" ${u.viewWithdrawHistory ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="deleteWithdraw" ${u.deleteWithdraw ? 'checked' : ''} ${dis} />
                  <span>Xóa</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">BC Gửi 12 tháng</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewReport6Months" ${u.viewReport6Months ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">BC Rút/Gửi tháng</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewReportMonthRatio" ${u.viewReportMonthRatio ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">BC Tổng Rút/Gửi</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewReportTotalRatio" ${u.viewReportTotalRatio ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Tab Quản lý User</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewUsers" ${u.viewUsers ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="editUsers" ${u.editUsers ? 'checked' : ''} ${dis} />
                  <span>Sửa</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Tab LS Đăng nhập</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="viewLoginHistory" ${u.viewLoginHistory ? 'checked' : ''} ${dis} />
                  <span>Xem</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Cài đặt Mục tiêu/Hạn mức</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="manageGoals" ${u.manageGoals ? 'checked' : ''} ${dis} />
                  <span>Sửa</span>
                </label>
              </div>
            </div>
            <div class="perm-screen-row">
              <span class="perm-screen-name">Xuất Sao kê PDF</span>
              <div class="perm-screen-checks">
                <label class="perm-inline-check ${disCls}">
                  <input type="checkbox" data-perm="exportStatement" ${u.exportStatement ? 'checked' : ''} ${dis} />
                  <span>Dùng</span>
                </label>
              </div>
            </div>
          </div>
          ${(lockOwner || !canEditAnyUser) ? '' : `
          <div class="user-card-footer">
            <button type="button" class="btn-delete-user" data-delete-user="${u.email}">
              Xóa User khỏi hệ thống
            </button>
          </div>
          `}
        </article>
      `;
    }).join('');
  }

  async function handleUpdateUserPerms(cardEl) {
    if (!getUserPerms().editUsers) {
      showToast('Bạn chưa có quyền Sửa phân quyền User.', 'error');
      renderUsersList();
      return;
    }
    const email = cardEl.dataset.userEmail;
    const target = managedUsers.find((u) => u.email === email);
    if (!target || target.isOwner) return;

    const payload = {
      action: 'update_user',
      token: session.token,
      email,
      fullName: target.fullName,
      viewHome: cardEl.querySelector('[data-perm="viewHome"]').checked,
      addDeposit: cardEl.querySelector('[data-perm="addDeposit"]').checked,
      addWithdraw: cardEl.querySelector('[data-perm="addWithdraw"]').checked,
      viewDepositHistory: cardEl.querySelector('[data-perm="viewDepositHistory"]').checked,
      deleteDeposit: cardEl.querySelector('[data-perm="deleteDeposit"]').checked,
      viewWithdrawHistory: cardEl.querySelector('[data-perm="viewWithdrawHistory"]').checked,
      deleteWithdraw: cardEl.querySelector('[data-perm="deleteWithdraw"]').checked,
      viewReport6Months: cardEl.querySelector('[data-perm="viewReport6Months"]').checked,
      viewReportMonthRatio: cardEl.querySelector('[data-perm="viewReportMonthRatio"]').checked,
      viewReportTotalRatio: cardEl.querySelector('[data-perm="viewReportTotalRatio"]').checked,
      viewUsers: cardEl.querySelector('[data-perm="viewUsers"]').checked,
      editUsers: cardEl.querySelector('[data-perm="editUsers"]').checked,
      viewLoginHistory: cardEl.querySelector('[data-perm="viewLoginHistory"]').checked,
      manageGoals: cardEl.querySelector('[data-perm="manageGoals"]').checked,
      exportStatement: cardEl.querySelector('[data-perm="exportStatement"]').checked,
      active: true,
    };

    showLoading('Đang cập nhật quyền...');
    try {
      const json = await apiPost(payload);
      if (!json || !json.ok) throw new Error((json && json.error) || 'Cập nhật thất bại');
      managedUsers = json.users || managedUsers;
      renderUsersList();
      showToast(`Đã cập nhật quyền cho ${email}`, 'success');
    } catch (err) {
      showToast((err && err.message) || 'Lỗi cập nhật quyền User.', 'error');
      renderUsersList();
    } finally {
      hideLoading();
    }
  }

  async function handleDeleteUser(email) {
    const ok = window.confirm(`Xóa tài khoản ${email} khỏi hệ thống?\nNgười này sẽ bị đăng xuất ngay lập tức và không thể đăng nhập lại.`);
    if (!ok) return;

    showLoading('Đang xóa User...');
    try {
      const json = await apiPost({ action: 'delete_user', token: session.token, email });
      if (!json || !json.ok) throw new Error((json && json.error) || 'Xóa User thất bại');
      managedUsers = json.users || managedUsers.filter((u) => u.email !== email);
      renderUsersList();
      showToast(`Đã xóa ${email} và đá khỏi hệ thống!`, 'success');
    } catch (err) {
      showToast((err && err.message) || 'Lỗi xóa User.', 'error');
    } finally {
      hideLoading();
    }
  }

  async function handleChangeOwner() {
    const newEmail = el.newOwnerEmailInput.value.trim().toLowerCase();
    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      showToast('Vui lòng nhập Gmail chủ mới hợp lệ.', 'error');
      el.newOwnerEmailInput.focus();
      return;
    }

    const ok = window.confirm(
      `Chuyển quyền Chủ hệ thống sang ${newEmail}?\nSau khi đổi, mọi email duyệt quyền sẽ gửi về ${newEmail}.`
    );
    if (!ok) return;

    el.btnChangeOwner.disabled = true;
    showLoading('Đang chuyển tài khoản chủ...');
    try {
      const json = await apiPost({
        action: 'change_owner',
        token: session.token,
        newOwnerEmail: newEmail,
      });
      if (!json || !json.ok) throw new Error((json && json.error) || 'Đổi tài khoản chủ thất bại');
      if (json.user) {
        saveSession({ token: session.token, user: json.user, offline: false });
        applyRolePermissionsUI();
      }
      managedUsers = json.users || managedUsers;
      el.newOwnerEmailInput.value = '';
      renderSettingsScreen();
      showToast(`Đã đổi tài khoản chủ sang ${newEmail}!`, 'success');
    } catch (err) {
      showToast((err && err.message) || 'Lỗi khi đổi tài khoản chủ.', 'error');
    } finally {
      hideLoading();
      el.btnChangeOwner.disabled = false;
    }
  }

  // ==================== EXPORT / IMPORT (TXT & EXCEL CSV) ====================
  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportToExcelCsv() {
    if (transactions.length === 0) {
      showToast('Chưa có giao dịch nào để xuất Excel.', 'error');
      return;
    }
    const sorted = sortTransactionsDesc(transactions);
    const header = ['LoaiGiaoDich', 'Ngay', 'SoTien', 'LoaiTien', 'LyDo', 'TaiKhoan', 'LoaiRut'];
    const rows = sorted.map((tx) => [
      tx.type === 'deposit' ? 'GUI' : 'RUT',
      tx.date,
      tx.amount,
      tx.currency,
      `"${String(tx.reason || '').replace(/"/g, '""')}"`,
      tx.createdBy || '',
      tx.type === 'withdraw' ? `"${String(tx.withdrawType || DEFAULT_WITHDRAW_TYPE).replace(/"/g, '""')}"` : '',
    ]);
    // UTF-8 BOM (\uFEFF) so Microsoft Excel opens Vietnamese characters cleanly
    const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    downloadTextFile(`vcb-digibank-${getTodayISO()}.csv`, csvContent, 'text/csv;charset=utf-8;');
    showToast(`Đã xuất ${sorted.length} giao dịch ra file Excel (.csv)`, 'success');
  }

  function exportToTxt() {
    if (transactions.length === 0) {
      showToast('Chưa có giao dịch nào để xuất TXT.', 'error');
      return;
    }
    const sorted = sortTransactionsDesc(transactions);
    const lines = [
      '# VCB DIGIBANK - DU LIEU GIAO DICH',
      '# Dinh dang: LOAI|NGAY(YYYY-MM-DD)|SO_TIEN|LOAI_TIEN|LY_DO|TAI_KHOAN|LOAI_RUT',
      ...sorted.map((tx) => `${tx.type === 'deposit' ? 'GUI' : 'RUT'}|${tx.date}|${tx.amount}|${tx.currency}|${String(tx.reason || '').replace(/\|/g, ' ')}|${String(tx.createdBy || '').replace(/\|/g, ' ')}|${tx.type === 'withdraw' ? String(tx.withdrawType || DEFAULT_WITHDRAW_TYPE).replace(/\|/g, ' ') : ''}`),
    ];
    downloadTextFile(`vcb-digibank-${getTodayISO()}.txt`, lines.join('\r\n'), 'text/plain;charset=utf-8;');
    showToast(`Đã xuất ${sorted.length} giao dịch ra file TXT (.txt)`, 'success');
  }

  function parseImportedFileContent(text) {
    const cleanText = text.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = [];

    for (const line of lines) {
      if (line.startsWith('#')) continue;
      // Support pipe-delimited (.txt) or comma/semicolon-delimited (.csv)
      const sep = line.includes('|') ? '|' : (line.includes(';') ? ';' : ',');
      const parts = line.split(sep).map((p) => p.trim().replace(/^"|"$/g, ''));
      if (parts.length < 4) continue;

      const rawType = parts[0].toUpperCase();
      if (rawType === 'LOAIGIAODICH' || rawType === 'TYPE' || rawType === 'LOAI') continue;

      let type = null;
      if (rawType === 'GUI' || rawType === 'DEPOSIT' || rawType === 'GỬI') type = 'deposit';
      else if (rawType === 'RUT' || rawType === 'WITHDRAW' || rawType === 'RÚT') type = 'withdraw';
      if (!type) continue;

      // Accept YYYY-MM-DD or DD/MM/YYYY
      let dateStr = parts[1];
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
        const [d, m, y] = dateStr.split('/');
        dateStr = `${y}-${m}-${d}`;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

      const currency = (parts[3] || 'VND').toUpperCase();
      const amount = Number(parts[2].replace(/,/g, ''));
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const reason = parts.length >= 5 ? parts[4] : '';
      const createdBy = parts.length >= 6 ? parts[5] : '';
      const rawWithdrawType = parts.length >= 7 ? parts[6] : '';
      const withdrawType = type === 'withdraw' ? (rawWithdrawType || DEFAULT_WITHDRAW_TYPE) : '';

      parsed.push({
        id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${parsed.length}`,
        type,
        date: dateStr,
        amount: Math.round(amount * 100) / 100,
        currency: SUPPORTED_CURRENCIES.includes(currency) ? currency : 'VND',
        withdrawType,
        reason,
        createdBy,
        createdAt: Date.now() - parsed.length,
      });
    }

    return parsed;
  }

  function handleImportFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const imported = parseImportedFileContent(String(reader.result || ''));
      event.target.value = '';

      if (imported.length === 0) {
        showToast('Không đọc được giao dịch hợp lệ từ file.', 'error');
        return;
      }

      const modeEl = document.querySelector('input[name="importMode"]:checked');
      const mode = modeEl ? modeEl.value : 'merge';

      if (mode === 'replace') {
        transactions = imported;
      } else {
        transactions = [...imported, ...transactions];
      }

      saveTransactions();
      renderAll();
      await pushActionToSheets(
        { action: 'sync_all', transactions },
        { silent: false, loadingMsg: 'Đang nhập & đồng bộ dữ liệu...' }
      );
      showToast(`Đã nhập ${imported.length} giao dịch — Đã cập nhật số dư!`, 'success');
    };
    reader.onerror = () => {
      event.target.value = '';
      showToast('Lỗi đọc file, vui lòng thử lại.', 'error');
    };
    reader.readAsText(file, 'UTF-8');
  }

  // ==================== DEMO DATA ====================
  async function seedDemoData() {
    const today = new Date();
    const fmt = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const daysAgo = (n) => {
      const d = new Date(today);
      d.setDate(d.getDate() - n);
      return fmt(d);
    };

    const sample = [
      { id: `demo_1_${Date.now()}`, type: 'deposit', date: daysAgo(0), amount: 15000000, currency: 'VND', createdAt: Date.now() - 1000 },
      { id: `demo_2_${Date.now()}`, type: 'withdraw', date: daysAgo(1), amount: 2500000, currency: 'VND', withdrawType: 'Chi tiêu cá nhân', reason: 'Chi tiêu sinh hoạt', createdAt: Date.now() - 2000 },
      { id: `demo_3_${Date.now()}`, type: 'deposit', date: daysAgo(5), amount: 8000000, currency: 'VND', createdAt: Date.now() - 3000 },
      { id: `demo_4_${Date.now()}`, type: 'withdraw', date: daysAgo(32), amount: 4000000, currency: 'VND', withdrawType: 'Đầu tư', reason: 'Mua chứng chỉ quỹ', createdAt: Date.now() - 4000 },
      { id: `demo_5_${Date.now()}`, type: 'deposit', date: daysAgo(35), amount: 12000000, currency: 'VND', createdAt: Date.now() - 5000 },
      { id: `demo_6_${Date.now()}`, type: 'deposit', date: daysAgo(2), amount: 500, currency: 'USD', createdAt: Date.now() - 6000 },
    ];

    transactions = [...sample, ...transactions];
    saveTransactions();
    renderAll();
    await pushActionToSheets(
      { action: 'sync_all', transactions },
      { silent: false, loadingMsg: 'Đang tạo dữ liệu mẫu...' }
    );
    showToast('Đã thêm 6 giao dịch mẫu để trải nghiệm!', 'success');
  }

  // ==================== TOAST ====================
  function showToast(message, variant = 'success') {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.className = `toast ${variant}`;
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 2800);
  }

  // ==================== INVITE QR CODE (SHARED SAVINGS) ====================
  function buildInviteUrl() {
    const base = location.protocol === 'file:'
      ? 'https://so-quy-ca-nhan-tau.vercel.app/'
      : `${location.origin}${location.pathname}`;
    const url = new URL(base);
    url.searchParams.set('join', '1');
    const inviterName = (session && session.user && (session.user.fullName || session.user.email)) || '';
    if (inviterName) {
      url.searchParams.set('inviter', inviterName.slice(0, 50));
    }
    if (sheetsUrl && sheetsUrl !== DEFAULT_SHEETS_URL) {
      url.searchParams.set('api', sheetsUrl);
    }
    return url.toString();
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  }

  function renderInviteQrToCanvas(inviteUrl) {
    const canvas = el.qrInviteCanvas;
    const fallbackImg = el.qrInviteFallbackImg;
    if (!canvas) return false;

    if (typeof window.qrcode === 'function') {
      try {
        const qr = window.qrcode(0, 'H');
        qr.addData(inviteUrl);
        qr.make();

        const size = 240;
        const padding = 14;
        const count = qr.getModuleCount();
        const cell = (size - padding * 2) / count;
        const ctx = canvas.getContext('2d');
        canvas.width = size;
        canvas.height = size;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);

        ctx.fillStyle = '#005936';
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
              const x = padding + c * cell;
              const y = padding + r * cell;
              ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(cell), Math.ceil(cell));
            }
          }
        }

        // Badge nhỏ màu xanh giữa QR (an toàn với mức sửa lỗi H = 30%)
        const badgeSize = 44;
        const bx = (size - badgeSize) / 2;
        const by = (size - badgeSize) / 2;
        ctx.fillStyle = '#ffffff';
        drawRoundedRectPath(ctx, bx - 4, by - 4, badgeSize + 8, badgeSize + 8, 12);
        ctx.fill();

        ctx.fillStyle = '#006837';
        drawRoundedRectPath(ctx, bx, by, badgeSize, badgeSize, 10);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('QUỸ', size / 2, size / 2 + 1);

        canvas.classList.remove('hidden');
        if (fallbackImg) fallbackImg.classList.add('hidden');
        return true;
      } catch {
        // Fallback below
      }
    }

    if (fallbackImg) {
      fallbackImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&color=005936&bgcolor=ffffff&data=${encodeURIComponent(inviteUrl)}`;
      fallbackImg.classList.remove('hidden');
      canvas.classList.add('hidden');
    }
    return false;
  }

  function openQrInviteModal() {
    const inviteUrl = buildInviteUrl();
    if (el.qrInviteLinkText) el.qrInviteLinkText.textContent = inviteUrl;
    renderInviteQrToCanvas(inviteUrl);
    if (el.qrInviteModal) el.qrInviteModal.classList.remove('hidden');
  }

  function closeQrInviteModal() {
    if (el.qrInviteModal) el.qrInviteModal.classList.add('hidden');
  }

  function downloadInviteQrPng() {
    const inviteUrl = buildInviteUrl();
    const ok = renderInviteQrToCanvas(inviteUrl);
    if (!ok) {
      showToast('Chưa tải xong thư viện tạo ảnh QR, bạn hãy chụp màn hình hoặc bấm Chia sẻ / Copy nhé.', 'error');
      return;
    }

    // Tạo ảnh thẻ mời gọn đẹp để gửi Zalo / Messenger
    const card = document.createElement('canvas');
    card.width = 420;
    card.height = 510;
    const ctx = card.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 420, 510);
    grad.addColorStop(0, '#005936');
    grad.addColorStop(1, '#0b7a44');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 420, 510);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px "Be Vietnam Pro", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SỔ QUỸ TIẾT KIỆM CHUNG', 210, 52);

    const inviter = (session && session.user && (session.user.fullName || session.user.email)) || 'Chủ quỹ';
    ctx.fillStyle = '#d9ff9e';
    ctx.font = '600 13px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`Mời bởi: ${inviter}`, 210, 78);

    ctx.fillStyle = '#ffffff';
    drawRoundedRectPath(ctx, 66, 102, 288, 288, 22);
    ctx.fill();

    ctx.drawImage(el.qrInviteCanvas, 90, 126, 240, 240);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('Quét mã QR bằng Camera hoặc Zalo', 210, 434);
    ctx.fillStyle = '#c8f0d8';
    ctx.font = '500 12.5px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('để đăng ký tham gia quỹ chung', 210, 458);

    const link = document.createElement('a');
    link.download = 'Ma-QR-Moi-So-Quy.png';
    link.href = card.toDataURL('image/png');
    link.click();
    showToast('Đã tải ảnh Mã QR mời tham gia!', 'success');
  }

  async function copyOrShareInviteLink(preferShare = false) {
    const inviteUrl = buildInviteUrl();
    const inviter = (session && session.user && (session.user.fullName || session.user.email)) || 'mình';
    if (preferShare && navigator.share) {
      try {
        await navigator.share({
          title: 'Mời tham gia Sổ Quỹ chung',
          text: `${inviter} mời bạn tham gia Sổ Quỹ tiết kiệm chung:`,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showToast('Đã sao chép link mời tham gia!', 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = inviteUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Đã sao chép link mời tham gia!', 'success');
    }
  }

  function handleIncomingInviteParams() {
    try {
      const params = new URLSearchParams(location.search);
      if (params.get('join') !== '1') return;

      const apiParam = (params.get('api') || '').trim();
      const targetApi = (apiParam && /^https:\/\/script\.google\.com\/macros\/s\//i.test(apiParam))
        ? apiParam
        : DEFAULT_SHEETS_URL;
      if (targetApi && targetApi !== sheetsUrl) {
        saveSheetsUrl(targetApi);
        saveSession(null);
      }

      const inviter = (params.get('inviter') || '').trim();
      if (el.loginInviteBanner) {
        if (el.loginInviteTitle) {
          el.loginInviteTitle.textContent = inviter
            ? `${inviter} mời bạn tham gia Sổ Quỹ chung`
            : 'Bạn được mời tham gia Sổ Quỹ chung';
        }
        if (el.loginInviteDesc) {
          el.loginInviteDesc.textContent = 'Hãy đăng nhập bằng Google hoặc nhập Gmail bên dưới để gửi yêu cầu tham gia tiết kiệm chung.';
        }
        el.loginInviteBanner.classList.remove('hidden');
      }

      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, document.title, location.pathname);
      }
    } catch {}
  }

  // ==================== CURRENCY CHIP SETUP ====================
  function setupCurrencyChips(chipsContainer, hiddenInput, suffixEl, quickAmtContainer, amountInput) {
    chipsContainer.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      const currency = chip.dataset.currency;
      hiddenInput.value = currency;
      suffixEl.textContent = currency;
      chipsContainer.querySelectorAll('.chip').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      amountInput.value = '';
      renderQuickAmounts(quickAmtContainer, currency, amountInput);
    });
    renderQuickAmounts(quickAmtContainer, hiddenInput.value, amountInput);
  }

  // ==================== INIT & EVENT LISTENERS ====================
  function init() {
    // Header date
    const now = new Date();
    el.headerDate.textContent = now.toLocaleDateString('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    // Default dates to today
    const todayISO = getTodayISO();
    el.depositDate.value = todayISO;
    el.withdrawDate.value = todayISO;
    renderWithdrawTypeSelect();

    // Navigation clicks (bottom nav + quick actions + metric boxes)
    document.addEventListener('click', (e) => {
      const navTarget = e.target.closest('[data-nav]');
      if (navTarget) {
        navigateTo(navTarget.dataset.nav);
        return;
      }

      const switchCurBtn = e.target.closest('[data-switch-currency]');
      if (switchCurBtn) {
        selectedHomeCurrency = switchCurBtn.dataset.switchCurrency;
        renderHome();
        return;
      }

      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) {
        openDeleteModal(delBtn.dataset.deleteId);
      }
    });

    // Home controls
    el.homeCurrencySelect.addEventListener('change', () => {
      selectedHomeCurrency = el.homeCurrencySelect.value;
      renderHome();
    });

    el.report12mYearSelect.addEventListener('change', () => {
      selectedReport12mYear = Number(el.report12mYearSelect.value);
      renderHome();
    });
    el.reportRatioMonthSelect.addEventListener('change', () => {
      selectedReportRatioMonth = Number(el.reportRatioMonthSelect.value);
      renderHome();
    });
    el.reportRatioYearSelect.addEventListener('change', () => {
      selectedReportRatioYear = Number(el.reportRatioYearSelect.value);
      renderHome();
    });
    el.reportTotalYearSelect.addEventListener('change', () => {
      selectedReportTotalYear = el.reportTotalYearSelect.value;
      renderHome();
    });

    el.btnToggleBalance.addEventListener('click', () => {
      hideBalance = !hideBalance;
      el.iconEyeOpen.classList.toggle('hidden', hideBalance);
      el.iconEyeClosed.classList.toggle('hidden', !hideBalance);
      renderHome();
    });

    el.btnSeedDemo.addEventListener('click', seedDemoData);
    el.btnLogout.addEventListener('click', handleLogout);
    el.toggleFingerprintSwitch.addEventListener('change', () => handleToggleBiometricMode('fingerprint'));
    el.toggleFaceSwitch.addEventListener('change', () => handleToggleBiometricMode('face'));
    el.btnBiometricLogin.addEventListener('click', handleBiometricLogin);

    if (el.autoLogoutSelect) {
      el.autoLogoutSelect.value = String(autoLogoutMinutes);
      el.autoLogoutSelect.addEventListener('change', () => {
        saveAutoLogoutMinutes(el.autoLogoutSelect.value);
        showToast(`Đã đặt tự động đăng xuất sau ${autoLogoutMinutes} phút không thao tác.`, 'success');
      });
    }

    // Theo dõi thao tác người dùng & kiểm tra tự đăng xuất khi quay lại tab / mở khóa máy
    const onUserActivity = () => {
      if (session && session.user) touchUserActivity(false);
    };
    ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach((evt) => {
      document.addEventListener(evt, onUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkIdleTimeout();
      }
    });
    window.addEventListener('focus', () => {
      checkIdleTimeout();
    });

    // Login events
    el.btnLoginSettings.addEventListener('click', () => {
      el.loginSheetsDetails.classList.toggle('hidden');
      if (!el.loginSheetsDetails.classList.contains('hidden')) {
        el.loginSheetsUrl.focus();
      }
    });
    el.btnSaveLoginConfig.addEventListener('click', () => {
      saveSheetsUrl(el.loginSheetsUrl.value.trim());
      saveGoogleClientId(el.loginGoogleClientId.value.trim());
      el.loginSheetsDetails.classList.add('hidden');
      showToast('Đã lưu cấu hình kết nối!', 'success');
    });
    el.btnRefreshUsers.addEventListener('click', () => {
      if (activeAdminTab === 'login-history') {
        loadLoginHistory();
      } else {
        loadUsersList();
      }
    });
    el.tabBtnUsers.addEventListener('click', () => switchAdminTab('users'));
    el.tabBtnLoginHistory.addEventListener('click', () => switchAdminTab('login-history'));
    el.btnChangeOwner.addEventListener('click', handleChangeOwner);
    el.usersListContainer.addEventListener('change', (e) => {
      const cb = e.target.closest('input[data-perm]');
      if (!cb) return;
      const card = cb.closest('.user-card');
      if (card) handleUpdateUserPerms(card);
    });
    el.usersListContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-delete-user]');
      if (!btn) return;
      handleDeleteUser(btn.dataset.deleteUser);
    });
    el.loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!el.loginStepEmail.classList.contains('hidden')) {
        handleSendOtp();
      } else if (!el.loginStepOtp.classList.contains('hidden')) {
        handleVerifyOtp();
      }
    });
    el.btnVerifyOtp.addEventListener('click', handleVerifyOtp);
    el.btnResendOtp.addEventListener('click', handleSendOtp);
    el.btnBackToEmail.addEventListener('click', () => setLoginStep('email'));
    el.btnReqBackToEmail.addEventListener('click', () => setLoginStep('email'));
    el.btnRequestAccess.addEventListener('click', handleRequestAccess);
    el.btnUseOffline.addEventListener('click', () => {
      saveSession({
        token: '',
        user: { email: 'offline', fullName: 'Chế độ Offline', role: 'admin' },
        offline: true,
      });
      showAppScreen();
      showToast('Đang dùng chế độ Offline (lưu trên trình duyệt).', 'success');
    });
    el.btnSaveAndPullSheets.addEventListener('click', async () => {
      const url = el.sheetsUrlInput.value.trim();
      saveSheetsUrl(url);
      if (!url) {
        showToast('Đã ngắt kết nối Google Sheets (chỉ lưu trên máy).', 'success');
        return;
      }
      await pullFromSheets({ silent: false });
    });
    el.btnPushSheets.addEventListener('click', async () => {
      const url = el.sheetsUrlInput.value.trim();
      if (!url) {
        showToast('Vui lòng dán link Web App Google Sheets trước.', 'error');
        el.sheetsUrlInput.focus();
        return;
      }
      saveSheetsUrl(url);
      await pushActionToSheets({ action: 'sync_all', transactions }, { silent: false });
    });
    el.btnExportExcel.addEventListener('click', exportToExcelCsv);
    el.btnExportTxt.addEventListener('click', exportToTxt);
    el.importFileInput.addEventListener('change', handleImportFile);

    // Currency chips & live formatting
    setupCurrencyChips(
      el.depositCurrencyChips,
      el.depositCurrency,
      el.depositAmountSuffix,
      el.depositQuickAmounts,
      el.depositAmount
    );
    setupCurrencyChips(
      el.withdrawCurrencyChips,
      el.withdrawCurrency,
      el.withdrawAmountSuffix,
      el.withdrawQuickAmounts,
      el.withdrawAmount
    );

    el.depositAmount.addEventListener('input', () => {
      formatAmountInputLive(el.depositAmount, el.depositCurrency.value);
      hideError(el.depositError);
    });

    el.withdrawAmount.addEventListener('input', () => {
      formatAmountInputLive(el.withdrawAmount, el.withdrawCurrency.value);
      hideError(el.withdrawError);
      checkWithdrawLimitLive();
    });
    el.withdrawDate.addEventListener('change', checkWithdrawLimitLive);

    // Dark Mode, Deposit source tags, Monthly Email Report
    initTheme();
    el.toggleDarkModeSwitch.addEventListener('change', () => {
      applyTheme(el.toggleDarkModeSwitch.checked ? 'dark' : 'light');
    });
    el.depositSourceTags.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-source-tag]');
      if (!btn) return;
      el.depositSource.value = btn.dataset.sourceTag;
      el.depositSource.focus();
    });
    el.btnAddReportRecipient.addEventListener('click', handleAddReportRecipient);
    el.reportRecipientsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddReportRecipient();
      }
    });
    el.reportRecipientsChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-recipient]');
      if (!btn) return;
      handleRemoveReportRecipient(btn.dataset.removeRecipient);
    });
    el.toggleAutoReportSwitch.addEventListener('change', persistAutoReportSchedule);
    el.autoReportDaySelect.addEventListener('change', () => {
      if (el.toggleAutoReportSwitch.checked) {
        persistAutoReportSchedule();
      } else {
        reportSchedule = { enabled: false, day: el.autoReportDaySelect.value || 'LAST' };
        renderAutoReportScheduleUI();
      }
    });
    el.btnSendMonthlyReport.addEventListener('click', async () => {
      if (!sheetsUrl || !session || !session.token) return;
      showLoading('Đang gửi email tổng kết tháng...');
      try {
        const json = await apiPost({ action: 'send_monthly_report', token: session.token });
        if (!json || !json.ok) throw new Error((json && json.error) || 'Gửi báo cáo thất bại');
        showToast(json.message || 'Đã gửi báo cáo tổng kết về Gmail!', 'success');
      } catch (err) {
        showToast((err && err.message) || 'Lỗi gửi báo cáo tổng kết.', 'error');
      } finally {
        hideLoading();
      }
    });

    // Goals & Monthly limit inputs
    el.goalAmountInput.addEventListener('input', () => formatAmountInputLive(el.goalAmountInput, 'VND'));
    el.monthlyLimitInput.addEventListener('input', () => formatAmountInputLive(el.monthlyLimitInput, 'VND'));
    el.btnSaveGoals.addEventListener('click', handleSaveGoals);
    el.btnInstallPwa.addEventListener('click', handleInstallPwa);
    el.btnPrintDepositStatement.addEventListener('click', () => printBankStatement('deposit'));
    el.btnPrintWithdrawStatement.addEventListener('click', () => printBankStatement('withdraw'));
    el.btnPrintFullStatement.addEventListener('click', () => printBankStatement('all'));

    // Invite QR events
    if (el.btnOpenQrFromUsers) el.btnOpenQrFromUsers.addEventListener('click', openQrInviteModal);
    if (el.btnShowInviteQr) el.btnShowInviteQr.addEventListener('click', openQrInviteModal);
    if (el.btnCopyInviteLinkQuick) el.btnCopyInviteLinkQuick.addEventListener('click', () => copyOrShareInviteLink(false));
    if (el.btnDownloadQrPng) el.btnDownloadQrPng.addEventListener('click', downloadInviteQrPng);
    if (el.btnShareInviteQr) el.btnShareInviteQr.addEventListener('click', () => copyOrShareInviteLink(true));
    if (el.btnCloseQrModal) el.btnCloseQrModal.addEventListener('click', closeQrInviteModal);
    if (el.qrInviteModal) {
      el.qrInviteModal.addEventListener('click', (e) => {
        if (e.target === el.qrInviteModal) closeQrInviteModal();
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
    });

    // Forms submit
    el.depositForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleTransactionSubmit('deposit');
    });

    el.withdrawForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleTransactionSubmit('withdraw');
    });

    // History filters & live search
    el.depositFilterMonth.addEventListener('change', () => renderHistoryTab('deposit'));
    el.depositFilterCurrency.addEventListener('change', () => renderHistoryTab('deposit'));
    el.depositSearchInput.addEventListener('input', () => renderHistoryTab('deposit'));
    el.withdrawFilterMonth.addEventListener('change', () => renderHistoryTab('withdraw'));
    el.withdrawFilterCurrency.addEventListener('change', () => renderHistoryTab('withdraw'));
    if (el.withdrawFilterType) el.withdrawFilterType.addEventListener('change', () => renderHistoryTab('withdraw'));
    el.withdrawSearchInput.addEventListener('input', () => renderHistoryTab('withdraw'));

    // Delete modal
    el.btnCancelDelete.addEventListener('click', closeDeleteModal);
    el.btnConfirmDelete.addEventListener('click', confirmDelete);
    el.deleteModal.addEventListener('click', (e) => {
      if (e.target === el.deleteModal) closeDeleteModal();
    });

    handleIncomingInviteParams();

    if (session && session.user) {
      showAppScreen();
      if (sheetsUrl && !session.offline && session.token) {
        pullFromSheets({ silent: false });
      }
    } else {
      showLoginScreen();
    }
  }

  init();
})();
