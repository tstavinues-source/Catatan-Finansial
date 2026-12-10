/**
 * Pemeta data murni AuraFi: bentuk warisan RTDB (yang dipakai seluruh UI)
 * <-> baris Postgres Supabase (skema `aurafi`).
 * Berkas ini TANPA impor & tanpa efek samping supaya bisa diuji di Node.
 */

export const VALID_TIPE = [
    'pemasukan', 'pengeluaran', 'mutasi_masuk', 'mutasi_keluar',
    'utangpiutang_masuk', 'utangpiutang_keluar', 'nabung'
];

export const DEFAULT_KELOMPOK = ['Pribadi', 'Kewajiban Terpisah', 'Pemasukan'];

const num = (v, d = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
};

const dateOnly = (v) => {
    if (!v) return null;
    const s = String(v);
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};

export const normalizeMonthKey = (v) => {
    if (!v) return null;
    const m = String(v).match(/^(\d{4})-(\d{1,2})$/);
    if (!m) return String(v);
    return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}`;
};

export const legacyMonthKey = (v) => {
    if (!v) return null;
    const m = String(v).match(/^(\d{4})-(\d{1,2})$/);
    if (!m) return String(v);
    // Bentuk warisan auto-biller: "2026-6" (tanpa nol di depan).
    return `${m[1]}-${Number(m[2])}`;
};

export const isUuid = (v) =>
    typeof v === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// ---------------------------------------------------------------------------
// Transaksi
// ctx: { bookId, walletUuidByLegacy: Map, walletLegacyByUuid: Map,
//        categoryUuidByName: Map(lowerName->uuid),
//        categoryNameByUuid: Map(uuid->name) }
// ---------------------------------------------------------------------------

export function legacyTrxToRow(data, ctx) {
    const tipeRaw = String(data.tipe || data.jenis || 'pengeluaran');
    const tipe = VALID_TIPE.includes(tipeRaw) ? tipeRaw : 'pengeluaran';
    const kategori = (data.kategori || data.category || 'Lainnya').toString();
    const walletLegacy = data.wallet_id || data.walletId || null;
    const row = {
        book_id: ctx.bookId,
        legacy_id: data.id && !isUuid(data.id) ? String(data.id) : (data.legacy_id || null),
        tanggal: dateOnly(data.tanggal) || new Date().toISOString().slice(0, 10),
        tipe,
        nominal: Math.max(0, num(data.nominal)),
        mata_uang: data.mata_uang === 'IDR' ? 'IDR' : 'JPY',
        category_id: ctx.categoryUuidByName.get(kategori.trim().toLowerCase()) || null,
        kategori_nama: kategori,
        merchant: data.merchantName || data.storeName || data.merchant || null,
        description: data.description || null,
        is_custom_description: !!data.isCustomDescription,
        metode_pembayaran: data.metode_pembayaran || data.paymentMethod || null,
        wallet_id: walletLegacy
            ? (isUuid(walletLegacy) ? walletLegacy : (ctx.walletUuidByLegacy.get(String(walletLegacy)) || null))
            : null,
        pair_id: data.pair_id || data.pairId || null,
        admin_fee: Math.max(0, num(data.admin_fee)),
        legacy_user_id: data.user_id || null,
        is_deleted: !!data.is_deleted,
        source: 'app'
    };
    if (data.id && isUuid(data.id)) row.id = data.id;
    return row;
}

export function legacyItemsToRows(items, transactionUuid, ctx) {
    if (!Array.isArray(items)) return [];
    return items.filter(it => it && typeof it === 'object').map((it, idx) => {
        const kat = (it.kategori_barang || it.kategori || it.category || it.sub_kategori || '').toString();
        return {
            transaction_id: transactionUuid,
            legacy_item_id: it.itemId || it.id || null,
            nama_barang: (it.nama_barang || it.name || 'Item').toString(),
            qty: num(it.qty, 1) || 1,
            harga: num(it.harga),
            category_id: kat ? (ctx.categoryUuidByName.get(kat.trim().toLowerCase()) || null) : null,
            kategori_nama: kat || null,
            kelompok: (it.kelompok || 'Pribadi').toString(),
            payment_method: it.paymentMethod || it.payment_method || null,
            tax_rate: num(it.tax_rate),
            item_timestamp: it.timestamp || null,
            sort_order: idx
        };
    });
}

export function rowToLegacyTrx(row, ctx) {
    const items = (row.transaction_items || [])
        .slice()
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        .map(it => ({
            itemId: it.legacy_item_id || it.id,
            nama_barang: it.nama_barang,
            qty: num(it.qty, 1),
            harga: num(it.harga),
            kategori_barang: it.kategori_nama || (it.category_id ? (ctx.categoryNameByUuid.get(it.category_id) || '') : ''),
            kelompok: it.kelompok || 'Pribadi',
            paymentMethod: it.payment_method || '',
            tax_rate: num(it.tax_rate),
            timestamp: it.item_timestamp || row.created_at
        }));
    const trx = {
        id: row.legacy_id || row.id,
        _uuid: row.id,
        tanggal: row.tanggal,
        tipe: row.tipe,
        nominal: num(row.nominal),
        mata_uang: row.mata_uang,
        kategori: row.kategori_nama || (row.category_id ? (ctx.categoryNameByUuid.get(row.category_id) || 'Lainnya') : 'Lainnya'),
        merchantName: row.merchant || '',
        storeName: row.merchant || '',
        description: row.description || '',
        isCustomDescription: !!row.is_custom_description,
        metode_pembayaran: row.metode_pembayaran || '',
        wallet_id: row.wallet_id ? (ctx.walletLegacyByUuid.get(row.wallet_id) || row.wallet_id) : null,
        pair_id: row.pair_id || null,
        admin_fee: num(row.admin_fee),
        user_id: row.legacy_user_id || '',
        is_deleted: !!row.is_deleted,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        items
    };
    if (row.is_deleted) trx.deletedAt = row.updated_at;
    // Pencegat legacy yang sama seperti lapisan lama: mutasi lawas dikenali
    // dari awalan nama merchant bila tipenya belum mutasi_*.
    if (trx.tipe !== 'mutasi_keluar' && trx.tipe !== 'mutasi_masuk' && typeof trx.merchantName === 'string') {
        const m = trx.merchantName.toLowerCase();
        if (m.startsWith('mutasi ke ')) trx.tipe = 'mutasi_keluar';
        else if (m.startsWith('mutasi dari ')) trx.tipe = 'mutasi_masuk';
    }
    return trx;
}

// ---------------------------------------------------------------------------
// Dompet
// ---------------------------------------------------------------------------

export function walletRowToLegacy(row) {
    return {
        id: row.legacy_id || row.id,
        _uuid: row.id,
        name: row.name,
        type: row.wallet_type || 'cashless',
        is_hidden: !!row.is_hidden,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

export function legacyWalletToRow(w, bookId) {
    const row = {
        book_id: bookId,
        legacy_id: w.id && !isUuid(w.id) ? String(w.id) : null,
        name: (w.name || 'Dompet').toString(),
        wallet_type: w.type === 'tunai' ? 'tunai' : 'cashless',
        is_hidden: !!w.is_hidden
    };
    if (w.id && isUuid(w.id)) row.id = w.id;
    if (w._uuid) row.id = w._uuid;
    return row;
}

// ---------------------------------------------------------------------------
// Kategori
// ---------------------------------------------------------------------------

export function categoryRowToLegacy(row, legacyIdByUuid) {
    return {
        name: row.name,
        type: row.cat_type || 'expense',
        icon: row.icon || 'fa-tags',
        color: row.color || '#6b7280',
        parentId: row.parent_id ? (legacyIdByUuid.get(row.parent_id) || row.parent_id) : null,
        _uuid: row.id
    };
}

// ---------------------------------------------------------------------------
// Tujuan tabungan (goals)
// ---------------------------------------------------------------------------

export function goalRowToLegacy(row) {
    return {
        id: row.legacy_id || row.id,
        _uuid: row.id,
        name: row.name,
        jenis: row.jenis || 'misi',
        targetAmount: num(row.target_amount),
        savedAmount: num(row.saved_amount),
        startDate: row.start_date || '',
        targetDate: row.target_date || '',
        frequencyDays: row.frequency_days != null ? num(row.frequency_days) : null,
        periodVal: row.period_val != null ? num(row.period_val) : 1,
        periodUnit: row.period_unit || 'bulan',
        currency: row.currency || 'JPY'
    };
}

export function legacyGoalToRow(g, bookId) {
    const row = {
        book_id: bookId,
        legacy_id: g.id && !isUuid(g.id) ? String(g.id) : null,
        name: (g.name || 'Tujuan').toString(),
        jenis: g.jenis === 'simpanan' ? 'simpanan' : 'misi',
        target_amount: num(g.targetAmount),
        saved_amount: num(g.savedAmount),
        start_date: dateOnly(g.startDate),
        target_date: dateOnly(g.targetDate),
        frequency_days: g.frequencyDays != null ? Math.round(num(g.frequencyDays)) : null,
        period_val: g.periodVal != null ? Math.round(num(g.periodVal)) : null,
        period_unit: ['hari', 'minggu', 'bulan'].includes(g.periodUnit) ? g.periodUnit : null,
        currency: g.currency === 'IDR' ? 'IDR' : 'JPY',
        is_deleted: !!g.is_deleted
    };
    if (g._uuid) row.id = g._uuid;
    else if (g.id && isUuid(g.id)) row.id = g.id;
    return row;
}

// ---------------------------------------------------------------------------
// Tagihan berulang
// ---------------------------------------------------------------------------

export function billRowToLegacy(row, walletLegacyByUuid) {
    return {
        name: row.name,
        amount: num(row.amount),
        date: row.bill_date,
        method: row.method || 'cashless',
        wallet_id: row.wallet_id ? (walletLegacyByUuid.get(row.wallet_id) || row.wallet_id) : null,
        currency: row.currency || null,
        lastExecutedMonth: legacyMonthKey(row.last_executed_month)
    };
}

export function legacyBillToRow(rp, legacyId, ctx) {
    const walletLegacy = rp.wallet_id || null;
    return {
        book_id: ctx.bookId,
        legacy_id: legacyId && !isUuid(legacyId) ? String(legacyId) : null,
        name: (rp.name || 'Tagihan').toString(),
        amount: Math.max(0, num(rp.amount)),
        bill_date: Math.min(31, Math.max(1, Math.round(num(rp.date, 1)) || 1)),
        method: rp.method || null,
        wallet_id: walletLegacy
            ? (isUuid(walletLegacy) ? walletLegacy : (ctx.walletUuidByLegacy.get(String(walletLegacy)) || null))
            : null,
        currency: rp.currency === 'IDR' ? 'IDR' : (rp.currency === 'JPY' ? 'JPY' : null),
        last_executed_month: normalizeMonthKey(rp.lastExecutedMonth),
        is_active: rp.is_active !== false
    };
}

// ---------------------------------------------------------------------------
// Utang / piutang
// ---------------------------------------------------------------------------

export function debtRowToLegacy(row, payments, ctx) {
    return {
        id: row.legacy_id || row.id,
        _uuid: row.id,
        arah: row.arah,
        pihak: row.pihak,
        jumlah: num(row.jumlah),
        tanggal_mulai: row.tanggal_mulai || '',
        jatuh_tempo: row.jatuh_tempo || '',
        wallet_id: row.wallet_id ? (ctx.walletLegacyByUuid.get(row.wallet_id) || row.wallet_id) : null,
        catatan: row.catatan || '',
        mata_uang: row.mata_uang,
        trx_awal_id: row.trx_awal_id ? (ctx.trxLegacyByUuid.get(row.trx_awal_id) || row.trx_awal_id) : null,
        is_deleted: !!row.is_deleted,
        createdAt: row.created_at,
        pembayaran: (payments || []).map(p => ({
            id: p.id,
            jumlah: num(p.jumlah),
            tanggal: p.tanggal || '',
            wallet_id: null,
            trx_id: p.trx_id ? (ctx.trxLegacyByUuid.get(p.trx_id) || p.trx_id) : null,
            catatan: p.catatan || '',
            is_deleted: !!p.is_deleted,
            createdAt: p.created_at
        }))
    };
}

export function legacyDebtToRow(d, ctx) {
    const row = {
        book_id: ctx.bookId,
        legacy_id: d.id && !isUuid(d.id) ? String(d.id) : null,
        arah: d.arah === 'piutang' ? 'piutang' : 'utang',
        pihak: (d.pihak || '').toString(),
        jumlah: Math.max(0, num(d.jumlah)),
        tanggal_mulai: dateOnly(d.tanggal_mulai),
        jatuh_tempo: dateOnly(d.jatuh_tempo),
        wallet_id: d.wallet_id
            ? (isUuid(d.wallet_id) ? d.wallet_id : (ctx.walletUuidByLegacy.get(String(d.wallet_id)) || null))
            : null,
        catatan: d.catatan || null,
        mata_uang: d.mata_uang === 'IDR' ? 'IDR' : 'JPY',
        trx_awal_id: d.trx_awal_id
            ? (isUuid(d.trx_awal_id) ? d.trx_awal_id : (ctx.trxUuidByLegacy.get(String(d.trx_awal_id)) || null))
            : null,
        is_deleted: !!d.is_deleted
    };
    if (d._uuid) row.id = d._uuid;
    else if (d.id && isUuid(d.id)) row.id = d.id;
    return row;
}

// ---------------------------------------------------------------------------
// Arsip tutup buku
// ---------------------------------------------------------------------------

export function archiveRowToLegacy(row) {
    return {
        id: row.legacy_id || row.id,
        _uuid: row.id,
        name: row.name,
        startDate: row.start_date,
        endDate: row.end_date,
        income: num(row.income),
        expense: num(row.expense),
        report: row.report || '',
        summary: row.summary || null,
        createdAt: row.created_at
    };
}

export function legacyArchiveToRow(a, bookId) {
    return {
        book_id: bookId,
        legacy_id: a.id && !isUuid(a.id) ? String(a.id) : null,
        name: (a.name || 'Arsip').toString(),
        start_date: dateOnly(a.startDate) || new Date().toISOString().slice(0, 10),
        end_date: dateOnly(a.endDate) || dateOnly(a.startDate) || new Date().toISOString().slice(0, 10),
        income: num(a.income),
        expense: num(a.expense),
        report: a.report || null,
        summary: a.summary || null
    };
}

// ---------------------------------------------------------------------------
// Pengaturan: baris settings + profil -> objek settings warisan
// ---------------------------------------------------------------------------

export function settingsRowToLegacy(row, profileRow, extraParts) {
    const extra = (row && row.extra && typeof row.extra === 'object') ? row.extra : {};
    const s = { ...extra };
    s.currency = (row && row.currency) || extra.currency || 'JPY';
    if (row && row.monthly_budget_limit != null) {
        s.monthlyBudget = {
            limit: num(row.monthly_budget_limit),
            currency: extra.monthlyBudgetCurrency || row.currency || null
        };
    }
    if (row && Array.isArray(row.cycle_anchors)) s.cycleAnchors = row.cycle_anchors;
    if (row && row.mode_konfirmasi) s.modeKonfirmasi = row.mode_konfirmasi;
    if (row && row.legal_consent) s.legalConsent = row.legal_consent;
    // gemini_keys_encrypted disimpan sebagai teks JSON (kolom text).
    if (row && row.gemini_keys_encrypted) {
        try { s.geminiKeysEncrypted = JSON.parse(row.gemini_keys_encrypted); }
        catch (e) { s.geminiKeysEncrypted = extra.geminiKeysEncrypted || []; }
    } else if (!s.geminiKeysEncrypted) s.geminiKeysEncrypted = [];
    if (!s.groqKeysEncrypted) s.groqKeysEncrypted = [];
    const profile = { ...(extra.profile || {}) };
    if (profileRow) {
        if (profileRow.nickname) profile.nickname = profileRow.nickname;
        if (profileRow.full_name) profile.fullName = profileRow.full_name;
        if (profileRow.country) profile.country = profileRow.country;
    }
    s.profile = profile;
    if (extraParts) {
        if (extraParts.customCategories) s.customCategories = extraParts.customCategories;
        if (extraParts.categoryMappings) s.categoryMappings = extraParts.categoryMappings;
        if (extraParts.recurringPayments) s.recurringPayments = extraParts.recurringPayments;
        if (extraParts.customKelompok) s.customKelompok = extraParts.customKelompok;
    }
    if (!s.customCategories) s.customCategories = {};
    if (!s.categoryMappings) s.categoryMappings = {};
    if (!s.recurringPayments) s.recurringPayments = {};
    return s;
}
