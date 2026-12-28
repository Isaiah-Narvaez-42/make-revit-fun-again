# Private Google Apps Script playground

Run `npm ci`, `npm run build`, then `node google/build.mjs` from the repo root.
Upload the resulting out/google/*.txt files as plain files to a private Drive folder.
Build the assets object in Code.gs using the keys in manifest.json. Each value is
an array of the corresponding Drive file ID and SHA-256 from the manifest.
Keep those IDs out of version control. Save Code.gs and appsscript.json in
a standalone Apps Script project and deploy as a web app restricted to Only myself.
Keep the assets private too. The server reads only the listed files and the
client checks each compressed payload before using it.

The Google build uses the same React playground with local identity and no
player logging, external generation API or multiplayer database. Browser
frame permissions can limit camera control, pointer lock and fullscreen.
