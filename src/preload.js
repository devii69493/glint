const { contextBridge, ipcRenderer } = require('electron');

const INVOKE = ['config:get', 'config:set', 'edit:get', 'edit:set', 'skins:list', 'skins:open', 'weather:get', 'screen:size', 'panel:open', 'wallpaper:pick', 'library:list'];
const LISTEN = ['stats', 'config', 'edit', 'geometry'];

contextBridge.exposeInMainWorld('glint', {
  invoke: (channel, ...args) => {
    if (!INVOKE.includes(channel)) return Promise.reject(new Error('blocked channel'));
    return ipcRenderer.invoke(channel, ...args);
  },
  on: (channel, cb) => {
    if (!LISTEN.includes(channel)) return;
    ipcRenderer.on(channel, (e, payload) => cb(payload));
  }
});
