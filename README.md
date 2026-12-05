# Contest Tracker v3.3 (Tailwind CSS v4 + 6 Platforms + Brave/Chrome Google Auth)

Tracks upcoming coding contests across **Codeforces**, **LeetCode**, **CodeChef**, **AtCoder**, **GeeksforGeeks (GFG)**, and **HackerEarth** with custom multi-stage reminders, auto-open tabs, live countdowns, and 1-click Google Calendar sync.

## Build & Load
1. Unzip `contest-tracker-v3-full.zip` and open the `contest-tracker` folder in VS Code.
2. Paste your Google OAuth Web Application Client ID into `manifest.json` (`oauth2.client_id`).
   - Your locked Extension ID (`daobgplflocjilndlbokdciplmiikdle`) and Redirect URI (`https://daobgplflocjilndlbokdciplmiikdle.chromiumapp.org/`) are preserved.
3. Compile Tailwind CSS into `popup.css`:
   ```powershell
   npm install
   npm run build
   ```
   *(Use `npm run dev` while editing UI classes to auto-rebuild on save.)*
4. Load or reload the `contest-tracker` folder in `brave://extensions/` or `chrome://extensions/` and click **Refresh (↻)** inside the popup.
