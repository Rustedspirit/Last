# Alliance Tracker 2.0: how to install and update from an iPhone

## What changed
The app is now 14 small files instead of one big `index.html`. All of them sit **next to each other in the top level** of your public repo (no folders, which keeps uploading from an iPhone easy).

| File | What it holds | How often it changes |
|---|---|---|
| `index.html` | Page layout only | Rarely |
| `style.css` | Colours and look | Sometimes |
| `core.js` | Shared helpers, storage, sort controls | Rarely |
| `sync.js` | Cloud sync with the private data repo | Rarely |
| `ocr.js` | Reading the Details screen (reading areas) | When OCR needs tuning |
| `rank.js` | Reading the Ranking screen (Power / Kills tabs) | When OCR needs tuning |
| `import.js` | Import tab and review | Sometimes |
| `compare.js` | Compare tab and charts | Sometimes |
| `players.js` | Players tab | Sometimes |
| `data.js` | Data tab | Rarely |
| `app.js` | Tabs and start-up | Rarely |
| `dashboard.html` | Dashboard page (opens from the Dashboard button) | Rarely |
| `dashboard.css` | Dashboard look | Sometimes |
| `dashboard.js` | Dashboard sections; uses the same login and data as the tracker | Sometimes |

Your saved snapshots and sync settings are kept: they live in the browser for your site's address, and the address does not change.

## First install (one time)
1. Save all 14 files to the **Files** app on the iPhone (for example in a folder called `Alliance Tracker`).
2. In Safari open your public repo on github.com (signed in).
3. Tap **Add file**, then **Upload files**, then **choose your files**. Pick all 14 files (tap **Select** in the Files picker to choose several).
4. Scroll down, tap **Commit changes**. The new `index.html` replaces the old one.
5. Wait 1 to 2 minutes, then open the app from the Home Screen.

## Updating later (just one file)
When there is a fix, you will get only the file(s) that changed, for example `compare.js`.
- **Upload way:** repo, **Add file**, **Upload files**, pick the file, **Commit changes**. A file with the same name is replaced.
- **Paste way:** open the file in the repo, tap the pencil, select all, paste the new code, **Commit changes**.

Then wait 1 to 2 minutes and reopen the app. The page always fetches the newest files, so no cache clearing is needed.

If a file is missing, the app shows a red line at the top saying which one.

## New in this version
- **Dashboard:** summary tiles (kills gained, power gained, top killer, top power gain), a cleaner header and tabs, a sync status button in the top corner (tap to sync), dark mode.
- **Sorting:** Compare and Players have a **Sort by** menu plus **High → Low / Low → High**. You can also tap any column header (tap again to flip). Your choice is remembered.
  - Compare can sort by kills gained, power gained, power gained %, total kills, total power, any of the 5 categories, or name. **Totals / Categories** switches the columns.
  - Players can sort by power, kills, power change, power change %, kills change, or name (change = each player's last two snapshots).
  - Both lists have a search box and rank numbers.
- **Cloud sync:** new **View only on this device** option. With a read-only token, a device downloads the data from the private repo but never uploads or deletes. Synced data refreshes the open screen automatically.

## Sharing the data with an alliance password
Others unlock the private data by typing one password. Your own token is never shared.

**You, once:**
1. Make a separate token for the alliance: in Safari (Request Desktop Website) open **github.com/settings/personal-access-tokens/new**, name it `alliance app`, pick an expiry, **Only select repositories** → `Last_data`, **Contents: Read and write**. Generate and copy it.
2. In the app: **Data** tab → **Sync settings** → **Alliance password**. Paste the alliance token, type a password of at least 10 characters twice, tap **Create unlock.json**.
3. Save the downloaded `unlock.json` to Files, then upload it to the public repo `Rustedspirit/Last` (Add file → Upload files → Commit changes), next to index.html.

**Everyone else:** open https://rustedspirit.github.io/Last/, type the alliance password in the box at the top, tap **Unlock**. From then on that device syncs by itself. (A Home Screen icon may ask once more, because iPhone keeps it separate from Safari.)

**To lock people out:** delete the `alliance app` token on GitHub (everyone stops syncing at once), then repeat the 3 steps with a new token and a new password, and share the new password only with the people who should keep access.

**Good to know**
- Without the password, `unlock.json` is unreadable. Use a password that is hard to guess, since anyone with the site link can try.
- Everyone with the password can add, change and delete snapshots. If two people save the same date, the last save wins. Export a backup now and then.
- The older options still work: setup links (Sync settings → Make a setup link) and per-person tokens.

## Ranking screenshots (version 2.3)
Import also reads the alliance **Ranking** screen, on the **Power** tab and the **Kills** tab (Contribution is ignored).
- Screenshots, or a recording that scrolls slowly down each tab. Only whole rows are read; your own green row at the bottom is included.
- Each row gives a name and one number. A player seen on both tabs gets both power and kills; categories stay empty.
- There is no built-in check like on the Details screen, so a row is flagged when it was read differently in different frames, when the number format looks wrong, or when it is out of order in the list. Names can misread too (for example "ĐMøss"); after the first snapshot, close names are matched to known players automatically.
- If a snapshot for that date already exists, saving now **adds** the players to it (matching players get the new numbers, everyone else is kept). To replace a snapshot instead, delete it in the Data tab first.
