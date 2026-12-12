/**
 * Navigation & UI State Handlers
 * Mengelola perpindahan tab, tema (Serenity), filter, dan mata uang.
 */

import { AuraState } from '../core/state.js';
import { AuraUtils } from '../core/utils.js';
import { Logger } from '../core/logger.js';

// ============================================================================
// SISTEM NAVIGASI TAB (SINGLE PAGE APPLICATION)
// ============================================================================

// Perpindahan tab meluncur seperti UI ponsel modern: tampilan baru masuk
// dari sisi arah tab-nya, tampilan lama bergeser sebagian ke arah berlawanan
// (paralaks). Setiap tampilan adalah lapisan mandiri di dalam #view-container
// (lihat style.css) sehingga posisi gulir tiap tab tersimpan. Bila animasi
// tidak tersedia / gerak dikurangi, perpindahan terjadi seketika.
const TAB_SLIDE_ORDER = ['dashboard', 'transactions', 'analytics', 'budgets', 'oracle'];
let viewAnim = null;

// Riwayat navigasi internal (perintah Gmr 12 Des 2026): tombol back HP
// kembali ke menu sebelumnya selangkah demi selangkah; pemberhentian
// terakhir dashboard; hanya di dashboard back keluar aplikasi. Setiap
// perpindahan menu menanam satu entri history; popstate menelusurinya.
// Modal yang terbuka ditutup lebih dulu oleh back.
let navTumpukan = ['dashboard'];
let navDariPop = false;
let navAbaikanPop = 0;
try { history.replaceState({ auraView: 'dashboard' }, ''); } catch (e) {}
// Satu penangan back untuk dua jalur: popstate (peramban/PWA) dan tombol
// back Android Capacitor (nav-gestures mendelegasikan ke sini). Di Android,
// plugin App mencegat backButton SEBELUM WebView menelusuri history, jadi
// popstate tidak pernah terpicu di perangkat — penangan lama di
// nav-gestures yang hanya mengenal 5 tab membuat halaman non-tab (Utang &
// Piutang, Brankas, Sampah) terbaca "dashboard" lalu exitApp (bug video
// Gmr 12 Des 2026 20:19 JST). Mengembalikan true bila back tertangani
// (modal ditutup / menu mundur selangkah); false hanya di dashboard tanpa
// modal — pemanggil Capacitor lalu exitApp, peramban keluar alami.
window.auraTanganiBack = function (dariPopstate) {
    if (document.body.classList.contains('share-selecting')) {
        // Mode pilih-bagikan punya penanda history sendiri (share-trx).
        if (!dariPopstate) { try { history.back(); } catch (e) {} }
        return true;
    }
    const modalTerbuka = Array.prototype.filter.call(
        document.querySelectorAll('[id^="modal-"]:not(.hidden)'),
        function (el) { return el.id !== 'modal-login' && getComputedStyle(el).display !== 'none'; }
    );
    if (modalTerbuka.length && typeof window.closeModal === 'function') {
        window.closeModal(modalTerbuka[modalTerbuka.length - 1].id);
        // Dari popstate, satu entri history sudah terpakai: tanam lagi agar
        // tumpukan menu tetap sejajar. Dari backButton, history tidak
        // bergerak, jadi tidak ada yang perlu ditanam.
        if (dariPopstate) {
            try { history.pushState({ auraView: AuraState.system.activeView || 'dashboard' }, ''); } catch (e) {}
        }
        return true;
    }
    if (navTumpukan.length > 1) {
        navTumpukan.pop();
        const tujuan = navTumpukan[navTumpukan.length - 1];
        navDariPop = true;
        try { window.switchView(tujuan); } finally { navDariPop = false; }
        if (!dariPopstate) {
            // Sejajarkan history WebView: konsumsi satu entri tertanam
            // tanpa memicu penanganan popstate kedua.
            navAbaikanPop++;
            try { history.back(); } catch (e) { navAbaikanPop--; }
        }
        return true;
    }
    return false;
};
window.addEventListener('popstate', function () {
    if (navAbaikanPop > 0) { navAbaikanPop--; return; }
    window.auraTanganiBack(true);
});

