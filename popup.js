const STANDARD_OFFSETS = [1440, 360, 180, 60, 10];
let contests = [];
let trackedContests = {};
let defaultPresets = [60, 10];
let defaultPrefs = { autoOpen: false, syncCalendar: false };
let isGoogleConnected = false;
let lastUpdated = null;

let activePlatform = "ALL";
let searchQuery = "";
let activeContest = null;
let heroContest = null;
let modalSelectedOffsets = new Set();
let toastTimer = null;
let lastDeletedContest = null;

const SVG_TUNE = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;
const SVG_TRASH = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;
const SVG_AUTO = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
const SVG_CAL = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;

document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  renderSkeletons();
  await loadState();
  checkGoogleAuth();
  renderAll();
  startLiveTicker();
});

async function loadState() {
  const data = await chrome.storage.local.get([
    "contestsCache",
    "trackedContests",
    "defaultPresets",
    "defaultPrefs",
    "lastUpdated"
  ]);
  contests = data.contestsCache || [];
  trackedContests = data.trackedContests || {};
  defaultPresets = data.defaultPresets || [60, 10];
  defaultPrefs = data.defaultPrefs || { autoOpen: false, syncCalendar: false };
  lastUpdated = data.lastUpdated || null;

  document.getElementById("defaultAutoOpen").checked = defaultPrefs.autoOpen;
  document.getElementById("defaultSyncCal").checked = defaultPrefs.syncCalendar;

  if (contests.length === 0) {
    const res = await chrome.runtime.sendMessage({ type: "REFRESH_CONTESTS" });
    if (res?.ok) {
      contests = res.contests;
      lastUpdated = res.lastUpdated;
    }
  }
  updateSyncLabel();
}

async function checkGoogleAuth() {
  const res = await chrome.runtime.sendMessage({ type: "CHECK_AUTH" });
  updateAuthUI(Boolean(res?.connected));
}

function updateAuthUI(connected) {
  isGoogleConnected = connected;
  const dot = document.getElementById("authDot");
  dot.className = connected
    ? "w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.5)] transition-all"
    : "w-1.5 h-1.5 rounded-full bg-zinc-600 transition-all";
  document.getElementById("authLabel").textContent = connected ? "Synced" : "GCal";

  const statusEl = document.getElementById("gcalStatusText");
  const btn = document.getElementById("gcalToggleBtn");
  if (statusEl && btn) {
    statusEl.textContent = connected
      ? "Connected · Syncs your selected rounds"
      : "Sign in to sync contests to your calendar";
    btn.textContent = connected ? "Disconnect" : "Sign in";
    btn.className = connected
      ? "h-7 px-3 rounded-lg bg-red-500/15 border border-red-500/25 text-red-300 text-[11.5px] font-semibold cursor-pointer transition hover:bg-red-500 hover:border-red-500 hover:text-white"
      : "h-7 px-3 rounded-lg bg-white text-zinc-950 text-[11.5px] font-semibold cursor-pointer transition hover:bg-zinc-200";
  }
}

function updateSyncLabel() {
  const el = document.getElementById("syncStatus");
  if (!lastUpdated) {
    el.textContent = "Offline cache";
    return;
  }
  const mins = Math.floor((Date.now() - lastUpdated) / 60000);
  el.textContent = mins < 1 ? "Synced just now" : `Synced ${mins}m ago`;
}

function switchTab(tabName) {
  document.querySelectorAll(".seg-btn").forEach(b => {
    const isTarget = b.dataset.tab === tabName;
    b.classList.toggle("text-white", isTarget);
    b.classList.toggle("text-zinc-400", !isTarget);
    const badge = b.querySelector(".seg-badge");
    if (badge) {
      badge.className = isTarget
        ? "seg-badge text-[10px] font-semibold tabular-nums px-1.5 py-[1px] rounded-full bg-red-500/15 text-red-300 transition-colors"
        : "seg-badge text-[10px] font-semibold tabular-nums px-1.5 py-[1px] rounded-full bg-white/[0.07] text-zinc-400 transition-colors";
    }
    if (isTarget) {
      const idx = Number(b.dataset.idx);
      document.getElementById("segIndicator").style.transform = `translateX(${idx * 100}%)`;
    }
  });
  document.querySelectorAll(".tab-view").forEach(v => {
    v.classList.toggle("hidden", v.id !== tabName);
    v.classList.toggle("block", v.id === tabName);
  });
}

