import { useRef, useState } from "react";
import { Button, Spinner } from "react-bootstrap";
import { toast } from "react-toastify";
import { UPLOAD_ACCEPT, dropOnFolder } from "./documentActions";

// Upload button; files can also be dropped on any folder or on the page
export default function UploadButton({ folderId, onUploaded }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  const onChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    try {
      await reportUpload(files, folderId);
      onUploaded();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input ref={input} type="file" multiple accept={UPLOAD_ACCEPT} hidden onChange={onChange} />
      <Button size="sm" variant="primary" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? <Spinner size="sm" animation="border" /> : "Upload"}
      </Button>
    </>
  );
}

async function reportUpload(files, folderId) {
  await dropOnFolder([], folderId, { files, ids: [] }, toast);
}
