/**
 * Komponen Dompet Saya baru (Kantong + Slide) — dipasang ke AuraFi
 * Aset gambar/video (34 berkas) same-origin di assets/dompet/
 * (repo Catatan-Finansial, unggah web 19 Des 2026 commit 636987e).
 * produksi atas izin Gmr 19 Des 2026. Sumber: space
 * contoh-dompet-kantong-kulit yang disetujui bertahap sepanjang
 * 19 Des 2026 (dompet kulit tunai zipper+koin, kartu cashless
 * berhiasan media/foto sendiri, 8 avatar bergerak Geng Avatar
 * Hewan pilihan per kartu, mode Rupiah, animasi ganti mata uang,
 * glare/tilt/contactless ATM, sembunyi fisik kancing besi hitam,
 * tema Tembaga/Sage/Frost, hiasan kulit mengikuti tema).
 *
 * Data nyata masuk lewat window.renderDompetBaru(payload) dari
 * renderer dashboard (saldo per dompet yang sama dengan breakdown,
 * mutasi terakhir per dompet). Preferensi tampilan tersimpan per
 * akun di localStorage perangkat ini; foto sendiri tidak diunggah.
 * Bila komponen gagal, dashboard menampilkan grid dompet lama.
 */
import { AuraState } from '../core/state.js';

let builtKey = null;
let updateFn = null;
let buildSeq = 0;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function prefsKey() {
  const uid = (AuraState.user && AuraState.user.uid) || 'anon';
  return 'aurafi_dompet_baru_' + uid;
}
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(prefsKey()) || '{}') || {}; }
  catch (e) { return {}; }
}

const ART = [
  '<svg class="art" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="rgba(255,205,160,.20)" stroke-width="1.4"><path d="M-20 190 C60 120 90 200 170 130 S300 40 350 90"/><path d="M-20 165 C60 95 95 175 175 105 S300 15 350 65"/><path d="M-20 140 C65 70 100 150 180 80 S300 -10 350 40"/><circle cx="272" cy="42" r="30"/><circle cx="272" cy="42" r="48"/><circle cx="272" cy="42" r="66"/></g></svg>',
  '<svg class="art" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="dw-seigaiha" width="56" height="28" patternUnits="userSpaceOnUse"><g fill="none" stroke="rgba(224,240,208,.20)" stroke-width="1.4"><circle cx="0" cy="28" r="26"/><circle cx="0" cy="28" r="17"/><circle cx="0" cy="28" r="8"/><circle cx="56" cy="28" r="26"/><circle cx="56" cy="28" r="17"/><circle cx="56" cy="28" r="8"/><circle cx="28" cy="0" r="26"/><circle cx="28" cy="0" r="17"/><circle cx="28" cy="0" r="8"/></g></pattern></defs><rect width="320" height="202" fill="url(#dw-seigaiha)"/></svg>',
  '<svg class="art" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="rgba(205,230,245,.20)" stroke-width="1.4"><path d="M-30 210 L150 -30"/><path d="M10 220 L190 -20"/><path d="M50 230 L230 -10"/><circle cx="46" cy="168" r="34"/><circle cx="46" cy="168" r="54"/><circle cx="46" cy="168" r="74"/></g></svg>'
];
const VARIANTS = ['hirogin', 'yuucho', 'paypay'];

function leatherCard(w) {
  return '<article class="card hidup" data-i="0" aria-hidden="true" data-label="' + esc(w.name) + '">' +
    '<div class="wallet-inner"></div>' +
    '<div class="bills" id="dw-bills" aria-hidden="true">' +
      '<div class="billwrap b10k" data-bill="10000"></div>' +
      '<div class="billwrap b5k" data-bill="5000"></div>' +
      '<div class="billwrap b1k" data-bill="1000"></div>' +
      '<div class="billwrap brp" data-bill-rp="10000" aria-hidden="true"></div>' +
    '</div>' +
    '<div class="zipper-wrap" aria-hidden="true">' +
      '<div class="zip-layer zip-back"></div>' +
      '<div class="coins">' +
        '<div class="coin c500" data-coin="500"></div>' +
        '<div class="coin c10" data-coin="10"></div>' +
        '<div class="coin c100" data-coin="100"></div>' +
        '<div class="coin c50" data-coin="50"></div>' +
      '</div>' +
      '<div class="zip-layer zip-front"></div>' +
      '<div class="zip-layer zip-closed"></div>' +
      '<div class="zip-slider"></div>' +
    '</div>' +
    '<div class="charm-wrap" id="dw-charmWrap" aria-hidden="true">' +
      '<div class="charm-tab"></div><div class="charm-pendulum" id="dw-charmPendulum"></div>' +
    '</div>' +
    '<div class="strip"><div><div class="name">' + esc(w.name) + '</div>' +
    '<div class="sub">Tunai</div></div><div class="bal"></div></div>' +
    /* nomor rekening versi aman: hanya 4 digit terakhir, di bawah
       muka dompet (strip kantong tidak ikut) */
    '<div class="acct-num num">' + (w.last4 ? '••••&nbsp;' + esc(w.last4) : '') + '</div>' +
    '<div class="wallet-stitch" aria-hidden="true"></div>' +
    '<div class="wallet-deboss" aria-hidden="true">AURAFI<small>Kulit matte</small></div>' +
  '</article>';
}

function cashlessCard(w, i, holder) {
  const v = VARIANTS[(i - 1) % VARIANTS.length];
  /* nomor rekening versi aman: hanya 4 digit terakhir asli dari
     payload (last4); tanpa nomor tersimpan, barisnya kosong */
  const last4 = w.last4 ? String(w.last4) : '';
  return '<article class="card ' + v + '" data-i="' + i + '" aria-hidden="true" data-label="' + esc(w.name) + '">' +
    ART[(i - 1) % ART.length] +
    '<div class="grain"></div><div class="shine"></div><div class="notch"></div>' +
    '<div class="strip"><div><div class="name">' + esc(w.name) + '</div>' +
    '<div class="sub">' + esc(w.sub) + '</div></div><div class="bal"></div></div>' +
    '<div class="face"><div class="row"><div class="chip' + (v === 'hirogin' ? '' : ' silver') + '"></div>' +
    '<svg class="waves" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8.5a5 5 0 0 1 0 7"/><path d="M9.5 6a8.5 8.5 0 0 1 0 12"/><path d="M13 3.5a12 12 0 0 1 0 17"/></svg></div>' +
    '<div class="num">' + (last4 ? '••••&nbsp;&nbsp;••••&nbsp;&nbsp;••••&nbsp;&nbsp;' + esc(last4) : '') + '</div>' +
    '<div class="foot"><span class="holder">' + esc(holder || '') + '</span>' +
    '<span class="brand">AuraFi<small>' + esc(w.name) + '</small></span></div></div>' +
    '<span class="avatar diam" aria-hidden="true"></span>' +
  '</article>';
}

function template(DATA) {
  const cards = DATA.wallets.map(function (w, i) {
    return i === 0 ? leatherCard(w) : cashlessCard(w, i, DATA.holder);
  }).join('');
  return '' +
  /* dua tombol kecil saja (Gmr 23:12): mode men-toggle Kantong/Slide,
     tema men-cycle Tembaga/Sage/Frost; ruang di atas dompet dipadatkan */
  '<div class="controlbar">' +
    '<button type="button" class="mini-btn" id="dw-modeBtn" aria-label="Mode Kantong, ketuk untuk pindah ke Slide">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7-4 4 4 4"/><path d="m16 7 4 4-4 4"/></svg>' +
      '<span id="dw-modeLabel">Kantong</span></button>' +
    '<button type="button" class="mini-btn" id="dw-themeBtn" aria-label="Tema Tembaga, ketuk untuk ganti tema">' +
      '<i id="dw-themeDot" data-set="tembaga" aria-hidden="true"></i>' +
      '<span id="dw-themeLabel">Tembaga</span></button>' +
  '</div>' +
  '<main class="stage" id="dw-stage">' +
    '<section class="total" id="dw-total">' +
      '<div class="amount" id="dw-totalAmount">0</div>' +
      '<span id="dw-totalHint" hidden></span>' +
    '</section>' +
    '<div class="mouth" id="dw-mouth" aria-hidden="true"></div>' +
    cards +
    '<section class="detail" id="dw-detail" aria-live="polite">' +
      '<div class="dhead"><div><div class="dlabel">Saldo</div>' +
      '<div class="odometer" id="dw-odometer" aria-label="Saldo dompet terpilih"></div></div>' +
      '<div class="dname"><span id="dw-detailName">—</span><small>Mutasi terakhir</small></div></div>' +
      '<div class="tx" id="dw-txList"></div>' +
      /* nomor rekening versi aman: tersamar bawaan, nomor penuh
         hanya sesudah Lihat dan menyembunyi sendiri */
      '<div class="acct" id="dw-acct" hidden>' +
        '<span class="acct-label">No. Rekening</span>' +
        '<span class="acct-val" id="dw-acctVal"></span>' +
        '<button type="button" class="acct-btn" id="dw-acctBtn">Lihat</button>' +
        '<button type="button" class="acct-btn" id="dw-acctCopy" hidden>Salin</button>' +
      '</div>' +
      '<div class="actions">' +
        '<button type="button" class="btn primary" id="dw-btnTransfer" aria-label="Mutasi antar dompet">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 12 4 4-4 4"/><path d="M21 16H7"/></svg>Mutasi</button>' +
        '<button type="button" class="btn ghost" id="dw-btnCekSaldo" aria-label="Cek Saldo Nyata">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18"/><path d="M5 7h14"/><path d="m5 7-2.5 6a3.5 3.5 0 0 0 5 0L5 7Z"/><path d="m19 7-2.5 6a3.5 3.5 0 0 0 5 0L19 7Z"/><path d="M8 21h8"/></svg>Cek Saldo</button>' +
        '<button type="button" class="btn ghost" id="dw-btnHias" aria-haspopup="dialog">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="15.5" cy="10.5" r="1" fill="currentColor"/><path d="M12 21c4 0 9-2.7 9-9"/></svg>Hias</button>' +
        '<button type="button" class="btn ghost" id="dw-btnReturn">Kembalikan</button>' +
      '</div>' +
    '</section>' +
    '<nav class="dots" id="dw-dots" aria-label="Pilih kartu"></nav>' +
    '<div class="pocket-mask" id="dw-pocketMask" aria-hidden="true"></div>' +
    '<div class="pocket" id="dw-pocket">' +
      '<div class="emboss" aria-hidden="true">AURAFI<small>Kantong kulit</small></div>' +
      '<button type="button" class="snap-btn pocket-snap" id="dw-pocketSnap" aria-pressed="false" aria-label="Sembunyikan kartu ke dalam kantong kulit"><span class="snap-face"></span></button>' +
    '</div>' +
    '<div class="toast" id="dw-toast"></div>' +
  '</main>' +
  '<div class="backdrop" id="dw-edBackdrop"></div>' +
  '<section class="editor" id="dw-editor" role="dialog" aria-modal="true" aria-labelledby="dw-edTitle" hidden>' +
    '<div class="grab" aria-hidden="true"></div>' +
    '<div class="ed-head"><div><h2 id="dw-edTitle">Hias kartu</h2><p class="ed-cap" id="dw-edCap"></p></div>' +
    '<button type="button" class="ed-close" id="dw-edClose" aria-label="Tutup editor hiasan">✕</button></div>' +
    '<div class="ed-preview" id="dw-edPreview">' +
      '<div class="pv-art" id="dw-pvArt" aria-hidden="true"></div>' +
      '<div class="zipper-wrap" id="dw-pvZipper" aria-hidden="true" hidden></div>' +
      '<div class="pv-strip"><div><div class="pv-name" id="dw-pvName">—</div>' +
      '<div class="pv-sub" id="dw-pvSub">—</div></div><div class="pv-bal" id="dw-pvBal">0</div></div>' +
      '<div class="chip pv-chip" id="dw-pvChip" aria-hidden="true"></div>' +
      '<span class="avatar diam" id="dw-pvAvatar" aria-hidden="true"></span>' +
      '<div class="charm-wrap" id="dw-pvCharmWrap" aria-hidden="true" hidden>' +
        '<div class="charm-tab"></div><div class="charm-pendulum" id="dw-pvCharmPendulum"></div></div>' +
      '<div class="pv-hint" id="dw-pvHint" hidden>Seret foto · cubit untuk zoom &amp; putar</div>' +
    '</div>' +
    '<h3 id="dw-edGalleryTitle">Desain utuh siap pakai</h3>' +
    '<p class="cap" id="dw-edGalleryCap"></p>' +
    '<div class="gallery" id="dw-edGallery"></div>' +
    '<div id="dw-edTune"></div><div id="dw-edAvatar"></div><div id="dw-edPhoto"></div>' +
    '<input class="hidden-file" type="file" id="dw-edFile" accept="image/*" hidden tabindex="-1" aria-hidden="true" />' +
    '<button type="button" class="ed-done-fab" id="dw-edDone" aria-label="Selesai">✓</button>' +
  '</section>' +
  '<footer hidden><span class="hint" id="dw-footHint"></span></footer>';
}

window.renderDompetBaru = function (DATA) {
  const root = document.getElementById('dompet-baru');
  if (!root || !DATA || !DATA.wallets || !DATA.wallets.length) return false;
  const key = DATA.wallets.map(function (w) { return w.id; }).join('|');
  if (key === builtKey && updateFn) { updateFn(DATA); return true; }
  builtKey = key;
  const seq = ++buildSeq;
  root.className = 'dw';
  root.setAttribute('data-hidden', 'false');
  root.setAttribute('data-cash', DATA.displayCurrency === 'IDR' ? 'rupiah' : 'yen');
  root.setAttribute('data-accent', 'tembaga');
  root.setAttribute('data-mode', 'kantong');
  root.innerHTML = template(DATA);
  const PREFS = loadPrefs();
  const savePrefs = function () {
    try { localStorage.setItem(prefsKey(), JSON.stringify(PREFS)); } catch (e) { /* foto besar/storage penuh: abaikan */ }
  };
  updateFn = buildComponent(root, DATA, PREFS, savePrefs, seq);
  return true;
};

