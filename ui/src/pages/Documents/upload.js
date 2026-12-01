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

// The requests for an upload: other files 100 per request; each .rmdoc alone. Only an
// .rmdoc can be refused as already there (409), and the server stores the files of a
// request one by one up to a refusal, so a request with one file is the only one that
// can be sent again without storing a file twice.
function requests(files, batchSize) {
  const rmdocs = files.filter((f) => f.name.toLowerCase().endsWith(".rmdoc"));
  const others = files.filter((f) => !rmdocs.includes(f));
  const out = [];
  for (let i = 0; i < others.length; i += batchSize) out.push(others.slice(i, i + batchSize));
  return out.concat(rmdocs.map((f) => [f]));
}

// uploads files into a folder ("root" is My Files)
export async function uploadFiles(files, folderId, batchSize = 100) {
  for (const batch of requests(files, batchSize)) {
    try {
      await apiservice.upload(folderId, batch);
    } catch (e) {
      if (e.status !== 409 || !e.docId) throw e;
      if (!window.confirm(`${e.message}\n\nOverwrite?`)) continue; // keep it, go on
      await replace(e.docId);
      await apiservice.upload(folderId, batch);
    }
  }
}
