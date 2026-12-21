const form = document.getElementById("playlistForm");
const macInput = document.getElementById("mac");
const macHint = document.getElementById("macHint");
const keyInput = document.getElementById("key");
const nameInput = document.getElementById("name");
const urlInput = document.getElementById("url");
const pasteBtn = document.getElementById("pasteBtn");
const submitBtn = document.getElementById("submitBtn");
const statusEl = document.getElementById("status");

function formatMac(value) {
  const clean = value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 12);
  return clean.match(/.{1,2}/g)?.join(":") || clean;
}

function showStatus(type, message) {
  statusEl.hidden = false;
  statusEl.className = `status ${type}`;
  statusEl.textContent = message;
}

// Preload MAC address from QR code query parameter (?mac=...)
const params = new URLSearchParams(window.location.search);
const preloadedMac = params.get("mac");
if (preloadedMac) {
  macInput.value = formatMac(preloadedMac);
  macHint.textContent = "MAC address loaded from your TV's QR code.";
  keyInput.focus();
}

macInput.addEventListener("input", () => {
  macInput.value = formatMac(macInput.value);
});

pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      urlInput.value = text.trim();
    }
  } catch {
    urlInput.focus();
    showStatus("error", "Clipboard access blocked. Long-press the link box to paste.");
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const mac = macInput.value.trim();
  const key = keyInput.value.trim();
  const name = nameInput.value.trim();
  const url = urlInput.value.trim();

  if (!mac || mac.replace(/[^A-F0-9]/gi, "").length < 6) {
    showStatus("error", "Please enter a valid device MAC address.");
    return;
  }
  if (!/^\d{4,10}$/.test(key)) {
    showStatus("error", "Please enter the numeric device key shown on your TV.");
    return;
  }
  if (!/^https?:\/\/.+/i.test(url)) {
    showStatus("error", "Please paste a valid http:// or https:// M3U link.");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Sending...";
  statusEl.hidden = true;

  try {
    const res = await fetch("/api/playlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mac, key, name, url })
    });
    const data = await res.json();

    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Could not add playlist.");
    }

    showStatus(
      "ok",
      `Playlist "${data.name || "My IPTV Playlist"}" sent to ${data.mac}! Check your TV — it will load automatically.`
    );
  } catch (err) {
    showStatus("error", err.message || "Network error. Please try again.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Add Playlist";
  }
});
