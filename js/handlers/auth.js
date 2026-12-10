/**
 * Authentication Handler
 * Menangani interaksi UI untuk Login, Register, dan Logout.
 * Terhubung langsung dengan tombol-tombol di index.html.
 */

import { AuraState } from '../core/state.js';
import { Logger } from '../core/logger.js';
import { SupabaseService } from '../services/supabase.js';

// ============================================================================
// FUNGSI LOGIN GLOBAL (Diikat ke window agar bisa dipanggil HTML)
// ============================================================================

// Kotak galat menetap di jendela login: pesan kegagalan tertulis di layar
// dan tidak hilang sendiri (berbeda dengan toast yang cuma melintas),
// supaya mudah dibaca dan ditangkap layar untuk dilaporkan.
window.showLoginError = function(msg) {
    const el = document.getElementById('login-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
};
window.clearLoginError = function() {
    const el = document.getElementById('login-error');
    if (!el) return;
    el.textContent = '';
    el.classList.add('hidden');
};

// Peta galat Supabase Auth -> pesan ramah berbahasa Indonesia. Pesan
// mentah server (teknis, berbahasa Inggris) tidak ditampilkan apa adanya;
// kode/status yang belum terpetakan ikut disebut supaya bisa didiagnosis.
function friendlyAuthError(error) {
    const msg = ((error && error.message) || '').toLowerCase();
    const status = (error && (error.status || error.code)) || '';
    if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
        return 'Email atau kata sandi tidak cocok. Periksa kembali, atau gunakan "Lupa kata sandi?" untuk mengatur ulang.';
    }
    if (msg.includes('email not confirmed')) {
        return 'Emailmu belum terkonfirmasi. Buka tautan konfirmasi di kotak masuk emailmu, lalu masuk lagi.';
    }
    if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
        return 'Format alamat email tidak valid. Periksa kembali penulisannya.';
    }
    if (msg.includes('already registered') || msg.includes('already exists')) {
        return 'Email ini sudah terdaftar. Langsung masuk saja, atau gunakan "Lupa kata sandi?" bila lupa sandinya.';
    }
    if (msg.includes('password should be') || msg.includes('weak password')) {
        return 'Kata sandi terlalu lemah. Pakai minimal 6 karakter.';
    }
    if (msg.includes('rate limit') || status === 429) {
        return 'Terlalu banyak percobaan dalam waktu singkat. Tunggu beberapa menit, lalu coba lagi.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
        return 'Koneksi internet bermasalah. Periksa jaringanmu, lalu coba lagi.';
    }
    if (status) return 'Terjadi kesalahan tak terduga (kode: ' + status + '). Silakan coba lagi sebentar lagi.';
    return 'Terjadi kesalahan tak terduga. Silakan coba lagi sebentar lagi.';
}

window.loginWithEmail = async function() {
    const emailInput = document.getElementById('login-email');
    const passInput = document.getElementById('login-pass');
    
    if (!emailInput || !passInput) return;

    const email = emailInput.value.trim();
    const password = passInput.value;

    if (!email || !password) {
        if (typeof window.showToast === 'function') {
            window.showToast("Email dan Kata Sandi wajib diisi!", true);
        }
        return;
    }

    if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(true);
    window.clearLoginError();
    try {
        Logger.info('Auth', 'Mencoba login dengan Email...');
        // Memanggil layanan Supabase untuk eksekusi otentikasi
        await SupabaseService.loginWithEmail(email, password);
        
        // Bersihkan input setelah berhasil
        emailInput.value = '';
        passInput.value = '';
        
    } catch (error) {
        Logger.error('Auth', 'Gagal login email:', error);
        const friendly = friendlyAuthError(error);
        window.showLoginError("Login gagal. " + friendly);
        if (typeof window.showToast === 'function') {
            window.showToast("Login gagal. " + friendly, true);
        }
    } finally {
        if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(false);
    }
};

window.registerWithEmail = async function() {
    const emailInput = document.getElementById('login-email');
    const passInput = document.getElementById('login-pass');
    if (!emailInput || !passInput) return;
    const email = emailInput.value.trim();
    const password = passInput.value;
    if (!email || !password) {
        window.showLoginError("Isi email dan kata sandi dulu untuk mendaftar.");
        return;
    }
    if (password.length < 6) {
        window.showLoginError("Kata sandi minimal 6 karakter.");
        return;
    }
    if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(true);
    window.clearLoginError();
    try {
        Logger.info('Auth', 'Mendaftarkan akun baru...');
        const data = await SupabaseService.registerWithEmail(email, password);
        if (data && data.session) {
            passInput.value = '';
            if (typeof window.showToast === 'function') window.showToast("Akun dibuat — selamat datang di AuraFi!");
        } else {
            window.showLoginError("Akun dibuat. Periksa kotak masuk emailmu untuk tautan konfirmasi, lalu masuk.");
        }
    } catch (error) {
        Logger.error('Auth', 'Gagal daftar:', error);
        window.showLoginError("Pendaftaran gagal. " + friendlyAuthError(error));
    } finally {
        if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(false);
    }
};

