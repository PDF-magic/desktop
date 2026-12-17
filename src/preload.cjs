const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("magicDesktop", {
  compile: () => ipcRenderer.invoke("magic:compile"),
  sample: () => ipcRenderer.invoke("magic:sample"),
  choose: () => ipcRenderer.invoke("magic:choose"),
  libraryList: () => ipcRenderer.invoke("magic:library-list"),
  libraryChoose: () => ipcRenderer.invoke("magic:library-choose"),
  libraryFolder: name => ipcRenderer.invoke("magic:library-folder", name),
  libraryMove: (id, folderId) => ipcRenderer.invoke("magic:library-move", id, folderId),
  onLibraryDrop: callback => {
    const handler = (_event, result) => callback(result);
    ipcRenderer.on("magic:library-drop-result", handler);
    return () => ipcRenderer.removeListener("magic:library-drop-result", handler);
  }
});

// Access native file paths only in isolated preload, during an authentic OS drop.
// Untrusted drops cannot navigate the window or submit a path to the main process.
for (const type of ["dragover", "drop"]) document.addEventListener(type, event => {
  event.preventDefault();
  if (!event.isTrusted || !event.target?.closest?.("#library-drop") ||
      !event.dataTransfer?.types.includes("Files")) return;
  if (type === "dragover") {
    event.dataTransfer.dropEffect = "copy";
    return;
  }
  const files = event.dataTransfer.files;
  const paths = files.length && files.length <= 8 ? Array.from(files, file => webUtils.getPathForFile(file)) : [];
  void ipcRenderer.invoke("magic:library-drop", paths);
}, true);
