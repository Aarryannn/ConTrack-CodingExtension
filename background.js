const REFRESH_ALARM = "refresh_contests";
const BADGE_ALARM = "update_badge";
const GCAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(REFRESH_ALARM, { periodInMinutes: 60 });
  chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 1 });
  fetchAndCacheContests();
  updateCountdownBadge();
});

chrome.runtime.onStartup.addListener(() => {
  fetchAndCacheContests();
  updateCountdownBadge();
});

// --- Multi-Platform Fetch + Offline Cache ---
async function fetchCodeforces() {
  const res = await fetch("https://codeforces.com/api/contest.list?gym=false");
  const data = await res.json();
  if (data.status !== "OK") return [];
  return data.result
    .filter(c => c.phase === "BEFORE" || c.phase === "CODING")
    .map(c => ({
      id: `cf_${c.id}`,
      name: c.name,
      platform: "Codeforces",
      url: `https://codeforces.com/contest/${c.id}`,
      startTime: c.startTimeSeconds * 1000,
      duration: c.durationSeconds
    }));
}

async function fetchLeetCode() {
  const query = `{
    allContests {
      title
      titleSlug
      startTime
      duration
    }
  }`;
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query })
  });
  const data = await res.json();
  const now = Date.now();
  return (data.data?.allContests || [])
    .filter(c => (c.startTime + c.duration) * 1000 > now)
    .map(c => ({
      id: `lc_${c.titleSlug}`,
      name: c.title,
      platform: "LeetCode",
      url: `https://leetcode.com/contest/${c.titleSlug}`,
      startTime: c.startTime * 1000,
      duration: c.duration
    }));
}

async function fetchCodeChef() {
  const res = await fetch("https://www.codechef.com/api/list/contests/all");
  const data = await res.json();
  const list = [...(data.present_contests || []), ...(data.future_contests || [])];
  const now = Date.now();
  return list
    .map(c => ({
      id: `cc_${c.contest_code}`,
      name: c.contest_name,
      platform: "CodeChef",
      url: `https://www.codechef.com/${c.contest_code}`,
      startTime: new Date(c.contest_start_date_iso).getTime(),
      duration: parseInt(c.contest_duration, 10) * 60
    }))
    .filter(c => !Number.isNaN(c.startTime) && c.startTime + (c.duration || 7200) * 1000 > now);
}


async function fetchAtCoder() {
  const res = await fetch("https://atcoder.jp/contests/");
  const html = await res.text();

  const tableMatch = html.match(/id="contest-table-upcoming"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
  if (!tableMatch) return [];

  const rows = tableMatch[1].match(/<tr>[\s\S]*?<\/tr>/g) || [];
  const contests = [];

  for (const row of rows) {
    const timeMatch = row.match(/<time[^>]*>([^<]+)<\/time>/);
    const linkMatch = row.match(/href="(\/contests\/[^"]+)"[^>]*>([^<]+)<\/a>/);
    const durMatch = row.match(/<td class="text-center">(\d+):(\d+)<\/td>/);

    if (!timeMatch || !linkMatch) continue;

    // AtCoder timestamps are in JST (+09:00), e.g. "2026-11-28 21:00:00+0900"
    const isoTime = timeMatch[1].trim().replace(" ", "T").replace(/\+(\d{2})(\d{2})$/, "+$1:$2");
    const startTime = new Date(isoTime).getTime();
    const duration = durMatch
      ? (parseInt(durMatch[1], 10) * 60 + parseInt(durMatch[2], 10)) * 60
      : 6000;

    const slug = linkMatch[1].split("/").pop();
    contests.push({
      id: `ac_${slug}`,
      name: linkMatch[2].trim(),
      platform: "AtCoder",
      url: `https://atcoder.jp${linkMatch[1]}`,
      startTime,
      duration
    });
  }
  return contests;
}

async function fetchGFG() {
  const res = await fetch(
    "https://practiceapi.geeksforgeeks.org/api/v1/events/?type=contest&page_number=1&sub_type=upcoming"
  );
  const data = await res.json();
  const list = data?.results?.upcoming || [];

  return list.map(c => {
    const startTime = new Date(c.start_time).getTime();
    const endTime = new Date(c.end_time).getTime();
    return {
      id: `gfg_${c.slug}`,
      name: c.name,
      platform: "GFG",
      url: `https://practice.geeksforgeeks.org/contest/${c.slug}`,
      startTime,
      duration: Math.max(3600, Math.floor((endTime - startTime) / 1000))
    };
  });
}

