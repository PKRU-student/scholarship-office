(function (global) {
  "use strict";

  const SUPABASE_URL = "https://gftyvgbpvxiucwkpxoya.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_CX6AwSpEiS-DMaOugoa98Q_8wYHerpP";
  const MAX_CLOUD_FILE_BYTES = 8 * 1024 * 1024; // 8 MB per attachment

  const CLIENT_INSTANCE_ID = "cli_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);

  let client = null;
  let activePasscode = "";
  let syncChannel = null;
  let isChannelSubscribed = false;

  function hasSdk() {
    return Boolean(global.supabase && typeof global.supabase.createClient === "function");
  }

  function createBaseClient() {
    if (!hasSdk()) {
      throw new Error("ไม่สามารถโหลดไลบรารี Supabase ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต");
    }
    return global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    });
  }

  function isMissingSchemaError(err) {
    const msg = String(err?.message || err?.details || "").toLowerCase();
    const code = String(err?.code || "");
    return (
      code === "42P01" ||
      code === "42883" ||
      code === "PGRST202" ||
      code === "PGRST205" ||
      msg.includes("could not find the function") ||
      msg.includes("could not find the table") ||
      msg.includes("does not exist")
    );
  }

  async function verifyAndConnect(pin) {
    const cleaned = String(pin || "").trim();
    if (!cleaned) return { ok: false, reason: "empty" };
    if (!hasSdk()) return { ok: false, reason: "no_sdk" };

    const tempClient = createBaseClient();
    try {
      const { data, error } = await tempClient.rpc("verify_office_passcode", { pin: cleaned });
      if (error) {
        if (isMissingSchemaError(error)) {
          return { ok: false, reason: "schema_not_ready", error };
        }
        return { ok: false, reason: "network_or_rpc", error };
      }
      if (data === true) {
        client = tempClient;
        activePasscode = cleaned;
        return { ok: true };
      }
      return { ok: false, reason: "invalid_passcode" };
    } catch (err) {
      return { ok: false, reason: "network_or_rpc", error: err };
    }
  }

  function disconnect() {
    if (syncChannel && client) {
      try {
        client.removeChannel(syncChannel);
      } catch {}
    }
    syncChannel = null;
    isChannelSubscribed = false;
    client = null;
    activePasscode = "";
  }

  function isConnected() {
    return Boolean(client && activePasscode);
  }

  function ensureClient() {
    if (!client || !activePasscode) throw new Error("ยังไม่ได้เชื่อมต่อฐานข้อมูล Supabase");
    return client;
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || "");
        const idx = res.indexOf(",");
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(reader.error || new Error("แปลงไฟล์ไม่สำเร็จ"));
      reader.readAsDataURL(blob);
    });
  }

  function base64ToBlob(base64, mimeType) {
    const binStr = atob(base64 || "");
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType || "application/octet-stream" });
  }

  function mapTxRowToApp(r) {
    return {
      id: r.id,
      type: r.tx_type,
      date: r.tx_date,
      docNo: r.doc_no || "",
      fundId: r.fund_id,
      accountId: r.account_id,
      amount: Number(r.amount) || 0,
      donorName: r.donor_name || "",
      donorDetail: r.donor_detail || "",
      disburseTitle: r.disburse_title || "",
      disburseNote: r.disburse_note || "",
      note: r.note || "",
      verifiedAt: r.verified_at || ""
    };
  }

  function mapAppTxToRow(tx) {
    return {
      id: tx.id,
      tx_type: tx.type,
      tx_date: tx.date,
      doc_no: tx.docNo || "",
      fund_id: tx.fundId,
      account_id: tx.accountId,
      amount: Number(tx.amount) || 0,
      donor_name: tx.donorName || "",
      donor_detail: tx.donorDetail || "",
      disburse_title: tx.disburseTitle || "",
      disburse_note: tx.disburseNote || "",
      note: tx.note || "",
      verified_at: tx.verifiedAt || ""
    };
  }

  function mapFileRowToApp(r) {
    const iso = r.created_at || new Date().toISOString();
    return {
      id: r.id,
      txId: r.tx_id || null,
      name: r.name,
      category: r.category || "other",
      mimeType: r.mime_type || "application/octet-stream",
      size: Number(r.size_bytes) || 0,
      note: r.note || "",
      createdAt: iso,
      uploadedAt: new Date(iso).toLocaleString("th-TH"),
      blob: null
    };
  }

  async function fetchAllData() {
    const sb = ensureClient();
    const { data, error } = await sb.rpc("office_get_all", { pin: activePasscode });
    if (error) throw error;

    const payload = data || {};
    return {
      officeName: payload.settings?.office_name || "ระบบบัญชีทุนการศึกษา",
      orgSub: payload.settings?.org_sub || "สำนักงานฝ่ายทุนการศึกษา",
      funds: (payload.funds || []).map((f) => ({ id: f.id, name: f.name })),
      accounts: (payload.accounts || []).map((a) => ({
        id: a.id,
        name: a.name,
        openingBalance: Number(a.opening_balance) || 0
      })),
      transactions: (payload.transactions || []).map(mapTxRowToApp),
      files: (payload.files || []).map(mapFileRowToApp)
    };
  }

  async function saveSettings(officeName, orgSub) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_save_settings", {
      pin: activePasscode,
      p_office_name: officeName || "ระบบบัญชีทุนการศึกษา",
      p_org_sub: orgSub || ""
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function upsertFund(fund) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_upsert_fund", {
      pin: activePasscode,
      p_id: fund.id,
      p_name: fund.name
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function deleteFund(fundId) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_delete_fund", {
      pin: activePasscode,
      p_id: fundId
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function upsertAccount(acc) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_upsert_account", {
      pin: activePasscode,
      p_id: acc.id,
      p_name: acc.name,
      p_opening: Number(acc.openingBalance) || 0
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function deleteAccount(accId, fallbackId = null) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_delete_account", {
      pin: activePasscode,
      p_id: accId,
      p_fallback_id: fallbackId
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function upsertTransaction(tx) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_upsert_tx", {
      pin: activePasscode,
      p_tx: mapAppTxToRow(tx)
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function deleteTransaction(txId) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_delete_tx", {
      pin: activePasscode,
      p_id: txId
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function uploadFileRecord({ id, txId = null, file, category = "other", note = "", createdAt = null }) {
    const sb = ensureClient();
    if (file.size > MAX_CLOUD_FILE_BYTES) {
      throw new Error(`ไฟล์ "${file.name}" มีขนาดเกิน 8 MB กรุณาย่อขนาดไฟล์ก่อนอัปโหลด`);
    }
    const base64 = await blobToBase64(file);
    const metaRow = {
      id,
      tx_id: txId || "",
      name: file.name,
      category: category || "other",
      mime_type: file.type || "application/octet-stream",
      size_bytes: file.size || 0,
      note: note || "",
      created_at: createdAt || new Date().toISOString()
    };
    const { error } = await sb.rpc("office_upload_file", {
      pin: activePasscode,
      p_file: metaRow,
      p_data_base64: base64
    });
    if (error) throw error;
    notifyOtherUsers();
    return {
      ...mapFileRowToApp(metaRow),
      blob: file
    };
  }

  async function fetchFileBlob(fileId, mimeType) {
    const sb = ensureClient();
    const { data, error } = await sb.rpc("office_get_file_data", {
      pin: activePasscode,
      p_file_id: fileId
    });
    if (error) throw error;
    return base64ToBlob(data || "", mimeType);
  }

  async function deleteFileRecord(fileId) {
    const sb = ensureClient();
    const { error } = await sb.rpc("office_delete_file", {
      pin: activePasscode,
      p_file_id: fileId
    });
    if (error) throw error;
    notifyOtherUsers();
  }

  async function replaceAllCloudData(appState, filesList = []) {
    const sb = ensureClient();
    const bundle = {
      office_name: appState.officeName || "ระบบบัญชีทุนการศึกษา",
      org_sub: appState.orgSub || "",
      funds: (appState.funds || []).map((f) => ({ id: f.id, name: f.name })),
      accounts: (appState.accounts || []).map((a) => ({
        id: a.id,
        name: a.name,
        opening_balance: Number(a.openingBalance) || 0
      })),
      transactions: (appState.transactions || []).map(mapAppTxToRow)
    };
    const { error } = await sb.rpc("office_replace_all", {
      pin: activePasscode,
      p_bundle: bundle
    });
    if (error) throw error;

    for (const f of filesList || []) {
      const blob = f.blob || (f.dataBase64 ? base64ToBlob(f.dataBase64, f.mimeType) : null);
      if (!blob || blob.size > MAX_CLOUD_FILE_BYTES) continue;
      const base64 = f.dataBase64 || (await blobToBase64(blob));
      const { error: upErr } = await sb.rpc("office_upload_file", {
        pin: activePasscode,
        p_file: {
          id: f.id,
          tx_id: f.txId || "",
          name: f.name,
          category: f.category || "other",
          mime_type: f.mimeType || "application/octet-stream",
          size_bytes: f.size || blob.size || 0,
          note: f.note || "",
          created_at: f.createdAt || new Date().toISOString()
        },
        p_data_base64: base64
      });
      if (upErr) throw upErr;
    }

    notifyOtherUsers();
  }

  function subscribeSyncBroadcast(onRemoteChange, onStatusChange) {
    if (!client) return;
    if (syncChannel) {
      try {
        client.removeChannel(syncChannel);
      } catch {}
    }
    isChannelSubscribed = false;
    syncChannel = client.channel("scholarship-office-sync");
    syncChannel
      .on("broadcast", { event: "office_sync" }, (msg) => {
        if (msg?.payload?.senderId === CLIENT_INSTANCE_ID) return;
        if (typeof onRemoteChange === "function") onRemoteChange();
      })
      .subscribe((status) => {
        isChannelSubscribed = status === "SUBSCRIBED";
        if (typeof onStatusChange === "function") onStatusChange(status);
      });
  }

  function notifyOtherUsers() {
    if (!syncChannel || !isChannelSubscribed) return;
    try {
      syncChannel.send({
        type: "broadcast",
        event: "office_sync",
        payload: { senderId: CLIENT_INSTANCE_ID, ts: Date.now() }
      });
    } catch {}
  }

  global.SupabaseSync = {
    SUPABASE_URL,
    MAX_CLOUD_FILE_BYTES,
    isMissingSchemaError,
    verifyAndConnect,
    disconnect,
    isConnected,
    fetchAllData,
    saveSettings,
    upsertFund,
    deleteFund,
    upsertAccount,
    deleteAccount,
    upsertTransaction,
    deleteTransaction,
    uploadFileRecord,
    fetchFileBlob,
    deleteFileRecord,
    replaceAllCloudData,
    subscribeSyncBroadcast
  };
})(window);
