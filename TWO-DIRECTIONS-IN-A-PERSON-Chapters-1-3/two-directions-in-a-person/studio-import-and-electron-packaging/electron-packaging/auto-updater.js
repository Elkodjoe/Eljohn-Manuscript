// Auto-updater — add to main.js. Local-only app: updates check GitHub Releases, never send manuscript data.
// const { autoUpdater } = require('electron-updater');
// autoUpdater.checkForUpdatesAndNotify();
// autoUpdater.on('update-available', () => mainWindow.webContents.send('ms:update-available'));
// autoUpdater.on('update-downloaded', () => mainWindow.webContents.send('ms:update-downloaded'));
module.exports = { note: 'Wire autoUpdater in main.js when you publish your first GitHub Release. No manuscript data is sent.' };