async function fetchHackerEarth() {
  const res = await fetch("https://www.hackerearth.com/chrome-extension/events/");
  const data = await res.json();
  const now = Date.now();

  return (data.response || [])
    .filter(c => c.status === "UPCOMING" || c.status === "ONGOING")
    .map(c => {
      const startTime = new Date(c.start_utc_tz).getTime();
      const endTime = new Date(c.end_utc_tz).getTime();
      return {
        id: `he_${c.url.split("/").filter(Boolean).pop()}`,
        name: c.title,
        platform: "HackerEarth",
        url: c.url,
        startTime,
        duration: Math.max(3600, Math.floor((endTime - startTime) / 1000))
      };
    })
    .filter(c => !Number.isNaN(c.startTime) && c.startTime + c.duration * 1000 > now);
}

async function fetchAndCacheContests() {
  const results = await Promise.allSettled([
    fetchCodeforces(),
    fetchLeetCode(),
    fetchCodeChef(),
    fetchAtCoder(),
    fetchGFG(),
    fetchHackerEarth()
  ]);

  const seen = new Set();
  const contests = results
    .filter(r => r.status === "fulfilled")
    .flatMap(r => r.value)
    .filter(c => {
      if (!c.startTime || Number.isNaN(c.startTime) || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    })
    .sort((a, b) => a.startTime - b.startTime);

  if (contests.length > 0) {
    await chrome.storage.local.set({
      contestsCache: contests,
      lastUpdated: Date.now()
    });
  }
  return contests;
}

// --- Toolbar Countdown Badge ---
async function updateCountdownBadge() {
  const { trackedContests = {} } = await chrome.storage.local.get("trackedContests");
  const now = Date.now();

  const upcoming = Object.values(trackedContests)
    .filter(c => c.startTime + (c.duration || 7200) * 1000 > now)
    .sort((a, b) => a.startTime - b.startTime);

  if (upcoming.length === 0) {
    chrome.action.setBadgeText({ text: "" });
    return;
  }

  const next = upcoming[0];
  const diffMs = next.startTime - now;

  if (diffMs <= 0) {
    chrome.action.setBadgeText({ text: "LIVE" });
    chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });
    return;
  }

  const mins = Math.floor(diffMs / 60000);
  let text = "";
  if (mins >= 1440) text = `${Math.floor(mins / 1440)}d`;
  else if (mins >= 60) text = `${Math.floor(mins / 60)}h`;
  else text = `${Math.max(1, mins)}m`;

  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: mins <= 60 ? "#ef4444" : "#27272a" });
}

// --- Alarm Scheduling ---
async function scheduleContestAlarms(contest, reminders, autoOpen) {
  await clearContestAlarms(contest.id);
  const now = Date.now();

  for (const mins of reminders) {
    const triggerTime = contest.startTime - mins * 60000;
    if (triggerTime > now) {
      chrome.alarms.create(`rem|${contest.id}|${mins}`, { when: triggerTime });
    }
  }

  if (autoOpen) {
    const openTime = contest.startTime - 5 * 60000;
    if (openTime > now) {
      chrome.alarms.create(`autoopen|${contest.id}`, { when: openTime });
    }
  }
}

async function clearContestAlarms(contestId) {
  const alarms = await chrome.alarms.getAll();
  for (const alarm of alarms) {
    if (alarm.name.includes(`|${contestId}`)) {
      await chrome.alarms.clear(alarm.name);
    }
  }
}

// --- Alarm Listener & Actionable Notifications ---
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === REFRESH_ALARM) {
    await fetchAndCacheContests();
    return;
  }
  if (alarm.name === BADGE_ALARM) {
    await updateCountdownBadge();
    return;
  }

  const parts = alarm.name.split("|");
  const type = parts[0];
  const contestId = parts[1];

  if (type === "snooze" && contestId === "demo") {
    await fireActionableNotification(
      "demo",
      "Demo Reminder (Snoozed)",
      "Your 5-minute snooze test fired right on schedule.",
      "https://codeforces.com/contests"
    );
    return;
  }

  const { trackedContests = {} } = await chrome.storage.local.get("trackedContests");
  const contest = trackedContests[contestId];
  if (!contest) return;

  if (type === "autoopen") {
    chrome.tabs.create({ url: contest.url });
    return;
  }

  if (type === "rem" || type === "snooze") {
    const label = type === "snooze" ? "Snoozed reminder" : `Starts in ${formatMinutes(Number(parts[2]))}`;
    await fireActionableNotification(contest.id, contest.name, `${contest.platform} · ${label}`, contest.url);
  }
});