function bindEvents() {
  document.querySelectorAll(".seg-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.addEventListener("keydown", (e) => {
    const isTyping = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName);
    const modalOpen = !document.getElementById("modalBackdrop").classList.contains("hidden");

    if (e.key === "Escape") {
      if (modalOpen) closeModal();
      else if (searchQuery) clearSearch();
      return;
    }
    if (modalOpen || isTyping) return;

    if (e.key === "/") {
      e.preventDefault();
      switchTab("upcoming");
      document.getElementById("searchInput").focus();
    } else if (e.key === "1") switchTab("upcoming");
    else if (e.key === "2") switchTab("tracked");
    else if (e.key === "3") switchTab("presets");
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    document.getElementById("clearSearchBtn").classList.toggle("hidden", !searchQuery);
    document.getElementById("searchKbd").classList.toggle("hidden", Boolean(searchQuery));
    renderUpcoming();
  });

  document.getElementById("clearSearchBtn").addEventListener("click", clearSearch);

  document.querySelectorAll("#platformFilters .filter-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#platformFilters .filter-pill").forEach(b => {
        b.className = "filter-pill h-[26px] px-2.5 rounded-full border text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer transition bg-transparent text-zinc-400 border-white/[0.07] font-medium hover:border-white/[0.14] hover:text-zinc-100";
      });
      btn.className = "filter-pill h-[26px] px-2.5 rounded-full border text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer transition bg-white text-zinc-950 border-white font-semibold";
      activePlatform = btn.dataset.platform;
      renderUpcoming();
    });
  });

  document.getElementById("demoBtn").addEventListener("click", async () => {
    await chrome.runtime.sendMessage({ type: "DEMO_REMINDER" });
    showToast("Demo notification fired");
  });

  const handleAuthToggle = async () => {
    if (isGoogleConnected) {
      await chrome.runtime.sendMessage({ type: "GOOGLE_DISCONNECT" });
      updateAuthUI(false);
      showToast("Disconnected from Google Calendar");
      return;
    }
    const res = await chrome.runtime.sendMessage({ type: "GOOGLE_AUTH" });
    if (res?.ok) {
      updateAuthUI(true);
      showToast("Google Calendar connected");
    } else {
      showToast(res?.error || "Sign-in cancelled");
    }
  };

  document.getElementById("authBtn").addEventListener("click", handleAuthToggle);
  document.getElementById("gcalToggleBtn").addEventListener("click", handleAuthToggle);
  document.getElementById("refreshBtn").addEventListener("click", refreshFeed);

  document.getElementById("heroEditBtn").addEventListener("click", () => {
    if (heroContest) openModal(heroContest);
  });

  document.getElementById("clearPastBtn").addEventListener("click", async () => {
    const res = await chrome.runtime.sendMessage({ type: "CLEAR_PAST_TRACKED" });
    if (res?.ok) {
      await loadState();
      renderAll();
      showToast(`Cleared ${res.cleared} ended contest(s)`);
    }
  });

  const addPreset = () => {
    const input = document.getElementById("presetCustomVal");
    const val = parseInt(input.value, 10);
    const mult = parseInt(document.getElementById("presetCustomUnit").value, 10);
    if (!val || val <= 0) return;
    const mins = val * mult;
    if (!defaultPresets.includes(mins)) defaultPresets.push(mins);
    input.value = "";
    renderPresetsTab();
  };
  document.getElementById("addPresetCustomBtn").addEventListener("click", addPreset);
  document.getElementById("presetCustomVal").addEventListener("keydown", (e) => {
    if (e.key === "Enter") addPreset();
  });

  document.getElementById("savePresetsBtn").addEventListener("click", async () => {
    defaultPrefs = {
      autoOpen: document.getElementById("defaultAutoOpen").checked,
      syncCalendar: document.getElementById("defaultSyncCal").checked
    };
    await chrome.storage.local.set({ defaultPresets, defaultPrefs });
    showToast("Default profile saved");
  });

  const addModalCustom = () => {
    const input = document.getElementById("modalCustomVal");
    const val = parseInt(input.value, 10);
    const mult = parseInt(document.getElementById("modalCustomUnit").value, 10);
    if (!val || val <= 0) return;
    modalSelectedOffsets.add(val * mult);
    input.value = "";
    renderModalChips();
  };
  document.getElementById("addModalCustomBtn").addEventListener("click", addModalCustom);
  document.getElementById("modalCustomVal").addEventListener("keydown", (e) => {
    if (e.key === "Enter") addModalCustom();
  });

  document.getElementById("closeModalBtn").addEventListener("click", closeModal);
  document.getElementById("cancelModalBtn").addEventListener("click", closeModal);
  document.getElementById("modalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });

  document.getElementById("saveModalBtn").addEventListener("click", async () => {
    const reminders = Array.from(modalSelectedOffsets).sort((a, b) => b - a);
    if (reminders.length === 0) {
      showToast("Select at least one reminder offset");
      return;
    }

    const autoOpen = document.getElementById("autoOpenToggle").checked;
    const syncCalendar = document.getElementById("syncCalToggle").checked;

    const btn = document.getElementById("saveModalBtn");
    btn.textContent = "Saving...";
    btn.disabled = true;

    const res = await chrome.runtime.sendMessage({
      type: "SAVE_REMINDER",
      contest: activeContest,
      reminders,
      autoOpen,
      syncCalendar
    });

    btn.textContent = "Save Reminder";
    btn.disabled = false;

    if (!res?.ok) {
      showToast(res?.error || "Could not save reminder");
      return;
    }
    await loadState();
    await checkGoogleAuth();
    renderAll();
    closeModal();
    showToast("Reminder saved");
  });

  document.getElementById("deleteRemBtn").addEventListener("click", async () => {
    const id = activeContest.id;
    closeModal();
    await deleteWithUndo(id);
  });

  document.getElementById("toastAction").addEventListener("click", async () => {
    if (!lastDeletedContest) return;
    const c = lastDeletedContest;
    lastDeletedContest = null;
    hideToast();
    await chrome.runtime.sendMessage({
      type: "SAVE_REMINDER",
      contest: c,
      reminders: c.reminders,
      autoOpen: c.autoOpen,
      syncCalendar: c.syncCalendar
    });
    await loadState();
    renderAll();
    showToast("Reminder restored");
  });
}

