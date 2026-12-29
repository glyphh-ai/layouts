const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', async () => {
  const status = document.getElementById('status');
  try {
    const ready = await ipcRenderer.invoke('layouts:storage-status');
    status.textContent = ready ? 'Local storage ready' : 'Local storage unavailable';
  } catch {
    status.textContent = 'Unable to check local storage';
  }
}, { once: true });
