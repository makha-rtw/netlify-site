import { getStore } from "@netlify/blobs";

const memoryFallback = new Map();

function normalizeMac(mac = "") {
  return String(mac).trim().toUpperCase().replace(/[^A-F0-9]/g, "");
}

function formatMac(raw = "") {
  const clean = normalizeMac(raw).slice(0, 12);
  return clean.match(/.{1,2}/g)?.join(":") || clean;
}

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
    },
    body: JSON.stringify(body)
  };
}

function getPlaylistStore() {
  try {
    return getStore("iptv-playlists");
  } catch {
    return null;
  }
}

async function saveEntry(macId, entry) {
  const store = getPlaylistStore();
  if (store) {
    await store.setJSON(macId, entry);
  } else {
    memoryFallback.set(macId, entry);
  }
}

async function loadEntry(macId) {
  const store = getPlaylistStore();
  if (store) {
    return await store.get(macId, { type: "json" });
  }
  return memoryFallback.get(macId) || null;
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return jsonResponse(204, {});
  }

  try {
    if (event.httpMethod === "POST") {
      const payload = JSON.parse(event.body || "{}");
      const macId = normalizeMac(payload.mac);
      const key = String(payload.key || "").trim();
      const name = String(payload.name || "My IPTV Playlist").trim().slice(0, 80);
      const url = String(payload.url || "").trim();

      if (macId.length < 6) {
        return jsonResponse(400, { ok: false, error: "Invalid MAC address." });
      }
      if (!/^\d{4,10}$/.test(key)) {
        return jsonResponse(400, { ok: false, error: "Please enter the numeric device key shown on your TV." });
      }
      if (!/^https?:\/\/.+/i.test(url)) {
        return jsonResponse(400, { ok: false, error: "Please enter a valid http:// or https:// M3U link." });
      }

      const entry = {
        mac: formatMac(macId),
        key,
        name: name || "My IPTV Playlist",
        url,
        updatedAt: new Date().toISOString()
      };

      await saveEntry(macId, entry);
      return jsonResponse(200, {
        ok: true,
        message: "Playlist sent to your TV.",
        mac: entry.mac,
        name: entry.name,
        updatedAt: entry.updatedAt
      });
    }

    if (event.httpMethod === "GET") {
      const params = event.queryStringParameters || {};
      const macId = normalizeMac(params.mac);
      const key = String(params.key || "").trim();

      if (macId.length < 6) {
        return jsonResponse(400, { ok: false, error: "Missing MAC address." });
      }

      const entry = await loadEntry(macId);
      if (!entry) {
        return jsonResponse(200, { ok: false, pending: true });
      }

      if (key && entry.key && entry.key !== key) {
        return jsonResponse(403, { ok: false, error: "Device key does not match." });
      }

      return jsonResponse(200, {
        ok: true,
        mac: entry.mac,
        name: entry.name,
        url: entry.url,
        updatedAt: entry.updatedAt
      });
    }

    return jsonResponse(405, { ok: false, error: "Method not allowed." });
  } catch (err) {
    return jsonResponse(500, { ok: false, error: err?.message || "Server error." });
  }
}