// Alur "Lupa kata sandi?": memakai email yang sedang terisi di formulir
// login, lalu meminta Supabase mengirim tautan atur ulang sandi.
window.forgotPassword = async function() {
    const emailInput = document.getElementById('login-email');
    const email = emailInput ? emailInput.value.trim() : '';

    if (!email) {
        if (typeof window.showToast === 'function') {
            window.showToast('Isi alamat email dulu, lalu ketuk "Lupa kata sandi?" lagi.', true);
        }
        if (emailInput) emailInput.focus();
        return;
    }

    if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(true);
    window.clearLoginError();
    try {
        await SupabaseService.resetPassword(email);
        if (typeof window.showToast === 'function') {
            window.showToast('Tautan atur ulang sandi sudah dikirim ke ' + email + '. Periksa kotak masuk atau folder spam, ya.');
        }
    } catch (error) {
        Logger.error('Auth', 'Gagal mengirim atur ulang sandi:', error);
        if (error && error.code === 'auth/user-not-found') {
            // Netral demi keamanan: jangan membocorkan apakah sebuah
            // alamat email benar-benar terdaftar atau tidak.
            if (typeof window.showToast === 'function') {
                window.showToast('Jika email itu terdaftar, tautan atur ulang sandi sudah dikirim. Periksa kotak masuk atau folder spam, ya.');
            }
        } else {
            const friendly = friendlyAuthError(error);
            window.showLoginError('Atur ulang sandi gagal. ' + friendly);
            if (typeof window.showToast === 'function') {
                window.showToast('Atur ulang sandi gagal. ' + friendly, true);
            }
        }
    } finally {
        if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(false);
    }
};

window.logoutAccount = async function() {
    // PERBAIKAN: sebelumnya pakai confirm() bawaan browser (nge-block thread,
    // tampilannya beda sendiri dibanding modal konfirmasi custom yang dipakai
    // konsisten di seluruh aplikasi). Sekarang pakai window.AuraAlert.confirm.
    if (typeof window.AuraAlert === 'undefined' || typeof window.AuraAlert.confirm !== 'function') {
        Logger.error('Auth', 'AuraAlert tidak tersedia, logout dibatalkan demi keamanan.');
        return;
    }

    window.AuraAlert.confirm("Keluar dari akun di perangkat ini? Data keuanganmu tetap aman tersimpan — kamu bisa masuk lagi kapan saja.", async () => {
        if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(true);
        
        try {
            Logger.info('Auth', 'Memutus sesi pengguna...');
            await SupabaseService.logout();
            
            if (typeof window.showToast === 'function') {
                window.showToast("Berhasil keluar dari sistem.");
            }
            
            // Tutup modal settings jika sedang terbuka
            if (typeof window.closeModal === 'function') {
                window.closeModal('modal-settings');
            }

            // Tampilkan kembali modal login
            if (typeof window.showModal === 'function') {
                window.showModal('modal-login');
            }

            // Opsional: Muat ulang halaman untuk membersihkan sisa memori browser
            setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            Logger.error('Auth', 'Gagal logout:', error);
            if (typeof window.showToast === 'function') {
                window.showToast("Terjadi kesalahan saat memutus sesi.", true);
            }
        } finally {
            if (typeof window.setProcessingStatus === 'function') window.setProcessingStatus(false);
        }
    }, { confirmLabel: 'Keluar Akun' });
};

// Panen hasil masuk Google lewat alur alih-halaman, sekali saat modul ini
// dimuat: bila pengguna baru kembali dari halaman Google (redirect dipakai
// karena popup gagal), hasil masuknya menunggu untuk dipanen di sini.
// Suksesnya tidak ditangani di sini — observer auth di supabase.js menutup
// jendela login seperti login biasa. Galatnya ditampilkan dengan awalan
// dan peta pesan yang sama seperti jalur popup.
SupabaseService.consumeRedirectResult().then(function(outcome) {
    if (outcome && outcome.error) {
        Logger.error('Auth', 'Gagal login Google (alih-halaman):', outcome.error);
        const friendly = friendlyAuthError(outcome.error);
        window.showLoginError("Login Google gagal. " + friendly);
        if (typeof window.showToast === 'function') {
            window.showToast("Login Google gagal. " + friendly, true);
        }
    }
}).catch(function() { /* consumeRedirectResult tidak pernah melempar; pengaman saja */ });
