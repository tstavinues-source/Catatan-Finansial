/**
 * Lapisan data Supabase AuraFi — pengganti Firebase Auth + RTDB
 * (proyek lama agrivision-574be ditutup permanen 10 Des 2026).
 *
 * Prinsip: bentuk data di AuraState TIDAK berubah (transaksi, dompet,
 * settings, goals memakai nama field warisan) supaya seluruh UI berperilaku
 * sama; pemetaan ke kolom Postgres `aurafi` hidup di supabase-mappers.js.
 * Keamanan: hanya kunci anon publik yang ada di aplikasi; RLS Postgres yang
 * menjaga data per pemilik buku. Kunci service_role tidak pernah ke sini.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

import { SUPABASE_CONFIG, APP_CONFIG } from '../config/constants.js';
import { Logger } from '../core/logger.js';
import { AuraState } from '../core/state.js';
import { AuraUtils } from '../core/utils.js';
import {
    VALID_TIPE, DEFAULT_KELOMPOK, isUuid, normalizeMonthKey,
    legacyTrxToRow, legacyItemsToRows, rowToLegacyTrx,
    walletRowToLegacy, legacyWalletToRow,
    categoryRowToLegacy,
    goalRowToLegacy, legacyGoalToRow,
    billRowToLegacy, legacyBillToRow,
    debtRowToLegacy, legacyDebtToRow,
    archiveRowToLegacy, legacyArchiveToRow,
    settingsRowToLegacy
} from './supabase-mappers.js';

Logger.info('Core', 'Menginisialisasi Supabase...');

const sb = createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey, {
    db: { schema: 'aurafi' },
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
AuraState.instances.supabase = sb;
AuraState.instances.auth = sb.auth;

// Konteks pemetaan id warisan <-> uuid Postgres untuk buku aktif.
const ctx = {
    bookId: null,
    profile: null,
    walletUuidByLegacy: new Map(),
    walletLegacyByUuid: new Map(),
    categoryUuidByName: new Map(),   // lower(name) -> uuid (sistem + buku)
    categoryNameByUuid: new Map(),
    categoryLegacyByUuid: new Map(),
    categoryUuidByLegacy: new Map(),
    trxUuidByLegacy: new Map(),
    trxLegacyByUuid: new Map(),
    goalUuidByLegacy: new Map(),
    debtUuidByLegacy: new Map(),
    billUuidByLegacy: new Map(),
    archiveUuidByLegacy: new Map()
};

let isInitialLoadComplete = false;
let initialDataArrived = { transactions: false, settings: false, goals: false, debts: false };
let pollTimer = null;
let currentUserId = null;

// Nomor rekening versi aman (20 Des 2026): hanya last4 yang di-cache
// di memori modul ini (tidak pernah masuk AuraState.data, jadi tidak
// ikut ekspor/backup dan tidak terbaca konektor MCP). Nomor penuh
// tidak di-cache di mana pun; diambil segar saat user menekan Lihat.
let acctLast4Cache = null;      // { legacyWalletId: last4 } | null = belum diambil
let acctLast4Promise = null;

const forceUIRender = () => {
    const renderers = ['renderDashboard', 'renderTransactions', 'renderAnalytics', 'renderBudgets', 'renderTrash', 'renderDebts'];
    renderers.forEach(fn => {
        try {
            if (typeof window[fn] === 'function') window[fn]();
        } catch (e) {
            console.warn(`Peringatan: Render tertahan di modul ${fn}`);
        }
    });
    if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
};

const smartRender = () => {
    if (!isInitialLoadComplete) {
        if (initialDataArrived.transactions && initialDataArrived.settings && initialDataArrived.goals && initialDataArrived.debts) {
            isInitialLoadComplete = true;
            if (typeof window.hideLoading === 'function') window.hideLoading();
        } else {
            return;
        }
    }
    requestAnimationFrame(() => forceUIRender());
};

function hideAuthGate() {
    const g = document.getElementById('auth-gate');
    if (!g) return;
    g.classList.add('opacity-0', 'pointer-events-none');
    setTimeout(function () { if (g.parentNode) g.remove(); }, 400);
}
setTimeout(function () {
    const m = document.getElementById('auth-gate-msg');
    if (m && document.getElementById('auth-gate')) {
        m.textContent = 'Koneksi lambat — periksa internet, lalu coba buka ulang aplikasinya.';
        m.classList.remove('animate-pulse');
    }
}, 10000);

function fail(error, konteks) {
    const msg = (error && (error.message || error.error_description)) || String(error || 'galat tak dikenal');
    throw new Error(konteks ? `${konteks}: ${msg}` : msg);
}

// ============================================================================
// PEMUATAN DATA (pengganti listener realtime RTDB: muat awal + polling)
// ============================================================================

async function ensureProfileAndBook(user) {
    const { data: profile, error: pErr } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (pErr) fail(pErr, 'Memuat profil');
    let prof = profile;
    if (!prof) {
        const meta = user.user_metadata || {};
        const { data, error } = await sb.from('profiles')
            .insert({ id: user.id, nickname: meta.nickname || null, full_name: meta.full_name || null, default_currency: 'JPY' })
            .select('*').single();
        if (error) fail(error, 'Membuat profil');
        prof = data;
    }
    ctx.profile = prof;

    const { data: books, error: bErr } = await sb.from('books').select('*').eq('owner_id', user.id).order('created_at', { ascending: true });
    if (bErr) fail(bErr, 'Memuat buku');
    let book = books && books[0];
    if (!book) {
        const { data, error } = await sb.from('books')
            .insert({ owner_id: user.id, name: 'Buku Utama', currency: prof.default_currency || 'JPY' })
            .select('*').single();
        if (error) fail(error, 'Membuat buku');
        book = data;
    }
    ctx.bookId = book.id;
    ctx.bookCurrency = book.currency || 'JPY';
    // UID Firebase lama (jejak migrasi): bahan dekripsi kunci AI warisan
    // yang terenkripsi dengan UID lama — dipakai key-crypto sebagai
    // cadangan dekripsi sebelum migrasi malas ke UID Supabase.
    AuraState.user.legacyUid = book.legacy_uid || null;

    const { data: settingsRow } = await sb.from('settings').select('book_id').eq('book_id', book.id).maybeSingle();
    if (!settingsRow) {
        await sb.from('settings').insert({ book_id: book.id, currency: book.currency || 'JPY', extra: {} });
    }
    const kelompokRows = DEFAULT_KELOMPOK.map(name => ({ book_id: book.id, name, is_custom: false }));
    await sb.from('book_kelompok').upsert(kelompokRows, { onConflict: 'book_id,name', ignoreDuplicates: true });
    return book;
}

async function loadCategories() {
    const { data, error } = await sb.from('categories').select('*')
        .or(`book_id.is.null,book_id.eq.${ctx.bookId}`);
    if (error) fail(error, 'Memuat kategori');
    ctx.categoryUuidByName.clear();
    ctx.categoryNameByUuid.clear();
    ctx.categoryLegacyByUuid.clear();
    ctx.categoryUuidByLegacy.clear();
    const custom = {};
    const bookRows = [];
    (data || []).forEach(row => {
        ctx.categoryUuidByName.set(row.name.trim().toLowerCase(), row.id);
        ctx.categoryNameByUuid.set(row.id, row.name);
        if (row.book_id) {
            bookRows.push(row);
            if (row.legacy_id) {
                ctx.categoryLegacyByUuid.set(row.id, row.legacy_id);
                ctx.categoryUuidByLegacy.set(row.legacy_id, row.id);
            }
        }
    });
    bookRows.forEach(row => {
        const key = row.legacy_id || row.id;
        custom[key] = categoryRowToLegacy(row, ctx.categoryLegacyByUuid);
    });
    return custom;
}

async function loadMappings() {
    const { data, error } = await sb.from('category_mappings').select('*').eq('book_id', ctx.bookId);
    if (error) fail(error, 'Memuat pemetaan kategori');
    const map = {};
    (data || []).forEach(r => {
        const name = ctx.categoryNameByUuid.get(r.category_id);
        if (name) map[r.alias] = name;
    });
    return map;
}

async function loadKelompok() {
    const { data, error } = await sb.from('book_kelompok').select('*').eq('book_id', ctx.bookId);
    if (error) fail(error, 'Memuat kelompok');
    return (data || []).filter(r => r.is_custom).map(r => r.name);
}

async function loadWallets() {
    const { data, error } = await sb.from('wallets').select('*').eq('book_id', ctx.bookId).order('sort_order', { ascending: true });
    if (error) fail(error, 'Memuat dompet');
    ctx.walletUuidByLegacy.clear();
    ctx.walletLegacyByUuid.clear();
    const map = {};
    (data || []).forEach(row => {
        const legacy = walletRowToLegacy(row);
        map[legacy.id] = legacy;
        ctx.walletUuidByLegacy.set(legacy.id, row.id);
        ctx.walletLegacyByUuid.set(row.id, legacy.id);
    });
    AuraState.data.wallets = map;
    if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
    if (typeof window.populateRecurringWalletSelect === 'function') window.populateRecurringWalletSelect();
    if (typeof window.renderRecurringUIForBudget === 'function') window.renderRecurringUIForBudget();
    return map;
}

async function loadTransactions() {
    const { data, error } = await sb.from('transactions')
        .select('*, transaction_items(*)')
        .eq('book_id', ctx.bookId)
        .order('tanggal', { ascending: false })
        .order('created_at', { ascending: false });
    if (error) fail(error, 'Memuat transaksi');
    ctx.trxUuidByLegacy.clear();
    ctx.trxLegacyByUuid.clear();
    const activeArr = [];
    const trashArr = [];
    (data || []).forEach(row => {
        const trx = rowToLegacyTrx(row, ctx);
        ctx.trxUuidByLegacy.set(trx.id, row.id);
        ctx.trxLegacyByUuid.set(row.id, trx.id);
        if (trx.is_deleted) trashArr.push(trx);
        else activeArr.push(trx);
    });
    activeArr.sort((a, b) => new Date(b.tanggal || b.createdAt) - new Date(a.tanggal || a.createdAt));
    trashArr.sort((a, b) => new Date(b.deletedAt || b.createdAt) - new Date(a.deletedAt || a.createdAt));
    AuraState.data.transactions = activeArr;
    AuraState.data.trash = trashArr;
    initialDataArrived.transactions = true;
}

async function loadGoals() {
    const { data, error } = await sb.from('goals').select('*').eq('book_id', ctx.bookId).eq('is_deleted', false);
    if (error) fail(error, 'Memuat tujuan');
    ctx.goalUuidByLegacy.clear();
    AuraState.data.goals = (data || []).map(row => {
        const g = goalRowToLegacy(row);
        ctx.goalUuidByLegacy.set(g.id, row.id);
        return g;
    });
    initialDataArrived.goals = true;
}

async function loadDebts() {
    const { data, error } = await sb.from('debts').select('*').eq('book_id', ctx.bookId);
    if (error) fail(error, 'Memuat utang-piutang');
    ctx.debtUuidByLegacy.clear();
    const debts = data || [];
    let payments = [];
    if (debts.length) {
        const { data: pays, error: payErr } = await sb.from('debt_payments').select('*')
            .in('debt_id', debts.map(d => d.id));
        if (payErr) fail(payErr, 'Memuat pembayaran utang');
        payments = pays || [];
    }
    AuraState.data.debts = debts.map(row => {
        const d = debtRowToLegacy(row, payments.filter(p => p.debt_id === row.id), ctx);
        ctx.debtUuidByLegacy.set(d.id, row.id);
        return d;
    }).filter(d => !d.is_deleted)
      .sort((a, b) => new Date(b.createdAt || b.tanggal_mulai || 0) - new Date(a.createdAt || a.tanggal_mulai || 0));
    initialDataArrived.debts = true;
}

async function loadRecurring() {
    const { data, error } = await sb.from('recurring_bills').select('*').eq('book_id', ctx.bookId).eq('is_active', true);
    if (error) fail(error, 'Memuat tagihan berulang');
    ctx.billUuidByLegacy.clear();
    const map = {};
    (data || []).forEach(row => {
        const key = row.legacy_id || row.id;
        map[key] = billRowToLegacy(row, ctx.walletLegacyByUuid);
        ctx.billUuidByLegacy.set(key, row.id);
    });
    return map;
}

async function loadSettings() {
    const [customCategories, categoryMappings, recurringPayments, customKelompok] = await Promise.all([
        loadCategories(), loadMappings(), loadRecurring(), loadKelompok()
    ]);
    const { data: row, error } = await sb.from('settings').select('*').eq('book_id', ctx.bookId).maybeSingle();
    if (error) fail(error, 'Memuat pengaturan');
    const settings = settingsRowToLegacy(row, ctx.profile, { customCategories, categoryMappings, recurringPayments, customKelompok });
    AuraState.data.settings = settings;

    if (settings.monthlyBudget && settings.monthlyBudget.limit !== undefined) {
        AuraState.data.monthlyBudget = settings.monthlyBudget.limit;
        AuraState.data.monthlyBudgetCurrency = settings.monthlyBudget.currency || settings.currency || null;
    }
    // Kunci cap mata uang (perbaikan 2026-11-21 di lapisan lama): limit dan
    // tagihan rutin tanpa cap denominasi dicap sekali dengan mata uang buku
    // agar pindah kurs tampilan tidak mengganti denominasinya diam-diam.
    const bookCurr = (settings.currency === 'IDR' || settings.currency === 'JPY') ? settings.currency : null;
    if (bookCurr) {
        const capUpdates = {};
        if (settings.monthlyBudget && settings.monthlyBudget.limit !== undefined && !settings.monthlyBudget.currency) {
            capUpdates['monthlyBudget/currency'] = bookCurr;
        }
        Object.entries(settings.recurringPayments || {}).forEach(([rpId, rp]) => {
            if (rp && !rp.currency) capUpdates[`recurringPayments/${rpId}/currency`] = bookCurr;
        });
        if (Object.keys(capUpdates).length) {
            SupabaseService.updateSettings(capUpdates).catch(err => Logger.warn('Supabase', 'Gagal mengunci cap mata uang', err));
        }
    }
    if (settings.groqApiKeys && typeof settings.groqApiKeys === 'object') {
        AuraState.data.groqKeys = Object.keys(settings.groqApiKeys).map(key => ({ id: key, ...settings.groqApiKeys[key] }));
        if (typeof window.renderGroqKeysUI === 'function') window.renderGroqKeysUI();
        if (typeof window.renderGeminiKeysUI === 'function') window.renderGeminiKeysUI();
    }
    if (settings.profile) {
        AuraUtils.safeDOM('user-fullname', el => el.value = settings.profile.fullName || '');
        AuraUtils.safeDOM('user-nickname', el => el.value = settings.profile.nickname || '');
    }
    if (typeof window.renderRecurringUI === 'function') window.renderRecurringUI();
    if (typeof window.renderRecurringUIForBudget === 'function') window.renderRecurringUIForBudget();
    if (typeof window.renderCategoryDropdowns === 'function') window.renderCategoryDropdowns();
    if (typeof window.refreshKelompokSelects === 'function') window.refreshKelompokSelects();
    if (typeof window.updateCycleButtonLabel === 'function') window.updateCycleButtonLabel();
    initialDataArrived.settings = true;
}

async function loadOracleChats() {
    const chats = (AuraState.data.settings && AuraState.data.settings.oracleChats) || [];
    AuraState.data.oracleChats = Array.isArray(chats) ? chats : [];
    if (typeof window.renderOracleChats === 'function') window.renderOracleChats();
}

async function refreshAll() {
    if (!currentUserId || !ctx.bookId) return;
    await loadWallets();
    await Promise.all([loadTransactions(), loadGoals(), loadDebts()]);
    await loadSettings();
    await loadOracleChats();
    smartRender();
}

function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') refreshAll().catch(e => Logger.warn('Sync', 'Polling gagal', e));
    }, 20000);
}
function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}

// ============================================================================
// SIKLUS HIDUP AUTH
// ============================================================================

async function handleSignedIn(user) {
    currentUserId = user.id;
    AuraState.user.uid = user.id;
    AuraState.user.email = user.email || '';
    isInitialLoadComplete = false;
    initialDataArrived = { transactions: false, settings: false, goals: false, debts: false };
    if (typeof window.showLoading === 'function') window.showLoading();
    if (typeof window.closeModal === 'function') window.closeModal('modal-login');
    if (typeof window.switchView === 'function') window.switchView('dashboard');
    hideAuthGate();
    try {
        await ensureProfileAndBook(user);
        await refreshAll();
        startPolling();
    } catch (e) {
        Logger.error('Core', 'Gagal memuat data Supabase.', e);
        if (typeof window.showToast === 'function') window.showToast('Gagal memuat data: ' + e.message, true);
        if (typeof window.hideLoading === 'function') window.hideLoading();
    }
}

function handleSignedOut() {
    currentUserId = null;
    ctx.bookId = null;
    stopPolling();
    AuraState.user.uid = null;
    AuraState.data.transactions = [];
    AuraState.data.settings = {};
    AuraState.data.goals = [];
    AuraState.data.trash = [];
    AuraState.data.wallets = {};
    AuraState.data.oracleChats = [];
    AuraState.data.debts = [];
    isInitialLoadComplete = false;
    if (typeof window.showModal === 'function') window.showModal('modal-login');
    hideAuthGate();
}

sb.auth.onAuthStateChange((event, session) => {
    const user = session && session.user;
    if (user) {
        if (user.id !== currentUserId) handleSignedIn(user);
    } else {
        handleSignedOut();
    }
});

// Pemulihan kata sandi dari tautan email: Supabase mengembalikan sesi
// pemulihan; pengguna diminta sandi baru lewat updateUser.
sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
        const baru = window.prompt('Tulis kata sandi baru untuk akunmu (minimal 6 karakter):');
        if (baru && baru.length >= 6) {
            sb.auth.updateUser({ password: baru }).then(({ error }) => {
                if (typeof window.showToast === 'function') {
                    window.showToast(error ? 'Gagal mengganti sandi: ' + error.message : 'Kata sandi berhasil diganti.', !!error);
                }
            });
        }
    }
});

window.loadRealtimeDatabaseData = function (silent = false) {
    if (AuraState.user.uid) {
        refreshAll().then(() => {
            if (!silent && typeof window.showToast === 'function') window.showToast("Sinkronisasi antarmuka berhasil.");
        }).catch(e => {
            if (!silent && typeof window.showToast === 'function') window.showToast("Sinkronisasi gagal: " + e.message, true);
        });
    }
};

// ============================================================================
// PEMBANTU TULIS
// ============================================================================

async function resolveWalletUuid(legacyId) {
    if (!legacyId) return null;
    if (isUuid(legacyId)) return legacyId;
    const known = ctx.walletUuidByLegacy.get(String(legacyId));
    if (known) return known;
    const { data, error } = await sb.from('wallets')
        .upsert({ book_id: ctx.bookId, legacy_id: String(legacyId), name: String(legacyId), wallet_type: 'cashless' }, { onConflict: 'book_id,legacy_id' })
        .select('*').single();
    if (error) fail(error, 'Menyimpan dompet');
    ctx.walletUuidByLegacy.set(String(legacyId), data.id);
    ctx.walletLegacyByUuid.set(data.id, String(legacyId));
    return data.id;
}

async function resolveCategoryUuid(name, type) {
    if (!name) return null;
    const key = String(name).trim().toLowerCase();
    const known = ctx.categoryUuidByName.get(key);
    if (known) return known;
    const { data, error } = await sb.from('categories')
        .insert({
            book_id: ctx.bookId, legacy_id: `cat_auto_${Date.now()}`,
            name: String(name).trim(), cat_type: type === 'income' ? 'income' : 'expense',
            icon: 'fa-tags', color: '#6b7280'
        })
        .select('*').single();
    if (error) {
        // Tabrakan unik nama (mis. kategori sistem) — ambil yang sudah ada.
        const { data: found } = await sb.from('categories').select('*').ilike('name', String(name).trim()).limit(1);
        if (found && found[0]) {
            ctx.categoryUuidByName.set(key, found[0].id);
            ctx.categoryNameByUuid.set(found[0].id, found[0].name);
            return found[0].id;
        }
        fail(error, 'Menyimpan kategori');
    }
    ctx.categoryUuidByName.set(key, data.id);
    ctx.categoryNameByUuid.set(data.id, data.name);
    return data.id;
}

async function insertTransactionRow(data) {
    if (data.wallet_id) await resolveWalletUuid(data.wallet_id);
    if (data.kategori) await resolveCategoryUuid(data.kategori, data.tipe === 'pemasukan' ? 'income' : 'expense');
    const row = legacyTrxToRow(data, ctx);
    const { data: inserted, error } = await sb.from('transactions').insert(row).select('*').single();
    if (error) fail(error, 'Menyimpan transaksi');
    const itemRows = legacyItemsToRows(data.items, inserted.id, ctx);
    for (const it of itemRows) {
        if (it.kategori_nama) it.category_id = await resolveCategoryUuid(it.kategori_nama, data.tipe === 'pemasukan' ? 'income' : 'expense');
    }
    if (itemRows.length) {
        const { error: itemErr } = await sb.from('transaction_items').insert(itemRows);
        if (itemErr) fail(itemErr, 'Menyimpan item transaksi');
    }
    const legacyId = inserted.legacy_id || inserted.id;
    ctx.trxUuidByLegacy.set(legacyId, inserted.id);
    ctx.trxLegacyByUuid.set(inserted.id, legacyId);
    return inserted;
}

async function patchSettingsRow(patch) {
    const { data: row, error } = await sb.from('settings').select('*').eq('book_id', ctx.bookId).maybeSingle();
    if (error) fail(error, 'Memuat pengaturan');
    const current = row || { book_id: ctx.bookId, currency: 'JPY', extra: {} };
    const next = { ...current, ...patch, book_id: ctx.bookId, updated_at: new Date().toISOString() };
    if (patch.extra) next.extra = { ...(current.extra || {}), ...patch.extra };
    const { error: upErr } = await sb.from('settings').upsert(next, { onConflict: 'book_id' });
    if (upErr) fail(upErr, 'Menyimpan pengaturan');
    return next;
}

async function appendAudit(action, detail) {
    try {
        const profile = (AuraState.data.settings && AuraState.data.settings.profile) || {};
        const userName = profile.fullName || profile.nickname || "Anonymous User";
        const entry = {
            id: `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            action, detail: AuraUtils.escapeHtml(detail),
            user: AuraUtils.escapeHtml(userName), ts: Date.now()
        };
        const { data: row } = await sb.from('settings').select('extra').eq('book_id', ctx.bookId).maybeSingle();
        const logs = ((row && row.extra && row.extra.audit_logs) || []).concat(entry).slice(-200);
        await patchSettingsRow({ extra: { audit_logs: logs } });
        if (AuraState.data.settings) AuraState.data.settings.audit_logs = logs;
    } catch (e) { console.error('Audit Log gagal disimpan', e); }
}

async function saveCustomCategories(rawCats) {
    // rawCats: peta warisan id -> {name, type, icon, color, parentId}
    const entries = Object.entries(rawCats || {});
    // Induk dulu, lalu anak (parent_id harus menunjuk baris yang sudah ada).
    const parents = entries.filter(([, c]) => !c.parentId);
    const children = entries.filter(([, c]) => c.parentId);
    const upsertOne = async ([legacyId, c]) => {
        const parentUuid = c.parentId
            ? (ctx.categoryUuidByLegacy.get(c.parentId) || (isUuid(c.parentId) ? c.parentId : null))
            : null;
        const row = {
            book_id: ctx.bookId,
            legacy_id: isUuid(legacyId) ? null : legacyId,
            name: c.name,
            icon: c.icon || 'fa-tags',
            color: c.color || '#6b7280',
            cat_type: ['income', 'expense', 'both'].includes(c.type) ? c.type : 'expense',
            parent_id: parentUuid
        };
        const existingUuid = ctx.categoryUuidByLegacy.get(legacyId) || c._uuid;
        let saved;
        if (existingUuid) {
            const { data, error } = await sb.from('categories').update(row).eq('id', existingUuid).select('*').single();
            if (error) fail(error, 'Menyimpan kategori');
            saved = data;
        } else {
            const { data, error } = await sb.from('categories').insert(row).select('*').single();
            if (error) {
                // Nama sudah dipakai kategori sistem/buku lain — pakai baris itu.
                const { data: found } = await sb.from('categories').select('*').ilike('name', c.name).limit(1);
                if (!found || !found[0]) fail(error, 'Menyimpan kategori');
                saved = found[0];
            } else saved = data;
        }
        ctx.categoryUuidByLegacy.set(legacyId, saved.id);
        ctx.categoryLegacyByUuid.set(saved.id, legacyId);
        ctx.categoryUuidByName.set(c.name.trim().toLowerCase(), saved.id);
        ctx.categoryNameByUuid.set(saved.id, c.name);
        return saved;
    };
    for (const e of parents) await upsertOne(e);
    for (const e of children) await upsertOne(e);
    // Hapus kategori buku yang sudah tidak ada di peta warisan.
    const keepUuids = new Set(entries.map(([id]) => ctx.categoryUuidByLegacy.get(id)).filter(Boolean));
    const { data: bookCats } = await sb.from('categories').select('id').eq('book_id', ctx.bookId);
    const toDelete = (bookCats || []).map(r => r.id).filter(id => !keepUuids.has(id));
    if (toDelete.length) {
        await sb.from('categories').delete().in('id', toDelete);
    }
    if (AuraState.data.settings) AuraState.data.settings.customCategories = rawCats;
}

async function saveCategoryMapping(alias, categoryName) {
    const catUuid = await resolveCategoryUuid(categoryName, 'expense');
    await sb.from('category_mappings').delete().eq('book_id', ctx.bookId).ilike('alias', String(alias));
    const { error } = await sb.from('category_mappings')
        .insert({ book_id: ctx.bookId, alias: String(alias), category_id: catUuid });
    if (error) fail(error, 'Menyimpan pemetaan kategori');
    if (AuraState.data.settings) {
        AuraState.data.settings.categoryMappings = AuraState.data.settings.categoryMappings || {};
        AuraState.data.settings.categoryMappings[alias] = categoryName;
    }
}

async function saveRecurringBill(legacyId, rp) {
    if (rp.wallet_id) await resolveWalletUuid(rp.wallet_id);
    const row = legacyBillToRow(rp, legacyId, ctx);
    if (!row.wallet_id) throw new Error('Tagihan berulang wajib punya dompet pembayar.');
    const existing = ctx.billUuidByLegacy.get(legacyId);
    let saved;
    if (existing) {
        const { data, error } = await sb.from('recurring_bills').update(row).eq('id', existing).select('*').single();
        if (error) fail(error, 'Menyimpan tagihan');
        saved = data;
    } else {
        const { data, error } = await sb.from('recurring_bills').insert(row).select('*').single();
        if (error) fail(error, 'Menyimpan tagihan');
        saved = data;
    }
    ctx.billUuidByLegacy.set(legacyId, saved.id);
    if (AuraState.data.settings) {
        AuraState.data.settings.recurringPayments = AuraState.data.settings.recurringPayments || {};
        AuraState.data.settings.recurringPayments[legacyId] = billRowToLegacy(saved, ctx.walletLegacyByUuid);
    }
    return saved;
}

// ============================================================================
// LAYANAN PUBLIK (permukaan sama dengan lapisan Firebase lama)
// ============================================================================

export const SupabaseService = {
    loginWithEmail: async function (email, password) {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) fail(error, 'Login gagal');
        return data;
    },
    registerWithEmail: async function (email, password, nama) {
        const opts = nama ? { data: { full_name: nama } } : undefined;
        const { data, error } = await sb.auth.signUp({ email, password, options: opts });
        if (error) fail(error, 'Pendaftaran gagal');
        return data;
    },
    resendConfirmation: async function (email) {
        const { error } = await sb.auth.resend({ type: 'signup', email });
        if (error) fail(error, 'Gagal mengirim ulang konfirmasi');
    },
    resetPassword: async function (email) {
        const { error } = await sb.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + window.location.pathname
        });
        if (error) fail(error, 'Gagal mengirim tautan pemulihan');
    },
    changeEmail: async function (newEmail) {
        const { error } = await sb.auth.updateUser({ email: newEmail });
        if (error) fail(error, 'Gagal mengganti email');
    },
    // Login Google tidak dipakai di backend Supabase ini (akun email/sandi).
    loginWithGoogle: async function () {
        throw new Error('Masuk dengan Google tidak tersedia — gunakan email dan kata sandi.');
    },
    logout: async function () {
        const { error } = await sb.auth.signOut();
        if (error) fail(error, 'Gagal keluar');
    },

    _checkAuth: function () {
        if (!currentUserId || !AuraState.user.uid || !ctx.bookId) throw new Error("Sesi pengguna tidak valid.");
    },

    // Alur alih-halaman Google tidak dipakai backend ini; sesi Supabase
    // (termasuk tautan pemulihan sandi) ditangani onAuthStateChange.
    consumeRedirectResult: function () {
        return Promise.resolve({ user: null });
    },

    getCurrentProvider: function () {
        return currentUserId ? 'password' : '';
    },

    getCurrentUserEmail: function () {
        return (AuraState.user && AuraState.user.email) || '';
    },

    // Hapus akun & seluruh data: buku (cascade ke semua tabel anak),
    // token perangkat, dan profil dihapus lewat RLS pemilik; penghapusan
    // baris auth.users sendiri memerlukan peran server, jadi sesudah data
    // bersih sesi ditutup dan pengguna diminta masuk ulang untuk
    // menyelesaikan penghapusan akun bila server menolaknya.
    deleteAccountAndData: async function () {
        this._checkAuth();
        const { error: bookErr } = await sb.from('books').delete().eq('id', ctx.bookId);
        if (bookErr) fail(bookErr, 'Menghapus data buku');
        await sb.from('device_tokens').delete().eq('owner_id', currentUserId);
        const { error: profErr } = await sb.from('profiles').delete().eq('id', currentUserId);
        if (profErr) fail(profErr, 'Menghapus profil');
        let authDeleted = false;
        try {
            const { data: sessionData } = await sb.auth.getSession();
            const token = sessionData && sessionData.session && sessionData.session.access_token;
            if (token) {
                const res = await fetch(SUPABASE_CONFIG.url + '/auth/v1/user', {
                    method: 'DELETE',
                    headers: { apikey: SUPABASE_CONFIG.anonKey, Authorization: 'Bearer ' + token }
                });
                authDeleted = res.ok;
            }
        } catch (e) { /* data sudah bersih; akun auth menyusul lewat server */ }
        await sb.auth.signOut();
        if (!authDeleted) throw new Error('PERLU_MASUK_ULANG');
    },

    getAiConnectionVersion: function () {
        const v = parseInt(AuraState && AuraState.data && AuraState.data.settings && AuraState.data.settings.aiConnection && AuraState.data.settings.aiConnection.version, 10);
        return Number.isFinite(v) && v > 0 ? v : 0;
    },

    // Cabut Akses AI: naikkan versi koneksi DAN hapus hash token MCP —
    // kode AURAFI2 yang sudah beredar langsung tidak bisa dipakai server.
    revokeAiAccess: async function () {
        this._checkAuth();
        const now = new Date().toISOString();
        const next = { version: this.getAiConnectionVersion() + 1, updatedAt: now, revokedAt: now };
        await patchSettingsRow({ mcp_token_hash: null, extra: { aiConnection: next } });
        if (!AuraState.data.settings) AuraState.data.settings = {};
        AuraState.data.settings.aiConnection = next;
        return next.version;
    },

    // Kode koneksi Muse v2: "AURAFI2." + base64url(JSON {v:2, book_id, token}).
    // Token acak 32 byte; yang disimpan di server hanya SHA-256 hex dari
    // token (settings.mcp_token_hash) — token mentah hanya ada di kode ini.
    // Kode lama AURAFI1 tidak berlaku lagi.
    getConnectionCode: async function () {
        this._checkAuth();
        const bytes = new Uint8Array(32);
        crypto.getRandomValues(bytes);
        const b64url = (buf) => btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const token = b64url(bytes);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
        const hashHex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
        await patchSettingsRow({ mcp_token_hash: hashHex });
        const payload = JSON.stringify({ v: 2, book_id: ctx.bookId, token });
        return 'AURAFI2.' + btoa(unescape(encodeURIComponent(payload))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },

    // Gudang kategori otomatis + Smart Mapper (perilaku sama dengan lapisan
    // lama; hanya tempat simpan yang berubah ke tabel categories).
    _autoRegisterToVault: async function (trxData) {
        if (!trxData) return;
        let rawCats = (AuraState.data.settings && AuraState.data.settings.customCategories) || {};
        let isUpdated = false;

        let pName = trxData.kategori;
        if (!pName || pName.trim() === '' || pName.toLowerCase() === 'uncategorized') pName = 'Lainnya';

        const pNameLower = pName.toLowerCase();
        let targetParent = pName;
        let forcedChild = null;

        const PARENT_ALIASES = {
            "Makanan": ["makan", "makanan", "sarapan", "siang", "malam", "jajan", "kuliner", "restoran", "snack", "cemilan", "buah", "sayur", "daging", "bumbu"],
            "Minuman": ["minum", "minuman", "kafe", "kopi", "teh", "susu", "jus", "sirup", "air"],
            "Transportasi": ["transportasi", "transport", "kendaraan", "bensin", "parkir", "tol", "gojek", "grab", "ojol", "kereta", "bus", "pesawat", "tiket"],
            "Tagihan & Utilitas": ["tagihan", "utilitas", "listrik", "air", "internet", "wifi", "pulsa", "kuota", "pajak", "bpjs", "asuransi"],
            "Kesehatan & Medis": ["kesehatan", "medis", "obat", "dokter", "sakit", "klinik", "apotek", "perawatan", "vitamin"],
            "Belanja Pribadi": ["belanja", "pakaian", "baju", "sepatu", "skincare", "kosmetik", "fashion", "elektronik", "gadget", "kebutuhan"],
            "Hiburan & Hobi": ["hiburan", "hobi", "game", "bioskop", "langganan", "streaming", "netflix", "spotify", "rekreasi", "liburan", "mainan"],
            "Pemasukan": ["gaji", "bonus", "upah", "investasi", "laba", "pemasukan", "pendapatan", "jual", "thr"]
        };

        Object.values(rawCats).forEach(cat => {
            if (!cat.parentId && !PARENT_ALIASES[cat.name]) {
                PARENT_ALIASES[cat.name] = [cat.name.toLowerCase()];
            }
        });

        for (const [stdParent, keywords] of Object.entries(PARENT_ALIASES)) {
            if (keywords.some(kw => pNameLower.includes(kw))) {
                if (pNameLower !== stdParent.toLowerCase()) {
                    targetParent = stdParent;
                    forcedChild = pName;
                }
                break;
            }
        }

        trxData.kategori = targetParent;
        if (forcedChild && trxData.items && trxData.items.length > 0) {
            trxData.items.forEach(item => {
                if (!item.kategori_barang || item.kategori_barang.toLowerCase() === targetParent.toLowerCase() || item.kategori_barang.toLowerCase() === 'uncategorized' || item.kategori_barang.toLowerCase() === 'lainnya') {
                    item.kategori_barang = forcedChild;
                }
            });
        }

        const type = (trxData.tipe === 'pemasukan' || trxData.jenis === 'pemasukan' || trxData.tipe === 'income') ? 'income' : 'expense';

        let pId = Object.keys(rawCats).find(id => rawCats[id].name.toLowerCase() === targetParent.toLowerCase() && !rawCats[id].parentId);
        if (!pId && !ctx.categoryUuidByName.has(targetParent.toLowerCase())) {
            pId = `cat_auto_p_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
            const pStyle = (window.CategoryManager && window.CategoryManager.resolveStyle) ? window.CategoryManager.resolveStyle(targetParent) : null;
            rawCats[pId] = {
                name: targetParent, type,
                icon: (pStyle && pStyle.icon) ? pStyle.icon : 'fa-layer-group',
                color: (pStyle && pStyle.hex) ? pStyle.hex : '#818cf8',
                parentId: null
            };
            isUpdated = true;
        }

        if (trxData.items && Array.isArray(trxData.items)) {
            trxData.items.forEach(item => {
                if (!item || typeof item !== 'object') return;
                const cName = item.kategori_barang || item.kategori || item.category || item.sub_kategori;
                if (cName && cName.toLowerCase() !== targetParent.toLowerCase() && cName.toLowerCase() !== 'uncategorized' && cName.toLowerCase() !== 'lainnya') {
                    let cIdExisting = Object.keys(rawCats).find(id => rawCats[id].name.toLowerCase() === cName.toLowerCase());
                    if (!cIdExisting && !ctx.categoryUuidByName.has(cName.toLowerCase())) {
                        const cId = `cat_auto_c_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
                        const cStyle = (window.CategoryManager && window.CategoryManager.resolveStyle) ? window.CategoryManager.resolveStyle(cName) : null;
                        rawCats[cId] = {
                            name: cName, type,
                            icon: (cStyle && cStyle.icon) ? cStyle.icon : 'fa-tag',
                            color: (cStyle && cStyle.hex) ? cStyle.hex : (pId && rawCats[pId] ? rawCats[pId].color : '#818cf8'),
                            parentId: pId || null
                        };
                        isUpdated = true;
                    }
                }
            });
        }

        if (isUpdated) await saveCustomCategories(rawCats);
    },

    saveAuditLog: async function (action, detail) {
        if (!AuraState.user.uid || !ctx.bookId) return;
        await appendAudit(action, detail);
    },

    getAuditLogs: async function () {
        this._checkAuth();
        const { data } = await sb.from('settings').select('extra').eq('book_id', ctx.bookId).maybeSingle();
        const logs = (data && data.extra && data.extra.audit_logs) || [];
        return logs.slice().sort((a, b) => b.ts - a.ts);
    },

    saveTransaction: async function (data, isFromAI = false, opts = {}) {
        this._checkAuth();
        if (!opts.skipVault) await this._autoRegisterToVault(data);

        data.user_id = (AuraState.data.settings && AuraState.data.settings.profile && AuraState.data.settings.profile.nickname) || data.user_id || "User";
        data.nominal = Math.max(0, Number(data.nominal) || 0);
        if (Array.isArray(data.items) && typeof window.inferKelompokItem === 'function') {
            data.items = data.items.map(it => (it && !it.kelompok) ? { ...it, kelompok: window.inferKelompokItem(it.kategori_barang, data.tipe) } : it);
        }
        if (!data.createdAt) data.createdAt = new Date().toISOString();
        if (!data.tanggal) data.tanggal = data.createdAt.slice(0, 10);
        if (!VALID_TIPE.includes(data.tipe)) data.tipe = 'pengeluaran';

        const inserted = await insertTransactionRow(data);
        data.id = inserted.legacy_id || inserted.id;
        if (!opts.skipAudit) {
            await this.saveAuditLog(isFromAI ? "AI.PARSE" : "MANUAL.ADD", `Transaksi: ${data.merchantName || data.storeName || 'Sistem'} (${AuraUtils.formatCurrency(data.nominal)})`);
        }
        await loadTransactions();
        forceUIRender();
        return data;
    },

    // Transfer antar dompet: kedua kaki ditulis dalam SATU permintaan
    // PostgREST (satu transaksi Postgres) — atomik seperti multi-path
    // update RTDB dulu: keduanya masuk atau tidak sama sekali.
    executeAtomicTransfer: async function (trxKeluar, trxMasuk) {
        this._checkAuth();
        const userLabel = (AuraState.data.settings && AuraState.data.settings.profile && AuraState.data.settings.profile.nickname) || "User";
        const nowIso = new Date().toISOString();
        [trxKeluar, trxMasuk].forEach(t => {
            t.user_id = userLabel;
            t.nominal = Math.max(0, Number(t.nominal) || 0);
            if (!t.createdAt) t.createdAt = nowIso;
            if (!t.tanggal) t.tanggal = nowIso.slice(0, 10);
        });
        if (!trxKeluar.id) throw new Error("trxKeluar wajib punya id sebelum transfer atomik.");
        if (!trxMasuk.id) throw new Error("trxMasuk wajib punya id sebelum transfer atomik.");
        await resolveWalletUuid(trxKeluar.wallet_id);
        await resolveWalletUuid(trxMasuk.wallet_id);
        await resolveCategoryUuid(trxKeluar.kategori || 'Lainnya', 'expense');
        await resolveCategoryUuid(trxMasuk.kategori || 'Lainnya', 'income');

        const rows = [legacyTrxToRow(trxKeluar, ctx), legacyTrxToRow(trxMasuk, ctx)];
        const { data: inserted, error } = await sb.from('transactions').insert(rows).select('*');
        if (error) fail(error, 'Transfer atomik gagal');
        const byLegacy = {};
        (inserted || []).forEach(r => { byLegacy[r.legacy_id || r.id] = r; });
        for (const t of [trxKeluar, trxMasuk]) {
            const row = byLegacy[t.id];
            if (row) {
                const itemRows = legacyItemsToRows(t.items, row.id, ctx);
                if (itemRows.length) await sb.from('transaction_items').insert(itemRows);
                ctx.trxUuidByLegacy.set(t.id, row.id);
                ctx.trxLegacyByUuid.set(row.id, t.id);
            }
        }
        await this.saveAuditLog("MANUAL.TRANSFER", `Mutasi Saldo: ${trxKeluar.merchantName || 'Sumber'} → ${trxMasuk.merchantName || 'Tujuan'} (${AuraUtils.formatCurrency(trxKeluar.nominal)})`);
        await loadTransactions();
        forceUIRender();
    },

    updateTransaction: async function (id, data) {
        this._checkAuth();
        if (!id) throw new Error("ID Referensi Transaksi tidak terdefinisi.");
        const uuid = ctx.trxUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Transaksi tidak ditemukan: " + id);

        const merged = { ...(AuraState.data.transactions.find(t => t.id === id) || AuraState.data.trash.find(t => t.id === id) || {}), ...data, id };
        await this._autoRegisterToVault(merged);
        if (merged.wallet_id) await resolveWalletUuid(merged.wallet_id);
        if (merged.kategori) await resolveCategoryUuid(merged.kategori, merged.tipe === 'pemasukan' ? 'income' : 'expense');

        if (AuraState.data.transactions) {
            const idx = AuraState.data.transactions.findIndex(t => t.id === id);
            if (idx !== -1) AuraState.data.transactions[idx] = { ...AuraState.data.transactions[idx], ...data };
        }
        forceUIRender();

        const row = legacyTrxToRow(merged, ctx);
        delete row.id;
        delete row.book_id;
        row.updated_at = new Date().toISOString();
        const { error } = await sb.from('transactions').update(row).eq('id', uuid);
        if (error) fail(error, 'Memperbarui transaksi');
        if (Array.isArray(merged.items)) {
            await sb.from('transaction_items').delete().eq('transaction_id', uuid);
            const itemRows = legacyItemsToRows(merged.items, uuid, ctx);
            for (const it of itemRows) {
                if (it.kategori_nama) it.category_id = await resolveCategoryUuid(it.kategori_nama, merged.tipe === 'pemasukan' ? 'income' : 'expense');
            }
            if (itemRows.length) {
                const { error: itemErr } = await sb.from('transaction_items').insert(itemRows);
                if (itemErr) fail(itemErr, 'Memperbarui item transaksi');
            }
        }
        await this.saveAuditLog("SYS.MODIFY", `Update ID Transaksi: ${id}`);
        await loadTransactions();
        forceUIRender();
    },

    moveToTrash: async function (id) {
        this._checkAuth();
        const uuid = ctx.trxUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Transaksi tidak ditemukan: " + id);
        if (AuraState.data.transactions) {
            AuraState.data.transactions = AuraState.data.transactions.filter(t => t.id !== id);
        }
        forceUIRender();
        const { error } = await sb.from('transactions')
            .update({ is_deleted: true, updated_at: new Date().toISOString() }).eq('id', uuid);
        if (error) fail(error, 'Memindahkan ke sampah');
        await this.saveAuditLog("SYS.TRASH", `Arsip Sampah ID: ${id}`);
        await loadTransactions();
        forceUIRender();
    },

    deleteTransactionPermanently: async function (id) {
        this._checkAuth();
        const uuid = ctx.trxUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Transaksi tidak ditemukan: " + id);
        if (AuraState.data.trash) {
            AuraState.data.trash = AuraState.data.trash.filter(t => t.id !== id);
        }
        forceUIRender();
        const { error } = await sb.from('transactions').delete().eq('id', uuid);
        if (error) fail(error, 'Menghapus permanen');
        await this.saveAuditLog("SYS.DESTROY", `Pembersihan permanen ID: ${id}`);
        await loadTransactions();
        forceUIRender();
    },

    // --- Dompet ---
    saveWallet: async function (walletData) {
        this._checkAuth();
        const row = legacyWalletToRow(walletData, ctx.bookId);
        let saved;
        if (row.id) {
            const { data, error } = await sb.from('wallets').update(row).eq('id', row.id).select('*').single();
            if (error) fail(error, 'Menyimpan dompet');
            saved = data;
        } else {
            const { data, error } = await sb.from('wallets')
                .upsert(row, { onConflict: 'book_id,legacy_id' }).select('*').single();
            if (error) fail(error, 'Menyimpan dompet');
            saved = data;
        }
        ctx.walletUuidByLegacy.set(saved.legacy_id || saved.id, saved.id);
        ctx.walletLegacyByUuid.set(saved.id, saved.legacy_id || saved.id);
        await loadWallets();
        return walletRowToLegacy(saved);
    },

    deleteWallet: async function (id) {
        this._checkAuth();
        const uuid = ctx.walletUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Dompet tidak ditemukan: " + id);
        const { error } = await sb.from('wallets').delete().eq('id', uuid);
        if (error) fail(error, 'Menghapus dompet');
        if (acctLast4Cache) delete acctLast4Cache[String(id)];
        await loadWallets();
    },

    // --- Nomor rekening (tabel terpisah wallet_account_numbers) ---
    // Dashboard hanya mengambil wallet_id + last4. RLS membatasi ke
    // baris milik user sendiri (auth.uid() = user_id); anon tidak
    // punya grant sama sekali.
    peekWalletAccountLast4: function () {
        return acctLast4Cache;
    },

    getWalletAccountLast4: async function () {
        if (acctLast4Cache) return acctLast4Cache;
        if (acctLast4Promise) return acctLast4Promise;
        acctLast4Promise = (async () => {
            const { data, error } = await sb.from('wallet_account_numbers')
                .select('wallet_id,last4');
            if (error) fail(error, 'Memuat nomor rekening');
            const map = {};
            (data || []).forEach(row => {
                const legacy = ctx.walletLegacyByUuid.get(row.wallet_id) || row.wallet_id;
                map[legacy] = row.last4;
            });
            acctLast4Cache = map;
            return map;
        })();
        try { return await acctLast4Promise; }
        finally { acctLast4Promise = null; }
    },

    // Nomor penuh: diambil segar dari server hanya atas permintaan
    // eksplisit user (tombol Lihat / membuka form Kelola), tidak
    // disimpan ke cache, localStorage, atau AuraState.
    revealWalletAccountNumber: async function (legacyId) {
        this._checkAuth();
        const uuid = ctx.walletUuidByLegacy.get(String(legacyId)) || (isUuid(legacyId) ? legacyId : null);
        if (!uuid) return null;
        const { data, error } = await sb.from('wallet_account_numbers')
            .select('account_number').eq('wallet_id', uuid).maybeSingle();
        if (error) fail(error, 'Memuat nomor rekening');
        return data ? data.account_number : null;
    },

    // Simpan/ubah/hapus nomor rekening satu dompet. Kosong = hapus.
    // last4 dihitung dari 4 karakter alfanumerik terakhir.
    saveWalletAccountNumber: async function (legacyId, raw) {
        this._checkAuth();
        const uuid = ctx.walletUuidByLegacy.get(String(legacyId)) || (isUuid(legacyId) ? legacyId : null);
        if (!uuid) throw new Error("Dompet tidak ditemukan: " + legacyId);
        const value = String(raw == null ? '' : raw).trim();
        if (!value) {
            const { error } = await sb.from('wallet_account_numbers')
                .delete().eq('wallet_id', uuid);
            if (error) fail(error, 'Menghapus nomor rekening');
            if (acctLast4Cache) delete acctLast4Cache[String(legacyId)];
            return null;
        }
        const alnum = value.replace(/[^A-Za-z0-9]/g, '');
        if (!/^[A-Za-z0-9 -]{4,24}$/.test(value) || alnum.length < 4) {
            throw new Error("Nomor rekening tidak valid (4–24 karakter huruf/angka/strip/spasi).");
        }
        const last4 = alnum.slice(-4);
        const { error } = await sb.from('wallet_account_numbers').upsert({
            wallet_id: uuid,
            user_id: currentUserId,
            account_number: value,
            last4: last4,
            updated_at: new Date().toISOString()
        }, { onConflict: 'wallet_id' });
        if (error) fail(error, 'Menyimpan nomor rekening');
        if (!acctLast4Cache) acctLast4Cache = {};
        acctLast4Cache[String(legacyId)] = last4;
        return last4;
    },

    // --- Tujuan tabungan ---
    saveGoal: async function (data) {
        this._checkAuth();
        if (!data.id) data.id = AuraUtils.generateId('goal');
        const row = legacyGoalToRow(data, ctx.bookId);
        const { data: inserted, error } = await sb.from('goals').insert(row).select('*').single();
        if (error) fail(error, 'Menyimpan tujuan');
        ctx.goalUuidByLegacy.set(inserted.legacy_id || inserted.id, inserted.id);
        await this.saveAuditLog("GOAL.ADD", `Tujuan finansial baru.`);
        await loadGoals();
        forceUIRender();
        return goalRowToLegacy(inserted);
    },

    updateGoal: async function (id, data) {
        this._checkAuth();
        const uuid = ctx.goalUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Tujuan tidak ditemukan: " + id);
        if (AuraState.data.goals) {
            const idx = AuraState.data.goals.findIndex(g => g.id === id);
            if (idx !== -1) AuraState.data.goals[idx] = { ...AuraState.data.goals[idx], ...data };
        }
        forceUIRender();
        const merged = { ...(AuraState.data.goals.find(g => g.id === id) || {}), ...data, _uuid: uuid };
        const row = legacyGoalToRow(merged, ctx.bookId);
        delete row.id;
        delete row.book_id;
        row.updated_at = new Date().toISOString();
        const { error } = await sb.from('goals').update(row).eq('id', uuid);
        if (error) fail(error, 'Memperbarui tujuan');
        await this.saveAuditLog("GOAL.EDIT", `Update tujuan finansial ID: ${id}`);
        await loadGoals();
        forceUIRender();
    },

    deleteGoal: async function (id) {
        this._checkAuth();
        const uuid = ctx.goalUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Tujuan tidak ditemukan: " + id);
        if (AuraState.data.goals) {
            AuraState.data.goals = AuraState.data.goals.filter(g => g.id !== id);
        }
        forceUIRender();
        const { error } = await sb.from('goals').update({ is_deleted: true }).eq('id', uuid);
        if (error) fail(error, 'Menghapus tujuan');
        await this.saveAuditLog("GOAL.DELETE", `Hapus tujuan finansial ID: ${id}`);
        await loadGoals();
        forceUIRender();
    },

    // --- Utang / piutang ---
    // Tanda tangan sama dengan lapisan lama (dipakai handlers/debts.js):
    // catatan + transaksi dompet pendamping ditulis berurutan dalam satu
    // alur; pembayaran disimpan sebagai baris debt_payments dan disinkronkan
    // dari larik `pembayaran` warisan yang diteruskan pemanggil.
    saveDebt: async function (debtData, trxData) {
        this._checkAuth();
        if (!debtData || !debtData.id) throw new Error("Catatan utang/piutang wajib punya id.");
        if (debtData.wallet_id) await resolveWalletUuid(debtData.wallet_id);
        let trxUuid = null;
        if (trxData) {
            if (!trxData.id) throw new Error("Transaksi pendamping wajib punya id.");
            trxData.user_id = (AuraState.data.settings && AuraState.data.settings.profile && AuraState.data.settings.profile.nickname) || "User";
            trxData.nominal = Math.max(0, Number(trxData.nominal) || 0);
            if (!trxData.createdAt) trxData.createdAt = new Date().toISOString();
            const inserted = await insertTransactionRow(trxData);
            trxUuid = inserted.id;
            debtData.trx_awal_id = trxData.id;
        }
        const row = legacyDebtToRow(debtData, ctx);
        if (trxUuid) row.trx_awal_id = trxUuid;
        const { data: insertedDebt, error } = await sb.from('debts').insert(row).select('*').single();
        if (error) fail(error, 'Menyimpan utang-piutang');
        ctx.debtUuidByLegacy.set(insertedDebt.legacy_id || insertedDebt.id, insertedDebt.id);
        await this.saveAuditLog("DEBT.ADD", `Catatan utang/piutang: ${debtData.pihak || '-'} (${AuraUtils.formatCurrency(debtData.jumlah || 0)})`);
        await Promise.all([loadDebts(), loadTransactions()]);
        forceUIRender();
        return debtRowToLegacy(insertedDebt, [], ctx);
    },

    _syncDebtPayments: async function (debtUuid, payments) {
        await sb.from('debt_payments').delete().eq('debt_id', debtUuid);
        const rows = (payments || []).map(p => ({
            debt_id: debtUuid,
            jumlah: Math.max(0, Number(p.jumlah) || 0),
            tanggal: p.tanggal || null,
            trx_id: p.trx_id
                ? (isUuid(p.trx_id) ? p.trx_id : (ctx.trxUuidByLegacy.get(String(p.trx_id)) || null))
                : null,
            catatan: p.catatan || null,
            is_deleted: !!p.is_deleted
        })).filter(r => r.jumlah > 0);
        if (rows.length) {
            const { error } = await sb.from('debt_payments').insert(rows);
            if (error) fail(error, 'Menyimpan pembayaran utang');
        }
    },

    addDebtPayment: async function (debtId, payments, trxData) {
        this._checkAuth();
        if (!debtId) throw new Error("ID catatan utang/piutang tidak terdefinisi.");
        const uuid = ctx.debtUuidByLegacy.get(String(debtId)) || (isUuid(debtId) ? debtId : null);
        if (!uuid) throw new Error("Utang-piutang tidak ditemukan: " + debtId);
        if (trxData) {
            if (!trxData.id) throw new Error("Transaksi pendamping wajib punya id.");
            trxData.user_id = (AuraState.data.settings && AuraState.data.settings.profile && AuraState.data.settings.profile.nickname) || "User";
            trxData.nominal = Math.max(0, Number(trxData.nominal) || 0);
            if (!trxData.createdAt) trxData.createdAt = new Date().toISOString();
            await insertTransactionRow(trxData);
        }
        await this._syncDebtPayments(uuid, payments);
        await sb.from('debts').update({ updated_at: new Date().toISOString() }).eq('id', uuid);
        await this.saveAuditLog("DEBT.PAY", `Pembayaran utang/piutang pada catatan ID: ${debtId}`);
        await Promise.all([loadDebts(), loadTransactions()]);
        forceUIRender();
    },

    removeDebtPayment: async function (debtId, payments, trxId) {
        this._checkAuth();
        if (!debtId) throw new Error("ID catatan utang/piutang tidak terdefinisi.");
        const uuid = ctx.debtUuidByLegacy.get(String(debtId)) || (isUuid(debtId) ? debtId : null);
        if (!uuid) throw new Error("Utang-piutang tidak ditemukan: " + debtId);
        await this._syncDebtPayments(uuid, payments);
        if (trxId) {
            const trxUuid = ctx.trxUuidByLegacy.get(String(trxId)) || (isUuid(trxId) ? trxId : null);
            if (trxUuid) {
                await sb.from('transactions').update({ is_deleted: true, updated_at: new Date().toISOString() }).eq('id', trxUuid);
            }
        }
        await sb.from('debts').update({ updated_at: new Date().toISOString() }).eq('id', uuid);
        await this.saveAuditLog("DEBT.PAYDEL", `Pembayaran dihapus pada catatan ID: ${debtId}`);
        await Promise.all([loadDebts(), loadTransactions()]);
        forceUIRender();
    },

    trashDebt: async function (debtId, trxIds) {
        this._checkAuth();
        if (!debtId) throw new Error("ID catatan utang/piutang tidak terdefinisi.");
        const uuid = ctx.debtUuidByLegacy.get(String(debtId)) || (isUuid(debtId) ? debtId : null);
        if (!uuid) throw new Error("Utang-piutang tidak ditemukan: " + debtId);
        const { error } = await sb.from('debts')
            .update({ is_deleted: true, updated_at: new Date().toISOString() }).eq('id', uuid);
        if (error) fail(error, 'Mengarsipkan utang-piutang');
        for (const tid of (trxIds || [])) {
            if (!tid) continue;
            const trxUuid = ctx.trxUuidByLegacy.get(String(tid)) || (isUuid(tid) ? tid : null);
            if (trxUuid) {
                await sb.from('transactions').update({ is_deleted: true, updated_at: new Date().toISOString() }).eq('id', trxUuid);
            }
        }
        await this.saveAuditLog("DEBT.DELETE", `Catatan utang/piutang diarsipkan ID: ${debtId}`);
        await Promise.all([loadDebts(), loadTransactions()]);
        forceUIRender();
    },

    updateDebt: async function (id, data) {
        this._checkAuth();
        const uuid = ctx.debtUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) throw new Error("Utang-piutang tidak ditemukan: " + id);
        const merged = { ...((AuraState.data.debts || []).find(d => d.id === id) || {}), ...data, _uuid: uuid };
        if (merged.wallet_id) await resolveWalletUuid(merged.wallet_id);
        const row = legacyDebtToRow(merged, ctx);
        delete row.id;
        delete row.book_id;
        row.updated_at = new Date().toISOString();
        const { error } = await sb.from('debts').update(row).eq('id', uuid);
        if (error) fail(error, 'Memperbarui utang-piutang');
        await loadDebts();
    },

    deleteDebt: async function (id) {
        await this.trashDebt(id, []);
    },

    // --- Pengaturan (semantik update() warisan: gabung dangkal + jalur
    //     bersarang recurringPayments/<id>[/lastExecutedMonth] dan
    //     staplesTrackers/<id>) ---
    updateSettings: async function (data) {
        this._checkAuth();
        const patch = {};
        const extra = {};
        let needSettingsReload = false;

        for (const [key, value] of Object.entries(data || {})) {
            if (key === 'monthlyBudget/currency') {
                extra.monthlyBudgetCurrency = value === 'IDR' ? 'IDR' : 'JPY';
                if (AuraState.data.settings) {
                    AuraState.data.settings.monthlyBudget = AuraState.data.settings.monthlyBudget || {};
                    AuraState.data.settings.monthlyBudget.currency = extra.monthlyBudgetCurrency;
                }
                AuraState.data.monthlyBudgetCurrency = extra.monthlyBudgetCurrency;
                continue;
            }
            if (key.startsWith('recurringPayments/')) {
                const parts = key.split('/');
                const recId = parts[1];
                if (parts[2] && parts[2] !== 'lastExecutedMonth') {
                    // Pembaruan per-field (name/amount/date/method/wallet_id/currency)
                    const current = { ...((AuraState.data.settings && AuraState.data.settings.recurringPayments && AuraState.data.settings.recurringPayments[recId]) || {}) };
                    current[parts[2]] = value;
                    if (current.name && current.amount && current.date && current.wallet_id) {
                        await saveRecurringBill(recId, current);
                    } else if (AuraState.data.settings && AuraState.data.settings.recurringPayments) {
                        AuraState.data.settings.recurringPayments[recId] = current;
                    }
                    continue;
                }
                if (parts[2] === 'lastExecutedMonth') {
                    const uuid = ctx.billUuidByLegacy.get(recId);
                    if (uuid) {
                        const { error } = await sb.from('recurring_bills')
                            .update({ last_executed_month: normalizeMonthKey(value) }).eq('id', uuid);
                        if (error) fail(error, 'Menandai tagihan lunas');
                    }
                    if (AuraState.data.settings && AuraState.data.settings.recurringPayments && AuraState.data.settings.recurringPayments[recId]) {
                        AuraState.data.settings.recurringPayments[recId].lastExecutedMonth = value;
                    }
                } else if (value === null) {
                    await this.deleteRecurringBill(recId);
                } else {
                    await saveRecurringBill(recId, value);
                }
                continue;
            }
            if (key.startsWith('staplesTrackers/')) {
                const id = key.split('/')[1];
                const trackers = { ...((AuraState.data.settings && AuraState.data.settings.staplesTrackers) || {}) };
                if (value === null) delete trackers[id];
                else trackers[id] = value;
                extra.staplesTrackers = trackers;
                if (AuraState.data.settings) AuraState.data.settings.staplesTrackers = trackers;
                continue;
            }
            switch (key) {
                case 'customCategories':
                    await saveCustomCategories(value);
                    break;
                case 'categoryMappings':
                    for (const [alias, catName] of Object.entries(value || {})) {
                        await saveCategoryMapping(alias, catName);
                    }
                    break;
                case 'monthlyBudget':
                    patch.monthly_budget_limit = value && value.limit != null ? Number(value.limit) : null;
                    if (value && value.currency) {
                        extra.monthlyBudgetCurrency = value.currency === 'IDR' ? 'IDR' : 'JPY';
                        AuraState.data.monthlyBudgetCurrency = extra.monthlyBudgetCurrency;
                    }
                    if (AuraState.data.settings) AuraState.data.settings.monthlyBudget = value;
                    if (value && value.limit !== undefined) AuraState.data.monthlyBudget = value.limit;
                    break;
                case 'currency':
                    patch.currency = value === 'IDR' ? 'IDR' : 'JPY';
                    if (AuraState.data.settings) AuraState.data.settings.currency = patch.currency;
                    break;
                case 'cycleAnchors':
                    patch.cycle_anchors = value || [];
                    if (AuraState.data.settings) AuraState.data.settings.cycleAnchors = patch.cycle_anchors;
                    break;
                case 'modeKonfirmasi':
                    patch.mode_konfirmasi = value;
                    if (AuraState.data.settings) AuraState.data.settings.modeKonfirmasi = value;
                    break;
                case 'geminiKeysEncrypted':
                    patch.gemini_keys_encrypted = JSON.stringify(value || []);
                    if (AuraState.data.settings) AuraState.data.settings.geminiKeysEncrypted = value || [];
                    break;
                case 'legalConsent':
                    patch.legal_consent = value;
                    if (AuraState.data.settings) AuraState.data.settings.legalConsent = value;
                    break;
                case 'profile': {
                    extra.profile = value;
                    if (AuraState.data.settings) AuraState.data.settings.profile = value;
                    const profPatch = {};
                    if (value && value.nickname !== undefined) profPatch.nickname = value.nickname;
                    if (value && value.fullName !== undefined) profPatch.full_name = value.fullName;
                    if (value && value.country !== undefined) profPatch.country = value.country;
                    if (Object.keys(profPatch).length) {
                        profPatch.updated_at = new Date().toISOString();
                        await sb.from('profiles').update(profPatch).eq('id', currentUserId);
                        if (ctx.profile) Object.assign(ctx.profile, profPatch);
                    }
                    break;
                }
                case 'pushTokens': {
                    for (const token of Object.keys(value || {})) {
                        await this.registerDeviceToken(token, (value[token] && value[token].platform) || 'android');
                    }
                    extra.pushTokens = value;
                    break;
                }
                case 'customKelompok': {
                    const names = Array.isArray(value) ? value : [];
                    await sb.from('book_kelompok').delete().eq('book_id', ctx.bookId).eq('is_custom', true);
                    if (names.length) {
                        await sb.from('book_kelompok').upsert(
                            names.map(name => ({ book_id: ctx.bookId, name, is_custom: true })),
                            { onConflict: 'book_id,name' });
                    }
                    if (AuraState.data.settings) AuraState.data.settings.customKelompok = names;
                    break;
                }
                case 'recurringPayments': {
                    for (const [recId, rp] of Object.entries(value || {})) {
                        if (rp === null) await this.deleteRecurringBill(recId);
                        else await saveRecurringBill(recId, rp);
                    }
                    break;
                }
                default:
                    if (value === null) extra[key] = null;
                    else extra[key] = value;
                    if (AuraState.data.settings) {
                        if (value === null) delete AuraState.data.settings[key];
                        else AuraState.data.settings[key] = value;
                    }
            }
        }

        if (Object.keys(patch).length || Object.keys(extra).length) {
            const cleanExtra = {};
            Object.entries(extra).forEach(([k, v]) => { if (v !== null) cleanExtra[k] = v; });
            const { data: row } = await sb.from('settings').select('extra').eq('book_id', ctx.bookId).maybeSingle();
            const mergedExtra = { ...((row && row.extra) || {}), ...cleanExtra };
            Object.entries(extra).forEach(([k, v]) => { if (v === null) delete mergedExtra[k]; });
            await patchSettingsRow({ ...patch, extra: mergedExtra });
        }
        if (needSettingsReload) await loadSettings();
    },

    deleteRecurringBill: async function (id) {
        this._checkAuth();
        const uuid = ctx.billUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (uuid) {
            const { error } = await sb.from('recurring_bills').update({ is_active: false }).eq('id', uuid);
            if (error) fail(error, 'Menghapus tagihan');
        }
        if (AuraState.data.settings && AuraState.data.settings.recurringPayments) {
            delete AuraState.data.settings.recurringPayments[id];
        }
    },

    deleteSettingsKey: async function (path) {
        // path warisan mis. "staplesTrackers/<id>" atau "recurringPayments/<id>"
        const updates = {};
        updates[path] = null;
        await this.updateSettings(updates);
    },

    saveCustomCategories: async function (rawCats) {
        this._checkAuth();
        await saveCustomCategories(rawCats);
    },

    saveCategoryMapping: async function (alias, categoryName) {
        this._checkAuth();
        await saveCategoryMapping(alias, categoryName);
    },

    // --- Token perangkat FCM ---
    registerDeviceToken: async function (token, platform = 'android') {
        if (!currentUserId || !token) return;
        const { error } = await sb.from('device_tokens').upsert({
            owner_id: currentUserId,
            book_id: ctx.bookId,
            fcm_token: token,
            platform,
            is_legacy: false,
            last_seen_at: new Date().toISOString()
        }, { onConflict: 'fcm_token' });
        if (error) fail(error, 'Menyimpan token perangkat');
    },

    // --- Kunci Groq warisan (node groqApiKeys lama -> settings.extra) ---
    saveGroqKey: async function (encryptedKey) {
        this._checkAuth();
        const id = `groq_${Date.now()}`;
        const map = { ...((AuraState.data.settings && AuraState.data.settings.groqApiKeys) || {}) };
        map[id] = { encryptedKey, createdAt: new Date().toISOString(), active: true, usageCount: 0 };
        await this.updateSettings({ groqApiKeys: map });
        AuraState.data.groqKeys = Object.keys(map).map(key => ({ id: key, ...map[key] }));
    },

    deleteGroqKey: async function (keyId) {
        this._checkAuth();
        const map = { ...((AuraState.data.settings && AuraState.data.settings.groqApiKeys) || {}) };
        delete map[keyId];
        await this.updateSettings({ groqApiKeys: map });
        AuraState.data.groqKeys = Object.keys(map).map(key => ({ id: key, ...map[key] }));
    },

    pushOracleChat: async function (chatObj) {
        if (!AuraState.user.uid || !ctx.bookId) return;
        const chats = ((AuraState.data.settings && AuraState.data.settings.oracleChats) || []).concat(chatObj).slice(-100);
        AuraState.data.oracleChats = chats.map((c, i) => ({ id: c.id || `chat_${i}`, ...c }));
        await this.updateSettings({ oracleChats: chats });
        if (typeof window.renderOracleChats === 'function') window.renderOracleChats();
    },

    // --- Arsip tutup buku ---
    saveArchive: async function (data) {
        this._checkAuth();
        const row = legacyArchiveToRow(data, ctx.bookId);
        const { data: inserted, error } = await sb.from('archives').insert(row).select('*').single();
        if (error) fail(error, 'Menyimpan arsip');
        ctx.archiveUuidByLegacy.set(inserted.legacy_id || inserted.id, inserted.id);
        await this.saveAuditLog("ARSIP.CREATE", `Tutup Buku: ${data.name}`);
        return archiveRowToLegacy(inserted);
    },

    getArchives: async function () {
        this._checkAuth();
        const { data, error } = await sb.from('archives').select('*')
            .eq('book_id', ctx.bookId).order('created_at', { ascending: false });
        if (error) fail(error, 'Memuat arsip');
        ctx.archiveUuidByLegacy.clear();
        return (data || []).map(row => {
            const a = archiveRowToLegacy(row);
            ctx.archiveUuidByLegacy.set(a.id, row.id);
            return a;
        });
    },

    deleteArchive: async function (id) {
        this._checkAuth();
        let uuid = ctx.archiveUuidByLegacy.get(String(id)) || (isUuid(id) ? id : null);
        if (!uuid) {
            const { data } = await sb.from('archives').select('id').eq('book_id', ctx.bookId).eq('legacy_id', String(id)).maybeSingle();
            uuid = data && data.id;
        }
        if (!uuid) throw new Error("Arsip tidak ditemukan: " + id);
        const { error } = await sb.from('archives').delete().eq('id', uuid);
        if (error) fail(error, 'Menghapus arsip');
        await this.saveAuditLog("ARSIP.DELETE", `Membakar Arsip Laporan ID: ${id}`);
    },

    refreshAll: async function () {
        this._checkAuth();
        await refreshAll();
    },

    getBookId: function () { return ctx.bookId; }
};

window.SupabaseService = SupabaseService;