async function fireActionableNotification(id, title, message, url) {
  const notifId = `notif_${id}_${Date.now()}`;
  const { notifMeta = {} } = await chrome.storage.local.get("notifMeta");
  notifMeta[notifId] = { id, title, url };
  await chrome.storage.local.set({ notifMeta });

  chrome.notifications.create(notifId, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon128.png"),
    title,
    message,
    buttons: [
      { title: "Open Contest" },
      { title: "Snooze 5 min" }
    ],
    priority: 2
  });
}

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  const { notifMeta = {} } = await chrome.storage.local.get("notifMeta");
  const meta = notifMeta[notifId];
  if (!meta) return;

  if (btnIdx === 0) {
    chrome.tabs.create({ url: meta.url });
  } else if (btnIdx === 1) {
    chrome.alarms.create(`snooze|${meta.id}`, { delayInMinutes: 5 });
  }
  chrome.notifications.clear(notifId);
});

// =========================================================
// UNIVERSAL GOOGLE OAUTH (WORKS ON BRAVE, CHROME, EDGE, ARC)
// =========================================================
function getClientId() {
  const id = (chrome.runtime.getManifest().oauth2?.client_id || "").trim();
  if (!id || id.startsWith("PASTE_YOUR_")) {
    throw new Error("Developer setup needed: replace client_id in manifest.json");
  }
  return id;
}

async function getValidAccessToken(interactive = true) {
  const { gcalToken, gcalTokenExpiry = 0 } = await chrome.storage.local.get([
    "gcalToken",
    "gcalTokenExpiry"
  ]);

  if (gcalToken && Date.now() < gcalTokenExpiry - 60000) {
    return gcalToken;
  }

  if (!interactive) return null;

  const clientId = getClientId();
  const redirectUri = chrome.identity.getRedirectURL();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("response_type", "token");
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", GCAL_SCOPE);
  authUrl.searchParams.set("prompt", "consent");

  const responseUrl = await new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      { url: authUrl.toString(), interactive: true },
      (redirectedTo) => {
        if (chrome.runtime.lastError || !redirectedTo) {
          reject(new Error(chrome.runtime.lastError?.message || "Google sign-in cancelled"));
        } else {
          resolve(redirectedTo);
        }
      }
    );
  });

  const hash = responseUrl.split("#")[1] || "";
  const params = new URLSearchParams(hash);
  const accessToken = params.get("access_token");
  const expiresIn = parseInt(params.get("expires_in") || "3600", 10);

  if (!accessToken) {
    const errDesc = params.get("error_description") || params.get("error") || "No access token returned";
    throw new Error(errDesc);
  }

  await chrome.storage.local.set({
    gcalToken: accessToken,
    gcalTokenExpiry: Date.now() + expiresIn * 1000
  });

  return accessToken;
}

async function disconnectGoogle() {
  const { gcalToken } = await chrome.storage.local.get("gcalToken");
  if (gcalToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(gcalToken)}`, {
        method: "POST"
      });
    } catch (_) {}
  }
  await chrome.storage.local.remove(["gcalToken", "gcalTokenExpiry"]);
}

async function gcalFetch(url, options, interactive = true) {
  let token = await getValidAccessToken(interactive);
  if (!token) throw new Error("Not connected to Google Calendar");

  let res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });

  if (res.status === 401 && interactive) {
    await chrome.storage.local.remove(["gcalToken", "gcalTokenExpiry"]);
    token = await getValidAccessToken(true);
    res = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`
      }
    });
  }
  return res;
}

