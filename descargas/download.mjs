import { zipSync } from './zip.mjs';

const status = document.querySelector('#download-status');
const progress = document.querySelector('#download-progress');
const buttons = [...document.querySelectorAll('button[data-phase]')];

async function prepare(phase) {
  buttons.forEach(button => button.disabled = true);
  status.textContent = 'Preparando la descarga…';
  progress.hidden = false;
  const files = {};
  let loaded = 0;
  try {
    const manifestResponse = await fetch('archivos.json');
    if (!manifestResponse.ok) throw new Error('No se pudo leer la lista de archivos.');
    const manifest = await manifestResponse.json();
    const queue = Object.entries({ ...manifest.common, ...manifest[phase] });
    progress.value = 0;
    progress.max = queue.length;
    async function worker() {
      while (queue.length) {
        const [name, url] = queue.pop();
        const response = await fetch(url);
        if (!response.ok) throw new Error('No se pudo descargar ' + name);
        files[name] = new Uint8Array(await response.arrayBuffer());
        progress.value = ++loaded;
      }
    }
    await Promise.all(Array.from({ length: 6 }, worker));
    const blob = new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = phase === '2'
      ? 'Cronicas_Tres_Reinos_Renovacion_2_5D.zip' : 'Cronicas_Tres_Reinos_Port_estabilizado.zip';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    status.textContent = 'El archivo está listo. Consulta las descargas del navegador.';
  } catch (error) {
    status.textContent = error.message + ' Vuelve a intentarlo.';
  } finally {
    buttons.forEach(button => button.disabled = false);
    progress.hidden = true;
  }
}

buttons.forEach(button => button.addEventListener('click', () => prepare(button.dataset.phase)));
