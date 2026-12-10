# Alliance dashboard: how to install and update from an iPhone

## What changed (one page now)
The old tracker page is gone. The site address (https://rustedspirit.github.io/Last/) opens the **dashboard**, and everything the tracker did lives in its **Manage** section at the bottom (logged-in players only):
- **Upload:** screenshots or recordings of Details, Ranking and Members (Arena Power) screens, review, save.
- **Players:** everyone ever saved, charts, **Rename** (also teaches the reader the new name) and **Remove**.
- **Data:** saved snapshots with who changed what, delete, Sync now, Change name, Sync settings (token, alliance password / unlock.json, setup links), backup export and restore.

Old links and Home Screen icons that point to `dashboard.html` forward to the main page. Setup links work as before.

All files sit **next to each other in the top level** of the public repo (no folders).

| File | What it holds |
|---|---|
| `index.html` | Page layout (the dashboard and Manage) |
| `dashboard.css` | Look and colours |
| `dashboard.js` | Dashboard sections, Player login, 3v3 entry |
| `manage.js` | Manage section, setup links |
| `core.js` | Shared helpers, storage, learned names |
| `sync.js` | Login, cloud sync, public.json |
| `ocr.js` / `rank.js` / `members.js` | Reading Details / Ranking / Members screens |
| `import.js` | Manage > Upload |
| `players.js` | Manage > Players and charts |
| `checks.js` | Who's missing (Upload), Inactive and Duplicates views (Players), CSV export (Data) |
| `data.js` | Manage > Data |
| `dashboard.html` | Only forwards old links to the main page |

`style.css`, `app.js` and `compare.js` are no longer used. Your saved snapshots and login are kept: they live in the browser for your site's address, and the address does not change.

## First install (one time)
1. Save all the files to the **Files** app on the iPhone (for example in a folder called `Alliance Tracker`).
2. In Safari open your public repo on github.com (signed in).
3. Tap **Add file**, then **Upload files**, then **choose your files**. Pick all the files (tap **Select** in the Files picker to choose several).
4. Scroll down, tap **Commit changes**. The new `index.html` replaces the old one.
5. Wait 1 to 2 minutes, then open the app from the Home Screen.

## Updating later (just one file)
When there is a fix, you will get only the file(s) that changed, for example `players.js`.
- **Upload way:** repo, **Add file**, **Upload files**, pick the file, **Commit changes**. A file with the same name is replaced.
- **Paste way:** open the file in the repo, tap the pencil, select all, paste the new code, **Commit changes**.

Then wait 1 to 2 minutes and reopen the app. The page always fetches the newest files, so no cache clearing is needed.

If a file is missing, the app shows a red line at the top saying which one.

## Sharing the data with an alliance password
Others unlock the private data by typing one password. Your own token is never shared.

**You, once:**
1. Make a separate token for the alliance: in Safari (Request Desktop Website) open **github.com/settings/personal-access-tokens/new**, name it `alliance app`, pick an expiry, **Only select repositories** → `Last_data`, **Contents: Read and write**. Generate and copy it.
2. In the app: **Manage** → **Data** → **Sync settings** → **Alliance password**. Paste the alliance token, type a password of at least 10 characters twice, tap **Create unlock.json**.
3. Save the downloaded `unlock.json` to Files, then upload it to the public repo `Rustedspirit/Last` (Add file → Upload files → Commit changes), next to index.html.

**Everyone else:** open https://rustedspirit.github.io/Last/, open **Player login** at the top, type your name and the alliance password, tap **Log in**. From then on that device syncs by itself. (A Home Screen icon may ask once more, because iPhone keeps it separate from Safari.)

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
- If a snapshot for that date already exists, saving now **adds** the players to it (matching players get the new numbers, everyone else is kept). To replace a snapshot instead, delete it in Manage → Data first.
