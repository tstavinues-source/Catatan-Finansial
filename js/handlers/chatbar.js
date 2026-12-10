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
