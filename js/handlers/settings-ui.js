/**
 * Settings UI Handlers & Renderers
 * Mengelola Form Profil, Preferensi AI, Kunci API (Groq Pool & Gemini), Tracker Dinamis AI, Keluarga, & Audit.
 * TELAH DI-UPGRADE DENGAN DYNAMIC ENDPOINT ROUTING (MODEL CHAINING LOAD BALANCER)
 */

import { AuraState } from '../core/state.js';
import { AuraUtils } from '../core/utils.js';
import { APP_CONFIG } from '../config/constants.js';
import { DEFAULT_STAPLES_TRACKERS } from '../config/categories.js';
import { SupabaseService } from '../services/supabase.js';
import { encryptApiKeyForStorage, decryptStoredApiKey, migrateStoredKeys, generateKeySalt, isCurrentFormatEntry } from '../services/ai/key-crypto.js';

// ============================================================================
// 1. PROFIL & PREFERENSI AI 
// ============================================================================

window.saveUserProfile = async function() {
    const nameEl = document.getElementById('user-fullname');
    const nickEl = document.getElementById('user-nickname');
    const countryEl = document.getElementById('user-country');
    const currEl = document.getElementById('user-currency');
    
    if (!nameEl || !nickEl) return;
    
    const name = nameEl.value.trim();
    const nick = nickEl.value.trim();
    const country = countryEl ? countryEl.value : 'Jepang';
    const currency = currEl ? currEl.value : 'JPY';
    
    if (!name || !nick) {
        if (window.showToast) {
            window.showToast("Nama dan Panggilan tidak boleh kosong!", true);
        }
        return;
    }
    
    try {
        await SupabaseService.updateSettings({ 
            profile: { 
                fullName: name, 
                nickname: nick, 
                country: country, 
                defaultCurrency: currency 
            } 
        });
        
        if (typeof window.setCurrency === 'function' && AuraState.system.displayCurrency !== currency) {
            window.setCurrency(currency);
        }
        
        if (window.showToast) {
            window.showToast("Profil, Negara & Mata Uang berhasil disimpan!");
        }
    } catch (e) {
        if (window.showToast) {
            window.showToast("Gagal menyimpan profil.", true);
        }
    }
};

// ============================================================================
// 2. MANAJEMEN KUNCI API (GROQ POOL CLOUD & GEMINI VISION)
// ============================================================================

// Penapis bentuk kunci polos per penyedia (dipakai dekripsi & migrasi).
const isGroqKeyPlain = (p) => typeof p === 'string' && p.startsWith('gsk_');
const isGeminiKeyPlain = (p) => {
    if (typeof p !== 'string') return false;
    const t = p.trim();
    return t.startsWith('AIza') || t.startsWith('AQ.');
};

// Salt enkripsi kunci AI per-pengguna (settings.aiKeySalt): bahan
// penurunan kunci format v2 (WebCrypto) di key-crypto. getAiKeySalt
// baca-saja untuk jalur yang tidak boleh menulis (render, mesin AI);
// ensureAiKeySalt membuat + menyimpan salt pada penulisan kunci pertama
// dan mengembalikannya sesudah itu. Tanpa salt, format v2 tidak bisa
// ditulis maupun dibaca (fail closed) — karena itu jalur tulis WAJIB
// memanggil ensure lebih dulu.
function getAiKeySalt() {
    return AuraState.data?.settings?.aiKeySalt || null;
}
async function ensureAiKeySalt() {
    const existing = getAiKeySalt();
    if (existing) return existing;
    const salt = generateKeySalt();
    await SupabaseService.updateSettings({ aiKeySalt: salt });
    if (!AuraState.data.settings) AuraState.data.settings = {};
    AuraState.data.settings.aiKeySalt = salt;
    return salt;
}

window.toggleTampilkanChat = async function(el) {
    const menyala = !!(el && el.checked);
    try {
        await SupabaseService.updateSettings({ tampilkanChat: menyala });
        AuraState.data.settings.tampilkanChat = menyala;
    } catch (e) { /* tetap terapkan lokal */ AuraState.data.settings.tampilkanChat = menyala; }
    if (typeof window.terapkanVisibilitasChat === 'function') window.terapkanVisibilitasChat();
};

window.addGroqKey = async function() {
    const input = document.getElementById('new-groq-key');
    if (!input) return;
    
    const key = input.value.trim();
    
    if (!key || !key.startsWith('gsk_')) {
        if (window.showToast) {
            window.showToast("Format API Key tidak valid!", true);
        }
        return;
    }
    
    // Enkripsi v2 lewat key-crypto (WebCrypto AES-GCM; kunci diturunkan
    // dari UID + salt per-pengguna). Bila tidak bisa diamankan, batalkan —
    // jangan pernah menyimpan kunci dalam bentuk lemah.
    const uid = AuraState.user?.uid || null;
    const salt = await ensureAiKeySalt().catch(() => null);
    const encryptedBase64 = await encryptApiKeyForStorage(key, uid, salt);
    if (!encryptedBase64) {
        if (window.showToast) {
            window.showToast("Gagal mengamankan kunci. Coba masuk ulang, lalu pasang kembali.", true);
        }
        return;
    }

    try {
        let rawKeys = AuraState.data.settings?.groqKeysEncrypted || [];
        // Penyimpanan selalu menulis ulang seluruh daftar dalam format v2:
        // entri warisan (XOR maupun AES r90) ikut termigrasi di sini.
        let currentKeys = (await migrateStoredKeys(rawKeys, uid, salt, isGroqKeyPlain)).list;

        currentKeys.push(encryptedBase64);
        
        await SupabaseService.updateSettings({ groqKeysEncrypted: currentKeys });
        
        if(!AuraState.data.settings) {
            AuraState.data.settings = {};
        }
        AuraState.data.settings.groqKeysEncrypted = currentKeys;
        
        input.value = '';
        
        if (window.showToast) {
            window.showToast(`Kunci Groq Ke-${currentKeys.length} diamankan ke Cloud!`);
        }
        window.renderGroqKeysUI();
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal mengunggah kunci ke Cloud.", true);
        }
    }
};

window.removeGroqKey = async function(index) {
    const isConfirmed = await window.AuraConfirm("Yakin ingin mencabut Key Groq ini dari Cloud?");
    if (!isConfirmed) return;

    try {
        let rawKeys = AuraState.data.settings?.groqKeysEncrypted || [];
        let listedKeys = Array.isArray(rawKeys) ? rawKeys.slice() : Object.values(rawKeys);

        listedKeys.splice(index, 1);

        // Tulis ulang sisa daftar dalam format v2 (migrasi entri warisan).
        // Salt yang gagal dibuat tidak menggagalkan penghapusan: migrasi
        // entri warisan cukup dilewati putaran ini.
        const salt = await ensureAiKeySalt().catch(() => getAiKeySalt());
        let currentKeys = (await migrateStoredKeys(listedKeys, AuraState.user?.uid || null, salt, isGroqKeyPlain)).list;

        await SupabaseService.updateSettings({ groqKeysEncrypted: currentKeys });
        
        if(AuraState.data.settings) {
            AuraState.data.settings.groqKeysEncrypted = currentKeys;
        }
        
        if (window.showToast) {
            window.showToast("Kunci dihancurkan dari Pool.");
        }
        window.renderGroqKeysUI();
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal mencabut kunci.", true);
        }
    }
};