function clearSearch() {
  searchQuery = "";
  document.getElementById("searchInput").value = "";
  document.getElementById("clearSearchBtn").classList.add("hidden");
  document.getElementById("searchKbd").classList.remove("hidden");
  renderUpcoming();
}

async function refreshFeed() {
  const icon = document.getElementById("refreshIcon");
  icon.classList.add("animate-spin");
  const res = await chrome.runtime.sendMessage({ type: "REFRESH_CONTESTS" });
  icon.classList.remove("animate-spin");
  if (res?.ok) {
    contests = res.contests;
    lastUpdated = res.lastUpdated;
    updateSyncLabel();
    renderAll();
    showToast(`Synced ${contests.length} contests`);
  } else {
    showToast("Refresh failed");
  }
}

async function deleteWithUndo(contestId) {
  const res = await chrome.runtime.sendMessage({ type: "DELETE_REMINDER", contestId });
  if (res?.ok) {
    lastDeletedContest = res.removed || null;
    await loadState();
    renderAll();
    showToast("Reminder removed", Boolean(lastDeletedContest));
  }
}

function renderSkeletons() {
  document.getElementById("contestList").innerHTML = `
    <div class="h-[92px] rounded-xl skeleton-shimmer"></div>
    <div class="h-[92px] rounded-xl skeleton-shimmer"></div>
    <div class="h-[92px] rounded-xl skeleton-shimmer"></div>
  `;
}

function renderAll() {
  updatePlatformCounts();
  renderHero();
  renderUpcoming();
  renderTracked();
  renderPresetsTab();
  document.getElementById("trackedCount").textContent = Object.keys(trackedContests).length;
}

function updatePlatformCounts() {
  const counts = {
    ALL: contests.length,
    Codeforces: 0,
    LeetCode: 0,
    CodeChef: 0,
    AtCoder: 0,
    GFG: 0,
    HackerEarth: 0
  };
  contests.forEach(c => { if (counts[c.platform] !== undefined) counts[c.platform]++; });
  document.querySelectorAll(".f-cnt").forEach(el => {
    el.textContent = counts[el.dataset.cnt] ?? 0;
  });
}

