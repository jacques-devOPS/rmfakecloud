import { toast } from "react-toastify";

import apiservice from "../services/api.service";

// Saves a blob as a file in the browser's downloads
function saveBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Downloads documents one after another, each as a file of its own, in a format of
// DOWNLOADS (layout/blocks.js). One that fails is named in a message, saves nothing, and
// the others go on. `docs`: library items ({ id, data: { name } }).
export async function downloadDocuments(docs, format) {
  for (const doc of docs) {
    try {
      saveBlob(await apiservice.download(doc.id, format), `${doc.data.name}.${format}`);
    } catch {
      toast.error(`Could not download "${doc.data.name}"`);
    }
  }
}