function finalizeViewAnim() {
    if (!viewAnim) return;
    viewAnim.anims.forEach(function(a) { try { a.cancel(); } catch (e) {} });
    if (viewAnim.prevEl && viewAnim.prevEl !== viewAnim.targetEl) {
        viewAnim.prevEl.classList.add('hidden');
        viewAnim.prevEl.classList.remove('block');
    }
    [viewAnim.prevEl, viewAnim.targetEl].forEach(function(el) {
        if (!el) return;
        el.style.zIndex = '';
        el.style.transform = '';
        el.style.background = '';
        el.style.boxShadow = '';
    });
    viewAnim = null;
    document.documentElement.classList.remove('view-anim');
}

window.switchView = function(viewId) {
    const views = ['dashboard', 'transactions', 'analytics', 'budgets', 'oracle', 'trash', 'brankas', 'utang-piutang', 'utang-piutang-detail'];
    finalizeViewAnim();

    const prevId = AuraState.system.activeView;
    const prevEl = prevId ? document.getElementById(`view-${prevId}`) : null;
    const targetEl = document.getElementById(`view-${viewId}`);

    for (let i = 0; i < views.length; i++) {
        if (views[i] === viewId || views[i] === prevId) continue;
        AuraUtils.safeDOM(`view-${views[i]}`, function(el) {
            el.classList.add('hidden');
            el.classList.remove('block');
        });
    }

    AuraUtils.safeDOM(`view-${viewId}`, function(el) {
        el.classList.remove('hidden');
        el.classList.add('block');
    });

    // Hormati juga pengaturan Kurangi Gerakan milik aplikasi (Aura Motion
    // Engine), bukan hanya preferensi sistem operasi.
    const reduced = window.AuraMotionReduced ? window.AuraMotionReduced() : (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (prevEl && targetEl && prevEl !== targetEl && typeof targetEl.animate === 'function' && !reduced) {
        const pi = TAB_SLIDE_ORDER.indexOf(prevId);
        const ni = TAB_SLIDE_ORDER.indexOf(viewId);
        let dir = 1;
        if (pi >= 0 && ni >= 0) dir = ni >= pi ? 1 : -1;
        else if (pi === -1 && ni >= 0) dir = -1;

        prevEl.style.zIndex = '1';
        targetEl.style.zIndex = '2';
        targetEl.style.background = 'var(--bg-base)';
        targetEl.style.boxShadow = dir > 0 ? '-18px 0 36px rgba(0,0,0,0.45)' : '18px 0 36px rgba(0,0,0,0.45)';

        const easing = 'cubic-bezier(.32,.72,.24,1)';
        const inAnim = targetEl.animate(
            [{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }],
            { duration: 300, easing: easing }
        );
        const outAnim = prevEl.animate(
            [{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 28}%)` }],
            { duration: 300, easing: easing }
        );
        viewAnim = { anims: [inAnim, outAnim], prevEl: prevEl, targetEl: targetEl };
        document.documentElement.classList.add('view-anim');
        inAnim.onfinish = function() { finalizeViewAnim(); };
    } else if (prevEl && prevEl !== targetEl) {
        prevEl.classList.add('hidden');
        prevEl.classList.remove('block');
    }

    AuraState.system.activeView = viewId;


// ============================================================================
// DOCK NAVIGASI PIL MELAYANG (teknik Sistem Salon, 11 Des 2026)
// Indikator diukur pada geometri akhir (transisi lebar dimatikan sesaat),
// lalu meluncur dengan pegasnya sendiri dan meregang sebanding jarak pindah.
// Warna pil + glow per tab; indikator sembunyi bila tampilan aktif bukan tab.
// ============================================================================
const DOCK_WARNA = {
    dashboard:    ['linear-gradient(135deg,#9c5423,#d97e3f)', 'rgba(224,138,76,.5)'],
    transactions: ['linear-gradient(135deg,#3d5a73,#5b84a6)', 'rgba(127,178,217,.5)'],
    analytics:    ['linear-gradient(135deg,#556b35,#7d9b52)', 'rgba(163,184,107,.5)'],
    budgets:      ['linear-gradient(135deg,#8a6a2a,#c49b4a)', 'rgba(217,178,107,.5)'],
    oracle:       ['linear-gradient(135deg,#5f4a7a,#8a6fb0)', 'rgba(180,138,217,.5)']
};
let dockIdx = -1;
function updateDock(viewId) {
    const dock = document.getElementById('aura-dock');
    const ind = document.getElementById('dock-ind');
    if (!dock || !ind) return;
    const tabs = dock.querySelectorAll('.dock-tab');
    let aktif = null, idx = -1;
    tabs.forEach(function (b, i) {
        const on = b.dataset.target === viewId;
        b.classList.toggle('on', on);
        if (on) { aktif = b; idx = i; }
    });
    if (!aktif) { ind.classList.remove('tampil'); dockIdx = -1; return; }
    const warna = DOCK_WARNA[viewId];
    if (warna) {
        dock.style.setProperty('--dock-pill', warna[0]);
        dock.style.setProperty('--dock-glow', warna[1]);
    }
    if (!dock.clientWidth) { dockIdx = -1; return; }
    dock.classList.add('dock-ukur');
    const kiri = aktif.offsetLeft, lebar = aktif.offsetWidth;
    dock.classList.remove('dock-ukur');
    ind.style.left = kiri + 'px';
    ind.style.width = lebar + 'px';
    ind.classList.add('tampil');
    if (dockIdx >= 0 && idx !== dockIdx) {
        const regang = 1 + Math.min(Math.abs(idx - dockIdx) * 0.12, 0.32);
        ind.style.transform = 'scale(' + regang + ', ' + (1 / Math.sqrt(regang)) + ')';
        setTimeout(function () { ind.style.transform = ''; }, 140);
    }
    dockIdx = idx;
}
window.addEventListener('resize', function () { updateDock(AuraState.system.activeView); });
document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { updateDock(AuraState.system.activeView || 'dashboard'); }, 60);
});

    const navBtns = document.querySelectorAll('.nav-btn');
    for (let i = 0; i < navBtns.length; i++) {
        const btn = navBtns[i];
        if (btn.dataset.target === viewId) {
            btn.classList.remove('text-[var(--text-muted)]');
            btn.classList.add('text-[var(--accent-primary)]');
        } else {
            btn.classList.add('text-[var(--text-muted)]');
            btn.classList.remove('text-[var(--accent-primary)]');
        }
    }
    updateDock(viewId);

    if (viewId === 'dashboard' || viewId === 'analytics') {
        if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
    } else if (viewId === 'budgets') {
        if (typeof window.renderRecurringUIForBudget === 'function') window.renderRecurringUIForBudget();
    } else if (viewId === 'oracle') {
        if (typeof window.renderWawasan === 'function') window.renderWawasan();
    } else if (viewId === 'brankas') {
        if (typeof window.renderBrankas === 'function') window.renderBrankas();
    } else if (viewId === 'utang-piutang') {
        if (typeof window.renderDebts === 'function') window.renderDebts();
    } else if (viewId === 'utang-piutang-detail') {
        if (typeof window.renderDebtDetail === 'function') window.renderDebtDetail();
    }

    if (!navDariPop && viewId !== prevId) {
        if (viewId === 'dashboard') {
            // Kembali ke dashboard = pemberhentian terakhir: gulung riwayat
            // yang tertanam agar back berikutnya langsung keluar aplikasi.
            const gulung = navTumpukan.length - 1;
            navTumpukan = ['dashboard'];
            if (gulung > 0) {
                navAbaikanPop += gulung;
                try { history.go(-gulung); } catch (e) { navAbaikanPop = 0; }
            }
        } else if (navTumpukan[navTumpukan.length - 1] !== viewId) {
            navTumpukan.push(viewId);
            try { history.pushState({ auraView: viewId }, ''); } catch (e) {}
        }
    }
};

// ============================================================================
// KONTROL TEMA VISUAL (SERENITY MODE)
// ============================================================================

window.toggleTheme = function() {
    // Daftar tema diperbarui: Neon diganti dengan Serenity
    const themes = ['midnight', 'sakura', 'serenity']; 
    let currentTheme = AuraState.system.theme || document.documentElement.getAttribute('data-theme') || 'midnight';
    
    let currentIndex = themes.indexOf(currentTheme);
    if (currentIndex === -1) currentIndex = 0;
    
    const nextIndex = (currentIndex + 1) % themes.length;
    const nextTheme = themes[nextIndex];
    
    document.documentElement.setAttribute('data-theme', nextTheme);
    // Satu gestur mengganti seluruh varian (dasar + aksen berpasangan)
    const accentPair = { midnight: 'tembaga', sakura: 'sage', serenity: 'frost' };
    if (typeof window.applyAndSaveTheme === 'function') window.applyAndSaveTheme(accentPair[nextTheme] || 'tembaga', true);
    AuraState.system.theme = nextTheme;
    
    if (AuraState.user.uid && window.SupabaseService) {
        window.SupabaseService.updateSettings({ theme: nextTheme }).catch(err => {
            Logger.warn('Navigation', 'Gagal menyimpan preferensi tema ke Cloud', err);
        });
    }
    
    const themeLabel = { midnight: 'TEMBAGA', sakura: 'SAGE', serenity: 'FROST' };
    if (window.showToast) window.showToast(`Tampilan berganti ke varian: ${themeLabel[nextTheme] || nextTheme.toUpperCase()}`);
};

// ============================================================================
// FILTER, MULTI-USER & MODE PERIODE WAKTU
// ============================================================================

window.changeViewMode = function(mode) {
    AuraState.filters.periodMode = mode;
    if (window.updatePeriodRangeLabel) window.updatePeriodRangeLabel();
    // Ingat pilihan rentang terakhir agar tidak kembali ke Bulan Ini
    // setiap aplikasi ditutup/dibuka lagi.
    try { localStorage.setItem('aurafi_period_mode', mode); } catch (e) {}
    // Bersihkan rentang custom kalau user balik ke mode siklus/bulan/semua
    AuraState.filters.customStart = null;
    AuraState.filters.customEnd = null;
    
    const modes = ['period', 'month', 'all'];
    for (let i = 0; i < modes.length; i++) {
        AuraUtils.safeDOM(`btn-mode-${modes[i]}`, function(el) {
            if (modes[i] === mode) {
                el.classList.add('text-accent', 'bg-white/10');
            } else {
                el.classList.remove('text-accent', 'bg-white/10');
            }
        });
    }
    
    if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
    // FITUR BARU: Analytics sekarang ikut pakai AuraState.filters.periodMode
    // yang sama (lihat perbaikan di analytics.js), jadi harus ikut di-refresh juga.
    if (typeof window.renderAnalytics === 'function') window.renderAnalytics();
};

// FITUR BARU: siklus "16-15" sebelumnya paten di kode. Sekarang tanggal mulainya
// bisa diatur user sendiri (disimpan di settings.cycleStartDay), berlaku untuk
// SEMUA fitur yang pakai mode 'period' (Dashboard, Analytics, Download CSV)
// karena semuanya sudah disatukan lewat AuraUtils.getPeriodRange().
window.promptCycleStartDay = function() {
    const current = AuraState.data.settings?.cycleStartDay || 16;
    window.AuraAlert.prompt("Tanggal berapa siklus bulanan dimulai? (2-28):", String(current), (val) => {
        if (val === null) return;
        const day = parseInt(val, 10);
        if (isNaN(day) || day < 2 || day > 28) {
            if (window.showToast) window.showToast("Masukkan angka 2-28.", true);
            return;
        }
        
        if (!AuraState.data.settings) AuraState.data.settings = {};
        AuraState.data.settings.cycleStartDay = day;
        
        if (AuraState.user.uid && window.SupabaseService) {
            window.SupabaseService.updateSettings({ cycleStartDay: day }).catch(err => Logger.warn('Navigation', 'Gagal simpan hari siklus', err));
        }
        
        window.updateCycleButtonLabel();
        if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
        if (typeof window.renderAnalytics === 'function') window.renderAnalytics();
        if (window.showToast) window.showToast(`Siklus diatur mulai tanggal ${day}.`);
    });
};

// FITUR BARU: siklus mengikuti tanggal gajian nyata. Tombol "Mulai Siklus
// Baru" mencatat tanggal gajian (bawaan: hari ini, boleh diubah) sebagai
// jangkar siklus baru di settings.cycleAnchors. getPeriodRange memakai
// jangkar terakhir sebagai awal siklus berjalan, jadi siklus tidak lagi
// paten di tanggal tetap. Ren juga memasang jangkar yang sama setiap kali
// gaji dicatat, jadi tombol ini jalur manual cadangannya.
window.startNewCycle = function() {
    const now = new Date();
    const pad = function(n) { return String(n).padStart(2, '0'); };
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    window.AuraAlert.prompt("Mulai siklus baru — tanggal gajian (YYYY-MM-DD):", todayStr, (val) => {
        if (val === null) return;
        const str = String(val).trim();
        const d = new Date(str + 'T00:00:00');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || isNaN(d.getTime())) {
            if (window.showToast) window.showToast("Format tanggal tidak valid.", true);
            return;
        }
        if (d.getTime() > now.getTime()) {
            if (window.showToast) window.showToast("Tanggal gajian tidak boleh di masa depan.", true);
            return;
        }
        
        if (!AuraState.data.settings) AuraState.data.settings = {};
        const anchors = Array.isArray(AuraState.data.settings.cycleAnchors) ? [...AuraState.data.settings.cycleAnchors] : [];
        if (!anchors.includes(str)) anchors.push(str);
        anchors.sort();
        AuraState.data.settings.cycleAnchors = anchors;
        AuraState.data.settings.cycleAnchorDate = str;
        
        if (AuraState.user.uid && window.SupabaseService) {
            window.SupabaseService.updateSettings({ cycleAnchors: anchors, cycleAnchorDate: str }).catch(err => Logger.warn('Navigation', 'Gagal simpan jangkar siklus', err));
        }
        
        window.updateCycleButtonLabel();
        if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
        if (typeof window.renderAnalytics === 'function') window.renderAnalytics();
        if (window.showToast) window.showToast(`Siklus baru dimulai ${str}.`);
    });
};

// Perbarui label tombol "Siklus" supaya mencerminkan jangkar yang dipakai
window.updateCycleButtonLabel = function() {
    const anchorStr = AuraState.data.settings?.cycleAnchorDate;
    const anchor = anchorStr ? new Date(anchorStr + 'T00:00:00') : null;
    AuraUtils.safeDOM('btn-mode-period', el => {
        if (anchor && !isNaN(anchor.getTime())) {
            el.innerHTML = `Siklus ${anchor.getDate()}/${anchor.getMonth() + 1}`;
        } else if (Number(AuraState.data.settings?.cycleRoutineDay) >= 1) {
            el.innerHTML = `Siklus ~${Number(AuraState.data.settings.cycleRoutineDay)}`;
        } else {
            const day = AuraState.data.settings?.cycleStartDay || 16;
            el.innerHTML = `Siklus ${day}-${day - 1}`;
        }
    });
};

window.applyFilters = function() {
    AuraUtils.safeDOM('filter-search', el => AuraState.filters.search = el.value || '');
    AuraUtils.safeDOM('filter-category', el => AuraState.filters.category = el.value || 'ALL');
    
    if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
};

// ============================================================================
// KONTROL MATA UANG
// ============================================================================

// PERBAIKAN: Sebelumnya ada DUA definisi window.setCurrency (di sini dan di
// main.js). Karena main.js dievaluasi belakangan, definisinya menimpa versi
// ini — dan versi main.js TIDAK PERNAH menyimpan preferensi mata uang ke
// Firebase (cuma ke localStorage), jadi preferensi mata uang gagal sinkron
// lintas perangkat. Definisi duplikat di main.js sudah dihapus; versi di sini
// sekarang jadi satu-satunya sumber, dan tetap menulis ke localStorage juga
// (agar bisa langsung dipakai untuk render awal sebelum Firebase termuat).
window.setCurrency = function(curr) {
    if (curr !== 'JPY' && curr !== 'IDR') return;
    AuraState.system.displayCurrency = curr;
    AuraState.system.currency = curr;

    try { localStorage.setItem('aurafi_active_currency', curr); } catch(e) { /* abaikan jika storage diblokir */ }
    
    const btnJpy = document.getElementById('btn-curr-jpy');
    const btnIdr = document.getElementById('btn-curr-idr');
    
    if (btnJpy && btnIdr) {
        if (curr === 'JPY') {
            btnJpy.className = "px-2.5 py-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all bg-accent text-[var(--invert-contrast)]";
            btnIdr.className = "px-2.5 py-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all text-[var(--text-muted)]";
        } else {
            btnIdr.className = "px-2.5 py-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all bg-accent text-[var(--invert-contrast)]";
            btnJpy.className = "px-2.5 py-1.5 rounded-lg text-[9px] font-black tracking-wider transition-all text-[var(--text-muted)]";
        }
    }
    
    if (AuraState.user.uid && window.SupabaseService) {
        window.SupabaseService.updateSettings({ currency: curr }).catch(err => Logger.warn('Navigation', 'Gagal menyimpan mata uang', err));
    }
    
    if (typeof window.perbaruiLabelSatuanInput === 'function') window.perbaruiLabelSatuanInput();

    if (typeof window.loadRealtimeDatabaseData === 'function') {
        window.loadRealtimeDatabaseData(true);
    } else if (typeof window.debouncedCalculateAll === 'function') {
        window.debouncedCalculateAll();
    }
};

// ============================================================================
// UI TOGGLES
// ============================================================================

window.toggleGoalForm = function() {
    AuraUtils.safeDOM('goal-form', el => el.classList.toggle('hidden'));
};

window.promptBudget = function() {
    // Limit kini BERCAP mata uang tampilan saat dipasang (pola yang sama
    // seperti dompet/utang): prompt menyebut satuannya dengan jelas, cap
    // disimpan bersama angka, dan dasbor mengonversi dari cap itu. Dulu
    // angka disimpan mentah lalu selalu dianggap yen di dasbor, jadi limit
    // 5.000.000 yang dipasang pada posisi IDR tertampil Rp551jt.
    const curr = AuraState.system.displayCurrency || 'JPY';
    // Menggunakan AURA ALERT PROMPT untuk UI yang lebih premium
    window.AuraAlert.prompt(`Batas Pengeluaran Pribadi — dalam ${AuraUtils.labelSatuan(curr)}, mengikuti posisi tampilan saat ini:`, "Masukkan nominal...", (amt) => {
        if (amt !== null) {
            const parsedAmt = AuraUtils.parseNominal(amt);
            if (!isNaN(parsedAmt) && parsedAmt >= 0) {
                AuraState.data.monthlyBudget = parsedAmt;
                AuraState.data.monthlyBudgetCurrency = curr;
                if (AuraState.user.uid && window.SupabaseService) {
                    window.SupabaseService.updateSettings({ monthlyBudget: { limit: parsedAmt, currency: curr } });
                }
                if (typeof window.debouncedCalculateAll === 'function') window.debouncedCalculateAll();
                if (window.showToast) window.showToast(`Limit pribadi diperbarui!`);
            } else {
                if (window.showToast) window.showToast("Input tidak valid!", true);
            }
        }
    }, { formatRibuan: true });
};

// Label satuan pada kolom-kolom nominal: selalu mengikuti mata uang
// tampilan saat ini, agar user tahu ia mengetik dalam mata uang apa.
window.perbaruiLabelSatuanInput = function() {
    const teks = ' — ' + AuraUtils.labelSatuan(AuraState.system.displayCurrency || 'JPY');
    // Saat form tagihan sedang dalam mode edit, label nominal mengikuti
    // mata uang TAGIHAN yang diedit — bukan mata uang tampilan.
    AuraUtils.safeDOM('new-rec-amt-unit', el => {
        const editCurr = (AuraState.temp && AuraState.temp.editRecurringId) ? AuraState.temp.editRecurringCurrency : null;
        el.innerText = editCurr ? ' — ' + AuraUtils.labelSatuan(editCurr) + ' (mata uang tagihan ini)' : teks;
    });
    AuraUtils.safeDOM('catbudget-new-amt-unit', el => el.innerText = teks);
    AuraUtils.safeDOM('goal-target-unit', el => el.innerText = teks);
    AuraUtils.safeDOM('debt-jumlah-unit', el => el.innerText = teks);
    AuraUtils.safeDOM('wallet-form-initial-unit', el => el.innerText = teks);
};

// Keterangan rentang tanggal yang sedang ditampilkan (di atas pemilih Siklus/Bulan Ini/Semua)
window.updatePeriodRangeLabel = function() {
    const el = document.getElementById('period-range-label');
    if (!el) return;
    const mode = (window.AuraState && AuraState.filters && AuraState.filters.periodMode) || 'month';
    if (mode === 'all') { el.textContent = 'Menampilkan semua data yang tercatat'; return; }
    try {
        const r = AuraUtils.getPeriodRange();
        const fmt = function(ts) { return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); };
        el.textContent = 'Data: ' + fmt(r.start) + ' – ' + fmt(r.end);
    } catch (e) { el.textContent = ''; }
};
