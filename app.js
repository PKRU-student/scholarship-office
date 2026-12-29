(function () {
  "use strict";

  const STORAGE_KEY = "uni_scholarship_office_v1";
  const AUTH_PIN_KEY = "scholarship_app_pin_v1";

  // ---------- Date & Formatting Helpers ----------
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toISODate(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseISODate(str) {
    if (!str) return null;
    const parts = str.split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatThaiDate(isoStr) {
    const d = parseISODate(isoStr);
    if (!d) return isoStr || "-";
    const months = [
      "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
      "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
  }

  function formatThaiMonthYear(year, monthIdx) {
    const months = [
      "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
      "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
    ];
    return `${months[monthIdx]} ${String(year + 543).slice(-2)}`;
  }

  function round2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function formatCurrency(num, showSign = false) {
    const n = Number(num) || 0;
    const absFormatted = Math.abs(n).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (n < 0) return `-฿${absFormatted}`;
    if (showSign && n > 0) return `+฿${absFormatted}`;
    return `฿${absFormatted}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ---------- Default Schema & Sample Data ----------
  function getDefaultFunds() {
    return [];
  }

  function getSampleFunds() {
    return [
      { id: "fund_merit", name: "ทุนเรียนดี / ความประพฤติดี" },
      { id: "fund_need", name: "ทุนขาดแคลนทุนทรัพย์" },
      { id: "fund_emergency", name: "ทุนช่วยเหลือนักศึกษาฉุกเฉิน" },
      { id: "fund_alumni", name: "ทุนชมรมศิษย์เก่า" },
      { id: "fund_external", name: "ทุนองค์กร/บริษัทภายนอก" }
    ];
  }

  function getDefaultAccounts() {
    return [
      { id: "acc_fund_bank", name: "บัญชีธนาคารกองทุนทุนการศึกษา", openingBalance: 0 },
      { id: "acc_cash", name: "เงินสดในสำนักงาน", openingBalance: 0 },
      { id: "acc_promptpay", name: "บัญชีรับโอนพร้อมเพย์", openingBalance: 0 }
    ];
  }

  function buildSampleTransactions() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();

    function dStr(monthOffset, day) {
      const dt = new Date(y, m + monthOffset, 1);
      const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      dt.setDate(Math.min(day, maxDay));
      return toISODate(dt);
    }

    function doc(prefix, date, seq) {
      const ym = date.slice(0, 7).replace("-", "");
      return `${prefix}-${ym}-${String(seq).padStart(3, "0")}`;
    }

    const list = [];

    function addDonor(off, day, seq, fundId, accId, donorName, donorDetail, amount, note = "", verifiedAt = "") {
      const date = dStr(off, day);
      list.push({
        id: uid("tx"),
        type: "donor_in",
        date,
        docNo: doc("RCV", date, seq),
        fundId,
        accountId: accId,
        amount: round2(amount),
        donorName,
        donorDetail,
        note,
        verifiedAt
      });
    }

    function addStudent(off, day, seq, fundId, accId, studentName, studentId, studentFaculty, installment, amount, note = "", verifiedAt = "") {
      const date = dStr(off, day);
      list.push({
        id: uid("tx"),
        type: "student_out",
        date,
        docNo: doc("PAY", date, seq),
        fundId,
        accountId: accId,
        amount: round2(amount),
        studentName,
        studentId,
        studentFaculty,
        installment,
        note,
        verifiedAt
      });
    }

    addDonor(-1, 4, 1, "fund_need", "acc_promptpay", "ผศ.ดร.สมชาย และครอบครัว", "ทุนช่วยเหลือนักศึกษาขาดแคลน", 45000);
    addStudent(-1, 15, 1, "fund_need", "acc_fund_bank", "นางสาวกัญญารัตน์ ใจดี", "6702010514", "บริหารธุรกิจ ปี 2", "เทอม 1", 10000);
    addStudent(-1, 15, 2, "fund_need", "acc_cash", "นายภาณุวัฒน์ โพธิ์งาม", "6803010221", "ศึกษาศาสตร์ ปี 1", "เทอม 1", 10000);

    // Current month
    addDonor(0, 2, 1, "fund_merit", "acc_fund_bank", "มูลนิธิเพื่อการศึกษาไทย", "ทุนเรียนดีประจำภาคเรียน", 120000, "โอนเข้าบัญชีกองทุนแล้ว", "2026-12-02 10:30");
    addDonor(0, 6, 2, "fund_emergency", "acc_cash", "คุณวิภาวรรณ ศรีสุวรรณ", "เงินสมทบทุนฉุกเฉินนักศึกษา", 25000, "รับเงินสดที่สำนักงาน");
    addDonor(0, 10, 3, "fund_alumni", "acc_promptpay", "ศิษย์เก่ารุ่น 45", "ระดมทุนช่วยน้อง", 35000);

    addStudent(0, 8, 1, "fund_merit", "acc_fund_bank", "นางสาวพิมพ์ชนก สุวรรณมาลี", "6601050112", "แพทยศาสตร์ ปี 3", "เทอม 2", 25000, "โอนเข้าบัญชีนักศึกษาแล้ว", "2026-12-08 14:15");
    addStudent(0, 8, 2, "fund_merit", "acc_fund_bank", "นายธนกฤต วัฒนชัย", "6601010412", "วิศวกรรมโยธา ปี 3", "งวดที่ 2", 20000, "โอนเข้าบัญชีนักศึกษาแล้ว");
    addStudent(0, 12, 3, "fund_emergency", "acc_cash", "นายเอกลักษณ์ มั่นคง", "6705010877", "มนุษยศาสตร์ ปี 2", "ทุนฉุกเฉิน", 8000, "จ่ายเงินสดพร้อมใบสำคัญรับเงิน");
    addStudent(0, 14, 4, "fund_need", "acc_fund_bank", "นางสาวกัญญารัตน์ ใจดี", "6702010514", "บริหารธุรกิจ ปี 2", "เทอม 2", 10000);
    addStudent(0, 16, 5, "fund_alumni", "acc_fund_bank", "นางสาวชุติมา รุ่งเรือง", "6801020045", "วิศวกรรมไฟฟ้า ปี 1", "เทอม 2", 12000);

    return list;
  }

  function createInitialState(withSample = false) {
    return {
      officeName: "ระบบบัญชีทุนการศึกษา",
      orgSub: withSample ? "สำนักงานฝ่ายทุนการศึกษา | ตัวอย่างข้อมูล" : "สำนักงานฝ่ายทุนการศึกษา",
      isSampleData: withSample,
      funds: withSample ? getSampleFunds() : [],
      accounts: getDefaultAccounts(),
      transactions: withSample ? buildSampleTransactions() : []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = createInitialState(false);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.transactions) || parsed.isSampleData) {
        const clean = createInitialState(false);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        return clean;
      }
      const migratedAccounts = (Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : getDefaultAccounts())
        .map((a) => a.name === "บัญชีรับบริจาค QR Code" ? { ...a, name: "บัญชีรับโอนพร้อมเพย์" } : a);
      return {
        officeName: (!parsed.officeName || parsed.officeName === "สำนักงานทุนการศึกษา" || parsed.officeName === "สำนักงานงานทุนการศึกษา")
          ? "ระบบบัญชีทุนการศึกษา"
          : parsed.officeName,
        orgSub: parsed.orgSub || "",
        isSampleData: false,
        funds: Array.isArray(parsed.funds) ? parsed.funds : [],
        accounts: migratedAccounts,
        transactions: parsed.transactions
      };
    } catch (err) {
      console.error("Failed to load state:", err);
      return createInitialState(false);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast("ไม่สามารถบันทึกข้อมูลลงเครื่องได้", "error");
    }
  }

  let cloudPollTimer = null;
  let cloudSyncInFlight = false;

  function setCloudStatus(mode, text) {
    if (el.cloudSyncStatus) {
      el.cloudSyncStatus.className = `cloud-sync-pill ${mode || "offline"}`;
    }
    if (el.cloudSyncText) {
      el.cloudSyncText.textContent = text || "";
    }
  }

  async function cloudExec(taskFn, errLabel = "ไม่สามารถซิงก์กับ Supabase ได้") {
    if (!window.SupabaseSync || !window.SupabaseSync.isConnected()) return true;
    setCloudStatus("syncing", "กำลังซิงก์ Supabase...");
    try {
      await taskFn();
      const now = new Date();
      setCloudStatus("online", `ออนไลน์ • ซิงก์ ${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
      return true;
    } catch (err) {
      console.error("Supabase sync error:", err);
      setCloudStatus("error", "ซิงก์ไม่สำเร็จ");
      showToast(`${errLabel}: ${err?.message || "กรุณาลองใหม่"}`, "error");
      return false;
    }
  }

  async function syncFromCloud({ silent = false } = {}) {
    if (!window.SupabaseSync || !window.SupabaseSync.isConnected() || cloudSyncInFlight) return false;
    cloudSyncInFlight = true;
    if (!silent) setCloudStatus("syncing", "กำลังดึงข้อมูลล่าสุด...");
    try {
      const cloud = await window.SupabaseSync.fetchAllData();
      const cloudIsEmpty = cloud.transactions.length === 0 && cloud.funds.length === 0;
      const localHasRealData = !state.isSampleData && (state.transactions.length > 0 || state.funds.length > 0);
      if (cloudIsEmpty && localHasRealData) {
        const localFiles = window.FilesDB ? await window.FilesDB.listAllFiles() : filesCache;
        await window.SupabaseSync.replaceAllCloudData(state, localFiles);
        const now = new Date();
        setCloudStatus("online", `ออนไลน์ • ซิงก์ ${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
        if (!silent) showToast("ส่งข้อมูลในเครื่องขึ้น Supabase เรียบร้อยแล้ว");
        return true;
      }

      if (localHasRealData) {
        try {
          localStorage.setItem(`${STORAGE_KEY}_backup`, JSON.stringify(state));
        } catch {}
      }

      const oldBlobs = new Map(filesCache.map((f) => [f.id, f.blob]));
      state = {
        officeName: cloud.officeName || state.officeName || "ระบบบัญชีทุนการศึกษา",
        orgSub: cloud.orgSub ?? state.orgSub ?? "",
        isSampleData: false,
        funds: cloud.funds,
        accounts: cloud.accounts.length ? cloud.accounts : getDefaultAccounts(),
        transactions: cloud.transactions
      };
      saveState();
      filesCache = cloud.files.map((f) => ({
        ...f,
        blob: oldBlobs.get(f.id) || null
      }));
      renderAll();
      const now = new Date();
      setCloudStatus("online", `ออนไลน์ • ซิงก์ ${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
      if (!silent) showToast("ดึงข้อมูลล่าสุดจาก Supabase แล้ว");
      return true;
    } catch (err) {
      console.error("Cloud fetch error:", err);
      setCloudStatus("error", "เชื่อมต่อขัดข้อง");
      if (!silent) showToast(`ดึงข้อมูลไม่สำเร็จ: ${err?.message || ""}`, "error");
      return false;
    } finally {
      cloudSyncInFlight = false;
    }
  }

  async function pushLocalStateToCloud({ confirmFirst = true } = {}) {
    if (!window.SupabaseSync || !window.SupabaseSync.isConnected()) {
      showToast("ยังไม่ได้เชื่อมต่อ Supabase", "error");
      return false;
    }
    if (confirmFirst && !confirm(`ต้องการส่งข้อมูลในเครื่อง (${state.transactions.length} รายการ และ ${filesCache.length} ไฟล์) ขึ้นไปแทนที่บน Supabase หรือไม่?`)) {
      return false;
    }
    const allLocalFiles = window.FilesDB ? await window.FilesDB.listAllFiles() : filesCache;
    return await cloudExec(
      () => window.SupabaseSync.replaceAllCloudData(state, allLocalFiles),
      "ส่งข้อมูลขึ้น Supabase ไม่สำเร็จ"
    );
  }

  function startCloudAutoSync() {
    if (!window.SupabaseSync || !window.SupabaseSync.isConnected()) return;
    window.SupabaseSync.subscribeSyncBroadcast(
      () => syncFromCloud({ silent: true }),
      (status) => {
        if (status === "SUBSCRIBED") {
          const now = new Date();
          setCloudStatus("online", `ออนไลน์ • ซิงก์ ${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
        }
      }
    );
    if (cloudPollTimer) clearInterval(cloudPollTimer);
    cloudPollTimer = setInterval(() => {
      if (!document.hidden && window.SupabaseSync && window.SupabaseSync.isConnected()) {
        syncFromCloud({ silent: true });
      }
    }, 25000);
  }

  async function syncAfterUnlock() {
    if (!window.SupabaseSync || !window.SupabaseSync.isConnected()) return;
    setCloudStatus("syncing", "กำลังเชื่อมต่อข้อมูลกลาง...");
    try {
      const localFiles = window.FilesDB ? await window.FilesDB.listAllFiles() : [];
      const cloud = await window.SupabaseSync.fetchAllData();
      const cloudIsEmpty = cloud.transactions.length === 0 && cloud.funds.length === 0;
      const localHasRealData = !state.isSampleData && (state.transactions.length > 0 || state.funds.length > 0 || localFiles.length > 0);

      if (cloudIsEmpty && localHasRealData) {
        await window.SupabaseSync.replaceAllCloudData(state, localFiles);
        filesCache = localFiles;
        showToast("ส่งข้อมูลเดิมในเครื่องขึ้น Supabase เรียบร้อยแล้ว");
      } else {
        state = {
          officeName: cloud.officeName || "ระบบบัญชีทุนการศึกษา",
          orgSub: cloud.orgSub ?? "",
          isSampleData: false,
          funds: cloud.funds,
          accounts: cloud.accounts.length ? cloud.accounts : getDefaultAccounts(),
          transactions: cloud.transactions
        };
        saveState();
        filesCache = cloud.files;
      }
      renderAll();
      const now = new Date();
      setCloudStatus("online", `ออนไลน์ • ซิงก์ ${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
      startCloudAutoSync();
    } catch (err) {
      console.error("Initial cloud sync failed:", err);
      setCloudStatus("error", "ซิงก์เริ่มต้นไม่สำเร็จ");
      showToast(`เชื่อมต่อ Supabase ไม่สำเร็จ: ${err?.message || ""}`, "error");
    }
  }

  // ---------- Application State ----------
  let state = loadState();
  let activeTab = "dashboard";
  let modalTxType = "donor_in";

  const periodState = {
    preset: "all",
    startDate: "",
    endDate: ""
  };

  const ledgerFilter = {
    search: "",
    type: "all",
    fundId: "all",
    accountId: "all",
    verified: "all",
    sort: "date_desc"
  };

  let peopleSearchQuery = "";
  let barcodeScanHistory = [];
  let lastBarcodeLookupQuery = "";
  let cameraStream = null;
  let cameraScanTimer = null;

  // Files & Workfile state
  let filesCache = [];
  let pendingTxFiles = [];
  let pendingDeleteFileIds = new Set();
  let pendingWorkFiles = [];
  let previewObjectUrl = "";
  let currentPreviewRecord = null;
  let activeWorkFileHandle = null;

  // ---------- DOM References ----------
  const el = {
    authLockOverlay: document.getElementById("authLockOverlay"),
    authLockForm: document.getElementById("authLockForm"),
    authPasswordInput: document.getElementById("authPasswordInput"),
    btnToggleLockPw: document.getElementById("btnToggleLockPw"),
    authLockError: document.getElementById("authLockError"),
    btnLockApp: document.getElementById("btnLockApp"),
    sidebar: document.getElementById("sidebar"),
    sidebarOverlay: document.getElementById("sidebarOverlay"),
    btnMobileMenu: document.getElementById("btnMobileMenu"),
    sidebarOfficeName: document.getElementById("sidebarOfficeName"),
    sidebarOrgSub: document.getElementById("sidebarOrgSub"),
    sidebarAccountsList: document.getElementById("sidebarAccountsList"),
    navItems: document.querySelectorAll(".nav-item"),
    tabs: {
      dashboard: document.getElementById("tab-dashboard"),
      transactions: document.getElementById("tab-transactions"),
      people: document.getElementById("tab-people"),
      barcode: document.getElementById("tab-barcode"),
      files: document.getElementById("tab-files"),
      report: document.getElementById("tab-report"),
      settings: document.getElementById("tab-settings")
    },
    pageTitle: document.getElementById("pageTitle"),
    pageSubtitle: document.getElementById("pageSubtitle"),
    periodPreset: document.getElementById("periodPreset"),
    customDateRange: document.getElementById("customDateRange"),
    globalStartDate: document.getElementById("globalStartDate"),
    globalEndDate: document.getElementById("globalEndDate"),
    sampleBanner: document.getElementById("sampleBanner"),
    btnClearSample: document.getElementById("btnClearSample"),
    btnQuickBarcodeTab: document.getElementById("btnQuickBarcodeTab"),
    btnNewDonorIn: document.getElementById("btnNewDonorIn"),
    btnNewStudentOut: document.getElementById("btnNewStudentOut"),
    btnViewAllTx: document.getElementById("btnViewAllTx"),

    // Dashboard
    kpiIncome: document.getElementById("kpiIncome"),
    kpiDonorCount: document.getElementById("kpiDonorCount"),
    kpiIncomeSub: document.getElementById("kpiIncomeSub"),
    kpiStudentOut: document.getElementById("kpiStudentOut"),
    kpiStudentCount: document.getElementById("kpiStudentCount"),
    kpiStudentSub: document.getElementById("kpiStudentSub"),
    kpiTotalBalance: document.getElementById("kpiTotalBalance"),
    kpiPeriodNetBadge: document.getElementById("kpiPeriodNetBadge"),
    kpiBalanceSub: document.getElementById("kpiBalanceSub"),
    monthlyChartWrap: document.getElementById("monthlyChartWrap"),
    fundBreakdownWrap: document.getElementById("fundBreakdownWrap"),
    recentTxBody: document.getElementById("recentTxBody"),

    // Ledger
    filterSearch: document.getElementById("filterSearch"),
    filterType: document.getElementById("filterType"),
    filterFund: document.getElementById("filterFund"),
    filterAccount: document.getElementById("filterAccount"),
    filterVerified: document.getElementById("filterVerified"),
    filterSort: document.getElementById("filterSort"),
    btnResetFilters: document.getElementById("btnResetFilters"),
    btnExportFilteredCsv: document.getElementById("btnExportFilteredCsv"),
    btnExportFilteredPdf: document.getElementById("btnExportFilteredPdf"),
    filteredCount: document.getElementById("filteredCount"),
    filteredIncome: document.getElementById("filteredIncome"),
    filteredStudentOut: document.getElementById("filteredStudentOut"),
    filteredNet: document.getElementById("filteredNet"),
    ledgerTxBody: document.getElementById("ledgerTxBody"),

    // People Summary
    peopleSearch: document.getElementById("peopleSearch"),
    btnExportPeoplePdf: document.getElementById("btnExportPeoplePdf"),
    btnExportDonorsCsv: document.getElementById("btnExportDonorsCsv"),
    btnExportStudentsCsv: document.getElementById("btnExportStudentsCsv"),
    donorsSummarySub: document.getElementById("donorsSummarySub"),
    donorsTotalBadge: document.getElementById("donorsTotalBadge"),
    donorsSummaryBody: document.getElementById("donorsSummaryBody"),
    studentsSummarySub: document.getElementById("studentsSummarySub"),
    studentsTotalBadge: document.getElementById("studentsTotalBadge"),
    studentsSummaryBody: document.getElementById("studentsSummaryBody"),

    // Barcode Tab
    barcodeManualForm: document.getElementById("barcodeManualForm"),
    barcodeCodeInput: document.getElementById("barcodeCodeInput"),
    btnStartCamera: document.getElementById("btnStartCamera"),
    btnStopCamera: document.getElementById("btnStopCamera"),
    barcodeImageUpload: document.getElementById("barcodeImageUpload"),
    barcodeCameraStatus: document.getElementById("barcodeCameraStatus"),
    barcodeVideoWrap: document.getElementById("barcodeVideoWrap"),
    barcodeVideo: document.getElementById("barcodeVideo"),
    barcodeResultContainer: document.getElementById("barcodeResultContainer"),
    barcodeHistoryBody: document.getElementById("barcodeHistoryBody"),

    // Barcode Modal
    barcodeModal: document.getElementById("barcodeModal"),
    barcodeModalTitle: document.getElementById("barcodeModalTitle"),
    btnCloseBarcodeModal: document.getElementById("btnCloseBarcodeModal"),
    barcodeSlipOffice: document.getElementById("barcodeSlipOffice"),
    barcodeSlipBadge: document.getElementById("barcodeSlipBadge"),
    barcodeSlipCanvas: document.getElementById("barcodeSlipCanvas"),
    barcodeSlipDetails: document.getElementById("barcodeSlipDetails"),
    btnDownloadBarcodePng: document.getElementById("btnDownloadBarcodePng"),
    btnDownloadBarcodePdf: document.getElementById("btnDownloadBarcodePdf"),
    btnPrintBarcodeSlip: document.getElementById("btnPrintBarcodeSlip"),
    pdfPrintSheet: document.getElementById("pdfPrintSheet"),

    // Files Tab
    filesTotalBadge: document.getElementById("filesTotalBadge"),
    workFileUploadForm: document.getElementById("workFileUploadForm"),
    filesDropZone: document.getElementById("filesDropZone"),
    workFileInput: document.getElementById("workFileInput"),
    workFileSelectedInfo: document.getElementById("workFileSelectedInfo"),
    workFileCategory: document.getElementById("workFileCategory"),
    workFileNote: document.getElementById("workFileNote"),
    filesSearchInput: document.getElementById("filesSearchInput"),
    filesFilterCategory: document.getElementById("filesFilterCategory"),
    workFilesBody: document.getElementById("workFilesBody"),

    // File Preview Modal
    filePreviewModal: document.getElementById("filePreviewModal"),
    filePreviewTitle: document.getElementById("filePreviewTitle"),
    btnCloseFilePreview: document.getElementById("btnCloseFilePreview"),
    filePreviewBody: document.getElementById("filePreviewBody"),
    btnDownloadPreviewFile: document.getElementById("btnDownloadPreviewFile"),

    // Report
    reportFundSelect: document.getElementById("reportFundSelect"),
    reportOfficeName: document.getElementById("reportOfficeName"),
    reportOrgSub: document.getElementById("reportOrgSub"),
    reportMainTitle: document.getElementById("reportMainTitle"),
    reportPeriodLabel: document.getElementById("reportPeriodLabel"),
    reportBody: document.getElementById("reportBody"),
    btnExportReportCsv: document.getElementById("btnExportReportCsv"),
    btnDownloadReportPdf: document.getElementById("btnDownloadReportPdf"),
    btnPrintReport: document.getElementById("btnPrintReport"),

    // Settings
    officeForm: document.getElementById("officeForm"),
    settingOfficeName: document.getElementById("settingOfficeName"),
    settingOrgSub: document.getElementById("settingOrgSub"),
    addFundForm: document.getElementById("addFundForm"),
    newFundName: document.getElementById("newFundName"),
    fundsManageList: document.getElementById("fundsManageList"),
    addAccountForm: document.getElementById("addAccountForm"),
    newAccName: document.getElementById("newAccName"),
    newAccOpening: document.getElementById("newAccOpening"),
    accountsManageList: document.getElementById("accountsManageList"),
    btnSaveWorkFile: document.getElementById("btnSaveWorkFile"),
    btnOpenWorkFile: document.getElementById("btnOpenWorkFile"),
    btnExportPdfQuick: document.getElementById("btnExportPdfQuick"),
    btnExportCsvQuick: document.getElementById("btnExportCsvQuick"),
    btnExportCsvAll: document.getElementById("btnExportCsvAll"),
    btnBackupJson: document.getElementById("btnBackupJson"),
    importJsonFile: document.getElementById("importJsonFile"),
    btnRestoreJson: document.getElementById("btnRestoreJson"),
    btnLoadSampleData: document.getElementById("btnLoadSampleData"),
    btnResetAllData: document.getElementById("btnResetAllData"),
    btnPushLocalToCloud: document.getElementById("btnPushLocalToCloud"),
    cloudSyncStatus: document.getElementById("cloudSyncStatus"),
    cloudSyncText: document.getElementById("cloudSyncText"),
    btnSyncCloudNow: document.getElementById("btnSyncCloudNow"),

    // Modal
    txModal: document.getElementById("txModal"),
    txModalTitle: document.getElementById("txModalTitle"),
    btnCloseTxModal: document.getElementById("btnCloseTxModal"),
    btnCancelTxModal: document.getElementById("btnCancelTxModal"),
    txForm: document.getElementById("txForm"),
    txId: document.getElementById("txId"),
    typeBtnDonorIn: document.getElementById("typeBtnDonorIn"),
    typeBtnStudentOut: document.getElementById("typeBtnStudentOut"),
    txDate: document.getElementById("txDate"),
    txDocNo: document.getElementById("txDocNo"),
    btnAutoDocNo: document.getElementById("btnAutoDocNo"),
    txFundLabel: document.getElementById("txFundLabel"),
    txFundSelect: document.getElementById("txFundSelect"),
    txFundInput: document.getElementById("txFundInput"),
    txFundSuggestions: document.getElementById("txFundSuggestions"),
    txAccount: document.getElementById("txAccount"),
    donorFields: document.getElementById("donorFields"),
    txDonorName: document.getElementById("txDonorName"),
    txDonorDetail: document.getElementById("txDonorDetail"),
    studentFields: document.getElementById("studentFields"),
    txFundBalanceHint: document.getElementById("txFundBalanceHint"),
    txDisburseTitle: document.getElementById("txDisburseTitle"),
    txDisburseNote: document.getElementById("txDisburseNote"),
    txAmount: document.getElementById("txAmount"),
    txNote: document.getElementById("txNote"),
    txFilesInput: document.getElementById("txFilesInput"),
    txAttachedFilesList: document.getElementById("txAttachedFilesList"),
    floatingCurrencyLayer: document.getElementById("floatingCurrencyLayer"),

    toastContainer: document.getElementById("toastContainer")
  };

  // ---------- Lookup Helpers ----------
  function getFundMap() {
    const map = new Map();
    state.funds.forEach((f) => map.set(f.id, f));
    return map;
  }

  function getAccountMap() {
    const map = new Map();
    state.accounts.forEach((a) => map.set(a.id, a));
    return map;
  }

  function getPeriodRange() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    let start = null;
    let end = null;
    let label = "ทั้งหมด";

    switch (periodState.preset) {
      case "this_month": {
        start = new Date(y, m, 1);
        end = new Date(y, m + 1, 0);
        label = `เดือน${formatThaiMonthYear(y, m)}`;
        break;
      }
      case "last_month": {
        start = new Date(y, m - 1, 1);
        end = new Date(y, m, 0);
        label = `เดือน${formatThaiMonthYear(start.getFullYear(), start.getMonth())}`;
        break;
      }
      case "this_quarter": {
        const qStartMonth = Math.floor(m / 3) * 3;
        start = new Date(y, qStartMonth, 1);
        end = new Date(y, qStartMonth + 3, 0);
        label = `ไตรมาส ${Math.floor(m / 3) + 1}/${y + 543}`;
        break;
      }
      case "this_year": {
        start = new Date(y, 0, 1);
        end = new Date(y, 11, 31);
        label = `ปี พ.ศ. ${y + 543}`;
        break;
      }
      case "custom": {
        start = parseISODate(periodState.startDate);
        end = parseISODate(periodState.endDate);
        const sTxt = start ? formatThaiDate(toISODate(start)) : "เริ่มต้น";
        const eTxt = end ? formatThaiDate(toISODate(end)) : "ปัจจุบัน";
        label = `${sTxt} - ${eTxt}`;
        break;
      }
      case "all":
      default:
        break;
    }

    return {
      startISO: start ? toISODate(start) : "",
      endISO: end ? toISODate(end) : "",
      label
    };
  }

  function getTransactionsInPeriod() {
    const { startISO, endISO } = getPeriodRange();
    return state.transactions.filter((tx) => {
      if (startISO && tx.date < startISO) return false;
      if (endISO && tx.date > endISO) return false;
      return true;
    });
  }

  function computeAccountBalances() {
    const balances = new Map();
    state.accounts.forEach((a) => {
      balances.set(a.id, Number(a.openingBalance) || 0);
    });
    state.transactions.forEach((tx) => {
      const cur = balances.get(tx.accountId) ?? 0;
      const amt = Number(tx.amount) || 0;
      balances.set(tx.accountId, cur + (tx.type === "donor_in" ? amt : -amt));
    });
    return balances;
  }

  function generateNextDocNo(type, dateStr) {
    const prefix = type === "donor_in" ? "RCV" : type === "student_out" ? "PAY" : "OFF";
    const ym = (dateStr || toISODate(new Date())).slice(0, 7).replace("-", "");
    const pattern = new RegExp(`^${prefix}-${ym}-(\\d+)$`);
    let maxSeq = 0;
    state.transactions.forEach((tx) => {
      if (!tx.docNo) return;
      const match = tx.docNo.match(pattern);
      if (match) {
        maxSeq = Math.max(maxSeq, Number(match[1]));
      }
    });
    return `${prefix}-${ym}-${String(maxSeq + 1).padStart(3, "0")}`;
  }

  function getTxPrimaryPerson(tx) {
    if (tx.type === "donor_in") return tx.donorName || "ไม่ระบุผู้ให้ทุน";
    if (tx.disburseTitle) return tx.disburseTitle;
    if (tx.studentName) return tx.studentName;
    if (tx.officeTitle) return tx.officeTitle;
    const f = state.funds.find((x) => x.id === tx.fundId);
    return f ? `จ่าย${f.name}` : "จ่ายทุนการศึกษา";
  }

  function getTxSecondaryDetail(tx) {
    if (tx.type === "donor_in") return tx.donorDetail || "";
    if (tx.disburseNote) return tx.disburseNote;
    return [tx.studentId ? `รหัส ${tx.studentId}` : "", tx.studentFaculty || "", tx.installment || "", tx.officeVendor || ""]
      .filter(Boolean)
      .join(" • ");
  }

  const kpiAnimHandles = new WeakMap();

  function animateCurrency(element, targetValue, duration = 460) {
    if (!element) return;
    const endVal = Number(targetValue) || 0;
    const rawPrev = element.dataset.numVal !== undefined ? Number(element.dataset.numVal) : 0;
    const startVal = isNaN(rawPrev) ? 0 : rawPrev;
    if (Math.abs(endVal - startVal) < 0.01) {
      element.dataset.numVal = String(endVal);
      element.textContent = formatCurrency(endVal);
      return;
    }

    const prevRaf = kpiAnimHandles.get(element);
    if (prevRaf) cancelAnimationFrame(prevRaf);

    const startTime = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      element.textContent = formatCurrency(current);
      if (progress < 1) {
        kpiAnimHandles.set(element, requestAnimationFrame(step));
      } else {
        element.dataset.numVal = String(endVal);
        element.textContent = formatCurrency(endVal);
        kpiAnimHandles.delete(element);
      }
    }
    kpiAnimHandles.set(element, requestAnimationFrame(step));
  }

  const ICON_PAPERCLIP = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
  const ICON_FILE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;

  function initFloatingCurrency() {
    if (!el.floatingCurrencyLayer) return;
    const colors = ["#059669", "#10b981", "#1d4ed8", "#d97706", "#047857"];
    const count = 18;
    const frag = document.createDocumentFragment();

    for (let i = 0; i < count; i++) {
      const span = document.createElement("span");
      const isA = i % 2 === 0;
      span.className = `floating-dollar ${isA ? "drift-a" : "drift-b"}`;
      span.textContent = "$";

      const left = 4 + ((i * 5.8 + (i % 3) * 4) % 92);
      const top = 7 + ((i * 11.3 + (i % 4) * 6) % 84);
      const size = 22 + ((i * 6) % 24);
      const dur = 12 + (i % 6) * 2.2;
      const delay = -(i * 1.6);
      const opacity = (0.24 + (i % 4) * 0.06).toFixed(2);

      span.style.left = `${left}%`;
      span.style.top = `${top}%`;
      span.style.fontSize = `${size}px`;
      span.style.color = colors[i % colors.length];
      span.style.opacity = opacity;
      span.style.setProperty("--dur", `${dur}s`);
      span.style.setProperty("--delay", `${delay}s`);
      frag.appendChild(span);
    }

    el.floatingCurrencyLayer.innerHTML = "";
    el.floatingCurrencyLayer.appendChild(frag);
  }

  function spawnDollarBurst(originEl = null) {
    let cx = window.innerWidth * 0.5;
    let cy = window.innerHeight * 0.52;
    if (originEl && typeof originEl.getBoundingClientRect === "function") {
      const rect = originEl.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
    }
    const colors = ["#059669", "#10b981", "#1d4ed8", "#d97706"];

    for (let i = 0; i < 10; i++) {
      const angle = (-150 + i * 33) * (Math.PI / 180);
      const dist = 70 + (i % 3) * 35;
      const node = document.createElement("span");
      node.className = "burst-dollar";
      node.textContent = "$";
      node.style.left = `${cx}px`;
      node.style.top = `${cy}px`;
      node.style.fontSize = `${22 + (i % 3) * 6}px`;
      node.style.color = colors[i % colors.length];
      node.style.setProperty("--bx", `${Math.round(Math.cos(angle) * dist)}px`);
      node.style.setProperty("--by", `${Math.round(Math.sin(angle) * dist - 25)}px`);
      node.style.setProperty("--br", `${(i % 2 === 0 ? 1 : -1) * (16 + i * 6)}deg`);
      document.body.appendChild(node);
      setTimeout(() => node.remove(), 1180);
    }

    for (let j = 0; j < 12; j++) {
      const angle = (j * 30) * (Math.PI / 180);
      const dist = 48 + (j % 4) * 24;
      const spark = document.createElement("span");
      spark.className = "ae-spark";
      spark.style.left = `${cx}px`;
      spark.style.top = `${cy}px`;
      spark.style.background = colors[j % colors.length];
      spark.style.setProperty("--bx", `${Math.round(Math.cos(angle) * dist)}px`);
      spark.style.setProperty("--by", `${Math.round(Math.sin(angle) * dist - 15)}px`);
      document.body.appendChild(spark);
      setTimeout(() => spark.remove(), 980);
    }
  }

  function initInteractiveEffects() {
    // 1. Button Ripple Wave
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".btn");
      if (!btn || btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement("span");
      ripple.className = "btn-ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 580);
    });

    // 2. Subtle 3D Tilt on KPI Cards
    document.querySelectorAll(".kpi-card").forEach((card) => {
      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        const rx = (-py * 6).toFixed(2);
        const ry = (px * 6).toFixed(2);
        card.style.transform = `perspective(750px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-3px)`;
      });
      card.addEventListener("mouseleave", () => {
        card.style.transform = "";
      });
    });
  }

  function showToast(message, variant = "success") {
    const node = document.createElement("div");
    node.className = `toast ${variant}`;
    node.textContent = message;
    el.toastContainer.appendChild(node);
    setTimeout(() => {
      node.classList.add("leaving");
      setTimeout(() => node.remove(), 260);
    }, 3000);
  }

  // ---------- Navigation ----------
  const tabMeta = {
    dashboard: {
      title: "หน้าแรก / ภาพรวมทุนการศึกษา",
      subtitle: "ดูยอดเงินรับเข้า ยอดจ่ายให้นักศึกษา และเงินคงเหลือได้ทันที"
    },
    transactions: {
      title: "บันทึกรับ-จ่ายเงินทุน",
      subtitle: "ดูรายการทั้งหมด ค้นหาชื่อผู้ให้ทุน-นักศึกษา แก้ไข หรือพิมพ์บาร์โค้ด"
    },
    people: {
      title: "สรุปผู้ให้ทุน & ยอดแต่ละทุน",
      subtitle: "ตรวจสอบได้ว่าใครให้ทุนมากี่บาท และแต่ละทุนจ่ายออกไปเท่าไหร่ คงเหลือเท่าไหร่"
    },
    barcode: {
      title: "ยิงบาร์โค้ดตรวจเช็คข้อมูล",
      subtitle: "ยิงบาร์โค้ดใบสำคัญหรือรหัสทุนการศึกษาเพื่อดูข้อมูลและกดยืนยัน"
    },
    files: {
      title: "เก็บไฟล์เอกสารสำนักงาน",
      subtitle: "จัดเก็บไฟล์สลิปโอนเงิน ใบสำคัญ และรายชื่อนักศึกษา เปิดดูย้อนหลังได้"
    },
    report: {
      title: "ออกรายงานแยกแต่ละทุนการศึกษา",
      subtitle: "เลือกดูทีละทุนหรือทั้งหมด แล้วกดส่งออกเป็น Excel หรือ PDF ได้ทันที"
    },
    settings: {
      title: "ตั้งค่าและสำรองข้อมูล",
      subtitle: "แก้ไขชื่อสำนักงาน เพิ่มรายชื่อทุน บัญชี และบันทึกไฟล์งาน"
    }
  };

  function switchTab(tabName) {
    if (activeTab === "barcode" && tabName !== "barcode") {
      stopCameraScanner();
    }
    activeTab = tabName;
    el.navItems.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    Object.keys(el.tabs).forEach((key) => {
      el.tabs[key].classList.toggle("active", key === tabName);
    });
    el.pageTitle.textContent = tabMeta[tabName].title;
    el.pageSubtitle.textContent = tabMeta[tabName].subtitle;
    closeMobileSidebar();
    renderAll();
    if (tabName === "barcode") {
      setTimeout(() => el.barcodeCodeInput.focus(), 40);
    }
  }

  function closeMobileSidebar() {
    el.sidebar.classList.remove("open");
    el.sidebarOverlay.classList.add("hidden");
  }

  // ---------- Aggregation Helpers (Donors & Scholarship Funds) ----------
  function aggregatePeople(txs, fundMap) {
    const donorsMap = new Map();
    const fundMapAgg = new Map();

    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const fundObj = fundMap.get(tx.fundId);
      const fundName = fundObj?.name || "ไม่ระบุชื่อทุน";
      const fKey = tx.fundId || `NAME:${fundName}`;

      if (!fundMapAgg.has(fKey)) {
        fundMapAgg.set(fKey, {
          fundId: tx.fundId || "",
          name: fundName,
          totalIn: 0,
          totalOut: 0,
          inCount: 0,
          outCount: 0
        });
      }
      const fEntry = fundMapAgg.get(fKey);
      if (tx.type === "donor_in") {
        fEntry.totalIn += amt;
        fEntry.inCount += 1;
      } else {
        fEntry.totalOut += amt;
        fEntry.outCount += 1;
      }

      if (tx.type === "donor_in") {
        const key = (tx.donorName || "ไม่ระบุผู้ให้ทุน").trim();
        if (!donorsMap.has(key)) {
          donorsMap.set(key, {
            name: key,
            count: 0,
            total: 0,
            funds: new Set(),
            lastDate: tx.date
          });
        }
        const entry = donorsMap.get(key);
        entry.count += 1;
        entry.total += amt;
        entry.funds.add(fundName);
        if (tx.date > entry.lastDate) entry.lastDate = tx.date;
      }
    });

    const donors = Array.from(donorsMap.values()).sort((a, b) => b.total - a.total);
    const fundSummaries = Array.from(fundMapAgg.values())
      .map((f) => ({ ...f, balance: f.totalIn - f.totalOut }))
      .sort((a, b) => (b.totalIn + b.totalOut) - (a.totalIn + a.totalOut));
    return { donors, fundSummaries };
  }

  // ---------- Render Functions ----------
  function renderSidebar() {
    el.sidebarOfficeName.textContent = state.officeName || "ระบบบัญชีทุนการศึกษา";
    el.sidebarOrgSub.textContent = state.orgSub || "สำนักงานฝ่ายทุนการศึกษา";
    const balances = computeAccountBalances();
    el.sidebarAccountsList.innerHTML = state.accounts
      .map((acc) => {
        const bal = balances.get(acc.id) ?? 0;
        const negClass = bal < 0 ? "neg" : "";
        return `
          <div class="account-mini-item">
            <span class="account-mini-name">${escapeHtml(acc.name)}</span>
            <span class="account-mini-bal ${negClass}">${formatCurrency(bal)}</span>
          </div>
        `;
      })
      .join("");
  }

  function renderSampleBanner() {
    el.sampleBanner.classList.toggle("hidden", !state.isSampleData);
  }

  function renderDashboard() {
    const fundMap = getFundMap();
    const accMap = getAccountMap();
    const txs = getTransactionsInPeriod();

    let totalDonorIn = 0;
    let totalStudentOut = 0;
    let donorTxCount = 0;
    let studentTxCount = 0;

    const outByFund = new Map();

    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const fundName = fundMap.get(tx.fundId)?.name || "ไม่ระบุทุน";
      if (tx.type === "donor_in") {
        totalDonorIn += amt;
        donorTxCount += 1;
      } else {
        totalStudentOut += amt;
        studentTxCount += 1;
        outByFund.set(fundName, (outByFund.get(fundName) || 0) + amt);
      }
    });

    const { donors, fundSummaries } = aggregatePeople(txs, fundMap);
    const disbursedFundCount = fundSummaries.filter((f) => f.outCount > 0).length;

    const balances = computeAccountBalances();
    let totalOfficeBalance = 0;
    balances.forEach((v) => {
      totalOfficeBalance += v;
    });

    const periodNet = totalDonorIn - totalStudentOut;

    animateCurrency(el.kpiIncome, totalDonorIn);
    el.kpiDonorCount.textContent = `${donors.length} ราย (${donorTxCount} ครั้ง)`;
    el.kpiIncomeSub.textContent = `ช่วงเวลา: ${getPeriodRange().label}`;

    animateCurrency(el.kpiStudentOut, totalStudentOut);
    el.kpiStudentCount.textContent = `${disbursedFundCount} ทุน`;
    el.kpiStudentSub.textContent = `รวมการจ่ายทุน ${studentTxCount} ครั้ง`;

    animateCurrency(el.kpiTotalBalance, totalOfficeBalance);
    el.kpiTotalBalance.className = `kpi-value ${totalOfficeBalance >= 0 ? "text-income" : "text-expense"}`;
    el.kpiPeriodNetBadge.textContent = periodNet >= 0 ? "พร้อมจ่าย" : "ติดลบ";
    el.kpiPeriodNetBadge.className = `kpi-badge ${periodNet >= 0 ? "badge-green" : "badge-red"}`;
    el.kpiBalanceSub.textContent = `รับ-จ่ายสุทธิในช่วงนี้ ${formatCurrency(periodNet, true)}`;

    renderMonthlyChart();
    renderFundBreakdown(outByFund, totalStudentOut);
    renderRecentTransactions(txs, fundMap, accMap);
  }

  function renderMonthlyChart() {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
      months.push({
        ym,
        label: formatThaiMonthYear(d.getFullYear(), d.getMonth()),
        income: 0,
        expense: 0
      });
    }

    const monthMap = new Map(months.map((m) => [m.ym, m]));
    state.transactions.forEach((tx) => {
      const ym = (tx.date || "").slice(0, 7);
      const slot = monthMap.get(ym);
      if (!slot) return;
      const amt = Number(tx.amount) || 0;
      if (tx.type === "donor_in") slot.income += amt;
      else slot.expense += amt;
    });

    const maxVal = Math.max(1000, ...months.map((m) => Math.max(m.income, m.expense)));
    const width = 620;
    const height = 240;
    const padL = 64;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const groupW = plotW / months.length;
    const barW = Math.min(24, groupW * 0.28);

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = padT + plotH * (1 - ratio);
        const val = Math.round(maxVal * ratio);
        const label = val >= 1000 ? `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : String(val);
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" />
          <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${label}</text>
        `;
      })
      .join("");

    const bars = months
      .map((m, idx) => {
        const cx = padL + groupW * idx + groupW / 2;
        const incH = (m.income / maxVal) * plotH;
        const expH = (m.expense / maxVal) * plotH;
        const incY = padT + plotH - incH;
        const expY = padT + plotH - expH;
        const delay = idx * 65;
        return `
          <g>
            <rect class="chart-bar-rect" style="animation-delay:${delay}ms;" x="${cx - barW - 3}" y="${incY}" width="${barW}" height="${Math.max(incH, 1)}" rx="3.5" fill="url(#gradIncome)">
              <title>${escapeHtml(m.label)} - รับเงินทุน: ${formatCurrency(m.income)}</title>
            </rect>
            <rect class="chart-bar-rect" style="animation-delay:${delay + 45}ms;" x="${cx + 3}" y="${expY}" width="${barW}" height="${Math.max(expH, 1)}" rx="3.5" fill="url(#gradExpense)">
              <title>${escapeHtml(m.label)} - จ่ายทุน/ค่าใช้จ่าย: ${formatCurrency(m.expense)}</title>
            </rect>
            <text x="${cx}" y="${height - 10}" text-anchor="middle" font-size="11.5" fill="#667085">${escapeHtml(m.label)}</text>
          </g>
        `;
      })
      .join("");

    // AE Trim-Paths Income Trend Line
    const trendPts = months.map((m, idx) => {
      const cx = padL + groupW * idx + groupW / 2 - barW / 2 - 2;
      const y = padT + plotH - (m.income / maxVal) * plotH;
      return { cx, y, label: m.label, val: m.income };
    });
    const trendPathD = trendPts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.cx.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
    const trendDots = trendPts
      .map((p, idx) => `<circle class="chart-trim-dot" style="animation-delay:${420 + idx * 90}ms;" cx="${p.cx.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5"><title>แนวโน้มรับทุน ${escapeHtml(p.label)}: ${formatCurrency(p.val)}</title></circle>`)
      .join("");

    el.monthlyChartWrap.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="กราฟรับเงินทุนและจ่ายทุนรายเดือน">
        <defs>
          <linearGradient id="gradIncome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" />
            <stop offset="100%" stop-color="#047857" />
          </linearGradient>
          <linearGradient id="gradExpense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f43f5e" />
            <stop offset="100%" stop-color="#be123c" />
          </linearGradient>
        </defs>
        ${gridLines}
        <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#d0d5dd" />
        ${bars}
        <path class="chart-trim-line" d="${trendPathD}" />
        ${trendDots}
      </svg>
    `;
  }

  function renderFundBreakdown(outByFund, totalOut) {
    if (outByFund.size === 0 || totalOut <= 0) {
      el.fundBreakdownWrap.innerHTML = `<div class="empty-state">ยังไม่มีรายการจ่ายทุนในช่วงเวลาที่เลือก</div>`;
      return;
    }

    const sorted = Array.from(outByFund.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const colors = ["#1d4ed8", "#047857", "#b45309", "#4338ca", "#0369a1", "#475569"];

    el.fundBreakdownWrap.innerHTML = sorted
      .map(([name, amount], idx) => {
        const pct = (amount / totalOut) * 100;
        return `
          <div class="cat-bar-item">
            <div class="cat-bar-top">
              <span class="cat-bar-name">${escapeHtml(name)}</span>
              <span class="cat-bar-meta">${formatCurrency(amount)} (${pct.toFixed(1)}%)</span>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" data-target-width="${Math.min(pct, 100).toFixed(1)}%" style="width:0%; background:${colors[idx % colors.length]};"></div>
            </div>
          </div>
        `;
      })
      .join("");

    requestAnimationFrame(() => {
      el.fundBreakdownWrap.querySelectorAll(".cat-bar-fill[data-target-width]").forEach((bar) => {
        bar.style.width = bar.dataset.targetWidth;
      });
    });
  }

  function getTypeBadgeHtml(type) {
    if (type === "donor_in") return `<span class="pill pill-income"><span class="status-dot"></span>รับเงินทุน</span>`;
    return `<span class="pill pill-expense"><span class="status-dot"></span>จ่ายทุนการศึกษา</span>`;
  }

  function renderRecentTransactions(txs, fundMap, accMap) {
    const recent = [...txs]
      .sort((a, b) => b.date.localeCompare(a.date) || (b.docNo || "").localeCompare(a.docNo || ""))
      .slice(0, 8);

    if (recent.length === 0) {
      el.recentTxBody.innerHTML = `<tr><td colspan="7" class="empty-state">ยังไม่มีรายการ กด "+ รับเงินทุน" หรือ "- จ่ายทุนให้นักศึกษา" เพื่อเริ่มบันทึก</td></tr>`;
      return;
    }

    el.recentTxBody.innerHTML = recent
      .map((tx) => {
        const fund = fundMap.get(tx.fundId);
        const acc = accMap.get(tx.accountId);
        const isIn = tx.type === "donor_in";
        const amtClass = isIn ? "text-income" : "text-expense";
        const sub = getTxSecondaryDetail(tx);
        return `
          <tr>
            <td>${formatThaiDate(tx.date)}</td>
            <td><code>${escapeHtml(tx.docNo || "-")}</code></td>
            <td>${getTypeBadgeHtml(tx.type)}</td>
            <td>
              <div class="tx-title-main">${escapeHtml(getTxPrimaryPerson(tx))}</div>
              ${sub ? `<div class="tx-title-sub">${escapeHtml(sub)}</div>` : ""}
            </td>
            <td><span class="pill pill-cat">${escapeHtml(fund ? fund.name : "-")}</span></td>
            <td>${escapeHtml(acc ? acc.name : "-")}</td>
            <td class="text-right ${amtClass}">${formatCurrency(isIn ? tx.amount : -tx.amount, true)}</td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Ledger Tab ----------
  function populateFilterSelects() {
    const prevFund = el.filterFund.value || "all";
    const prevAcc = el.filterAccount.value || "all";

    el.filterFund.innerHTML = `<option value="all">ทุกกองทุน</option>` +
      state.funds.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join("");

    el.filterAccount.innerHTML = `<option value="all">ทุกบัญชี</option>` +
      state.accounts.map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join("");

    if (state.funds.some((f) => f.id === prevFund)) el.filterFund.value = prevFund;
    if (state.accounts.some((a) => a.id === prevAcc)) el.filterAccount.value = prevAcc;
  }

  function getFilteredLedgerTransactions() {
    const q = ledgerFilter.search.trim().toLowerCase();
    const fundMap = getFundMap();
    const txs = getTransactionsInPeriod().filter((tx) => {
      if (ledgerFilter.type !== "all" && tx.type !== ledgerFilter.type) return false;
      if (ledgerFilter.fundId !== "all" && tx.fundId !== ledgerFilter.fundId) return false;
      if (ledgerFilter.accountId !== "all" && tx.accountId !== ledgerFilter.accountId) return false;
      if (ledgerFilter.verified === "verified" && !tx.verifiedAt) return false;
      if (ledgerFilter.verified === "unverified" && tx.verifiedAt) return false;
      if (q) {
        const fname = fundMap.get(tx.fundId)?.name || "";
        const hay = [
          tx.docNo, fname, tx.donorName, tx.donorDetail,
          tx.disburseTitle, tx.disburseNote,
          tx.studentName, tx.studentId, tx.studentFaculty, tx.installment,
          tx.officeTitle, tx.officeVendor, tx.note
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    txs.sort((a, b) => {
      switch (ledgerFilter.sort) {
        case "date_asc":
          return a.date.localeCompare(b.date) || (a.docNo || "").localeCompare(b.docNo || "");
        case "amount_desc":
          return (b.amount || 0) - (a.amount || 0);
        case "amount_asc":
          return (a.amount || 0) - (b.amount || 0);
        case "date_desc":
        default:
          return b.date.localeCompare(a.date) || (b.docNo || "").localeCompare(a.docNo || "");
      }
    });

    return txs;
  }

  function renderLedger() {
    populateFilterSelects();
    const fundMap = getFundMap();
    const accMap = getAccountMap();
    const txs = getFilteredLedgerTransactions();

    let sumIn = 0;
    let sumStudent = 0;

    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === "donor_in") sumIn += amt;
      else sumStudent += amt;
    });

    const net = sumIn - sumStudent;
    el.filteredCount.textContent = String(txs.length);
    el.filteredIncome.textContent = formatCurrency(sumIn);
    el.filteredStudentOut.textContent = formatCurrency(sumStudent);
    el.filteredNet.textContent = formatCurrency(net);
    el.filteredNet.className = net >= 0 ? "text-income" : "text-expense";

    if (txs.length === 0) {
      el.ledgerTxBody.innerHTML = `<tr><td colspan="7" class="empty-state">ไม่พบรายการที่ตรงกับเงื่อนไข</td></tr>`;
      return;
    }

    el.ledgerTxBody.innerHTML = txs
      .map((tx) => {
        const fund = fundMap.get(tx.fundId);
        const acc = accMap.get(tx.accountId);
        const isIn = tx.type === "donor_in";
        const amtClass = isIn ? "text-income" : "text-expense";
        const sub = getTxSecondaryDetail(tx);
        const verifyPill = tx.verifiedAt
          ? `<span class="pill pill-income" title="เช็คเมื่อ ${escapeHtml(tx.verifiedAt)}"><span class="status-dot"></span>เช็คแล้ว</span>`
          : `<span class="pill pill-cat"><span class="status-dot"></span>รอเช็ค</span>`;
        const txFiles = getFilesForTx(tx.id);
        const attachBadge = txFiles.length
          ? `<div><button class="attach-link-btn" data-action="view_files" data-id="${escapeHtml(tx.id)}" type="button">${ICON_PAPERCLIP} ${txFiles.length} ไฟล์แนบ</button></div>`
          : "";

        return `
          <tr>
            <td>
              <div class="tx-title-main">${formatThaiDate(tx.date)}</div>
              <div class="tx-title-sub"><code>${escapeHtml(tx.docNo || "-")}</code></div>
            </td>
            <td>${getTypeBadgeHtml(tx.type)}</td>
            <td>
              <div class="tx-title-main">${escapeHtml(getTxPrimaryPerson(tx))}</div>
              ${sub ? `<div class="tx-title-sub">${escapeHtml(sub)}</div>` : ""}
              ${tx.note ? `<div class="tx-title-sub">หมายเหตุ: ${escapeHtml(tx.note)}</div>` : ""}
              ${attachBadge}
            </td>
            <td>
              <div class="tx-title-main">${escapeHtml(fund ? fund.name : "-")}</div>
              <div class="tx-title-sub">${escapeHtml(acc ? acc.name : "-")}</div>
            </td>
            <td>${verifyPill}</td>
            <td class="text-right ${amtClass}">${formatCurrency(isIn ? tx.amount : -tx.amount, true)}</td>
            <td class="text-center">
              <div class="row-actions">
                <button class="action-btn" data-action="barcode" data-id="${escapeHtml(tx.id)}">บาร์โค้ด</button>
                <button class="action-btn" data-action="edit" data-id="${escapeHtml(tx.id)}">แก้ไข</button>
                <button class="action-btn del" data-action="delete" data-id="${escapeHtml(tx.id)}">ลบ</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // ---------- Donors & Scholarship Balances Tab ----------
  function renderPeopleSummary() {
    const fundMap = getFundMap();
    const txs = getTransactionsInPeriod();
    const { donors, fundSummaries } = aggregatePeople(txs, fundMap);
    const q = peopleSearchQuery.trim().toLowerCase();

    const filteredDonors = q
      ? donors.filter((d) => d.name.toLowerCase().includes(q) || Array.from(d.funds).join(" ").toLowerCase().includes(q))
      : donors;

    const filteredFunds = q
      ? fundSummaries.filter((f) => f.name.toLowerCase().includes(q))
      : fundSummaries;

    const donorSum = filteredDonors.reduce((acc, d) => acc + d.total, 0);
    const totalDisbursed = filteredFunds.reduce((acc, f) => acc + f.totalOut, 0);

    el.donorsSummarySub.textContent = `พบ ${filteredDonors.length} ราย (${getPeriodRange().label})`;
    el.donorsTotalBadge.textContent = formatCurrency(donorSum);

    if (filteredDonors.length === 0) {
      el.donorsSummaryBody.innerHTML = `<tr><td colspan="5" class="empty-state">ไม่พบข้อมูลผู้ให้ทุน</td></tr>`;
    } else {
      el.donorsSummaryBody.innerHTML = filteredDonors
        .map((d) => `
          <tr>
            <td><strong>${escapeHtml(d.name)}</strong></td>
            <td class="text-center">${d.count}</td>
            <td>${escapeHtml(Array.from(d.funds).join(", "))}</td>
            <td>${formatThaiDate(d.lastDate)}</td>
            <td class="text-right text-income">${formatCurrency(d.total)}</td>
          </tr>
        `)
        .join("");
    }

    el.studentsSummarySub.textContent = `พบ ${filteredFunds.length} ทุน (${getPeriodRange().label})`;
    el.studentsTotalBadge.textContent = `จ่ายแล้ว ${formatCurrency(totalDisbursed)}`;

    if (filteredFunds.length === 0) {
      el.studentsSummaryBody.innerHTML = `<tr><td colspan="5" class="empty-state">ยังไม่มีข้อมูลทุนการศึกษาในช่วงเวลานี้</td></tr>`;
    } else {
      el.studentsSummaryBody.innerHTML = filteredFunds
        .map((f) => {
          const balClass = f.balance >= 0 ? "text-income" : "text-expense";
          return `
            <tr>
              <td>
                <div class="tx-title-main">${escapeHtml(f.name)}</div>
                <div class="tx-title-sub">รับ ${f.inCount} ครั้ง • จ่าย ${f.outCount} ครั้ง</div>
              </td>
              <td class="text-right text-income">${formatCurrency(f.totalIn)}</td>
              <td class="text-right text-expense">${formatCurrency(f.totalOut)}</td>
              <td class="text-right ${balClass}">${formatCurrency(f.balance)}</td>
              <td class="text-center">
                <button class="action-btn" data-fund-barcode="${escapeHtml(f.fundId || f.name)}" data-fund-name="${escapeHtml(f.name)}" data-fund-in="${f.totalIn}" data-fund-out="${f.totalOut}" data-fund-bal="${f.balance}">บาร์โค้ด</button>
              </td>
            </tr>
          `;
        })
        .join("");
    }
  }

  // ---------- Per-Scholarship Report Tab ----------
  function populateReportFundSelect() {
    const prev = el.reportFundSelect.value || "all";
    el.reportFundSelect.innerHTML = `<option value="all">ทุกทุนการศึกษา (แยกแสดงทีละทุน)</option>` +
      state.funds.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join("");
    if (prev === "all" || state.funds.some((f) => f.id === prev)) {
      el.reportFundSelect.value = prev;
    }
  }

  function getSelectedReportData() {
    const txs = getTransactionsInPeriod();
    const selectedId = el.reportFundSelect.value || "all";
    const targetFunds = selectedId === "all"
      ? state.funds
      : state.funds.filter((f) => f.id === selectedId);

    return targetFunds.map((fund) => {
      const fTxs = txs
        .filter((tx) => tx.fundId === fund.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      const inTxs = fTxs.filter((tx) => tx.type === "donor_in");
      const outTxs = fTxs.filter((tx) => tx.type !== "donor_in");
      const totalIn = inTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const totalOut = outTxs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const balance = totalIn - totalOut;
      return { fund, fTxs, inTxs, outTxs, totalIn, totalOut, balance };
    });
  }

  function renderReport() {
    populateReportFundSelect();
    const period = getPeriodRange();
    const selectedId = el.reportFundSelect.value || "all";
    const selectedFund = state.funds.find((f) => f.id === selectedId);

    el.reportOfficeName.textContent = state.officeName || "ระบบบัญชีทุนการศึกษา";
    el.reportOrgSub.textContent = state.orgSub || "";
    el.reportMainTitle.textContent = selectedId === "all"
      ? "รายงานบัญชีแยกตามรายการทุนการศึกษา (ทุกทุน)"
      : `รายงานบัญชีทุนการศึกษา: ${selectedFund ? selectedFund.name : ""}`;
    el.reportPeriodLabel.textContent = `ช่วงเวลา: ${period.label} | พิมพ์เมื่อ: ${nowStampThai()}`;

    const sections = getSelectedReportData();
    const visibleSections = selectedId === "all"
      ? sections.filter((s) => s.fTxs.length > 0)
      : sections;

    if (visibleSections.length === 0) {
      el.reportBody.innerHTML = `<div class="empty-state">ยังไม่มีรายการรับ-จ่ายสำหรับทุนที่เลือกในช่วงเวลานี้</div>`;
      return;
    }

    let grandIn = 0;
    let grandOut = 0;

    const blocksHtml = visibleSections.map((sec) => {
      grandIn += sec.totalIn;
      grandOut += sec.totalOut;

      const inRowsHtml = sec.inTxs.length
        ? sec.inTxs.map((tx, idx) => `
            <tr>
              <td class="text-center">${idx + 1}</td>
              <td>${formatThaiDate(tx.date)}</td>
              <td><code>${escapeHtml(tx.docNo || "-")}</code></td>
              <td>${escapeHtml(tx.donorName || "-")}</td>
              <td>${escapeHtml(tx.donorDetail || tx.note || "-")}</td>
              <td class="text-right text-income">${formatCurrency(tx.amount)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="6" class="text-center muted-text">ยังไม่มีรายการรับเงินทุน</td></tr>`;

      const outRowsHtml = sec.outTxs.length
        ? sec.outTxs.map((tx, idx) => {
            const person = getTxPrimaryPerson(tx);
            const detail = getTxSecondaryDetail(tx) || tx.note || "-";
            const statusTxt = tx.verifiedAt ? "เช็คแล้ว" : "รอเช็ค";
            return `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td>${formatThaiDate(tx.date)}</td>
                <td><code>${escapeHtml(tx.docNo || "-")}</code></td>
                <td>${escapeHtml(person)}</td>
                <td>${escapeHtml(detail)}</td>
                <td class="text-center">${statusTxt}</td>
                <td class="text-right text-expense">${formatCurrency(tx.amount)}</td>
              </tr>
            `;
          }).join("")
        : `<tr><td colspan="7" class="text-center muted-text">ยังไม่มีรายการจ่ายทุนหรือค่าใช้จ่าย</td></tr>`;

      return `
        <article class="fund-report-block">
          <div class="fund-report-head">
            <h3 class="fund-report-title">${escapeHtml(sec.fund.name)}</h3>
            <span class="pill pill-cat">ทั้งหมด ${sec.fTxs.length} รายการ</span>
          </div>

          <div class="fund-report-kpis">
            <div class="fund-report-kpi">
              <div class="fund-report-kpi-lbl">รับเงินทุนเข้า (${sec.inTxs.length} รายการ)</div>
              <div class="fund-report-kpi-val text-income">${formatCurrency(sec.totalIn)}</div>
            </div>
            <div class="fund-report-kpi">
              <div class="fund-report-kpi-lbl">จ่ายทุน / ค่าใช้จ่าย (${sec.outTxs.length} รายการ)</div>
              <div class="fund-report-kpi-val text-expense">${formatCurrency(sec.totalOut)}</div>
            </div>
            <div class="fund-report-kpi">
              <div class="fund-report-kpi-lbl">ยอดเงินคงเหลือของทุนนี้</div>
              <div class="fund-report-kpi-val ${sec.balance >= 0 ? "text-income" : "text-expense"}">${formatCurrency(sec.balance)}</div>
            </div>
          </div>

          <div class="fund-subtable-title">1. รายการรับเงินทุน (ผู้ให้ทุน)</div>
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="text-center" style="width:40px;">#</th>
                  <th style="width:110px;">วันที่</th>
                  <th style="width:130px;">เลขที่เอกสาร</th>
                  <th>ชื่อผู้ให้ทุน / องค์กร</th>
                  <th>รายละเอียด</th>
                  <th class="text-right" style="width:120px;">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>${inRowsHtml}</tbody>
            </table>
          </div>

          <div class="fund-subtable-title">2. รายการจ่ายทุนออก / ค่าดำเนินการ</div>
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="text-center" style="width:40px;">#</th>
                  <th style="width:110px;">วันที่</th>
                  <th style="width:130px;">เลขที่เอกสาร</th>
                  <th>รายละเอียดการจ่ายทุน</th>
                  <th>จำนวนผู้รับ / หมายเหตุ</th>
                  <th class="text-center" style="width:80px;">สถานะ</th>
                  <th class="text-right" style="width:120px;">จำนวนเงิน</th>
                </tr>
              </thead>
              <tbody>${outRowsHtml}</tbody>
            </table>
          </div>
        </article>
      `;
    }).join("");

    const grandBal = grandIn - grandOut;
    const summaryFooter = selectedId === "all" && visibleSections.length > 1
      ? `
        <div class="pnl-row grand-total">
          <span>สรุปรวมทุกทุน (${visibleSections.length} ทุน): รับ ${formatCurrency(grandIn)} | จ่าย ${formatCurrency(grandOut)} | คงเหลือสุทธิ</span>
          <span class="pnl-amount ${grandBal >= 0 ? "text-income" : "text-expense"}">${formatCurrency(grandBal)}</span>
        </div>
      `
      : "";

    el.reportBody.innerHTML = blocksHtml + summaryFooter + buildPdfSignaturesHtml();
  }

  // ---------- Settings Tab ----------
  function renderSettings() {
    el.settingOfficeName.value = state.officeName || "";
    el.settingOrgSub.value = state.orgSub || "";

    el.fundsManageList.innerHTML = state.funds.length
      ? state.funds
          .map((fund) => `
            <div class="manage-item">
              <div class="manage-item-left">
                <span>${escapeHtml(fund.name)}</span>
              </div>
              <button class="action-btn del" data-del-fund="${escapeHtml(fund.id)}" type="button">ลบ</button>
            </div>
          `)
          .join("")
      : `<div class="empty-state" style="padding:16px;">ยังไม่มีรายชื่อทุน (พิมพ์เพิ่มด้านบน หรือพิมพ์ชื่อทุนตอนบันทึกรับ-จ่ายได้ทันที)</div>`;

    const balances = computeAccountBalances();
    el.accountsManageList.innerHTML = state.accounts
      .map((acc) => {
        const bal = balances.get(acc.id) ?? 0;
        return `
          <div class="manage-item">
            <div class="manage-item-left">
              <strong>${escapeHtml(acc.name)}</strong>
              <span class="tx-title-sub">(ยอดยกมา ${formatCurrency(acc.openingBalance)} | คงเหลือ ${formatCurrency(bal)})</span>
            </div>
            <button class="action-btn del" data-del-acc="${escapeHtml(acc.id)}" type="button">ลบ</button>
          </div>
        `;
      })
      .join("");
  }

  function renderAll() {
    renderSidebar();
    renderSampleBanner();
    if (activeTab === "dashboard") renderDashboard();
    else if (activeTab === "transactions") renderLedger();
    else if (activeTab === "people") renderPeopleSummary();
    else if (activeTab === "barcode") renderBarcodeTab();
    else if (activeTab === "files") renderFilesTab();
    else if (activeTab === "report") renderReport();
    else if (activeTab === "settings") renderSettings();
  }

  // ---------- Files & Attachments Logic ----------
  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getFilesForTx(txId) {
    if (!txId) return [];
    return filesCache.filter((f) => f.txId === txId);
  }

  async function refreshFilesCache() {
    if (window.SupabaseSync && window.SupabaseSync.isConnected()) return;
    if (!window.FilesDB) return;
    try {
      filesCache = await window.FilesDB.listAllFiles();
      if (!(window.SupabaseSync && window.SupabaseSync.isConnected())) {
        renderAll();
      }
    } catch (err) {
      console.warn("FilesDB unavailable:", err);
    }
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "download";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function resolveFileRecordWithBlob(fileId) {
    let record = filesCache.find((f) => f.id === fileId) || null;
    if (record && record.blob) return record;
    if (record && !record.blob && window.SupabaseSync && window.SupabaseSync.isConnected()) {
      try {
        record.blob = await window.SupabaseSync.fetchFileBlob(record.id, record.mimeType);
        return record;
      } catch (err) {
        console.warn("Fetch cloud file blob failed:", err);
      }
    }
    if (window.FilesDB) {
      const localRec = await window.FilesDB.getFile(fileId);
      if (localRec && localRec.blob) return localRec;
    }
    return record;
  }

  async function openFilePreviewById(fileId) {
    const record = await resolveFileRecordWithBlob(fileId);
    if (!record || !record.blob) {
      showToast("ไม่พบไฟล์ในคลังหรือโหลดไฟล์ไม่สำเร็จ", "error");
      return;
    }
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = "";
    }
    currentPreviewRecord = record;
    el.filePreviewTitle.textContent = record.name;

    const mime = (record.mimeType || "").toLowerCase();
    previewObjectUrl = URL.createObjectURL(record.blob);

    if (mime.startsWith("image/")) {
      el.filePreviewBody.innerHTML = `<img class="preview-media-img" src="${previewObjectUrl}" alt="${escapeHtml(record.name)}" />`;
    } else if (mime === "application/pdf" || record.name.toLowerCase().endsWith(".pdf")) {
      el.filePreviewBody.innerHTML = `<iframe class="preview-iframe" src="${previewObjectUrl}" title="${escapeHtml(record.name)}"></iframe>`;
    } else {
      el.filePreviewBody.innerHTML = `
        <div class="empty-state">
          <div style="margin-bottom:8px; color:var(--text-muted);">${ICON_FILE}</div>
          <div><strong>${escapeHtml(record.name)}</strong> (${formatBytes(record.size)})</div>
          <div class="muted-text" style="margin-top:6px;">ไฟล์ประเภทนี้ไม่สามารถแสดงตัวอย่างในหน้าต่างได้ กดปุ่ม "ดาวน์โหลดไฟล์นี้" เพื่อเปิดด้วยโปรแกรมในเครื่อง</div>
        </div>
      `;
    }

    el.filePreviewModal.classList.remove("hidden");
  }

  function closeFilePreviewModal() {
    el.filePreviewModal.classList.add("hidden");
    el.filePreviewBody.innerHTML = "";
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = "";
    }
    currentPreviewRecord = null;
  }

  function renderTxAttachedFilesList(txId) {
    const existing = getFilesForTx(txId).filter((f) => !pendingDeleteFileIds.has(f.id));
    const items = [
      ...existing.map((f) => ({ kind: "saved", id: f.id, name: f.name, size: f.size })),
      ...pendingTxFiles.map((f, idx) => ({ kind: "pending", idx, name: f.name, size: f.size }))
    ];

    if (items.length === 0) {
      el.txAttachedFilesList.innerHTML = "";
      return;
    }

    el.txAttachedFilesList.innerHTML = items.map((item) => `
      <div class="attached-file-row">
        <span class="attached-file-name">${ICON_PAPERCLIP} ${escapeHtml(item.name)} (${formatBytes(item.size)}) ${item.kind === "pending" ? "<em>(รอการบันทึก)</em>" : ""}</span>
        <div class="row-actions">
          ${item.kind === "saved" ? `<button class="action-btn" data-tx-file-view="${escapeHtml(item.id)}" type="button">ดู</button>` : ""}
          <button class="action-btn del" data-tx-file-remove="${item.kind === "saved" ? escapeHtml(item.id) : `pending:${item.idx}`}" type="button">ลบ</button>
        </div>
      </div>
    `).join("");
  }

  function renderFilesTab() {
    const totalBytes = filesCache.reduce((s, f) => s + (Number(f.size) || 0), 0);
    el.filesTotalBadge.textContent = `${filesCache.length} ไฟล์ (${formatBytes(totalBytes)})`;

    const q = (el.filesSearchInput.value || "").trim().toLowerCase();
    const catFilter = el.filesFilterCategory.value || "all";
    const txMap = new Map(state.transactions.map((t) => [t.id, t]));

    const filtered = filesCache
      .filter((f) => {
        if (catFilter === "tx_linked" && !f.txId) return false;
        else if (catFilter !== "all" && catFilter !== "tx_linked" && f.category !== catFilter) return false;
        if (q) {
          const linkedTx = f.txId ? txMap.get(f.txId) : null;
          const hay = `${f.name || ""} ${f.note || ""} ${linkedTx ? `${linkedTx.docNo || ""} ${getTxPrimaryPerson(linkedTx)}` : ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.createdAt || b.uploadedAt || "").localeCompare(a.createdAt || a.uploadedAt || ""));

    if (filtered.length === 0) {
      el.workFilesBody.innerHTML = `<tr><td colspan="6" class="empty-state">ยังไม่มีไฟล์งานที่ตรงกับเงื่อนไข</td></tr>`;
      return;
    }

    const catLabels = {
      slip: "สลิปโอนเงิน / ใบเสร็จ",
      student_list: "รายชื่อ / เอกสารนักศึกษา",
      project: "ประกาศ / เอกสารโครงการ",
      other: "ไฟล์งานสำนักงาน / อื่นๆ"
    };

    el.workFilesBody.innerHTML = filtered.map((f) => {
      const linkedTx = f.txId ? txMap.get(f.txId) : null;
      const linkedText = linkedTx
        ? `<code>${escapeHtml(linkedTx.docNo || linkedTx.id)}</code> (${escapeHtml(getTxPrimaryPerson(linkedTx))})`
        : `<span class="tx-title-sub">ไฟล์คลังทั่วไป</span>`;
      return `
        <tr>
          <td>
            <div class="tx-title-main" style="display:flex; align-items:center; gap:6px;">${ICON_FILE} <span>${escapeHtml(f.name)}</span></div>
            ${f.note ? `<div class="tx-title-sub">${escapeHtml(f.note)}</div>` : ""}
          </td>
          <td><span class="pill pill-cat">${escapeHtml(catLabels[f.category] || "เอกสาร")}</span></td>
          <td>${linkedText}</td>
          <td>${formatBytes(f.size)}</td>
          <td>${escapeHtml(f.uploadedAt || "-")}</td>
          <td class="text-center">
            <div class="row-actions">
              <button class="action-btn" data-file-view="${escapeHtml(f.id)}" type="button">เปิดดู</button>
              <button class="action-btn" data-file-dl="${escapeHtml(f.id)}" type="button">ดาวน์โหลด</button>
              <button class="action-btn del" data-file-del="${escapeHtml(f.id)}" type="button">ลบ</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  // ---------- Barcode Slip & Scanner Logic ----------
  function nowStampThai() {
    const d = new Date();
    return `${formatThaiDate(toISODate(d))} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  let currentBarcodeCode = "";
  let currentBarcodeSlipData = null;

  function openBarcodeSlipModal({ kind, tx = null, fund = null }) {
    el.barcodeSlipOffice.textContent = state.officeName || "ระบบบัญชีทุนการศึกษา";
    const fundMap = getFundMap();
    const accMap = getAccountMap();

    let payload = "";
    if (kind === "tx" && tx) {
      payload = tx.docNo && /^[\x20-\x7E]+$/.test(tx.docNo) ? tx.docNo : tx.id;
      const badgeMap = {
        donor_in: "บาร์โค้ดใบสำคัญรับเงินทุน (สำหรับผู้ให้ทุน)",
        student_out: "บาร์โค้ดใบสำคัญจ่ายทุนการศึกษา"
      };
      el.barcodeModalTitle.textContent = "บาร์โค้ดใบสำคัญรับ-จ่าย (Code 128)";
      el.barcodeSlipBadge.textContent = badgeMap[tx.type] || "ใบสำคัญ";

      const fundName = fundMap.get(tx.fundId)?.name || "-";
      const accName = accMap.get(tx.accountId)?.name || "-";
      const statusText = tx.verifiedAt ? `เช็คแล้ว (${tx.verifiedAt})` : "รอเช็ค / ยังไม่ยืนยัน";
      el.barcodeSlipDetails.innerHTML = `
        <div><strong>วันที่:</strong> ${formatThaiDate(tx.date)}</div>
        <div><strong>${tx.type === "donor_in" ? "ผู้ให้ทุน" : "รายละเอียด"}:</strong> ${escapeHtml(getTxPrimaryPerson(tx))}</div>
        ${getTxSecondaryDetail(tx) ? `<div><strong>ข้อมูลเพิ่มเติม:</strong> ${escapeHtml(getTxSecondaryDetail(tx))}</div>` : ""}
        <div><strong>ชื่อทุน:</strong> ${escapeHtml(fundName)} (${escapeHtml(accName)})</div>
        <div><strong>จำนวนเงิน:</strong> ${formatCurrency(tx.amount)}</div>
        <div><strong>สถานะเช็คบาร์โค้ด:</strong> ${escapeHtml(statusText)}</div>
      `;
    } else if (kind === "fund" && fund) {
      payload = /^[\x20-\x7E]+$/.test(fund.code) ? `FUND:${fund.code}` : `FUND:${uid("f")}`;
      el.barcodeModalTitle.textContent = "บาร์โค้ดประจำทุนการศึกษา";
      el.barcodeSlipBadge.textContent = "บาร์โค้ดตรวจเช็คยอดทุนการศึกษา";
      el.barcodeSlipDetails.innerHTML = `
        <div><strong>ชื่อทุนการศึกษา:</strong> ${escapeHtml(fund.name)}</div>
        <div><strong>ยอดรับเข้า:</strong> ${formatCurrency(fund.totalIn)}</div>
        <div><strong>ยอดจ่ายออก:</strong> ${formatCurrency(fund.totalOut)}</div>
        <div><strong>ยอดคงเหลือ:</strong> ${formatCurrency(fund.balance)}</div>
      `;
    }

    currentBarcodeCode = payload;
    currentBarcodeSlipData = { kind, tx, fund, payload };
    try {
      if (window.SimpleBarcode && payload) {
        window.SimpleBarcode.drawToCanvas(el.barcodeSlipCanvas, payload, {
          barHeight: 78,
          moduleWidth: payload.length > 18 ? 1.6 : 2.1,
          showText: true
        });
      }
    } catch (err) {
      showToast("รหัสนี้มีอักขระภาษาไทยซึ่งไม่รองรับใน Code 128 แนะนำให้ใช้เลขที่เอกสาร", "error");
    }

    el.barcodeModal.classList.remove("hidden");
  }

  function closeBarcodeSlipModal() {
    el.barcodeModal.classList.add("hidden");
  }

  function normalizeBarcodeQuery(raw) {
    let q = String(raw || "").trim();
    if (q.toUpperCase().startsWith("SCHOLAR:")) q = q.slice(8).trim();
    return q;
  }

  function lookupBarcodePayload(rawInput, recordHistory = true) {
    const cleaned = normalizeBarcodeQuery(rawInput);
    if (!cleaned) {
      showToast("กรุณากรอกหรือยิงรหัสบาร์โค้ดก่อนตรวจเช็ค", "error");
      return;
    }

    lastBarcodeLookupQuery = cleaned;
    el.barcodeCodeInput.value = cleaned;

    const fundMap = getFundMap();
    const accMap = getAccountMap();
    const upper = cleaned.toUpperCase();

    const fundPrefix = upper.startsWith("FUND:") ? cleaned.slice(5).trim() : "";
    const stuQuery = upper.startsWith("STU:") ? cleaned.slice(4).trim() : "";
    const checkKey = fundPrefix || stuQuery || cleaned;

    let matchedTx = null;
    if (!stuQuery && !fundPrefix) {
      matchedTx = state.transactions.find(
        (tx) => (tx.docNo && tx.docNo.toUpperCase() === upper) || tx.id === cleaned
      );
    }

    const timeStr = `${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}:${pad2(new Date().getSeconds())}`;

    if (matchedTx) {
      const fundName = fundMap.get(matchedTx.fundId)?.name || "-";
      const accName = accMap.get(matchedTx.accountId)?.name || "-";
      const isVerified = Boolean(matchedTx.verifiedAt);
      const txFiles = getFilesForTx(matchedTx.id);
      const filesLine = txFiles.length
        ? `<div class="barcode-result-k">ไฟล์หลักฐาน:</div><div class="barcode-result-v">${txFiles.map((f) => `<button class="attach-link-btn" data-barcode-open-file="${escapeHtml(f.id)}" type="button">${ICON_PAPERCLIP} ${escapeHtml(f.name)}</button>`).join(" ")}</div>`
        : "";

      const fTxs = state.transactions.filter((t) => t.fundId === matchedTx.fundId);
      const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const fundSummaryLine = `
        <div class="barcode-result-k">สรุปยอดทุนนี้:</div>
        <div class="barcode-result-v">รับ ${formatCurrency(fIn)} | จ่าย ${formatCurrency(fOut)} | คงเหลือ <strong>${formatCurrency(fIn - fOut)}</strong></div>
      `;

      el.barcodeResultContainer.innerHTML = `
        <div class="barcode-result-card found">
          <div class="barcode-result-head">
            <div>
              ${getTypeBadgeHtml(matchedTx.type)}
              <strong style="margin-left:6px;">พบข้อมูลเอกสารในระบบถูกต้อง</strong>
            </div>
            <span class="pill ${isVerified ? "pill-income" : "pill-cogs"}">
              <span class="status-dot"></span>
              ${isVerified ? `เช็คแล้ว (${escapeHtml(matchedTx.verifiedAt)})` : "รอเช็ค / ยังไม่ยืนยัน"}
            </span>
          </div>

          <div class="barcode-result-kv">
            <div class="barcode-result-k">เลขที่เอกสาร:</div>
            <div class="barcode-result-v"><code>${escapeHtml(matchedTx.docNo || matchedTx.id)}</code></div>
            <div class="barcode-result-k">วันที่:</div>
            <div class="barcode-result-v">${formatThaiDate(matchedTx.date)}</div>
            <div class="barcode-result-k">${matchedTx.type === "donor_in" ? "ผู้ให้ทุน:" : "รายละเอียด:"}</div>
            <div class="barcode-result-v">${escapeHtml(getTxPrimaryPerson(matchedTx))}</div>
            ${getTxSecondaryDetail(matchedTx) ? `<div class="barcode-result-k">เพิ่มเติม:</div><div class="barcode-result-v">${escapeHtml(getTxSecondaryDetail(matchedTx))}</div>` : ""}
            <div class="barcode-result-k">ชื่อทุน / บัญชี:</div>
            <div class="barcode-result-v">${escapeHtml(fundName)} • ${escapeHtml(accName)}</div>
            <div class="barcode-result-k">จำนวนเงิน:</div>
            <div class="barcode-result-v ${matchedTx.type === "donor_in" ? "text-income" : "text-expense"}">${formatCurrency(matchedTx.amount)}</div>
            ${fundSummaryLine}
            ${filesLine}
            ${matchedTx.note ? `<div class="barcode-result-k">หมายเหตุ:</div><div class="barcode-result-v">${escapeHtml(matchedTx.note)}</div>` : ""}
          </div>

          <div class="btn-row">
            ${isVerified
              ? `<button class="btn btn-outline btn-sm" data-barcode-unverify="${escapeHtml(matchedTx.id)}" type="button">ยกเลิกสถานะเช็ค</button>`
              : `<button class="btn btn-income btn-sm" data-barcode-verify="${escapeHtml(matchedTx.id)}" type="button">ยืนยันเช็ค / รับเงินเรียบร้อย</button>`
            }
            <button class="btn btn-outline btn-sm" data-barcode-show-slip="${escapeHtml(matchedTx.id)}" type="button">ดู / พิมพ์ใบบาร์โค้ด</button>
            <button class="btn btn-dark btn-sm" data-barcode-pdf-tx="${escapeHtml(matchedTx.id)}" type="button">ส่งออกผลเช็ค PDF</button>
          </div>
        </div>
      `;

      if (recordHistory) {
        barcodeScanHistory.unshift({
          time: timeStr,
          code: cleaned,
          status: "พบใบสำคัญ",
          person: getTxPrimaryPerson(matchedTx),
          amount: matchedTx.amount
        });
        barcodeScanHistory = barcodeScanHistory.slice(0, 10);
        renderBarcodeHistory();
      }
      return;
    }

    // 2. Check by Fund ID or Fund Name
    const matchedFund = state.funds.find(
      (f) => f.id === checkKey || f.name.toLowerCase() === checkKey.toLowerCase()
    );
    if (matchedFund) {
      const fTxs = state.transactions
        .filter((tx) => tx.fundId === matchedFund.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const rowsHtml = fTxs.length
        ? fTxs.map((tx) => `
            <tr>
              <td>${formatThaiDate(tx.date)}</td>
              <td><code>${escapeHtml(tx.docNo || "-")}</code></td>
              <td>${getTypeBadgeHtml(tx.type)}</td>
              <td>${escapeHtml(getTxPrimaryPerson(tx))}</td>
              <td class="text-right ${tx.type === "donor_in" ? "text-income" : "text-expense"}">${formatCurrency(tx.type === "donor_in" ? tx.amount : -tx.amount, true)}</td>
            </tr>
          `).join("")
        : `<tr><td colspan="5" class="text-center">ยังไม่มีรายการในทุนนี้</td></tr>`;

      el.barcodeResultContainer.innerHTML = `
        <div class="barcode-result-card found">
          <div class="barcode-result-head">
            <div>
              <span class="pill pill-income">ข้อมูลทุนการศึกษา</span>
              <strong style="margin-left:6px;">${escapeHtml(matchedFund.name)}</strong>
            </div>
            <span class="kpi-badge badge-blue">คงเหลือ ${formatCurrency(fIn - fOut)}</span>
          </div>
          <div class="barcode-result-kv">
            <div class="barcode-result-k">ยอดรับเข้า:</div>
            <div class="barcode-result-v text-income">${formatCurrency(fIn)}</div>
            <div class="barcode-result-k">ยอดจ่ายออก:</div>
            <div class="barcode-result-v text-expense">${formatCurrency(fOut)}</div>
            <div class="barcode-result-k">คงเหลือสุทธิ:</div>
            <div class="barcode-result-v">${formatCurrency(fIn - fOut)}</div>
          </div>
          <div class="table-responsive" style="background:#fff; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:12px;">
            <table class="data-table">
              <thead>
                <tr><th>วันที่</th><th>เลขที่</th><th>ประเภท</th><th>ผู้ให้ทุน / รายละเอียด</th><th class="text-right">จำนวนเงิน</th></tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div class="btn-row">
            <button class="btn btn-outline btn-sm" data-barcode-fund-slip="${escapeHtml(matchedFund.id)}" type="button">ดู / พิมพ์ใบบาร์โค้ดทุน</button>
            <button class="btn btn-dark btn-sm" data-barcode-pdf-fund="${escapeHtml(matchedFund.id)}" type="button">ส่งออกผลเช็คทุนนี้ PDF</button>
          </div>
        </div>
      `;

      if (recordHistory) {
        barcodeScanHistory.unshift({
          time: timeStr,
          code: cleaned,
          status: `ข้อมูลทุน (${fTxs.length} รายการ)`,
          person: matchedFund.name,
          amount: fIn - fOut
        });
        barcodeScanHistory = barcodeScanHistory.slice(0, 10);
        renderBarcodeHistory();
      }
      return;
    }

    el.barcodeResultContainer.innerHTML = `
      <div class="barcode-result-card not-found">
        <div class="barcode-result-head">
          <strong>ไม่พบข้อมูลรหัส "${escapeHtml(cleaned)}" ในระบบ</strong>
        </div>
        <p class="muted-text">
          กรุณาตรวจสอบเลขที่เอกสาร หรือชื่อทุนการศึกษาอีกครั้ง
        </p>
      </div>
    `;

    if (recordHistory) {
      barcodeScanHistory.unshift({
        time: timeStr,
        code: cleaned,
        status: "ไม่พบข้อมูล",
        person: "-",
        amount: 0
      });
      barcodeScanHistory = barcodeScanHistory.slice(0, 10);
      renderBarcodeHistory();
    }
  }

  function renderBarcodeHistory() {
    if (barcodeScanHistory.length === 0) {
      el.barcodeHistoryBody.innerHTML = `<tr><td colspan="5" class="empty-state">ยังไม่มีประวัติการสแกนบาร์โค้ด</td></tr>`;
      return;
    }
    el.barcodeHistoryBody.innerHTML = barcodeScanHistory
      .map((item) => `
        <tr>
          <td>${escapeHtml(item.time)}</td>
          <td><code>${escapeHtml(item.code)}</code></td>
          <td>${escapeHtml(item.status)}</td>
          <td>${escapeHtml(item.person)}</td>
          <td class="text-right">${item.amount > 0 ? formatCurrency(item.amount) : "-"}</td>
        </tr>
      `)
      .join("");
  }

  function renderBarcodeTab() {
    renderBarcodeHistory();
  }

  function setBarcodeCameraStatus(msg, isError = false) {
    if (!msg) {
      el.barcodeCameraStatus.classList.add("hidden");
      return;
    }
    el.barcodeCameraStatus.textContent = msg;
    el.barcodeCameraStatus.className = `barcode-status-note ${isError ? "error" : ""}`;
  }

  function stopCameraScanner() {
    if (cameraScanTimer) {
      clearInterval(cameraScanTimer);
      cameraScanTimer = null;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    el.barcodeVideo.srcObject = null;
    el.barcodeVideoWrap.classList.add("hidden");
    el.btnStopCamera.classList.add("hidden");
    el.btnStartCamera.classList.remove("hidden");
  }

  const BARCODE_FORMATS = ["code_128", "code_39", "ean_13", "ean_8", "codabar", "itf"];

  async function startCameraScanner() {
    if (!("BarcodeDetector" in window)) {
      setBarcodeCameraStatus("เบราว์เซอร์นี้ไม่รองรับการอ่านบาร์โค้ดผ่านกล้องอัตโนมัติ (แนะนำ Chrome/Edge เวอร์ชันล่าสุด หรือใช้เครื่องยิงบาร์โค้ด USB / พิมพ์รหัสด้านบนแทน)", true);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setBarcodeCameraStatus("ไม่สามารถเข้าถึงกล้องได้ในโหมดนี้ กรุณาใช้เครื่องยิงบาร์โค้ด USB หรืออัปโหลดรูปภาพบาร์โค้ดแทน", true);
      return;
    }

    try {
      setBarcodeCameraStatus("กำลังเปิดกล้อง...");
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      el.barcodeVideo.srcObject = cameraStream;
      el.barcodeVideoWrap.classList.remove("hidden");
      el.btnStartCamera.classList.add("hidden");
      el.btnStopCamera.classList.remove("hidden");
      setBarcodeCameraStatus("นำแถบบาร์โค้ดมาวางในกรอบแนวนอนเพื่อตรวจเช็คอัตโนมัติ");

      const detector = new window.BarcodeDetector({ formats: BARCODE_FORMATS });
      let busy = false;
      cameraScanTimer = setInterval(async () => {
        if (busy || !cameraStream || el.barcodeVideo.readyState < 2) return;
        busy = true;
        try {
          const codes = await detector.detect(el.barcodeVideo);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const rawVal = codes[0].rawValue;
            stopCameraScanner();
            setBarcodeCameraStatus(`สแกนพบบาร์โค้ด: ${rawVal}`);
            lookupBarcodePayload(rawVal, true);
            showToast("สแกนบาร์โค้ดสำเร็จ");
          }
        } catch (err) {
          // ignore per-frame detection hiccups
        } finally {
          busy = false;
        }
      }, 250);
    } catch (err) {
      stopCameraScanner();
      setBarcodeCameraStatus("ไม่ได้รับสิทธิ์เปิดกล้อง หรือไม่พบกล้องในเครื่อง (ยังสามารถใช้เครื่องยิงบาร์โค้ด USB หรือพิมพ์รหัสเช็คได้ทันที)", true);
    }
  }

  function ensureFundByName(rawName) {
    const name = String(rawName || "").trim();
    const existing = state.funds.find((f) => f.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) return existing.id;
    const created = { id: uid("fund"), name };
    state.funds.push(created);
    return created.id;
  }

  function updateModalFundBalanceHint() {
    if (modalTxType !== "student_out") {
      el.txFundBalanceHint.classList.add("hidden");
      return;
    }
    const typed = el.txFundInput.value.trim();
    if (!typed) {
      el.txFundBalanceHint.classList.add("hidden");
      return;
    }
    const fund = state.funds.find((f) => f.name.trim().toLowerCase() === typed.toLowerCase());
    if (!fund) {
      el.txFundBalanceHint.textContent = `ทุน "${typed}" (ทุนใหม่ — ยังไม่มียอดรับเข้า)`;
      el.txFundBalanceHint.classList.remove("hidden");
      return;
    }
    const fTxs = state.transactions.filter((t) => t.fundId === fund.id);
    const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const bal = fIn - fOut;
    el.txFundBalanceHint.innerHTML = `ทุน "<strong>${escapeHtml(fund.name)}</strong>": รับมาแล้ว <strong>${formatCurrency(fIn)}</strong> | จ่ายแล้ว <strong>${formatCurrency(fOut)}</strong> | คงเหลือพร้อมจ่าย <strong class="${bal >= 0 ? "text-income" : "text-expense"}">${formatCurrency(bal)}</strong>`;
    el.txFundBalanceHint.classList.remove("hidden");
  }

  function populateModalFundSelect(preselectName = "") {
    if (!state.funds.length) {
      el.txFundSelect.innerHTML = `<option value="__custom__">+ พิมพ์ชื่อทุนใหม่...</option>`;
      el.txFundSelect.value = "__custom__";
      return;
    }

    const opts = state.funds.map((f) => {
      const fTxs = state.transactions.filter((t) => t.fundId === f.id);
      const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const bal = fIn - fOut;
      const label = fIn > 0 ? `${f.name} (คงเหลือ ${formatCurrency(bal)})` : f.name;
      return `<option value="${escapeHtml(f.name)}">${escapeHtml(label)}</option>`;
    });
    opts.push(`<option value="__custom__">+ พิมพ์ชื่อทุนใหม่เอง...</option>`);
    el.txFundSelect.innerHTML = opts.join("");

    if (preselectName && state.funds.some((f) => f.name === preselectName)) {
      el.txFundSelect.value = preselectName;
    } else if (preselectName) {
      el.txFundSelect.value = "__custom__";
    } else {
      el.txFundSelect.value = state.funds[0].name;
      el.txFundInput.value = state.funds[0].name;
    }
  }

  function syncModalFundFieldVisibility() {
    const isOut = modalTxType !== "donor_in";
    const hasFunds = state.funds.length > 0;

    if (isOut && hasFunds) {
      el.txFundSelect.classList.remove("hidden");
      const isCustom = el.txFundSelect.value === "__custom__";
      el.txFundInput.classList.toggle("hidden", !isCustom);
      if (!isCustom) {
        el.txFundInput.value = el.txFundSelect.value;
      }
      el.txFundLabel.textContent = "เลือกชื่อทุนที่ต้องการจ่าย (จากรายรับที่มี) *";
    } else {
      el.txFundSelect.classList.add("hidden");
      el.txFundInput.classList.remove("hidden");
      el.txFundLabel.textContent = "ชื่อทุนการศึกษา *";
    }
    el.txFundInput.required = !el.txFundInput.classList.contains("hidden");
    updateModalFundBalanceHint();
  }

  // ---------- Transaction Modal ----------
  function setModalType(type) {
    modalTxType = type === "donor_in" ? "donor_in" : "student_out";
    el.typeBtnDonorIn.className = `type-btn ${modalTxType === "donor_in" ? "active-income" : ""}`;
    el.typeBtnStudentOut.className = `type-btn ${modalTxType === "student_out" ? "active-expense" : ""}`;

    el.donorFields.classList.toggle("hidden", modalTxType !== "donor_in");
    el.studentFields.classList.toggle("hidden", modalTxType !== "student_out");

    el.txDonorName.required = modalTxType === "donor_in";

    if (modalTxType !== "donor_in") {
      populateModalFundSelect(el.txFundInput.value.trim());
    }
    syncModalFundFieldVisibility();
  }

  function openTxModal({ mode = "new", type = "donor_in", tx = null } = {}) {
    el.txFundSuggestions.innerHTML = state.funds
      .map((f) => `<option value="${escapeHtml(f.name)}"></option>`)
      .join("");

    el.txAccount.innerHTML = state.accounts
      .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`)
      .join("");

    const fundMap = getFundMap();

    if ((mode === "edit" || mode === "copy") && tx) {
      el.txModalTitle.textContent = mode === "edit" ? "แก้ไขรายการเงินทุน" : "คัดลอกเป็นรายการใหม่";
      el.txId.value = mode === "edit" ? tx.id : "";
      const targetDate = mode === "edit" ? tx.date : toISODate(new Date());
      const fName = fundMap.get(tx.fundId)?.name || "";
      el.txFundInput.value = fName;
      const mappedType = tx.type === "donor_in" ? "donor_in" : "student_out";
      setModalType(mappedType);
      if (mappedType !== "donor_in") {
        populateModalFundSelect(fName);
        syncModalFundFieldVisibility();
      }
      el.txDate.value = targetDate;
      el.txDocNo.value = mode === "edit" ? (tx.docNo || "") : generateNextDocNo(mappedType, targetDate);
      el.txAccount.value = tx.accountId;

      el.txDonorName.value = tx.donorName || "";
      el.txDonorDetail.value = tx.donorDetail || "";
      el.txDisburseTitle.value = tx.disburseTitle || tx.studentName || tx.officeTitle || "";
      el.txDisburseNote.value = tx.disburseNote || [tx.studentId, tx.studentFaculty, tx.installment, tx.officeVendor].filter(Boolean).join(" • ");
    } else {
      el.txModalTitle.textContent = type === "donor_in"
        ? "บันทึกรับเงินทุน (จากผู้ให้ทุน)"
        : "บันทึกจ่ายทุนการศึกษา (ยอดรวม)";
      el.txId.value = "";
      const today = toISODate(new Date());
      el.txFundInput.value = "";
      setModalType(type);
      el.txDate.value = today;
      el.txDocNo.value = generateNextDocNo(type, today);

      el.txDonorName.value = "";
      el.txDonorDetail.value = "";
      el.txDisburseTitle.value = "";
      el.txDisburseNote.value = "";
    }

    el.txAmount.value = tx ? (tx.amount ?? "") : "";
    el.txNote.value = tx ? (tx.note || "") : "";
    pendingTxFiles = [];
    pendingDeleteFileIds = new Set();
    el.txFilesInput.value = "";
    renderTxAttachedFilesList(mode === "edit" && tx ? tx.id : "");
    updateModalFundBalanceHint();

    el.txModal.classList.remove("hidden");
    setTimeout(() => {
      el.txFundInput.focus();
    }, 30);
  }

  function closeTxModal() {
    el.txModal.classList.add("hidden");
  }

  // ---------- Export & Backup ----------
  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function csvCell(val) {
    const str = String(val ?? "").replace(/"/g, '""');
    return `"${str}"`;
  }

  function exportTransactionsCsv(txs, filenamePrefix = "scholarship_ledger") {
    const fundMap = getFundMap();
    const accMap = getAccountMap();
    const header = [
      "วันที่", "เลขที่เอกสาร", "ประเภท", "ชื่อทุนการศึกษา",
      "ผู้ให้ทุน / รายการจ่ายทุน", "รายละเอียดเพิ่มเติม",
      "บัญชีรับ-จ่าย", "รายรับ (บาท)", "รายจ่าย (บาท)", "หมายเหตุ"
    ];

    const typeLabels = {
      donor_in: "รับเงินทุน",
      student_out: "จ่ายทุนการศึกษา"
    };

    const rows = txs.map((tx) => {
      const fund = fundMap.get(tx.fundId);
      const acc = accMap.get(tx.accountId);
      const amt = round2(tx.amount).toFixed(2);
      const isIn = tx.type === "donor_in";
      return [
        tx.date,
        tx.docNo || "",
        typeLabels[tx.type] || tx.type,
        fund ? fund.name : "",
        getTxPrimaryPerson(tx),
        getTxSecondaryDetail(tx),
        acc ? acc.name : "",
        isIn ? amt : "0.00",
        isIn ? "0.00" : amt,
        tx.note || ""
      ].map(csvCell).join(",");
    });

    const csvContent = "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
    downloadFile(csvContent, `${filenamePrefix}_${toISODate(new Date())}.csv`, "text/csv;charset=utf-8;");
    showToast(`ส่งออกไฟล์ Excel (.csv) จำนวน ${txs.length} รายการแล้ว`);
  }

  function exportDonorsSummaryCsv() {
    const fundMap = getFundMap();
    const { donors } = aggregatePeople(getTransactionsInPeriod(), fundMap);
    const header = ["ชื่อผู้ให้ทุน / องค์กร", "จำนวนครั้ง", "กองทุนที่สนับสนุน", "วันที่ล่าสุด", "ยอดให้ทุนรวม (บาท)"];
    const rows = donors.map((d) => [
      d.name,
      d.count,
      Array.from(d.funds).join("; "),
      d.lastDate,
      round2(d.total).toFixed(2)
    ].map(csvCell).join(","));

    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
    downloadFile(csv, `donors_summary_${toISODate(new Date())}.csv`, "text/csv;charset=utf-8;");
    showToast(`ส่งออกสรุปผู้ให้ทุน ${donors.length} รายแล้ว`);
  }

  function exportStudentsSummaryCsv() {
    const fundMap = getFundMap();
    const { fundSummaries } = aggregatePeople(getTransactionsInPeriod(), fundMap);
    const header = ["ชื่อทุนการศึกษา", "รับเงินทุน (ครั้ง)", "จ่ายทุนออก (ครั้ง)", "ยอดรับเข้า (บาท)", "ยอดจ่ายออก (บาท)", "คงเหลือ (บาท)"];
    const rows = fundSummaries.map((f) => [
      f.name,
      f.inCount,
      f.outCount,
      round2(f.totalIn).toFixed(2),
      round2(f.totalOut).toFixed(2),
      round2(f.balance).toFixed(2)
    ].map(csvCell).join(","));

    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
    downloadFile(csv, `scholarship_balances_${toISODate(new Date())}.csv`, "text/csv;charset=utf-8;");
    showToast(`ส่งออกสรุปยอดรับ-จ่าย ${fundSummaries.length} ทุนแล้ว`);
  }

  function exportReportCsv() {
    const period = getPeriodRange();
    const selectedId = el.reportFundSelect.value || "all";
    const sections = getSelectedReportData();
    const visibleSections = selectedId === "all"
      ? sections.filter((s) => s.fTxs.length > 0)
      : sections;

    const lines = [
      [state.officeName, "รายงานบัญชีแยกตามรายการทุนการศึกษา", `ช่วงเวลา: ${period.label}`],
      []
    ];

    visibleSections.forEach((sec) => {
      lines.push([`=== ทุนการศึกษา: ${sec.fund.name} ===`]);
      lines.push(["สรุปยอดรับเข้า", round2(sec.totalIn).toFixed(2), "สรุปยอดจ่ายออก", round2(sec.totalOut).toFixed(2), "คงเหลือ", round2(sec.balance).toFixed(2)]);
      lines.push(["วันที่", "เลขที่เอกสาร", "ประเภท", "ผู้ให้ทุน / รายละเอียดการจ่าย", "รายละเอียดเพิ่มเติม", "สถานะเช็ค", "รายรับ (บาท)", "รายจ่าย (บาท)"]);

      sec.fTxs.forEach((tx) => {
        const isIn = tx.type === "donor_in";
        const amt = round2(tx.amount).toFixed(2);
        const typeTxt = isIn ? "รับเงินทุน" : "จ่ายทุนการศึกษา";
        const detail = [getTxSecondaryDetail(tx), tx.note].filter(Boolean).join(" | ");
        lines.push([
          tx.date,
          tx.docNo || "",
          typeTxt,
          getTxPrimaryPerson(tx),
          detail,
          tx.verifiedAt ? `เช็คแล้ว (${tx.verifiedAt})` : "รอเช็ค",
          isIn ? amt : "0.00",
          isIn ? "0.00" : amt
        ]);
      });
      lines.push([]);
    });

    const csv = "\uFEFF" + lines.map((r) => r.map(csvCell).join(",")).join("\r\n");
    const slug = selectedId === "all" ? "by_each_scholarship" : `scholarship_${selectedId}`;
    downloadFile(csv, `report_${slug}_${toISODate(new Date())}.csv`, "text/csv;charset=utf-8;");
    showToast(`ส่งออกไฟล์ Excel แยกตามทุนเรียบร้อย (${visibleSections.length} ทุน)`);
  }

  async function buildPortableWorkBundleJson() {
    const attachments = [];
    const sourceList = filesCache.length
      ? filesCache
      : (window.FilesDB ? await window.FilesDB.listAllFiles() : []);
    for (const f of sourceList) {
      const resolved = f.blob ? f : await resolveFileRecordWithBlob(f.id);
      if (!resolved || !resolved.blob || !window.FilesDB) continue;
      const dataUrl = await window.FilesDB.blobToDataUrl(resolved.blob);
      attachments.push({
        id: resolved.id,
        name: resolved.name,
        mimeType: resolved.mimeType,
        size: resolved.size,
        txId: resolved.txId || "",
        category: resolved.category || "other",
        note: resolved.note || "",
        uploadedAt: resolved.uploadedAt || "",
        dataUrl
      });
    }
    return JSON.stringify({ ...state, attachments }, null, 2);
  }

  async function restoreFromPortableWorkBundle(jsonText) {
    const parsed = JSON.parse(String(jsonText));
    if (!parsed || !Array.isArray(parsed.transactions) || !Array.isArray(parsed.funds) || !Array.isArray(parsed.accounts)) {
      throw new Error("Invalid format");
    }
    const attachCount = Array.isArray(parsed.attachments) ? parsed.attachments.length : 0;
    if (!confirm(`ต้องการเปิดไฟล์งานนี้? (${parsed.transactions.length} รายการบัญชี และ ${attachCount} ไฟล์แนบ จะแทนที่ข้อมูลปัจจุบัน)`)) {
      return false;
    }
    state = {
      officeName: parsed.officeName || "ระบบบัญชีทุนการศึกษา",
      orgSub: parsed.orgSub || "",
      isSampleData: Boolean(parsed.isSampleData),
      funds: parsed.funds,
      accounts: parsed.accounts,
      transactions: parsed.transactions
    };
    saveState();

    if (window.FilesDB) {
      await window.FilesDB.clearAllFiles();
      if (Array.isArray(parsed.attachments)) {
        for (const att of parsed.attachments) {
          if (!att.dataUrl) continue;
          const blob = window.FilesDB.dataUrlToBlob(att.dataUrl, att.mimeType);
          await window.FilesDB.saveFile({
            id: att.id || uid("file"),
            name: att.name,
            mimeType: att.mimeType || blob.type,
            size: att.size || blob.size,
            txId: att.txId || "",
            category: att.category || "other",
            note: att.note || "",
            uploadedAt: att.uploadedAt || nowStampThai(),
            blob
          });
        }
      }
      filesCache = await window.FilesDB.listAllFiles();
    }
    await cloudExec(() => window.SupabaseSync.replaceAllCloudData(state, filesCache), "นำเข้าข้อมูลขึ้น Supabase ไม่สำเร็จ");
    renderAll();
    return true;
  }

  async function exportJsonBackup() {
    const payload = await buildPortableWorkBundleJson();
    downloadFile(payload, `scholarship_workfile_${toISODate(new Date())}.json`, "application/json;charset=utf-8;");
    showToast("บันทึกไฟล์งาน (.json) รวมข้อมูลและไฟล์แนบเรียบร้อยแล้ว");
  }

  async function saveWorkFileToDisk() {
    const payload = await buildPortableWorkBundleJson();
    if ("showSaveFilePicker" in window) {
      try {
        if (!activeWorkFileHandle) {
          activeWorkFileHandle = await window.showSaveFilePicker({
            suggestedName: `ไฟล์งานทุนการศึกษา_${toISODate(new Date())}.json`,
            types: [{ description: "Scholarship Work File (.json)", accept: { "application/json": [".json"] } }]
          });
        }
        const writable = await activeWorkFileHandle.createWritable();
        await writable.write(payload);
        await writable.close();
        showToast("บันทึกไฟล์งานลงเครื่องคอมพิวเตอร์เรียบร้อยแล้ว");
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
        activeWorkFileHandle = null;
      }
    }
    downloadFile(payload, `ไฟล์งานทุนการศึกษา_${toISODate(new Date())}.json`, "application/json;charset=utf-8;");
    showToast("ดาวน์โหลดไฟล์งาน (.json) ลงเครื่องเรียบร้อยแล้ว");
  }

  async function openWorkFileFromDisk() {
    if ("showOpenFilePicker" in window) {
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: "Scholarship Work File (.json)", accept: { "application/json": [".json"] } }],
          multiple: false
        });
        const file = await handle.getFile();
        const text = await file.text();
        const ok = await restoreFromPortableWorkBundle(text);
        if (ok) {
          activeWorkFileHandle = handle;
          showToast(`เปิดไฟล์งาน "${file.name}" สำเร็จ`);
        }
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
        showToast("ไฟล์งานไม่ถูกต้องหรือไม่สามารถอ่านได้", "error");
        return;
      }
    }
    // Fallback to settings file input
    switchTab("settings");
    el.importJsonFile.click();
  }

  // ---------- PDF Export Helpers ----------
  function triggerCustomPdfPrint(htmlContent) {
    el.pdfPrintSheet.innerHTML = htmlContent;
    document.body.classList.remove("printing-barcode");
    document.body.classList.add("printing-custom-pdf");
    showToast("เลือกปลายทางเป็น 'บันทึกเป็น PDF / Save as PDF' เพื่อบันทึกไฟล์");
    window.print();
  }

  function buildPdfHeaderHtml(title, extraMeta = "") {
    const period = getPeriodRange();
    return `
      <div class="pdf-header">
        <div class="pdf-office">${escapeHtml(state.officeName || "ระบบบัญชีทุนการศึกษา")}</div>
        ${state.orgSub ? `<div class="pdf-sub">${escapeHtml(state.orgSub)}</div>` : ""}
        <div class="pdf-title">${escapeHtml(title)}</div>
        <div class="pdf-meta">ช่วงเวลา: ${escapeHtml(period.label)} | พิมพ์เมื่อ: ${escapeHtml(nowStampThai())}${extraMeta ? ` | ${escapeHtml(extraMeta)}` : ""}</div>
      </div>
    `;
  }

  function buildPdfSignaturesHtml() {
    return `
      <div class="pdf-signatures">
        <div class="pdf-sig-box">
          <div class="pdf-sig-line"></div>
          <div>(....................................................)</div>
          <div>ผู้จัดทำรายงาน / เจ้าหน้าที่สำนักงานทุน</div>
          <div>วันที่ ......../......../........</div>
        </div>
        <div class="pdf-sig-box">
          <div class="pdf-sig-line"></div>
          <div>(....................................................)</div>
          <div>ผู้ตรวจสอบ / หัวหน้างาน</div>
          <div>วันที่ ......../......../........</div>
        </div>
      </div>
    `;
  }

  function createPdfBuilder(title, extraMeta = "") {
    if (!window.DirectPdf || !window.DirectPdf.PdfDocumentBuilder) {
      showToast("ไม่พบระบบสร้างไฟล์ PDF กรุณารีเฟรชหน้าเว็บ", "error");
      return null;
    }
    const period = getPeriodRange();
    const pdf = new window.DirectPdf.PdfDocumentBuilder();
    const meta = `ช่วงเวลา: ${period.label} | ออกไฟล์เมื่อ: ${nowStampThai()}${extraMeta ? ` | ${extraMeta}` : ""}`;
    pdf.drawHeader(state.officeName || "ระบบบัญชีทุนการศึกษา", state.orgSub || "", title, meta);
    return pdf;
  }

  function buildBarcodeTempCanvas(payload) {
    if (!window.SimpleBarcode || !payload || !/^[\x20-\x7E]+$/.test(payload)) return null;
    try {
      const c = document.createElement("canvas");
      window.SimpleBarcode.drawToCanvas(c, payload, {
        barHeight: 74,
        moduleWidth: payload.length > 18 ? 1.6 : 2.1,
        showText: true
      });
      return c;
    } catch {
      return null;
    }
  }

  function exportLedgerPdf() {
    const fundMap = getFundMap();
    const accMap = getAccountMap();
    const txs = getFilteredLedgerTransactions();

    let sumIn = 0;
    let sumStu = 0;
    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === "donor_in") sumIn += amt;
      else sumStu += amt;
    });

    const pdf = createPdfBuilder("ทะเบียนรายรับ-จ่ายเงินทุนการศึกษา", `จำนวน ${txs.length} รายการ`);
    if (!pdf) return;

    pdf.drawSummaryCards([
      { label: "รับเงินทุนรวม", value: formatCurrency(sumIn), color: "#047857" },
      { label: "จ่ายทุนการศึกษา", value: formatCurrency(sumStu), color: "#b91c1c" },
      { label: "ยอดสุทธิ (รายการที่ส่งออก)", value: formatCurrency(sumIn - sumStu), color: sumIn - sumStu >= 0 ? "#047857" : "#b91c1c" }
    ]);

    const typeLabels = {
      donor_in: "รับเงินทุน",
      student_out: "จ่ายทุนการศึกษา"
    };

    const rows = txs.map((tx, idx) => {
      const isIn = tx.type === "donor_in";
      const fundName = fundMap.get(tx.fundId)?.name || "-";
      const accName = accMap.get(tx.accountId)?.name || "-";
      const sub = getTxSecondaryDetail(tx);
      const personText = sub ? `${getTxPrimaryPerson(tx)}\n${sub}` : getTxPrimaryPerson(tx);
      return [
        String(idx + 1),
        formatThaiDate(tx.date),
        tx.docNo || "-",
        typeLabels[tx.type] || tx.type,
        personText,
        `${fundName}\n${accName}`,
        tx.verifiedAt ? "เช็คแล้ว" : "รอเช็ค",
        {
          text: formatCurrency(isIn ? tx.amount : -tx.amount, true),
          color: isIn ? "#047857" : "#b91c1c",
          bold: true
        }
      ];
    });

    pdf.drawTable(
      [
        { label: "#", width: 0.45, align: "center" },
        { label: "วันที่", width: 1.05 },
        { label: "เลขที่เอกสาร", width: 1.2 },
        { label: "ประเภท", width: 1.05 },
        { label: "ผู้ให้ทุน / รายละเอียด", width: 2.15 },
        { label: "ชื่อทุน / บัญชี", width: 1.5 },
        { label: "สถานะ", width: 0.8, align: "center" },
        { label: "จำนวนเงิน", width: 1.15, align: "right" }
      ],
      rows
    );

    pdf.drawSignatures();
    const fileName = `ทะเบียนรายรับ-จ่ายทุน_${toISODate(new Date())}.pdf`;
    pdf.download(fileName);
    showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
  }

  function exportPeoplePdf() {
    const fundMap = getFundMap();
    const { donors, fundSummaries } = aggregatePeople(getTransactionsInPeriod(), fundMap);
    const q = peopleSearchQuery.trim().toLowerCase();

    const filteredDonors = q
      ? donors.filter((d) => d.name.toLowerCase().includes(q) || Array.from(d.funds).join(" ").toLowerCase().includes(q))
      : donors;
    const filteredFunds = q
      ? fundSummaries.filter((f) => f.name.toLowerCase().includes(q))
      : fundSummaries;

    const donorTotal = filteredDonors.reduce((s, d) => s + d.total, 0);
    const totalOut = filteredFunds.reduce((s, f) => s + f.totalOut, 0);

    const pdf = createPdfBuilder("รายงานสรุปยอดผู้ให้ทุน และยอดรับ-จ่ายแยกตามชื่อทุน");
    if (!pdf) return;

    pdf.drawSummaryCards([
      { label: `ยอดรวมจากผู้ให้ทุน (${filteredDonors.length} ราย)`, value: formatCurrency(donorTotal), color: "#047857" },
      { label: `ยอดจ่ายออกทั้งหมด (${filteredFunds.length} ทุน)`, value: formatCurrency(totalOut), color: "#b91c1c" }
    ]);

    pdf.drawSectionTitle("1. สรุปยอดตามผู้ให้ทุน (ใครให้ทุนมากี่บาท)");
    pdf.drawTable(
      [
        { label: "#", width: 0.45, align: "center" },
        { label: "ชื่อผู้ให้ทุน / องค์กร", width: 2.2 },
        { label: "จำนวนครั้ง", width: 0.8, align: "center" },
        { label: "ทุนที่สนับสนุน", width: 2.2 },
        { label: "ล่าสุดเมื่อ", width: 1.05 },
        { label: "ยอดรวม", width: 1.15, align: "right" }
      ],
      filteredDonors.map((d, i) => [
        String(i + 1),
        d.name,
        String(d.count),
        Array.from(d.funds).join(", "),
        formatThaiDate(d.lastDate),
        { text: formatCurrency(d.total), color: "#047857", bold: true }
      ])
    );

    pdf.drawSectionTitle("2. สรุปยอดรับ-จ่ายแยกตามชื่อทุนการศึกษา");
    pdf.drawTable(
      [
        { label: "#", width: 0.45, align: "center" },
        { label: "ชื่อทุนการศึกษา", width: 2.8 },
        { label: "รับเข้า", width: 1.2, align: "right" },
        { label: "จ่ายออก", width: 1.2, align: "right" },
        { label: "คงเหลือ", width: 1.2, align: "right" }
      ],
      filteredFunds.map((f, i) => [
        String(i + 1),
        f.name,
        { text: formatCurrency(f.totalIn), color: "#047857" },
        { text: formatCurrency(f.totalOut), color: "#b91c1c" },
        { text: formatCurrency(f.balance), color: f.balance >= 0 ? "#047857" : "#b91c1c", bold: true }
      ])
    );

    pdf.drawSignatures();
    const fileName = `สรุปผู้ให้ทุนและทุนการศึกษา_${toISODate(new Date())}.pdf`;
    pdf.download(fileName);
    showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
  }

  function exportFullSummaryPdf() {
    const fundMap = getFundMap();
    const txs = getTransactionsInPeriod();
    const { donors, fundSummaries } = aggregatePeople(txs, fundMap);

    let totalIn = 0;
    let totalStu = 0;
    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === "donor_in") totalIn += amt;
      else totalStu += amt;
    });

    const balances = computeAccountBalances();
    let totalOfficeBal = 0;
    const accRows = state.accounts.map((acc) => {
      const bal = balances.get(acc.id) ?? 0;
      totalOfficeBal += bal;
      return [
        acc.name,
        { text: formatCurrency(bal), color: bal >= 0 ? "#047857" : "#b91c1c", bold: true }
      ];
    });
    accRows.push([
      { text: "รวมเงินทุนคงเหลือทั้งหมด", bold: true },
      { text: formatCurrency(totalOfficeBal), color: totalOfficeBal >= 0 ? "#047857" : "#b91c1c", bold: true }
    ]);

    const pdf = createPdfBuilder("รายงานสรุปบัญชีรับ-จ่ายเงินทุนการศึกษาฉบับสมบูรณ์");
    if (!pdf) return;

    pdf.drawSummaryCards([
      { label: `เงินทุนรับเข้า (${donors.length} ราย)`, value: formatCurrency(totalIn), color: "#047857" },
      { label: "จ่ายทุนการศึกษา", value: formatCurrency(totalStu), color: "#b91c1c" },
      { label: "เงินทุนคงเหลือทั้งหมด", value: formatCurrency(totalOfficeBal), color: totalOfficeBal >= 0 ? "#047857" : "#b91c1c" }
    ]);

    pdf.drawSectionTitle(`1. รายชื่อผู้ให้ทุน (${donors.length} ราย)`);
    pdf.drawTable(
      [
        { label: "#", width: 0.45, align: "center" },
        { label: "ชื่อผู้ให้ทุน / องค์กร", width: 2.3 },
        { label: "ครั้ง", width: 0.7, align: "center" },
        { label: "ทุนที่สนับสนุน", width: 2.3 },
        { label: "ยอดรวม", width: 1.2, align: "right" }
      ],
      donors.map((d, i) => [
        String(i + 1),
        d.name,
        String(d.count),
        Array.from(d.funds).join(", "),
        { text: formatCurrency(d.total), color: "#047857", bold: true }
      ])
    );

    pdf.drawSectionTitle(`2. สรุปยอดรับ-จ่ายแยกตามชื่อทุน (${fundSummaries.length} ทุน)`);
    pdf.drawTable(
      [
        { label: "#", width: 0.45, align: "center" },
        { label: "ชื่อทุนการศึกษา", width: 2.8 },
        { label: "รับเข้า", width: 1.2, align: "right" },
        { label: "จ่ายออก", width: 1.2, align: "right" },
        { label: "คงเหลือ", width: 1.2, align: "right" }
      ],
      fundSummaries.map((f, i) => [
        String(i + 1),
        f.name,
        { text: formatCurrency(f.totalIn), color: "#047857" },
        { text: formatCurrency(f.totalOut), color: "#b91c1c" },
        { text: formatCurrency(f.balance), color: f.balance >= 0 ? "#047857" : "#b91c1c", bold: true }
      ])
    );

    pdf.drawSectionTitle("3. ยอดเงินทุนคงเหลือตามบัญชีของสำนักงาน ณ ปัจจุบัน");
    pdf.drawTable(
      [
        { label: "ชื่อบัญชี", width: 3.5 },
        { label: "ยอดคงเหลือ", width: 1.5, align: "right" }
      ],
      accRows
    );

    pdf.drawSignatures();
    const fileName = `รายงานสรุปบัญชีทุนการศึกษา_${toISODate(new Date())}.pdf`;
    pdf.download(fileName);
    showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
  }

  function downloadReportPdfDirect() {
    const selectedId = el.reportFundSelect.value || "all";
    const selectedFund = state.funds.find((f) => f.id === selectedId);
    const sections = getSelectedReportData();
    const visibleSections = selectedId === "all"
      ? sections.filter((s) => s.fTxs.length > 0)
      : sections;

    if (visibleSections.length === 0) {
      showToast("ยังไม่มีรายการรับ-จ่ายสำหรับทุนที่เลือกในช่วงเวลานี้", "error");
      return;
    }

    const title = selectedId === "all"
      ? "รายงานบัญชีแยกตามรายการทุนการศึกษา (ทุกทุน)"
      : `รายงานบัญชีทุนการศึกษา: ${selectedFund ? selectedFund.name : ""}`;
    const pdf = createPdfBuilder(title);
    if (!pdf) return;

    let grandIn = 0;
    let grandOut = 0;

    visibleSections.forEach((sec) => {
      grandIn += sec.totalIn;
      grandOut += sec.totalOut;

      pdf.drawSectionTitle(`${sec.fund.name} (ทั้งหมด ${sec.fTxs.length} รายการ)`);
      pdf.drawSummaryCards([
        { label: `รับเงินทุนเข้า (${sec.inTxs.length} รายการ)`, value: formatCurrency(sec.totalIn), color: "#047857" },
        { label: `จ่ายทุนการศึกษา (${sec.outTxs.length} รายการ)`, value: formatCurrency(sec.totalOut), color: "#b91c1c" },
        { label: "ยอดคงเหลือของทุนนี้", value: formatCurrency(sec.balance), color: sec.balance >= 0 ? "#047857" : "#b91c1c" }
      ]);

      pdf.drawTable(
        [
          { label: "#", width: 0.45, align: "center" },
          { label: "วันที่", width: 1.1 },
          { label: "เลขที่เอกสาร", width: 1.2 },
          { label: "ผู้ให้ทุน / องค์กร", width: 2.0 },
          { label: "รายละเอียด", width: 2.0 },
          { label: "รับเข้า", width: 1.15, align: "right" }
        ],
        sec.inTxs.map((tx, idx) => [
          String(idx + 1),
          formatThaiDate(tx.date),
          tx.docNo || "-",
          tx.donorName || "-",
          tx.donorDetail || tx.note || "-",
          { text: formatCurrency(tx.amount), color: "#047857", bold: true }
        ])
      );

      pdf.drawTable(
        [
          { label: "#", width: 0.45, align: "center" },
          { label: "วันที่", width: 1.1 },
          { label: "เลขที่เอกสาร", width: 1.2 },
          { label: "รายการจ่ายทุน", width: 2.0 },
          { label: "รายละเอียด", width: 1.75 },
          { label: "สถานะ", width: 0.85, align: "center" },
          { label: "จ่ายออก", width: 1.15, align: "right" }
        ],
        sec.outTxs.map((tx, idx) => [
          String(idx + 1),
          formatThaiDate(tx.date),
          tx.docNo || "-",
          getTxPrimaryPerson(tx),
          getTxSecondaryDetail(tx) || tx.note || "-",
          tx.verifiedAt ? "เช็คแล้ว" : "รอเช็ค",
          { text: formatCurrency(tx.amount), color: "#b91c1c", bold: true }
        ])
      );
    });

    if (visibleSections.length > 1) {
      pdf.drawSectionTitle(`สรุปรวมทุกทุนที่แสดง (${visibleSections.length} ทุน)`);
      pdf.drawSummaryCards([
        { label: "รวมรับเงินทุนทั้งหมด", value: formatCurrency(grandIn), color: "#047857" },
        { label: "รวมจ่ายทุนทั้งหมด", value: formatCurrency(grandOut), color: "#b91c1c" },
        { label: "ยอดคงเหลือสุทธิรวม", value: formatCurrency(grandIn - grandOut), color: grandIn - grandOut >= 0 ? "#047857" : "#b91c1c" }
      ]);
    }

    pdf.drawSignatures();
    const safeName = (selectedFund ? selectedFund.name : "ทุกทุน").replace(/[\\/:*?"<>|]/g, "_");
    const fileName = `รายงานทุน_${safeName}_${toISODate(new Date())}.pdf`;
    pdf.download(fileName);
    showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
  }

  function downloadBarcodeSlipPdfDirect() {
    if (!currentBarcodeSlipData) {
      showToast("ไม่พบข้อมูลใบบาร์โค้ด", "error");
      return;
    }
    const { kind, tx, fund, payload } = currentBarcodeSlipData;
    const pdf = createPdfBuilder("ใบบาร์โค้ดตรวจเช็คข้อมูลทุนการศึกษา", `รหัสอ้างอิง: ${payload || "-"}`);
    if (!pdf) return;

    const fundMap = getFundMap();
    const accMap = getAccountMap();

    if (kind === "tx" && tx) {
      const fundName = fundMap.get(tx.fundId)?.name || "-";
      const accName = accMap.get(tx.accountId)?.name || "-";
      const statusText = tx.verifiedAt ? `เช็คแล้ว (${tx.verifiedAt})` : "รอเช็ค / ยังไม่ยืนยัน";
      pdf.drawSectionTitle(tx.type === "donor_in" ? "ใบสำคัญรับเงินทุน (สำหรับผู้ให้ทุน)" : "ใบสำคัญจ่ายทุนการศึกษา");
      const pairs = [
        ["เลขที่เอกสาร", tx.docNo || tx.id],
        ["วันที่ทำรายการ", formatThaiDate(tx.date)],
        [tx.type === "donor_in" ? "ผู้ให้ทุน / องค์กร" : "รายการจ่ายทุน", getTxPrimaryPerson(tx)],
        ["ชื่อทุนการศึกษา", `${fundName} (${accName})`],
        ["จำนวนเงิน", formatCurrency(tx.amount), tx.type === "donor_in" ? "#047857" : "#b91c1c"],
        ["สถานะเช็คบาร์โค้ด", statusText, tx.verifiedAt ? "#047857" : "#b91c1c"]
      ];
      const secDetail = getTxSecondaryDetail(tx);
      if (secDetail) pairs.splice(3, 0, ["ข้อมูลเพิ่มเติม", secDetail]);
      pdf.drawKeyValuePairs(pairs);
    } else if (kind === "fund" && fund) {
      pdf.drawSectionTitle(`ข้อมูลบาร์โค้ดประจำทุน: ${fund.name}`);
      pdf.drawKeyValuePairs([
        ["ชื่อทุนการศึกษา", fund.name],
        ["ยอดรับเข้า", formatCurrency(fund.totalIn), "#047857"],
        ["ยอดจ่ายออก", formatCurrency(fund.totalOut), "#b91c1c"],
        ["ยอดคงเหลือ", formatCurrency(fund.balance), fund.balance >= 0 ? "#047857" : "#b91c1c"]
      ]);
    }

    if (el.barcodeSlipCanvas && el.barcodeSlipCanvas.width > 0) {
      pdf.drawCenteredCanvas(el.barcodeSlipCanvas);
    }

    pdf.drawSignatures();
    const safeCode = (currentBarcodeCode || "barcode").replace(/[^a-zA-Z0-9_-]/g, "_");
    const fileName = `ใบบาร์โค้ด_${safeCode}.pdf`;
    pdf.download(fileName);
    showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
  }

  function downloadBarcodeCheckPdf({ kind, tx = null, fund = null }) {
    const fundMap = getFundMap();
    const accMap = getAccountMap();

    if (kind === "tx" && tx) {
      const payload = tx.docNo && /^[\x20-\x7E]+$/.test(tx.docNo) ? tx.docNo : tx.id;
      const pdf = createPdfBuilder("ใบรับรองผลการตรวจเช็คข้อมูลบาร์โค้ด", `รหัสอ้างอิง: ${payload}`);
      if (!pdf) return;

      const fundName = fundMap.get(tx.fundId)?.name || "-";
      const accName = accMap.get(tx.accountId)?.name || "-";
      const isVerified = Boolean(tx.verifiedAt);
      const statusText = isVerified ? `เช็คแล้ว (${tx.verifiedAt})` : "รอเช็ค / ยังไม่ยืนยัน";
      const pairs = [
        ["เลขที่เอกสาร", tx.docNo || tx.id],
        ["วันที่ทำรายการ", formatThaiDate(tx.date)],
        ["ประเภท", tx.type === "donor_in" ? "รับเงินทุน" : "จ่ายทุนการศึกษา"],
        [tx.type === "donor_in" ? "ผู้ให้ทุน / องค์กร" : "รายการจ่ายทุน", getTxPrimaryPerson(tx)],
        ["ชื่อทุน / บัญชี", `${fundName} (${accName})`],
        ["จำนวนเงิน", formatCurrency(tx.amount), tx.type === "donor_in" ? "#047857" : "#b91c1c"],
        ["สถานะการตรวจเช็ค", statusText, isVerified ? "#047857" : "#b91c1c"]
      ];
      const secDetail = getTxSecondaryDetail(tx);
      if (secDetail) pairs.splice(4, 0, ["รายละเอียดเพิ่มเติม", secDetail]);
      if (tx.note) pairs.push(["หมายเหตุ", tx.note]);

      pdf.drawSectionTitle("รายละเอียดผลการตรวจเช็คเอกสาร");
      pdf.drawKeyValuePairs(pairs);

      const barcodeCanvas = buildBarcodeTempCanvas(payload);
      if (barcodeCanvas) pdf.drawCenteredCanvas(barcodeCanvas);

      pdf.drawSignatures();
      const safeCode = payload.replace(/[^a-zA-Z0-9_-]/g, "_");
      const fileName = `ผลเช็คบาร์โค้ด_${safeCode}.pdf`;
      pdf.download(fileName);
      showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
      return;
    }

    if (kind === "fund" && fund) {
      const fTxs = state.transactions
        .filter((t) => t.fundId === fund.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);

      const payload = /^[\x20-\x7E]+$/.test(fund.id) ? `FUND:${fund.id}` : "";
      const pdf = createPdfBuilder(`ผลการตรวจเช็คข้อมูลทุนการศึกษา: ${fund.name}`, `ทั้งหมด ${fTxs.length} รายการ`);
      if (!pdf) return;

      pdf.drawSummaryCards([
        { label: "ยอดรับเข้า", value: formatCurrency(fIn), color: "#047857" },
        { label: "ยอดจ่ายออก", value: formatCurrency(fOut), color: "#b91c1c" },
        { label: "คงเหลือสุทธิ", value: formatCurrency(fIn - fOut), color: fIn - fOut >= 0 ? "#047857" : "#b91c1c" }
      ]);

      pdf.drawSectionTitle(`รายการเคลื่อนไหวของทุน "${fund.name}"`);
      pdf.drawTable(
        [
          { label: "#", width: 0.45, align: "center" },
          { label: "วันที่", width: 1.1 },
          { label: "เลขที่", width: 1.2 },
          { label: "ประเภท", width: 1.15 },
          { label: "ผู้ให้ทุน / รายละเอียด", width: 2.3 },
          { label: "จำนวนเงิน", width: 1.2, align: "right" }
        ],
        fTxs.map((t, i) => [
          String(i + 1),
          formatThaiDate(t.date),
          t.docNo || "-",
          t.type === "donor_in" ? "รับเงินทุน" : "จ่ายทุนการศึกษา",
          getTxPrimaryPerson(t),
          {
            text: formatCurrency(t.type === "donor_in" ? t.amount : -t.amount, true),
            color: t.type === "donor_in" ? "#047857" : "#b91c1c",
            bold: true
          }
        ])
      );

      if (payload) {
        const barcodeCanvas = buildBarcodeTempCanvas(payload);
        if (barcodeCanvas) pdf.drawCenteredCanvas(barcodeCanvas);
      }

      pdf.drawSignatures();
      const safeName = fund.name.replace(/[\\/:*?"<>|]/g, "_");
      const fileName = `ผลเช็คทุน_${safeName}_${toISODate(new Date())}.pdf`;
      pdf.download(fileName);
      showToast(`ดาวน์โหลด ${fileName} เรียบร้อยแล้ว`);
    }
  }

  // ---------- Event Bindings ----------
  el.navItems.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  el.btnMobileMenu.addEventListener("click", () => {
    el.sidebar.classList.add("open");
    el.sidebarOverlay.classList.remove("hidden");
  });

  el.sidebarOverlay.addEventListener("click", closeMobileSidebar);

  el.periodPreset.addEventListener("change", (e) => {
    periodState.preset = e.target.value;
    const isCustom = periodState.preset === "custom";
    el.customDateRange.classList.toggle("hidden", !isCustom);
    if (isCustom && !periodState.startDate) {
      const now = new Date();
      periodState.startDate = toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
      periodState.endDate = toISODate(now);
      el.globalStartDate.value = periodState.startDate;
      el.globalEndDate.value = periodState.endDate;
    }
    renderAll();
  });

  el.globalStartDate.addEventListener("change", (e) => {
    periodState.startDate = e.target.value;
    renderAll();
  });

  el.globalEndDate.addEventListener("change", (e) => {
    periodState.endDate = e.target.value;
    renderAll();
  });

  el.btnQuickBarcodeTab.addEventListener("click", () => switchTab("barcode"));
  el.btnNewDonorIn.addEventListener("click", () => openTxModal({ mode: "new", type: "donor_in" }));
  el.btnNewStudentOut.addEventListener("click", () => openTxModal({ mode: "new", type: "student_out" }));
  el.btnViewAllTx.addEventListener("click", () => switchTab("transactions"));

  el.btnClearSample.addEventListener("click", async () => {
    if (!confirm("ต้องการล้างข้อมูลตัวอย่างทั้งหมดเพื่อเริ่มบันทึกข้อมูลจริงของสำนักงานใช่หรือไม่?")) return;
    state = createInitialState(false);
    saveState();
    if (window.FilesDB) {
      await window.FilesDB.clearAllFiles();
      filesCache = [];
    }
    renderAll();
    showToast("ล้างข้อมูลตัวอย่างเรียบร้อย พร้อมบันทึกข้อมูลจริง");
  });

  // Modal controls
  [el.typeBtnDonorIn, el.typeBtnStudentOut].forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextType = btn.dataset.type;
      setModalType(nextType);
      if (!el.txId.value) el.txDocNo.value = generateNextDocNo(nextType, el.txDate.value);
    });
  });

  el.btnAutoDocNo.addEventListener("click", () => {
    el.txDocNo.value = generateNextDocNo(modalTxType, el.txDate.value);
  });

  el.btnCloseTxModal.addEventListener("click", closeTxModal);
  el.btnCancelTxModal.addEventListener("click", closeTxModal);

  el.txModal.addEventListener("click", (e) => {
    if (e.target === el.txModal) closeTxModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!el.txModal.classList.contains("hidden")) closeTxModal();
      if (!el.barcodeModal.classList.contains("hidden")) closeBarcodeSlipModal();
      if (!el.filePreviewModal.classList.contains("hidden")) closeFilePreviewModal();
    }
  });

  el.txFilesInput.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) {
      pendingTxFiles.push(...files);
      el.txFilesInput.value = "";
      renderTxAttachedFilesList(el.txId.value);
    }
  });

  el.txAttachedFilesList.addEventListener("click", (e) => {
    const viewBtn = e.target.closest("button[data-tx-file-view]");
    const remBtn = e.target.closest("button[data-tx-file-remove]");
    if (viewBtn) {
      openFilePreviewById(viewBtn.dataset.txFileView);
    } else if (remBtn) {
      const target = remBtn.dataset.txFileRemove;
      if (target.startsWith("pending:")) {
        const idx = Number(target.split(":")[1]);
        pendingTxFiles.splice(idx, 1);
      } else {
        pendingDeleteFileIds.add(target);
      }
      renderTxAttachedFilesList(el.txId.value);
    }
  });

  el.txFundInput.addEventListener("input", updateModalFundBalanceHint);
  el.txFundSelect.addEventListener("change", () => {
    if (el.txFundSelect.value === "__custom__") {
      el.txFundInput.value = "";
      syncModalFundFieldVisibility();
      el.txFundInput.focus();
    } else {
      el.txFundInput.value = el.txFundSelect.value;
      syncModalFundFieldVisibility();
    }
  });

  el.txForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const amount = Number(el.txAmount.value);
    if (!amount || amount <= 0) {
      showToast("กรุณากรอกจำนวนเงินให้ถูกต้อง", "error");
      return;
    }

    const typedFundName = el.txFundInput.value.trim();
    if (!typedFundName) {
      showToast("กรุณาระบุชื่อทุนการศึกษา", "error");
      if (!el.txFundSelect.classList.contains("hidden")) el.txFundSelect.focus();
      else el.txFundInput.focus();
      return;
    }

    const fundId = ensureFundByName(typedFundName);
    const existingId = el.txId.value;
    const recordId = existingId || uid("tx");
    const disburseTitleFallback = `จ่าย${typedFundName}`;
    const record = {
      id: recordId,
      type: modalTxType,
      date: el.txDate.value,
      docNo: el.txDocNo.value.trim(),
      fundId,
      accountId: el.txAccount.value,
      amount: round2(amount),
      donorName: modalTxType === "donor_in" ? el.txDonorName.value.trim() : "",
      donorDetail: modalTxType === "donor_in" ? el.txDonorDetail.value.trim() : "",
      disburseTitle: modalTxType === "student_out" ? (el.txDisburseTitle.value.trim() || disburseTitleFallback) : "",
      disburseNote: modalTxType === "student_out" ? el.txDisburseNote.value.trim() : "",
      note: el.txNote.value.trim(),
      verifiedAt: existingId ? (state.transactions.find((t) => t.id === existingId)?.verifiedAt || "") : ""
    };

    if (existingId) {
      const idx = state.transactions.findIndex((t) => t.id === existingId);
      if (idx !== -1) state.transactions[idx] = record;
    } else {
      state.transactions.push(record);
      state.isSampleData = false;
    }

    saveState();

    const uploadedCloudFiles = [];
    if (window.FilesDB) {
      for (const delId of pendingDeleteFileIds) {
        await window.FilesDB.deleteFile(delId);
      }
      for (const f of pendingTxFiles) {
        const fid = uid("file");
        const rec = {
          id: fid,
          name: f.name,
          mimeType: f.type || "application/octet-stream",
          size: f.size,
          txId: recordId,
          category: "slip",
          note: `${record.docNo || ""} ${getTxPrimaryPerson(record)}`.trim(),
          uploadedAt: nowStampThai(),
          blob: f
        };
        await window.FilesDB.saveFile(rec);
        uploadedCloudFiles.push(rec);
      }
      filesCache = await window.FilesDB.listAllFiles();
    }

    if (window.SupabaseSync && window.SupabaseSync.isConnected()) {
      await cloudExec(async () => {
        const fundObj = state.funds.find((f) => f.id === fundId);
        if (fundObj) await window.SupabaseSync.upsertFund(fundObj);
        await window.SupabaseSync.upsertTransaction(record);
        for (const delId of pendingDeleteFileIds) {
          await window.SupabaseSync.deleteFileRecord(delId);
        }
        for (const rec of uploadedCloudFiles) {
          await window.SupabaseSync.uploadFileRecord({
            id: rec.id,
            txId: recordId,
            file: rec.blob,
            category: rec.category,
            note: rec.note
          });
        }
      }, "บันทึกรายการขึ้น Supabase ไม่สำเร็จ");
      await syncFromCloud({ silent: true });
    }

    closeTxModal();
    renderAll();
    if (!existingId) spawnDollarBurst();
    showToast(existingId ? "แก้ไขรายการเรียบร้อย" : "บันทึกรายการใหม่เรียบร้อย");
  });

  // Ledger Filters & Actions
  el.filterSearch.addEventListener("input", (e) => {
    ledgerFilter.search = e.target.value;
    renderLedger();
  });
  el.filterType.addEventListener("change", (e) => {
    ledgerFilter.type = e.target.value;
    renderLedger();
  });
  el.filterFund.addEventListener("change", (e) => {
    ledgerFilter.fundId = e.target.value;
    renderLedger();
  });
  el.filterAccount.addEventListener("change", (e) => {
    ledgerFilter.accountId = e.target.value;
    renderLedger();
  });
  el.filterVerified.addEventListener("change", (e) => {
    ledgerFilter.verified = e.target.value;
    renderLedger();
  });
  el.filterSort.addEventListener("change", (e) => {
    ledgerFilter.sort = e.target.value;
    renderLedger();
  });

  el.btnResetFilters.addEventListener("click", () => {
    ledgerFilter.search = "";
    ledgerFilter.type = "all";
    ledgerFilter.fundId = "all";
    ledgerFilter.accountId = "all";
    ledgerFilter.verified = "all";
    ledgerFilter.sort = "date_desc";
    el.filterSearch.value = "";
    el.filterType.value = "all";
    el.filterFund.value = "all";
    el.filterAccount.value = "all";
    el.filterVerified.value = "all";
    el.filterSort.value = "date_desc";
    renderLedger();
  });

  el.ledgerTxBody.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;

    if (action === "view_files") {
      const txFiles = getFilesForTx(tx.id);
      if (txFiles.length === 1) {
        openFilePreviewById(txFiles[0].id);
      } else if (txFiles.length > 1) {
        openTxModal({ mode: "edit", tx });
      }
    } else if (action === "barcode") {
      openBarcodeSlipModal({ kind: "tx", tx });
    } else if (action === "edit") {
      openTxModal({ mode: "edit", tx });
    } else if (action === "copy") {
      openTxModal({ mode: "copy", tx });
    } else if (action === "delete") {
      if (!confirm(`ยืนยันลบรายการ "${getTxPrimaryPerson(tx)}" (${formatCurrency(tx.amount)})?`)) return;
      state.transactions = state.transactions.filter((t) => t.id !== id);
      saveState();
      if (window.FilesDB) {
        await window.FilesDB.deleteFilesByTx(id);
        filesCache = await window.FilesDB.listAllFiles();
      }
      await cloudExec(() => window.SupabaseSync.deleteTransaction(id), "ลบรายการบน Supabase ไม่สำเร็จ");
      if (window.SupabaseSync && window.SupabaseSync.isConnected()) {
        filesCache = filesCache.filter((f) => f.txId !== id);
      }
      renderAll();
      showToast("ลบรายการเรียบร้อย");
    }
  });

  // Fund Barcode button in Summary Tab
  el.studentsSummaryBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-fund-barcode]");
    if (!btn) return;
    openBarcodeSlipModal({
      kind: "fund",
      fund: {
        code: btn.dataset.fundBarcode,
        name: btn.dataset.fundName,
        totalIn: Number(btn.dataset.fundIn) || 0,
        totalOut: Number(btn.dataset.fundOut) || 0,
        balance: Number(btn.dataset.fundBal) || 0
      }
    });
  });

  // Barcode Scanner Tab Events
  el.barcodeManualForm.addEventListener("submit", (e) => {
    e.preventDefault();
    lookupBarcodePayload(el.barcodeCodeInput.value, true);
  });

  el.btnStartCamera.addEventListener("click", startCameraScanner);
  el.btnStopCamera.addEventListener("click", () => {
    stopCameraScanner();
    setBarcodeCameraStatus("");
  });

  el.barcodeImageUpload.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!("BarcodeDetector" in window)) {
      setBarcodeCameraStatus("เบราว์เซอร์นี้ไม่รองรับการอ่านรูปบาร์โค้ดอัตโนมัติ (แนะนำ Chrome หรือ Edge)", true);
      e.target.value = "";
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new window.BarcodeDetector({ formats: BARCODE_FORMATS });
      const codes = await detector.detect(bitmap);
      if (codes && codes.length > 0 && codes[0].rawValue) {
        setBarcodeCameraStatus(`อ่านจากรูปสำเร็จ: ${codes[0].rawValue}`);
        lookupBarcodePayload(codes[0].rawValue, true);
        showToast("อ่านบาร์โค้ดจากรูปภาพสำเร็จ");
      } else {
        setBarcodeCameraStatus("ไม่พบบาร์โค้ดในรูปภาพที่เลือก", true);
        showToast("ไม่พบบาร์โค้ดในรูปภาพ", "error");
      }
    } catch (err) {
      setBarcodeCameraStatus("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้", true);
    } finally {
      e.target.value = "";
    }
  });

  el.barcodeResultContainer.addEventListener("click", async (e) => {
    const verifyBtn = e.target.closest("button[data-barcode-verify]");
    const unverifyBtn = e.target.closest("button[data-barcode-unverify]");
    const slipBtn = e.target.closest("button[data-barcode-show-slip]");
    const fundSlipBtn = e.target.closest("button[data-barcode-fund-slip]");
    const pdfTxBtn = e.target.closest("button[data-barcode-pdf-tx]");
    const pdfFundBtn = e.target.closest("button[data-barcode-pdf-fund]");
    const openFileBtn = e.target.closest("button[data-barcode-open-file]");

    if (openFileBtn) {
      openFilePreviewById(openFileBtn.dataset.barcodeOpenFile);
      return;
    }

    if (pdfTxBtn) {
      const tx = state.transactions.find((t) => t.id === pdfTxBtn.dataset.barcodePdfTx);
      if (tx) downloadBarcodeCheckPdf({ kind: "tx", tx });
      return;
    }

    if (pdfFundBtn) {
      const fund = state.funds.find((f) => f.id === pdfFundBtn.dataset.barcodePdfFund);
      if (fund) downloadBarcodeCheckPdf({ kind: "fund", fund });
      return;
    }

    if (fundSlipBtn) {
      const fund = state.funds.find((f) => f.id === fundSlipBtn.dataset.barcodeFundSlip);
      if (fund) {
        const fTxs = state.transactions.filter((t) => t.fundId === fund.id);
        const fIn = fTxs.filter((t) => t.type === "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const fOut = fTxs.filter((t) => t.type !== "donor_in").reduce((s, t) => s + (Number(t.amount) || 0), 0);
        openBarcodeSlipModal({
          kind: "fund",
          fund: { code: fund.id, name: fund.name, totalIn: fIn, totalOut: fOut, balance: fIn - fOut }
        });
      }
      return;
    }

    if (verifyBtn) {
      const tx = state.transactions.find((t) => t.id === verifyBtn.dataset.barcodeVerify);
      if (!tx) return;
      tx.verifiedAt = nowStampThai();
      saveState();
      await cloudExec(() => window.SupabaseSync.upsertTransaction(tx), "อัปเดตสถานะเช็คไม่สำเร็จ");
      spawnDollarBurst(verifyBtn);
      lookupBarcodePayload(lastBarcodeLookupQuery || tx.docNo || tx.id, false);
      showToast("ยืนยันเช็ค / รับเงินเรียบร้อยแล้ว");
    } else if (unverifyBtn) {
      const tx = state.transactions.find((t) => t.id === unverifyBtn.dataset.barcodeUnverify);
      if (!tx) return;
      tx.verifiedAt = "";
      saveState();
      await cloudExec(() => window.SupabaseSync.upsertTransaction(tx), "ยกเลิกสถานะเช็คไม่สำเร็จ");
      lookupBarcodePayload(lastBarcodeLookupQuery || tx.docNo || tx.id, false);
      showToast("ยกเลิกสถานะการเช็คแล้ว");
    } else if (slipBtn) {
      const tx = state.transactions.find((t) => t.id === slipBtn.dataset.barcodeShowSlip);
      if (tx) openBarcodeSlipModal({ kind: "tx", tx });
    }
  });

  // Barcode Modal Events
  el.btnCloseBarcodeModal.addEventListener("click", closeBarcodeSlipModal);
  el.barcodeModal.addEventListener("click", (e) => {
    if (e.target === el.barcodeModal) closeBarcodeSlipModal();
  });
  el.btnDownloadBarcodePng.addEventListener("click", () => {
    const code = (currentBarcodeCode || "barcode").replace(/[^a-zA-Z0-9_-]/g, "_");
    const link = document.createElement("a");
    link.href = el.barcodeSlipCanvas.toDataURL("image/png");
    link.download = `barcode_${code}.png`;
    link.click();
    showToast("ดาวน์โหลดรูปบาร์โค้ดแล้ว");
  });
  el.btnDownloadBarcodePdf.addEventListener("click", downloadBarcodeSlipPdfDirect);
  el.btnPrintBarcodeSlip.addEventListener("click", () => {
    document.body.classList.remove("printing-custom-pdf");
    document.body.classList.add("printing-barcode");
    showToast("เลือกปลายทางเป็น 'บันทึกเป็น PDF / Save as PDF' เพื่อบันทึกไฟล์");
    window.print();
  });
  window.addEventListener("afterprint", () => {
    document.body.classList.remove("printing-barcode");
    document.body.classList.remove("printing-custom-pdf");
  });

  // People Search
  el.peopleSearch.addEventListener("input", (e) => {
    peopleSearchQuery = e.target.value;
    renderPeopleSummary();
  });

  // Exports & Print
  el.btnExportFilteredCsv.addEventListener("click", () => {
    exportTransactionsCsv(getFilteredLedgerTransactions(), "filtered_scholarship_ledger");
  });
  el.btnExportFilteredPdf.addEventListener("click", exportLedgerPdf);
  el.btnExportPeoplePdf.addEventListener("click", exportPeoplePdf);
  el.btnExportPdfQuick.addEventListener("click", exportFullSummaryPdf);
  el.btnSaveWorkFile.addEventListener("click", saveWorkFileToDisk);
  el.btnOpenWorkFile.addEventListener("click", openWorkFileFromDisk);
  el.btnExportCsvQuick.addEventListener("click", () => {
    exportTransactionsCsv(state.transactions, "all_scholarship_ledger");
  });
  el.btnExportCsvAll.addEventListener("click", () => {
    exportTransactionsCsv(state.transactions, "all_scholarship_ledger");
  });
  el.btnExportDonorsCsv.addEventListener("click", exportDonorsSummaryCsv);
  el.btnExportStudentsCsv.addEventListener("click", exportStudentsSummaryCsv);
  el.btnExportReportCsv.addEventListener("click", exportReportCsv);
  el.btnDownloadReportPdf.addEventListener("click", downloadReportPdfDirect);
  el.reportFundSelect.addEventListener("change", renderReport);
  el.btnPrintReport.addEventListener("click", () => {
    document.body.classList.remove("printing-barcode", "printing-custom-pdf");
    showToast("เลือกปลายทางเป็น 'บันทึกเป็น PDF / Save as PDF' เพื่อบันทึกไฟล์");
    window.print();
  });
  el.btnBackupJson.addEventListener("click", exportJsonBackup);

  // Work Files Tab Events
  function setPendingWorkFiles(fileList) {
    pendingWorkFiles = Array.from(fileList || []);
    el.workFileSelectedInfo.textContent = pendingWorkFiles.length
      ? `เลือกแล้ว ${pendingWorkFiles.length} ไฟล์: ${pendingWorkFiles.map((f) => f.name).join(", ")}`
      : "";
  }

  el.workFileInput.addEventListener("change", (e) => setPendingWorkFiles(e.target.files));

  el.filesDropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    el.filesDropZone.classList.add("drag-over");
  });
  el.filesDropZone.addEventListener("dragleave", () => {
    el.filesDropZone.classList.remove("drag-over");
  });
  el.filesDropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    el.filesDropZone.classList.remove("drag-over");
    if (e.dataTransfer && e.dataTransfer.files.length) {
      setPendingWorkFiles(e.dataTransfer.files);
    }
  });

  el.workFileUploadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pendingWorkFiles.length) {
      showToast("กรุณาเลือกไฟล์หรือลากไฟล์มาวางก่อนบันทึก", "error");
      return;
    }
    if (!window.FilesDB) {
      showToast("เบราว์เซอร์ไม่รองรับคลังเก็บไฟล์", "error");
      return;
    }
    const category = el.workFileCategory.value;
    const note = el.workFileNote.value.trim();
    const newRecords = [];
    for (const f of pendingWorkFiles) {
      const rec = {
        id: uid("file"),
        name: f.name,
        mimeType: f.type || "application/octet-stream",
        size: f.size,
        txId: "",
        category,
        note,
        uploadedAt: nowStampThai(),
        blob: f
      };
      await window.FilesDB.saveFile(rec);
      newRecords.push(rec);
    }
    const count = pendingWorkFiles.length;
    pendingWorkFiles = [];
    el.workFileInput.value = "";
    el.workFileNote.value = "";
    el.workFileSelectedInfo.textContent = "";
    if (window.SupabaseSync && window.SupabaseSync.isConnected()) {
      await cloudExec(async () => {
        for (const rec of newRecords) {
          await window.SupabaseSync.uploadFileRecord({
            id: rec.id,
            txId: null,
            file: rec.blob,
            category: rec.category,
            note: rec.note
          });
        }
      }, "อัปโหลดไฟล์ขึ้น Supabase ไม่สำเร็จ");
      await syncFromCloud({ silent: true });
    } else {
      filesCache = await window.FilesDB.listAllFiles();
      renderFilesTab();
    }
    showToast(`เก็บไฟล์งานเข้าคลังเรียบร้อย (${count} ไฟล์)`);
  });

  el.filesSearchInput.addEventListener("input", renderFilesTab);
  el.filesFilterCategory.addEventListener("change", renderFilesTab);

  el.workFilesBody.addEventListener("click", async (e) => {
    const viewBtn = e.target.closest("button[data-file-view]");
    const dlBtn = e.target.closest("button[data-file-dl]");
    const delBtn = e.target.closest("button[data-file-del]");

    if (viewBtn) {
      openFilePreviewById(viewBtn.dataset.fileView);
    } else if (dlBtn) {
      const rec = await resolveFileRecordWithBlob(dlBtn.dataset.fileDl);
      if (rec && rec.blob) triggerBlobDownload(rec.blob, rec.name);
      else showToast("ไม่สามารถดาวน์โหลดไฟล์ได้", "error");
    } else if (delBtn) {
      const id = delBtn.dataset.fileDel;
      const target = filesCache.find((f) => f.id === id);
      if (!confirm(`ยืนยันลบไฟล์ "${target ? target.name : ""}" ออกจากคลัง?`)) return;
      if (window.FilesDB) await window.FilesDB.deleteFile(id);
      await cloudExec(() => window.SupabaseSync.deleteFileRecord(id), "ลบไฟล์บน Supabase ไม่สำเร็จ");
      filesCache = filesCache.filter((f) => f.id !== id);
      renderFilesTab();
      showToast("ลบไฟล์เรียบร้อย");
    }
  });

  // File Preview Modal Events
  el.btnCloseFilePreview.addEventListener("click", closeFilePreviewModal);
  el.filePreviewModal.addEventListener("click", (e) => {
    if (e.target === el.filePreviewModal) closeFilePreviewModal();
  });
  el.btnDownloadPreviewFile.addEventListener("click", () => {
    if (currentPreviewRecord && currentPreviewRecord.blob) {
      triggerBlobDownload(currentPreviewRecord.blob, currentPreviewRecord.name);
    }
  });

  // Settings Forms
  el.officeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    state.officeName = el.settingOfficeName.value.trim() || "ระบบบัญชีทุนการศึกษา";
    state.orgSub = el.settingOrgSub.value.trim();
    saveState();
    await cloudExec(() => window.SupabaseSync.saveSettings(state.officeName, state.orgSub), "บันทึกข้อมูลสำนักงานไม่สำเร็จ");
    renderAll();
    showToast("บันทึกข้อมูลสำนักงานแล้ว");
  });

  el.addFundForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el.newFundName.value.trim();
    if (!name) return;
    if (state.funds.some((f) => f.name.trim().toLowerCase() === name.toLowerCase())) {
      showToast("มีชื่อทุนการศึกษานี้อยู่แล้ว", "error");
      return;
    }
    const newFund = { id: uid("fund"), name };
    state.funds.push(newFund);
    el.newFundName.value = "";
    saveState();
    await cloudExec(() => window.SupabaseSync.upsertFund(newFund), "เพิ่มทุนบน Supabase ไม่สำเร็จ");
    renderAll();
    showToast("เพิ่มรายชื่อทุนเรียบร้อย");
  });

  el.fundsManageList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-del-fund]");
    if (!btn) return;
    const id = btn.dataset.delFund;
    const fund = state.funds.find((f) => f.id === id);
    const linkedTxs = state.transactions.filter((t) => t.fundId === id);

    if (linkedTxs.length > 0) {
      const ok = confirm(
        `ทุน "${fund ? fund.name : ""}" มีรายการรับ-จ่ายอยู่ ${linkedTxs.length} รายการ\nหากลบทุนนี้ รายการรับ-จ่ายทั้งหมดของทุนนี้จะถูกลบไปด้วย ยืนยันลบหรือไม่?`
      );
      if (!ok) return;
      state.transactions = state.transactions.filter((t) => t.fundId !== id);
      if (window.FilesDB) {
        for (const tx of linkedTxs) {
          await window.FilesDB.deleteFilesByTx(tx.id);
        }
        filesCache = await window.FilesDB.listAllFiles();
      }
    }

    state.funds = state.funds.filter((f) => f.id !== id);
    saveState();
    await cloudExec(async () => {
      for (const tx of linkedTxs) {
        await window.SupabaseSync.deleteTransaction(tx.id);
      }
      await window.SupabaseSync.deleteFund(id);
    }, "ลบทุนบน Supabase ไม่สำเร็จ");
    renderAll();
    showToast(linkedTxs.length > 0 ? `ลบทุนและรายการที่เกี่ยวข้อง ${linkedTxs.length} รายการแล้ว` : "ลบรายชื่อทุนแล้ว");
  });

  el.addAccountForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el.newAccName.value.trim();
    const openingBalance = round2(Number(el.newAccOpening.value) || 0);
    if (!name) return;
    const newAcc = { id: uid("acc"), name, openingBalance };
    state.accounts.push(newAcc);
    el.newAccName.value = "";
    el.newAccOpening.value = "0";
    saveState();
    await cloudExec(() => window.SupabaseSync.upsertAccount(newAcc), "เพิ่มบัญชีบน Supabase ไม่สำเร็จ");
    renderAll();
    showToast("เพิ่มบัญชีรับ-จ่ายเงินแล้ว");
  });

  el.accountsManageList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-del-acc]");
    if (!btn) return;
    const id = btn.dataset.delAcc;
    if (state.accounts.length <= 1) {
      showToast("ต้องมีบัญชีอย่างน้อย 1 บัญชี", "error");
      return;
    }
    const acc = state.accounts.find((a) => a.id === id);
    const linkedTxs = state.transactions.filter((t) => t.accountId === id);
    const fallbackAcc = state.accounts.find((a) => a.id !== id);

    if (linkedTxs.length > 0 && fallbackAcc) {
      const ok = confirm(
        `บัญชี "${acc ? acc.name : ""}" มีรายการเดินบัญชีอยู่ ${linkedTxs.length} รายการ\nต้องการลบบัญชีนี้และย้ายรายการทั้งหมดไปที่บัญชี "${fallbackAcc.name}" หรือไม่?`
      );
      if (!ok) return;
      state.transactions.forEach((t) => {
        if (t.accountId === id) t.accountId = fallbackAcc.id;
      });
    }

    state.accounts = state.accounts.filter((a) => a.id !== id);
    saveState();
    await cloudExec(async () => {
      for (const tx of linkedTxs) {
        await window.SupabaseSync.upsertTransaction(tx);
      }
      await window.SupabaseSync.deleteAccount(id);
    }, "ลบบัญชีบน Supabase ไม่สำเร็จ");
    renderAll();
    showToast("ลบบัญชีเรียบร้อย");
  });

  el.btnRestoreJson.addEventListener("click", () => {
    const file = el.importJsonFile.files[0];
    if (!file) {
      showToast("กรุณาเลือกไฟล์ .json ก่อนนำเข้า", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const ok = await restoreFromPortableWorkBundle(reader.result);
        if (ok) {
          el.importJsonFile.value = "";
          showToast("กู้คืนข้อมูลและไฟล์แนบสำเร็จ");
        }
      } catch (err) {
        showToast("ไฟล์สำรองไม่ถูกต้องหรือไม่สามารถอ่านได้", "error");
      }
    };
    reader.readAsText(file, "UTF-8");
  });

  el.btnLoadSampleData.addEventListener("click", async () => {
    if (!confirm("ต้องการโหลดข้อมูลตัวอย่างใหม่ใช่หรือไม่? ข้อมูลปัจจุบันจะถูกแทนที่")) return;
    state = createInitialState(true);
    saveState();
    if (window.FilesDB) {
      await window.FilesDB.clearAllFiles();
      filesCache = [];
    }
    await cloudExec(() => window.SupabaseSync.replaceAllCloudData(state, []), "บันทึกข้อมูลตัวอย่างขึ้น Supabase ไม่สำเร็จ");
    renderAll();
    showToast("โหลดข้อมูลตัวอย่างเรียบร้อย");
  });

  el.btnResetAllData.addEventListener("click", async () => {
    if (!confirm("คำเตือน: ต้องการล้างรายการบัญชีและไฟล์แนบทั้งหมดใช่หรือไม่? แนะนำให้บันทึกไฟล์งาน (.json) ก่อน")) return;
    state = createInitialState(false);
    saveState();
    if (window.FilesDB) {
      await window.FilesDB.clearAllFiles();
      filesCache = [];
    }
    await cloudExec(() => window.SupabaseSync.replaceAllCloudData(state, []), "ล้างข้อมูลบน Supabase ไม่สำเร็จ");
    renderAll();
    showToast("ล้างข้อมูลทั้งหมดแล้ว");
  });

  if (el.btnSyncCloudNow) {
    el.btnSyncCloudNow.addEventListener("click", () => syncFromCloud({ silent: false }));
  }

  if (el.btnPushLocalToCloud) {
    el.btnPushLocalToCloud.addEventListener("click", async () => {
      const ok = await pushLocalStateToCloud({ confirmFirst: true });
      if (ok) showToast("ส่งข้อมูลขึ้น Supabase เรียบร้อยแล้ว");
    });
  }

  window.addEventListener("focus", () => {
    if (window.SupabaseSync && window.SupabaseSync.isConnected()) {
      syncFromCloud({ silent: true });
    }
  });

  function lockAppScreen() {
    try {
      sessionStorage.removeItem(AUTH_PIN_KEY);
    } catch {}
    if (cloudPollTimer) {
      clearInterval(cloudPollTimer);
      cloudPollTimer = null;
    }
    if (window.SupabaseSync) {
      window.SupabaseSync.disconnect();
    }
    setCloudStatus("offline", "ล็อกหน้าจอแล้ว");
    if (!el.authLockOverlay) return;
    closeMobileSidebar();
    el.authPasswordInput.value = "";
    el.authPasswordInput.type = "password";
    el.authLockError.classList.add("hidden");
    el.authLockOverlay.classList.remove("hidden", "unlocking");
    setTimeout(() => el.authPasswordInput.focus(), 60);
    showToast("ล็อกหน้าจอเรียบร้อย");
  }

  function showLockError(msg) {
    el.authLockError.textContent = msg;
    el.authLockError.classList.remove("hidden");
    const card = el.authLockOverlay.querySelector(".auth-lock-card");
    if (card) {
      card.classList.remove("shake");
      void card.offsetWidth;
      card.classList.add("shake");
    }
  }

  function hideLockOverlaySmoothly() {
    el.authLockError.classList.add("hidden");
    el.authLockOverlay.classList.add("unlocking");
    setTimeout(() => {
      el.authLockOverlay.classList.add("hidden");
      el.authLockOverlay.classList.remove("unlocking");
      el.authPasswordInput.value = "";
      el.authPasswordInput.type = "password";
    }, 220);
  }

  async function initAuthLock() {
    if (!el.authLockOverlay || !el.authLockForm) return;
    const submitBtn = el.authLockForm.querySelector(".auth-submit-btn");

    let savedPin = "";
    try {
      savedPin = sessionStorage.getItem(AUTH_PIN_KEY) || "";
    } catch {}

    if (savedPin && window.SupabaseSync) {
      const res = await window.SupabaseSync.verifyAndConnect(savedPin);
      if (res.ok) {
        el.authLockOverlay.classList.add("hidden");
        await syncAfterUnlock();
      } else {
        el.authLockOverlay.classList.remove("hidden");
        setTimeout(() => el.authPasswordInput.focus(), 80);
      }
    } else {
      el.authLockOverlay.classList.remove("hidden");
      setTimeout(() => el.authPasswordInput.focus(), 80);
    }

    el.btnToggleLockPw.addEventListener("click", () => {
      const nextType = el.authPasswordInput.type === "password" ? "text" : "password";
      el.authPasswordInput.type = nextType;
      el.authPasswordInput.focus();
    });

    el.authPasswordInput.addEventListener("input", () => {
      el.authLockError.classList.add("hidden");
    });

    el.authLockForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const entered = (el.authPasswordInput.value || "").trim();
      if (!entered) {
        showLockError("กรุณากรอกรหัสผ่าน");
        el.authPasswordInput.focus();
        return;
      }

      if (!window.SupabaseSync) {
        showLockError("ไม่พบตัวเชื่อมต่อ Supabase กรุณารีเฟรชหน้าเว็บ");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "กำลังตรวจสอบกับฐานข้อมูล...";
      }

      const res = await window.SupabaseSync.verifyAndConnect(entered);

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "เข้าใช้งานระบบ";
      }

      if (res.ok) {
        try {
          sessionStorage.setItem(AUTH_PIN_KEY, entered);
        } catch {}
        hideLockOverlaySmoothly();
        await syncAfterUnlock();
        spawnDollarBurst();
        showToast("เข้าสู่ระบบและเชื่อมต่อ Supabase เรียบร้อย");
      } else if (res.reason === "schema_not_ready") {
        showLockError("ยังไม่ได้สร้างตารางใน Supabase กรุณานำไฟล์ supabase_schema.sql ไปวางรันใน SQL Editor ก่อน 1 ครั้ง");
      } else if (res.reason === "no_sdk" || res.reason === "network_or_rpc") {
        showLockError("ไม่สามารถติดต่อ Supabase ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
      } else {
        showLockError("รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง");
        el.authPasswordInput.select();
        el.authPasswordInput.focus();
      }
    });

    if (el.btnLockApp) {
      el.btnLockApp.addEventListener("click", lockAppScreen);
    }
  }

  // Initial Render
  initAuthLock();
  initFloatingCurrency();
  initInteractiveEffects();
  renderAll();
  refreshFilesCache();
})();