function buildComponent(root, DATA, PREFS, savePrefs, seq) {
  const $id = function (id) { return root.querySelector('#dw-' + id); };
  const persistDecos = function () { /* diisi di bawah setelah decos ada */ };
  let persistDecosImpl = null;
  const _persist = function () { if (persistDecosImpl) persistDecosImpl(); };
  "use strict";
  var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* sembunyi Slide: coverP 0=tampil, 1=semua kartu masuk Dompet Hidup
     dan zippernya tertutup. Satu progres menggerakkan dek merapat,
     kartu masuk, uang turun, koin tenggelam, slider zipper ke kiri;
     tampil adalah kebalikannya dari progres yang sama. */
  var coverP = 0, coverFrom = 0, coverTo = 0, coverStart = 0, coverDur = 0;
  var coverPrevIndex = 0, coverStartPos = 0, coverCharmDone = false;

  var WALLETS = DATA.wallets;
  var N = WALLETS.length;
  var DISP_CUR = DATA.displayCurrency === "IDR" ? "IDR" : "JPY";
  var TOTAL = WALLETS.reduce(function(s,w){ return s + w.balance; }, 0);
  var fmt = function(n){
    return (DISP_CUR === "IDR" ? "Rp" : "\u00a5") + Math.abs(Math.round(n)).toLocaleString("id-ID");
  };
  /* mata uang tunai mengikuti pemilih JPY/IDR header aplikasi
     (keputusan Gmr 19 Des 22:52): tidak ada pemilih ¥/Rp sendiri di
     Dompet Saya, preferensi lama tidak mengunci tampilan. */
  if (PREFS.cashCur) { delete PREFS.cashCur; savePrefs(); }
  var CASH_CUR = DISP_CUR === "IDR" ? "rupiah" : "yen";
  var CASH = {
    yen:    { balance:DATA.cashYen, sym:"\u00a5", mask:"\u00a5\u2022\u2022\u2022\u2022\u2022\u2022", sub:"Tunai \u00b7 yen & koin" },
    rupiah: { balance:DATA.cashRp, sym:"Rp", mask:"Rp\u2022\u2022\u2022\u2022\u2022\u2022\u2022", sub:"Tunai \u00b7 rupiah & koin" }
  };
  var fmtRp = function(n){ return "Rp" + Math.abs(Math.round(n)).toLocaleString("id-ID"); };
  function cashFmt(n){ return CASH_CUR === "rupiah" ? fmtRp(n) : "\u00a5" + Math.abs(Math.round(n)).toLocaleString("id-ID"); }
  function walletBalance(i){ return i === 0 ? CASH[CASH_CUR].balance : WALLETS[i].balance; }
  function walletTx(i){ return WALLETS[i].tx || []; }
  function walletFmt(i, n){
    if (i === 0) return cashFmt(n);
    return (DISP_CUR === "IDR" ? "Rp" : "\u00a5") + Math.abs(Math.round(n)).toLocaleString("id-ID");
  }
  function balMask(i){
    if (i === 0) return CASH[CASH_CUR].mask;
    return (DISP_CUR === "IDR" ? "Rp" : "\u00a5") + "\u2022\u2022\u2022\u2022\u2022\u2022";
  }
  function totalText(){
    var cashDisp = DISP_CUR === "IDR" ? CASH.rupiah.balance : CASH.yen.balance;
    var others = TOTAL - WALLETS[0].balance;
    if ((CASH_CUR === "rupiah") !== (DISP_CUR === "IDR")){
      if (pocketHidden) return "\u00a5\u2022\u2022\u2022\u2022\u2022\u2022 + Rp\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
      return DISP_CUR === "IDR"
        ? fmtRp(others) + " + \u00a5" + Math.abs(Math.round(CASH.yen.balance)).toLocaleString("id-ID")
        : "\u00a5" + Math.abs(Math.round(others)).toLocaleString("id-ID") + " + " + fmtRp(CASH.rupiah.balance);
    }
    return pocketHidden ? balMask(1) : fmt(TOTAL);
  }

  /* ---------- uang kertas & koin generik (bukan faksimili resmi) ---------- */
  function seeded(seed){ var s = seed; return function(){ s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function rosette(cx, cy, R, n, layers, color){
    var out = "";
    for (var l = 0; l < layers; l++){
      var pts = [], phase = l * 0.55, amp = 0.30 - l * 0.045, base = R * (1 - l * 0.16);
      for (var a = 0; a <= 360; a += 4){
        var t = a * Math.PI / 180;
        var r = base * (1 - amp + amp * Math.sin(n * t + phase));
        pts.push((cx + r * Math.cos(t)).toFixed(1) + "," + (cy + r * Math.sin(t)).toFixed(1));
      }
      out += '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + color + '" stroke-width="0.55" opacity="' + (0.5 - l * 0.07) + '"/>';
    }
    return out;
  }
  function ropeBorder(x, y, w, h, color){
    var pts = [], step = 4, amp = 1.6, per = 26, d = 0, i, px, py;
    for (i = 0; i <= w; i += step){ d += step; pts.push((x + i) + "," + (y + amp * Math.sin(d / per * 6.283)).toFixed(1)); }
    for (i = step; i <= h; i += step){ d += step; pts.push((x + w + amp * Math.sin(d / per * 6.283)).toFixed(1) + "," + (y + i)); }
    for (i = step; i <= w; i += step){ d += step; pts.push((x + w - i) + "," + (y + h + amp * Math.sin(d / per * 6.283)).toFixed(1)); }
    for (i = step; i < h; i += step){ d += step; pts.push((x + amp * Math.sin(d / per * 6.283)).toFixed(1) + "," + (y + h - i)); }
    return '<polygon points="' + pts.join(" ") + '" fill="none" stroke="' + color + '" stroke-width="0.8" opacity="0.65"/>';
  }
  function wobblyRect(w, h, rnd){
    var pts = [], i;
    for (i = 0; i <= 10; i++) pts.push((w * i / 10).toFixed(1) + "," + (rnd() * 1.1).toFixed(1));
    for (i = 1; i <= 5; i++) pts.push((w - rnd() * 1.1).toFixed(1) + "," + (h * i / 5).toFixed(1));
    for (i = 1; i <= 10; i++) pts.push((w - w * i / 10).toFixed(1) + "," + (h - rnd() * 1.1).toFixed(1));
    for (i = 1; i < 5; i++) pts.push((rnd() * 1.1).toFixed(1) + "," + (h - h * i / 5).toFixed(1));
    return "M" + pts.join(" L") + " Z";
  }
  var BILLS = {
    "1000":  { ink:"#2e5f8a", deep:"#1c3f63", wash1:"#a9c6e2", wash2:"#e6dfba", paper1:"#f2f1de", paper2:"#dde4cf",
               kanji:"千円", serial:"KX482913", motif:"waves" },
    "5000":  { ink:"#6b4a8f", deep:"#452b66", wash1:"#cdb9e6", wash2:"#ecd9c4", paper1:"#f3eedd", paper2:"#e2d8cf",
               kanji:"五千円", serial:"PL730518", motif:"wisteria" },
    "10000": { ink:"#7a5230", deep:"#4f3319", wash1:"#e0c69c", wash2:"#d3dec0", paper1:"#f4efdc", paper2:"#e4dcc4",
               kanji:"壱万円", serial:"AB905274", motif:"station" }
  };
  function billMotif(kind, c){
    var out = "", i, j;
    if (kind === "waves"){
      for (var row = 0; row < 4; row++){
        var y = 96 + row * 13, off = (row % 2) * 17;
        for (i = 0; i < 6; i++){
          var x = 108 + off + i * 34;
          out += '<path d="M' + (x - 17) + ' ' + y + ' A17 17 0 0 1 ' + (x + 17) + ' ' + y + '" fill="none" stroke="' + c.ink + '" stroke-width="1.1" opacity="0.75"/>';
          out += '<path d="M' + (x - 11) + ' ' + y + ' A11 11 0 0 1 ' + (x + 11) + ' ' + y + '" fill="none" stroke="' + c.ink + '" stroke-width="0.8" opacity="0.55"/>';
          out += '<path d="M' + (x - 5) + ' ' + y + ' A5 5 0 0 1 ' + (x + 5) + ' ' + y + '" fill="none" stroke="' + c.deep + '" stroke-width="0.8" opacity="0.6"/>';
        }
      }
    } else if (kind === "wisteria"){
      for (i = 0; i < 5; i++){
        var bx = 118 + i * 26, len = 34 + (i % 3) * 10;
        out += '<path d="M' + bx + ' 78 Q' + (bx + 3) + ' ' + (78 + len / 2) + ' ' + bx + ' ' + (78 + len) + '" fill="none" stroke="#5c7350" stroke-width="1.2"/>';
        for (j = 0; j < 7; j++){
          var yy = 84 + j * (len / 7), rr = 6.5 - j * 0.65;
          out += '<circle cx="' + (bx - rr * 0.7) + '" cy="' + yy + '" r="' + rr + '" fill="' + c.ink + '" opacity="' + (0.35 + j * 0.07) + '"/>';
          out += '<circle cx="' + (bx + rr * 0.7) + '" cy="' + (yy + 3) + '" r="' + (rr * 0.85) + '" fill="' + c.deep + '" opacity="' + (0.3 + j * 0.07) + '"/>';
        }
      }
      out += '<ellipse cx="112" cy="82" rx="13" ry="5" fill="#6d8560" opacity="0.7" transform="rotate(-24 112 82)"/>';
      out += '<ellipse cx="238" cy="80" rx="13" ry="5" fill="#6d8560" opacity="0.7" transform="rotate(20 238 80)"/>';
    } else {
      out += '<g stroke="' + c.deep + '" fill="none" stroke-width="1.3">';
      out += '<path d="M104 98 L176 78 L248 98 L238 98 L176 84 L114 98 Z" fill="' + c.ink + '" opacity="0.8"/>';
      out += '<rect x="116" y="98" width="120" height="42" fill="' + c.wash1 + '" opacity="0.55"/>';
      for (i = 0; i < 7; i++) out += '<line x1="' + (128 + i * 16) + '" y1="102" x2="' + (128 + i * 16) + '" y2="136" stroke-width="0.9" opacity="0.7"/>';
      out += '<line x1="116" y1="112" x2="236" y2="112" stroke-width="0.9" opacity="0.7"/>';
      out += '<circle cx="176" cy="92" r="7" fill="#f4efdc"/><path d="M176 92 L176 87 M176 92 L180 94" stroke-width="1.1"/>';
      out += '<rect x="164" y="118" width="24" height="22" fill="' + c.deep + '" opacity="0.75"/>';
      out += '</g>';
      for (i = 0; i < 9; i++) out += '<line x1="' + (108 + i * 4) + '" y1="142" x2="' + (124 + i * 4) + '" y2="134" stroke="' + c.ink + '" stroke-width="0.6" opacity="0.45"/>';
    }
    return out;
  }
  function billSVG(denom){
    var c = BILLS[denom], rnd = seeded(denom * 7 + 13), id = "b" + denom;
    var label = Number(denom).toLocaleString("id-ID");
    var fibers = "";
    for (var i = 0; i < 30; i++){
      var fx = 10 + rnd() * 300, fy = 8 + rnd() * 144, fa = rnd() * 6.28, fl = 3 + rnd() * 4;
      fibers += '<line x1="' + fx.toFixed(1) + '" y1="' + fy.toFixed(1) + '" x2="' + (fx + fl * Math.cos(fa)).toFixed(1) +
        '" y2="' + (fy + fl * Math.sin(fa)).toFixed(1) + '" stroke="' + (i % 2 ? "#c0453e" : "#3e6fc0") + '" stroke-width="0.7" opacity="0.5"/>';
    }
    var micro = "";
    for (i = 0; i < 3; i++)
      micro += '<text x="14" y="' + (52 + i * 34) + '" font-size="4.4" letter-spacing="1.6" fill="' + c.ink + '" opacity="0.4" font-family="monospace">' +
        ("AURAFI " + label + " ").repeat(3) + "</text>";
    var denomBig =
      '<text x="17.3" y="127.3" font-size="33" font-weight="800" fill="#ffffff" opacity="0.55" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="18.7" y="128.7" font-size="33" font-weight="800" fill="' + c.deep + '" opacity="0.5" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="18" y="128" font-size="33" font-weight="800" fill="' + c.deep + '" font-family="Georgia,serif">' + label + "</text>";
    return '<svg viewBox="0 0 320 160" preserveAspectRatio="none" aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c.paper1 + '"/><stop offset="1" stop-color="' + c.paper2 + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'w1" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + c.wash1 + '" stop-opacity="0.85"/><stop offset="1" stop-color="' + c.wash1 + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + id + 'w2" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + c.wash2 + '" stop-opacity="0.9"/><stop offset="1" stop-color="' + c.wash2 + '" stop-opacity="0"/></radialGradient>' +
      "</defs>" +
      '<path d="' + wobblyRect(320, 160, rnd) + '" fill="url(#' + id + 'p)"/>' +
      '<ellipse cx="86" cy="112" rx="130" ry="76" fill="url(#' + id + 'w1)"/>' +
      '<ellipse cx="252" cy="42" rx="128" ry="72" fill="url(#' + id + 'w2)"/>' +
      '<ellipse cx="238" cy="126" rx="104" ry="58" fill="url(#' + id + 'w1)" opacity="0.7"/>' +
      rosette(238, 104, 47, 9, 5, c.ink) + rosette(58, 112, 34, 7, 4, c.ink) + rosette(160, 34, 30, 8, 3, c.ink) +
      micro + fibers +
      '<ellipse cx="280" cy="106" rx="24" ry="33" fill="#ffffff" opacity="0.34"/>' +
      '<ellipse cx="280" cy="106" rx="15" ry="23" fill="none" stroke="' + c.ink + '" stroke-width="0.8" opacity="0.3"/>' +
      billMotif(c.motif, c) +
      '<path d="M40 160 L150 66" stroke="#ffffff" stroke-width="5" opacity="0.13"/>' +
      '<path d="M46 160 L156 66" stroke="' + c.deep + '" stroke-width="1.4" opacity="0.12"/>' +
      ropeBorder(7, 7, 306, 146, c.ink) +
      '<rect x="4.5" y="4.5" width="311" height="151" fill="none" stroke="' + c.deep + '" stroke-width="1.6" opacity="0.8"/>' +
      '<rect x="11" y="11" width="298" height="138" fill="none" stroke="' + c.ink + '" stroke-width="0.7" opacity="0.6"/>' +
      '<text x="15" y="24" font-size="14" font-weight="800" fill="' + c.deep + '" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="305" y="24" font-size="14" font-weight="800" fill="' + c.deep + '" text-anchor="end" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="160" y="23" font-size="12.5" letter-spacing="5" fill="' + c.deep + '" text-anchor="middle" font-family="Hiragino Mincho ProN,Yu Mincho,serif">日本銀行券</text>' +
      denomBig +
      '<text x="20" y="141" font-size="8.5" letter-spacing="1.5" fill="#b03a34" font-family="IBM Plex Mono,monospace" font-weight="600">' + c.serial + "</text>" +
      '<text x="300" y="141" font-size="15" fill="' + c.deep + '" text-anchor="end" font-family="Hiragino Mincho ProN,Yu Mincho,serif">' + c.kanji + "</text>" +
      '<ellipse cx="252" cy="140" rx="13" ry="8" fill="#cfd8dc" opacity="0.45"/>' +
      '<ellipse cx="248" cy="137" rx="7" ry="4" fill="#ffffff" opacity="0.5"/>' +
      '<g fill="' + c.deep + '" opacity="0.55"><circle cx="286" cy="132" r="1.7"/><circle cx="293" cy="132" r="1.7"/><circle cx="300" cy="132" r="1.7"/></g>' +
      "</svg>";
  }
  /* Detail statis lembaran & koin di-prerender sekali ke canvas (skala
     mengikuti DPR, dibatasi): saat digeser yang bergerak hanya tekstur
     utuh lewat transform/opacity, bukan ratusan elemen SVG yang di-paint
     ulang. SVG aslinya tetap tampil bila raster gagal. */
  function rasterize(el, svg, maxScale){
    el.insertAdjacentHTML("afterbegin", svg);
    var w = el.clientWidth, h = el.clientHeight;
    if (!w || !h || !window.Blob || !window.URL || !URL.createObjectURL) return;
    var scale = Math.min(maxScale, Math.max(1.5, window.devicePixelRatio || 1));
    var sized = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      Math.round(w * scale) + '" height="' + Math.round(h * scale) + '" ');
    var url = URL.createObjectURL(new Blob([sized], { type:"image/svg+xml;charset=utf-8" }));
    var img = new Image();
    img.onload = function(){
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
      canvas.setAttribute("aria-hidden", "true");
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      var old = el.querySelector("svg");
      if (old) el.replaceChild(canvas, old);
      URL.revokeObjectURL(url);
    };
    img.onerror = function(){ URL.revokeObjectURL(url); };
    img.src = url;
  }
  root.querySelectorAll("[data-bill]").forEach(function(el){
    rasterize(el, billSVG(el.getAttribute("data-bill")), 2);
  });

  var METALS = {
    silver: { hi:"#f4f7f8", mid:"#c3ced4", lo:"#7e8f99", deep:"#55666f", relief:"#aebbc2" },
    gold:   { hi:"#f7e7ba", mid:"#d9b96e", lo:"#a07c38", deep:"#6e5220", relief:"#c9a45c" },
    bronze: { hi:"#eec39a", mid:"#c07f47", lo:"#8a5326", deep:"#5d3715", relief:"#b06a34" },
    alu:    { hi:"#eef1f2", mid:"#c9cfd2", lo:"#969fa3", deep:"#6b7478", relief:"#bcc3c7" }
  };
  function reeds(r, count, tilt, color){
    var out = "";
    for (var i = 0; i < count; i++){
      var a = i / count * 6.283, a2 = a + tilt;
      out += '<line x1="' + (50 + (r - 3.4) * Math.cos(a)).toFixed(1) + '" y1="' + (50 + (r - 3.4) * Math.sin(a)).toFixed(1) +
        '" x2="' + (50 + r * Math.cos(a2)).toFixed(1) + '" y2="' + (50 + r * Math.sin(a2)).toFixed(1) +
        '" stroke="' + color + '" stroke-width="1.15" opacity="0.55"/>';
    }
    return out;
  }
  function relief(draw, m){
    return '<g transform="translate(0,1.15)" opacity="0.55">' + draw(m.deep) + "</g>" +
           '<g transform="translate(0,-1.15)" opacity="0.7">' + draw(m.hi) + "</g>" +
           "<g>" + draw(m.relief) + "</g>";
  }
  function coinSVG(denom){
    var kind = denom === "500" ? "bicolor" : denom === "10" ? "bronze" : "silver";
    var m = kind === "bronze" ? METALS.bronze : METALS.silver;
    var g = METALS.gold, id = "c" + denom, rnd = seeded(denom * 31 + 7);
    var scratches = "";
    for (var i = 0; i < 7; i++){
      var sx = 22 + rnd() * 56, sy = 18 + rnd() * 56;
      scratches += '<path d="M' + sx.toFixed(0) + " " + sy.toFixed(0) + " q" + (6 + rnd() * 12).toFixed(0) + " " +
        (rnd() * 6 - 3).toFixed(0) + " " + (14 + rnd() * 16).toFixed(0) + ' ' + (rnd() * 8 - 4).toFixed(0) +
        '" fill="none" stroke="#ffffff" stroke-width="0.55" opacity="0.28"/>';
    }
    var motif = "";
    if (denom === "500"){
      motif = relief(function(col){
        return '<text x="50" y="33" font-size="12.5" text-anchor="middle" fill="' + col + '" font-family="Hiragino Mincho ProN,Yu Mincho,serif" font-weight="700">五百円</text>' +
          '<text x="50" y="60" font-size="25" font-weight="800" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">500</text>' +
          '<path d="M30 68 Q38 60 47 66 M53 66 Q62 60 70 68" fill="none" stroke="' + col + '" stroke-width="1.6"/>';
      }, g);
    } else if (denom === "100"){
      motif = relief(function(col){
        var petals = "";
        for (var p = 0; p < 5; p++)
          petals += '<ellipse cx="50" cy="27" rx="6.4" ry="10.5" fill="' + col + '" transform="rotate(' + (p * 72) + ' 50 38)"/>';
        return petals + '<circle cx="50" cy="38" r="3.4" fill="' + col + '"/>' +
          '<text x="50" y="66" font-size="24" font-weight="800" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">100</text>' +
          '<text x="50" y="80" font-size="11" text-anchor="middle" fill="' + col + '" font-family="Hiragino Mincho ProN,Yu Mincho,serif">百円</text>';
      }, m);
    } else if (denom === "50"){
      motif = relief(function(col){
        var petals = "";
        for (var p = 0; p < 16; p++){
          var a = p / 16 * 6.283;
          petals += '<ellipse cx="' + (50 + 19 * Math.cos(a)).toFixed(1) + '" cy="' + (50 + 19 * Math.sin(a)).toFixed(1) +
            '" rx="3" ry="6.4" fill="' + col + '" transform="rotate(' + (p * 22.5 + 90) + " " + (50 + 19 * Math.cos(a)).toFixed(1) + " " + (50 + 19 * Math.sin(a)).toFixed(1) + ')"/>';
        }
        return petals +
          '<text x="50" y="29" font-size="19" font-weight="800" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">50</text>' +
          '<text x="50" y="86" font-size="10.5" text-anchor="middle" fill="' + col + '" font-family="Hiragino Mincho ProN,Yu Mincho,serif">五十円</text>';
      }, m);
    } else {
      motif = relief(function(col){
        return '<path d="M28 40 Q50 26 72 40 L66 40 Q50 32 34 40 Z" fill="' + col + '"/>' +
          '<rect x="36" y="42" width="28" height="9" fill="' + col + '"/>' +
          '<text x="50" y="70" font-size="23" font-weight="800" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">10</text>' +
          '<text x="50" y="83" font-size="11" text-anchor="middle" fill="' + col + '" font-family="Hiragino Mincho ProN,Yu Mincho,serif">十円</text>';
      }, m);
    }
    var body =
      '<circle cx="50" cy="50" r="48.5" fill="url(#' + id + 'm)"/>' +
      (denom === "10" ? "" : reeds(48.5, denom === "500" ? 84 : 72, denom === "500" ? 0.045 : 0, m.deep)) +
      '<circle cx="50" cy="50" r="44.5" fill="none" stroke="' + m.hi + '" stroke-width="1.6" opacity="0.8"/>' +
      '<circle cx="50" cy="51.2" r="44.5" fill="none" stroke="' + m.deep + '" stroke-width="1.2" opacity="0.45"/>' +
      '<circle cx="50" cy="50" r="43" fill="url(#' + id + 'f)"/>' +
      (kind === "bicolor"
        ? '<circle cx="50" cy="50" r="31.5" fill="url(#' + id + 'g)"/>' +
          '<circle cx="50" cy="50" r="31.5" fill="none" stroke="' + g.deep + '" stroke-width="1.4" opacity="0.65"/>' +
          '<circle cx="50" cy="48.8" r="31.5" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.55"/>'
        : "") +
      motif + scratches +
      '<ellipse cx="36" cy="26" rx="26" ry="13" fill="#ffffff" opacity="0.16" transform="rotate(-24 36 26)"/>' +
      '<ellipse cx="68" cy="80" rx="24" ry="12" fill="#000000" opacity="0.14" transform="rotate(-24 68 80)"/>';
    var hole = denom === "50"
      ? '<circle cx="50" cy="50" r="9.5" fill="none" stroke="url(#' + id + 'h)" stroke-width="3.2"/>' +
        '<path d="M41.5 44 A9.5 9.5 0 0 1 58.5 44" fill="none" stroke="#ffffff" stroke-width="1.3" opacity="0.75"/>' +
        '<path d="M41.5 56 A9.5 9.5 0 0 0 58.5 56" fill="none" stroke="' + m.deep + '" stroke-width="1.3" opacity="0.7"/>'
      : "";
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><defs>' +
      '<radialGradient id="' + id + 'm" cx="0.36" cy="0.3" r="0.85"><stop offset="0" stop-color="' + m.hi + '"/><stop offset="0.55" stop-color="' + m.mid + '"/><stop offset="1" stop-color="' + m.lo + '"/></radialGradient>' +
      '<radialGradient id="' + id + 'f" cx="0.5" cy="0.46" r="0.55"><stop offset="0.72" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="' + m.deep + '" stop-opacity="0.34"/></radialGradient>' +
      '<radialGradient id="' + id + 'g" cx="0.38" cy="0.32" r="0.85"><stop offset="0" stop-color="' + g.hi + '"/><stop offset="0.55" stop-color="' + g.mid + '"/><stop offset="1" stop-color="' + g.lo + '"/></radialGradient>' +
      '<linearGradient id="' + id + 'h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + m.deep + '"/><stop offset="0.5" stop-color="' + m.hi + '"/><stop offset="1" stop-color="' + m.lo + '"/></linearGradient>' +
      (denom === "50" ? '<mask id="' + id + 'mask"><rect width="100" height="100" fill="#ffffff"/><circle cx="50" cy="50" r="9.5" fill="#000000"/></mask>' : "") +
      "</defs>" +
      (denom === "50" ? '<g mask="url(#' + id + 'mask)">' + body + "</g>" + hole : body) +
      "</svg>";
  }
  root.querySelectorAll("[data-coin]").forEach(function(el){
    rasterize(el, coinSVG(el.getAttribute("data-coin")), 2.5);
    var glint = document.createElement("span"); glint.className = "glint";
    el.appendChild(glint);
  });
  /* ---------- rupiah generik (bukan replika resmi) ----------
     Empat pecahan berlapis seperti di dompet sungguhan: Rp100.000
     merah, Rp50.000 biru, Rp20.000 hijau, Rp10.000 ungu. Kertas
     berbutir + serat warna, guilloché roset, batik kawung, benang
     pengaman bermikroteks, BANK INDONESIA, nominal angka dan huruf,
     motif garis generik, mikroteks AURAFI. */
  var RP_BILLS = {
    "100000": { ink:"#9c2430", deep:"#62121c", wash1:"#e5a196", wash2:"#f0c9a2",
                paper1:"#f3d3c8", paper2:"#e7b3a6", words:"SERATUS RIBU RUPIAH",
                serial:"QAB482913", motif:"gunung" },
    "50000":  { ink:"#1d4e89", deep:"#122f57", wash1:"#a9c6e8", wash2:"#bcd8d2",
                paper1:"#dbe7f4", paper2:"#b9cfe8", words:"LIMA PULUH RIBU RUPIAH",
                serial:"MKD730518", motif:"perahu" },
    "20000":  { ink:"#1f6b43", deep:"#11452a", wash1:"#a8d3b4", wash2:"#e4ddae",
                paper1:"#dcefe0", paper2:"#b7dcbf", words:"DUA PULUH RIBU RUPIAH",
                serial:"TNP905274", motif:"teh" },
    "10000":  { ink:"#5b2d82", deep:"#391957", wash1:"#c9aee0", wash2:"#e8c9d8",
                paper1:"#eadff5", paper2:"#d3bce8", words:"SEPULUH RIBU RUPIAH",
                serial:"RSW164820", motif:"joglo" }
  };
  function kawung(x0, y0, cols, rows, r, color){
    var out = "";
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++){
      var cx = x0 + i * r * 2, cy = y0 + j * r * 2;
      for (var k = 0; k < 4; k++){
        var a = k * Math.PI / 2 + Math.PI / 4;
        out += '<ellipse cx="' + (cx + r * 0.52 * Math.cos(a)).toFixed(1) + '" cy="' + (cy + r * 0.52 * Math.sin(a)).toFixed(1) +
          '" rx="' + (r * 0.62).toFixed(1) + '" ry="' + (r * 0.34).toFixed(1) + '" fill="none" stroke="' + color +
          '" stroke-width="0.7" opacity="0.20" transform="rotate(' + (k * 90 + 45) + " " +
          (cx + r * 0.52 * Math.cos(a)).toFixed(1) + " " + (cy + r * 0.52 * Math.sin(a)).toFixed(1) + ')"/>';
      }
    }
    return out;
  }
  function rpMotif(kind, c){
    var out = "", i;
    if (kind === "gunung"){
      out += '<path d="M96 132 L148 74 L176 104 L198 82 L232 132 Z" fill="' + c.wash1 + '" opacity="0.65"/>';
      out += '<path d="M96 132 L148 74 L176 104 L198 82 L232 132" fill="none" stroke="' + c.deep + '" stroke-width="1.6"/>';
      out += '<path d="M138 88 L148 74 L159 89 L152 86 L147 91 L143 85 Z" fill="#ffffff" opacity="0.75"/>';
      for (i = 0; i < N; i++)
        out += '<path d="M' + (102 + i * 7) + ' ' + (140 - i * 2) + ' Q164 ' + (128 - i * 3) + ' ' + (226 - i * 7) + ' ' + (140 - i * 2) +
          '" fill="none" stroke="' + c.ink + '" stroke-width="1" opacity="' + (0.75 - i * 0.13) + '"/>';
      out += '<circle cx="216" cy="66" r="9" fill="none" stroke="' + c.ink + '" stroke-width="1.2" opacity="0.7"/>';
    } else if (kind === "perahu"){
      out += '<path d="M158 58 L158 116 L196 116 Z" fill="' + c.wash1 + '" opacity="0.8" stroke="' + c.deep + '" stroke-width="1.3"/>';
      out += '<path d="M150 70 L150 116 L120 116 Z" fill="#ffffff" opacity="0.55" stroke="' + c.deep + '" stroke-width="1.2"/>';
      out += '<line x1="154" y1="52" x2="154" y2="122" stroke="' + c.deep + '" stroke-width="2"/>';
      out += '<path d="M108 122 L206 122 L192 136 L124 136 Z" fill="' + c.ink + '" opacity="0.85"/>';
      for (i = 0; i < 3; i++){
        var y = 142 + i * 6;
        out += '<path d="M100 ' + y + ' q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="' + c.ink +
          '" stroke-width="1.1" opacity="' + (0.8 - i * 0.2) + '"/>';
      }
    } else if (kind === "teh"){
      for (i = 0; i < 5; i++){
        var yy = 84 + i * 12;
        out += '<path d="M100 ' + yy + ' Q164 ' + (yy - 16) + ' 228 ' + yy + '" fill="none" stroke="' + c.ink +
          '" stroke-width="' + (2.6 - i * 0.3) + '" opacity="' + (0.85 - i * 0.12) + '"/>';
        for (var j = 0; j < 7; j++){
          var lx = 112 + j * 17, ly = yy - 8 + Math.abs(j - 3) * 2.2;
          out += '<ellipse cx="' + lx + '" cy="' + ly.toFixed(1) + '" rx="4.6" ry="2.2" fill="' + c.deep +
            '" opacity="0.55" transform="rotate(-28 ' + lx + " " + ly.toFixed(1) + ')"/>';
        }
      }
      out += '<circle cx="212" cy="62" r="8" fill="none" stroke="' + c.ink + '" stroke-width="1.2" opacity="0.7"/>';
    } else {
      out += '<g fill="' + c.ink + '" opacity="0.88">';
      out += '<path d="M138 66 L190 66 L202 80 L126 80 Z"/>';
      out += '<path d="M122 86 L206 86 L222 102 L106 102 Z" opacity="0.8"/>';
      out += '</g>';
      out += '<g stroke="' + c.deep + '" stroke-width="2.4">';
      out += '<line x1="128" y1="104" x2="128" y2="134"/><line x1="148" y1="104" x2="148" y2="134"/>';
      out += '<line x1="180" y1="104" x2="180" y2="134"/><line x1="200" y1="104" x2="200" y2="134"/>';
      out += '</g>';
      out += '<rect x="152" y="108" width="24" height="26" fill="' + c.deep + '" opacity="0.8"/>';
      out += '<line x1="104" y1="136" x2="224" y2="136" stroke="' + c.deep + '" stroke-width="1.6"/>';
    }
    return out;
  }
  function rpBillSVG(denom){
    var c = RP_BILLS[denom], rnd = seeded(Number(denom) / 100 + 41), id = "r" + denom;
    var label = Number(denom).toLocaleString("id-ID");
    var fibers = "", i;
    for (i = 0; i < 34; i++){
      var fx = 10 + rnd() * 300, fy = 8 + rnd() * 144, fa = rnd() * 6.28, fl = 3 + rnd() * 4;
      fibers += '<line x1="' + fx.toFixed(1) + '" y1="' + fy.toFixed(1) + '" x2="' + (fx + fl * Math.cos(fa)).toFixed(1) +
        '" y2="' + (fy + fl * Math.sin(fa)).toFixed(1) + '" stroke="' + (i % 2 ? "#c0453e" : "#3e6fc0") + '" stroke-width="0.7" opacity="0.5"/>';
    }
    var grain = "";
    for (i = 0; i < 90; i++)
      grain += '<circle cx="' + (6 + rnd() * 308).toFixed(1) + '" cy="' + (6 + rnd() * 148).toFixed(1) +
        '" r="' + (0.5 + rnd() * 0.9).toFixed(1) + '" fill="' + (i % 2 ? c.deep : "#ffffff") + '" opacity="0.10"/>';
    var micro = "";
    for (i = 0; i < 3; i++)
      micro += '<text x="14" y="' + (56 + i * 34) + '" font-size="4.4" letter-spacing="1.6" fill="' + c.ink + '" opacity="0.42" font-family="monospace">' +
        ("AURAFI " + label + " ").repeat(3) + "</text>";
    var thread = '<rect x="234" y="0" width="13" height="160" fill="url(#' + id + 't)" opacity="0.9"/>' +
      '<line x1="234" y1="0" x2="234" y2="160" stroke="' + c.deep + '" stroke-width="0.8" stroke-dasharray="3 3" opacity="0.6"/>' +
      '<line x1="247" y1="0" x2="247" y2="160" stroke="' + c.deep + '" stroke-width="0.8" stroke-dasharray="3 3" opacity="0.6"/>' +
      '<text x="0" y="0" font-size="6.4" letter-spacing="2.2" fill="#ffffff" opacity="0.85" font-family="monospace" font-weight="700" transform="translate(244.5 158) rotate(-90)">' +
      "BANK INDONESIA • ".repeat(3) + "</text>";
    var denomBig =
      '<text x="16.3" y="126.3" font-size="30" font-weight="800" fill="#ffffff" opacity="0.55" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="17.7" y="127.7" font-size="30" font-weight="800" fill="' + c.deep + '" opacity="0.5" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="17" y="127" font-size="30" font-weight="800" fill="' + c.deep + '" font-family="Georgia,serif">' + label + "</text>";
    return '<svg viewBox="0 0 320 160" preserveAspectRatio="none" aria-hidden="true">' +
      "<defs>" +
      '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c.paper1 + '"/><stop offset="1" stop-color="' + c.paper2 + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'w1" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + c.wash1 + '" stop-opacity="0.9"/><stop offset="1" stop-color="' + c.wash1 + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + id + 'w2" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="' + c.wash2 + '" stop-opacity="0.9"/><stop offset="1" stop-color="' + c.wash2 + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + id + 't" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d99a4"/><stop offset="0.5" stop-color="#e8eef2"/><stop offset="1" stop-color="' + c.ink + '"/></linearGradient>' +
      "</defs>" +
      '<path d="' + wobblyRect(320, 160, rnd) + '" fill="url(#' + id + 'p)"/>' +
      '<ellipse cx="70" cy="30" rx="140" ry="70" fill="url(#' + id + 'w1)"/>' +
      '<ellipse cx="262" cy="128" rx="130" ry="74" fill="url(#' + id + 'w2)"/>' +
      '<ellipse cx="170" cy="150" rx="150" ry="60" fill="url(#' + id + 'w1)" opacity="0.65"/>' +
      kawung(252, 18, 3, 4, 11, c.ink) + kawung(16, 96, 3, 3, 11, c.ink) +
      rosette(58, 66, 36, 9, 5, c.ink) + rosette(196, 40, 26, 8, 4, c.ink) +
      micro + grain + fibers +
      '<ellipse cx="284" cy="102" rx="22" ry="32" fill="#ffffff" opacity="0.36"/>' +
      '<ellipse cx="284" cy="102" rx="13" ry="22" fill="none" stroke="' + c.ink + '" stroke-width="0.8" opacity="0.3"/>' +
      rpMotif(c.motif, c) + thread +
      ropeBorder(7, 7, 306, 146, c.ink) +
      '<rect x="4.5" y="4.5" width="311" height="151" fill="none" stroke="' + c.deep + '" stroke-width="1.6" opacity="0.85"/>' +
      '<rect x="11" y="11" width="298" height="138" fill="none" stroke="' + c.ink + '" stroke-width="0.7" opacity="0.6"/>' +
      '<text x="15" y="25" font-size="14.5" font-weight="800" fill="' + c.deep + '" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="305" y="25" font-size="14.5" font-weight="800" fill="' + c.deep + '" text-anchor="end" font-family="Georgia,serif">' + label + "</text>" +
      '<text x="160" y="24" font-size="13" font-weight="700" letter-spacing="4" fill="' + c.deep + '" text-anchor="middle" font-family="Georgia,serif">BANK INDONESIA</text>' +
      '<text x="160" y="40" font-size="9.5" font-weight="700" letter-spacing="3" fill="' + c.ink + '" text-anchor="middle" font-family="Georgia,serif">' + c.words + "</text>" +
      denomBig +
      '<text x="19" y="142" font-size="8.5" letter-spacing="1.5" fill="' + c.deep + '" font-family="IBM Plex Mono,monospace" font-weight="600">' + c.serial + "</text>" +
      '<text x="300" y="144" font-size="11" font-weight="700" letter-spacing="1" fill="' + c.deep + '" text-anchor="end" font-family="Georgia,serif">RUPIAH</text>' +
      '<ellipse cx="262" cy="140" rx="12" ry="7.5" fill="' + c.ink + '" opacity="0.4"/>' +
      '<ellipse cx="258" cy="137.5" rx="6.5" ry="3.6" fill="#d9b96e" opacity="0.55"/>' +
      "</svg>";
  }
  /* koin rupiah: perak/alu relief bevel, nominal di tengah atas supaya
     terbaca saat menyembul dari celah zipper, tangkai padi generik */
  function rpCoinSVG(denom){
    var m = (denom === "1000" || denom === "500") ? METALS.silver : METALS.alu;
    var id = "rp" + denom, rnd = seeded(Number(denom) + 97);
    var scratches = "";
    for (var i = 0; i < 7; i++){
      var sx = 22 + rnd() * 56, sy = 18 + rnd() * 56;
      scratches += '<path d="M' + sx.toFixed(0) + " " + sy.toFixed(0) + " q" + (6 + rnd() * 12).toFixed(0) + " " +
        (rnd() * 6 - 3).toFixed(0) + " " + (14 + rnd() * 16).toFixed(0) + ' ' + (rnd() * 8 - 4).toFixed(0) +
        '" fill="none" stroke="#ffffff" stroke-width="0.55" opacity="0.28"/>';
    }
    var motif = relief(function(col){
      var sprigs = "";
      [-1, 1].forEach(function(side){
        for (var j = 0; j < 6; j++){
          var a = (140 - j * 17) * Math.PI / 180;
          var gx = 50 + side * 33 * Math.cos(a) * -1, gy = 56 - 30 * Math.sin(a);
          sprigs += '<ellipse cx="' + gx.toFixed(1) + '" cy="' + gy.toFixed(1) + '" rx="2.1" ry="4.4" fill="' + col +
            '" transform="rotate(' + (side * (38 - j * 9)) + " " + gx.toFixed(1) + " " + gy.toFixed(1) + ')"/>';
        }
      });
      return sprigs +
        '<text x="50" y="27" font-size="8.2" font-weight="700" letter-spacing="1.4" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">BANK INDONESIA</text>' +
        '<text x="50" y="59" font-size="' + (denom === "1000" ? 23 : 27) + '" font-weight="800" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">' +
          Number(denom).toLocaleString("id-ID") + "</text>" +
        '<text x="50" y="73" font-size="10.5" font-weight="700" letter-spacing="3.4" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">RUPIAH</text>' +
        '<text x="50" y="86" font-size="6.4" letter-spacing="2" text-anchor="middle" fill="' + col + '" font-family="Georgia,serif">• AURAFI •</text>';
    }, m);
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><defs>' +
      '<radialGradient id="' + id + 'm" cx="0.36" cy="0.3" r="0.85"><stop offset="0" stop-color="' + m.hi + '"/><stop offset="0.55" stop-color="' + m.mid + '"/><stop offset="1" stop-color="' + m.lo + '"/></radialGradient>' +
      '<radialGradient id="' + id + 'f" cx="0.5" cy="0.46" r="0.55"><stop offset="0.72" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="' + m.deep + '" stop-opacity="0.34"/></radialGradient>' +
      "</defs>" +
      '<circle cx="50" cy="50" r="48.5" fill="url(#' + id + 'm)"/>' +
      reeds(48.5, 76, 0, m.deep) +
      '<circle cx="50" cy="50" r="44.5" fill="none" stroke="' + m.hi + '" stroke-width="1.6" opacity="0.8"/>' +
      '<circle cx="50" cy="51.2" r="44.5" fill="none" stroke="' + m.deep + '" stroke-width="1.2" opacity="0.45"/>' +
      '<circle cx="50" cy="50" r="43" fill="url(#' + id + 'f)"/>' +
      (denom === "1000"
        ? '<circle cx="50" cy="50" r="35" fill="none" stroke="' + m.deep + '" stroke-width="1.3" opacity="0.5"/>' +
          '<circle cx="50" cy="48.9" r="35" fill="none" stroke="#ffffff" stroke-width="0.9" opacity="0.5"/>'
        : "") +
      motif + scratches +
      '<ellipse cx="36" cy="26" rx="26" ry="13" fill="#ffffff" opacity="0.16" transform="rotate(-24 36 26)"/>' +
      '<ellipse cx="68" cy="80" rx="24" ry="12" fill="#000000" opacity="0.14" transform="rotate(-24 68 80)"/>' +
      "</svg>";
  }
  /* ganti tekstur uang/koin saat mata uang berganti: tekstur lama tetap
     tampil sampai yang baru selesai di-prerender, lalu ditukar sekali —
     tidak ada kedip kosong, seret tetap hanya transform */
  function swapRaster(el, svg, maxScale, done){
    var w = el.clientWidth, h = el.clientHeight;
    function finish(node){
      var old = el.querySelector("canvas, svg");
      if (old) el.replaceChild(node, old);
      else el.insertBefore(node, el.firstChild);
      if (done) done();
    }
    if (!w || !h || !window.Blob || !window.URL || !URL.createObjectURL){
      var holder = document.createElement("div"); holder.innerHTML = svg;
      finish(holder.firstChild); return;
    }
    var scale = Math.min(maxScale, Math.max(1.5, window.devicePixelRatio || 1));
    var sized = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      Math.round(w * scale) + '" height="' + Math.round(h * scale) + '" ');
    var url = URL.createObjectURL(new Blob([sized], { type:"image/svg+xml;charset=utf-8" }));
    var img = new Image();
    img.onload = function(){
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
      canvas.setAttribute("aria-hidden", "true");
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      finish(canvas);
    };
    img.onerror = function(){
      URL.revokeObjectURL(url);
      var holder = document.createElement("div"); holder.innerHTML = svg;
      finish(holder.firstChild);
    };
    img.src = url;
  }
  var billElsCash = Array.prototype.slice.call(root.querySelectorAll(".billwrap"));
  var coinElsCash = Array.prototype.slice.call(root.querySelectorAll(".card.hidup .coin"));
  function paintCash(done){
    var rp = CASH_CUR === "rupiah", left = 0;
    function step(){ if (--left <= 0 && done) done(); }
    var bills = rp ? ["100000", "50000", "20000", "10000"] : ["10000", "5000", "1000", null];
    billElsCash.forEach(function(el, i){
      if (!bills[i]) return;
      left++;
      swapRaster(el, rp ? rpBillSVG(bills[i]) : billSVG(bills[i]), 2, step);
    });
    /* urutan elemen koin di DOM: c500, c10, c100, c50 (tempat yennya) */
    var coins = rp ? ["1000", "200", "500", "100"] : ["500", "10", "100", "50"];
    coinElsCash.forEach(function(el, i){
      left++;
      swapRaster(el, rp ? rpCoinSVG(coins[i]) : coinSVG(coins[i]), 2.5, step);
    });
    if (!left && done) done();
  }


  /* ---------- kulit dompet & kantong: dilukis sekali ke canvas ----------
     Dompet sebagai benda berkonstruksi: punggung lipatan berkerut bercabang,
     panel menggembung mengikuti isi, bibir kompartemen berlapis, kantong
     koin ber-gusset, flap berketebalan + snap kuningan, jahitan saddle
     miring di alur, tepi burnish membulat, pori full-grain tak berulang,
     patina di tepi/zona pegangan, sudut aus lebih terang. Semua statis
     ter-bake setajam DPR (maks 2x: di atas itu tekstur
     raksasa di-blend ulang tiap frame dan seret terasa lag di HP menengah); saat seret hanya transform/opacity. */
  /* palet kulit per tema aksen: memilih Tembaga/Sage/Frost mengganti
     keluarga warna seluruh kulit — muka Dompet Hidup, kantong Kantong,
     jahitan saddle, pita zipper, dan tekstur hiasan terpasang — tanpa
     memilih ulang hiasannya. Tembaga = oxblood/cokelat hangat asal;
     Sage = hijau sage kusam, jahitan krem pucat; Frost = biru-abu
     slate dingin, jahitan perak pucat. Logam (zipper kuningan, koin,
     kancing besi hitam, gantelan) tetap bahan aslinya di semua tema. */
  var THEMES = {
    tembaga: {
      wallet: { hi:"#623e45", mid:"#472a32", lo:"#2c171e", deep:"#1e1015",
        edge:"#201118", edgeHi:"rgba(196,138,142,", stitch:"#dcbf97",
        poreD:"rgba(24,10,13,", poreL:"rgba(255,216,192,",
        lining:"#241419", liningHi:"#38222a", shine:"255,246,226",
        tape:["#33261c","#241a13","#1a120d"], slit:["#060303","#170d10","#2a181d"] },
      pocket: { hi:"#744b2c", mid:"#53351b", lo:"#33200e", deep:"#241505",
        edge:"#261605", edgeHi:"rgba(214,164,110,", stitch:"#e0c491",
        poreD:"rgba(30,16,4,", poreL:"rgba(255,224,182,",
        lining:"#2c1a0a", liningHi:"#453015", shine:"255,246,226" },
      deco: { tint:null, hi:"255,228,204", dark:"20,9,12", stitch:"232,201,168",
        thread:"224,170,110", shade:"52,30,38", reflOx:"150,84,70", reflBr:"150,98,54" }
    },
    sage: {
      wallet: { hi:"#5a6a4c", mid:"#42503a", lo:"#28331f", deep:"#1a2113",
        edge:"#1c2415", edgeHi:"rgba(190,205,165,", stitch:"#e6e4c8",
        poreD:"rgba(16,22,10,", poreL:"rgba(226,235,200,",
        lining:"#222b1a", liningHi:"#33402a", shine:"240,246,224",
        tape:["#2e3a24","#212b18","#161f10"], slit:["#050805","#10160c","#1c2614"] },
      pocket: { hi:"#6b7a52", mid:"#4c5a3a", lo:"#2f3a22", deep:"#202a14",
        edge:"#232d16", edgeHi:"rgba(205,220,175,", stitch:"#e9e7cb",
        poreD:"rgba(20,28,12,", poreL:"rgba(232,240,205,",
        lining:"#2a361e", liningHi:"#3d4d2c", shine:"240,246,224" },
      deco: { tint:{ base:92, spread:0.45, sat:0.74, lit:0 }, hi:"238,245,220",
        dark:"12,18,8", stitch:"230,228,200", thread:"186,205,164",
        shade:"44,54,38", reflOx:"130,150,105", reflBr:"142,162,112" }
    },
    frost: {
      wallet: { hi:"#4e6274", mid:"#394c5c", lo:"#232f3a", deep:"#16202a",
        edge:"#18242f", edgeHi:"rgba(170,200,220,", stitch:"#dfe9f0",
        poreD:"rgba(10,18,26,", poreL:"rgba(210,230,245,",
        lining:"#1e2c38", liningHi:"#2e4252", shine:"232,244,252",
        tape:["#2c3e4c","#1f2e3a","#15222c"], slit:["#04070a","#0d1620","#182836"] },
      pocket: { hi:"#5d7284", mid:"#435768", lo:"#2a3947", deep:"#1c2833",
        edge:"#1f2d3a", edgeHi:"rgba(185,212,230,", stitch:"#e4eef5",
        poreD:"rgba(12,22,32,", poreL:"rgba(218,236,248,",
        lining:"#263746", liningHi:"#385064", shine:"232,244,252" },
      deco: { tint:{ base:208, spread:0.4, sat:0.64, lit:0.015 }, hi:"226,240,250",
        dark:"8,14,20", stitch:"223,233,240", thread:"176,206,226",
        shade:"36,50,62", reflOx:"110,145,170", reflBr:"122,156,182" }
    }
  };
  var THEME = "tembaga";
  var OX = THEMES.tembaga.wallet, BR = THEMES.tembaga.pocket, DECO = THEMES.tembaga.deco;
  /* tekstur hiasan dilukis dari nada oxblood asal lalu dipetakan ke
     keluarga tema aktif: rona digeser mengelilingi rona dasar tema
     (variasi antar-nada dipertahankan, dipadatkan), kejenuhan
     dilembutkan — sisik/butiran/anyaman tetap terbaca sebagai bahan
     yang sama, hanya kulitnya berganti warna. Tembaga tidak diubah. */
  var tintCache = {};
  function T(hex){
    var t = DECO.tint;
    if (!t) return hex;
    var key = THEME + hex;
    if (tintCache[key]) return tintCache[key];
    var r = parseInt(hex.slice(1, 3), 16) / 255,
        g = parseInt(hex.slice(3, 5), 16) / 255,
        b = parseInt(hex.slice(5, 7), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    var d = mx - mn, h = 0, sat = 0;
    if (d > 0){
      sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (mx === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    if (sat < 0.04) return (tintCache[key] = hex); /* netral tetap netral */
    var dh = ((h - 355 + 540) % 360) - 180;
    h = ((t.base + dh * t.spread) % 360 + 360) % 360;
    sat *= t.sat;
    l = Math.max(0, Math.min(1, l + t.lit));
    var c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l - c / 2;
    var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
            : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    var out = "rgb(" + rgb.map(function(v){ return Math.round((v + m) * 255); }).join(",") + ")";
    return (tintCache[key] = out);
  }

  function shapePath(ctx, x, y, w, h, r){
    /* r = [TL,TR,BR,BL] — sudut sengaja tak simetris kaku */
    ctx.beginPath();
    ctx.moveTo(x + r[0], y);
    ctx.lineTo(x + w - r[1], y); ctx.arcTo(x + w, y, x + w, y + r[1], r[1]);
    ctx.lineTo(x + w, y + h - r[2]); ctx.arcTo(x + w, y + h, x + w - r[2], y + h, r[2]);
    ctx.lineTo(x + r[3], y + h); ctx.arcTo(x, y + h, x, y + h - r[3], r[3]);
    ctx.lineTo(x, y + r[0]); ctx.arcTo(x, y, x + r[0], y, r[0]);
    ctx.closePath();
  }
  function rrPts(x, y, w, h, r, step){
    /* titik-titik keliling persegi membulat untuk jalur jahitan */
    var pts = [], corners = [
      [x + w - r[1], y + r[1], r[1], -Math.PI / 2], [x + w - r[2], y + h - r[2], r[2], 0],
      [x + r[3], y + h - r[3], r[3], Math.PI / 2], [x + r[0], y + r[0], r[0], Math.PI] ];
    var starts = [[x + r[0], y], [x + w, y + r[1]], [x + w - r[2], y + h], [x, y + h - r[3]]];
    var ends = [[x + w - r[1], y], [x + w, y + h - r[2]], [x + r[3], y + h], [x, y + r[0]]];
    for (var s = 0; s < 4; s++){
      var a = starts[s], b = ends[s], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (var d = 0; d < len; d += step) pts.push([a[0] + (b[0] - a[0]) * d / len, a[1] + (b[1] - a[1]) * d / len]);
      var c = corners[s], arc = Math.PI / 2 * c[2];
      for (d = step; d < arc; d += step){
        var t = c[3] + d / c[2];
        pts.push([c[0] + c[2] * Math.cos(t), c[1] + c[2] * Math.sin(t)]);
      }
    }
    return pts;
  }
  function linePts(x1, y1, x2, y2, sag, step){
    var pts = [], len = Math.hypot(x2 - x1, y2 - y1);
    for (var d = 0; d <= len; d += step){
      var t = d / len;
      pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag]);
    }
    return pts;
  }
  function saddle(ctx, pts, closed, pal, rnd){
    /* jahitan saddle: alur cekung + tusukan miring benang linen berlapis lilin */
    var i, total = 0, segs = [];
    var n = closed ? pts.length : pts.length - 1;
    for (i = 0; i < n; i++){
      var a = pts[i], b = pts[(i + 1) % pts.length];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a:a, b:b, len:len, at:total }); total += len;
    }
    ctx.beginPath();
    pts.forEach(function(p, j){ j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); });
    if (closed) ctx.closePath();
    ctx.strokeStyle = "rgba(0,0,0,.38)"; ctx.lineWidth = 2.1; ctx.stroke();
    ctx.strokeStyle = pal.edgeHi + ".08)"; ctx.lineWidth = 3.6; ctx.stroke();
    var spacing = 8.6, slant = 0.46, half = 2.65;
    var shadow = [], thread = [], shine = [];
    for (var d = spacing * 0.5; d < total; d += spacing){
      var seg = segs[0];
      for (i = 0; i < segs.length; i++) if (segs[i].at <= d) seg = segs[i];
      var t = seg.len ? (d - seg.at) / seg.len : 0;
      var cx = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
      var cy = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
      var ang = Math.atan2(seg.b[1] - seg.a[1], seg.b[0] - seg.a[0]) + slant + (rnd() - 0.5) * 0.07;
      var dx = Math.cos(ang) * half, dy = Math.sin(ang) * half;
      shadow.push([cx - dx, cy - dy + 1.1, cx + dx, cy + dy + 1.1]);
      thread.push([cx - dx, cy - dy, cx + dx, cy + dy, 0.72 + rnd() * 0.2]);
      shine.push([cx - dx * 0.7, cy - dy * 0.7 - 0.55, cx + dx * 0.7, cy + dy * 0.7 - 0.55]);
    }
    ctx.lineCap = "round";
    ctx.beginPath();
    shadow.forEach(function(l){ ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); });
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 1.9; ctx.stroke();
    thread.forEach(function(l){
      ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]);
      ctx.strokeStyle = pal.stitch; ctx.globalAlpha = l[4]; ctx.lineWidth = 1.55; ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.beginPath();
    shine.forEach(function(l){ ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); });
    ctx.strokeStyle = "rgba(" + pal.shine + ",.42)"; ctx.lineWidth = 0.65; ctx.stroke();
  }
  function barTack(ctx, x, y, ang, pal, rnd){
    /* penguat titik stres: deret tusukan rapat melintang */
    for (var i = 0; i < 5; i++){
      var ox = Math.cos(ang) * (i - 2) * 2.6, oy = Math.sin(ang) * (i - 2) * 2.6;
      var px = Math.cos(ang + Math.PI / 2 + 0.4) * 2.8, py = Math.sin(ang + Math.PI / 2 + 0.4) * 2.8;
      ctx.beginPath(); ctx.moveTo(x + ox - px, y + oy - py + 1); ctx.lineTo(x + ox + px, y + oy + py + 1);
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + ox - px, y + oy - py); ctx.lineTo(x + ox + px, y + oy + py);
      ctx.strokeStyle = pal.stitch; ctx.globalAlpha = 0.78 + rnd() * 0.16; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function leatherBase(ctx, w, h, pal, seed, bulgeX, bulgeY){
    var rnd = seeded(seed), i;
    var g = ctx.createLinearGradient(0, 0, w * 0.35, h);
    g.addColorStop(0, pal.hi); g.addColorStop(0.45, pal.mid); g.addColorStop(1, pal.lo);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    /* variasi tonal halus: bercak besar tak beraturan */
    for (i = 0; i < 30; i++){
      var bx = rnd() * w, by = rnd() * h, br = 34 + rnd() * 110;
      var bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      var dark = rnd() > 0.42;
      bg.addColorStop(0, dark ? "rgba(0,0,0,.13)" : pal.edgeHi + ".10)");
      bg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bg; ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    /* panel menggembung mengikuti isi: terang di punuk, gelap ke tepi */
    var cg = ctx.createRadialGradient(w * bulgeX, h * bulgeY, 8, w * bulgeX, h * bulgeY, Math.max(w, h) * 0.78);
    cg.addColorStop(0, pal.edgeHi + ".16)"); cg.addColorStop(0.55, "rgba(0,0,0,0)");
    cg.addColorStop(1, "rgba(0,0,0,.34)");
    ctx.fillStyle = cg; ctx.fillRect(0, 0, w, h);
    /* sheen matte zona pegangan: pita cahaya sangat lembut, bukan kilau kartu */
    var sg = ctx.createLinearGradient(w * 0.08, 0, w * 0.62, h);
    sg.addColorStop(0, "rgba(" + pal.shine + ",0)"); sg.addColorStop(0.5, "rgba(" + pal.shine + ",.075)");
    sg.addColorStop(1, "rgba(" + pal.shine + ",0)");
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
    /* pori full-grain: ribuan titik tak pernah berulang identik */
    var count = Math.min(9000, Math.round(w * h / 26));
    var buckets = [[], [], [], []];
    for (i = 0; i < count; i++){
      var px = rnd() * w, py = rnd() * h, pw = 0.6 + rnd() * 1.7, ph = 0.5 + rnd() * 0.9;
      buckets[rnd() > 0.78 ? 3 : (rnd() * 3) | 0].push([px, py, pw, ph]);
    }
    var fills = [pal.poreD + ".10)", pal.poreD + ".17)", pal.poreD + ".26)", pal.poreL + ".10)"];
    buckets.forEach(function(list, bi){
      ctx.fillStyle = fills[bi]; ctx.beginPath();
      list.forEach(function(p){ ctx.rect(p[0], p[1], p[2], p[3]); });
      ctx.fill();
    });
    /* retak halus & bekas pakai pendek */
    ctx.lineCap = "round";
    for (i = 0; i < 70; i++){
      var cx = rnd() * w, cy = rnd() * h, ca = rnd() * 6.28, cl = 4 + rnd() * 15;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + Math.cos(ca) * cl * 0.5, cy + Math.sin(ca) * cl * 0.5 + (rnd() - 0.5) * 3,
                           cx + Math.cos(ca) * cl, cy + Math.sin(ca) * cl);
      ctx.strokeStyle = rnd() > 0.3 ? "rgba(0,0,0,.07)" : pal.edgeHi + ".09)";
      ctx.lineWidth = 0.7; ctx.stroke();
    }
    return rnd;
  }
  function patinaEdges(ctx, w, h, pal, r){
    /* tepi & zona pegangan lebih gelap; sudut aus lebih terang */
    for (var i = 0; i < 5; i++){
      shapePath(ctx, i * 2.2, i * 2.2, w - i * 4.4, h - i * 4.4,
                [Math.max(2, r[0] - i * 2), Math.max(2, r[1] - i * 2),
                 Math.max(2, r[2] - i * 2), Math.max(2, r[3] - i * 2)]);
      ctx.strokeStyle = "rgba(0,0,0," + (0.20 - i * 0.035) + ")"; ctx.lineWidth = 4.6; ctx.stroke();
    }
    [[6, h - 6], [w - 6, h - 6], [w - 6, 6]].forEach(function(c){
      var g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 30);
      g.addColorStop(0, pal.edgeHi + ".20)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(c[0] - 30, c[1] - 30, 60, 60);
    });
  }
  function edgeRim(ctx, w, h, pal, r){
    /* edge paint/burnish membulat: garis tepi beda warna + highlight radius */
    shapePath(ctx, 1.1, 1.1, w - 2.2, h - 2.2, r);
    ctx.strokeStyle = pal.edge; ctx.lineWidth = 2.6; ctx.stroke();
    shapePath(ctx, 2.6, 2.6, w - 5.2, h - 5.2,
              [Math.max(2, r[0] - 2), Math.max(2, r[1] - 2), Math.max(2, r[2] - 2), Math.max(2, r[3] - 2)]);
    ctx.strokeStyle = pal.edgeHi + ".34)"; ctx.lineWidth = 1.1; ctx.stroke();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(" + pal.shine + ",.20)"); g.addColorStop(0.25, "rgba(" + pal.shine + ",0)");
    g.addColorStop(0.8, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.30)");
    shapePath(ctx, 1.1, 1.1, w - 2.2, h - 2.2, r);
    ctx.strokeStyle = g; ctx.lineWidth = 2.6; ctx.stroke();
  }
  function spineCreases(ctx, y0, y1, pal, rnd){
    /* punggung lipatan: bayangan palung + kerut bercabang tak beraturan */
    var g = ctx.createLinearGradient(0, 0, 34, 0);
    g.addColorStop(0, "rgba(0,0,0,.52)"); g.addColorStop(0.55, "rgba(0,0,0,.20)");
    g.addColorStop(0.78, pal.edgeHi + ".13)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, y0, 34, y1 - y0);
    for (var i = 0; i < 16; i++){
      var sy = y0 + rnd() * (y1 - y0), len = 13 + rnd() * 30, drift = (rnd() - 0.5) * 26;
      ctx.beginPath(); ctx.moveTo(2, sy);
      ctx.bezierCurveTo(len * 0.35, sy + drift * 0.3, len * 0.7, sy + drift * 0.8, len, sy + drift);
      ctx.strokeStyle = "rgba(0,0,0,.30)"; ctx.lineWidth = 1.15; ctx.lineCap = "round"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, sy + 1.6);
      ctx.bezierCurveTo(len * 0.35, sy + drift * 0.3 + 1.6, len * 0.7, sy + drift * 0.8 + 1.6, len, sy + drift + 1.6);
      ctx.strokeStyle = pal.edgeHi + ".16)"; ctx.lineWidth = 0.9; ctx.stroke();
      if (rnd() > 0.45){ /* cabang kerut */
        var bx = len * (0.4 + rnd() * 0.3), by = sy + drift * 0.55;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + 7, by + (rnd() - 0.5) * 16, bx + 13 + rnd() * 9, by + (rnd() - 0.5) * 24);
        ctx.strokeStyle = "rgba(0,0,0,.22)"; ctx.lineWidth = 0.9; ctx.stroke();
      }
    }
  }
  function lipLayers(ctx, x, y, w, pal, flip){
    /* ketebalan bibir: strata lapisan kulit + edge paint + highlight */
    var rows = flip
      ? [[0, pal.edgeHi + ".38)", 1.3], [1.6, pal.edge, 2.2], [3.9, pal.mid, 2.0], [6.0, "rgba(0,0,0,.55)", 1.6]]
      : [[0, "rgba(0,0,0,.55)", 1.6], [1.7, pal.mid, 2.0], [3.8, pal.edge, 2.2], [6.1, pal.edgeHi + ".38)", 1.3]];
    rows.forEach(function(row){
      ctx.fillStyle = row[1]; ctx.fillRect(x, y + row[0], w, row[2]);
    });
  }
  function lining(ctx, x, y, w, h, pal, rnd){
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, pal.deep); g.addColorStop(0.5, pal.lining); g.addColorStop(1, pal.liningHi);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = "rgba(" + pal.shine + ",.045)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (var d = -h; d < w; d += 5){ ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); }
    ctx.stroke();
    ctx.restore();
    var sh = ctx.createLinearGradient(0, y, 0, y + 30);
    sh.addColorStop(0, "rgba(0,0,0,.78)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.fillRect(x, y, w, 30);
    var sl = ctx.createLinearGradient(x, 0, x + 26, 0);
    sl.addColorStop(0, "rgba(0,0,0,.6)"); sl.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sl; ctx.fillRect(x, y, 26, h);
    var sr = ctx.createLinearGradient(x + w, 0, x + w - 26, 0);
    sr.addColorStop(0, "rgba(0,0,0,.6)"); sr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sr; ctx.fillRect(x + w - 26, y, 26, h);
  }
  function makeCanvas(el, painter, maxScale){
    var w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return null;
    var scale = Math.min(maxScale || 2, Math.max(1.5, window.devicePixelRatio || 1));
    var canvas = document.createElement("canvas");
    canvas.className = "leather-canvas"; canvas.setAttribute("aria-hidden", "true");
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    var ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    painter(ctx, w, h);
    var old = el.querySelector(".leather-canvas");
    if (old) el.replaceChild(canvas, old); else el.insertBefore(canvas, el.firstChild);
    return { w:w, h:h };
  }

  var R_WALLET = [18, 15, 20, 16];
  function paintWalletBase(ctx, w, h){
    /* muka kulit satu bidang: grain, punggung lipatan, patina, tepi
       burnish. Lembaran menyembul dari tepi atas; saku koinnya zipper
       setengah terbuka yang dilukis terpisah di tengah muka. */
    var rnd = seeded(4101);
    ctx.save(); shapePath(ctx, 0, 0, w, h, R_WALLET); ctx.clip();
    leatherBase(ctx, w, h, OX, 4102, 0.42, 0.4);
    spineCreases(ctx, 0, h, OX, rnd);
    /* bayangan bibir atas tempat lembaran terselip: tipis, bukan lubang */
    var sh = ctx.createLinearGradient(0, 0, 0, 30);
    sh.addColorStop(0, "rgba(0,0,0,.30)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.fillRect(0, 0, w, 30);
    patinaEdges(ctx, w, h, OX, R_WALLET);
    ctx.restore();
    edgeRim(ctx, w, h, OX, R_WALLET);
  }
  function paintWalletStitch(ctx, w, h){
    /* jahitan saddle keliling di atas pola ukiran hiasan, seperti aslinya */
    var rnd = seeded(4151);
    saddle(ctx, rrPts(9, 9, w - 18, h - 18, [12, 10, 14, 11], 4), true, OX, rnd);
  }
  /* ---------- zipper saku koin setengah terbuka ----------
     Jalur melintang di tengah muka (garis tengah 57,5% tinggi dompet,
     sama dengan posisi koin di CSS). Slider berhenti di 62,5% jalur:
     kiri terbuka (gigi terpisah, celah lining sempit, koin menyembul),
     kanan tertutup (gigi saling mengunci). Dilukis dua lapis canvas
     pita maks 2x: belakang koin (pita atas, gigi atas, lining, jahitan
     pengapit, bayangan kontak) dan depan koin (pita+gigi bawah menahan
     pangkal koin, slider, tarikan). Logam kuningan-tembaga sewarna
     aksen, bukan emas kuning. Semua statis ter-bake; gerak hanya
     transform/opacity kartu. */
  var ZIP_COINS = [ /* fraksi x & jari-jari, sama dengan CSS .coin */
    { fx:0.145, fr:0.0625 }, { fx:0.255, fr:0.0725 },
    { fx:0.36, fr:0.0675 }, { fx:0.46, fr:0.0775 } ];
  function zipGeom(w, h){ return { x0:22, x1:w - 22, yz:h / 2, sx:w * 0.625 }; }
  function zipGap(x, g){
    /* celah terbuka menyempit mendekati mulut slider */
    var t = Math.max(0, Math.min(1, (g.sx - x) / 36));
    return 1 + 6 * (1 - (1 - t) * (1 - t));
  }
  function zipEdgeY(x, g, upper){
    if (x >= g.sx) return g.yz + (upper ? -1 : 1);
    var gap = zipGap(x, g);
    return g.yz + (upper ? -gap : gap * 0.62);
  }
  function zipTapePath(g, upper, fromX, toX){
    var p = new Path2D(), outer = g.yz + (upper ? -17 : 17), x;
    p.moveTo(fromX, outer);
    p.lineTo(toX, outer);
    for (x = toX; x >= fromX; x -= 6) p.lineTo(x, zipEdgeY(x, g, upper));
    p.lineTo(fromX, zipEdgeY(fromX, g, upper));
    p.closePath();
    return p;
  }
  function zipTape(ctx, g, upper, fromX, toX, rnd){
    var path = zipTapePath(g, upper, fromX, toX);
    var grad = ctx.createLinearGradient(0, g.yz - 17, 0, g.yz + 17);
    grad.addColorStop(0, OX.tape[0]); grad.addColorStop(0.5, OX.tape[1]);
    grad.addColorStop(1, OX.tape[2]);
    ctx.fillStyle = grad; ctx.fill(path);
    ctx.save(); ctx.clip(path);
    /* anyaman pita kain: garis tegak & mendatar sangat halus */
    ctx.lineWidth = 1;
    for (var x = fromX; x < toX; x += 3){
      ctx.strokeStyle = (Math.round(x / 3) % 2) ? "rgba(" + OX.shine + ",.045)" : "rgba(0,0,0,.16)";
      ctx.beginPath(); ctx.moveTo(x, g.yz - 17); ctx.lineTo(x, g.yz + 17); ctx.stroke();
    }
    for (var y = g.yz - 15; y < g.yz + 17; y += 3){
      ctx.strokeStyle = "rgba(0,0,0,.10)";
      ctx.beginPath(); ctx.moveTo(fromX, y); ctx.lineTo(toX, y); ctx.stroke();
    }
    /* bayangan ke arah celah & kilau tepi luar pita */
    var sh = ctx.createLinearGradient(0, upper ? g.yz - 10 : g.yz + 10, 0, g.yz);
    sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.5)");
    ctx.fillStyle = sh; ctx.fillRect(fromX, g.yz - 17, toX - fromX, 34);
    ctx.restore();
    /* garis tepi pita: gelap di sisi celah, highlight tipis di sisi luar */
    ctx.beginPath();
    for (var ex = fromX; ex <= toX; ex += 6){
      var ey = zipEdgeY(ex, g, upper);
      ex === fromX ? ctx.moveTo(ex, ey) : ctx.lineTo(ex, ey);
    }
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fromX, g.yz + (upper ? -16.4 : 16.4));
    ctx.lineTo(toX, g.yz + (upper ? -16.4 : 16.4));
    ctx.strokeStyle = "rgba(" + OX.shine + ",.14)"; ctx.lineWidth = 1; ctx.stroke();
  }
  function zipTooth(ctx, x, yTop, yBot, rnd){
    /* satu gigi logam: trapesium membulat, bevel terang di atas */
    var hw = 2.6, tw = 2.05, j = (rnd() - 0.5) * 0.35;
    var grad = ctx.createLinearGradient(x, yTop, x, yBot);
    grad.addColorStop(0, "#e6b47e"); grad.addColorStop(0.45, "#b57e46");
    grad.addColorStop(1, "#6e4525");
    ctx.beginPath();
    ctx.moveTo(x - hw, yTop + j);
    ctx.lineTo(x + hw, yTop + j);
    ctx.lineTo(x + tw, yBot + j);
    ctx.quadraticCurveTo(x, yBot + 1.1 + j, x - tw, yBot + j);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = "rgba(38,20,7,.6)"; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - hw + 0.7, yTop + 0.8 + j); ctx.lineTo(x + hw - 0.7, yTop + 0.8 + j);
    ctx.strokeStyle = "rgba(255,238,210,.75)"; ctx.lineWidth = 0.8; ctx.stroke();
  }
  function zipTeeth(ctx, g, upper, fromX, toX, offset, rnd){
    var spacing = 7.2;
    for (var x = fromX + offset; x <= toX; x += spacing){
      var edge = zipEdgeY(x, g, upper);
      if (upper) zipTooth(ctx, x, edge - 1.2, edge + 3.8, rnd);
      else zipTooth(ctx, x, edge - 3.8, edge + 1.2, rnd);
    }
  }
  function zipEndStop(ctx, x, g){
    var grad = ctx.createLinearGradient(x, g.yz - 7, x, g.yz + 7);
    grad.addColorStop(0, "#d9a468"); grad.addColorStop(0.5, "#a06a38");
    grad.addColorStop(1, "#5f3c1e");
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5;
    shapePath(ctx, x, g.yz - 6.5, 6, 13, [2, 2, 2, 2]);
    ctx.fillStyle = grad; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(38,20,7,.65)"; ctx.lineWidth = 0.7;
    shapePath(ctx, x, g.yz - 6.5, 6, 13, [2, 2, 2, 2]); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 1, g.yz - 2.5); ctx.lineTo(x + 5, g.yz - 2.5);
    ctx.moveTo(x + 1, g.yz + 2.5); ctx.lineTo(x + 5, g.yz + 2.5);
    ctx.strokeStyle = "rgba(38,20,7,.55)"; ctx.stroke();
  }
  function paintZipperBack(ctx, w, h){
    var g = zipGeom(w, h), rnd = seeded(4211), i;
    /* bayangan pita zipper di atas kulit/pola */
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 7; ctx.shadowOffsetY = 3;
    shapePath(ctx, g.x0 - 3, g.yz - 17, g.x1 - g.x0 + 6, 34, [7, 7, 7, 7]);
    ctx.fillStyle = OX.tape[1]; ctx.fill();
    ctx.restore();
    /* lining celah terbuka: sempit, gelap, berbingkai gigi — bukan bolong */
    var slit = new Path2D(), x;
    slit.moveTo(g.x0, zipEdgeY(g.x0, g, true));
    for (x = g.x0; x <= g.sx; x += 6) slit.lineTo(x, zipEdgeY(x, g, true));
    for (x = g.sx; x >= g.x0; x -= 6) slit.lineTo(x, zipEdgeY(x, g, false));
    slit.closePath();
    var lg = ctx.createLinearGradient(0, g.yz - 8, 0, g.yz + 8);
    lg.addColorStop(0, OX.slit[0]); lg.addColorStop(0.55, OX.slit[1]);
    lg.addColorStop(1, OX.slit[2]);
    ctx.fillStyle = lg; ctx.fill(slit);
    ctx.save(); ctx.clip(slit);
    /* lipatan lining + kilau samar koin lain di dalam saku */
    ctx.strokeStyle = "rgba(" + OX.shine + ",.05)"; ctx.lineWidth = 1;
    for (i = 0; i < 22; i++){
      var fx = g.x0 + rnd() * (g.sx - g.x0);
      ctx.beginPath(); ctx.moveTo(fx, g.yz - 8);
      ctx.quadraticCurveTo(fx + 3, g.yz, fx, g.yz + 8); ctx.stroke();
    }
    [[0.20, 15, "rgba(195,206,212,.20)"], [0.305, 17, "rgba(192,127,71,.18)"],
     [0.41, 16, "rgba(195,206,212,.16)"]].forEach(function(arc){
      ctx.beginPath();
      ctx.arc(w * arc[0], g.yz + 11, arc[1], Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = arc[2]; ctx.lineWidth = 3.2; ctx.stroke();
    });
    var ish = ctx.createLinearGradient(0, g.yz - 8, 0, g.yz + 2);
    ish.addColorStop(0, "rgba(0,0,0,.85)"); ish.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ish; ctx.fillRect(g.x0, g.yz - 8, g.sx - g.x0, 10);
    ctx.restore();
    /* pita atas penuh jalur; pita bawah hanya sisi tertutup di belakang
       (sisi terbuka digambar di lapisan depan, menahan pangkal koin) */
    zipTape(ctx, g, true, g.x0, g.x1, rnd);
    zipTape(ctx, g, false, g.sx - 2, g.x1, rnd);
    /* gigi: atas sepanjang jalur; bawah sisi tertutup saling mengunci */
    zipTeeth(ctx, g, false, g.sx + 2, g.x1 - 4, 3.6, rnd);
    zipTeeth(ctx, g, true, g.x0 + 3, g.x1 - 4, 0, rnd);
    zipEndStop(ctx, g.x0 - 1, g);
    zipEndStop(ctx, g.x1 - 5, g);
    /* jahitan saddle di alur mengapit pita zipper di kedua sisi */
    saddle(ctx, linePts(g.x0 - 4, g.yz - 24.5, g.x1 + 4, g.yz - 24.5, 1.1, 4), false, OX, rnd);
    saddle(ctx, linePts(g.x0 - 4, g.yz + 24.5, g.x1 + 4, g.yz + 24.5, 1.1, 4), false, OX, rnd);
    barTack(ctx, g.x0 - 5, g.yz - 24.5, 0, OX, rnd);
    barTack(ctx, g.x0 - 5, g.yz + 24.5, 0, OX, rnd);
    barTack(ctx, g.x1 + 5, g.yz - 24.5, 0, OX, rnd);
    barTack(ctx, g.x1 + 5, g.yz + 24.5, 0, OX, rnd);
    /* bayangan kontak koin di kulit di bawah celah + di pita atas */
    ZIP_COINS.forEach(function(c){
      var cx = w * c.fx, cr = w * c.fr;
      var eg = ctx.createRadialGradient(cx, g.yz + 27, 2, cx, g.yz + 27, cr * 1.05);
      eg.addColorStop(0, "rgba(0,0,0,.34)"); eg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save(); ctx.translate(cx, g.yz + 27); ctx.scale(1, 0.34);
      ctx.translate(-cx, -(g.yz + 27));
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(cx, g.yz + 27, cr * 1.05, 0, 6.29); ctx.fill();
      ctx.restore();
      var ug = ctx.createRadialGradient(cx, g.yz - 3, 2, cx, g.yz - 3, cr * 0.95);
      ug.addColorStop(0, "rgba(0,0,0,.26)"); ug.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save(); ctx.translate(cx, g.yz - 3); ctx.scale(1, 0.42);
      ctx.translate(-cx, -(g.yz - 3));
      ctx.fillStyle = ug;
      ctx.beginPath(); ctx.arc(cx, g.yz - 3, cr * 0.95, 0, 6.29); ctx.fill();
      ctx.restore();
    });
  }
  function paintZipperFront(ctx, w, h, slider){
    var g = zipGeom(w, h), rnd = seeded(4317);
    /* pita + gigi bawah sisi terbuka di DEPAN pangkal koin */
    zipTape(ctx, g, false, g.x0, g.sx + 5, rnd);
    zipTeeth(ctx, g, false, g.x0 + 3, g.sx - 4, 3.6, rnd);
    zipEndStop(ctx, g.x0 - 1, g);
    /* bayangan koin jatuh di pita bawah */
    ZIP_COINS.forEach(function(c){
      var cx = w * c.fx, cr = w * c.fr;
      var eg = ctx.createRadialGradient(cx, g.yz + 13, 2, cx, g.yz + 13, cr * 0.92);
      eg.addColorStop(0, "rgba(0,0,0,.38)"); eg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.save(); ctx.translate(cx, g.yz + 13); ctx.scale(1, 0.3);
      ctx.translate(-cx, -(g.yz + 13));
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(cx, g.yz + 13, cr * 0.92, 0, 6.29); ctx.fill();
      ctx.restore();
    });
    if (slider !== false) paintZipSlider(ctx, g.sx, g.yz);
  }
  /* slider + tarikan sebagai lukisan sendiri: di dompet utama ia layer
     terpisah yang translate ke kiri saat zipper menutup; di pratinjau
     editor ia tetap dilukis menyatu di posisi setengah terbuka */
  function paintZipSlider(ctx, cx, cy){
    /* tarikan menggantung miring dari slider, bayangan kontaknya */
    var ax = cx + 3, ay = cy + 6;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(0.40);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 2.5; ctx.shadowOffsetY = 3.5;
    shapePath(ctx, -6, 0, 12, 37, [5, 5, 6, 6]);
    var tg = ctx.createLinearGradient(-6, 0, 6, 0);
    tg.addColorStop(0, "#7c522c"); tg.addColorStop(0.38, "#d9a468");
    tg.addColorStop(0.62, "#b57e46"); tg.addColorStop(1, "#5f3c1e");
    ctx.fillStyle = tg; ctx.fill();
    ctx.restore();
    shapePath(ctx, -6, 0, 12, 37, [5, 5, 6, 6]);
    ctx.strokeStyle = "rgba(38,20,7,.7)"; ctx.lineWidth = 0.8; ctx.stroke();
    shapePath(ctx, -4.2, 1.8, 8.4, 33.4, [4, 4, 5, 5]);
    ctx.strokeStyle = "rgba(255,238,210,.4)"; ctx.lineWidth = 0.8; ctx.stroke();
    /* lubang tarikan + alur ukir */
    ctx.beginPath(); ctx.ellipse(0, 28, 3, 4.6, 0, 0, 6.29);
    ctx.fillStyle = "#170d08"; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 27.2, 3, 4.6, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.strokeStyle = "rgba(255,238,210,.65)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2.6, 8); ctx.lineTo(-2.6, 20);
    ctx.moveTo(2.6, 8); ctx.lineTo(2.6, 20);
    ctx.strokeStyle = "rgba(56,32,12,.55)"; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
    /* badan slider berbevel */
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 8.5);
    ctx.quadraticCurveTo(cx - 16.5, cy, cx - 15, cy + 8.5);
    ctx.lineTo(cx + 9, cy + 8);
    ctx.quadraticCurveTo(cx + 16, cy + 5, cx + 16, cy);
    ctx.quadraticCurveTo(cx + 16, cy - 5, cx + 9, cy - 8);
    ctx.closePath();
    var sg = ctx.createLinearGradient(cx, cy - 10, cx, cy + 10);
    sg.addColorStop(0, "#eec088"); sg.addColorStop(0.35, "#c68d52");
    sg.addColorStop(0.75, "#8a5a33"); sg.addColorStop(1, "#5f3c1e");
    ctx.fillStyle = sg; ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 8.5);
    ctx.quadraticCurveTo(cx - 16.5, cy, cx - 15, cy + 8.5);
    ctx.lineTo(cx + 9, cy + 8);
    ctx.quadraticCurveTo(cx + 16, cy + 5, cx + 16, cy);
    ctx.quadraticCurveTo(cx + 16, cy - 5, cx + 9, cy - 8);
    ctx.closePath();
    ctx.strokeStyle = "rgba(38,20,7,.75)"; ctx.lineWidth = 0.9; ctx.stroke();
    /* bevel atas + muka dalam slider */
    ctx.beginPath();
    ctx.moveTo(cx - 12.5, cy - 6);
    ctx.quadraticCurveTo(cx, cy - 8.6, cx + 11, cy - 4.6);
    ctx.strokeStyle = "rgba(255,242,218,.85)"; ctx.lineWidth = 1.5; ctx.stroke();
    shapePath(ctx, cx - 10.5, cy - 4.6, 19, 9.2, [4, 4, 4, 4]);
    var ig = ctx.createLinearGradient(cx, cy - 5, cx, cy + 5);
    ig.addColorStop(0, "#a06a38"); ig.addColorStop(1, "#6e4525");
    ctx.fillStyle = ig; ctx.fill();
    ctx.strokeStyle = "rgba(38,20,7,.55)"; ctx.lineWidth = 0.7; ctx.stroke();
    /* mulut slider: gigi masuk rapat dari kanan, keluar terpisah ke kiri */
    ctx.beginPath();
    ctx.moveTo(cx + 8.5, cy - 3.4); ctx.lineTo(cx + 15, cy - 1.6);
    ctx.moveTo(cx + 8.5, cy + 3.4); ctx.lineTo(cx + 15, cy + 1.6);
    ctx.moveTo(cx - 10.5, cy - 3.8); ctx.lineTo(cx - 15.5, cy - 5.6);
    ctx.moveTo(cx - 10.5, cy + 3.8); ctx.lineTo(cx - 15.5, cy + 3.2);
    ctx.strokeStyle = "rgba(30,16,5,.8)"; ctx.lineWidth = 1.6; ctx.stroke();
    /* jembatan cincin pengait tarikan */
    shapePath(ctx, cx - 1.5, cy - 2.2, 9, 6.4, [3, 3, 3, 3]);
    var bg = ctx.createLinearGradient(cx, cy - 3, cx, cy + 5);
    bg.addColorStop(0, "#e6b47e"); bg.addColorStop(1, "#7c522c");
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = "rgba(38,20,7,.7)"; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(ax, ay + 0.5, 4.4, 3.4, 0.4, 0, 6.29);
    ctx.strokeStyle = "#c68d52"; ctx.lineWidth = 2.1; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(ax - 0.7, ay - 0.4, 4.4, 3.4, 0.4, Math.PI * 1.05, Math.PI * 1.8);
    ctx.strokeStyle = "rgba(255,242,218,.8)"; ctx.lineWidth = 1; ctx.stroke();
  }
  /* zipper tertutup penuh: pita rapat, gigi saling mengunci sepanjang
     jalur. Dilukis sekali; saat menutup ia terungkap lewat clip dari
     posisi slider ke kanan, jadi celah yang baru dilewati slider
     terlihat tertutup tanpa melukis ulang. */
  function paintZipperClosed(ctx, w, h){
    var g = zipGeom(w, h), rnd = seeded(4373);
    g.sx = g.x0 + 12;
    zipTape(ctx, g, true, g.x0, g.x1, rnd);
    zipTape(ctx, g, false, g.x0, g.x1, rnd);
    zipTeeth(ctx, g, false, g.x0 + 3, g.x1 - 4, 3.6, rnd);
    zipTeeth(ctx, g, true, g.x0 + 3, g.x1 - 4, 0, rnd);
    zipEndStop(ctx, g.x0 - 1, g);
    zipEndStop(ctx, g.x1 - 5, g);
  }
  function paintZipSliderCanvas(ctx, w, h){ paintZipSlider(ctx, w / 2, h / 2); }
  function paintPocket(ctx, w, h){
    var rnd = seeded(4601), r = [26, 24, 30, 28];
    ctx.save(); shapePath(ctx, 0, 0, w, h, r); ctx.clip();
    leatherBase(ctx, w, h, BR, 4602, 0.5, 0.46);
    /* mulut kantong: bibir berlapis + bayangan dalam di bawahnya */
    lipLayers(ctx, 0, 0, w, BR, true);
    var sh = ctx.createLinearGradient(0, 7, 0, 44);
    sh.addColorStop(0, "rgba(0,0,0,.62)"); sh.addColorStop(0.45, "rgba(0,0,0,.26)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.fillRect(0, 7, w, 37);
    /* kerut tarik di sudut mulut kantong */
    [[4, 1], [w - 4, -1]].forEach(function(side){
      for (var i = 0; i < 5; i++){
        var sy = 8 + rnd() * 20, len = 12 + rnd() * 22;
        ctx.beginPath(); ctx.moveTo(side[0], sy);
        ctx.quadraticCurveTo(side[0] + side[1] * len * 0.5, sy + 8 + rnd() * 14,
                             side[0] + side[1] * len, sy + 20 + rnd() * 30);
        ctx.strokeStyle = "rgba(0,0,0,.17)"; ctx.lineWidth = 1; ctx.lineCap = "round"; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(side[0], sy + 1.7);
        ctx.quadraticCurveTo(side[0] + side[1] * len * 0.5, sy + 9.7 + rnd() * 10,
                             side[0] + side[1] * len, sy + 21.7 + rnd() * 26);
        ctx.strokeStyle = BR.edgeHi + ".10)"; ctx.lineWidth = 0.85; ctx.stroke();
      }
    });
    patinaEdges(ctx, w, h, BR, r);
    ctx.restore();
    edgeRim(ctx, w, h, BR, r);
    saddle(ctx, rrPts(11, 11, w - 22, h - 22, [17, 15, 21, 19], 4), true, BR, rnd);
    /* sambungan panel melintang: alur + jahitan saddle sedikit melengkung */
    saddle(ctx, linePts(13, 66, w - 13, 66, 3, 4), false, BR, rnd);
    barTack(ctx, 14, 66, 0, BR, rnd);
    barTack(ctx, w - 14, 66, 0, BR, rnd);
  }
  var leatherTargets = [
    [root.querySelector(".wallet-inner"), paintWalletBase],
    [root.querySelector(".wallet-stitch"), paintWalletStitch],
    [root.querySelector(".card.hidup .zip-back"), paintZipperBack],
    [root.querySelector(".card.hidup .zip-front"),
     function(ctx, w, h){ paintZipperFront(ctx, w, h, false); }],
    [root.querySelector(".card.hidup .zip-closed"), paintZipperClosed],
    [root.querySelector(".card.hidup .zip-slider"), paintZipSliderCanvas],
    /* kantong kulit hanya bergerak di mode Kantong dan permukaannya
       lembut: teksturnya dibatasi 1,5x (pikselnya -44% dari 2x) */
    [$id("pocket"), paintPocket, 1.5]
  ];
  var leatherSizes = [];
  function paintLeather(){
    leatherSizes = leatherTargets.map(function(t){ return makeCanvas(t[0], t[1], t[2]); });
  }
  paintLeather();
  var leatherResizeTimer = null;
  window.addEventListener("resize", function(){
    if (seq !== buildSeq || !root.isConnected) return;
    clearTimeout(leatherResizeTimer);
    leatherResizeTimer = setTimeout(function(){
      var changed = leatherTargets.some(function(t, i){
        var s = leatherSizes[i];
        return !s || Math.abs(t[0].clientWidth - s.w) > 2 || Math.abs(t[0].clientHeight - s.h) > 2;
      });
      if (changed){ paintLeather(); for (var di = 0; di < N; di++) applyDeco(di); }
    }, 260);
  });

  /* pratinjau editor kulit memakai zipper+koin yang sama di atas pola,
     supaya terlihat pola tidak menelan zipper sebelum dipasang */
  var pvZipperBuilt = false;
  function paintPreviewZipper(isLeather){
    var wrap = $id("pvZipper");
    if (!wrap) return;
    wrap.hidden = !isLeather;
    if (!isLeather) return;
    if (!pvZipperBuilt){
      pvZipperBuilt = true;
      wrap.innerHTML = '<div class="zip-layer zip-back"></div><div class="coins"></div>' +
        '<div class="zip-layer zip-front"></div>';
      var coinsBox = wrap.querySelector(".coins");
      root.querySelectorAll(".card.hidup .coin").forEach(function(src){
        var c = document.createElement("div");
        c.className = src.className;
        c.setAttribute("aria-hidden", "true");
        var glint = document.createElement("span"); glint.className = "glint";
        c.appendChild(glint);
        coinsBox.appendChild(c);
      });
    }
    requestAnimationFrame(function(){
      if (wrap.hidden || !wrap.clientWidth) return;
      makeCanvas(wrap.querySelector(".zip-back"), paintZipperBack);
      makeCanvas(wrap.querySelector(".zip-front"), paintZipperFront);
      var srcs = root.querySelectorAll(".card.hidup .coin");
      var dsts = wrap.querySelectorAll(".coin");
      srcs.forEach(function(src, idx){
        var dst = dsts[idx], cv = src.querySelector("canvas");
        if (!dst || !cv) return;
        var copy = dst.querySelector("canvas");
        if (!copy){
          copy = document.createElement("canvas");
          copy.setAttribute("aria-hidden", "true");
          dst.insertBefore(copy, dst.firstChild);
        }
        if (copy.width !== cv.width){ copy.width = cv.width; copy.height = cv.height; }
        copy.getContext("2d").drawImage(cv, 0, 0);
      });
    });
  }

  /* ---------- hiasan: satu keadaan per kartu/dompet, tampil di dua mode ----------
     Cashless: desain utuh full-card / foto sendiri. Kulit: pola cap-ukir
     penuh permukaan di bawah jahitan. Statis di-pre-render (canvas maks 2x
     atau bitmap gambar); saat geser hanya transform/opacity kartu bergerak. */
  var cards = Array.prototype.slice.call(root.querySelectorAll(".card"));
  var CARD_DESIGNS = [
    { id:"polos", label:"Polos", desc:"Kartu mengkilap asal" },
    { id:"fuji", label:"Fuji Sakura", desc:"Pagoda & pantulan danau fajar", src:"assets/dompet/fuji-sakura.jpg", overlay:0.24 },
    { id:"koi", label:"Koi Ombak", desc:"Ukiran tembaga-sage di metal hitam", src:"assets/dompet/koi-ombak-ukiran.jpg", overlay:0.12 },
    { id:"topografi", label:"Topografi", desc:"Kontur Damascus tembaga-sage", src:"assets/dompet/topografi-tembaga.jpg", overlay:0.1 },
    { id:"batik-mega-mendung", label:"Batik Mega Mendung", desc:"Awan indigo berlapis khas Cirebon", src:"assets/dompet/batik-mega-mendung.webp", overlay:0.28 },
    { id:"ombak-besar", label:"Ombak Besar", desc:"Gelombang prusia & Fuji di kejauhan", src:"assets/dompet/ombak-besar.webp", overlay:0.18 },
    { id:"fuji-malam", label:"Fuji Malam", desc:"Bulan purnama & pantulan danau", src:"assets/dompet/fuji-malam.webp", overlay:0.14 },
    { id:"hiu-chibi", label:"Hiu Chibi", desc:"Hiu lucu grin bergigi, biru pastel", src:"assets/dompet/hiu-chibi.webp", overlay:0.08 },
    { id:"gadis-ungu", label:"Gadis Ungu", desc:"Chibi telinga kucing, ungu muda", src:"assets/dompet/gadis-ungu.webp", overlay:0.08 },
    { id:"anak-oranye", label:"Anak Oranye", desc:"Chibi ceria melambai, biru pastel", src:"assets/dompet/anak-oranye.webp", overlay:0.08 },
    { id:"daruma-putih", label:"Daruma Putih", desc:"Monster daruma mata hijau, biru langit", src:"assets/dompet/daruma-putih.webp", overlay:0.08 },
    { id:"robot-kelinci", label:"Robot Kelinci", desc:"Robot telinga oranye di latar navy", src:"assets/dompet/robot-kelinci.webp", overlay:0.08 },
    { id:"gadis-topi-merah", label:"Gadis Topi Merah", desc:"Chibi topi merah & bom mint lucu", src:"assets/dompet/gadis-topi-merah.webp", overlay:0.08 },
    { id:"fuji-kota", label:"Fuji Kota", desc:"Fuji & jalan kota anime cerah", src:"assets/dompet/fuji-kota.webp", overlay:0.1 },
    { id:"istana-maple", label:"Istana Maple", desc:"Istana ukiyo-e, maple & matahari merah", src:"assets/dompet/istana-maple.webp", overlay:0.08 },
    { id:"senja-pelabuhan", label:"Senja Pelabuhan", desc:"Dermaga & perahu di senja oranye-ungu", src:"assets/dompet/senja-pelabuhan.webp", overlay:0.08 },
    { id:"hutan-bambu", label:"Hutan Bambu", desc:"Bambu, torii merah & cahaya pagi", src:"assets/dompet/hutan-bambu.webp", overlay:0.08 }
  ];
  var LEATHER_DESIGNS = [
    { id:"polos", label:"Polos", desc:"Kulit matte asal" },
    { id:"kulit-seigaiha", label:"Seigaiha Cap", desc:"Ombak tercap di seluruh kulit" },
    { id:"kulit-sakura", label:"Ranting Sakura Ukir", desc:"Ranting & bunga terukir" },
    { id:"kulit-topografi", label:"Topografi Jahit", desc:"Kontur ukir + garis jahit" },
    { id:"kulit-buaya", label:"Kulit Buaya", desc:"Sisik timbul, celah gelap antar sisik" },
    { id:"kulit-unta", label:"Kulit Burung Unta", desc:"Bintik folikel bulu di kulit halus" },
    { id:"kulit-pari", label:"Kulit Pari", desc:"Butiran galuchat berkilau mutiara" },
    { id:"kulit-anyaman", label:"Anyaman Kulit", desc:"Strip kulit dianyam atas-bawah" },
    { id:"kulit-bunga", label:"Ukiran Bunga", desc:"Bunga & daun pahatan gaya saddle" },
    { id:"kulit-bakar", label:"Gradasi Bakar", desc:"Ombré menggelap ke tepi, dipoles tangan" },
    { id:"kulit-tambal", label:"Tambal Kulit", desc:"Panel kulit dijahit saddle antar panel" },
    { id:"kulit-ular", label:"Kulit Ular", desc:"Sisik kecil tumpang tindih berarah" }
  ];
  function defaultDeco(){
    return { design:"polos", overlay:0.2, patternOpacity:0.9,
      image:null, imageFit:"cover", imageZoom:1, imageX:50, imageY:50, imageRot:0 };
  }
  var decos = WALLETS.map(function(w){
    var saved = (PREFS.decos || {})[w.id];
    return Object.assign(defaultDeco(), saved || {});
  });
  persistDecosImpl = function(){
    PREFS.decos = {};
    WALLETS.forEach(function(w, i){ PREFS.decos[w.id] = decos[i]; });
    savePrefs();
  };
  /* artwork galeri di-decode di muka: memilih desain tidak berkedip/menyendat */
  CARD_DESIGNS.forEach(function(d){
    if (!d.src) return;
    var img = new Image(); img.decoding = "async"; img.src = d.src;
    if (img.decode) img.decode().catch(function(){});
  });
  var decoLayers = cards.map(function(card, i){
    var layer = document.createElement("div");
    layer.className = i === 0 ? "leather-deco" : "deco-layer";
    layer.setAttribute("aria-hidden", "true");
    if (i === 0) card.insertBefore(layer, card.querySelector(".strip"));
    else card.insertBefore(layer, card.querySelector(".shine"));
    return layer;
  });
  function findDesign(list, id){
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  function seigaihaSVG(){
    var rows = "", cols = ["#e8a06a", "#b9cda3", "#bcd9ea"], r, x, k;
    for (r = 0; r < 8; r++){
      var y = 8 + r * 30, off = r % 2 ? 0 : 30;
      for (x = -30 + off; x <= 350; x += 60){
        rows += '<path d="M' + (x - 30) + " " + y + " A30 30 0 0 1 " + (x + 30) + " " + y +
          ' Z" fill="' + cols[(r + Math.round(x / 60)) % 3] + '" opacity="0.07"/>';
        [30, 22.5, 15, 7.5].forEach(function(rad, ki){
          rows += '<path d="M' + (x - rad) + " " + y + " A" + rad + " " + rad + " 0 0 1 " +
            (x + rad) + " " + y + '" fill="none" stroke="' + cols[(r + ki) % 3] +
            '" stroke-width="' + (ki === 0 ? 1.9 : 1.3) + '" opacity="' + (0.75 - ki * 0.15) + '"/>';
        });
      }
    }
    return '<svg viewBox="0 0 320 202" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><radialGradient id="sgbg" cx="82%" cy="0%" r="120%">' +
      '<stop offset="0%" stop-color="#3d4a3a"/><stop offset="55%" stop-color="#232b22"/>' +
      '<stop offset="100%" stop-color="#141a15"/></radialGradient></defs>' +
      '<rect width="320" height="202" fill="url(#sgbg)"/>' + rows + "</svg>";
  }
  function guillocheSVG(){
    var parts = "", i, cx = 226, cy = 76;
    for (i = 0; i < 36; i++)
      parts += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="128" ry="56" fill="none" stroke="' +
        (i % 3 === 0 ? "#c97e4f" : i % 3 === 1 ? "#a3b98d" : "#8fa5ad") +
        '" stroke-width="0.9" opacity="0.5" transform="rotate(' + (i * 5) + " " + cx + " " + cy + ')"/>';
    for (i = 0; i < 22; i++)
      parts += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="68" ry="29" fill="none" stroke="#e8c9a8" ' +
        'stroke-width="0.8" opacity="0.42" transform="rotate(' + (i * 8.18) + " " + cx + " " + cy + ')"/>';
    [104, 84, 64].forEach(function(rad, ki){
      parts += '<circle cx="-14" cy="222" r="' + rad + '" fill="none" stroke="#c97e4f" stroke-width="1" opacity="' + (0.3 - ki * 0.07) + '"/>';
    });
    parts += '<circle cx="' + cx + '" cy="' + cy + '" r="3.2" fill="#e8c9a8" opacity="0.9"/>';
    return '<svg viewBox="0 0 320 202" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><radialGradient id="gmbg" cx="78%" cy="8%" r="125%">' +
      '<stop offset="0%" stop-color="#3a3129"/><stop offset="55%" stop-color="#221c17"/>' +
      '<stop offset="100%" stop-color="#141110"/></radialGradient></defs>' +
      '<rect width="320" height="202" fill="url(#gmbg)"/>' + parts + "</svg>";
  }
  /* pola ukiran kulit: lekukan gelap + highlight tipis di bawahnya, ter-bake */
  function tooled(ctx, draw){
    ctx.save(); ctx.translate(0, 1.6);
    ctx.strokeStyle = "rgba(" + DECO.hi + ",.42)"; draw(); ctx.restore();
    ctx.save(); ctx.strokeStyle = "rgba(" + DECO.dark + ",.58)"; draw(); ctx.restore();
  }
  /* pembantu hiasan bahan kulit: semua deterministik (seeded) supaya
     kartu, pratinjau, dan thumbnail galeri melukis tekstur yang sama */
  function decoSpeckle(ctx, rnd, n, darkA, lightA){
    for (var i = 0; i < n; i++){
      var x = rnd() * 320, y = rnd() * 202;
      ctx.fillStyle = rnd() > 0.45
        ? "rgba(" + DECO.dark + "," + (darkA * (0.4 + rnd() * 0.6)).toFixed(3) + ")"
        : "rgba(" + DECO.hi + "," + (lightA * (0.4 + rnd() * 0.6)).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(x, y, 0.5 + rnd() * 1.1, 0, 6.29); ctx.fill();
    }
  }
  function decoRR(ctx, x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
  function decoPoly(ctx, pts, r){
    var n = pts.length, i, p, q, dx, dy, len;
    ctx.beginPath();
    for (i = 0; i < n; i++){
      p = pts[i]; q = pts[(i + 1) % n];
      dx = q[0] - p[0]; dy = q[1] - p[1]; len = Math.hypot(dx, dy) || 1;
      var ax = p[0] + dx / len * r, ay = p[1] + dy / len * r;
      var bx = q[0] - dx / len * r, by = q[1] - dy / len * r;
      if (i === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.quadraticCurveTo(q[0], q[1],
        q[0] + (pts[(i + 2) % n][0] - q[0]) / (Math.hypot(pts[(i + 2) % n][0] - q[0], pts[(i + 2) % n][1] - q[1]) || 1) * r,
        q[1] + (pts[(i + 2) % n][1] - q[1]) / (Math.hypot(pts[(i + 2) % n][0] - q[0], pts[(i + 2) % n][1] - q[1]) || 1) * r);
    }
    ctx.closePath();
  }
  function leatherPatternPainter(design, opacity){
    return function(ctx, w, h){
      ctx.globalAlpha = opacity;
      ctx.lineCap = "round";
      var sx = w / 320, sy = h / 202;
      ctx.save(); ctx.scale(sx, sy);
      if (design === "kulit-seigaiha"){
        tooled(ctx, function(){
          for (var r = 0; r < 8; r++){
            var y = 4 + r * 30, off = r % 2 ? 0 : 30;
            for (var x = -30 + off; x <= 350; x += 60){
              [30, 22, 14].forEach(function(rad, ki){
                ctx.beginPath(); ctx.lineWidth = ki === 0 ? 2.2 : 1.6;
                ctx.arc(x, y, rad, Math.PI, 0); ctx.stroke();
              });
            }
          }
        });
      } else if (design === "kulit-sakura"){
        tooled(ctx, function(){
          ctx.lineWidth = 4.2; ctx.beginPath();
          ctx.moveTo(312, 4); ctx.bezierCurveTo(268, 22, 244, 30, 210, 34);
          ctx.bezierCurveTo(180, 38, 158, 34, 140, 20); ctx.stroke();
          ctx.lineWidth = 2.8; ctx.beginPath();
          ctx.moveTo(258, 24); ctx.bezierCurveTo(246, 46, 234, 58, 216, 66); ctx.stroke();
          ctx.lineWidth = 2.4; ctx.beginPath();
          ctx.moveTo(210, 35); ctx.bezierCurveTo(202, 54, 190, 64, 174, 70); ctx.stroke();
          ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(162, 30); ctx.bezierCurveTo(152, 44, 140, 50, 126, 52); ctx.stroke();
          var blossoms = [[282,20,15],[246,34,12],[218,64,13],[178,68,11],[202,30,10],[144,24,9],[130,52,8],[296,54,11],[252,104,10],[210,128,9],[286,140,11]];
          blossoms.forEach(function(b, bi){
            for (var i = 0; i < 5; i++){
              ctx.save(); ctx.translate(b[0], b[1]); ctx.rotate(i * 1.257 + bi * 0.24);
              ctx.lineWidth = 1.7; ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.bezierCurveTo(-b[2] * 0.42, -b[2] * 0.55, -b[2] * 0.3, -b[2] * 1.05, 0, -b[2] * 0.82);
              ctx.bezierCurveTo(b[2] * 0.3, -b[2] * 1.05, b[2] * 0.42, -b[2] * 0.55, 0, 0);
              ctx.stroke(); ctx.restore();
            }
            ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(b[0], b[1], 1.8, 0, 6.29); ctx.stroke();
          });
          [[238,96],[204,112],[262,124],[176,92],[222,150]].forEach(function(f, fi){
            ctx.save(); ctx.translate(f[0], f[1]); ctx.rotate(fi * 0.66);
            ctx.lineWidth = 1.6; ctx.beginPath();
            ctx.moveTo(0, -7); ctx.bezierCurveTo(6, -2, 5, 5, 0, 7);
            ctx.bezierCurveTo(-5, 5, -6, -2, 0, -7); ctx.stroke(); ctx.restore();
          });
        });
      } else if (design === "kulit-topografi"){
        tooled(ctx, function(){
          for (var i = 0; i < 9; i++){
            var yy = -18 + i * 26, amp = 16 + (i % 3) * 7;
            ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.5; ctx.beginPath();
            ctx.moveTo(96, yy + 60);
            ctx.bezierCurveTo(150, yy + 60 - amp, 176, yy + 96, 222, yy + 78);
            ctx.bezierCurveTo(258, yy + 64, 278, yy + 84, 312, yy + 70);
            ctx.stroke();
          }
        });
        ctx.save();
        ctx.strokeStyle = "rgba(" + DECO.thread + ",.85)"; ctx.lineWidth = 2.2; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(104, 108);
        ctx.bezierCurveTo(156, 84, 182, 118, 226, 100);
        ctx.bezierCurveTo(260, 86, 282, 104, 310, 92); ctx.stroke();
        ctx.restore();
      } else if (design === "kulit-buaya"){
        /* sisik perut buaya: sel besar tak beraturan di tengah, mengecil
           ke tepi; punggung sisik berkilau lembap, celah antar sisik gelap */
        ctx.fillStyle = T("#211016"); ctx.fillRect(0, 0, 320, 202);
        var rndB = seeded(7201);
        var tonesB = [[T("#6b444c"),T("#472a32")],[T("#5d3a42"),T("#3c222b")],[T("#71464a"),T("#4c2c30")],
                      [T("#654038"),T("#40261f")],[T("#59343e"),T("#35202a")],[T("#6e4a3e"),T("#472c22")]];
        var yB = -18;
        while (yB < 214){
          var hhB = 27 + rndB() * 9, xB = -22 - rndB() * 26;
          while (xB < 342){
            var midB = Math.max(0, 1 - Math.abs(xB + 24 - 160) / 230);
            var wwB = 32 + rndB() * 20 + midB * 20;
            var jB = function(){ return (rndB() - 0.5) * 7; };
            var ptsB = [[xB + jB(), yB + jB()], [xB + wwB + jB(), yB + jB()],
                        [xB + wwB + jB(), yB + hhB + jB()], [xB + jB(), yB + hhB + jB()]];
            var toneB = tonesB[Math.floor(rndB() * tonesB.length)];
            var gB = ctx.createLinearGradient(xB, yB, xB + wwB * 0.3, yB + hhB);
            gB.addColorStop(0, toneB[0]); gB.addColorStop(1, toneB[1]);
            decoPoly(ctx, ptsB, 7); ctx.fillStyle = gB; ctx.fill();
            ctx.strokeStyle = "rgba(" + DECO.dark + ",.9)"; ctx.lineWidth = 3; ctx.stroke();
            var ccxB = xB + wwB / 2, ccyB = yB + hhB / 2;
            var innerB = ptsB.map(function(p){
              return [ccxB + (p[0] - ccxB) * 0.7, ccyB + (p[1] - ccyB) * 0.66];
            });
            decoPoly(ctx, innerB, 5);
            ctx.fillStyle = "rgba(" + DECO.hi + ",.07)"; ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,.28)"; ctx.lineWidth = 1.1; ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(ccxB, ccyB - hhB * 0.14, wwB * 0.27, hhB * 0.2, -0.06, Math.PI * 1.08, Math.PI * 1.92);
            ctx.strokeStyle = "rgba(" + DECO.hi + ",.30)"; ctx.lineWidth = 2.2; ctx.stroke();
            xB += wwB + 3.5;
          }
          yB += hhB + 3.5;
        }
        decoSpeckle(ctx, rndB, 700, 0.20, 0.10);
      } else if (design === "kulit-unta"){
        /* kulit burung unta: permukaan halus, bintik folikel bulu
           menonjol tersebar alami — lebih besar di tengah, mengecil ke tepi */
        var gU = ctx.createLinearGradient(0, 0, 110, 202);
        gU.addColorStop(0, T("#623e45")); gU.addColorStop(0.5, T("#472a32")); gU.addColorStop(1, T("#2c171e"));
        ctx.fillStyle = gU; ctx.fillRect(0, 0, 320, 202);
        var rndU = seeded(7302), iU;
        for (iU = 0; iU < 16; iU++){
          var bxU = rndU() * 320, byU = rndU() * 202, brU = 30 + rndU() * 90;
          var bgU = ctx.createRadialGradient(bxU, byU, 0, bxU, byU, brU);
          bgU.addColorStop(0, rndU() > 0.45 ? "rgba(0,0,0,.12)" : "rgba(" + DECO.hi + ",.07)");
          bgU.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = bgU; ctx.fillRect(bxU - brU, byU - brU, brU * 2, brU * 2);
        }
        ctx.lineCap = "round";
        for (iU = 0; iU < 7; iU++){
          var cxU = rndU() * 320, cyU = rndU() * 202;
          ctx.beginPath(); ctx.moveTo(cxU - 46, cyU + (rndU() - 0.5) * 30);
          ctx.bezierCurveTo(cxU - 14, cyU - 12, cxU + 16, cyU + 12, cxU + 48, cyU + (rndU() - 0.5) * 26);
          ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.lineWidth = 1.2; ctx.stroke();
        }
        for (iU = 0; iU < 125; iU++){
          var fxU = 6 + rndU() * 308, fyU = 6 + rndU() * 190;
          var midU = Math.max(0, 1 - Math.hypot(fxU - 160, fyU - 101) / 210);
          var frU = (3.1 + rndU() * 4.4) * (0.72 + midU * 0.5);
          ctx.beginPath();
          ctx.ellipse(fxU + 1.4, fyU + 2.4, frU * 0.92, frU * 0.8, 0, 0, 6.29);
          ctx.fillStyle = "rgba(" + DECO.dark + ",.38)"; ctx.fill();
          var fgU = ctx.createRadialGradient(fxU - frU * 0.32, fyU - frU * 0.38, frU * 0.1, fxU, fyU, frU);
          fgU.addColorStop(0, T("#8a5f63")); fgU.addColorStop(0.55, T("#5d3a42")); fgU.addColorStop(1, T("#3a222b"));
          ctx.beginPath(); ctx.arc(fxU, fyU, frU, 0, 6.29);
          ctx.fillStyle = fgU; ctx.fill();
          ctx.strokeStyle = "rgba(" + DECO.dark + ",.45)"; ctx.lineWidth = 0.9; ctx.stroke();
          ctx.beginPath(); ctx.arc(fxU + frU * 0.16, fyU + frU * 0.12, Math.max(0.8, frU * 0.17), 0, 6.29);
          ctx.fillStyle = "rgba(" + DECO.dark + ",.75)"; ctx.fill();
          ctx.beginPath();
          ctx.arc(fxU, fyU, frU * 0.78, Math.PI * 1.05, Math.PI * 1.62);
          ctx.strokeStyle = "rgba(" + DECO.hi + ",.5)"; ctx.lineWidth = 1.3; ctx.stroke();
        }
        decoSpeckle(ctx, rndU, 520, 0.16, 0.08);
      } else if (design === "kulit-pari"){
        /* galuchat: butiran kalsium kecil rapat berkilau mutiara,
           mata pari berupa cincin butiran besar di tengah muka */
        ctx.fillStyle = T("#2a181f"); ctx.fillRect(0, 0, 320, 202);
        var rndP = seeded(7403);
        var palP = [T("#b3948e"),T("#b3948e"),T("#a37f84"),T("#c0a294"),T("#8f707c"),T("#ac8a76"),T("#9c8a9e"),T("#87a09a")];
        var rowP = 0, xP, yP;
        for (yP = 3; yP < 205; yP += 6.2, rowP++){
          for (xP = 2 + (rowP % 2) * 3.1; xP < 322; xP += 6.2){
            var jxP = xP + (rndP() - 0.5) * 1.3, jyP = yP + (rndP() - 0.5) * 1.3;
            var rrP = 2.4 + rndP() * 0.55;
            ctx.beginPath(); ctx.arc(jxP + 0.7, jyP + 0.9, rrP, 0, 6.29);
            ctx.fillStyle = "rgba(" + DECO.dark + ",.5)"; ctx.fill();
            ctx.beginPath(); ctx.arc(jxP, jyP, rrP, 0, 6.29);
            ctx.fillStyle = palP[Math.floor(rndP() * palP.length)]; ctx.fill();
            ctx.beginPath(); ctx.arc(jxP - 0.8, jyP - 0.9, 0.7, 0, 6.29);
            ctx.fillStyle = "rgba(" + DECO.hi + ",.8)"; ctx.fill();
          }
        }
        var vgP = ctx.createRadialGradient(160, 96, 60, 160, 101, 240);
        vgP.addColorStop(0, "rgba(0,0,0,0)"); vgP.addColorStop(1, "rgba(" + DECO.dark + ",.46)");
        ctx.fillStyle = vgP; ctx.fillRect(0, 0, 320, 202);
        /* mata pari */
        ctx.beginPath(); ctx.arc(160, 90, 30, 0, 6.29);
        ctx.fillStyle = "rgba(" + DECO.dark + ",.55)"; ctx.fill();
        ctx.save(); ctx.translate(160, 90); ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = "rgba(" + DECO.hi + ",.20)"; ctx.lineWidth = 1.4;
        ctx.strokeRect(-27, -27, 54, 54); ctx.restore();
        var palEye = [T("#e6d3c4"),T("#d8c4b8"),T("#cbb3ac")];
        [[25, 2.9], [19.5, 2.7], [14, 2.5], [8.5, 2.3]].forEach(function(ring, ri){
          var count = Math.round(2 * Math.PI * ring[0] / 6);
          for (var k = 0; k < count; k++){
            var aP = k / count * Math.PI * 2 + ri * 0.3;
            var exP = 160 + Math.cos(aP) * ring[0], eyP = 90 + Math.sin(aP) * ring[0];
            ctx.beginPath(); ctx.arc(exP + 0.7, eyP + 0.9, ring[1], 0, 6.29);
            ctx.fillStyle = "rgba(" + DECO.dark + ",.55)"; ctx.fill();
            ctx.beginPath(); ctx.arc(exP, eyP, ring[1], 0, 6.29);
            ctx.fillStyle = palEye[Math.floor(rndP() * palEye.length)]; ctx.fill();
            ctx.beginPath(); ctx.arc(exP - 0.9, eyP - 1, 0.8, 0, 6.29);
            ctx.fillStyle = "rgba(" + DECO.hi + ",.9)"; ctx.fill();
          }
        });
        var cgP = ctx.createRadialGradient(158, 87.5, 0.6, 160, 90, 5.4);
        cgP.addColorStop(0, T("#f6ecdd")); cgP.addColorStop(0.6, T("#c9a894")); cgP.addColorStop(1, T("#8a6a72"));
        ctx.beginPath(); ctx.arc(160, 90, 5.2, 0, 6.29);
        ctx.fillStyle = cgP; ctx.fill();
        ctx.strokeStyle = "rgba(" + DECO.dark + ",.6)"; ctx.lineWidth = 1.1; ctx.stroke();
      } else if (design === "kulit-anyaman"){
        /* intrecciato: strip kulit lebar dianyam atas-bawah bergantian,
           bayangan kontak di tiap persilangan, punggung strip berkilau */
        ctx.fillStyle = T("#1f1116"); ctx.fillRect(0, 0, 320, 202);
        var tonesA = [[T("#33202a"),T("#54333c"),T("#75505a")],[T("#2c1a20"),T("#4c2e36"),T("#6b444c")],
                      [T("#38241e"),T("#5a3a30"),T("#7d5646")],[T("#2e1c26"),T("#503240"),T("#70505e")]];
        var cellA = 36;
        for (var rowA = -1; rowA < 7; rowA++){
          for (var colA = -1; colA < 10; colA++){
            var cxA = colA * cellA, cyA = rowA * cellA;
            var horizA = ((rowA + colA) & 1) === 0;
            var toneA = tonesA[Math.abs(rowA * 3 + colA * 5) % tonesA.length];
            var rxA = horizA ? cxA - 3 : cxA + 3, ryA = horizA ? cyA + 3 : cyA - 3;
            var rwA = horizA ? 42 : 30, rhA = horizA ? 30 : 42;
            decoRR(ctx, rxA + 2, ryA + 3.5, rwA, rhA, 8);
            ctx.fillStyle = "rgba(" + DECO.dark + ",.5)"; ctx.fill();
            var gA = horizA ? ctx.createLinearGradient(0, ryA, 0, ryA + rhA)
                            : ctx.createLinearGradient(rxA, 0, rxA + rwA, 0);
            gA.addColorStop(0, toneA[0]); gA.addColorStop(0.2, toneA[1]);
            gA.addColorStop(0.5, toneA[2]); gA.addColorStop(0.8, toneA[1]);
            gA.addColorStop(1, toneA[0]);
            decoRR(ctx, rxA, ryA, rwA, rhA, 8);
            ctx.fillStyle = gA; ctx.fill();
            ctx.strokeStyle = "rgba(" + DECO.dark + ",.6)"; ctx.lineWidth = 1.2; ctx.stroke();
            ctx.beginPath();
            if (horizA){ ctx.moveTo(rxA + 5, cyA + 18); ctx.lineTo(rxA + rwA - 5, cyA + 18); }
            else { ctx.moveTo(cxA + 18, ryA + 5); ctx.lineTo(cxA + 18, ryA + rhA - 5); }
            ctx.strokeStyle = "rgba(" + DECO.hi + ",.16)"; ctx.lineWidth = 4.5; ctx.stroke();
          }
        }
        decoSpeckle(ctx, seeded(7504), 420, 0.14, 0.06);
      } else if (design === "kulit-bunga"){
        /* floral tooling gaya saddle western: bunga dan daun dipahat
           timbul di atas latar berstipple, sulur melengkung menyambungnya */
        var gF = ctx.createLinearGradient(0, 0, 120, 202);
        gF.addColorStop(0, T("#5d3a42")); gF.addColorStop(0.55, T("#472a32")); gF.addColorStop(1, T("#2e1a20"));
        ctx.fillStyle = gF; ctx.fillRect(0, 0, 320, 202);
        var rndF = seeded(7605), iF;
        for (iF = 0; iF < 1050; iF++){
          ctx.fillStyle = "rgba(" + DECO.dark + "," + (0.10 + rndF() * 0.14).toFixed(3) + ")";
          ctx.beginPath(); ctx.arc(rndF() * 320, rndF() * 202, 0.8, 0, 6.29); ctx.fill();
        }
        var vineF = function(draw){
          ctx.save(); ctx.translate(0, 1.7);
          ctx.strokeStyle = "rgba(" + DECO.hi + ",.34)"; ctx.lineWidth = 3.4; draw(); ctx.restore();
          ctx.strokeStyle = "rgba(" + DECO.dark + ",.62)"; ctx.lineWidth = 3.4; draw();
          ctx.strokeStyle = T("#654048"); ctx.lineWidth = 1.7; draw();
        };
        ctx.lineCap = "round";
        vineF(function(){
          ctx.beginPath(); ctx.moveTo(-8, 188);
          ctx.bezierCurveTo(66, 150, 98, 198, 162, 158);
          ctx.bezierCurveTo(216, 124, 262, 118, 328, 62); ctx.stroke();
        });
        vineF(function(){
          ctx.beginPath(); ctx.moveTo(112, 142);
          ctx.bezierCurveTo(96, 122, 116, 106, 132, 118);
          ctx.bezierCurveTo(144, 127, 136, 142, 125, 138); ctx.stroke();
        });
        vineF(function(){
          ctx.beginPath(); ctx.moveTo(206, 126);
          ctx.bezierCurveTo(194, 108, 212, 96, 224, 106);
          ctx.bezierCurveTo(233, 114, 226, 126, 217, 122); ctx.stroke();
        });
        var petalF = function(cx, cy, len, wid, ang, fill){
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(-wid, -len * 0.35, -wid * 0.55, -len * 0.94, 0, -len);
          ctx.bezierCurveTo(wid * 0.55, -len * 0.94, wid, -len * 0.35, 0, 0);
          ctx.fillStyle = fill; ctx.fill();
          ctx.strokeStyle = "rgba(" + DECO.dark + ",.72)"; ctx.lineWidth = 1.6; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, -len * 0.14); ctx.lineTo(0, -len * 0.86);
          ctx.strokeStyle = "rgba(" + DECO.dark + ",.34)"; ctx.lineWidth = 1.2; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(1.6, -len * 0.16); ctx.lineTo(1.6, -len * 0.8);
          ctx.strokeStyle = "rgba(" + DECO.hi + ",.26)"; ctx.lineWidth = 1; ctx.stroke();
          ctx.restore();
        };
        var leafF = function(cx, cy, len, wid, ang){
          petalF(cx, cy, len, wid, ang, T("#50323a"));
        };
        leafF(196, 118, 44, 13, -2.25); leafF(214, 132, 40, 12, -1.35);
        leafF(104, 138, 42, 12, 2.35); leafF(96, 122, 36, 11, 1.5);
        leafF(268, 118, 38, 11, 2.7); leafF(44, 120, 34, 10, -0.7);
        leafF(150, 168, 34, 10, -2.6); leafF(176, 160, 30, 9, 2.9);
        var flowerF = function(cx, cy, R, petals){
          var k;
          for (k = 0; k < petals; k++)
            petalF(cx, cy, R, R * 0.5, k / petals * Math.PI * 2 + 0.2, T("#654048"));
          for (k = 0; k < petals; k++)
            petalF(cx, cy, R * 0.68, R * 0.4, k / petals * Math.PI * 2 + 0.2 + Math.PI / petals, T("#75505a"));
          ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, 0, 6.29);
          ctx.fillStyle = T("#3c222b"); ctx.fill();
          ctx.strokeStyle = "rgba(" + DECO.dark + ",.8)"; ctx.lineWidth = 1.6; ctx.stroke();
          for (k = 0; k < 26; k++){
            var aF = rndF() * 6.29, dF = rndF() * R * 0.22;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(aF) * dF, cy + Math.sin(aF) * dF, 1.15, 0, 6.29);
            ctx.fillStyle = "rgba(" + DECO.stitch + ",.75)"; ctx.fill();
          }
          ctx.beginPath(); ctx.arc(cx, cy, R * 0.3, Math.PI * 1.05, Math.PI * 1.6);
          ctx.strokeStyle = "rgba(" + DECO.hi + ",.4)"; ctx.lineWidth = 1.6; ctx.stroke();
        };
        flowerF(252, 80, 34, 8);
        flowerF(70, 154, 27, 8);
        flowerF(160, 146, 14, 6);
        decoSpeckle(ctx, rndF, 260, 0.10, 0.05);
      } else if (design === "kulit-bakar"){
        /* ombré burnished: tengah kulit hangat terang, menggelap halus
           ke semua tepi seperti dibakar dan dipoles tangan bertahun-tahun */
        var gK = ctx.createRadialGradient(138, 104, 24, 150, 104, 295);
        gK.addColorStop(0, T("#7d5348")); gK.addColorStop(0.34, T("#5d3a36"));
        gK.addColorStop(0.64, T("#3f242c")); gK.addColorStop(1, T("#1c0e13"));
        ctx.fillStyle = gK; ctx.fillRect(0, 0, 320, 202);
        var rndK = seeded(7706), iK;
        for (iK = 0; iK < 18; iK++){
          var bxK = rndK() * 320, byK = rndK() * 202, brK = 26 + rndK() * 84;
          var bgK = ctx.createRadialGradient(bxK, byK, 0, bxK, byK, brK);
          bgK.addColorStop(0, rndK() > 0.5 ? "rgba(0,0,0,.10)" : "rgba(" + DECO.hi + ",.06)");
          bgK.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = bgK; ctx.fillRect(bxK - brK, byK - brK, brK * 2, brK * 2);
        }
        var glowK = ctx.createRadialGradient(112, 82, 4, 112, 82, 150);
        glowK.addColorStop(0, "rgba(" + DECO.hi + ",.15)"); glowK.addColorStop(1, "rgba(" + DECO.hi + ",0)");
        ctx.fillStyle = glowK; ctx.fillRect(0, 0, 320, 202);
        [[0, 0, 0, 46], [0, 202, 0, 156]].forEach(function(e){
          var egK = ctx.createLinearGradient(e[0], e[1], e[2], e[3]);
          egK.addColorStop(0, "rgba(" + DECO.dark + ",.5)"); egK.addColorStop(1, "rgba(" + DECO.dark + ",0)");
          ctx.fillStyle = egK; ctx.fillRect(0, Math.min(e[1], e[3]), 320, 46);
        });
        [[0, 0, 52, 0], [320, 0, 268, 0]].forEach(function(e){
          var egK = ctx.createLinearGradient(e[0], e[1], e[2], e[3]);
          egK.addColorStop(0, "rgba(" + DECO.dark + ",.5)"); egK.addColorStop(1, "rgba(" + DECO.dark + ",0)");
          ctx.fillStyle = egK; ctx.fillRect(Math.min(e[0], e[2]), 0, 52, 202);
        });
        var sheenK = ctx.createLinearGradient(30, 0, 210, 202);
        sheenK.addColorStop(0, "rgba(" + DECO.hi + ",0)");
        sheenK.addColorStop(0.5, "rgba(" + DECO.hi + ",.08)");
        sheenK.addColorStop(1, "rgba(" + DECO.hi + ",0)");
        ctx.fillStyle = sheenK; ctx.fillRect(0, 0, 320, 202);
        decoSpeckle(ctx, rndK, 900, 0.18, 0.09);
      } else if (design === "kulit-tambal"){
        /* patchwork: panel kulit beberapa nada oxblood-cokelat,
           tiap panel dijahit saddle mengelilingi tepinya */
        ctx.fillStyle = T("#1d1015"); ctx.fillRect(0, 0, 320, 202);
        var pairsT = [[T("#5d3a42"),T("#40262e")],[T("#6e4a3e"),T("#472c22")],[T("#50323a"),T("#35202a")],
                      [T("#654048"),T("#422a30")],[T("#59343e"),T("#3a222b")],[T("#71464a"),T("#4c2c30")],
                      [T("#4c2e36"),T("#2f1c23")],[T("#63423a"),T("#3f2a24")]];
        var rowsT = [
          { y0:0, y1:66, xs:[0, 88, 164, 244, 320] },
          { y0:66, y1:138, xs:[0, 70, 150, 226, 320] },
          { y0:138, y1:202, xs:[0, 96, 176, 252, 320] }
        ];
        rowsT.forEach(function(row, ri){
          for (var ci = 0; ci < row.xs.length - 1; ci++){
            var px = row.xs[ci], pw = row.xs[ci + 1] - px;
            var py = row.y0, ph = row.y1 - row.y0;
            var pairT = pairsT[(ri * 3 + ci * 2) % pairsT.length];
            var gT = ctx.createLinearGradient(px, py, px + pw * 0.4, py + ph);
            gT.addColorStop(0, pairT[0]); gT.addColorStop(1, pairT[1]);
            ctx.fillStyle = gT; ctx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
            var sheenT = ctx.createLinearGradient(px, py, px + pw, py + ph);
            sheenT.addColorStop(0, "rgba(" + DECO.hi + ",.07)");
            sheenT.addColorStop(0.45, "rgba(" + DECO.hi + ",0)");
            ctx.fillStyle = sheenT; ctx.fillRect(px + 1, py + 1, pw - 2, ph - 2);
            decoRR(ctx, px + 7, py + 7, pw - 14, ph - 14, 4);
            ctx.strokeStyle = "rgba(0,0,0,.38)"; ctx.lineWidth = 3; ctx.stroke();
            decoRR(ctx, px + 7, py + 7, pw - 14, ph - 14, 4);
            ctx.save(); ctx.setLineDash([6, 4.5]);
            ctx.strokeStyle = "rgba(" + DECO.stitch + ",.82)"; ctx.lineWidth = 1.7; ctx.stroke();
            ctx.restore();
          }
        });
        decoSpeckle(ctx, seeded(7807), 650, 0.16, 0.07);
      } else if (design === "kulit-ular"){
        /* sisik ular kecil tumpang tindih berarah ke bawah, kilau tipis
           di ujung tiap sisik; baris atas menimpa pangkal baris bawahnya */
        ctx.fillStyle = T("#24141a"); ctx.fillRect(0, 0, 320, 202);
        var rndS = seeded(7908);
        var tonesS = [[T("#3a222b"),T("#5d3a42"),T("#7d565e")],[T("#33202a"),T("#54333c"),T("#75505a")],
                      [T("#38241e"),T("#5a3a30"),T("#82604c")],[T("#2e1c26"),T("#503240"),T("#70505e")]];
        var swS = 27, shS = 21;
        for (var rowS = 18; rowS >= -1; rowS--){
          var yS = rowS * 11.5, offS = (rowS % 2) ? 12 : 0;
          for (var xS = -24 + offS; xS < 340; xS += 24){
            var toneS = tonesS[Math.floor(rndS() * tonesS.length)];
            var gS2 = ctx.createLinearGradient(0, yS, 0, yS + shS);
            gS2.addColorStop(0, toneS[0]); gS2.addColorStop(0.55, toneS[1]);
            gS2.addColorStop(0.88, toneS[2]); gS2.addColorStop(1, toneS[0]);
            ctx.beginPath();
            ctx.moveTo(xS + 1, yS + 2);
            ctx.bezierCurveTo(xS + 1, yS + shS * 0.55, xS + swS * 0.22, yS + shS, xS + swS / 2, yS + shS);
            ctx.bezierCurveTo(xS + swS * 0.78, yS + shS, xS + swS - 1, yS + shS * 0.55, xS + swS - 1, yS + 2);
            ctx.quadraticCurveTo(xS + swS / 2, yS - 3, xS + 1, yS + 2);
            ctx.closePath();
            ctx.fillStyle = gS2; ctx.fill();
            ctx.strokeStyle = "rgba(" + DECO.dark + ",.82)"; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(xS + swS / 2, yS + shS * 0.6, swS * 0.3, shS * 0.3, 0, Math.PI * 0.16, Math.PI * 0.84);
            ctx.strokeStyle = "rgba(" + DECO.hi + ",.34)"; ctx.lineWidth = 1.6; ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(xS + swS / 2, yS + 3); ctx.lineTo(xS + swS / 2, yS + shS - 4);
            ctx.strokeStyle = "rgba(0,0,0,.20)"; ctx.lineWidth = 1.1; ctx.stroke();
          }
        }
        var sheenS = ctx.createLinearGradient(20, 0, 220, 202);
        sheenS.addColorStop(0, "rgba(" + DECO.hi + ",0)");
        sheenS.addColorStop(0.5, "rgba(" + DECO.hi + ",.09)");
        sheenS.addColorStop(1, "rgba(" + DECO.hi + ",0)");
        ctx.fillStyle = sheenS; ctx.fillRect(0, 0, 320, 202);
        decoSpeckle(ctx, rndS, 380, 0.14, 0.06);
      }
      /* pita panel nama oxblood halus di strip atas hiasan bahan,
         memudar ke tekstur di bawahnya: nama ter-press dan saldo tetap
         terbaca di atas tekstur seramai apa pun */
      var shadeA = { "kulit-buaya":0.80, "kulit-unta":0.55, "kulit-pari":0.94,
                     "kulit-anyaman":0.72, "kulit-bunga":0.55, "kulit-bakar":0.40,
                     "kulit-tambal":0.55, "kulit-ular":0.88 }[design];
      if (shadeA){
        var gShade = ctx.createLinearGradient(0, 0, 0, 88);
        gShade.addColorStop(0, "rgba(" + DECO.shade + "," + shadeA + ")");
        gShade.addColorStop(0.58, "rgba(" + DECO.shade + "," + shadeA + ")");
        gShade.addColorStop(1, "rgba(" + DECO.shade + ",0)");
        ctx.fillStyle = gShade; ctx.fillRect(0, 0, 320, 88);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    };
  }
  function photoStyle(img, deco){
    img.style.objectFit = deco.imageFit === "stretch" ? "fill" : deco.imageFit;
    img.style.objectPosition = deco.imageX + "% " + deco.imageY + "%";
    img.style.transform = "scale(" + deco.imageZoom + ") rotate(" + deco.imageRot + "deg)";
  }
  /* render hiasan ke lapisan kartu atau pratinjau editor — sumber sama */
  function renderDecoInto(el, i, isPreview){
    var deco = decos[i];
    el.innerHTML = "";
    if (deco.design === "polos") return;
    if (i === 0){
      makeCanvas(el, leatherPatternPainter(deco.design, deco.patternOpacity));
      return;
    }
    var isPhoto = deco.design === "foto" && deco.image;
    var design = findDesign(CARD_DESIGNS, deco.design);
    if (!isPhoto && design.id === "polos") return;
    if (isPhoto || design.src){
      var img = document.createElement("img");
      img.className = "deco-img"; img.alt = ""; img.draggable = false; img.decoding = "async";
      img.src = isPhoto ? deco.image : design.src;
      if (isPhoto) photoStyle(img, deco);
      el.appendChild(img);
    } else {
      var holder = document.createElement("div");
      holder.style.cssText = "position:absolute;inset:0";
      el.appendChild(holder);
      rasterize(holder, design.svg === "seigaiha" ? seigaihaSVG() : guillocheSVG(), 2);
    }
    if (!isPhoto && design.sparkle){
      var sp = document.createElement("span"); sp.className = "deco-sparkle";
      el.appendChild(sp);
    }
    var scrim = document.createElement("span");
    scrim.className = "deco-scrim";
    scrim.style.opacity = Math.max(0, Math.min(1, deco.overlay * 1.7));
    el.appendChild(scrim);
  }
  function applyDeco(i){ renderDecoInto(decoLayers[i], i); _persist(); }

  /* ---------- avatar Geng Avatar Hewan + gantelan dompet ----------
     Delapan avatar bergerak WebM transparan (Ruru, Koko, Kiko, Bimo,
     Pandi, Pipo, Boni, Wulan) dipilih per kartu cashless di editor Hias.
     Hanya avatar yang benar-benar terlihat yang
     bermain; yang tersembunyi di kantong, di luar layar (Slide
     maupun guliran halaman), sedang diseret, di belakang editor,
     saat fitur sembunyi aktif, tab tersembunyi, atau
     prefers-reduced-motion dijeda total lewat kelas .diam dan
     videonya dipause — tidak ada decode terbuang. Reduced-motion:
     video disembunyikan CSS dan gambar diamnya yang tampil.
     Gantelan: pendulum satu layer kecil, hanya transform rotate. */
  var avatarEls = cards.map(function(card){ return card.querySelector(".avatar"); });
  var pvAvatar = $id("pvAvatar");
  var editorOpen = false;
  var avatarState = new Array(N + 1).fill(null);
  function avatarVideoHTML(webm, poster){
    return '<video src="assets/dompet/' + webm + '" poster="assets/dompet/' + poster + '" ' +
      'loop muted playsinline webkit-playsinline preload="none" disablepictureinpicture ' +
      'tabindex="-1" aria-hidden="true"></video>' +
      '<img class="avatar-still" src="assets/dompet/' + poster + '" alt="" />';
  }
  /* delapan karakter yang bisa dipilih per kartu cashless di editor
     Hias; pilihan tersimpan per kartu (cardAvatar) dan berlaku di
     mode Kantong maupun Slide karena lencananya elemen yang sama.
     Bawaan tetap Hirogin=Ruru, Yuucho=Koko, PayPay=Kiko; dompet
     kulit (indeks 0) tanpa avatar. */
  var AVATARS = [
    { id:"ruru",  name:"Ruru",  desc:"Rubah penyihir",         webm:"ruru-bergerak-transparan.webm",  poster:"ruru-rubah-penyihir.webp" },
    { id:"koko",  name:"Koko",  desc:"Katak jamur",            webm:"koko-bergerak-transparan.webm",  poster:"koko-katak-jamur.webp" },
    { id:"kiko",  name:"Kiko",  desc:"Kucing koki",            webm:"kiko-bergerak-transparan.webm",  poster:"kiko-kucing-koki.webp" },
    { id:"bimo",  name:"Bimo",  desc:"Kelinci astronot",       webm:"bimo-bergerak-transparan.webm",  poster:"bimo-kelinci-astronot.webp" },
    { id:"pandi", name:"Pandi", desc:"Panda hoodie dinosaurus", webm:"pandi-bergerak-transparan.webm", poster:"pandi-panda-dino.webp" },
    { id:"pipo",  name:"Pipo",  desc:"Penguin kostum lebah",   webm:"pipo-bergerak-transparan.webm",  poster:"pipo-penguin-lebah.webp" },
    { id:"boni",  name:"Boni",  desc:"Beruang bajak laut",     webm:"boni-bergerak-transparan.webm",  poster:"boni-beruang-bajak-laut.webp" },
    { id:"wulan", name:"Wulan", desc:"Domba Santa",            webm:"wulan-bergerak-transparan.webm", poster:"wulan-domba-santa.webp" }
  ];
  var AVATAR_BY_ID = {};
  AVATARS.forEach(function(a){ AVATAR_BY_ID[a.id] = a; });
  var cardAvatar = WALLETS.map(function(w, i){
    if (i === 0) return null;
    return (PREFS.avatars || {})[w.id] || w.avatarDefault || "ruru";
  });
  function fillAvatar(el, av){
    el.classList.remove("tanpa-video");
    AVATARS.forEach(function(a){ el.classList.remove(a.id); });
    if (av){
      el.classList.add(av.id);
      el.innerHTML = avatarVideoHTML(av.webm, av.poster);
      wireAvatarVideo(el);
    } else el.innerHTML = "";
  }
  /* ganti karakter kartu i: lencana, ukuran, dan posisinya sama,
     isi video+posternya ditukar; main/diam dihitung ulang
     syncAvatars, jadi aturan terlihat-saja tetap berlaku */
  function applyCardAvatar(i){
    PREFS.avatars = PREFS.avatars || {}; PREFS.avatars[WALLETS[i].id] = cardAvatar[i]; savePrefs();
    var el = avatarEls[i];
    if (!el) return;
    fillAvatar(el, AVATAR_BY_ID[cardAvatar[i]]);
    avatarState[i] = null;
    syncAvatars();
  }
  /* peramban yang tidak bisa memutar WebM VP9 (atau berkasnya gagal
     dimuat) menampilkan gambar diamnya, bukan lencana kosong */
  function wireAvatarVideo(el){
    var v = el && el.querySelector("video");
    if (!v) return;
    if (!v.canPlayType || !v.canPlayType('video/webm; codecs="vp9"'))
      el.classList.add("tanpa-video");
    v.addEventListener("error", function(){ el.classList.add("tanpa-video"); }, true);
  }
  avatarEls.forEach(function(el){ if (el) wireAvatarVideo(el); });
  function setAvatarAnim(idx, el, anim){
    if (!el || avatarState[idx] === anim) return;
    avatarState[idx] = anim;
    el.classList.toggle("diam", !anim);
    var v = el.querySelector("video");
    if (v && !el.classList.contains("tanpa-video")){
      if (anim){
        v.muted = true;
        var p = v.play();
        if (p && p.catch) p.catch(function(){});
      } else v.pause();
    }
  }
  /* avatar yang tergulir keluar layar ikut dijeda */
  var avatarOnScreen = new Array(N + 1).fill(true);
  if ("IntersectionObserver" in window){
    var avatarIO = new IntersectionObserver(function(entries){
      var changed = false;
      entries.forEach(function(en){
        var idx = avatarEls.indexOf(en.target);
        if (idx < 0) idx = N;
        if (avatarOnScreen[idx] !== en.isIntersecting){
          avatarOnScreen[idx] = en.isIntersecting;
          changed = true;
        }
      });
      if (changed) syncAvatars();
    }, { threshold: 0.05 });
    avatarEls.forEach(function(el){ if (el) avatarIO.observe(el); });
    avatarIO.observe(pvAvatar);
  }
  /* reduced-motion yang berubah di tengah sesi langsung menjeda video
     (CSS menukar ke gambar diam) */
  var reducedMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMQ.addEventListener)
    reducedMQ.addEventListener("change", function(e){
      REDUCED = e.matches;
      syncAvatars();
    });
  function syncAvatars(){
    var frozen = REDUCED || document.hidden;
    for (var i = 0; i < N; i++){
      var show = false;
      if (!frozen && !editorOpen && avatarOnScreen[i]){
        if (mode === "slide"){
          if (!slideDrag && coverP < 0.02){ var off = i - slidePos; show = off > -1.15 && off < 0.45; }
        } else if (!drag && !pocketHidden){
          show = i === active && isOpen && blend > 0.35;
        }
      }
      setAvatarAnim(i, avatarEls[i], show);
    }
    setAvatarAnim(N, pvAvatar, !frozen && editorOpen && avatarOnScreen[N]);
  }
  /* pratinjau Hias memakai avatar bergerak yang sama persis dengan
     pilihan kartunya (ikut berganti saat pilihan diganti di editor);
     dompet kulit tanpa avatar */
  var pvAvatarKey = "";
  function setPreviewAvatar(i){
    var key = i + "|" + (cardAvatar[i] || "");
    if (pvAvatarKey === key) return;
    pvAvatarKey = key;
    fillAvatar(pvAvatar, AVATAR_BY_ID[cardAvatar[i]]);
    avatarState[N] = null;
  }
  document.addEventListener("visibilitychange", function(){
    charmPrev = null; charmPrevVel = null;
    syncAvatars();
  });

  var CHARMS = [
    { id:"tanpa", label:"Tanpa gantelan" },
    { id:"kompas", label:"Kompas" },
    { id:"kunci", label:"Kunci Kuningan" },
    { id:"jangkar", label:"Jangkar" },
    { id:"gigi", label:"Roda Gigi" },
    { id:"dadu", label:"Dadu" },
    { id:"koin", label:"Koin ¥500" },
    { id:"sakura", label:"Sakura" },
    { id:"torii", label:"Torii" },
    { id:"neko", label:"Maneki-neko" }
  ];
  var charmChoice = PREFS.charm || "kompas"; /* bawaan netral, bukan sakura */
  var charmWrap = $id("charmWrap");
  var charmPendulum = $id("charmPendulum");
  var pvCharmWrap = $id("pvCharmWrap");
  var pvCharmPendulum = $id("pvCharmPendulum");
  function charmBody(id, uid){
    if (id === "kompas" || id === "kunci" || id === "jangkar" || id === "gigi" || id === "dadu"){
      var defs = '<defs>' +
        '<linearGradient id="cb' + uid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#f2d49a"/><stop offset="52%" stop-color="#c49a58"/>' +
        '<stop offset="100%" stop-color="#7d5a26"/></linearGradient>' +
        '<linearGradient id="ci' + uid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#9aa4ab"/><stop offset="52%" stop-color="#5d666e"/>' +
        '<stop offset="100%" stop-color="#333a40"/></linearGradient>' +
        '<radialGradient id="cd' + uid + '" cx="40%" cy="34%" r="82%">' +
        '<stop offset="0%" stop-color="#fdf6e3"/><stop offset="78%" stop-color="#ecdcb8"/>' +
        '<stop offset="100%" stop-color="#d3ba8a"/></radialGradient></defs>';
      if (id === "kompas"){
        var ticks = "";
        for (var t = 0; t < 12; t++){
          var ta = t * Math.PI / 6, big = t % 3 === 0;
          ticks += '<line x1="' + (38 + (big ? 12.6 : 14.2) * Math.sin(ta)).toFixed(1) +
            '" y1="' + (72 - (big ? 12.6 : 14.2) * Math.cos(ta)).toFixed(1) +
            '" x2="' + (38 + 15.6 * Math.sin(ta)).toFixed(1) +
            '" y2="' + (72 - 15.6 * Math.cos(ta)).toFixed(1) +
            '" stroke="#6d5326" stroke-width="' + (big ? 1.7 : 1) + '" stroke-linecap="round"/>';
        }
        return defs +
          '<rect x="34.5" y="45" width="7" height="8" rx="2.4" fill="url(#cb' + uid + ')" stroke="#7d5a26" stroke-width="1.1"/>' +
          '<circle cx="38" cy="72" r="21" fill="url(#cb' + uid + ')" stroke="#6d4c1c" stroke-width="1.5"/>' +
          '<circle cx="38" cy="72" r="17.6" fill="url(#cd' + uid + ')" stroke="#a67c28" stroke-width="1.1"/>' +
          ticks +
          '<text x="38" y="61.5" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-size="7" font-weight="800" fill="#8a3b2a">N</text>' +
          '<polygon points="38,59 41.4,72 38,75.4 34.6,72" fill="#b3402e"/>' +
          '<polygon points="38,85 41.4,72 38,68.6 34.6,72" fill="#39424a"/>' +
          '<circle cx="38" cy="72" r="3" fill="url(#cb' + uid + ')" stroke="#6d4c1c" stroke-width="1"/>' +
          '<path d="M24.5 61 A17.5 17.5 0 0 1 35 55.2" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>';
      }
      if (id === "kunci"){
        return defs + '<g transform="rotate(7 38 72)">' +
          '<circle cx="38" cy="59" r="10.5" fill="none" stroke="url(#cb' + uid + ')" stroke-width="5.2"/>' +
          '<circle cx="38" cy="59" r="10.5" fill="none" stroke="#6d4c1c" stroke-width="5.2" opacity=".28" stroke-dasharray="3 63" stroke-dashoffset="-38"/>' +
          '<path d="M30.8 52.6 A10.5 10.5 0 0 1 38 48.6" fill="none" stroke="#fff3d6" stroke-width="2" stroke-linecap="round" opacity=".75"/>' +
          '<rect x="35.4" y="66" width="5.2" height="27" rx="2.4" fill="url(#cb' + uid + ')" stroke="#7d5a26" stroke-width="1.1"/>' +
          '<rect x="33.6" y="70" width="8.8" height="4.6" rx="2" fill="url(#cb' + uid + ')" stroke="#7d5a26" stroke-width="1.1"/>' +
          '<path d="M40.6 82.5 L49 82.5 L49 87.4 L44.6 87.4 L44.6 90.6 L49 90.6 L49 95 L40.6 95 Z" fill="url(#cb' + uid + ')" stroke="#7d5a26" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<line x1="37.2" y1="76" x2="37.2" y2="92" stroke="#fff3d6" stroke-width="1.5" stroke-linecap="round" opacity=".65"/></g>';
      }
      if (id === "jangkar"){
        return defs +
          '<circle cx="38" cy="53" r="5.4" fill="none" stroke="url(#ci' + uid + ')" stroke-width="3.4"/>' +
          '<path d="M30.6 61.5 L45.4 61.5" stroke="url(#ci' + uid + ')" stroke-width="4.6" stroke-linecap="round"/>' +
          '<circle cx="29.4" cy="61.5" r="3" fill="url(#ci' + uid + ')" stroke="#2c3339" stroke-width="1"/>' +
          '<circle cx="46.6" cy="61.5" r="3" fill="url(#ci' + uid + ')" stroke="#2c3339" stroke-width="1"/>' +
          '<path d="M38 57 L38 88" stroke="url(#ci' + uid + ')" stroke-width="5.4" stroke-linecap="round"/>' +
          '<path d="M17.5 74 Q19 90.5 38 91.5 Q57 90.5 58.5 74" fill="none" stroke="url(#ci' + uid + ')" stroke-width="5.4" stroke-linecap="round"/>' +
          '<path d="M17.5 66.5 L24.5 76.5 L12.8 77.8 Z" fill="url(#ci' + uid + ')" stroke="#2c3339" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<path d="M58.5 66.5 L51.5 76.5 L63.2 77.8 Z" fill="url(#ci' + uid + ')" stroke="#2c3339" stroke-width="1.1" stroke-linejoin="round"/>' +
          '<path d="M36.4 60 L36.4 86" stroke="#e8eef2" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>' +
          '<path d="M22 83.5 Q27 88.8 35 89.8" fill="none" stroke="#e8eef2" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>';
      }
      if (id === "gigi"){
        var gear = "", teeth = 9, R1 = 21, R2 = 16.4;
        for (var g = 0; g < teeth; g++){
          var a0 = g * 2 * Math.PI / teeth;
          [[0, R2], [0.16, R2], [0.30, R1], [0.58, R1], [0.72, R2]].forEach(function(pt){
            var aa = a0 + pt[0] * 2 * Math.PI / teeth;
            gear += (gear ? "L" : "M") + (38 + pt[1] * Math.cos(aa)).toFixed(1) + " " +
                    (72 + pt[1] * Math.sin(aa)).toFixed(1);
          });
        }
        var bolts = "";
        for (var bn = 0; bn < 5; bn++){
          var ba = bn * 2 * Math.PI / 5 - Math.PI / 2;
          bolts += '<circle cx="' + (38 + 11.4 * Math.cos(ba)).toFixed(1) + '" cy="' +
            (72 + 11.4 * Math.sin(ba)).toFixed(1) + '" r="2.1" fill="#4a3a20"/>';
        }
        return defs +
          '<path d="' + gear + 'Z" fill="url(#cb' + uid + ')" stroke="#6d4c1c" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<circle cx="38" cy="72" r="14.6" fill="none" stroke="#7d5a26" stroke-width="1.2" opacity=".65"/>' +
          bolts +
          '<circle cx="38" cy="72" r="6.4" fill="#3a2c14" stroke="#7d5a26" stroke-width="1.4"/>' +
          '<circle cx="38" cy="72" r="3.4" fill="url(#ci' + uid + ')" stroke="#2c3339" stroke-width="1"/>' +
          '<path d="M24 60 A16.5 16.5 0 0 1 33 56.4" fill="none" stroke="#fff3d6" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>';
      }
      /* dadu besi gelap, mata kuningan */
      var pips = [[27.5,65.5],[41.5,65.5],[34.5,72.5],[27.5,79.5],[41.5,79.5]].map(function(pt){
        return '<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="3.6" fill="url(#cb' + uid + ')" stroke="#6d4c1c" stroke-width=".9"/>' +
               '<circle cx="' + (pt[0]-1.1) + '" cy="' + (pt[1]-1.2) + '" r="1.1" fill="#fff3d6" opacity=".8"/>';
      }).join("");
      return defs + '<g transform="rotate(-8 38 72)">' +
        '<path d="M20 58 L27 50.5 L56 50.5 L49 58 Z" fill="#6b747c" stroke="#2c3339" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M49 58 L56 50.5 L56 79.5 L49 87 Z" fill="#454e56" stroke="#2c3339" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<rect x="20" y="58" width="29" height="29" rx="5" fill="url(#ci' + uid + ')" stroke="#232a30" stroke-width="1.4"/>' +
        '<rect x="23" y="61" width="23" height="23" rx="3.6" fill="none" stroke="#e8eef2" stroke-width="1" opacity=".28"/>' +
        pips +
        '</g>';
    }
    if (id === "koin"){
      return '<defs><radialGradient id="ck' + uid + '" cx="38%" cy="32%" r="80%">' +
        '<stop offset="0%" stop-color="#f6d98a"/><stop offset="60%" stop-color="#e8b84b"/>' +
        '<stop offset="100%" stop-color="#b98a2e"/></radialGradient>' +
        '<radialGradient id="cs' + uid + '" cx="38%" cy="32%" r="80%">' +
        '<stop offset="0%" stop-color="#eef2f4"/><stop offset="60%" stop-color="#c3ced4"/>' +
        '<stop offset="100%" stop-color="#8d9aa2"/></radialGradient></defs>' +
        '<circle cx="38" cy="72" r="21" fill="url(#cs' + uid + ')" stroke="#7d8a92" stroke-width="1.4"/>' +
        '<circle cx="38" cy="72" r="14.5" fill="url(#ck' + uid + ')" stroke="#a67c28" stroke-width="1.2"/>' +
        '<text x="38" y="77.5" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-size="12.5" font-weight="700" fill="#7d5a14">500</text>' +
        '<circle cx="38" cy="60.5" r="1.6" fill="#7d5a14" opacity=".65"/>' +
        '<path d="M24 60 A17 17 0 0 1 38 53" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>';
    }
    if (id === "sakura"){
      var petals = "";
      for (var k = 0; k < 5; k++){
        petals += '<path d="M38 72 C30.5 62 30.5 53.5 34.6 49.4 L38 53.6 L41.4 49.4 C45.5 53.5 45.5 62 38 72 Z" ' +
          'fill="#f4aec8" stroke="#d97ba3" stroke-width="1.5" transform="rotate(' + (k * 72) + ' 38 72)"/>';
      }
      var stamens = "";
      for (var s = 0; s < 6; s++){
        var a = s * 1.047 + 0.4;
        stamens += '<line x1="38" y1="72" x2="' + (38 + 6.4 * Math.cos(a)).toFixed(1) + '" y2="' +
          (72 + 6.4 * Math.sin(a)).toFixed(1) + '" stroke="#d97ba3" stroke-width="1.3"/>' +
          '<circle cx="' + (38 + 6.8 * Math.cos(a)).toFixed(1) + '" cy="' + (72 + 6.8 * Math.sin(a)).toFixed(1) +
          '" r="1.5" fill="#f9d976"/>';
      }
      return petals + '<circle cx="38" cy="72" r="5" fill="#fbe3ee"/>' + stamens +
        '<circle cx="38" cy="72" r="2.4" fill="#e58cae"/>';
    }
    if (id === "torii"){
      return '<g fill="#c94f38" stroke="#93331f" stroke-width="1.3" stroke-linejoin="round">' +
        '<path d="M13 54 Q38 47 63 54 L61 60 Q38 54.5 15 60 Z"/>' +
        '<rect x="19" y="64" width="38" height="4.6" rx="1.6"/>' +
        '<path d="M23 60 L27.5 60 L26.6 92 L21.8 92 Z"/>' +
        '<path d="M48.5 60 L53 60 L54.2 92 L49.4 92 Z"/>' +
        '<rect x="36.2" y="60" width="3.6" height="8.6"/>' +
        '<rect x="20" y="90.5" width="9" height="3.6" rx="1.4"/>' +
        '<rect x="47" y="90.5" width="9" height="3.6" rx="1.4"/></g>' +
        '<path d="M16 55.5 Q38 49.5 60 55.5" fill="none" stroke="#f0a08c" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>';
    }
    /* maneki-neko */
    return '<ellipse cx="38" cy="82" rx="15" ry="12" fill="#fdfaf4" stroke="#d8cbb8" stroke-width="1.4"/>' +
      '<path d="M50 76 Q58 66 56 54" fill="none" stroke="#fdfaf4" stroke-width="8.5" stroke-linecap="round"/>' +
      '<path d="M50 76 Q58 66 56 54" fill="none" stroke="#d8cbb8" stroke-width="8.5" stroke-linecap="round" opacity=".35"/>' +
      '<circle cx="56" cy="52" r="6" fill="#fdfaf4" stroke="#d8cbb8" stroke-width="1.4"/>' +
      '<path d="M53 49.5 L53 54 M56 48.8 L56 53.4 M59 49.5 L59 54" stroke="#e8a7b8" stroke-width="1.3" stroke-linecap="round"/>' +
      '<circle cx="38" cy="64" r="14.5" fill="#fdfaf4" stroke="#d8cbb8" stroke-width="1.4"/>' +
      '<path d="M27 55 L28.5 45 L36 51 Z" fill="#fdfaf4" stroke="#d8cbb8" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M49 55 L47.5 45 L40 51 Z" fill="#fdfaf4" stroke="#d8cbb8" stroke-width="1.3" stroke-linejoin="round"/>' +
      '<path d="M29.6 52.6 L30.4 47.8 L34 51 Z" fill="#f2b8c6"/>' +
      '<path d="M46.4 52.6 L45.6 47.8 L42 51 Z" fill="#f2b8c6"/>' +
      '<ellipse cx="46" cy="57" rx="4.6" ry="3.6" fill="#e8b84b" opacity=".85"/>' +
      '<path d="M29 63 Q31.5 60.8 34 63 M42 63 Q44.5 60.8 47 63" fill="none" stroke="#2b1c12" stroke-width="1.7" stroke-linecap="round"/>' +
      '<path d="M36.4 67 L39.6 67 L38 69.2 Z" fill="#e87a8a"/>' +
      '<path d="M34.6 70.6 Q38 73 41.4 70.6" fill="none" stroke="#2b1c12" stroke-width="1.5" stroke-linecap="round"/>' +
      '<rect x="28" y="76" width="20" height="4.4" rx="2.2" fill="#d95f4b"/>' +
      '<circle cx="38" cy="82.5" r="3.6" fill="#e8b84b" stroke="#b98a2e" stroke-width="1.1"/>' +
      '<ellipse cx="27" cy="88" rx="6.4" ry="8" fill="#e8b84b" stroke="#b98a2e" stroke-width="1.3" transform="rotate(-14 27 88)"/>' +
      '<path d="M24.4 84.4 L27 87 L29.6 84.4 M27 87 L27 91.4 M24.8 88.6 L29.2 88.6" stroke="#8a6414" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
  }
  function charmSVG(id, uid){
    var chain = "";
    for (var y = 21; y <= 41; y += 5){
      chain += '<circle cx="38" cy="' + y + '" r="2.6" fill="none" stroke="#c9a05e" stroke-width="1.7"/>';
    }
    return '<svg viewBox="0 0 76 100" aria-hidden="true">' +
      '<ellipse cx="41" cy="76" rx="19" ry="20" fill="rgba(0,0,0,.22)"/>' +
      '<circle cx="38" cy="13" r="7" fill="none" stroke="#c9a05e" stroke-width="3"/>' +
      '<path d="M33.5 8.5 A6.4 6.4 0 0 1 40 6.8" fill="none" stroke="#f2d49a" stroke-width="1.8" stroke-linecap="round"/>' +
      chain +
      '<circle cx="38" cy="46.5" r="3.6" fill="none" stroke="#c9a05e" stroke-width="2"/>' +
      charmBody(id, uid) + "</svg>";
  }
  function applyCharm(){
    var off = charmChoice === "tanpa";
    charmPendulum.innerHTML = off ? "" : charmSVG(charmChoice, "a");
    pvCharmPendulum.innerHTML = off ? "" : charmSVG(charmChoice, "b");
    charmWrap.style.display = off ? "none" : "";
    pvCharmWrap.hidden = off;
    if (off){ charmAngle = 0; charmVel = 0; charmLastT = ""; charmPendulum.style.transform = ""; }
  }
  var charmAngle = 0, charmVel = 0, charmPrev = null, charmPrevVel = null;
  var charmAccel = { x:0, y:0 }, charmLastT = "";
  function charmImpulse(v){
    if (REDUCED || charmChoice === "tanpa") return;
    charmVel = clamp(charmVel + v, -3.2, 3.2);
  }
  /* pendulum: percepatan titik gantung (dompet ditarik/digeser) mengayun
     bandul; redaman membuatnya reda sendiri lalu berhenti total */
  function charmStep(wx, wy, dt){
    if (charmChoice === "tanpa" || REDUCED){
      if (charmLastT !== ""){
        charmLastT = ""; charmPendulum.style.transform = ""; charmPendulum.style.willChange = "";
      }
      charmAngle = 0; charmVel = 0; charmPrev = null; charmPrevVel = null;
      return false;
    }
    if (!(dt > 0)) dt = 0.016;
    var ax = 0, ay = 0;
    if (charmPrev){
      var vx = clamp((wx - charmPrev.x) / dt, -4000, 4000);
      var vy = clamp((wy - charmPrev.y) / dt, -4000, 4000);
      if (charmPrevVel){
        ax = clamp((vx - charmPrevVel.x) / dt, -3200, 3200);
        ay = clamp((vy - charmPrevVel.y) / dt, -3200, 3200);
      }
      charmPrevVel = { x:vx, y:vy };
    } else charmPrevVel = null;
    charmPrev = { x:wx, y:wy };
    charmAccel.x += (ax - charmAccel.x) * 0.35;
    charmAccel.y += (ay - charmAccel.y) * 0.35;
    var L = 58;
    var acc = -((1150 + clamp(charmAccel.y, -900, 900)) / L) * Math.sin(charmAngle)
              - (charmAccel.x / L) * Math.cos(charmAngle)
              - 1.15 * charmVel;
    /* tarikan vertikal dari kantong: bandul tertinggal berlawanan arah */
    if (mode === "kantong" && charmPrevVel)
      acc += clamp(-charmPrevVel.y * 0.0011, -1.4, 1.4) + ry[0] * 0.3;
    charmVel += acc * dt;
    charmAngle += charmVel * dt;
    if (charmAngle > 0.28){ charmAngle = 0.28; charmVel *= -0.35; }
    if (charmAngle < -0.28){ charmAngle = -0.28; charmVel *= -0.35; }
    var swinging = Math.abs(charmAngle) > 0.0016 || Math.abs(charmVel) > 0.012;
    if (!swinging){ charmAngle = 0; charmVel = 0; }
    var t = swinging ? "rotate(" + (charmAngle * 57.2958).toFixed(2) + "deg)" : "";
    if (t !== charmLastT){
      charmLastT = t;
      charmPendulum.style.transform = t;
      charmPendulum.style.willChange = t ? "transform" : "";
    }
    return swinging;
  }
  applyCharm();

  var stage = $id("stage");
  var totalEl = $id("total");
  var detailEl = $id("detail");
  var pocketEl = $id("pocket");
  var pocketMaskEl = $id("pocketMask");
  var mouthEl = $id("mouth");
  var footHint = $id("footHint");
  var billsEl = $id("bills");
  var cashShift = 0, cashVel = 0, cashTarget = 0;
  var coinEls = Array.prototype.slice.call(root.querySelectorAll(".card.hidup .coin"));
  var zipClosedEl = root.querySelector(".card.hidup .zip-closed");
  var zipSliderEl = root.querySelector(".card.hidup .zip-slider");
  /* transform dasar koin sama dengan CSS; tenggelamnya menambah px ke Y.
     Urutan tenggelam kanan-ke-kiri mengikuti slider yang menutup:
     500 dulu, lalu 100, 10, terakhir 50. */
  var COIN_SINK = {
    "500":{ base:"translate(-50%, calc(-78% + ", rot:")) rotate(7deg)", a:0.44, b:0.64, fr:0.155 },
    "100":{ base:"translate(-50%, calc(-84% + ", rot:")) rotate(-5deg)", a:0.52, b:0.72, fr:0.135 },
    "10":{ base:"translate(-50%, calc(-76% + ", rot:")) rotate(6deg)", a:0.60, b:0.80, fr:0.145 },
    "50":{ base:"translate(-50%, calc(-80% + ", rot:")) rotate(-9deg)", a:0.68, b:0.88, fr:0.125 }
  };
  function coverPhase(a, b){
    var t = clamp((coverP - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  var lastCoverKey = "";
  function applyCoverVisuals(){
    var key = Math.round(coverP * 1000) + "," + Math.round(cardW) + "," + mode +
              (coverDur > 0 ? ",a" : "");
    if (key === lastCoverKey) return;
    lastCoverKey = key;
    /* zipper menutup: slider berjalan ke kiri sampai menempel end-stop,
       lapisan tertutup terungkap di belakangnya lewat clip */
    var zipP = coverPhase(0.50, 0.96);
    var startX = cardW * 0.625, endX = 34;
    var sliderX = lerp(startX, endX, zipP);
    zipSliderEl.style.transform = "translateX(" + (sliderX - startX).toFixed(1) + "px)";
    zipClosedEl.style.clipPath = "inset(0 0 0 " + sliderX.toFixed(1) + "px)";
    coinEls.forEach(function(el){
      var c = COIN_SINK[el.getAttribute("data-coin")];
      if (!c) return;
      var sink = coverPhase(c.a, c.b) * cardW * c.fr * 0.98;
      el.style.transform = sink < 0.05 ? "" :
        c.base + sink.toFixed(1) + "px" + c.rot;
    });
    /* uang kertas tenggelam DAN memudar habis: sudut lembaran yang
       lebih lebar dari dompet tidak boleh mengintip di kanan atas
       saat keadaan tutup (temuan ponsel Gmr 19 Des 22:52) */
    var billFade = mode === "slide" ? 1 - coverPhase(0.55, 0.92) : 1;
    billsEl.style.opacity = billFade.toFixed(3);
    billsEl.style.visibility = billFade < 0.02 ? "hidden" : "visible";
    var wc = coverDur > 0 ? "transform" : "";
    zipSliderEl.style.willChange = wc;
    coinEls.forEach(function(el){ el.style.willChange = wc; });
    if (mode === "slide"){
      /* panel mutasi + titik indikator memudar, panggung menyusut
         menyusul: hasil akhir hanya muka Dompet Hidup */
      var fade = 1 - coverPhase(0, 0.30);
      /* rincian Slide digambar slideFrame (fade sampul x buka-tutup) */
      var dots = $id("dots");
      if (dots){
        dots.style.opacity = fade.toFixed(3);
        dots.style.visibility = fade < 0.02 ? "hidden" : "visible";
        dots.style.pointerEvents = fade > 0.6 ? "auto" : "none";
      }
    }
  }
  /* ---------- pergantian mata uang beranimasi ----------
     Uang lama MASUK dulu: lembaran tenggelam ke bibir dompet, koin
     tenggelam berurutan ke celah zipper, slider zipper menutup
     sebagian. Di titik tersembunyi saldo/format/nama + tekstur
     prerender ditukar, lalu uang mata uang terpilih KELUAR lagi
     dengan sedikit overshoot pegas. Total ±1 detik, transform/clip
     saja. Sembunyi / reduced-motion: ganti langsung tanpa animasi. */
  var swapShift = 0, cashSwap = null, pendingCash = null;
  var COIN_SWAP_DELAY = { "500":0, "100":0.12, "10":0.24, "50":0.36 };
  function applySwapVisuals(amount){
    swapShift = amount * 50;
    coinEls.forEach(function(el){
      var c = COIN_SINK[el.getAttribute("data-coin")];
      if (!c) return;
      var delay = COIN_SWAP_DELAY[el.getAttribute("data-coin")] || 0;
      var ca = clamp((amount - delay) / (1 - delay), 0, 1);
      ca = ca * ca * (3 - 2 * ca);
      var sink = Math.max(coverPhase(c.a, c.b), ca) * cardW * c.fr * 0.98;
      el.style.transform = sink < 0.05 ? "" :
        c.base + sink.toFixed(1) + "px" + c.rot;
      el.style.willChange = cashSwap ? "transform" : "";
    });
    var zipAmt = clamp((amount - 0.22) / 0.78, 0, 1);
    zipAmt = zipAmt * zipAmt * (3 - 2 * zipAmt);
    var startX = cardW * 0.625, endX = 34;
    var sliderX = lerp(startX, endX, coverPhase(0.50, 0.96));
    sliderX = lerp(sliderX, endX, zipAmt * 0.5); /* menutup sebagian saja */
    zipSliderEl.style.transform = "translateX(" + (sliderX - startX).toFixed(1) + "px)";
    zipClosedEl.style.clipPath = "inset(0 0 0 " + sliderX.toFixed(1) + "px)";
    zipSliderEl.style.willChange = cashSwap ? "transform" : "";
  }
  function endCashSwap(){
    cashSwap = null; swapShift = 0;
    lastCoverKey = ""; applyCoverVisuals(); /* koin/zipper persis semula */
    if (pendingCash && pendingCash !== CASH_CUR){
      var next = pendingCash; pendingCash = null; setCash(next);
    } else pendingCash = null;
  }
  function finishCashSwap(){
    if (!cashSwap) return;
    var to = cashSwap.to, swapped = cashSwap.swapped;
    cashSwap = null; swapShift = 0; pendingCash = null;
    if (!swapped) applyCashData(to);
    lastCoverKey = ""; applyCoverVisuals();
  }
  function updateCashSwap(now){
    if (!cashSwap) return false;
    var sw = cashSwap;
    if (sw.phase === "in"){
      var t = clamp((now - sw.start) / 430, 0, 1);
      applySwapVisuals(t * t * (3 - 2 * t));
      if (t >= 1 && !sw.swapped){
        sw.swapped = true; sw.phase = "wait"; sw.waitStart = now;
        applyCashData(sw.to, function(){
          if (cashSwap === sw && sw.phase === "wait"){
            sw.phase = "out"; sw.outStart = performance.now(); wake();
          }
        });
      }
    } else if (sw.phase === "wait"){
      applySwapVisuals(1);
      if (now - sw.waitStart > 320){ sw.phase = "out"; sw.outStart = now; }
    } else {
      var s = clamp((now - sw.outStart) / 540, 0, 1);
      var eased = 1 - Math.pow(1 - s, 3);
      var amount = (1 - eased) -
        0.16 * Math.sin(Math.PI * Math.pow(s, 0.75)) * (1 - s * 0.55);
      applySwapVisuals(s >= 1 ? 0 : amount);
      if (s >= 1){ endCashSwap(); return false; }
    }
    return true;
  }
  function startCover(to){
    coverFrom = coverP; coverTo = to; coverStart = performance.now();
    coverCharmDone = false;
    if (REDUCED){ coverP = to; coverDur = 0; }
    else coverDur = Math.max(240, 1250 * Math.abs(to - coverP));
    lastCoverKey = "";
    applyCoverVisuals();
    wake();
  }
  function resetCover(v){
    coverP = v; coverFrom = v; coverTo = v; coverDur = 0;
    lastCoverKey = "";
    applyCoverVisuals();
  }
  var stripBtns = cards.map(function(card){
    var b = document.createElement("button");
    b.type = "button"; b.className = "stripbtn";
    b.setAttribute("aria-label", card.getAttribute("data-label"));
    stage.appendChild(b);
    return b;
  });

  /* kancing kuningan polos HANYA di dompet kulit: mode Slide satu
     tombol di lapisan segeometri Dompet Hidup, transform-nya disalin
     dari dompetnya tiap frame, z di atas stripBtn; mode Kantong
     tombol ini tidak pernah hidup — kancingnya hanya di atas tengah
     muka kantong depan (#pocketSnap). Kartu cashless tanpa tombol —
     lapisannya kosong agar indeks transform tetap sama. */
  var pocketSnap = $id("pocketSnap");
  cards.forEach(function(card, i){
    var b = card.querySelector(".bal");
    if (b) b.textContent = walletFmt(i, walletBalance(i));
    card.setAttribute("data-label", WALLETS[i].name + ", saldo " +
      walletFmt(i, walletBalance(i)) + ". Ketuk atau tarik untuk mengangkat.");
    var av = card.querySelector(".avatar");
    if (av && i > 0) fillAvatar(av, AVATAR_BY_ID[cardAvatar[i]]);
  });
  var balEls = cards.map(function(card){ return card.querySelector(".bal"); });
  var numEls = cards.map(function(card){ return card.querySelector(".num"); });
  var balOrig = balEls.map(function(el){ return el ? el.textContent : ""; });
  var numOrig = numEls.map(function(el){ return el ? el.textContent : ""; });
  var snapLayers = cards.map(function(card, i){
    var layer = document.createElement("div");
    layer.className = "snaplayer" + (i === 0 ? " leather" : "");
    layer.setAttribute("aria-hidden", "true");
    if (i !== 0){ stage.appendChild(layer); layer._btn = null; return layer; }
    var b = document.createElement("button");
    b.type = "button"; b.className = "snap-btn"; b.tabIndex = -1;
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", "Sembunyikan semua kartu ke dalam Dompet Hidup");
    b.innerHTML = '<span class="snap-face"></span>';
    layer.appendChild(b);
    stage.appendChild(layer);
    layer._btn = b;
    var downPos = null;
    /* tombol tidak ikut menyeret kartu: sentuhannya berhenti di sini,
       dan geseran yang berakhir di tombol tidak dianggap ketukan */
    b.addEventListener("pointerdown", function(e){
      e.stopPropagation();
      downPos = { x:e.clientX, y:e.clientY };
    });
    b.addEventListener("click", function(e){
      e.stopPropagation();
      if (downPos && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 9) return;
      setPocketHidden(!pocketHidden);
    });
    return layer;
  });

  /* kancing jepret POLOS dilukis SEKALI ke canvas tekstur tajam
     (3x di dompet, lebih besar di contoh pemilih; seret hanya
     memindah layer): bevel bersorot tepi, lekukan tengah berbayang,
     cahaya satu arah dari kiri atas searah cahaya dompet, aus halus,
     bayangan kontak lembut. Tanpa ukiran mata, tanpa lingkaran garis
     putus, duduk langsung di kulit kosong atas tengah bersih dari
     jahitan. Keadaan sembunyi dilukis ulang tertekan: lebih gelap,
     lekukan lebih dalam, bayangan kontak menyusut — untuk semua
     bahan. Delapan bahan pilihan Gmr; yang terpasang Besi Hitam
     sesuai pilihan Gmr. Kuningan Antik tetap tersedia di pemilih
     (patina hangat harmonis kulitnya — kantong cokelat lebih
     hangat, Dompet Hidup oxblood sedikit kemerahan). */
  var SNAP_MATS = [
    { id:"antik", label:"Kuningan Antik", desc:"Patina hangat sewarna kulit", kind:"metal",
      bodyOx:["#e0ba87","#bd9257","#8f6a36","#5d421e","#43300f"],
      bodyOxP:["#c9a26b","#a67c44","#7d5a2c","#5d421e","#43300f"],
      bodyBr:["#e6c28c","#c49a5c","#97713a","#63471f","#483410"],
      bodyBrP:["#cfa96f","#ae8448","#84602f","#63471f","#483410"],
      dish:["#a87f45","#8f6a36","#77571f"], dishP:["#8a652f","#75531f","#5d421a"],
      dim:["#86602c","#543c14"], dimP:["#6d4e1e","#543c14"],
      patina:"84,54,22", patinaN:26, patinaA:0.11,
      spec:"255,248,224", specA:0.6, bevelHi:"255,242,208", bevelLo:"40,26,6",
      wallDark:"52,36,10", wallHi:"255,238,200",
      scratchHi:"255,240,205", scratchLo:"70,48,16", scratches:34 },
    { id:"terang", label:"Kuningan Terang", desc:"Dipoles cerah mengkilap", kind:"metal",
      body:["#ffecb4","#f2cd72","#dda93f","#b07f24","#7d5a14"],
      dish:["#e9bd5c","#d3a23a","#b07f24"], dim:["#c08f2c","#8a6418"],
      patina:"140,100,30", patinaN:7, patinaA:0.05,
      spec:"255,252,235", specA:0.85, bevelHi:"255,250,220", bevelLo:"90,64,10",
      wallDark:"110,80,16", wallHi:"255,246,205",
      scratchHi:"255,252,230", scratchLo:"140,104,28", scratches:22 },
    { id:"tembaga", label:"Tembaga", desc:"Merah tembaga hangat", kind:"metal",
      body:["#f8bd94","#e58f5f","#c66c42","#93482a","#652d18"],
      dish:["#d67f52","#bc6038","#93482a"], dim:["#a35430","#6e341c"],
      patina:"96,44,24", patinaN:20, patinaA:0.10,
      spec:"255,240,226", specA:0.62, bevelHi:"255,232,210", bevelLo:"74,34,16",
      wallDark:"84,38,18", wallHi:"255,228,200",
      scratchHi:"255,238,218", scratchLo:"110,52,26", scratches:30 },
    { id:"perunggu", label:"Perunggu Gelap", desc:"Cokelat perunggu tua", kind:"metal",
      body:["#c39a66","#9c7647","#77572f","#523a1c","#38260f"],
      dish:["#8a653a","#6d4e28","#523a1c"], dim:["#5f4423","#3c2a12"],
      patina:"52,36,16", patinaN:30, patinaA:0.13,
      spec:"255,240,214", specA:0.45, bevelHi:"255,236,200", bevelLo:"34,22,8",
      wallDark:"40,28,10", wallHi:"255,232,190",
      scratchHi:"255,238,205", scratchLo:"52,36,14", scratches:34 },
    { id:"besi", label:"Besi Hitam", desc:"Hitam matte metalik — pilihanmu", kind:"metal",
      body:["#7d8287","#565b60","#3a3e42","#26292c","#16181a"],
      dish:["#4a4f54","#363a3e","#26292c"], dim:["#2e3236","#1a1c1e"],
      patina:"18,20,22", patinaN:22, patinaA:0.12,
      spec:"235,242,248", specA:0.38, bevelHi:"220,230,238", bevelLo:"8,9,10",
      wallDark:"10,11,12", wallHi:"205,216,224",
      scratchHi:"215,224,230", scratchLo:"12,13,14", scratches:36 },
    { id:"nikel", label:"Nikel Perak", desc:"Perak satin bersih", kind:"metal",
      body:["#f6f8f9","#d9dfe3","#b6c0c7","#8a979f","#626f78"],
      dish:["#c7d0d6","#a9b6be","#8a979f"], dim:["#97a6ae","#6d7c85"],
      patina:"110,124,132", patinaN:9, patinaA:0.06,
      spec:"255,255,255", specA:0.8, bevelHi:"255,255,255", bevelLo:"70,84,92",
      wallDark:"84,98,106", wallHi:"255,255,255",
      scratchHi:"255,255,255", scratchLo:"120,134,142", scratches:24 },
    { id:"kulit", label:"Bungkus Kulit", desc:"Terbungkus kulit sewarna dompet", kind:"leather",
      bodyOx:["#7d4c54","#633a42","#4c2c33","#372025","#26161a"],
      bodyBr:["#86582f","#6b4423","#513218","#3a2410","#2a180a"],
      dishOx:["#5d363e","#4c2c33","#372025"], dishBr:["#5f3c1e","#513218","#3a2410"],
      dimOx:["#452830","#2c1a1f"], dimBr:["#462b14","#2e1c0c"],
      grainDark:"20,10,6", grainLite:"255,226,200",
      spec:"255,232,210", specA:0.20, bevelHi:"255,226,200", bevelLo:"24,12,8",
      wallDark:"26,14,10", wallHi:"255,226,200",
      scratchHi:"255,232,210", scratchLo:"30,16,10", scratches:12 },
    { id:"kayu", label:"Kayu", desc:"Kayu cokelat berurat halus", kind:"wood",
      body:["#b98a52","#9c6f3c","#7d5529","#5b3c1a","#402a10"],
      dish:["#8a6234","#735026","#5b3c1a"], dim:["#66461f","#472e12"],
      grainDark:"62,40,16", grainLite:"232,196,140",
      spec:"255,242,220", specA:0.26, bevelHi:"255,238,210", bevelLo:"48,32,12",
      wallDark:"54,36,14", wallHi:"255,238,210",
      scratchHi:"255,240,215", scratchLo:"70,46,18", scratches:10 }
  ];
  var snapChoice = PREFS.snap || "besi"; /* pilihan Gmr: Besi Hitam terpasang sejak dibuka; bertahan pindah mode */
  function snapMat(id){
    for (var i = 0; i < SNAP_MATS.length; i++) if (SNAP_MATS[i].id === id) return SNAP_MATS[i];
    return SNAP_MATS[0];
  }
  var snapCanvases = [pocketSnap, snapLayers[0]._btn].map(function(btn){
    var cv = document.createElement("canvas");
    cv.width = 102; cv.height = 102; cv.setAttribute("aria-hidden", "true");
    btn.querySelector(".snap-face").appendChild(cv);
    return cv;
  });
  function paintSnap(cv, oxblood, pressed, matId){
    var m = snapMat(matId || snapChoice);
    var ctx = cv.getContext("2d"), S = cv.width / 34, cx = 17 * S, cy = 16.6 * S, R = 13.4 * S;
    ctx.clearRect(0, 0, cv.width, cv.height);
    var seed = (oxblood ? 731 : 417) + m.id.length * 131;
    function rnd(){ seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    /* bayangan kontak lembut di kulit, menyusut saat tertekan */
    var sh = ctx.createRadialGradient(cx + 1.2 * S, cy + (pressed ? 1.6 : 2.6) * S, R * 0.55,
                                      cx + 1.2 * S, cy + (pressed ? 1.6 : 2.6) * S, R * 1.22);
    sh.addColorStop(0, "rgba(12,6,2," + (pressed ? 0.5 : 0.42) + ")");
    sh.addColorStop(0.72, "rgba(12,6,2,0.22)");
    sh.addColorStop(1, "rgba(12,6,2,0)");
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.arc(cx + 1.2 * S, cy + (pressed ? 1.6 : 2.6) * S, R * 1.22, 0, 7); ctx.fill();
    /* badan cakram: gradasi cahaya satu arah dari kiri atas */
    var stops = pressed && oxblood && m.bodyOxP ? m.bodyOxP
      : pressed && !oxblood && m.bodyBrP ? m.bodyBrP
      : oxblood && m.bodyOx ? m.bodyOx
      : !oxblood && m.bodyBr ? m.bodyBr : m.body;
    if (m.kind === "leather") stops = stops.map(T); /* bungkus sewarna kulit tema */
    var body = ctx.createRadialGradient(cx - R * 0.42, cy - R * 0.48, R * 0.12, cx, cy, R * 1.05);
    body.addColorStop(0, stops[0]);
    body.addColorStop(0.38, stops[1]);
    body.addColorStop(0.72, stops[2]);
    body.addColorStop(0.92, stops[3]);
    body.addColorStop(1, stops[4]);
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    /* pantulan lingkungan sangat halus dari kulit di kanan bawah */
    var refl = ctx.createRadialGradient(cx + R * 0.75, cy + R * 0.8, 2, cx + R * 0.75, cy + R * 0.8, R * 1.25);
    refl.addColorStop(0, "rgba(" + (oxblood ? DECO.reflOx : DECO.reflBr) + ",0.20)");
    refl.addColorStop(1, "rgba(" + DECO.reflBr + ",0)");
    ctx.fillStyle = refl; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    if (m.kind === "metal"){
      /* patina / oksidasi tak rata, lebih pekat di tepi bawah */
      for (var p = 0; p < m.patinaN; p++){
        var pa = rnd() * Math.PI * 2, pr = R * (0.45 + rnd() * 0.55);
        var px = cx + Math.cos(pa) * pr, py = cy + Math.sin(pa) * pr + R * 0.12;
        var pg = ctx.createRadialGradient(px, py, 0, px, py, R * (0.14 + rnd() * 0.3));
        pg.addColorStop(0, "rgba(" + m.patina + "," + (0.04 + rnd() * m.patinaA) + ")");
        pg.addColorStop(1, "rgba(" + m.patina + ",0)");
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(px, py, R * 0.45, 0, 7); ctx.fill();
      }
    } else if (m.kind === "leather"){
      /* serat kulit terbungkus: pori-pori halus + lipatan lembut,
         tanpa kilau logam */
      for (var q = 0; q < 340; q++){
        var qa = rnd() * Math.PI * 2, qr = Math.sqrt(rnd()) * R * 0.98;
        var qx = cx + Math.cos(qa) * qr, qy = cy + Math.sin(qa) * qr;
        ctx.fillStyle = rnd() > 0.4
          ? "rgba(" + DECO.dark + "," + (0.08 + rnd() * 0.16) + ")"
          : "rgba(" + DECO.hi + "," + (0.05 + rnd() * 0.09) + ")";
        ctx.beginPath(); ctx.arc(qx, qy, (0.35 + rnd() * 0.8) * S, 0, 7); ctx.fill();
      }
      for (var f = 0; f < 5; f++){
        var fa = Math.PI * (0.15 + rnd() * 0.7), fr = R * (0.55 + rnd() * 0.38);
        ctx.strokeStyle = "rgba(" + DECO.dark + "," + (0.10 + rnd() * 0.10) + ")";
        ctx.lineWidth = (0.5 + rnd() * 0.6) * S;
        ctx.beginPath();
        ctx.arc(cx, cy, fr, fa, fa + 0.5 + rnd() * 0.7);
        ctx.stroke();
      }
    } else if (m.kind === "wood"){
      /* urat kayu: cincin tumbuh bergelombang dari pusat bergeser
         + serat memanjang halus */
      var wx = cx - R * 0.18, wy = cy - R * 0.1;
      for (var w = 1; w <= 7; w++){
        var wr = R * (0.16 + w * 0.13), wob = 0.03 + rnd() * 0.035, ph = rnd() * 6.28;
        ctx.strokeStyle = "rgba(" + m.grainDark + "," + (0.16 + rnd() * 0.16) + ")";
        ctx.lineWidth = (0.6 + rnd() * 1.1) * S;
        ctx.beginPath();
        for (var a2 = 0; a2 <= 64; a2++){
          var t2 = a2 / 64 * Math.PI * 2;
          var rr2 = wr * (1 + wob * Math.sin(3 * t2 + ph) + wob * 0.6 * Math.sin(5 * t2 + ph * 2));
          var xx = wx + Math.cos(t2) * rr2 * 1.12, yy = wy + Math.sin(t2) * rr2 * 0.92;
          if (a2 === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath(); ctx.stroke();
      }
      for (var s2 = 0; s2 < 26; s2++){
        var sx = cx - R + rnd() * R * 2, sy = cy - R + rnd() * R * 2;
        var sl = (3 + rnd() * 7) * S, st = -0.5 + (rnd() - 0.5) * 0.35;
        ctx.strokeStyle = rnd() > 0.45
          ? "rgba(" + m.grainDark + "," + (0.08 + rnd() * 0.12) + ")"
          : "rgba(" + m.grainLite + "," + (0.07 + rnd() * 0.10) + ")";
        ctx.lineWidth = (0.35 + rnd() * 0.5) * S;
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(st) * sl / 2, sy - Math.sin(st) * sl / 2);
        ctx.lineTo(sx + Math.cos(st) * sl / 2, sy + Math.sin(st) * sl / 2);
        ctx.stroke();
      }
    }
    /* lekukan tengah kancing jepret: mangkuk berbayang di sisi cahaya */
    var dishStops = pressed && m.dishP ? m.dishP
      : oxblood && m.dishOx ? m.dishOx
      : !oxblood && m.dishBr ? m.dishBr : m.dish;
    if (m.kind === "leather") dishStops = dishStops.map(T);
    var dish = ctx.createRadialGradient(cx - R * 0.16, cy - R * 0.2, R * 0.08, cx, cy, R * 0.62);
    dish.addColorStop(0, dishStops[0]);
    dish.addColorStop(0.62, dishStops[1]);
    dish.addColorStop(0.88, dishStops[2]);
    dish.addColorStop(1, "rgba(" + m.wallDark + ",0)");
    ctx.fillStyle = dish;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, 7); ctx.fill();
    if (pressed && !m.dishP){
      /* tertekan: seluruh muka tenggelam lebih gelap */
      var sink = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
      sink.addColorStop(0, "rgba(16,9,4,0.30)");
      sink.addColorStop(0.65, "rgba(16,9,4,0.20)");
      sink.addColorStop(1, "rgba(16,9,4,0.10)");
      ctx.fillStyle = sink;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    /* dinding lekukan: gelap di kiri atas, sorot tipis di kanan bawah */
    ctx.lineWidth = 1.5 * S;
    ctx.strokeStyle = "rgba(" + m.wallDark + "," + (pressed ? 0.65 : 0.5) + ")";
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.575, Math.PI * 0.72, Math.PI * 1.78); ctx.stroke();
    ctx.strokeStyle = "rgba(" + m.wallHi + "," + (pressed ? 0.28 : 0.42) + ")";
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.575, Math.PI * -0.22, Math.PI * 0.68); ctx.stroke();
    /* titik tengah jepret */
    var dimStops = pressed && m.dimP ? m.dimP
      : oxblood && m.dimOx ? m.dimOx
      : !oxblood && m.dimBr ? m.dimBr : m.dim;
    if (m.kind === "leather") dimStops = dimStops.map(T);
    var dim = ctx.createRadialGradient(cx - 1.4 * S, cy - 1.6 * S, 0.5, cx, cy, 3.6 * S);
    dim.addColorStop(0, dimStops[0]);
    dim.addColorStop(0.75, dimStops[1]);
    dim.addColorStop(1, "rgba(" + m.wallDark + ",0)");
    ctx.fillStyle = dim;
    ctx.beginPath(); ctx.arc(cx, cy, 3.6 * S, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(" + m.wallHi + ",0.30)"; ctx.lineWidth = 0.8 * S;
    ctx.beginPath(); ctx.arc(cx, cy + 0.4 * S, 3.1 * S, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    /* goresan & aus halus di titik tinggi bevel */
    for (var g = 0; g < m.scratches; g++){
      var ga = Math.PI * (0.75 + rnd() * 1.15), gr = R * (0.8 + rnd() * 0.17);
      var gx = cx + Math.cos(ga) * gr, gy = cy + Math.sin(ga) * gr;
      var gl = (1 + rnd() * 3.4) * S, gt = ga + Math.PI / 2 + (rnd() - 0.5) * 0.7;
      ctx.strokeStyle = rnd() > 0.42
        ? "rgba(" + m.scratchHi + "," + (0.1 + rnd() * 0.22) + ")"
        : "rgba(" + m.scratchLo + "," + (0.12 + rnd() * 0.2) + ")";
      ctx.lineWidth = (0.35 + rnd() * 0.5) * S;
      ctx.beginPath();
      ctx.moveTo(gx - Math.cos(gt) * gl / 2, gy - Math.sin(gt) * gl / 2);
      ctx.lineTo(gx + Math.cos(gt) * gl / 2, gy + Math.sin(gt) * gl / 2);
      ctx.stroke();
    }
    if (m.kind === "leather"){
      /* jahitan sangat halus hanya di tepi bawah cakram bungkusnya
         sendiri — jauh dari jahitan dompet, bukan ring keliling */
      ctx.strokeStyle = "rgba(" + DECO.stitch + ",0.75)";
      ctx.lineWidth = 0.85 * S;
      ctx.lineCap = "round";
      for (var j = 0; j < 7; j++){
        var ja = Math.PI * (0.24 + j * 0.087);
        var jx = cx + Math.cos(ja) * R * 0.865, jy = cy + Math.sin(ja) * R * 0.865;
        var jt = ja + Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(jx - Math.cos(jt) * 1.15 * S, jy - Math.sin(jt) * 1.15 * S);
        ctx.lineTo(jx + Math.cos(jt) * 1.15 * S, jy + Math.sin(jt) * 1.15 * S);
        ctx.stroke();
      }
    }
    ctx.restore();
    /* sorot tepi bevel: terang di kiri atas, gelap di kanan bawah */
    ctx.lineWidth = 1.1 * S;
    ctx.strokeStyle = "rgba(" + m.bevelHi + "," + (pressed ? m.specA * 0.66 : m.specA) + ")";
    ctx.beginPath(); ctx.arc(cx, cy, R - 0.55 * S, Math.PI * 0.78, Math.PI * 1.72); ctx.stroke();
    ctx.strokeStyle = "rgba(" + m.bevelLo + ",0.55)";
    ctx.beginPath(); ctx.arc(cx, cy, R - 0.55 * S, Math.PI * -0.18, Math.PI * 0.72); ctx.stroke();
    /* kilau titik cahaya di bevel kiri atas */
    var spec = ctx.createRadialGradient(cx - R * 0.58, cy - R * 0.62, 0, cx - R * 0.58, cy - R * 0.62, R * 0.34);
    spec.addColorStop(0, "rgba(" + m.spec + "," + (pressed ? m.specA * 0.58 : m.specA) + ")");
    spec.addColorStop(1, "rgba(" + m.spec + ",0)");
    ctx.fillStyle = spec;
    ctx.beginPath(); ctx.arc(cx - R * 0.58, cy - R * 0.62, R * 0.34, 0, 7); ctx.fill();
  }
  var snapPaintedFor = null;
  function paintSnaps(){
    var key = snapChoice + "|" + pocketHidden + "|" + THEME;
    if (snapPaintedFor === key) return;
    snapPaintedFor = key;
    paintSnap(snapCanvases[0], false, pocketHidden);
    paintSnap(snapCanvases[1], true, pocketHidden);
  }
  var snapExamples = [];
  /* pemilih kancing: contoh besar tiap bahan di kulit Dompet Hidup dan
     cokelat kantong; ketuk memasang ke kedua kancing sekaligus */
  var snapExamples = [];
  /* lapisan animasi kartu ATM cashless saja (Dompet Hidup kulit tanpa
     kilau plastik): sapuan cahaya, bayangan tilt, cincin contactless.
     Semua pre-painted, bergerak hanya transform/opacity sekali jalan. */
  var shines = cards.map(function(card){ return card.querySelector(".shine"); });
  var dims = cards.map(function(card){
    var d = document.createElement("div"); d.className = "dim"; d.setAttribute("aria-hidden", "true");
    card.appendChild(d); return d;
  });
  var sweeps = [], tiltShades = [], nfcPulses = [], wavesEls = [];
  cards.forEach(function(card, i){
    if (i === 0){ sweeps.push(null); tiltShades.push(null); nfcPulses.push(null); wavesEls.push(null); return; }
    var sw = document.createElement("div"); sw.className = "sweep"; sw.setAttribute("aria-hidden", "true");
    var ts = document.createElement("div"); ts.className = "tilt-shade"; ts.setAttribute("aria-hidden", "true");
    var np = document.createElement("div"); np.className = "nfc-pulse"; np.setAttribute("aria-hidden", "true");
    card.appendChild(sw); card.appendChild(ts); card.appendChild(np);
    sweeps.push(sw); tiltShades.push(ts); nfcPulses.push(np);
    wavesEls.push(card.querySelector(".waves"));
  });
  var pendingCelebrate = -1, lastCelebrateAt = new Array(N).fill(0);
  function celebrateCard(i){
    if (REDUCED || i <= 0 || pocketHidden) return;
    var now = performance.now();
    if (now - lastCelebrateAt[i] < 900) return; /* sekali per pengangkatan */
    lastCelebrateAt[i] = now;
    if (sweeps[i] && sweeps[i].animate){
      if (sweeps[i]._anim) sweeps[i]._anim.cancel();
      sweeps[i]._anim = sweeps[i].animate([
        { transform:"translateX(-175%) skewX(-16deg)", opacity:0 },
        { transform:"translateX(-40%) skewX(-16deg)", opacity:1, offset:0.28 },
        { transform:"translateX(150%) skewX(-16deg)", opacity:1, offset:0.72 },
        { transform:"translateX(265%) skewX(-16deg)", opacity:0 }
      ], { duration:780, easing:"cubic-bezier(.3,.6,.3,1)" });
    }
    if (nfcPulses[i] && nfcPulses[i].animate){
      if (nfcPulses[i]._anim) nfcPulses[i]._anim.cancel();
      nfcPulses[i]._anim = nfcPulses[i].animate([
        { transform:"scale(.45)", opacity:0 },
        { transform:"scale(.72)", opacity:.85, offset:0.25 },
        { transform:"scale(1.6)", opacity:0 }
      ], { duration:680, easing:"cubic-bezier(.2,.7,.3,1)" });
    }
    if (wavesEls[i] && wavesEls[i].animate){
      if (wavesEls[i]._anim) wavesEls[i]._anim.cancel();
      wavesEls[i]._anim = wavesEls[i].animate([
        { transform:"scale(1)", opacity:.85 },
        { transform:"scale(1.22)", opacity:1, offset:0.35 },
        { transform:"scale(1)", opacity:.85 }
      ], { duration:560, easing:"ease-out" });
    }
  }
  var lastShadeKey = ["", "", "", ""];
  function updateTiltShade(i, ryDeg, rxDeg){
    if (!tiltShades[i]) return;
    var op = REDUCED ? 0 : Math.min(1, (Math.abs(ryDeg) + Math.abs(rxDeg) * 0.6) / 4) * 0.55;
    var key = Math.round(op * 50) + "," + Math.round(ryDeg * 2);
    if (key === lastShadeKey[i]) return;
    lastShadeKey[i] = key;
    tiltShades[i].style.opacity = op.toFixed(3);
    tiltShades[i].style.transform = "translateX(" + (ryDeg * 7).toFixed(1) + "px)";
  }
  var actionsEl = root.querySelector(".actions");
  var odometerEl = $id("odometer");
  var txListEl = $id("txList");
  var detailNameEl = $id("detailName");
  var themeBtn = $id("themeBtn"), themeDot = $id("themeDot"), themeLabel = $id("themeLabel");
  var cardRects = new Array(N).fill(null);

  var STRIP = 64, POCKET_H = 208, OPEN_TOP = 5, SLIDE_TOP = 5;
  var H = 600, cardH = 200, cardW = 340;
  var mode = "kantong", slideIndex = 0, slidePos = 0, slideVel = 0, slideDrag = null;
  /* rincian bawah Slide (saldo+mutasi+tombol Mutasi/Cek Saldo/Hias/
     Kembalikan) tertutup secara bawaan; ketuk kartu aktif membuka/
     menutupnya, geser ke kartu lain menutupnya lagi (Gmr 23:01) */
  var slideDetail = false, slideDetailP = 0, slideDetailV = 0;
  var closedTop = [], peekTop = [], pocketClosed = 0, pocketOpen = 0, hiddenTop = 0;
  /* fitur Sembunyi (mode Kantong): pocketHidden = pilihan sesi; gateAt[i]
     = saat target kartu i beralih masuk/keluar kantong (berurutan) */
  var pocketHidden = false, gateAt = new Array(N).fill(0);
  /* panggung menyusut saat sembunyi di Kantong: kantong naik tepat di
     bawah total saldo + petunjuk, halaman ringkas tanpa ruang kosong */
  var stageCompact = false, stageAnimUntil = 0, stageTimer = null;
  function baseStageH(){ return POCKET_H + (N <= 4 ? 64 * N : 256) + 22; }
  function fullStageH(){ return baseStageH(); }
  /* kartu terangkat: panggung memanjang supaya panel mutasi + tombol
     aksi utuh di atas intipan kantong; halaman yang scroll, bukan
     isi yang tertutup kantong/bottom nav */
  function openStageH(){
    var detailTop = (mode === "slide" ? SLIDE_TOP : OPEN_TOP) + cardH + (mode === "slide" ? 46 : 14);
    var detailH = detailEl.offsetHeight || 260;
    return Math.ceil(detailTop + detailH + (mode === "kantong" ? 76 : 14));
  }
  var stageTargetH = null;
  function setStageH(h){
    stageTargetH = h;
    if (REDUCED){
      stage.classList.remove("stage-anim");
      stage.style.height = h ? h + "px" : "";
      stageAnimUntil = 0; metrics(); wake(); return;
    }
    if (!stage.style.height) stage.style.height = stage.clientHeight + "px";
    stage.classList.add("stage-anim");
    void stage.offsetHeight;
    stage.style.height = (h || baseStageH()) + "px";
    stageAnimUntil = performance.now() + 740;
    wake();
  }
  function compactStageH(){
    if (mode === "slide")
      return Math.min(fullStageH(), Math.ceil(SLIDE_TOP + cardH + 18));
    return Math.min(fullStageH(), POCKET_H + 26);
  }
  /* Slide ringkas: kartu + titik indikator saja, rincian tertutup */
  function slideClosedStageH(){
    return Math.ceil(SLIDE_TOP + cardH + 46);
  }
  function setSlideDetail(open){
    if (mode !== "slide") { slideDetail = false; return; }
    if (!open) hideAccount();
    slideDetail = !!open;
    if (slideDetail){ fillDetail(slideIndex); actionsEl.classList.add("on"); }
    if (!pocketHidden) setStageH(slideDetail ? openStageH() : slideClosedStageH());
    wake();
  }
  function setStageCompact(compact){
    if (stageTimer){ clearTimeout(stageTimer); stageTimer = null; }
    stageCompact = compact;
    setStageH(compact ? compactStageH() : (mode === "slide" ? (slideDetail ? openStageH() : slideClosedStageH()) : (isOpen ? openStageH() : null)));
  }
  /* samakan tinggi inline panggung dengan mode/keadaan sekarang,
     tanpa animasi; dipakai handler resize dan saat panggung baru
     berukuran (dibangun tersembunyi lalu dashboard tampil) */
  function syncStageH(){
    var want = null;
    if (stageCompact) want = compactStageH();
    else if (mode === "slide" && !pocketHidden)
      want = slideDetail ? openStageH() : slideClosedStageH();
    if (want !== null){
      if (stage.style.height !== want + "px"){
        stage.classList.remove("stage-anim");
        stage.style.height = want + "px";
        stageAnimUntil = 0;
      }
    } else if (stage.style.height && performance.now() >= stageAnimUntil){
      stage.style.height = "";
    }
  }
  stage.addEventListener("transitionend", function(e){
    if (e.propertyName !== "height") return;
    stage.classList.remove("stage-anim");
    if (!stageTargetH) stage.style.height = "";
    stageAnimUntil = 0;
    metrics(); wake();
  });

  var peekCache = { active:-2, map:{} };
  /* geometri yang mengikuti tinggi panggung; dipanggil tiap frame
     selama panggung menyusut/membuka supaya kantong, mulut kantong,
     dan target kartu ikut naik/turun bersama tingginya */
  function geometry(){
    H = stage.clientHeight;
    pocketClosed = H - POCKET_H;
    pocketOpen = H - 64;
    /* cukup dalam: uang menyembul -35px dari tepi kartu pun tetap di
       balik kantong; seluruh kartu tertutup muka kulit kantong */
    hiddenTop = pocketClosed + 52;
    STRIP = N <= 4 ? 64 : Math.max(38, Math.floor(256 / N));
    for (var i = 0; i < N; i++) closedTop[i] = pocketClosed - STRIP * (N - i) + 2;
    peekCache.active = -2;
  }
  function metrics(){
    /* dibangun saat dashboard tersembunyi: offset 0 tidak boleh
       menimpa ukuran kartu (cardH 0 membuat tinggi panggung Slide
       terpasang 51px dan tetap gepeng sesudah tampil) */
    var oh = cards[0].offsetHeight, ow = cards[0].offsetWidth;
    if (oh > 0) cardH = oh;
    if (ow > 0) cardW = ow;
    geometry();
    detailEl.style.top = ((mode === "slide" ? SLIDE_TOP : OPEN_TOP) + cardH + (mode === "slide" ? 46 : 14)) + "px";
    var actionsWasOn = actionsEl.classList.contains("on");
    if (!actionsWasOn) actionsEl.classList.add("on");
    if (detailEl.offsetHeight > 0) detailEl.style.minHeight = detailEl.offsetHeight + "px";
    if (!actionsWasOn) actionsEl.classList.remove("on");
    var dots = $id("dots");
    if (dots) dots.style.top = (SLIDE_TOP + cardH + 2) + "px";
    stripBtns.forEach(function(b){ b.style.height = (mode === "slide" ? cardH : STRIP) + "px"; });
    cardRects = new Array(N).fill(null);
  }
  function peekTops(activeIdx){
    if (peekCache.active === activeIdx) return peekCache.map;
    var map = {}, pos = 0;
    for (var i = 0; i < N; i++){
      if (i === activeIdx) continue;
      map[i] = pocketOpen - 12 * (N - 2 - pos) - 2; pos++;
    }
    peekCache = { active:activeIdx, map:map };
    return map;
  }

  /* keadaan + pegas */
  var y = new Array(N).fill(0), vy = new Array(N).fill(0), rx = new Array(N).fill(0), ry = new Array(N).fill(0);
  var rvx = new Array(N).fill(0), rvy = new Array(N).fill(0); /* kecepatan pegas tilt, kembali tegak lembut */
  var blend = 0, blendV = 0, blendTarget = 0;
  var active = -1, isOpen = false;
  var drag = null;

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t){ return a + (b - a) * t; }

  function targets(){
    var pk = active >= 0 ? peekTops(active) : {};
    var tops = [];
    for (var i = 0; i < N; i++){
      if (pocketHidden) tops[i] = hiddenTop;
      else if (i === active) tops[i] = isOpen || (drag && drag.tentative) ? OPEN_TOP : closedTop[i];
      else tops[i] = lerp(closedTop[i], pk[i] != null ? pk[i] : closedTop[i], blend);
    }
    return { tops:tops, pocket:lerp(pocketClosed, pocketOpen, blend) };
  }

  var last = performance.now(), rafId = null;
  var topsArr = new Array(N).fill(0);
  var lastCardT = new Array(N).fill(""), lastCardZ = new Array(N).fill(0), lastStripZ = new Array(N).fill(0), lastSnapZ = new Array(N).fill(0);
  var lastCardVis = new Array(N).fill("");
  var lastDim = new Array(N).fill(-1), lastShine = new Array(N).fill(-1);
  var lastPocketT = "", lastMouthT = "", lastBillsT = "", lastBlendKey = -1, lastGlintKey = "";
  var shinePos = new Array(N).fill(null), lastShinePosKey = new Array(N).fill("");
  var kantongMoving = false, lastTotalVis = "", lastDetailVis = "", lastDetailPE = "";
  function frame(now){
    var dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (mode === "slide"){ slideFrame(now, dt); return; }
    var moving = false, i;
    if (now < stageAnimUntil){ geometry(); moving = true; }
    if (!drag || !drag.tentative){
      if (REDUCED){ blend = blendTarget; blendV = 0; }
      else {
        blendV += (-120 * (blend - blendTarget) - 19 * blendV) * dt;
        blend = clamp(blend + blendV * dt, -0.04, 1.04);
      }
    }
    var pk = active >= 0 ? peekTops(active) : null;
    for (i = 0; i < N; i++){
      /* sembunyi: sebelum gerbangnya kartu masih di posisi normal
         (terangkat kembali dulu), sesudahnya meluncur masuk penuh;
         tampil: sebelum gerbangnya tetap di dalam, sesudahnya menyembul */
      var effHidden = pocketHidden ? now >= gateAt[i] : now < gateAt[i];
      if (gateAt[i] > now) moving = true;
      if (effHidden) topsArr[i] = hiddenTop;
      else if (i === active) topsArr[i] = isOpen || (drag && drag.tentative) ? OPEN_TOP : closedTop[i];
      else topsArr[i] = lerp(closedTop[i], pk && pk[i] != null ? pk[i] : closedTop[i], blend);
    }
    var pocketY = lerp(pocketClosed, pocketOpen, blend);
    var p = clamp(blend, 0, 1);
    for (i = 0; i < N; i++){
      if (drag && drag.i === i){
        /* tilt halus mengikuti arah seretan (maks ±4°): tarik naik
           tepi atas condong ke penonton, geser samping miring ke arah
           gerak. Satu transform yang sama dengan translate-nya. */
        if (REDUCED){ rx[i] = 0; ry[i] = 0; }
        else {
          var tiltK = Math.min(1, dt * 14);
          rx[i] += (clamp(-drag.vel * 0.0035, -4, 4) - rx[i]) * tiltK;
          ry[i] += (clamp(drag.dx * 0.035, -4, 4) - ry[i]) * tiltK;
        }
        rvx[i] = 0; rvy[i] = 0;
        moving = true;
      } else {
        if (REDUCED){ y[i] = topsArr[i]; vy[i] = 0; rx[i] = 0; ry[i] = 0; rvx[i] = 0; rvy[i] = 0; }
        else {
          vy[i] += (-165 * (y[i] - topsArr[i]) - 21 * vy[i]) * dt;
          y[i] += vy[i] * dt;
          /* dilepas: kembali tegak dengan pegas lembut sedikit membal */
          rvx[i] += (-110 * rx[i] - 15 * rvx[i]) * dt; rx[i] += rvx[i] * dt;
          rvy[i] += (-110 * ry[i] - 15 * rvy[i]) * dt; ry[i] += rvy[i] * dt;
          if (Math.abs(rx[i]) < 0.02 && Math.abs(rvx[i]) < 0.05){ rx[i] = 0; rvx[i] = 0; }
          if (Math.abs(ry[i]) < 0.02 && Math.abs(rvy[i]) < 0.05){ ry[i] = 0; rvy[i] = 0; }
        }
        if (Math.abs(y[i] - topsArr[i]) > 0.15 || Math.abs(vy[i]) > 2) moving = true;
        if (Math.abs(rx[i]) > 0.03 || Math.abs(ry[i]) > 0.03 ||
            Math.abs(rvx[i]) > 0.08 || Math.abs(rvy[i]) > 0.08) moving = true;
      }
      updateTiltShade(i, ry[i], rx[i]);
      /* tilt hanya pada kartu yang benar-benar miring; sisanya translate
         datar agar layer-nya tidak di-raster ulang sebagai permukaan 3D */
      var tStr = (Math.abs(rx[i]) < 0.05 && Math.abs(ry[i]) < 0.05)
        ? "translateY(" + y[i].toFixed(1) + "px)"
        : "perspective(950px) translateY(" + y[i].toFixed(1) + "px) rotateX(" + rx[i].toFixed(1) +
          "deg) rotateY(" + ry[i].toFixed(1) + "deg)";
      if (tStr !== lastCardT[i]){
        lastCardT[i] = tStr;
        cards[i].style.transform = tStr;
        stripBtns[i].style.transform = tStr;
        snapLayers[i].style.transform = tStr;
      }
      var cz = i === active ? 9 : 3 + i;
      if (cz !== lastCardZ[i]){ lastCardZ[i] = cz; cards[i].style.zIndex = cz; }
      /* kartu yang sudah masuk penuh (tepi atas + uangnya di bawah
         muka kantong) disembunyikan total termasuk bayangannya,
         jadi tidak ada sudut kartu yang tembus di lengkung sudut
         kantong; penutup kantong menjaga masa transisinya, dan
         kartu ditampilkan lagi tepat saat gerbang tampilnya tiba */
      var effH = pocketHidden ? now >= gateAt[i] : now < gateAt[i];
      var cardVis = effH && y[i] > pocketY + 40 ? "hidden" : "";
      if (cardVis !== lastCardVis[i]){ lastCardVis[i] = cardVis; cards[i].style.visibility = cardVis; }
      var sz = i === active ? 12 : (blend > 0.5 ? 7 : 20 + i);
      if (sz !== lastStripZ[i]){ lastStripZ[i] = sz; stripBtns[i].style.zIndex = sz; }
      /* tombol kartu hanya di atas kantong saat kartunya terangkat;
         saat tertutup ia di balik muka kantong seperti kartunya */
      var nz = (i === active && blend > 0.5) ? 13 : 8;
      if (nz !== lastSnapZ[i]){ lastSnapZ[i] = nz; snapLayers[i].style.zIndex = nz; }
      var dimQ = Math.round((i === active ? 0 : 0.18 * p) * 50) / 50;
      if (dimQ !== lastDim[i]){ lastDim[i] = dimQ; dims[i].style.opacity = dimQ; }
      if (shines[i]){
        var shineQ = Math.round(((drag && drag.i === i) ? 0.95 : (i === active ? p * 0.55 : 0)) * 50) / 50;
        if (shineQ !== lastShine[i]){ lastShine[i] = shineQ; shines[i].style.opacity = shineQ; }
        /* posisi kilau dibekukan selama seret; hover mouse tetap hidup */
        if (!drag && shinePos[i] && shineQ > 0){
          var posKey = shinePos[i].x + "," + shinePos[i].y;
          if (posKey !== lastShinePosKey[i]){
            lastShinePosKey[i] = posKey;
            shines[i].style.setProperty("--mx", shinePos[i].x + "%");
            shines[i].style.setProperty("--my", shinePos[i].y + "%");
          }
        }
      }
    }
    /* uang ikut bergerak dengan lag pegasnya sendiri; kartu lain terbuka = uang terselip masuk */
    cashTarget = (active === 0 ? -p * 6 : p * 38);
    if (drag && drag.i === 0) cashTarget += clamp(-drag.vel * 0.012, -12, 16);
    if (REDUCED){ cashShift = cashTarget; cashVel = 0; }
    else {
      cashVel += (-95 * (cashShift - cashTarget) - 14.5 * cashVel) * dt;
      cashShift += cashVel * dt;
    }
    if (updateCashSwap(now)) moving = true; /* uang masuk/keluar ganti kurs */
    var billsT = "translateY(" + (cashShift + swapShift).toFixed(1) + "px) rotate(" +
                 (clamp(cashVel * 0.006, -1.6, 1.6) + swapShift * 0.016).toFixed(2) + "deg)";
    if (billsT !== lastBillsT){ lastBillsT = billsT; billsEl.style.transform = billsT; }
    if (Math.abs(cashShift - cashTarget) > 0.1 || Math.abs(cashVel) > 1.5) moving = true;
    /* cahaya koin dibekukan selama seret & selama pegas masih bergerak
       (tulis custom property menginvalidasi subtree kartu), diperbarui
       terkuantisasi saat sudah diam */
    if (!drag && !kantongMoving){
      var glintKey = Math.round(clamp(36 + ry[0] * 5, 12, 64) / 2) + "," +
                     Math.round(clamp(28 + rx[0] * 4, 10, 52) / 2);
      if (glintKey !== lastGlintKey){
        lastGlintKey = glintKey;
        var gp = glintKey.split(",");
        cards[0].style.setProperty("--lx", (gp[0] * 2) + "%");
        cards[0].style.setProperty("--ly", (gp[1] * 2) + "%");
      }
    }
    var pocketT = "translateY(" + pocketY.toFixed(1) + "px)";
    if (pocketT !== lastPocketT){
      lastPocketT = pocketT;
      pocketEl.style.transform = pocketT;
      pocketMaskEl.style.transform = pocketT; /* penutup ikut muka kantong */
    }
    var mouthT = "translateY(" + (pocketY - 8).toFixed(1) + "px)";
    if (mouthT !== lastMouthT){ lastMouthT = mouthT; mouthEl.style.transform = mouthT; }

    var blendKey = Math.round(p * 250) + (isOpen ? 1000 : 0);
    if (blendKey !== lastBlendKey){
      lastBlendKey = blendKey;
      totalEl.style.opacity = (1 - p).toFixed(3);
      totalEl.style.transform = "translateY(" + (-14 * p).toFixed(2) + "px)";
      var totalVis = p > 0.98 ? "hidden" : "visible";
      if (totalVis !== lastTotalVis){ lastTotalVis = totalVis; totalEl.style.visibility = totalVis; }
      detailEl.style.opacity = p.toFixed(3);
      detailEl.style.transform = "translateY(" + (18 * (1 - p)).toFixed(2) + "px)";
      var detailVis = p < 0.02 ? "hidden" : "visible";
      if (detailVis !== lastDetailVis){ lastDetailVis = detailVis; detailEl.style.visibility = detailVis; }
      var detailPE = p > 0.6 && isOpen ? "auto" : "none";
      if (detailPE !== lastDetailPE){ lastDetailPE = detailPE; detailEl.style.pointerEvents = detailPE; }
    }
    if (!isOpen && active >= 0 && blend < 0.02 && !drag){ active = -1; }
    if (Math.abs(blend - blendTarget) > 0.002 || Math.abs(blendV) > 0.01) moving = true;
    kantongMoving = !!(moving || drag);
    if (charmStep(0, y[0], dt)) kantongMoving = true;
    syncAvatars();
    setWillChange(kantongMoving);
    if (kantongMoving){ rafId = requestAnimationFrame(frame); }
    else { rafId = null; }
  }
  function wake(){ if (!rafId){ last = performance.now(); charmPrev = null; charmPrevVel = null; rafId = requestAnimationFrame(frame); } }

  /* ---------- isi panel + odometer ---------- */
  var prevDigits = [];
  function setOdometer(amount, idx){
    var el = odometerEl;
    var sym = idx === 0 ? CASH[CASH_CUR].sym : (DISP_CUR === "IDR" ? "Rp" : "\u00a5");
    var symHTML = '<span class="yen' + (sym === "Rp" ? " rp" : "") + '">' + sym + "</span>";
    if (pocketHidden){
      el.setAttribute("aria-label", "Saldo tersembunyi");
      el.innerHTML = symHTML + "<span>••••••</span>";
      return;
    }
    var text = amount.toLocaleString("id-ID");
    el.setAttribute("aria-label", "Saldo " + walletFmt(idx, amount));
    el.innerHTML = symHTML;
    var digits = text.replace(/\D/g, "").split("");
    var di = 0;
    text.split("").forEach(function(ch){
      if (/\d/.test(ch)){
        var col = document.createElement("span"); col.className = "col";
        var roll = document.createElement("span"); roll.className = "roll";
        for (var d = 0; d <= 9; d++){ var s = document.createElement("span"); s.textContent = d; roll.appendChild(s); }
        var from = prevDigits[prevDigits.length - digits.length + di];
        roll.style.transform = "translateY(-" + (from == null ? 0 : from) + "em)";
        roll.style.transitionDelay = (di * 45) + "ms";
        col.appendChild(roll); el.appendChild(col);
        (function(r, target){ requestAnimationFrame(function(){ requestAnimationFrame(function(){
          r.style.transform = "translateY(-" + target + "em)";
        }); }); })(roll, ch);
        di++;
      } else {
        var sep = document.createElement("span"); sep.textContent = ch; el.appendChild(sep);
      }
    });
    prevDigits = digits.map(Number);
  }
  var filledIdx = -1;
  /* --- nomor rekening versi aman ---
     Rincian hanya membawa last4 dari payload. Nomor penuh diambil
     lewat DATA.revealAccount(id) saat Lihat ditekan, ditampilkan
     sebentar, lalu dibuang dari memori: auto-hide 15 detik, dan
     langsung saat rincian ditutup/geser kartu/mode Sembunyi/pindah
     mode/data diperbarui. Tidak pernah masuk localStorage/PREFS. */
  var acctEl = $id("acct"), acctValEl = $id("acctVal"),
      acctBtn = $id("acctBtn"), acctCopyBtn = $id("acctCopy");
  var acctFull = null, acctTimer = null, acctIdx = -1;
  function acctMasked(i){
    if (!WALLETS[i] || !WALLETS[i].last4) return "";
    return pocketHidden ? "••••  ••••" : "••••  " + WALLETS[i].last4;
  }
  function syncAcctRow(){
    var i = filledIdx;
    if (!acctEl) return;
    if (i < 0 || !WALLETS[i] || !WALLETS[i].last4){
      acctEl.hidden = true;
      return;
    }
    acctEl.hidden = false;
    if (acctFull && acctIdx === i && !pocketHidden){
      acctValEl.textContent = acctFull;
      acctBtn.textContent = "Sembunyikan";
      acctBtn.hidden = false;
      acctCopyBtn.hidden = false;
    } else {
      acctValEl.textContent = acctMasked(i);
      acctBtn.textContent = "Lihat";
      acctBtn.hidden = pocketHidden;
      acctCopyBtn.hidden = true;
    }
  }
  function hideAccount(){
    if (acctTimer){ clearTimeout(acctTimer); acctTimer = null; }
    acctFull = null; acctIdx = -1;
    syncAcctRow();
  }
  if (acctBtn) acctBtn.addEventListener("click", function(){
    if (acctFull){ hideAccount(); return; }
    var i = filledIdx;
    if (i < 0 || pocketHidden || !WALLETS[i] || !WALLETS[i].last4) return;
    if (typeof DATA.revealAccount !== "function") return;
    acctBtn.disabled = true;
    DATA.revealAccount(WALLETS[i].id).then(function(full){
      acctBtn.disabled = false;
      /* rincian sudah pindah/ditutup selama mengambil: buang */
      if (!full || filledIdx !== i || pocketHidden) return;
      acctFull = String(full); acctIdx = i;
      syncAcctRow();
      if (acctTimer) clearTimeout(acctTimer);
      acctTimer = setTimeout(hideAccount, 15000);
    }).catch(function(){
      acctBtn.disabled = false;
      showToast("Nomor rekening gagal dimuat.");
    });
  });
  if (acctCopyBtn) acctCopyBtn.addEventListener("click", function(){
    if (!acctFull) return;
    var done = function(){ showToast("Nomor rekening disalin."); };
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(acctFull).then(done).catch(function(){});
    } else {
      var ta = document.createElement("textarea");
      ta.value = acctFull;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* abaikan */ }
      ta.remove();
    }
  });
  function fillDetail(i){
    if (i === filledIdx) return;
    hideAccount();
    filledIdx = i;
    if (mode === "slide"){ slideIndex = i; updateDots(); }
    detailNameEl.textContent = WALLETS[i].name;
    setOdometer(walletBalance(i), i);
    txListEl.innerHTML = walletTx(i).length ? walletTx(i).map(function(t){
      return '<div class="row"><span class="ic">' + esc(t.ic) + '</span>' +
        '<span class="what"><b>' + esc(t.what) + '</b><span>' + esc(t.when) + '</span></span>' +
        '<span class="amt ' + (t.amt >= 0 ? "in" : "out") + '">' + (pocketHidden ? "\u2022\u2022\u2022" : (t.amt >= 0 ? "+" : "\u2212") + walletFmt(i, t.amt)) + '</span></div>';
    }).join("") : '<div class="row"><span class="what"><b>Belum ada mutasi</b><span>Mutasi dompet ini akan tampil di sini</span></span></div>';
    syncAcctRow();
  }

  function openWallet(i, velY){
    var newlyRaised = !(isOpen && active === i);
    active = i; isOpen = true; blendTarget = 1;
    if (newlyRaised && i > 0)
      setTimeout(function(){
        if (mode === "kantong" && isOpen && active === i) celebrateCard(i);
      }, REDUCED ? 0 : 190); /* kilau menyapu setelah kartu terangkat */
    if (i === 0) charmImpulse(1.5);
    if (velY) blendV = clamp(-velY / 900, -0.4, 2.2);
    fillDetail(i);
    actionsEl.classList.add("on");
    if (!pocketHidden) setStageH(openStageH());
    if (footHint.textContent !== "Seret kartu turun, atau ketuk Kembalikan.") footHint.textContent = "Seret kartu turun, atau ketuk Kembalikan.";
    syncSnapAccess();
    wake();
  }
  function closeWallet(velY){
    hideAccount();
    isOpen = false; blendTarget = 0;
    if (active === 0) charmImpulse(-1.1);
    if (velY) blendV = clamp(-velY / 900, -2.2, 0.4);
    actionsEl.classList.remove("on");
    if (!pocketHidden) setStageH(null);
    if (footHint.textContent !== "Semua saldo terbaca sekali lihat.") footHint.textContent = "Semua saldo terbaca sekali lihat.";
    syncSnapAccess();
    wake();
  }

  /* ---------- fitur Sembunyi: tombolnya di dompetnya, dua mode ----------
     Satu keadaan pocketHidden untuk kedua mode. Kantong: kartu masuk
     penuh ke kantong kulit lalu panggung menyusut, kantong naik tepat
     di bawah total saldo. Slide: kartu tetap di dek, saldo + detailnya
     tersamar titik. Pindah mode mempertahankan keadaan itu. */
  var totalHint = $id("totalHint");
  function syncStripAccess(){
    var locked = pocketHidden;
    stripBtns.forEach(function(b){
      b.style.pointerEvents = locked ? "none" : "";
      b.tabIndex = locked ? -1 : 0;
      if (locked) b.setAttribute("aria-hidden", "true");
      else b.removeAttribute("aria-hidden");
    });
  }
  /* kancing Dompet Hidup hanya hidup di mode Slide, saat dompetnya
     benar-benar di depan: aktif atau jadi penutup. Di Kantong tidak
     pernah tampil — satu-satunya kancing Kantong di muka kantong
     depan. Dari kartu cashless user menggeser dulu ke Dompet Hidup
     untuk menekannya. */
  function syncSnapAccess(){
    snapLayers.forEach(function(layer, i){
      if (!layer._btn) return;
      var on = i === 0 && mode === "slide" && (pocketHidden || slideIndex === 0);
      layer._btn.classList.toggle("on", on);
      layer._btn.tabIndex = on ? 0 : -1;
      if (on) layer.removeAttribute("aria-hidden");
      else layer.setAttribute("aria-hidden", "true");
    });
  }
  function syncStripLabels(){
    stripBtns.forEach(function(b, i){
      if (mode === "slide")
        b.setAttribute("aria-label", WALLETS[i].name + (pocketHidden
          ? ", tersembunyi di dalam Dompet Hidup."
          : ", saldo " + walletFmt(i, walletBalance(i)) + ". Geser untuk kartu lain, ketuk kartu untuk membuka atau menutup rincian."));
      else
        b.setAttribute("aria-label", pocketHidden
          ? WALLETS[i].name + ", tersembunyi di dalam kantong kulit."
          : cards[i].getAttribute("data-label"));
    });
  }
  /* semua angka ikut tersamar: strip, nomor kartu, total, panel
     mutasi, pratinjau Hias, dan label aksesibilitas */
  function syncMask(){
    balEls.forEach(function(el, i){ if (el) el.textContent = pocketHidden ? balMask(i) : balOrig[i]; });
    numEls.forEach(function(el, i){
      if (!el) return;
      /* tanpa nomor tersimpan tetap kosong; mode Sembunyi ikut
         menyamarkan 4 digit terakhir di muka kartu */
      el.textContent = !numOrig[i] ? "" : (pocketHidden
        ? (i === 0 ? "••••  ••••" : "••••  ••••  ••••  ••••")
        : numOrig[i]);
    });
    var ta = $id("totalAmount");
    var tm = $id("totalMini");
    if (ta) ta.textContent = totalText();
    if (tm) tm.textContent = totalText();
    snapLayers.forEach(function(layer, i){
      if (!layer._btn) return;
      layer._btn.setAttribute("aria-pressed", pocketHidden ? "true" : "false");
      layer._btn.setAttribute("aria-label", pocketHidden
        ? "Tampilkan kartu dari dalam Dompet Hidup"
        : "Sembunyikan semua kartu ke dalam Dompet Hidup");
    });
    pocketSnap.setAttribute("aria-pressed", pocketHidden ? "true" : "false");
    pocketSnap.setAttribute("aria-label", pocketHidden
      ? "Tampilkan kartu dari dalam kantong kulit"
      : "Sembunyikan kartu ke dalam kantong kulit");
    paintSnaps();
    var pvBal = $id("pvBal");
    if (pvBal && editorOpen) pvBal.textContent = pocketHidden ? balMask(edIdx) : walletFmt(edIdx, walletBalance(edIdx));
    syncStripLabels();
    filledIdx = -1;
    fillDetail(mode === "slide" ? slideIndex : (active >= 0 ? active : 1));
  }
  function setPocketHidden(next){
    if (next === pocketHidden) return;
    if (next) hideAccount();
    PREFS.hidden = next; savePrefs();
    finishCashSwap(); /* sembunyi di tengah ganti kurs: selesaikan dulu */
    pendingCelebrate = -1;
    var now = performance.now();
    if (next){
      pocketHidden = true;
      if (mode === "slide"){
        /* penutupnya selalu Dompet Hidup: dek merapat ke sana dulu,
           kartu cashless masuk ke baliknya, uang & koin tenggelam,
           zipper menutup ke kiri — apa pun kartu aktif saat ditekan */
        coverStartPos = coverP > 0.02
          ? lerp(coverStartPos, 0, coverPhase(0, 0.42)) : slidePos;
        coverPrevIndex = slideIndex;
        slideDrag = null;
        startCover(1);
        charmImpulse(-1.3);
        if (stageTimer) clearTimeout(stageTimer);
        stageTimer = setTimeout(function(){
          stageTimer = null;
          if (pocketHidden && mode === "slide") setStageCompact(true);
        }, REDUCED ? 0 : 380);
        var aeS = document.activeElement;
        if (aeS && aeS.classList.contains("snap-btn"))
          requestAnimationFrame(function(){ snapLayers[0]._btn.focus(); });
      }
      if (mode === "kantong"){
        var wasOpen = isOpen;
        if (wasOpen) closeWallet(0); /* kartu terangkat kembali dulu */
        /* sesudah kembali (atau langsung), kartu masuk berurutan depan dulu */
        var base = REDUCED ? 0 : (wasOpen ? 460 : 40);
        for (var i = 0; i < N; i++) gateAt[i] = now + base + (REDUCED ? 0 : (N - 1 - i) * 85);
        /* kartu masuk, lalu dompetnya ikut naik: panggung menyusut
           sampai kantong tepat di bawah total saldo, tanpa ruang kosong */
        if (stageTimer) clearTimeout(stageTimer);
        stageTimer = setTimeout(function(){
          stageTimer = null;
          if (pocketHidden && mode === "kantong") setStageCompact(true);
        }, REDUCED ? 0 : base + 260);
        var ae = document.activeElement;
        if (ae && (ae.classList.contains("stripbtn") || ae.classList.contains("snap-btn")))
          pocketSnap.focus();
      }
    } else {
      pocketHidden = false;
      if (mode === "slide"){
        /* kebalikannya dari Dompet Hidup: zipper membuka ke kanan,
           koin & uang menyembul, kartu keluar dan kartu aktif
           sebelumnya kembali di depan */
        slideIndex = coverPrevIndex; active = slideIndex; isOpen = true;
        slideDetail = false; slideDetailP = 0; slideDetailV = 0;
        coverStartPos = coverPrevIndex; slidePos = coverPrevIndex;
        startCover(0);
        charmImpulse(1.3);
        setStageCompact(false);
        updateDots();
        var aeT = document.activeElement;
        if (aeT && aeT.classList.contains("snap-btn"))
          requestAnimationFrame(function(){ stripBtns[slideIndex].focus(); });
      }
      if (mode === "kantong"){
        resetCover(0); /* zipper/koin kembali terbuka sebelum menyembul */
        active = -1; isOpen = false; blendTarget = 0;
        actionsEl.classList.remove("on");
        for (var j = 0; j < N; j++) gateAt[j] = now + (REDUCED ? 0 : j * 95);
        charmImpulse(1.2);
        setStageCompact(false); /* panggung membuka, kantong turun lagi */
      }
    }
    root.setAttribute("data-hidden", pocketHidden ? "true" : "false");
    totalHint.textContent = pocketHidden
      ? "Kartu di dalam kantong. Ketuk kantongnya atau kancingnya untuk menampilkan."
      : "Tarik strip kartu, atau tekan kancing di kantong untuk menyembunyikan.";
    footHint.textContent = pocketHidden
      ? (mode === "kantong"
          ? "Kartu tersembunyi di dalam kantong."
          : "Semua kartu di dalam Dompet Hidup. Tekan kancingnya untuk menampilkan.")
      : (mode === "kantong"
          ? (isOpen ? "Seret kartu turun, atau ketuk Kembalikan." : "Semua saldo terbaca sekali lihat.")
          : "Geser ke Dompet Hidup, tekan kancingnya untuk menyembunyikan semua kartu.");
    syncMask();
    syncStripAccess();
    syncSnapAccess();
    syncAvatars();
    wake();
  }
  pocketSnap.addEventListener("pointerdown", function(e){ e.stopPropagation(); });
  pocketSnap.addEventListener("click", function(e){
    e.stopPropagation();
    setPocketHidden(!pocketHidden);
  });
  /* saat sembunyi, kantong kulitnya sendiri yang diklik untuk membuka */
  pocketEl.addEventListener("click", function(){
    if (mode === "kantong" && pocketHidden) setPocketHidden(false);
  });

  /* ---------- mode Kantong | Slide: kartu yang sama, dua cara memilih ---------- */
  var modeBtn = $id("modeBtn"), modeLabel = $id("modeLabel");
  function syncModeBtn(){
    modeLabel.textContent = mode === "slide" ? "Slide" : "Kantong";
    modeBtn.setAttribute("aria-label", mode === "slide"
      ? "Mode Slide, ketuk untuk pindah ke Kantong"
      : "Mode Kantong, ketuk untuk pindah ke Slide");
  }
  var dotsEl = $id("dots");
  var dotsBtns = WALLETS.map(function(w, i){
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", "Tampilkan " + w.name);
    b.innerHTML = "<i></i>";
    b.addEventListener("click", function(){ goSlide(i, 0); });
    dotsEl.appendChild(b);
    return b;
  });
  function updateDots(){
    dotsBtns.forEach(function(b, i){
      b.setAttribute("aria-current", i === slideIndex ? "true" : "false");
    });
  }
  /* will-change hanya selama bergerak, dicabut saat diam. Slide: persis
     seperti sebelumnya (kartu + kantong + uang). Kantong: semua elemen
     yang berubah per frame ikut dipromosikan supaya opacity/transform
     panel mutasi, total, mulut kantong, strip, dim, dan kilau
     dikerjakan kompositor, bukan repaint — dim/kilau di dalam kartu
     tidak lagi menginvalidasi raster kartu tiap frame. Dim hanya kartu
     non-aktif (yang berubah), kilau hanya kartu aktif. */
  var wcKey = "", wcSel = 0;
  function setWillChange(on){
    if (active >= 0) wcSel = active;
    var key = !on ? "" : (mode === "kantong" ? "k" + wcSel : "s");
    if (key === wcKey) return;
    wcKey = key;
    var kantong = key.charAt(0) === "k";
    cards.forEach(function(c){ c.style.willChange = on ? "transform" : ""; });
    snapLayers.forEach(function(l){ l.style.willChange = on ? "transform" : ""; });
    pocketEl.style.willChange = on ? "transform" : "";
    pocketMaskEl.style.willChange = kantong ? "transform" : "";
    billsEl.style.willChange = on ? "transform" : "";
    stripBtns.forEach(function(b){ b.style.willChange = kantong ? "transform" : ""; });
    mouthEl.style.willChange = kantong ? "transform" : "";
    detailEl.style.willChange = kantong ? "opacity, transform" : "";
    totalEl.style.willChange = kantong ? "opacity, transform" : "";
    dims.forEach(function(d, i){ d.style.willChange = kantong && i !== wcSel ? "opacity" : ""; });
    shines.forEach(function(s, i){ if (s) s.style.willChange = kantong && i === wcSel ? "opacity" : ""; });
  }
  function goSlide(idx, vel){
    if (pocketHidden || coverP > 0.02) return; /* dek terkunci di dalam dompet */
    var prevSlide = slideIndex;
    slideIndex = clamp(idx, 0, 3);
    if (slideIndex !== prevSlide && slideDetail) setSlideDetail(false);
    if (slideIndex === 0 || prevSlide === 0)
      charmImpulse(slideIndex === prevSlide ? 0.9 : (slideIndex > prevSlide ? -1.4 : 1.4));
    active = slideIndex; isOpen = true;
    if (vel != null) slideVel = vel;
    pendingCelebrate = slideIndex > 0 ? slideIndex : -1; /* dirayakan saat menetap */
    fillDetail(slideIndex);
    updateDots();
    syncSnapAccess();
    wake();
  }
  function setMode(m){
    PREFS.mode = m; savePrefs();
    if (m === mode) return;
    hideAccount();
    mode = m;
    root.setAttribute("data-mode", m);
    syncModeBtn();
    lastCardT = ["", "", "", ""]; lastDim = [-1, -1, -1, -1]; lastShine = [-1, -1, -1, -1];
    /* pindah mode: kartu yang tadi disembunyikan total di dalam
       kantong harus terlihat lagi (Slide menampilkannya sebagai dek;
       Kantong sembunyi akan menyembunyikannya lagi lewat frame) */
    lastCardVis = new Array(N).fill("");
    cards.forEach(function(c){ c.style.visibility = ""; });
    lastPocketT = ""; /* penutup + muka kantong dipasang ulang frame berikutnya */
    lastTotalVis = ""; lastDetailVis = ""; lastDetailPE = ""; kantongMoving = false;
    metrics();
    if (m === "slide"){
      /* kartu aktif, aksen, dan hiasan tidak direset — hanya cara memilihnya */
      slideIndex = active >= 0 ? active : (pocketHidden ? coverPrevIndex : slideIndex);
      active = slideIndex; isOpen = true; blend = 1; blendTarget = 1;
      slidePos = pocketHidden ? 0
        : (REDUCED ? slideIndex : slideIndex + 0.22);
      slideVel = 0;
      pendingCelebrate = !pocketHidden && slideIndex > 0 ? slideIndex : -1;
      slideDetail = false; slideDetailP = 0; slideDetailV = 0;
      fillDetail(slideIndex); updateDots();
      actionsEl.classList.add("on");
      totalEl.style.opacity = "0"; totalEl.style.visibility = "hidden";
      detailEl.style.opacity = "0";
      detailEl.style.visibility = "hidden";
      detailEl.style.transform = "translateY(18px)";
      detailEl.style.pointerEvents = "none";
      footHint.textContent = pocketHidden
        ? "Semua kartu di dalam Dompet Hidup. Tekan kancingnya untuk menampilkan."
        : "Geser ke Dompet Hidup, tekan kancingnya untuk menyembunyikan semua kartu.";
      if (pocketHidden){
        /* keadaan sembunyi satu: masuk Slide langsung muka Dompet
           Hidup berzipper tertutup, panggung ringkas */
        coverPrevIndex = slideIndex; coverStartPos = slideIndex;
        resetCover(1);
        setStageCompact(true);
      } else {
        resetCover(0);
        setStageCompact(false);
      }
      syncMask();
      syncStripAccess();
      syncSnapAccess();
    } else if (pocketHidden) {
      /* pilihan sembunyi bertahan selama sesi: kembali ke Kantong tetap
         di dalam, hanya muka kantong kulit yang terlihat */
      active = -1; isOpen = false; blend = 0; blendTarget = 0; blendV = 0; lastBlendKey = -1;
      gateAt = new Array(N).fill(0);
      for (var i = 0; i < N; i++){ y[i] = hiddenTop; vy[i] = 0; rx[i] = 0; ry[i] = 0; }
      actionsEl.classList.remove("on");
      totalHint.textContent = "Kartu di dalam kantong. Ketuk kantongnya atau kancingnya untuk menampilkan.";
      footHint.textContent = "Kartu tersembunyi di dalam kantong.";
      syncMask();
      syncStripAccess();
      syncSnapAccess();
      setStageCompact(true); /* kantong langsung naik, tanpa ruang kosong */
    } else {
      resetCover(0);
      active = slideIndex; isOpen = true; blend = 1; blendTarget = 1; lastBlendKey = -1;
      var t = targets();
      for (var i = 0; i < N; i++){ y[i] = t.tops[i] + (REDUCED ? 0 : 26); vy[i] = 0; rx[i] = 0; ry[i] = 0; }
      fillDetail(active);
      actionsEl.classList.add("on");
      totalHint.textContent = "Tarik strip kartu, atau tekan kancing di kantong untuk menyembunyikan.";
      footHint.textContent = "Seret kartu turun, atau ketuk Kembalikan.";
      setStageCompact(false);
      syncMask();
      syncStripAccess();
      syncSnapAccess();
    }
    charmPrev = null; charmPrevVel = null;
    charmImpulse(m === "slide" ? -1.7 : 1.3);
    wake();
  }
  modeBtn.addEventListener("click", function(){
    setMode(mode === "slide" ? "kantong" : "slide");
  });
  root.setAttribute("data-mode", "kantong");
  syncModeBtn();
  updateDots();

  function slideFrame(now, dt){
    var moving = false, i;
    if (now < stageAnimUntil){ geometry(); moving = true; }
    /* progres sembunyi/tampil Slide */
    if (coverDur > 0){
      var ct = clamp((now - coverStart) / coverDur, 0, 1);
      coverP = lerp(coverFrom, coverTo, ct);
      moving = true;
      if (!coverCharmDone && ((coverTo === 1 && coverP > 0.92) ||
                              (coverTo === 0 && coverP < 0.08))){
        coverCharmDone = true;
        charmImpulse(coverTo === 1 ? -0.9 : 0.9); /* zipper mentok, gantelan berayun kecil */
      }
      if (ct >= 1){
        coverP = coverTo; coverDur = 0;
        if (coverTo === 0) slidePos = slideIndex;
        lastCoverKey = "";
        syncSnapAccess(); syncAvatars();
      }
    }
    applyCoverVisuals();
    var deckP = coverPhase(0, 0.42);
    var posEff = coverP > 0.001 ? lerp(coverStartPos, 0, deckP) : slidePos;
    if (!slideDrag && coverP < 0.001){
      if (REDUCED){ slidePos = slideIndex; slideVel = 0; }
      else {
        slideVel += (-150 * (slidePos - slideIndex) - 21 * slideVel) * dt;
        slidePos += slideVel * dt;
      }
      if (Math.abs(slidePos - slideIndex) > 0.0015 || Math.abs(slideVel) > 0.02) moving = true;
      else { slidePos = slideIndex; slideVel = 0; }
    } else if (slideDrag) moving = true;
    var spacing = Math.max(120, cardW * 0.85);
    for (i = 0; i < N; i++){
      var off = i - posEff, dist = Math.min(Math.abs(off), 1.6);
      var x = off * spacing;
      var yy = SLIDE_TOP + Math.min(dist, 1) * 11;
      var scale = 0.97 - Math.min(dist, 1) * 0.055;
      var rotY = clamp(off * -6.5, -10, 10) + (slideDrag ? clamp(slideVel * 2.2, -4, 4) : 0);
      if (coverP > 0.001 && i > 0){
        /* kartu dari kanan merapat masuk ke balik Dompet Hidup,
           berurutan dari yang terdekat, sampai hilang di dalamnya */
        var mergeP = coverPhase(0.12 + (i - 1) * 0.07, 0.58 + (i - 1) * 0.05);
        x = lerp(x, 0, mergeP);
        yy = lerp(yy, SLIDE_TOP, mergeP);
        scale = lerp(scale, 0.945, mergeP);
        rotY = lerp(rotY, 0, mergeP);
        dist = lerp(dist, 1, mergeP);
      }
      var tStr = "translate(" + x.toFixed(1) + "px," + yy.toFixed(1) + "px) perspective(950px) rotateY(" +
        rotY.toFixed(2) + "deg) scale(" + scale.toFixed(3) + ")";
      if (tStr !== lastCardT[i]){
        lastCardT[i] = tStr;
        cards[i].style.transform = tStr;
        stripBtns[i].style.transform = tStr;
        snapLayers[i].style.transform = tStr;
      }
      var cz = (coverP > 0.001 && deckP > 0.5)
        ? (i === 0 ? 24 : 23 - i) /* Dompet Hidup jadi penutup di depan */
        : 20 - Math.round(dist * 5);
      if (cz !== lastCardZ[i]){ lastCardZ[i] = cz; cards[i].style.zIndex = cz; }
      var sz = cz + 10;
      if (sz !== lastStripZ[i]){ lastStripZ[i] = sz; stripBtns[i].style.zIndex = sz; }
      if (sz + 1 !== lastSnapZ[i]){ lastSnapZ[i] = sz + 1; snapLayers[i].style.zIndex = sz + 1; }
      var dimQ = Math.round(Math.min(dist, 1) * 0.36 * 50) / 50;
      if (dimQ !== lastDim[i]){ lastDim[i] = dimQ; dims[i].style.opacity = dimQ; }
      /* bayangan bergeser mengikuti tilt geseran kartu tengah saja */
      updateTiltShade(i, i === slideIndex && coverP < 0.001 ? clamp(rotY, -4, 4) : 0, 0);
      /* kilau membeku selama geser; hidup lagi saat kartu diam */
      if (shines[i] && !slideDrag){
        var shineQ = i === slideIndex ? 0.5 : 0;
        if (shineQ !== lastShine[i]){ lastShine[i] = shineQ; shines[i].style.opacity = shineQ; }
        if (shinePos[i] && shineQ > 0){
          var posKey = shinePos[i].x + "," + shinePos[i].y;
          if (posKey !== lastShinePosKey[i]){
            lastShinePosKey[i] = posKey;
            shines[i].style.setProperty("--mx", shinePos[i].x + "%");
            shines[i].style.setProperty("--my", shinePos[i].y + "%");
          }
        }
      }
    }
    /* kartu cashless menetap di tengah: sapuan kilau + denyut
       contactless sekali, lalu diam */
    if (pendingCelebrate >= 0 && !slideDrag && coverP < 0.001 &&
        Math.abs(slidePos - slideIndex) < 0.02 && Math.abs(slideVel) < 0.06){
      var celebrateIdx = pendingCelebrate; pendingCelebrate = -1;
      if (celebrateIdx === slideIndex) celebrateCard(celebrateIdx);
    }
    /* uang menyembul dari tepi atas; saat sembunyi ia turun masuk
       ke dalam dompet mengikuti progres yang sama */
    cashTarget = lerp(-6, 72, coverPhase(0.30, 0.68));
    if (REDUCED){ cashShift = cashTarget; cashVel = 0; }
    else {
      cashVel += (-95 * (cashShift - cashTarget) - 14.5 * cashVel) * dt;
      cashShift += cashVel * dt;
    }
    if (updateCashSwap(now)) moving = true; /* uang masuk/keluar ganti kurs */
    var billsT = "translateY(" + (cashShift + swapShift).toFixed(1) + "px) rotate(" +
      (clamp(-slideVel * 1.1, -1.8, 1.8) + swapShift * 0.016).toFixed(2) + "deg)";
    if (billsT !== lastBillsT){ lastBillsT = billsT; billsEl.style.transform = billsT; }
    if (Math.abs(cashShift - cashTarget) > 0.1 || Math.abs(cashVel) > 1.5) moving = true;
    if (charmStep(-posEff * spacing, SLIDE_TOP + Math.min(Math.abs(posEff), 1) * 11, dt)) moving = true;
    /* rincian bawah: pegas buka-tutup; tertutup = tak terlihat dan
       tak bisa diketuk (tombol Mutasi/Cek Saldo/Hias ikut hilang) */
    var dTarget = (slideDetail && !pocketHidden) ? 1 : 0;
    if (REDUCED){ slideDetailP = dTarget; slideDetailV = 0; }
    else {
      slideDetailV += (-140 * (slideDetailP - dTarget) - 20 * slideDetailV) * dt;
      slideDetailP = clamp(slideDetailP + slideDetailV * dt, -0.02, 1.02);
    }
    if (Math.abs(slideDetailP - dTarget) > 0.003 || Math.abs(slideDetailV) > 0.01) moving = true;
    var dFade = clamp(slideDetailP, 0, 1) * (1 - coverPhase(0, 0.30));
    detailEl.style.opacity = dFade.toFixed(3);
    detailEl.style.transform = "translateY(" + (18 * (1 - clamp(slideDetailP, 0, 1))).toFixed(2) + "px)";
    detailEl.style.visibility = dFade < 0.02 ? "hidden" : "visible";
    detailEl.style.pointerEvents = dFade > 0.6 ? "auto" : "none";
    syncAvatars();
    setWillChange(moving);
    if (moving){ rafId = requestAnimationFrame(frame); }
    else rafId = null;
  }

  /* ---------- editor Hias kartu ---------- */
  var editorEl = $id("editor");
  var backdropEl = $id("edBackdrop");
  var pvArt = $id("pvArt");
  var edIdx = 0, edReturnFocus = null, edCloseTimer = null;
  function showToast(msg){
    var t = $id("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function(){
      t.classList.remove("show");
      t.textContent = "";
    }, 2600);
  }
  function sliderRow(label, min, max, step, value, unit, onInput){
    var row = document.createElement("div"); row.className = "slider-row";
    var lab = document.createElement("label"); lab.textContent = label;
    var input = document.createElement("input");
    input.type = "range"; input.min = min; input.max = max; input.step = step; input.value = value;
    input.setAttribute("aria-label", label);
    var val = document.createElement("span"); val.className = "sval";
    val.textContent = Math.round(value) + unit;
    input.addEventListener("input", function(){
      val.textContent = Math.round(Number(input.value)) + unit;
      onInput(Number(input.value));
    });
    row.appendChild(lab); row.appendChild(input); row.appendChild(val);
    row._input = input; row._val = val; row._unit = unit;
    return row;
  }
  function syncSlider(row, value){
    if (!row) return;
    row._input.value = value;
    row._val.textContent = Math.round(value) + row._unit;
  }
  var tuneRows = {}, photoRows = {};
  /* thumbnail hiasan kulit dilukis sekali lalu bitmapnya dipakai ulang:
     galeri dirender ulang tiap pilihan diketuk, tekstur berat (butiran
     pari, sisik) tidak dilukis dari nol berulang kali */
  var leatherThumbCache = {};
  function tuneApply(){
    var deco = decos[edIdx];
    [decoLayers[edIdx], pvArt].forEach(function(el){
      var scrim = el.querySelector(".deco-scrim");
      if (scrim) scrim.style.opacity = Math.max(0, Math.min(1, deco.overlay * 1.7));
      var canvas = el.querySelector("canvas");
      if (canvas && edIdx === 0) canvas.style.opacity = deco.patternOpacity / 0.9;
    });
  }
  function photoApply(){
    var deco = decos[edIdx];
    [decoLayers[edIdx], pvArt].forEach(function(el){
      var img = el.querySelector("img.deco-img");
      if (img) photoStyle(img, deco);
    });
    syncSlider(photoRows.zoom, deco.imageZoom * 100);
    syncSlider(photoRows.x, deco.imageX);
    syncSlider(photoRows.y, deco.imageY);
    syncSlider(photoRows.rot, deco.imageRot);
  }
  function renderEditor(){
    var i = edIdx, deco = decos[i], isLeather = i === 0;
    $id("edTitle").textContent = "Hias " + WALLETS[i].name;
    $id("edCap").textContent = isLeather
      ? "Hiasan penuh permukaan di bawah jahitan kulit; nama ter-press, saldo, zipper saku koin, koin, dan gantelannya tetap terbaca di atasnya. Tampil sama di mode Kantong dan Slide. Warna kulit dan hiasannya mengikuti tema Tembaga, Sage, atau Frost di atas — ganti tema, hiasan terpasang langsung menyesuaikan tanpa dipilih ulang. Mata uang tunainya mengikuti pemilih JPY/IDR di header aplikasi; hiasan tetap bekerja di kedua mata uang."
      : "Desain utuh memenuhi muka kartu, seperti kartu custom bank. Tampil sama di mode Kantong dan Slide.";
    var preview = $id("edPreview");
    preview.className = "ed-preview" + (isLeather ? " leather" : "");
    preview.style.touchAction = (!isLeather && deco.design === "foto") ? "none" : "pan-y";
    $id("pvName").textContent = WALLETS[i].name;
    $id("pvSub").textContent = isLeather ? CASH[CASH_CUR].sub :
      WALLETS[i].sub;
    $id("pvBal").textContent = pocketHidden ? balMask(i) : walletFmt(i, walletBalance(i));
    $id("pvChip").style.display = isLeather ? "none" : "block";
    setPreviewAvatar(i);
    pvAvatar.style.display = isLeather ? "none" : "";
    pvCharmWrap.hidden = !isLeather || charmChoice === "tanpa";
    $id("pvHint").hidden = isLeather || deco.design !== "foto" || !deco.image;
    renderDecoInto(pvArt, i, true);
    paintPreviewZipper(isLeather);
    $id("edGalleryTitle").textContent = isLeather ? "Hiasan kulit" : "Desain utuh siap pakai";
    $id("edGalleryCap").textContent = isLeather
      ? "Satu hiasan menyatu di seluruh muka dompet — bahan, anyaman, tambalan, atau ukiran, bukan stiker kecil. Thumbnail menunjukkan warna tema aktif."
      : "Satu artwork memenuhi seluruh muka kartu; chip, nama, dan saldo tetap terbaca di atasnya.";
    /* galeri */
    var gallery = $id("edGallery");
    gallery.innerHTML = "";
    var designs = (isLeather ? LEATHER_DESIGNS : CARD_DESIGNS).slice();
    if (!isLeather && deco.image)
      designs.push({ id:"foto", label:"Foto sendiri", desc:"Foto dari perangkatmu, full-card" });
    designs.forEach(function(d){
      var b = document.createElement("button");
      b.type = "button"; b.className = "thumb";
      b.setAttribute("aria-pressed", deco.design === d.id ? "true" : "false");
      b.setAttribute("aria-label", "Pasang hiasan " + d.label + " pada " + WALLETS[i].name);
      var art = document.createElement("span"); art.className = "th-art";
      if (d.id === "foto" && deco.image){
        var im = document.createElement("img"); im.src = deco.image; im.alt = ""; art.appendChild(im);
      } else if (d.src){
        var im2 = document.createElement("img"); im2.src = d.src; im2.alt = ""; im2.loading = "lazy";
        art.appendChild(im2);
      } else if (d.svg){
        art.innerHTML = d.svg === "seigaiha" ? seigaihaSVG() : guillocheSVG();
      } else if (isLeather && d.id !== "polos"){
        art.style.background = "linear-gradient(150deg,var(--wallet-hi),var(--wallet-mid) 52%,var(--wallet-lo))";
        var holder = document.createElement("span");
        holder.style.cssText = "position:absolute;inset:0";
        art.appendChild(holder);
        requestAnimationFrame(function(){
          if (!holder.clientWidth) return;
          var cached = leatherThumbCache[THEME + "|" + d.id];
          if (cached){
            makeCanvas(holder, function(ctx, w, h){ ctx.drawImage(cached, 0, 0, w, h); });
          } else {
            makeCanvas(holder, leatherPatternPainter(d.id, 0.95));
            var cv = holder.querySelector("canvas");
            if (cv) leatherThumbCache[THEME + "|" + d.id] = cv;
          }
        });
      } else {
        art.style.background = isLeather
          ? "linear-gradient(150deg,var(--wallet-hi),var(--wallet-mid) 52%,var(--wallet-lo))"
          : "linear-gradient(155deg,#8f5730,#683d1e 52%,#42240f)";
      }
      var meta = document.createElement("span"); meta.className = "th-meta";
      meta.innerHTML = "<b></b><span></span>";
      meta.querySelector("b").textContent = d.label;
      meta.querySelector("span").textContent = d.desc;
      b.appendChild(art); b.appendChild(meta);
      b.addEventListener("click", function(){
        deco.design = d.id;
        if (d.overlay != null) deco.overlay = d.overlay;
        applyDeco(i);
        renderEditor();
        showToast(d.label + " terpasang di " + WALLETS[i].name + ".");
      });
      gallery.appendChild(b);
    });
    /* penalaan */
    var tune = $id("edTune");
    tune.innerHTML = ""; tuneRows = {};
    if (deco.design !== "polos"){
      var h = document.createElement("h3"); h.textContent = "Penalaan"; tune.appendChild(h);
      if (isLeather){
        tuneRows.pattern = sliderRow("Kepekatan pola", 30, 100, 1, deco.patternOpacity * 100 / 0.9, "%", function(v){
          deco.patternOpacity = v / 100 * 0.9; tuneApply();
        });
        tune.appendChild(tuneRows.pattern);
      } else {
        tuneRows.overlay = sliderRow("Lapisan gelap", 0, 80, 1, deco.overlay * 100, "%", function(v){
          deco.overlay = v / 100; tuneApply();
        });
        tune.appendChild(tuneRows.overlay);
      }
    }
    /* pilihan avatar (cashless): delapan karakter Geng Avatar Hewan,
       tersimpan per kartu; dompet kulit tanpa avatar */
    var avBox = $id("edAvatar");
    avBox.innerHTML = "";
    if (!isLeather){
      var ah = document.createElement("h3"); ah.textContent = "Avatar kartu"; avBox.appendChild(ah);
      var acap = document.createElement("p"); acap.className = "cap";
      acap.textContent = "Karakter Geng Avatar Hewan di lencana kanan atas kartu; bergerak saat kartu terlihat, diam saat tersembunyi di kantong. Pilihan tersimpan untuk " + WALLETS[i].name + " dan tampil sama di mode Kantong dan Slide.";
      avBox.appendChild(acap);
      var agrid = document.createElement("div"); agrid.className = "avatar-grid";
      agrid.setAttribute("role", "group");
      agrid.setAttribute("aria-label", "Pilihan avatar " + WALLETS[i].name);
      AVATARS.forEach(function(av){
        var b = document.createElement("button");
        b.type = "button"; b.className = "avatar-opt";
        b.setAttribute("aria-pressed", cardAvatar[i] === av.id ? "true" : "false");
        b.setAttribute("aria-label", "Pasang avatar " + av.name + " (" + av.desc.toLowerCase() + ") pada " + WALLETS[i].name);
        var art = document.createElement("span"); art.className = "ao-art";
        var im = document.createElement("img");
        im.src = "assets/dompet/" + av.poster; im.alt = ""; im.loading = "lazy";
        art.appendChild(im);
        var nm = document.createElement("b"); nm.textContent = av.name;
        var ds = document.createElement("span"); ds.textContent = av.desc;
        b.appendChild(art); b.appendChild(nm); b.appendChild(ds);
        b.addEventListener("click", function(){
          if (cardAvatar[i] !== av.id){
            cardAvatar[i] = av.id;
            applyCardAvatar(i);
          }
          renderEditor();
          showToast("Avatar " + av.name + " terpasang di " + WALLETS[i].name + ".");
        });
        agrid.appendChild(b);
      });
      avBox.appendChild(agrid);
    }
    /* foto sendiri (cashless) */
    var photo = $id("edPhoto");
    photo.innerHTML = ""; photoRows = {};
    if (isLeather){
      var ch = document.createElement("h3"); ch.textContent = "Gantelan dompet"; photo.appendChild(ch);
      var ccap = document.createElement("p"); ccap.className = "cap";
      ccap.textContent = "Bandul kecil di ring kuningan tepi dompet; berayun mengikuti gerakan dompet lalu reda sendiri. Tampil sama di mode Kantong dan Slide.";
      photo.appendChild(ccap);
      var crow = document.createElement("div"); crow.className = "chip-row";
      crow.setAttribute("role", "group"); crow.setAttribute("aria-label", "Pilihan gantelan dompet");
      CHARMS.forEach(function(c){
        var cb = document.createElement("button");
        cb.type = "button"; cb.className = "chip-btn"; cb.textContent = c.label;
        cb.setAttribute("aria-pressed", charmChoice === c.id ? "true" : "false");
        cb.addEventListener("click", function(){
          charmChoice = c.id; PREFS.charm = c.id; savePrefs();
          applyCharm();
          charmImpulse(1.6);
          renderEditor();
          showToast(c.id === "tanpa" ? "Gantelan dilepas dari " + WALLETS[0].name + "." :
            "Gantelan " + c.label + " terpasang di " + WALLETS[0].name + ".");
        });
        crow.appendChild(cb);
      });
      photo.appendChild(crow);
    } else {
      var ph = document.createElement("h3"); ph.textContent = "Foto sendiri"; photo.appendChild(ph);
      var cap = document.createElement("p"); cap.className = "cap";
      cap.textContent = "Fotomu memenuhi muka kartu seperti program kartu foto custom bank. Foto hanya di perangkat ini, tidak diunggah ke mana pun.";
      photo.appendChild(cap);
      var pick = document.createElement("button");
      pick.type = "button"; pick.className = "btn ghost"; pick.style.width = "100%";
      pick.textContent = deco.image ? "Ganti foto dari perangkat" : "Pilih foto dari perangkat";
      pick.addEventListener("click", function(){ $id("edFile").click(); });
      photo.appendChild(pick);
      if (deco.image){
        var fitRow = document.createElement("div"); fitRow.className = "chip-row";
        fitRow.setAttribute("role", "group"); fitRow.setAttribute("aria-label", "Mode pengepasan foto");
        [["cover", "Penuhi"], ["contain", "Utuh"], ["stretch", "Regang"]].forEach(function(m){
          var c = document.createElement("button");
          c.type = "button"; c.className = "chip-btn"; c.textContent = m[1];
          c.setAttribute("aria-pressed", deco.imageFit === m[0] ? "true" : "false");
          c.addEventListener("click", function(){
            deco.imageFit = m[0]; deco.design = "foto";
            applyDeco(i); renderEditor();
          });
          fitRow.appendChild(c);
        });
        var reset = document.createElement("button");
        reset.type = "button"; reset.className = "chip-btn"; reset.textContent = "Atur ulang";
        reset.addEventListener("click", function(){
          deco.imageFit = "cover"; deco.imageZoom = 1; deco.imageX = 50; deco.imageY = 50; deco.imageRot = 0;
          deco.design = "foto"; applyDeco(i); renderEditor();
        });
        fitRow.appendChild(reset);
        photo.appendChild(fitRow);
        photoRows.zoom = sliderRow("Zoom foto", 50, 300, 1, deco.imageZoom * 100, "%", function(v){
          deco.imageZoom = v / 100; deco.design = "foto"; photoApply();
        });
        photoRows.x = sliderRow("Posisi foto X", 0, 100, 1, deco.imageX, "%", function(v){
          deco.imageX = v; deco.design = "foto"; photoApply();
        });
        photoRows.y = sliderRow("Posisi foto Y", 0, 100, 1, deco.imageY, "%", function(v){
          deco.imageY = v; deco.design = "foto"; photoApply();
        });
        photoRows.rot = sliderRow("Putaran foto", -45, 45, 1, deco.imageRot, "°", function(v){
          deco.imageRot = v; deco.design = "foto"; photoApply();
        });
        [photoRows.zoom, photoRows.x, photoRows.y, photoRows.rot].forEach(function(r){ photo.appendChild(r); });
      }
    }
    syncAvatars();
  }
  function openEditor(i){
    editorOpen = true;
    /* panel Dompet Saya z-30 kalah dari dock bawah z-50: naikkan
       selama editor terbuka supaya lembar + tombol Selesai utuh
       di atas bottom nav dan tombol + (temuan Gmr 19 Des 22:52) */
    var panel = root.closest ? root.closest(".dompet-panel") : null;
    if (panel) panel.style.zIndex = "90";
    edIdx = i;
    edReturnFocus = document.activeElement;
    clearTimeout(edCloseTimer);
    /* tampilkan dulu baru render: pratinjau hiasan dilukis ke canvas
       seukuran elemennya, elemen tersembunyi ukurannya nol */
    editorEl.hidden = false;
    renderEditor();
    requestAnimationFrame(function(){
      editorEl.classList.add("open");
      backdropEl.classList.add("open");
      $id("edClose").focus();
    });
  }
  function closeEditor(){
    editorOpen = false;
    syncAvatars();
    editorEl.classList.remove("open");
    backdropEl.classList.remove("open");
    edCloseTimer = setTimeout(function(){
      editorEl.hidden = true;
      var panel = root.closest ? root.closest(".dompet-panel") : null;
      if (panel && !editorOpen) panel.style.zIndex = "";
    }, REDUCED ? 0 : 450);
    if (edReturnFocus && edReturnFocus.focus) edReturnFocus.focus();
  }
  $id("btnHias").addEventListener("click", function(){
    openEditor(active >= 0 ? active : slideIndex);
  });
  $id("edClose").addEventListener("click", closeEditor);
  $id("edDone").addEventListener("click", closeEditor);
  backdropEl.addEventListener("click", closeEditor);
  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && !editorEl.hidden) closeEditor();
  });
  $id("edFile").addEventListener("change", function(e){
    var file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    var deco = decos[edIdx];
    var reader = new FileReader();
    reader.onload = function(){
      var im = new Image();
      im.onload = function(){
        var maxSide = 1024, sc = Math.min(1, maxSide / Math.max(im.width, im.height));
        var cv = document.createElement("canvas");
        cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc);
        cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
        deco.image = cv.toDataURL("image/jpeg", 0.82);
        finishPhotoPick(deco);
      };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
    return;
    function finishPhotoPick(deco){
    deco.design = "foto";
    deco.imageFit = "cover"; deco.imageZoom = 1; deco.imageX = 50; deco.imageY = 50; deco.imageRot = 0;
    if (deco.overlay < 0.2) deco.overlay = 0.2;
    applyDeco(edIdx);
    renderEditor();
    showToast("Foto terpasang di " + WALLETS[edIdx].name + ". Seret/cubit di pratinjau untuk memaskan.");
    }
  });
  /* gestur foto di pratinjau: satu jari geser, dua jari cubit zoom + putar */
  (function(){
    var preview = $id("edPreview");
    var pointers = {}, start = null;
    function pts(){ return Object.keys(pointers).map(function(k){ return pointers[k]; }); }
    preview.addEventListener("pointerdown", function(e){
      var deco = decos[edIdx];
      if (edIdx === 0 || deco.design !== "foto" || !deco.image) return;
      try { preview.setPointerCapture(e.pointerId); } catch(_){}
      pointers[e.pointerId] = { x:e.clientX, y:e.clientY };
      var list = pts(), r = preview.getBoundingClientRect();
      start = {
        zoom:deco.imageZoom, rot:deco.imageRot, x:deco.imageX, y:deco.imageY,
        cx:list.reduce(function(s,p){ return s + p.x; }, 0) / list.length,
        cy:list.reduce(function(s,p){ return s + p.y; }, 0) / list.length,
        dist:list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0,
        ang:list.length > 1 ? Math.atan2(list[1].y - list[0].y, list[1].x - list[0].x) : 0,
        w:r.width, h:r.height
      };
    });
    preview.addEventListener("pointermove", function(e){
      if (!pointers[e.pointerId] || !start) return;
      pointers[e.pointerId] = { x:e.clientX, y:e.clientY };
      var deco = decos[edIdx], list = pts();
      var cx = list.reduce(function(s,p){ return s + p.x; }, 0) / list.length;
      var cy = list.reduce(function(s,p){ return s + p.y; }, 0) / list.length;
      var sign = deco.imageFit === "contain" ? 1 : -1;
      deco.imageX = clamp(start.x + sign * ((cx - start.cx) / start.w * 100) * 1.5 / start.zoom, 0, 100);
      deco.imageY = clamp(start.y + sign * ((cy - start.cy) / start.h * 100) * 1.5 / start.zoom, 0, 100);
      if (list.length > 1 && start.dist > 0){
        var dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
        var ang = Math.atan2(list[1].y - list[0].y, list[1].x - list[0].x);
        deco.imageZoom = clamp(start.zoom * dist / start.dist, 0.5, 3);
        deco.imageRot = clamp(start.rot + (ang - start.ang) * 180 / Math.PI, -45, 45);
      }
      photoApply();
    });
    function up(e){
      delete pointers[e.pointerId];
      if (!pts().length) start = null;
      else {
        var deco = decos[edIdx], list = pts(), r = preview.getBoundingClientRect();
        start = { zoom:deco.imageZoom, rot:deco.imageRot, x:deco.imageX, y:deco.imageY,
          cx:list[0].x, cy:list[0].y, dist:0, ang:0, w:r.width, h:r.height };
      }
    }
    preview.addEventListener("pointerup", up);
    preview.addEventListener("pointercancel", up);
  })();

  /* ---------- seret & ketuk ---------- */
  cards.forEach(function(card, i){
   [card, stripBtns[i]].forEach(function(el){
    el.addEventListener("pointerdown", function(e){
      if (e.button != null && e.button !== 0) return;
      try { el.setPointerCapture(e.pointerId); } catch(_){}
      if (mode === "slide"){
        if (pocketHidden || coverP > 0.02) return; /* terkunci di dalam dompet */
        cardRects[i] = card.getBoundingClientRect();
        pendingCelebrate = -1;
        slideDrag = { i:i, id:e.pointerId, startX:e.clientX, startY:e.clientY,
          startPos:slidePos, dx:0, dy:0, velX:0, lastX:e.clientX, lastT:performance.now(), moved:false };
        slideVel = 0;
        wake();
        return;
      }
      cardRects[i] = card.getBoundingClientRect();
      var tentative = !isOpen;
      if (tentative && active !== i){ active = i; fillDetail(i); }
      drag = {
        i:i, id:e.pointerId, startX:e.clientX, startY:e.clientY,
        baseY:y[i], dx:0, dy:0, vel:0, lastY:e.clientY, lastT:performance.now(),
        tentative:tentative, wasOpen:isOpen, prevActive:isOpen && active !== i ? active : -1,
        moved:false
      };
      vy[i] = 0;
      wake();
    });
    el.addEventListener("pointermove", function(e){
      /* posisi kilau tidak dihitung selama seret Kantong: kilau membeku
         selama gerakan, dan pointermove tinggal mengurus posisi kartu */
      if (shines[i] && !(mode === "kantong" && drag)){
        if (!cardRects[i]) cardRects[i] = card.getBoundingClientRect();
        var r = cardRects[i];
        shinePos[i] = {
          x: Math.round(clamp((e.clientX - r.left) / r.width * 100, 0, 100)),
          y: Math.round(clamp((e.clientY - r.top) / r.height * 100, 0, 100))
        };
        if (mode === "kantong" && !drag && isOpen && active === i && e.pointerType === "mouse"){
          ry[i] = clamp(((e.clientX - r.left) / r.width - 0.5) * 8, -4, 4);
          rx[i] = clamp((0.5 - (e.clientY - r.top) / r.height) * 7, -4, 4);
          rvx[i] = 0; rvy[i] = 0;
          wake();
        }
      }
      if (mode === "slide"){
        if (!slideDrag || slideDrag.i !== i || slideDrag.id !== e.pointerId) return;
        var nowS = performance.now();
        var instVelX = (e.clientX - slideDrag.lastX) / Math.max(1, nowS - slideDrag.lastT) * 1000;
        slideDrag.velX = slideDrag.velX * 0.65 + instVelX * 0.35;
        slideDrag.lastX = e.clientX; slideDrag.lastT = nowS;
        slideDrag.dx = e.clientX - slideDrag.startX;
        slideDrag.dy = e.clientY - slideDrag.startY;
        if (Math.abs(slideDrag.dx) > 5 || Math.abs(slideDrag.dy) > 5) slideDrag.moved = true;
        var spacing = Math.max(120, cardW * 0.85);
        var raw = slideDrag.startPos - slideDrag.dx / spacing;
        /* karet di ujung dek: tidak ada kartu kelima, tidak ada glitch kiri */
        if (raw < 0) raw = raw * 0.32;
        if (raw > 3) raw = 3 + (raw - 3) * 0.32;
        slidePos = raw;
        slideVel = -slideDrag.velX / spacing;
        var nearest = clamp(Math.round(slidePos), 0, N - 1);
        if (nearest !== slideIndex){ slideIndex = nearest; active = nearest; fillDetail(nearest); updateDots(); if (slideDetail) setSlideDetail(false); syncSnapAccess(); }
        wake();
        return;
      }
      if (!drag || drag.i !== i || drag.id !== e.pointerId) return;
      var now = performance.now();
      var instVel = (e.clientY - drag.lastY) / Math.max(1, now - drag.lastT) * 1000;
      drag.vel = drag.vel * 0.65 + instVel * 0.35;
      drag.lastY = e.clientY; drag.lastT = now;
      drag.dx = e.clientX - drag.startX;
      drag.dy = e.clientY - drag.startY;
      if (Math.abs(drag.dy) > 5 || Math.abs(drag.dx) > 5) drag.moved = true;

      var lo = OPEN_TOP - 16, hi;
      if (drag.tentative) hi = closedTop[i] + 20;
      else if (drag.prevActive >= 0) hi = drag.baseY + 14;
      else hi = closedTop[i] + 24;
      y[i] = clamp(drag.baseY + drag.dy, lo, hi);
      vy[i] = drag.vel;

      if (drag.tentative || (drag.wasOpen && drag.prevActive < 0)){
        var span = Math.max(1, closedTop[i] - OPEN_TOP);
        blend = clamp((closedTop[i] - y[i]) / span, 0, 1);
        blendV = clamp(-drag.vel / span, -3, 3);
      }
      wake();
    }, { passive:true });
    function end(e){
      if (mode === "slide"){
        if (!slideDrag || slideDrag.i !== i || slideDrag.id !== e.pointerId) return;
        var sd = slideDrag; slideDrag = null; cardRects[i] = null;
        if (!sd.moved){
          if (i === slideIndex) setSlideDetail(!slideDetail);
          else goSlide(i, 0);
          return;
        }
        var spacing = Math.max(120, cardW * 0.85);
        var vel = -sd.velX / spacing;
        var target = clamp(Math.round(slidePos + vel * 0.16), 0, N - 1);
        goSlide(target, vel);
        return;
      }
      if (!drag || drag.i !== i || drag.id !== e.pointerId) return;
      var d = drag; drag = null; cardRects[i] = null;
      var tap = !d.moved;
      if (d.prevActive >= 0){
        /* kartu lain yang menyembul: ketuk / tarik naik = ganti */
        if (tap || d.dy < -40 || d.vel < -420) openWallet(i, d.vel);
        else wake();
        return;
      }
      if (tap){
        if (isOpen && active === i) closeWallet(0); else openWallet(i, 0);
        return;
      }
      if (!d.wasOpen){
        if (d.dy < -44 || d.vel < -420) openWallet(i, d.vel);
        else closeWallet(d.vel);
      } else {
        if (d.dy > 44 || d.vel > 420) closeWallet(d.vel);
        else openWallet(i, d.vel);
      }
    }
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", function(){
      cardRects[i] = null;
      if (mode === "kantong" && !drag && isOpen && active === i){ rx[i] = 0; ry[i] = 0; wake(); }
    });
   });
    stripBtns[i].addEventListener("keydown", function(e){
      if (mode === "slide"){
        if (e.key === "ArrowRight"){ e.preventDefault(); goSlide(slideIndex + 1, 0); }
        else if (e.key === "ArrowLeft"){ e.preventDefault(); goSlide(slideIndex - 1, 0); }
        else if (e.key === "Enter" || e.key === " "){ e.preventDefault(); if (i === slideIndex) setSlideDetail(!slideDetail); else goSlide(i, 0); }
        return;
      }
      if (e.key === "Enter" || e.key === " "){
        e.preventDefault();
        if (isOpen && active === i) closeWallet(0); else openWallet(i, 0);
      }
      if (e.key === "Escape" && isOpen) closeWallet(0);
    });
  });

  $id("btnReturn").addEventListener("click", function(){
    if (mode === "slide") setSlideDetail(false); else closeWallet(0);
  });
  var toast = $id("toast"), toastTimer = null;
  $id("btnTransfer").addEventListener("click", function(){
    var i = active >= 0 ? active : slideIndex;
    if (typeof window.openTransferModal === "function"){
      window.openTransferModal();
      var src = document.getElementById("transfer-source");
      if (src && WALLETS[i]) src.value = WALLETS[i].id;
    }
  });
  $id("btnCekSaldo").addEventListener("click", function(){
    var i = active >= 0 ? active : slideIndex;
    if (WALLETS[i] && typeof window.openReconcileModal === "function")
      window.openReconcileModal(WALLETS[i].id);
  });

  /* pemilih tema: aksen UI dan keluarga warna kulit berganti bersama.
     Tekstur kulit/hiasan di-prerender ulang sekali per tema (thumbnail
     galeri ter-cache per tema+hiasan); saat seret tetap hanya
     transform/opacity yang bergerak. Hiasan terpasang tidak perlu
     dipilih ulang, keadaan sembunyi dan mode tidak disentuh. */
  function applyTheme(name){
    PREFS.accent = name; savePrefs();
    if (!THEMES[name]) return;
    root.setAttribute("data-accent", name);
    syncThemeBtn(name);
    if (name === THEME) return;
    THEME = name;
    OX = THEMES[name].wallet; BR = THEMES[name].pocket; DECO = THEMES[name].deco;
    paintLeather();       /* muka dompet, jahitan, zipper, kantong */
    applyDeco(0);         /* hiasan terpasang, warna tema baru */
    paintSnaps();         /* pantulan kulit di kancing terpasang */
    snapExamples.forEach(function(ex){ paintSnap(ex.cv, ex.ox, false, ex.id); });
    if (editorOpen) renderEditor(); /* pratinjau + thumbnail tema aktif */
  }
  var THEME_ORDER = ["tembaga", "sage", "frost"];
  var THEME_NAMES = { tembaga:"Tembaga", sage:"Sage", frost:"Frost" };
  function syncThemeBtn(name){
    themeDot.setAttribute("data-set", name);
    themeLabel.textContent = THEME_NAMES[name] || name;
    themeBtn.setAttribute("aria-label",
      "Tema " + (THEME_NAMES[name] || name) + ", ketuk untuk ganti tema");
  }
  themeBtn.addEventListener("click", function(){
    var cur = root.getAttribute("data-accent") || "tembaga";
    var next = THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length];
    applyTheme(next);
  });

  /* pemilih mata uang tunai: hanya Dompet Hidup yang berganti —
     lembaran, koin zipper, saldo, nama ter-press, panel mutasi, dan
     pratinjau Hias mengikuti; kartu lain tetap yen. Kembali ke Yen
     mengembalikan semuanya persis seperti semula. Hiasan kulit dan
     tema tidak disentuh. */
  root.setAttribute("data-cash", CASH_CUR);
  var _cashSub = root.querySelector(".card.hidup .sub");
  if (_cashSub) _cashSub.textContent = CASH[CASH_CUR].sub;
  /* penukaran datanya sendiri: dipanggil di titik uang tersembunyi
     di dalam dompet (atau langsung saat sembunyi/reduced-motion) */
  function applyCashData(cur, done){
    CASH_CUR = cur;
    root.setAttribute("data-cash", cur);
    root.querySelector(".card.hidup .sub").textContent = CASH[cur].sub;
    balOrig[0] = cashFmt(CASH[cur].balance);
    cards[0].setAttribute("data-label",
      WALLETS[0].name + ", saldo " + balOrig[0] + ". Ketuk atau tarik untuk mengangkat.");
    var ta = $id("totalAmount");
    var tm = $id("totalMini");
    if (ta) ta.classList.toggle("duo", cur === "rupiah");
    if (tm) tm.classList.toggle("duo", cur === "rupiah");
    paintCash(function(){
      if (editorOpen && edIdx === 0) renderEditor();
      if (done) done();
    });
    syncMask();
    showToast(cur === "rupiah"
      ? WALLETS[0].name + " mengikuti header IDR — lembaran, koin, dan saldonya rupiah."
      : WALLETS[0].name + " mengikuti header JPY — lembaran, koin, dan saldonya yen.");
  }
  function setCash(cur){
    if (!CASH[cur]) return;
    if (cashSwap){ pendingCash = cur; return; } /* klik balik diantrekan */
    if (cur === CASH_CUR) return;
    if (REDUCED || pocketHidden){ applyCashData(cur); return; }
    cashSwap = { to:cur, phase:"in", start:performance.now(), swapped:false };
    charmImpulse(cur === "rupiah" ? 1.0 : -1.0); /* gantelan ikut berayun kecil */
    wake();
  }

  /* total menghitung naik */
  var totalAmount = $id("totalAmount");
  var totalMini = $id("totalMini");
  if (REDUCED){ totalAmount.textContent = totalText(); if (totalMini) totalMini.textContent = totalText(); }
  else {
    var t0 = performance.now();
    (function count(now){
      var p = clamp((now - t0) / 950, 0, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      if (!pocketHidden)
        totalAmount.textContent = CASH_CUR === "rupiah" ? totalText() : fmt(Math.round(TOTAL * eased));
      if (totalMini) totalMini.textContent = totalAmount.textContent;
      if (p < 1) requestAnimationFrame(count);
    })(t0);
  }

  function layout(snap){
    metrics();
    if (snap){
      var t = targets();
      for (var i = 0; i < N; i++){ y[i] = t.tops[i]; vy[i] = 0; }
    }
    wake();
  }
  /* terapkan preferensi tersimpan per akun */
  if (PREFS.accent && PREFS.accent !== "tembaga") applyTheme(PREFS.accent);
  else syncThemeBtn("tembaga");
  decos.forEach(function(_, i){ applyDeco(i); });
  applyCharm();
  fillDetail(Math.min(1, N - 1));
  syncMask();
  syncSnapAccess();
  syncAvatars();
  layout(true);
  if (PREFS.mode === "slide") setMode("slide");
  if (PREFS.hidden) setPocketHidden(true);
  /* data nyata berubah (saldo/mutasi): perbarui di tempat tanpa
     membangun ulang komponen, animasi dan pilihan tidak terganggu */
  window.__dwUpdate = function(next){
    if (seq !== buildSeq) return;
    DATA = next;
    var nextDisp = next.displayCurrency === "IDR" ? "IDR" : "JPY";
    var dispChanged = nextDisp !== DISP_CUR;
    DISP_CUR = nextDisp;
    next.wallets.forEach(function(w, i){
      if (!WALLETS[i]) return;
      WALLETS[i].balance = w.balance;
      WALLETS[i].tx = w.tx;
      WALLETS[i].name = w.name;
      WALLETS[i].last4 = w.last4 || null;
    });
    /* 4 digit terakhir di muka kartu mengikuti data terbaru;
       nomor penuh yang sedang tampil dibuang */
    hideAccount();
    numOrig = numEls.map(function(el, i){
      if (!WALLETS[i] || !WALLETS[i].last4) return "";
      return i === 0 ? "••••  " + WALLETS[i].last4
        : "••••  ••••  ••••  " + WALLETS[i].last4;
    });
    CASH.yen.balance = next.cashYen;
    CASH.rupiah.balance = next.cashRp;
    TOTAL = WALLETS.reduce(function(s, w){ return s + w.balance; }, 0);
    balOrig = balEls.map(function(el, i){ return walletFmt(i, walletBalance(i)); });
    cards.forEach(function(card, i){
      card.setAttribute("data-label", WALLETS[i].name + ", saldo " +
        walletFmt(i, walletBalance(i)) + ". Ketuk atau tarik untuk mengangkat.");
    });
    filledIdx = -1;
    syncMask();
    if (editorOpen) renderEditor();
    /* header JPY/IDR diganti: uang tunai berganti beranimasi */
    if (dispChanged) setCash(DISP_CUR === "IDR" ? "rupiah" : "yen");
  };
  window.addEventListener("resize", function(){
    syncStageH();
    layout(false);
  });

  /* Awal buka kantong gelap (temuan Gmr 19 Des 22:52): komponen bisa
     dibangun saat dashboard masih tersembunyi (login/tab lain) —
     clientWidth 0 membuat makeCanvas menyerah dan tekstur kulit
     tidak pernah dilukis sampai tema diganti. ResizeObserver
     melukis ulang begitu panggung benar-benar berukuran, dan tiap
     perubahan ukuran yang berarti. */
  var lastStageW = 0;
  function ensurePainted(){
    if (seq !== buildSeq || !root.isConnected || !stage.clientWidth) return;
    var widthChanged = stage.clientWidth !== lastStageW;
    lastStageW = stage.clientWidth;
    var stale = leatherTargets.some(function(t, i){
      var sz = leatherSizes[i];
      return !sz || Math.abs(t[0].clientWidth - sz.w) > 2 ||
             Math.abs(t[0].clientHeight - sz.h) > 2;
    });
    if (!stale && !widthChanged) return;
    if (stale){
      paintLeather();
      for (var di = 0; di < N; di++) applyDeco(di);
      if (!root.querySelector(".billwrap canvas")) paintCash();
      paintSnaps();
    }
    /* lebar baru (termasuk tersembunyi->tampil): ukur ulang kartu
       lalu pasang tinggi panggung yang benar — inline lama bisa
       terpasang saat cardH masih 0/default */
    layout(false);
    syncStageH();
    layout(false);
  }
  if (window.ResizeObserver){
    var dwRO = new ResizeObserver(function(){ ensurePainted(); });
    dwRO.observe(stage);
  }
  requestAnimationFrame(ensurePainted);

  return function update(next) { if (window.__dwUpdate) window.__dwUpdate(next); };
}
