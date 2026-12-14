# Electron Packaging
1. Copy electron-packaging/electron-builder.yml to your Phase 0-5 code folder root.
2. npm install --save-dev electron-builder electron-updater
3. Add auto-updater wiring from auto-updater.js to main.js (commented, safe).
4. npm run build  -> creates dist/ installer (NSIS on Windows, DMG on Mac, AppImage on Linux)
5. Publish a GitHub Release to enable auto-updates. The app never sends manuscript data — updater only checks for a new version.
Local-only, offline-first, no cloud sync, no external AI.
