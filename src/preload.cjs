const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("magicDesktop", {
  sample: () => ipcRenderer.invoke("magic:sample"),
  choose: () => ipcRenderer.invoke("magic:choose")
});
