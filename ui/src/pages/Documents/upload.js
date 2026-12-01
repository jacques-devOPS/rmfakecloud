import apiservice from "../../services/api.service";

// the file types the server takes; .zip is the old name of .rmdoc
export const ACCEPTED = [".pdf", ".epub", ".rmdoc", ".zip"];
const MAX_SIZE = 1024 * 1024 * 1024; // 1 GB

// splits files into those the server takes and those it would refuse
export function acceptedFiles(files) {
  const ok = [];
  const refused = [];
  for (const f of files) {
    const name = f.name.toLowerCase();
    if (ACCEPTED.some((ext) => name.endsWith(ext)) && f.size <= MAX_SIZE) ok.push(f);
    else refused.push(f);
  }
  return { ok, refused };
}

// An .rmdoc keeps its id, so uploading one that is already in the library is refused
// (409). Overwrite replaces the existing copy: it goes to the trash and is then deleted
// for good, with the same calls as the library actions (delete works only in the trash).
async function replace(docId) {
  await apiservice.updateDocuments([docId], { parentId: "trash" });
  await apiservice.deleteDocuments([docId]);
}

// uploads files into a folder ("root" is My Files), 100 per request
export async function uploadFiles(files, folderId, batchSize = 100) {
  for (let done = 0; done < files.length; ) {
    const batch = files.slice(done, done + batchSize);
    try {
      await apiservice.upload(folderId, batch);
    } catch (e) {
      if (e.status !== 409 || !e.docId) throw e;
      if (!window.confirm(`${e.message}\n\nOverwrite?`)) return;
      await replace(e.docId);
      continue; // the same batch again
    }
    done += batch.length;
  }
}