function renderHero() {
  const card = document.getElementById("nextUpCard");
  const now = Date.now();
  const upcoming = Object.values(trackedContests)
    .filter(c => c.startTime + (c.duration || 7200) * 1000 > now)
    .sort((a, b) => a.startTime - b.startTime);

  if (upcoming.length === 0) {
    heroContest = null;
    card.classList.add("hidden");
    return;
  }

  heroContest = upcoming[0];
  card.classList.remove("hidden");
  document.getElementById("heroTitle").textContent = heroContest.name;
  document.getElementById("heroLink").href = heroContest.url;
  updateHeroClock();
}

function updateHeroClock() {
  if (!heroContest) return;
  const now = Date.now();
  const diff = heroContest.startTime - now;
  const durMs = (heroContest.duration || 7200) * 1000;
  const eyebrow = document.getElementById("heroEyebrow");
  const clock = document.getElementById("heroClock");
  const bar = document.getElementById("heroProgressBar");

  if (diff <= 0) {
    const elapsed = now - heroContest.startTime;
    const pct = Math.min(100, Math.max(0, (elapsed / durMs) * 100));
    eyebrow.textContent = `LIVE NOW · ${heroContest.platform.toUpperCase()}`;
    clock.textContent = "IN PROGRESS";
    bar.style.width = `${pct}%`;
    return;
  }

  eyebrow.textContent = `NEXT · ${heroContest.platform.toUpperCase()}`;
  const totalSec = Math.floor(diff / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = n => String(n).padStart(2, "0");
  clock.textContent = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;

  const windowMs = 24 * 3600 * 1000;
  const approachPct = diff >= windowMs ? 6 : Math.min(100, Math.max(6, ((windowMs - diff) / windowMs) * 100));
  bar.style.width = `${approachPct}%`;
}

function startLiveTicker() {
  setInterval(updateHeroClock, 1000);
}

function renderUpcoming() {
  const container = document.getElementById("contestList");
  const filtered = contests.filter(c => {
    const matchesPlatform = activePlatform === "ALL" || c.platform === activePlatform;
    const matchesQuery = !searchQuery || c.name.toLowerCase().includes(searchQuery) || c.platform.toLowerCase().includes(searchQuery);
    return matchesPlatform && matchesQuery;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-center py-11 px-5">
        <div class="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#63636e] grid place-items-center mx-auto mb-3">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </div>
        <h3 class="text-[13.5px] font-semibold text-zinc-100 mb-1">No contests found</h3>
        <p class="text-[12px] text-[#63636e] mb-3">${searchQuery ? "Try another keyword or clear your filter." : "Hit refresh to pull the latest contest schedule."}</p>
        ${searchQuery
          ? `<button id="emptyClearBtn" class="h-7 px-3 rounded-lg bg-white/[0.055] border border-white/[0.07] text-zinc-100 text-[11.5px] font-semibold cursor-pointer hover:bg-white/[0.11]">Clear Search</button>`
          : `<button id="emptyRetryBtn" class="h-7 px-3 rounded-lg bg-white/[0.055] border border-white/[0.07] text-zinc-100 text-[11.5px] font-semibold cursor-pointer hover:bg-white/[0.11]">Refresh Feed</button>`
        }
      </div>
    `;
    const clearBtn = document.getElementById("emptyClearBtn");
    if (clearBtn) clearBtn.addEventListener("click", clearSearch);
    const retryBtn = document.getElementById("emptyRetryBtn");
    if (retryBtn) retryBtn.addEventListener("click", refreshFeed);
    return;
  }

  container.innerHTML = "";
  const groups = groupContestsByTime(filtered.slice(0, 45));

  groups.forEach(([label, items], idx) => {
    const header = document.createElement("div");
    header.className = `flex items-center gap-2 ${idx === 0 ? "mt-0" : "mt-2"} mb-0.5`;
    header.innerHTML = `<span class="text-[10px] font-bold tracking-[0.08em] uppercase text-[#63636e]">${label}</span><span class="flex-1 h-px bg-white/[0.07]"></span>`;
    container.appendChild(header);

    items.forEach(c => container.appendChild(buildContestCard(c)));
  });
}

function buildContestCard(c) {
  const tracked = trackedContests[c.id];
  const rel = getRelativeTime(c.startTime);
  const dotBg = getPlatformDotClass(c.platform);

  const leftBar = (tracked || rel.live)
    ? "before:content-[''] before:absolute before:left-0 before:top-0 before:bottom-0 before:w-[2.5px] before:bg-red-500"
    : "";
  const liveBorder = rel.live ? "border-red-500/30" : "border-white/[0.07]";

  const card = document.createElement("div");
  card.className = `relative bg-[#141418]/75 border ${liveBorder} shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] rounded-xl py-[11px] pl-3.5 pr-3 overflow-hidden transition hover:border-white/[0.14] hover:bg-[#1e1e24]/85 ${leftBar}`;

  const relClass = rel.live
    ? "font-mono text-[10px] font-semibold text-white bg-red-500 px-1.5 py-0.5 rounded"
    : rel.urgent
      ? "font-mono text-[11px] font-semibold tabular-nums text-red-300"
      : "font-mono text-[11px] font-semibold tabular-nums text-zinc-400";

  const badgesHtml = tracked ? `
    <div class="flex items-center flex-wrap gap-1">
      ${tracked.reminders.slice(0, 3).map(r => `<span class="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-[5px] bg-red-500/15 text-red-300">${formatOffset(r)}</span>`).join("")}
      ${tracked.reminders.length > 3 ? `<span class="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-[5px] bg-red-500/15 text-red-300">+${tracked.reminders.length - 3}</span>` : ""}
      ${tracked.autoOpen ? `<span class="w-5 h-5 rounded-[5px] bg-white/[0.06] text-zinc-400 grid place-items-center" title="Auto-open enabled">${SVG_AUTO}</span>` : ""}
      ${tracked.syncCalendar ? `<span class="w-5 h-5 rounded-[5px] bg-white/[0.06] text-zinc-400 grid place-items-center" title="Synced to Google Calendar">${SVG_CAL}</span>` : ""}
    </div>
  ` : `<div></div>`;

  const actionsHtml = tracked
    ? `
      <button class="config-btn h-[27px] px-2.5 rounded-lg bg-white/[0.055] border border-white/[0.07] text-zinc-100 text-[11.5px] font-semibold cursor-pointer transition hover:bg-white/[0.11] hover:border-white/[0.14]">Edit</button>
      <button class="del-btn w-[27px] h-[27px] rounded-lg bg-red-500/15 border border-red-500/25 text-red-300 inline-flex items-center justify-center cursor-pointer transition hover:bg-red-500 hover:border-red-500 hover:text-white" title="Remove reminder">${SVG_TRASH}</button>
    `
    : `
      <button class="config-btn w-[27px] h-[27px] rounded-lg bg-white/[0.055] border border-white/[0.07] text-zinc-100 inline-flex items-center justify-center cursor-pointer transition hover:bg-white/[0.11] hover:border-white/[0.14]" title="Customize reminders">${SVG_TUNE}</button>
      <button class="quick-btn h-[27px] px-2.5 rounded-lg bg-white text-zinc-950 text-[11.5px] font-semibold cursor-pointer transition hover:bg-zinc-200" title="Quick track with default profile">Track</button>
    `;

  card.innerHTML = `
    <div class="flex items-center justify-between mb-1.5">
      <div class="flex items-center gap-1.5">
        <span class="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-zinc-100 px-2 py-0.5 rounded-md bg-white/[0.055]">
          <span class="w-1.5 h-1.5 rounded-full ${dotBg}"></span>${c.platform}
        </span>
        <span class="text-[10.5px] text-[#63636e] tabular-nums">${formatDuration(c.duration)}</span>
      </div>
      <span class="${relClass}">${rel.text}</span>
    </div>
    <div class="text-[13px] font-semibold tracking-[-0.01em] text-white mb-0.5 leading-snug">
      <a href="${c.url}" target="_blank" class="hover:underline underline-offset-[3px] decoration-white/35">${escapeHtml(c.name)}</a>
    </div>
    <div class="text-[11.5px] text-zinc-400 mb-2.5">${formatDate(c.startTime)}</div>
    <div class="flex items-center justify-between gap-2">
      ${badgesHtml}
      <div class="flex items-center gap-1.5 ml-auto">${actionsHtml}</div>
    </div>
  `;

  card.querySelector(".config-btn").addEventListener("click", () => openModal(c));
  const quickBtn = card.querySelector(".quick-btn");
  if (quickBtn) quickBtn.addEventListener("click", () => quickTrack(c));
  const delBtn = card.querySelector(".del-btn");
  if (delBtn) delBtn.addEventListener("click", () => deleteWithUndo(c.id));

  return card;
}

async function quickTrack(contest) {
  const reminders = defaultPresets.length ? [...defaultPresets] : [60, 10];
  const res = await chrome.runtime.sendMessage({
    type: "SAVE_REMINDER",
    contest,
    reminders,
    autoOpen: defaultPrefs.autoOpen,
    syncCalendar: defaultPrefs.syncCalendar
  });

  if (!res?.ok) {
    showToast(res?.error || "Failed to track");
    return;
  }
  await loadState();
  await checkGoogleAuth();
  renderAll();
  showToast(`Tracked · ${reminders.map(formatOffset).join(", ")}`);
}

function renderTracked() {
  const container = document.getElementById("trackedList");
  const bar = document.getElementById("trackedHeaderBar");
  const list = Object.values(trackedContests).sort((a, b) => a.startTime - b.startTime);
  const now = Date.now();
  const hasEnded = list.some(c => c.startTime + (c.duration || 7200) * 1000 <= now);

  bar.classList.toggle("hidden", !hasEnded);

  if (list.length === 0) {
    container.innerHTML = `
      <div class="text-center py-11 px-5">
        <div class="w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[#63636e] grid place-items-center mx-auto mb-3">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        </div>
        <h3 class="text-[13.5px] font-semibold text-zinc-100 mb-1">No reminders yet</h3>
        <p class="text-[12px] text-[#63636e] mb-3">Track specific rounds from Upcoming—you'll only be notified for the ones you pick.</p>
        <button id="goUpcomingBtn" class="h-7 px-3 rounded-lg bg-white/[0.055] border border-white/[0.07] text-zinc-100 text-[11.5px] font-semibold cursor-pointer hover:bg-white/[0.11]">Browse Upcoming</button>
      </div>
    `;
    document.getElementById("goUpcomingBtn").addEventListener("click", () => switchTab("upcoming"));
    return;
  }

  container.innerHTML = "";
  list.forEach(c => container.appendChild(buildContestCard(c)));
}

function renderPresetsTab() {
  const container = document.getElementById("defaultPresetsContainer");
  container.innerHTML = "";
  const allOptions = Array.from(new Set([...STANDARD_OFFSETS, ...defaultPresets])).sort((a, b) => b - a);

  allOptions.forEach(mins => {
    const selected = defaultPresets.includes(mins);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = selected
      ? "h-[27px] px-3 rounded-full bg-white text-zinc-950 border border-white text-[11.5px] font-semibold tabular-nums cursor-pointer transition"
      : "h-[27px] px-3 rounded-full bg-white/[0.04] text-zinc-400 border border-white/[0.07] text-[11.5px] font-medium tabular-nums cursor-pointer transition hover:border-white/[0.14] hover:text-zinc-100";
    chip.textContent = formatOffset(mins);
    chip.addEventListener("click", () => {
      if (defaultPresets.includes(mins)) {
        defaultPresets = defaultPresets.filter(x => x !== mins);
      } else {
        defaultPresets.push(mins);
      }
      renderPresetsTab();
    });
    container.appendChild(chip);
  });
}

function openModal(contest) {
  activeContest = contest;
  const existing = trackedContests[contest.id];

  document.getElementById("modalPlatform").innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${getPlatformDotClass(contest.platform)}"></span>${contest.platform}`;
  document.getElementById("modalTitle").textContent = contest.name;
  document.getElementById("modalTime").textContent = `${formatDate(contest.startTime)} · ${formatDuration(contest.duration)}`;

  modalSelectedOffsets = new Set(existing ? existing.reminders : defaultPresets);
  document.getElementById("autoOpenToggle").checked = existing ? existing.autoOpen : defaultPrefs.autoOpen;
  document.getElementById("syncCalToggle").checked = existing ? existing.syncCalendar : defaultPrefs.syncCalendar;
  document.getElementById("deleteRemBtn").classList.toggle("hidden", !existing);

  renderModalChips();
  document.getElementById("modalBackdrop").classList.remove("hidden");
}

function renderModalChips() {
  const container = document.getElementById("modalChips");
  container.innerHTML = "";
  const allOptions = Array.from(new Set([...STANDARD_OFFSETS, ...defaultPresets, ...modalSelectedOffsets]))
    .sort((a, b) => b - a);

  allOptions.forEach(mins => {
    const selected = modalSelectedOffsets.has(mins);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = selected
      ? "h-[27px] px-3 rounded-full bg-white text-zinc-950 border border-white text-[11.5px] font-semibold tabular-nums cursor-pointer transition"
      : "h-[27px] px-3 rounded-full bg-white/[0.04] text-zinc-400 border border-white/[0.07] text-[11.5px] font-medium tabular-nums cursor-pointer transition hover:border-white/[0.14] hover:text-zinc-100";
    chip.textContent = formatOffset(mins);
    chip.addEventListener("click", () => {
      if (modalSelectedOffsets.has(mins)) modalSelectedOffsets.delete(mins);
      else modalSelectedOffsets.add(mins);
      renderModalChips();
    });
    container.appendChild(chip);
  });

  updateNextFirePreview();
}

function updateNextFirePreview() {
  const el = document.getElementById("nextFirePreview");
  if (!activeContest || modalSelectedOffsets.size === 0) {
    el.textContent = "";
    return;
  }
  const now = Date.now();
  const futureTriggers = Array.from(modalSelectedOffsets)
    .map(m => activeContest.startTime - m * 60000)
    .filter(t => t > now)
    .sort((a, b) => a - b);

  if (futureTriggers.length === 0) {
    el.textContent = "All offsets already passed";
    return;
  }
  const next = new Date(futureTriggers[0]);
  el.textContent = `First alert: ${next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function closeModal() {
  document.getElementById("modalBackdrop").classList.add("hidden");
  activeContest = null;
}

function showToast(msg, withUndo = false) {
  const toast = document.getElementById("toast");
  document.getElementById("toastText").textContent = msg;
  document.getElementById("toastAction").classList.toggle("hidden", !withUndo);
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, withUndo ? 4500 : 2400);
}

function hideToast() {
  document.getElementById("toast").classList.add("hidden");
}

function groupContestsByTime(list) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86400000;

  const buckets = new Map([
    ["LIVE NOW", []],
    ["TODAY", []],
    ["TOMORROW", []],
    ["THIS WEEK", []],
    ["LATER", []]
  ]);

  list.forEach(c => {
    if (c.startTime <= Date.now()) buckets.get("LIVE NOW").push(c);
    else if (c.startTime < startOfToday + oneDay) buckets.get("TODAY").push(c);
    else if (c.startTime < startOfToday + 2 * oneDay) buckets.get("TOMORROW").push(c);
    else if (c.startTime < startOfToday + 7 * oneDay) buckets.get("THIS WEEK").push(c);
    else buckets.get("LATER").push(c);
  });

  return Array.from(buckets.entries()).filter(([, items]) => items.length > 0);
}

function getPlatformDotClass(p) {
  const map = {
    Codeforces: "bg-blue-500",
    LeetCode: "bg-amber-500",
    CodeChef: "bg-purple-500",
    AtCoder: "bg-[#fffb00]",
    GFG: "bg-emerald-500",
    HackerEarth: "bg-cyan-400"
  };
  return map[p] || "bg-zinc-400";
}

function formatOffset(m) {
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440}d`;
  if (m >= 60 && m % 60 === 0) return `${m / 60}h`;
  return `${m}m`;
}

function formatDuration(sec) {
  if (!sec) return "";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs && mins) return `${hrs}h ${mins}m`;
  if (hrs) return `${hrs}h`;
  return `${mins}m`;
}

function formatDate(ts) {
  return new Date(ts).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function getRelativeTime(ts) {
  const diff = ts - Date.now();
  if (diff <= 0) return { text: "LIVE", live: true, urgent: true };
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return { text: `in ${mins}m`, live: false, urgent: true };
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return { text: `in ${hrs}h ${mins % 60}m`, live: false, urgent: hrs <= 5 };
  const days = Math.floor(hrs / 24);
  return { text: `in ${days}d`, live: false, urgent: false };
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