window.renderGroqKeysUI = async function() {
    if (typeof window.terapkanVisibilitasChat === 'function') window.terapkanVisibilitasChat();
    // Dekripsi format v2 bersifat asinkron (WebCrypto): hitung dulu semua
    // kunci polosnya, baru gambar. Pemanggil fungsi ini tidak menunggu
    // hasilnya (penyegar tampilan), jadi aman dijadikan async.
    const rawKeysPre = AuraState.data.settings?.groqKeysEncrypted || [];
    const keysPre = Array.isArray(rawKeysPre) ? rawKeysPre : Object.values(rawKeysPre);
    const plainsPre = await Promise.all(keysPre.map((encKey) => decryptStoredApiKey(encKey, AuraState.user?.uid || null, getAiKeySalt(), isGroqKeyPlain)));
    AuraUtils.safeDOM('groq-keys-container', function(el) {
        let rawKeys = AuraState.data.settings?.groqKeysEncrypted || [];
        let keys = Array.isArray(rawKeys) ? rawKeys : Object.values(rawKeys);
        
        const badge = document.getElementById('groq-status-badge');

        if (keys.length === 0) {
            el.innerHTML = '<p class="text-[10px] text-[var(--text-muted)] text-center my-2 p-2 bg-black/40 rounded-lg border border-[var(--border-glass)]">Tidak ada Kunci Groq terpasang. Mesin Offline.</p>';
            if(badge) {
                badge.className = "text-[9px] aura-badge-danger px-2 py-0.5 rounded font-mono";
                badge.innerText = "OFFLINE";
            }
            return;
        }

        if(badge) {
            badge.className = "text-[9px] aura-badge-ok px-2 py-0.5 rounded font-mono shadow-[0_0_10px_rgba(16,185,129,0.2)]";
            badge.innerText = `ONLINE (${keys.length})`;
        }

        let html = '';

        keys.forEach((encKey, index) => {
            const dec = plainsPre[index];
            const plain = dec ? dec.plain : null;

            const isValid = !!plain;
            const display = isValid ? `${plain.substring(0,8)}...${plain.substring(plain.length-4)}` : `(Data Cloud Korup)`;
            const statusColor = isValid ? 'aura-ink-ok' : 'aura-ink-danger';

            html += `
            <div class="flex justify-between items-center bg-[var(--bg-base)] p-2.5 rounded-xl border border-emerald-900/30 bg-emerald-900/10 mb-2 last:mb-0">
                <div class="flex flex-col">
                    <span class="font-mono text-xs font-bold ${statusColor} flex items-center gap-2">
                        <i class="fa-solid fa-cloud-check"></i> ${display}
                    </span>
                    <span class="text-[8px] text-[var(--text-muted)] uppercase tracking-wider mt-0.5">
                        Pool Ke-${index + 1} • Tersinkronisasi Supabase
                    </span>
                </div>
                <button onclick="window.removeGroqKey(${index})" class="aura-ink-danger p-2 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg active:scale-90 transition">
                    <i class="fa-solid fa-trash text-xs"></i>
                </button>
            </div>`;
        });
        
        el.innerHTML = html;
    });
};

window.addGeminiKey = async function() {
    const input = document.getElementById('new-gemini-key');
    if (!input) return;
    const key = input.value.trim();
    
    if (!key || !(key.startsWith('AIza') || key.startsWith('AQ.'))) {
        if (window.showToast) {
            window.showToast("Format API Key Gemini tidak valid!", true);
        }
        return;
    }
    
    // Enkripsi v2 lewat key-crypto (WebCrypto AES-GCM; kunci diturunkan
    // dari UID + salt per-pengguna). Bila tidak bisa diamankan, batalkan —
    // jangan pernah menyimpan kunci dalam bentuk lemah.
    const uid = AuraState.user?.uid || null;
    const salt = await ensureAiKeySalt().catch(() => null);
    const encryptedBase64 = await encryptApiKeyForStorage(key, uid, salt);
    if (!encryptedBase64) {
        if (window.showToast) {
            window.showToast("Gagal mengamankan kunci. Coba masuk ulang, lalu pasang kembali.", true);
        }
        return;
    }

    try {
        let rawKeys = AuraState.data.settings?.geminiKeysEncrypted || [];
        // Penyimpanan selalu menulis ulang seluruh daftar dalam format v2:
        // entri warisan (XOR maupun AES r90) ikut termigrasi di sini.
        let currentKeys = (await migrateStoredKeys(rawKeys, uid, salt, isGeminiKeyPlain)).list;

        currentKeys.push(encryptedBase64);
        
        await SupabaseService.updateSettings({ geminiKeysEncrypted: currentKeys });
        
        if(!AuraState.data.settings) {
            AuraState.data.settings = {};
        }
        AuraState.data.settings.geminiKeysEncrypted = currentKeys;
        
        input.value = '';
        
        if (window.showToast) {
            window.showToast(`Kunci Gemini Ke-${currentKeys.length} diamankan ke Cloud!`);
        }
        window.renderGeminiKeysUI();
        if (typeof window.syncGeminiEngine === 'function') window.syncGeminiEngine(true);
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal mengunggah kunci ke Cloud.", true);
        }
    }
};

window.removeGeminiKey = async function(index) {
    const isConfirmed = await window.AuraConfirm("Yakin ingin mencabut Key Gemini ini dari Cloud?");
    if (!isConfirmed) return;

    try {
        let rawKeys = AuraState.data.settings?.geminiKeysEncrypted || [];
        let listedKeys = Array.isArray(rawKeys) ? rawKeys.slice() : Object.values(rawKeys);

        listedKeys.splice(index, 1);

        // Tulis ulang sisa daftar dalam format v2 (migrasi entri warisan).
        // Salt yang gagal dibuat tidak menggagalkan penghapusan: migrasi
        // entri warisan cukup dilewati putaran ini.
        const salt = await ensureAiKeySalt().catch(() => getAiKeySalt());
        let currentKeys = (await migrateStoredKeys(listedKeys, AuraState.user?.uid || null, salt, isGeminiKeyPlain)).list;

        await SupabaseService.updateSettings({ geminiKeysEncrypted: currentKeys });
        
        if(AuraState.data.settings) {
            AuraState.data.settings.geminiKeysEncrypted = currentKeys;
        }
        
        if (window.showToast) {
            window.showToast("Kunci dihancurkan dari Pool.");
        }
        window.renderGeminiKeysUI();
        if (typeof window.syncGeminiEngine === 'function') window.syncGeminiEngine(true);
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal mencabut kunci.", true);
        }
    }
};

