"use strict";
const {contextBridge,ipcRenderer}=require("electron");
// This preload is installed only on private, extension-origin background windows.
const invoke=async req=>{const r=await ipcRenderer.invoke("idledeck-input:request",req);if(!r?.ok)throw new Error(r?.error||"API de entrada indisponível.");return r.value;};
contextBridge.exposeInMainWorld("__idledeckInputBridge",{
  version:1,
  request:invoke,
  onDetach:callback=>{if(typeof callback!=="function")return;ipcRenderer.on("idledeck-input:detached",(_event,target,reason)=>callback(target,reason));}
});
