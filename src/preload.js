const { contextBridge, ipcRenderer } = require('electron');

const INVOKE = ['config:get', 'config:set', 'edit:get', 'edit:set', 'skins:list', 'skins:open', 'weather:get', 'screen:size', 'panel:open', 'wallpaper:pick', 'library:list', 'license:get', 'license:activate', 'license:refresh', 'license:deactivate', 'license:buy', 'focus:cmd', 'wallpaper:next', 'app:info', 'image:pick', 'setup:export', 'setup:import', 'setup:reset', 'update:get', 'update:open'];
const LISTEN = ['stats', 'config', 'edit', 'geometry', 'license', 'open-tab', 'update'];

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