window.renderGeminiKeysUI = async function() {
    if (typeof window.terapkanVisibilitasChat === 'function') window.terapkanVisibilitasChat();
    // Dekripsi format v2 bersifat asinkron (WebCrypto): hitung dulu semua
    // kunci polosnya, baru gambar. Pemanggil fungsi ini tidak menunggu
    // hasilnya (penyegar tampilan), jadi aman dijadikan async.
    const rawKeysPre = AuraState.data.settings?.geminiKeysEncrypted || [];
    const keysPre = Array.isArray(rawKeysPre) ? rawKeysPre : Object.values(rawKeysPre);
    const plainsPre = await Promise.all(keysPre.map((encKey) => decryptStoredApiKey(encKey, AuraState.user?.uid || null, getAiKeySalt(), isGeminiKeyPlain)));
    AuraUtils.safeDOM('gemini-keys-container', function(el) {
        let rawKeys = AuraState.data.settings?.geminiKeysEncrypted || [];
        let keys = Array.isArray(rawKeys) ? rawKeys : Object.values(rawKeys);
        
        if (keys.length === 0) {
            el.innerHTML = '<p class="text-[10px] text-[var(--text-muted)] text-center my-2 p-2 bg-black/40 rounded-lg border border-[var(--border-glass)]">Tidak ada Kunci Gemini manual. Tambahkan kunci lewat kolom di bawah agar Baca Struk aktif.</p>';
            return;
        }

        let html = '';

        keys.forEach((encKey, index) => {
            const dec = plainsPre[index];
            const plain = dec ? dec.plain.trim() : null;

            const isValid = !!plain;
            const display = isValid ? `${plain.substring(0,8)}...${plain.substring(plain.length-4)}` : `(Data Cloud Korup)`;
            const statusColor = isValid ? 'aura-ink-ok' : 'aura-ink-danger';

            html += `
            <div class="flex justify-between items-center bg-[var(--bg-base)] p-2.5 rounded-xl border border-emerald-900/30 bg-emerald-900/10 mb-2 last:mb-0">
                <div class="flex flex-col">
                    <span class="font-mono text-xs font-bold ${statusColor} flex items-center gap-2">
                        <i class="fa-solid fa-cloud-check"></i> ${display}
                    </span>
                    <span class="text-[8px] text-[var(--text-muted)] uppercase tracking-wider mt-0.5">
                        Pool Manual Ke-${index + 1} • Tersinkronisasi Supabase
                    </span>
                </div>
                <button onclick="window.removeGeminiKey(${index})" class="aura-ink-danger p-2 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg active:scale-90 transition">
                    <i class="fa-solid fa-trash text-xs"></i>
                </button>
            </div>`;
        });
        
        el.innerHTML = html;
    });
};

window.syncGeminiEngine = async function(silent = false) {
    // Vault Nexus sudah dilepas (kunci di sana tidak bisa dipakai lagi):
    // mesin Gemini kini HANYA memakai kunci manual milik pengguna
    // (settings.geminiKeysEncrypted). Tidak ada PIN, tidak ada vault.
    try { localStorage.removeItem('aurafi_gemini_pin'); } catch (e) { /* abaikan */ }
    const gBadge = document.getElementById('gemini-status-badge');
    try {
        if (typeof window.GeminiFailoverEngine !== 'function') {
            throw new Error("Modul AI belum siap.");
        }
        const geminiEngine = new window.GeminiFailoverEngine();
        const gCount = await geminiEngine.init();
        AuraState.instances.geminiEngine = geminiEngine;
        if (gCount > 0) {
            if (gBadge) {
                gBadge.className = "text-[9px] aura-badge-ok px-2 py-0.5 rounded font-mono";
                gBadge.innerText = `ACTIVE (${gCount})`;
            }
            if (!silent && window.showToast) {
                window.showToast("Gemini Vision aktif dari kunci manual.");
            }
        } else {
            if (gBadge) {
                gBadge.className = "text-[9px] aura-badge-danger px-2 py-0.5 rounded font-mono";
                gBadge.innerText = "BELUM ADA KUNCI";
            }
            if (!silent && window.showToast) {
                window.showToast("Belum ada kunci Gemini — tambahkan kunci manual dulu.", true);
            }
        }
    } catch (e) {
        if (gBadge) {
            gBadge.className = "text-[9px] aura-badge-danger px-2 py-0.5 rounded font-mono";
            gBadge.innerText = "GALAT";
        }
        if (!silent && window.showToast) {
            window.showToast("Gagal memuat mesin Gemini.", true);
        }
    }
};

// ============================================================================
// 3. MANAJEMEN TAGIHAN RUTIN (RECURRING PAYMENTS)
// ============================================================================

// Mengisi dropdown dompet pembayar pada form tagihan rutin dari daftar dompet asli
window.populateRecurringWalletSelect = function() {
    const selectEl = document.getElementById('new-rec-wallet');
    if (!selectEl) return;
    const wallets = AuraState.data.wallets || {};
    const current = selectEl.value;
    let html = '<option value="">— Pilih Dompet —</option>';
    Object.keys(wallets).forEach(key => {
        const w = wallets[key];
        const symbol = w.type === 'cashless' ? '💳' : '💵';
        html += `<option value="${key}">${symbol} ${AuraUtils.escapeHtml(w.name)}</option>`;
    });
    selectEl.innerHTML = html;
    if (current && wallets[current]) selectEl.value = current;
    // Pengaman: bila dropdown disentuh saat pilihannya belum terisi (data dompet
    // tiba terlambat / render terlewat), isi ulang tepat sebelum pilihan dibuka.
    if (!selectEl.dataset.walletLazyBound) {
        selectEl.dataset.walletLazyBound = '1';
        const refill = () => { if (selectEl.options.length <= 1) window.populateRecurringWalletSelect(); };
        selectEl.addEventListener('pointerdown', refill);
        selectEl.addEventListener('focus', refill);
    }
};

window.addRecurringPayment = async function() {
    const nameEl = document.getElementById('new-rec-name');
    const amtEl = document.getElementById('new-rec-amt');
    const dateEl = document.getElementById('new-rec-date');
    const methodEl = document.getElementById('new-rec-method');
    const walletEl = document.getElementById('new-rec-wallet');
    
    if(!nameEl || !amtEl || !dateEl) return;
    
    const name = nameEl.value.trim();
    const amt = AuraUtils.parseNominal(amtEl.value);
    const date = parseInt(dateEl.value);
    const walletId = walletEl ? walletEl.value : '';
    const wallet = walletId ? (AuraState.data.wallets || {})[walletId] : null;
    // Metode mengikuti tipe dompet pembayar (dompet adalah sumber kebenaran)
    const method = wallet ? wallet.type : (methodEl ? methodEl.value : 'cashless');
    
    if(!name || isNaN(amt) || isNaN(date) || date < 1 || date > 31) {
        if(window.showToast) window.showToast("Form tidak valid!", true);
        return;
    }
    if(!wallet) {
        if(window.showToast) window.showToast("Pilih dompet pembayar dulu!", true);
        return;
    }
    
    const editId = (AuraState.temp && AuraState.temp.editRecurringId) || null;
    const updates = {};
    if (editId) {
        // MODE EDIT: tulis per-field agar field lain pada record yang sama
        // (mis. lastExecutedMonth milik auto-biller) tidak ikut terhapus.
        // Currency DIPERTAHANKAN persis seperti sebelumnya; record lama
        // yang belum punya cap diberi cap mata uang buku — fallback yang
        // sama dengan yang dipakai saat nominalnya ditampilkan di form.
        const existing = (AuraState.data.settings?.recurringPayments || {})[editId] || {};
        const currency = existing.currency || (AuraState.data.settings && AuraState.data.settings.currency) || 'JPY';
        updates[`recurringPayments/${editId}/name`] = name;
        updates[`recurringPayments/${editId}/amount`] = amt;
        updates[`recurringPayments/${editId}/date`] = date;
        updates[`recurringPayments/${editId}/method`] = method;
        updates[`recurringPayments/${editId}/wallet_id`] = walletId;
        updates[`recurringPayments/${editId}/currency`] = currency;
    } else {
        const recId = `rec_${Date.now()}`;
        updates[`recurringPayments/${recId}`] = { name, amount: amt, date, method, wallet_id: walletId, currency: AuraState.system.displayCurrency || 'JPY' };
    }

    try {
        await SupabaseService.updateSettings(updates);

        if (editId) {
            window.cancelEditRecurringPayment();
            if(window.showToast) {
                window.showToast("Tagihan diperbarui.");
            }
        } else {
            nameEl.value = '';
            amtEl.value = '';
            dateEl.value = '';

            if(window.showToast) {
                window.showToast("Tagihan otomatis ditambahkan.");
            }
        }
    } catch(e) {
        if(window.showToast) {
            window.showToast(editId ? "Gagal memperbarui." : "Gagal menambah.", true);
        }
    }
};

