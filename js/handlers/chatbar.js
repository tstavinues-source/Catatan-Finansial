// ============================================================================
// Kotak chat AI hanya tampil bila pengguna sudah memasukkan kunci AI
// (Gemini atau Groq) DAN sakelar "Tampilkan tombol chat" di pengaturan
// menyala. Tanpa kunci, kotak chat dan tombol gelembungnya hilang sama
// sekali agar layar lega. Pilihan sembunyi/tampil sesaat tersimpan di
// perangkat (localStorage); tombol melayang kecil memunculkannya kembali.
// ============================================================================
(function () {
  "use strict";
  const KEY = "aurafi_chat_hidden";

  function punyaKunciAI() {
    try {
      const s = (window.AuraState && AuraState.data && AuraState.data.settings) || {};
      const gem = Array.isArray(s.geminiKeysEncrypted) ? s.geminiKeysEncrypted.length : 0;
      const groq = Array.isArray(s.groqKeysEncrypted) ? s.groqKeysEncrypted.length : 0;
      return gem + groq > 0;
    } catch (e) { return false; }
  }
  function sakelarChatMenyala() {
    try {
      const s = (window.AuraState && AuraState.data && AuraState.data.settings) || {};
      return s.tampilkanChat !== false;
    } catch (e) { return true; }
  }

  function apply() {
    const bar = document.getElementById("chat-bar");
    const showBtn = document.getElementById("chat-show-btn");
    const layak = punyaKunciAI() && sakelarChatMenyala();
    let hidden = false;
    try {
      hidden = localStorage.getItem(KEY) === "1";
    } catch (e) {}
    if (!layak) hidden = true;
    if (bar) bar.classList.toggle("hidden", hidden);
    const omni = document.getElementById("omnipresent-input");
    if (omni) omni.classList.toggle("hidden", hidden);
    const fabWrap = document.querySelector(".fab-manual-wrap");
    if (fabWrap) fabWrap.classList.toggle("chat-tersembunyi", hidden);
    if (showBtn) {
      const tampilGelembung = layak && hidden;
      showBtn.classList.toggle("hidden", !tampilGelembung);
      showBtn.classList.toggle("flex", tampilGelembung);
    }
    const sakelar = document.getElementById("toggle-tampilkan-chat");
    if (sakelar) sakelar.checked = sakelarChatMenyala();
  }

  window.toggleChatBar = function (hide) {
    try {
      localStorage.setItem(KEY, hide ? "1" : "0");
    } catch (e) {}
    apply();
  };
  window.terapkanVisibilitasChat = apply;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();

// ============================================================================
// Tombol + (tambah transaksi) bisa digeser: klik sekali membuka formulir,
// tahan sebentar lalu geser untuk memindahkannya. Posisi terakhir tersimpan
// di perangkat dan dipakai lagi setiap aplikasi dibuka.
// ============================================================================
(function () {
  "use strict";
  const POS_KEY = "aurafi_fab_pos";
  const UKURAN = 54;
  const TAHAN_MS = 300;
  const GERAK_AMBANG = 8;

  function batas() {
    const nav = document.querySelector(".aura-dock-wrap");
    const navH = nav ? nav.getBoundingClientRect().height : 90;
    return {
      xMin: 8,
      xMax: Math.max(8, window.innerWidth - UKURAN - 8),
      yMin: 8,
      yMax: Math.max(8, window.innerHeight - navH - UKURAN - 8)
    };
  }
  function jepit(x, y) {
    const b = batas();
    return { x: Math.min(Math.max(x, b.xMin), b.xMax), y: Math.min(Math.max(y, b.yMin), b.yMax) };
  }
  function pasang(btn, x, y) {
    btn.style.position = "fixed";
    btn.style.left = x + "px";
    btn.style.top = y + "px";
    btn.style.right = "auto";
    btn.style.bottom = "auto";
  }
  function simpan(x, y) {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ x: Math.round(x), y: Math.round(y) })); } catch (e) {}
  }
  function muat() {
    try {
      const p = JSON.parse(localStorage.getItem(POS_KEY) || "null");
      if (p && isFinite(p.x) && isFinite(p.y)) return p;
    } catch (e) {}
    return null;
  }

  function init() {
    const btn = document.getElementById("btn-manual-fab");
    if (!btn || btn.dataset.seretSiap) return;
    btn.dataset.seretSiap = "1";
    btn.style.touchAction = "none";

    const tersimpan = muat();
    if (tersimpan) {
      const p = jepit(tersimpan.x, tersimpan.y);
      pasang(btn, p.x, p.y);
    } else {
      requestAnimationFrame(function () {
        const r = btn.getBoundingClientRect();
        if (r.width > 0) { const p = jepit(r.left, r.top); pasang(btn, p.x, p.y); }
      });
    }

    let menekan = false, menyeret = false, timer = null;
    let awalX = 0, awalY = 0, geserX = 0, geserY = 0, pid = null;

    function mulaiSeret() {
      menyeret = true;
      btn.classList.add("fab-seret");
    }
    btn.addEventListener("pointerdown", function (e) {
      menekan = true; menyeret = false; pid = e.pointerId;
      const r = btn.getBoundingClientRect();
      awalX = e.clientX; awalY = e.clientY;
      geserX = e.clientX - r.left; geserY = e.clientY - r.top;
      try { btn.setPointerCapture(pid); } catch (err) {}
      timer = setTimeout(function () { if (menekan) mulaiSeret(); }, TAHAN_MS);
    });
    btn.addEventListener("pointermove", function (e) {
      if (!menekan || e.pointerId !== pid) return;
      if (!menyeret && Math.hypot(e.clientX - awalX, e.clientY - awalY) > GERAK_AMBANG) {
        clearTimeout(timer);
        mulaiSeret();
      }
      if (menyeret) {
        const p = jepit(e.clientX - geserX, e.clientY - geserY);
        pasang(btn, p.x, p.y);
      }
    });
    function selesai(e) {
      if (!menekan || (pid !== null && e.pointerId !== pid)) return;
      clearTimeout(timer);
      menekan = false;
      if (menyeret) {
        menyeret = false;
        btn.classList.remove("fab-seret");
        const r = btn.getBoundingClientRect();
        simpan(r.left, r.top);
        const cegah = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
        btn.addEventListener("click", cegah, { capture: true, once: true });
        setTimeout(function () { btn.removeEventListener("click", cegah, { capture: true }); }, 400);
      }
      pid = null;
    }
    btn.addEventListener("pointerup", selesai);
    btn.addEventListener("pointercancel", selesai);
    window.addEventListener("resize", function () {
      const r = btn.getBoundingClientRect();
      const p = jepit(r.left, r.top);
      pasang(btn, p.x, p.y);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
