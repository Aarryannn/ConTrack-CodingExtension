# conTrack — Multi-Platform Coding Contest Extension

A fast, minimalist **Manifest V3** browser extension that aggregates upcoming competitive programming contests across 6 major platforms, with selective multi-stage reminders, universal **Google Calendar** sync (fully compatible with **Brave** and **Chrome**), live toolbar countdowns, and a keyboard-first dark UI built with **Tailwind CSS v4**.

## Supported Platforms

**conTrack** fetches directly from platform feeds in parallel using `Promise.allSettled`, ensuring that if one platform is temporarily unreachable, all other contests still load seamlessly.

| Platform | Shortcode | Data Source | 
| ----- | ----- | ----- | 
| **Codeforces** | `CF` | Official Codeforces REST API | 
| **LeetCode** | `LC` | LeetCode GraphQL API | 
| **CodeChef** | `CC` | CodeChef Contests API | 
| **AtCoder** | `AC` | Direct Upcoming Contests Parser | 
| **GeeksforGeeks** | `GFG` | GFG Practice Events API | 
| **HackerEarth** | `HE` | HackerEarth Public Events Feed | 

## Key Features

### Smart Tracking & Discovery

* **Selective Tracking Only:** Get alerted strictly for the contests you choose—zero spam for rounds you aren't participating in.

* **Chronological Grouping:** Contests are automatically organized under `LIVE NOW`, `TODAY`, `TOMORROW`, `THIS WEEK`, and `LATER`.

* **Instant Search & Live Counters:** Filter by platform (`CF`, `LC`, `CC`, `AC`, `GFG`, `HE`) with live contest counts, or search by round name (e.g., `Div. 3`, `Weekly`, `Starters`).

* **Offline-First Caching:** Contest data is cached in `chrome.storage.local` and refreshed automatically every 60 minutes in the background for zero-latency popup loading.

### Multi-Stage Reminders & Automation

* **Custom Reminder Intervals:** Choose from quick presets (`1d`, `6h`, `3h`, `1h`, `10m`) or add any custom timing (minutes, hours, or days) per contest.

* **Default Reminder Profiles:** Save your preferred timings once in the **Presets** tab so tracking a new contest takes a single click.

* **Actionable Notifications:** Native desktop alerts include **Open Contest** and **Snooze 5 min** buttons, plus a **Demo** button in the header to verify notification permissions instantly.

* **Auto-Open Contest Tab:** Optional per-contest toggle that automatically launches the contest page 5 minutes before it begins.

* **Live Toolbar Countdown Badge:** Displays a real-time countdown (`2d`, `5h`, `45m`, `LIVE`) directly on the extension icon for your next tracked contest.

### Universal Google Calendar Sync

* **Brave & Chrome Compatible:** Uses `chrome.identity.launchWebAuthFlow()` instead of Chrome-only APIs, allowing 1-click Google OAuth on **Brave, Chrome, Edge, and Arc**.

* **Two-Way Cleanup:** Syncs your exact custom reminder intervals (up to 5 overrides) to your primary Google Calendar with local RFC 3339 timezone formatting, and automatically deletes the calendar event if you remove the reminder.

### UI/UX & Keyboard Shortcuts

* **Pinned Hero Countdown:** Displays your next tracked contest at the top with a live `DD:HH:MM:SS` monospace timer and approach progress bar.

* **Undo Delete:** Removing a reminder triggers a non-blocking toast with a 1-click **Undo** action.

* **Keyboard Navigation:**

  * `/` — Focus search bar

  * `1` / `2` / `3` — Switch between *Upcoming*, *Tracked*, and *Presets* tabs

  * `Esc` — Close modal or clear search

## Project Structure

```
conTrack/
├── manifest.json          # Manifest V3 config, permissions, and OAuth2 client ID
├── background.js          # Service worker: API fetchers, alarms, badges, & Google OAuth
├── popup.html             # Extension UI markup (Tailwind CSS v4 utilities)
├── popup.js               # State management, rendering, search, & keyboard shortcuts
├── popup.css              # Compiled & minified Tailwind CSS output
├── package.json           # Tailwind CLI build scripts
├── src/
│   └── input.css          # Tailwind v4 entry point & custom theme tokens
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png

```

## Tech Stack

* **Core:** Vanilla JavaScript (ES2022+), Chrome Extensions Manifest V3

* **Styling:** Tailwind CSS v4 (`@tailwindcss/cli`)

* **Browser APIs:** `chrome.storage.local`, `chrome.alarms`, `chrome.notifications`, `chrome.identity`, `chrome.tabs`, `chrome.action`

* **External APIs:** Google Calendar REST API v3, Codeforces API, LeetCode GraphQL, CodeChef API, GFG API, HackerEarth API

## Installation & Local Development

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/yourusername/conTrack.git
cd conTrack
npm install
```

### 2. Compile Tailwind CSS

For a production build (generates minified `popup.css`):

```bash
npm run build
```

For active development with live watch mode:

```bash
npm run dev
```

### 3. Load in Brave or Chrome

1. Navigate to `brave://extensions/` or `chrome://extensions/`.

2. Enable **Developer mode** in the top-right corner.

3. Click **Load unpacked** and select the `conTrack/` folder.

## Google Calendar OAuth Setup (Developer)

To enable 1-click Google Calendar sync for yourself or your users:

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.

2. Enable the **Google Calendar API** under **APIs & Services → Library**.

3. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.

4. Select **Web application** as the application type.

5. Under **Authorized redirect URIs**, add your extension's redirect URI:

   ```text
   https://<YOUR_EXTENSION_ID>.chromiumapp.org/
   ```

   *(If using the included locked manifest key, the Extension ID is `daobgplflocjilndlbokdciplmiikdle`.)*

6. Copy the generated **Client ID** and paste it into `manifest.json`:

   ```json
   "oauth2": {
     "client_id": "YOUR_WEB_CLIENT_ID.apps.googleusercontent.com",
     "scopes": [
       "https://www.googleapis.com/auth/calendar.events"
     ]
   }
   ```

7. Reload the extension in `brave://extensions/` or `chrome://extensions/`.

> **Note for Publishing:** Before uploading to the Chrome Web Store, remove the `"key"` field from `manifest.json` and add your Web Store-assigned `https://<store-id>.chromiumapp.org/` URI to your Google Cloud OAuth client.

## Troubleshooting

* **Google Calendar shows the wrong time offset:** conTrack sends your local browser timezone (`Intl.DateTimeFormat`), but Google Calendar renders events in your account's **Primary time zone**. Open [Google Calendar Settings](https://calendar.google.com/calendar/u/0/r/settings) and ensure your primary time zone matches your local region.

* **OAuth `400: Malformed Request`:** Ensure your OAuth Client ID type is **Web application** (not *Chrome Extension*) and that the exact `https://<extension-id>.chromiumapp.org/` URI is listed under Authorized Redirect URIs.

## License

This project is licensed under the **MIT License**. Feel free to fork, customize, and build upon it.