window.removeRecurringPayment = async function(id) {
    const isConfirmed = await window.AuraConfirm("Hapus tagihan otomatis ini secara permanen?");
    if (!isConfirmed) return;

    try {
        await SupabaseService.deleteRecurringBill(id);
        if(window.showToast) {
            window.showToast("Tagihan dihapus.");
        }
    } catch(e) {
        if(window.showToast) {
            window.showToast("Gagal menghapus.", true);
        }
    }
};

// Mode edit memakai form tambah yang sama (bukan sistem form kedua): form
// diisi dari record, tombol simpan beralih ke mode edit, dan simpan
// ditangani cabang editId di addRecurringPayment.
window.editRecurringPayment = function(id) {
    const rp = (AuraState.data.settings?.recurringPayments || {})[id];
    if (!rp) return;
    const nameEl = document.getElementById('new-rec-name');
    const amtEl = document.getElementById('new-rec-amt');
    const dateEl = document.getElementById('new-rec-date');
    const methodEl = document.getElementById('new-rec-method');
    const walletEl = document.getElementById('new-rec-wallet');
    if (!nameEl || !amtEl || !dateEl) return;

    // Nominal tagihan berdenominasi mata uangnya SENDIRI: form menampilkan
    // angka tersimpan apa adanya (diformat titik ribuan) dan labelnya
    // menyebut mata uang tagihan itu — bukan mata uang tampilan saat ini.
    const billCurr = rp.currency || (AuraState.data.settings && AuraState.data.settings.currency) || 'JPY';
    AuraState.temp.editRecurringId = id;
    AuraState.temp.editRecurringCurrency = billCurr;

    nameEl.value = rp.name || '';
    amtEl.value = AuraUtils.formatRibuan(rp.amount || 0);
    dateEl.value = rp.date || '';
    if (methodEl) methodEl.value = rp.method || 'cashless';
    if (typeof window.populateRecurringWalletSelect === 'function') window.populateRecurringWalletSelect();
    if (walletEl) walletEl.value = rp.wallet_id || '';

    AuraUtils.safeDOM('new-rec-amt-unit', el => el.innerText = ' — ' + AuraUtils.labelSatuan(billCurr) + ' (mata uang tagihan ini)');
    AuraUtils.safeDOM('rec-form-title', el => el.innerHTML = '<i class="fa-solid fa-pen"></i> Edit Tagihan Rutin');
    AuraUtils.safeDOM('rec-submit-btn', el => el.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Simpan Perubahan');
    AuraUtils.safeDOM('rec-cancel-btn', el => el.classList.remove('hidden'));

    if (typeof window.closeModal === 'function') window.closeModal('modal-settings');
    if (typeof window.switchView === 'function') window.switchView('budgets');
    if (typeof amtEl.scrollIntoView === 'function') amtEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.cancelEditRecurringPayment = function() {
    if (AuraState.temp) {
        AuraState.temp.editRecurringId = null;
        AuraState.temp.editRecurringCurrency = null;
    }
    ['new-rec-name', 'new-rec-amt', 'new-rec-date'].forEach(function(fid) {
        const el = document.getElementById(fid);
        if (el) el.value = '';
    });
    AuraUtils.safeDOM('rec-form-title', el => el.innerHTML = '➕ Tambah Tagihan Rutin');
    AuraUtils.safeDOM('rec-submit-btn', el => el.innerHTML = '<i class="fa-solid fa-plus"></i> Tambah Tagihan');
    AuraUtils.safeDOM('rec-cancel-btn', el => el.classList.add('hidden'));
    if (typeof window.perbaruiLabelSatuanInput === 'function') window.perbaruiLabelSatuanInput();
};

window.renderRecurringUI = function() {
    if (typeof window.populateRecurringWalletSelect === 'function') window.populateRecurringWalletSelect();
    AuraUtils.safeDOM('recurring-list', function(el) {
        const rPayments = AuraState.data.settings?.recurringPayments || {};
        const entries = Object.entries(rPayments);
        
        if (entries.length === 0) {
            el.innerHTML = '<p class="text-[10px] text-[var(--text-muted)] text-center my-2">Mesin belum diajarkan mengenai rutinitas bulanan Anda.</p>';
            return;
        }
        
        let htmlCompiled = '';
        entries.forEach(([id, rp]) => {
            htmlCompiled += `
            <div class="flex justify-between items-center bg-[var(--bg-base)] p-2 rounded-xl border border-[var(--border-glass)]">
                <div class="flex items-center gap-2.5">
                    <div class="w-8 h-8 icon-chip shrink-0 text-sky-400 ml-1"><i class="fa-solid fa-file-invoice text-[10px]"></i></div>
                    <div class="flex flex-col">
                    <span class="font-bold text-xs text-sky-400">${AuraUtils.escapeHtml(rp.name)}</span>
                    <span class="text-[9px] text-[var(--text-muted)] font-mono">H-(${rp.date}) | ${window.formatAuraCurrency(AuraUtils.convertCurrency(rp.amount || 0, rp.currency || (AuraState.data.settings && AuraState.data.settings.currency)))}${rp.wallet_id && (AuraState.data.wallets || {})[rp.wallet_id] ? ' | <i class="fa-solid fa-credit-card"></i> ' + AuraUtils.escapeHtml((AuraState.data.wallets)[rp.wallet_id].name) : ' | <i class="fa-solid fa-triangle-exclamation text-amber-400"></i> Belum ada dompet'}</span>
                    </div>
                </div>
                <div class="flex items-center shrink-0">
                <button onclick="window.editRecurringPayment('${id}')" class="text-sky-400 p-1 hover:text-sky-300 transition active:scale-90">
                    <i class="fa-solid fa-pen text-xs"></i>
                </button>
                <button onclick="window.removeRecurringPayment('${id}')" class="text-rose-500 p-1 hover:text-rose-400 transition active:scale-90">
                    <i class="fa-solid fa-trash-can text-xs"></i>
                </button>
                </div>
            </div>`;
        });

        el.innerHTML = htmlCompiled;
    });
};

window.renderRecurringUIForBudget = function() {
    if (typeof window.populateRecurringWalletSelect === 'function') window.populateRecurringWalletSelect();
    AuraUtils.safeDOM('budget-bills-container', function(el) {
        const rPayments = AuraState.data.settings?.recurringPayments || {};
        const entries = Object.entries(rPayments);
        
        if (entries.length === 0) {
            el.innerHTML = '<p class="text-[10px] text-[var(--text-muted)] text-center my-2 p-3 bg-black/20 rounded-xl">Konfigurasi Tagihan Kosong.</p>';
            return;
        }
        
        let compiledBudgets = '';
        entries.forEach(([id, rp]) => {
            compiledBudgets += `
            <div class="glass-panel p-3 flex justify-between items-center border-l-2 border-l-sky-400 group">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 icon-chip shrink-0 text-sky-400"><i class="fa-solid fa-file-invoice text-xs"></i></div>
                    <div>
                    <h4 class="font-bold text-xs text-sky-400 flex items-center gap-2">
                        ${AuraUtils.escapeHtml(rp.name)}
                        <button onclick="window.editRecurringPayment('${id}')" class="text-sky-400 hover:text-sky-300 transition opacity-0 group-hover:opacity-100">
                            <i class="fa-solid fa-pen text-[10px]"></i>
                        </button>
                        <button onclick="window.removeRecurringPayment('${id}')" class="text-rose-500 hover:text-rose-400 transition opacity-0 group-hover:opacity-100">
                            <i class="fa-solid fa-trash text-[10px]"></i>
                        </button>
                    </h4>
                    <p class="text-[9px] text-[var(--text-muted)] font-mono uppercase mt-0.5">
                        Tgl Eksekusi: ${rp.date} / Bulan${rp.wallet_id && (AuraState.data.wallets || {})[rp.wallet_id] ? ' | <i class="fa-solid fa-credit-card"></i> ' + AuraUtils.escapeHtml((AuraState.data.wallets)[rp.wallet_id].name) : ' | <i class="fa-solid fa-triangle-exclamation text-amber-400"></i> Belum ada dompet'}
                    </p>
                    </div>
                </div>
                <p class="font-bold text-sm font-mono text-[var(--text-main)]">
                    ${window.formatAuraCurrency(AuraUtils.convertCurrency(rp.amount || 0, rp.currency || (AuraState.data.settings && AuraState.data.settings.currency)))}
                </p>
            </div>`;
        });
        
        el.innerHTML = compiledBudgets;
    });
};

// ============================================================================
// 4. TRACKER DINAMIS (DENGAN AI AUTO-FILLER & AURA PROMPT)
// ============================================================================

window.autoFillTrackerWithAI = async function() {
    const topic = await window.AuraPrompt("<i class='fa-solid fa-wand-magic-sparkles mr-1'></i> Tracker AI", "Sistem apa yang ingin kamu lacak?", "Misal: Skincare, Kopi, atau Kucing");
    if (!topic || topic.trim() === '') return;
    
    const btn = document.getElementById('btn-ai-tracker');
    const originalText = btn ? btn.innerHTML : '';
    
    if (btn) {
        btn.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin mr-1"></i> Memproses...';
        btn.disabled = true;
    }
    
    try {
        const systemPrompt = `Kamu adalah ahli pembuat kata kunci untuk sistem Tracker Keuangan.
TUGAS: Buat konfigurasi untuk melacak pengeluaran pengguna yang berkaitan dengan topik: "${topic}".
1. "id": satu kata pendek huruf kecil (contoh: kopi).
2. "name": Judul elegan dan rapi (contoh: Kopi & Kafe).
3. "keywords": array minimal 10 kata bersinonim/merek. Harus huruf kecil. (contoh: ["starbucks", "janji jiwa", "kopi"]).
WAJIB MENGEMBALIKAN DALAM FORMAT JSON MURNI TANPA TAG:
{"id": "string", "name": "string", "keywords": ["string1", "string2"]}`;
        const messages = [{ role: "user", content: `Buatkan konfigurasi tracker untuk: ${topic}` }];
        const responseText = await window.executeAIWithFallback(messages, systemPrompt, true, null);
        const aiJson = AuraUtils.parseCleanJSON(responseText);

        AuraUtils.safeDOM('new-track-id', el => el.value = aiJson.id || '');
        AuraUtils.safeDOM('new-track-name', el => el.value = aiJson.name || '');
        AuraUtils.safeDOM('new-track-keywords', el => el.value = (aiJson.keywords || []).join(', '));
        
        if (window.showToast) {
            window.showToast("Berhasil! AI telah mengisi form untukmu.");
        }
    } catch (e) {
        if (window.showToast) {
            window.showToast("AI gagal memproses permintaan: " + e.message, true);
        }
    } finally {
        if (btn) {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    }
};

window.openTrackerManager = function() {
    const listContainer = document.getElementById('tracker-list-container');
    if (!listContainer) return;
    
    const trackers = AuraState.data.settings?.staplesTrackers || DEFAULT_STAPLES_TRACKERS;
    let html = '';
    
    Object.entries(trackers).forEach(([id, t]) => {
        html += `
        <div class="glass-panel p-3 border-l-2 border-l-amber-400 flex justify-between items-center mb-2">
            <div>
                <p class="text-xs font-bold text-amber-400">${AuraUtils.escapeHtml(t.name)}</p>
                <p class="text-[9px] text-[var(--text-muted)] uppercase mt-0.5 leading-relaxed">
                    Keys: ${AuraUtils.escapeHtml(t.keywords.join(', '))}
                </p>
            </div>
            <button onclick="window.removeTracker('${id}')" class="text-rose-500 hover:text-rose-400 p-2">
                <i class="fa-solid fa-trash"></i>
            </button>
        </div>`;
    });
    
    listContainer.innerHTML = html;
    
    const formContainer = document.getElementById('new-tracker-form-container');
    if (formContainer && !document.getElementById('btn-ai-tracker')) {
        formContainer.insertAdjacentHTML('afterbegin', `
        <button id="btn-ai-tracker" onclick="window.autoFillTrackerWithAI()" class="w-full bg-indigo-500/20 hover:bg-indigo-500/40 text-indigo-300 border border-indigo-500/30 font-bold text-[10px] py-2 rounded-lg mb-3 transition active:scale-[0.98]">
            <i class="fa-solid fa-wand-magic-sparkles mr-1"></i> Isi Otomatis dengan AI
        </button>`);
    }
    
    if (typeof window.showModal === 'function') {
        window.showModal('modal-edit-tracker');
    }
};

window.saveNewTracker = async function() {
    const idInput = document.getElementById('new-track-id');
    const nameInput = document.getElementById('new-track-name');
    const keyInput = document.getElementById('new-track-keywords');
    
    if (!idInput || !nameInput || !keyInput) return;
    
    const id = idInput.value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const name = nameInput.value.trim();
    const keywords = keyInput.value.split(',').map(k => k.trim().toLowerCase()).filter(k => k);
    
    if (!id || !name || keywords.length === 0) {
        if (window.showToast) {
            window.showToast("Isi ID, Nama, dan minimal 1 kata kunci!", true);
        }
        return;
    }
    
    const updates = {};
    updates[`staplesTrackers/${id}`] = { name: name, keywords: keywords };
    
    try {
        await SupabaseService.updateSettings(updates);
        
        idInput.value = '';
        nameInput.value = '';
        keyInput.value = '';
        
        window.openTrackerManager();
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal menyimpan Tracker.", true);
        }
    }
};

window.removeTracker = async function(id) {
    const isConfirmed = await window.AuraConfirm(`Hapus Tracker <b>${id}</b> dari sistem?`);
    if (!isConfirmed) return;

    try {
        await SupabaseService.deleteSettingsKey(`staplesTrackers/${id}`);
        window.openTrackerManager();
    } catch(e) {
        if (window.showToast) {
            window.showToast("Gagal menghapus Tracker.", true);
        }
    }
};

// ============================================================================
// 5. AUDIT LOG
// ============================================================================

window.openAuditLogs = async function() {
    const container = document.getElementById('audit-log-content');
    if (!container) return;
    
    if (typeof window.showModal === 'function') {
        window.showModal('modal-audit-log');
    }
    
    container.innerHTML = `
    <div class="text-center p-8">
        <i class="fa-solid fa-circle-notch animate-spin text-2xl text-white mb-2 block"></i>
        <p class="text-[10px] text-[var(--text-muted)]">Mengunduh blok rantai...</p>
    </div>`;
    
    try {
        const logsArray = await SupabaseService.getAuditLogs();
        
        if (logsArray.length) {
                
            let logHtml = '';
            
            logsArray.forEach(log => {
                const dateObj = new Date(log.ts);
                const timeStr = `${dateObj.toLocaleDateString()} ${dateObj.getHours().toString().padStart(2,'0')}:${dateObj.getMinutes().toString().padStart(2,'0')}`;
                
                logHtml += `
                <div class="border-b border-[var(--border-glass)] pb-2 mb-2 last:border-0 last:pb-0 last:mb-0">
                    <div class="flex justify-between items-start mb-1">
                        <span class="text-[9px] bg-white/10 text-white px-1.5 py-0.5 rounded font-mono">
                            ${AuraUtils.escapeHtml(log.action)}
                        </span>
                        <span class="text-[8px] text-[var(--text-muted)] font-mono">${timeStr}</span>
                    </div>
                    <p class="text-xs text-[var(--text-main)]">${AuraUtils.escapeHtml(log.detail)}</p>
                    <p class="text-[8px] text-[var(--text-muted)] uppercase mt-1">
                        Executor: ${AuraUtils.escapeHtml(log.user)}
                    </p>
                </div>`;
            });
            
            container.innerHTML = logHtml;
        } else {
            container.innerHTML = '<p class="text-center text-xs text-[var(--text-muted)] p-5">Tidak ada riwayat aktivitas.</p>';
        }
    } catch(e) {
        container.innerHTML = '<p class="text-center text-xs text-rose-500 p-5">Gagal membaca log dari Cloud.</p>';
    }
};

// ============================================================================
// 6. AUTO-SYNC OBSERVER & AUTO-BILLER ENGINE (CCTV PEMANTAU & PENAGIH)
// ============================================================================
let lastGroqKeysStr = null;
let lastGeminiKeysStr = null;
let lastRecStr = null;
let isProcessingBills = false;

window.processRecurringBills = async function() {
    if (isProcessingBills) return;
    if (!AuraState.user?.uid || !AuraState.data?.settings?.recurringPayments) return;
    
    isProcessingBills = true;
    const now = new Date();
    const rPayments = AuraState.data.settings.recurringPayments;
    let isUpdated = false;
    const updates = {};
    
    for (const [id, rp] of Object.entries(rPayments)) {
        // Tentukan tanggal jatuh tempo terdekat berdasarkan siklus hari ini
        let recentDueDate = new Date(now.getFullYear(), now.getMonth(), rp.date);
        
        // Jika tanggal hari ini belum mencapai tanggal tagihan, berarti tagihan terakhir adalah bulan lalu
        if (now.getDate() < rp.date) {
            recentDueDate = new Date(now.getFullYear(), now.getMonth() - 1, rp.date);
        }
        
        // Membuat kunci unik untuk siklus bulan ini (Contoh: "2026-6")
        const dueMonthKey = `${recentDueDate.getFullYear()}-${recentDueDate.getMonth() + 1}`; 
        
        // Jika tagihan untuk siklus ini belum dieksekusi (Belum Lunas)
        if (rp.lastExecutedMonth !== dueMonthKey) {
            // Tagihan wajib punya dompet pembayar. Tagihan lama tanpa wallet_id
            // dilewati agar tidak menciptakan transaksi tanpa dompet (ember
            // "Rekening Lawas") — buat ulang tagihannya dengan memilih dompet.
            const billWallet = rp.wallet_id ? (AuraState.data.wallets || {})[rp.wallet_id] : null;
            if (!billWallet) {
                console.warn(`[Auto-Biller] Tagihan "${rp.name}" dilewati: belum memiliki dompet pembayar (wallet_id).`);
                continue;
            }
            const billMethod = billWallet.type || rp.method || 'cashless';
            const timestamp = new Date().toISOString();
            
            const newTrx = {
                merchantName: rp.name,
                storeName: rp.name,
                tanggal: timestamp.split('T')[0],
                createdAt: timestamp,
                nominal: Number(rp.amount),
                mata_uang: rp.currency || (AuraState.data.settings && AuraState.data.settings.currency) || 'JPY',
                wallet_id: rp.wallet_id,
                metode_pembayaran: billMethod,
                tipe: 'pengeluaran',
                kategori: 'Utilitas', 
                description: `[AUTO-BILL] Tagihan rutin otomatis untuk siklus ${dueMonthKey}`,
                isCustomDescription: true,
                is_deleted: false,
                items: [{
                    itemId: window.AuraUtils ? window.AuraUtils.generateId('itm') : `itm_${Date.now()}`,
                    nama_barang: `Tagihan ${rp.name}`,
                    harga: Number(rp.amount),
                    qty: 1,
                    kategori_barang: 'Utilitas',
                    tax_rate: 0,
                    paymentMethod: billMethod,
                    timestamp: timestamp
                }]
            };
            
            try {
                // Eksekusi potong saldo dan rekam ke database Firebase
                if(window.SupabaseService && window.SupabaseService.saveTransaction) {
                    await window.SupabaseService.saveTransaction(newTrx, true);
                    
                    // Berikan stempel LUNAS untuk bulan ini agar tidak dipotong lagi besok
                    rp.lastExecutedMonth = dueMonthKey;
                    updates[`recurringPayments/${id}/lastExecutedMonth`] = dueMonthKey;
                    isUpdated = true;
                    
                    if(window.showToast) window.showToast(`💳 Berhasil! Tagihan rutin [${rp.name}] telah dipotong otomatis.`);
                }
            } catch(e) {
                console.error("Auto-Biller Gagal mengeksekusi tagihan:", e);
            }
        }
    }
    
    // Simpan stempel Lunas ke Cloud
    if (isUpdated && window.SupabaseService) {
        await window.SupabaseService.updateSettings(updates);
    }
    
    isProcessingBills = false;
};

// Migrasi diam-diam kunci AI format warisan (XOR pra-r90 dan AES r90) ke
// format v2 (WebCrypto AES-GCM). Berjalan oportunistik dari pengawas
// berkala: begitu ada entri warisan yang terbaca, seluruh daftar ditulis
// ulang ke Cloud dalam format v2 — pengguna tidak perlu memasukkan ulang
// kuncinya. Entri yang tidak terbaca tidak pernah diubah. Saringan
// penanda v2 membuat pemeriksaan ini murah saat semua entri sudah v2.
// Salt per-pengguna dibuat pada putaran pertama yang menemukan warisan.
let aiKeyMigrationBusy = false;
async function migrateLegacyAiKeysIfNeeded() {
    if (aiKeyMigrationBusy) return;
    const uid = AuraState.user?.uid;
    if (!uid || !AuraState.data?.settings) return;

    const settings = AuraState.data.settings;
    const asList = (raw) => Array.isArray(raw) ? raw : Object.values(raw || {});
    const groqRaw = asList(settings.groqKeysEncrypted || []);
    const geminiRaw = asList(settings.geminiKeysEncrypted || []);
    const adaWarisan = groqRaw.some((k) => !isCurrentFormatEntry(k)) || geminiRaw.some((k) => !isCurrentFormatEntry(k));
    if (!adaWarisan) return;

    aiKeyMigrationBusy = true;
    try {
        const salt = await ensureAiKeySalt();
        const updates = {};
        const groq = await migrateStoredKeys(groqRaw, uid, salt, isGroqKeyPlain);
        if (groq.changed) {
            updates.groqKeysEncrypted = groq.list;
            settings.groqKeysEncrypted = groq.list;
        }
        const gemini = await migrateStoredKeys(geminiRaw, uid, salt, isGeminiKeyPlain);
        if (gemini.changed) {
            updates.geminiKeysEncrypted = gemini.list;
            settings.geminiKeysEncrypted = gemini.list;
        }
        if (Object.keys(updates).length > 0) {
            await SupabaseService.updateSettings(updates);
        }
    } catch (e) {
        // Gagal migrasi tidak mengganggu aplikasi; dicoba lagi pada
        // putaran pengawas berikutnya selama masih ada entri warisan.
    }
    aiKeyMigrationBusy = false;
}

// CCTV berjalan setiap 1,5 detik
setInterval(() => {
    if (!AuraState.data || !AuraState.data.settings) return;

    // 0. Migrasi format kunci AI (warisan -> v2) bila masih ada entri lama
    migrateLegacyAiKeysIfNeeded();
    
    // 1. Pantau Perubahan Kunci Groq
    const currentGroqKeys = JSON.stringify(AuraState.data.settings.groqKeysEncrypted || []);
    if (currentGroqKeys !== lastGroqKeysStr) {
        if (typeof window.renderGroqKeysUI === 'function') window.renderGroqKeysUI();
        lastGroqKeysStr = currentGroqKeys;
    }

    // 1b. Pantau Perubahan Kunci Gemini Manual
    const currentGeminiKeys = JSON.stringify(AuraState.data.settings.geminiKeysEncrypted || []);
    if (currentGeminiKeys !== lastGeminiKeysStr) {
        if (typeof window.renderGeminiKeysUI === 'function') window.renderGeminiKeysUI();
        lastGeminiKeysStr = currentGeminiKeys;
    }

    // 2. Pantau Perubahan Data Tagihan Rutin UI
    const currentRec = JSON.stringify(AuraState.data.settings.recurringPayments || {});
    if (currentRec !== lastRecStr) {
        if (typeof window.renderRecurringUI === 'function') window.renderRecurringUI();
        lastRecStr = currentRec;
    }

    // 3. Jalankan Mesin Penagih Otomatis (Auto-Biller)
    window.processRecurringBills();
    
}, 1500);

// ============================================================================
// SISTEM ACCORDION (LACI) PENGATURAN
// ============================================================================
window.toggleSettingsSection = function(sectionId) {
    const content = document.getElementById(sectionId);
    const icon = document.getElementById('icon-' + sectionId);

    if (content.classList.contains('max-h-0')) {
        content.classList.remove('max-h-0', 'opacity-0');
        content.classList.add('max-h-[1500px]', 'opacity-100'); 
        
        icon.classList.replace('fa-plus', 'fa-xmark');
        icon.classList.add('rotate-90', 'text-rose-400');
        icon.classList.remove('text-blue-400');
        icon.parentElement.classList.replace('bg-blue-600/20', 'bg-rose-500/20');
    } else {
        content.classList.remove('max-h-[1500px]', 'opacity-100');
        content.classList.add('max-h-0', 'opacity-0');
        
        icon.classList.replace('fa-xmark', 'fa-plus');
        icon.classList.remove('rotate-90', 'text-rose-400');
        icon.classList.add('text-blue-400');
        icon.parentElement.classList.replace('bg-rose-500/20', 'bg-blue-600/20');
    }
};


// --- Panel konektor AI (Claude & Muse): kode koneksi bersama ---
// Satu kode AURAFI2 yang sama untuk kedua panel; penangan di bawah dipakai
// bersama — panel Claude memakai id elemen bawaannya, panel Muse meneruskan
// id elemennya sendiri sebagai argumen.
window.showClaudeConnectCode = async function (areaId, fieldId) {
    try {
        const code = await SupabaseService.getConnectionCode();
        const area = document.getElementById(areaId || 'claude-connect-area');
        const field = document.getElementById(fieldId || 'claude-connect-code');
        if (field) field.value = code;
        if (area) area.classList.remove('hidden');
    } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Kode belum tersedia — pastikan kamu sudah masuk.', true);
    }
};
window.copyClaudeConnectCode = async function (fieldId) {
    const field = document.getElementById(fieldId || 'claude-connect-code');
    if (!field || !field.value) return;
    try {
        await navigator.clipboard.writeText(field.value);
        if (typeof window.showToast === 'function') window.showToast('Kode koneksi tersalin.');
    } catch (e) {
        field.select();
        document.execCommand('copy');
        if (typeof window.showToast === 'function') window.showToast('Kode koneksi tersalin.');
    }
};

// --- Panel konektor AI (Claude & Muse): alamat server, header, cabut akses ---
const AI_CONNECTOR_URL = 'https://aurafi-mcp.tstavinues.workers.dev/mcp';
async function copyTextWithToast(text, okMsg) {
    try {
        await navigator.clipboard.writeText(text);
    } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
    if (typeof window.showToast === 'function') window.showToast(okMsg);
}
window.copyAiServerAddress = async function () {
    await copyTextWithToast(AI_CONNECTOR_URL, 'Alamat server tersalin.');
};
window.copyAiAuthHeader = async function (areaId, fieldId) {
    try {
        const code = SupabaseService.getConnectionCode();
        const field = document.getElementById(fieldId || 'claude-connect-code');
        const area = document.getElementById(areaId || 'claude-connect-area');
        if (field) field.value = code;
        if (area) area.classList.remove('hidden');
        await copyTextWithToast('Bearer ' + code, 'Header Authorization tersalin.');
    } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Kode belum tersedia — pastikan kamu sudah masuk.', true);
    }
};
// Prompt instruksi untuk panel Muse: kode koneksi TIDAK PERNAH diberikan
// sendirian — Muse tujuan menerima prompt ini bersama kodenya sebagai satu
// paket serah-terima (keputusan user 2026-11-11, setelah sebuah Muse lain
// salah menyimpulkan cara menyambung dari tokennya saja).
window.copyMuseInstructionPrompt = async function () {
    const field = document.getElementById('muse-instruction-text');
    if (!field || !field.value) {
        if (typeof window.showToast === 'function') window.showToast('Prompt instruksi tidak ditemukan.', true);
        return;
    }
    await copyTextWithToast(field.value, 'Prompt instruksi tersalin — tempel ke obrolan Muse tujuanmu.');
};
window.revokeAiAccessFlow = async function () {
    if (!window.SupabaseService || typeof window.SupabaseService.revokeAiAccess !== 'function') {
        if (typeof window.showToast === 'function') window.showToast('Layanan belum siap. Coba lagi sebentar lagi.', true);
        return;
    }
    const yakin = await window.AuraConfirm('Cabut akses AI sekarang?<br><br>Semua kode koneksi yang sudah kamu buat <b>berhenti berlaku di server AI</b> — Claude dan Muse tidak bisa lagi membaca atau mencatat bukumu lewat server sampai kamu membuat kode baru dari panel ini.<br><br>Catatan jujur: kode koneksi memuat token masuk akunmu, jadi salinan kode yang terlanjur beredar masih bisa dipakai pihak teknis langsung ke basis data, melewati server. Untuk pencabutan total, ganti kata sandi akunmu (tombol &ldquo;Ganti Kata Sandi (Cabut Total)&rdquo; di panel ini).');
    if (!yakin) return;
    try {
        await SupabaseService.revokeAiAccess();
        ['claude-connect-code', 'muse-connect-code'].forEach(function (id) {
            const f = document.getElementById(id);
            if (f) f.value = '';
        });
        ['claude-connect-area', 'muse-connect-area'].forEach(function (id) {
            const a = document.getElementById(id);
            if (a) a.classList.add('hidden');
        });
        if (typeof window.showToast === 'function') window.showToast('Akses AI dicabut di server. Kode lama ditolak server.');
    } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Gagal mencabut akses. Periksa koneksi lalu coba lagi.', true);
    }
};

