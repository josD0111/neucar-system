import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
//
// abrirPdf (Sprint 2, 06/11/2026): puente para que el renderer pueda abrir
// un PDF generado en memoria (ej. comprobante de saldo de cliente, HU-12)
// con el lector de PDF del sistema operativo — ver la nota larga en
// main/index.ts (ipcMain.handle('pdf:abrir', ...)) sobre por qué hace falta
// este viaje por IPC en vez de window.open(blob:...).
// visualizarPdf (Sprint 5, punto 1): puente para mostrar un PDF generado en
// memoria con el visor de PDF integrado de Chromium (sin pasar por el
// lector externo del sistema ni por un archivo temporal) — ver la nota
// larga en main/index.ts (ipcMain.handle('pdf:visualizar', ...)).
const api = {
  abrirPdf: (base64: string, nombreArchivo: string): Promise<void> =>
    ipcRenderer.invoke('pdf:abrir', base64, nombreArchivo),
  visualizarPdf: (base64: string, titulo: string): Promise<void> =>
    ipcRenderer.invoke('pdf:visualizar', base64, titulo)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