function toLocalISOString(timestampMs) {
  const d = new Date(timestampMs);
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  const offsetMin = -d.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const offH = pad(offsetMin / 60);
  const offM = pad(offsetMin % 60);

  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${offH}:${offM}`
  );
}

async function syncToGoogleCalendar(contest, reminders) {
  const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const startMs = contest.startTime;
  const endMs = contest.startTime + (contest.duration || 7200) * 1000;

  const event = {
    summary: `[${contest.platform}] ${contest.name}`,
    description: `Contest Link: ${contest.url}`,
    start: {
      dateTime: toLocalISOString(startMs),
      timeZone: userTimeZone
    },
    end: {
      dateTime: toLocalISOString(endMs),
      timeZone: userTimeZone
    },
    reminders: {
      useDefault: false,
      overrides: reminders.slice(0, 5).map(m => ({ method: "popup", minutes: m }))
    }
  };

  const url = contest.gcalEventId
    ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${contest.gcalEventId}`
    : "https://www.googleapis.com/calendar/v3/calendars/primary/events";

  const res = await gcalFetch(
    url,
    {
      method: contest.gcalEventId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event)
    },
    true
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar API error (${res.status}): ${errText.slice(0, 80)}`);
  }
  const data = await res.json();
  return data.id;
}

async function deleteFromGoogleCalendar(eventId) {
  if (!eventId) return;
  try {
    await gcalFetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
      { method: "DELETE" },
      false
    );
  } catch (_) {}
}

// --- Message Router ---
chrome.runtime.onMessage.addListener((msg, _, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "REFRESH_CONTESTS") {
        const contests = await fetchAndCacheContests();
        sendResponse({ ok: true, contests, lastUpdated: Date.now() });
      } else if (msg.type === "CHECK_AUTH") {
        const token = await getValidAccessToken(false);
        sendResponse({ ok: true, connected: Boolean(token) });
      } else if (msg.type === "GOOGLE_AUTH") {
        await getValidAccessToken(true);
        sendResponse({ ok: true, connected: true });
      } else if (msg.type === "GOOGLE_DISCONNECT") {
        await disconnectGoogle();
        sendResponse({ ok: true, connected: false });
      } else if (msg.type === "SAVE_REMINDER") {
        const { contest, reminders, autoOpen, syncCalendar } = msg;
        const { trackedContests = {} } = await chrome.storage.local.get("trackedContests");

        let gcalEventId = trackedContests[contest.id]?.gcalEventId || null;
        if (syncCalendar) {
          gcalEventId = await syncToGoogleCalendar({ ...contest, gcalEventId }, reminders);
        } else if (gcalEventId && !syncCalendar) {
          await deleteFromGoogleCalendar(gcalEventId);
          gcalEventId = null;
        }

        trackedContests[contest.id] = {
          ...contest,
          reminders,
          autoOpen,
          syncCalendar,
          gcalEventId
        };

        await chrome.storage.local.set({ trackedContests });
        await scheduleContestAlarms(contest, reminders, autoOpen);
        await updateCountdownBadge();
        sendResponse({ ok: true });
      } else if (msg.type === "DELETE_REMINDER") {
        const { trackedContests = {} } = await chrome.storage.local.get("trackedContests");
        const existing = trackedContests[msg.contestId];
        if (existing?.gcalEventId) {
          await deleteFromGoogleCalendar(existing.gcalEventId);
        }
        delete trackedContests[msg.contestId];
        await chrome.storage.local.set({ trackedContests });
        await clearContestAlarms(msg.contestId);
        await updateCountdownBadge();
        sendResponse({ ok: true, removed: existing || null });
      } else if (msg.type === "CLEAR_PAST_TRACKED") {
        const { trackedContests = {} } = await chrome.storage.local.get("trackedContests");
        const now = Date.now();
        let cleared = 0;
        for (const [id, c] of Object.entries(trackedContests)) {
          if (c.startTime + (c.duration || 7200) * 1000 <= now) {
            delete trackedContests[id];
            await clearContestAlarms(id);
            cleared++;
          }
        }
        await chrome.storage.local.set({ trackedContests });
        await updateCountdownBadge();
        sendResponse({ ok: true, cleared });
      } else if (msg.type === "DEMO_REMINDER") {
        await fireActionableNotification(
          "demo",
          "Demo Contest Reminder",
          "Notifications are live! Test 'Open Contest' or 'Snooze 5 min'.",
          "https://codeforces.com/contests"
        );
        sendResponse({ ok: true });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err.message || String(err) });
    }
  })();
  return true;
});

function formatMinutes(m) {
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440}d`;
  if (m >= 60 && m % 60 === 0) return `${m / 60}h`;
  return `${m}m`;
}