// Pencabutan TOTAL akses AI: satu-satunya cara mematikan token masuk yang
// tertanam di kode koneksi adalah mengganti kata sandi akun (Firebase
// mencabut semua token penyegar saat sandi berubah). Tombol ini memulai
// alur atur ulang sandi yang sama seperti "Lupa kata sandi?" — tautan
// dikirim ke email akun yang sedang masuk. Akun Google tidak punya sandi
// Firebase; untuk akun itu pencabutan total diatur dari Akun Google.
window.gantiSandiUntukCabutTotal = async function () {
    if (!window.SupabaseService || typeof window.SupabaseService.resetPassword !== 'function' || typeof window.SupabaseService.getCurrentUserEmail !== 'function') {
        if (typeof window.showToast === 'function') window.showToast('Layanan belum siap. Coba lagi sebentar lagi.', true);
        return;
    }
    const provider = typeof SupabaseService.getCurrentProvider === 'function' ? SupabaseService.getCurrentProvider() : '';
    if (provider && provider !== 'password') {
        if (typeof window.showToast === 'function') window.showToast('Akunmu masuk dengan Google, jadi tidak ada kata sandi AuraFi untuk diganti. Untuk cabut total, kelola sesi & akses akun dari pengaturan Akun Google-mu.', true);
        return;
    }
    const email = SupabaseService.getCurrentUserEmail();
    if (!email) {
        if (typeof window.showToast === 'function') window.showToast('Email akun tidak ditemukan. Coba masuk ulang lalu ulangi.', true);
        return;
    }
    const yakin = await window.AuraConfirm('Ganti kata sandi untuk pencabutan total?<br><br>Tautan atur ulang sandi akan dikirim ke <b>email akunmu</b>. Sesudah kata sandi diganti, <b>semua token lama langsung mati</b> — termasuk salinan kode koneksi AI yang mungkin beredar — dan kamu perlu masuk lagi di perangkat lain. Lanjutkan?');
    if (!yakin) return;
    try {
        await SupabaseService.resetPassword(email);
        if (typeof window.showToast === 'function') window.showToast('Tautan atur ulang sandi sudah dikirim ke ' + email + '. Periksa kotak masuk atau folder spam, ya.');
    } catch (e) {
        if (typeof window.showToast === 'function') window.showToast('Gagal mengirim tautan atur ulang sandi. Periksa koneksi lalu coba lagi.', true);
    }
};

