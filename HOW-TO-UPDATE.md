# Alliance Tracker 2.0: how to install and update from an iPhone

## What changed
The app is now 10 small files instead of one big `index.html`. All of them sit **next to each other in the top level** of your public repo (no folders, which keeps uploading from an iPhone easy).

| File | What it holds | How often it changes |
|---|---|---|
| `index.html` | Page layout only | Rarely |
| `style.css` | Colours and look | Sometimes |
| `core.js` | Shared helpers, storage, sort controls | Rarely |
| `sync.js` | Cloud sync with the private data repo | Rarely |
| `ocr.js` | Reading the Details screen (reading areas) | When OCR needs tuning |
| `import.js` | Import tab and review | Sometimes |
| `compare.js` | Compare tab and charts | Sometimes |
| `players.js` | Players tab | Sometimes |
| `data.js` | Data tab | Rarely |
| `app.js` | Tabs and start-up | Rarely |

Your saved snapshots and sync settings are kept: they live in the browser for your site's address, and the address does not change.

## First install (one time)
1. Save all 10 files to the **Files** app on the iPhone (for example in a folder called `Alliance Tracker`).
2. In Safari open your public repo on github.com (signed in).
3. Tap **Add file**, then **Upload files**, then **choose your files**. Pick all 10 files (tap **Select** in the Files picker to choose several).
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

## Giving officers access to the data
The player data stays in your private repo `Rustedspirit/Last_data`. Each officer gets their own token, so you can change or remove one person's access without affecting anyone else. For now officers get **read and write** access, so they can import and save snapshots too.

**You (repo owner), once per officer:**
1. In Safari (Request Desktop Website) open **github.com/settings/personal-access-tokens/new**.
2. Name it after the officer (for example `officer Alex`) and pick an expiry (90 days is a good default).
3. Under Repository access choose **Only select repositories** and pick `Last_data`.
4. Under Permissions, Repository permissions, set **Contents: Read and write**. Leave everything else as it is.
5. Tap **Generate token**, copy it, and send it to the officer in a private message (never in the alliance chat).

6. In the app: **Data** tab, **Sync settings**, **Make a setup link**. Paste their token, tap **Make link**, then **Copy link**, and send it to them privately. (Leave the token box empty to make a link for your own other devices.)

**The officer, once:**
1. Tap the setup link. The app opens and connects to the data by itself ("Cloud sync connected"). The code is removed from the address bar straight away.
2. Tap Share, then **Add to Home Screen**.
3. If the Home Screen icon later shows "Not connected" (iPhone keeps Home Screen apps separate from Safari), open the **Data** tab, paste the same link in the box and tap **Connect**.

The setup link contains their token, so it works like a password: only send it privately. To cut someone off, delete their token on GitHub; their link stops working too.

**Things to know when several people can write:**
- If two people save the same date, the last save wins.
- Deleting a snapshot or removing a player on one device deletes it for everyone at the next sync.
- Export a backup (Data tab) now and then, so a mistake can be undone.

**To make someone view-only later:** delete their token (github.com/settings/personal-access-tokens, open it, **Delete**), make a new one with **Contents: Read-only**, and ask them to paste it and tick **View only**. Their token also stops working on its expiry date.
