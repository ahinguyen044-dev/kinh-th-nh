const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lhsDesktop', {
  isElectron: true,
  getDisplayInfo: () => ipcRenderer.invoke('lhs:get-display-info'),
  openProjectorWindow: () => ipcRenderer.invoke('lhs:open-projector'),
  moveProjectorToSecondary: () => ipcRenderer.invoke('lhs:move-projector-to-secondary'),
  closeProjectorWindow: () => ipcRenderer.invoke('lhs:close-projector'),
  isProjectorWindowOpen: () => ipcRenderer.invoke('lhs:is-projector-open'),
  onProjectorClosed: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = () => callback();
    ipcRenderer.on('lhs:projector-closed', listener);
    return () => ipcRenderer.removeListener('lhs:projector-closed', listener);
  },
  onDisplaysChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('lhs:displays-changed', listener);
    return () => ipcRenderer.removeListener('lhs:displays-changed', listener);
  },
  getAppVersion: () => ipcRenderer.invoke('lhs:get-app-version'),
  getUpdateStatus: () => ipcRenderer.invoke('lhs:get-update-status'),
  checkForUpdates: () => ipcRenderer.invoke('lhs:check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('lhs:download-update'),
  installUpdate: () => ipcRenderer.invoke('lhs:install-update'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('lhs:update-status', listener);
    return () => ipcRenderer.removeListener('lhs:update-status', listener);
  },
});