// Alur hapus akun & semua data (Pengaturan → Akun & Data → Hapus Akun & Semua Data).
// Dua konfirmasi tegas, lalu SupabaseService.deleteAccountAndData: menyegarkan
// sesi (akun Google), menghapus seluruh data pengguna, lalu menghapus akunnya.
window.deleteAccountFlow = async function () {
    if (!window.SupabaseService || typeof window.SupabaseService.deleteAccountAndData !== 'function') {
        if (typeof window.showToast === 'function') window.showToast('Layanan belum siap. Coba lagi sebentar lagi.', true);
        return;
    }
    const yakin1 = await window.AuraConfirm('Kamu akan <b>menghapus akun dan SELURUH datamu</b> — transaksi, dompet, target, profil, dan pengaturan — secara <b>permanen</b>.<br><br>Unduh dulu datamu dari menu Analisa (CSV / PDF) bila masih diperlukan. Lanjutkan?');
    if (!yakin1) return;
    const yakin2 = await window.AuraConfirm('Sekali lagi: penghapusan ini <b>tidak dapat dibatalkan</b> dan kamu akan langsung keluar. Hapus akun sekarang?');
    if (!yakin2) return;
    try {
        await window.SupabaseService.deleteAccountAndData();
        try { localStorage.clear(); } catch (e) { /* abaikan */ }
        if (typeof window.showToast === 'function') window.showToast('Akun dan datamu sudah dihapus. Sampai jumpa!');
        setTimeout(() => { try { window.location.reload(); } catch (e) { /* abaikan */ } }, 1200);
    } catch (e) {
        if (e && e.message === 'PERLU_MASUK_ULANG') {
            if (typeof window.showToast === 'function') window.showToast('Datamu sudah terhapus. Untuk menghapus akun sepenuhnya: keluar, masuk lagi, lalu ulangi langkah ini.', true);
        } else if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) {
            if (typeof window.showToast === 'function') window.showToast('Verifikasi masuk dibatalkan — akunmu belum dihapus.', true);
        } else {
            if (typeof window.showToast === 'function') window.showToast('Gagal menghapus akun. Periksa koneksi lalu coba lagi.', true);
        }
    }
};
