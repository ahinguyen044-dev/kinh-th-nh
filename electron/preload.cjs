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
});
