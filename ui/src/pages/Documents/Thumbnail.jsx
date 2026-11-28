import { useEffect, useRef, useState } from "react";
import FileIcon from "./FileIcon";
import { getThumbnail, THUMB_MAX_BYTES } from "./thumbnails";

// Thumbnail of page 1 for a document, made once it scrolls near the view;
// the icon is shown until then, and for folders, large documents and failures.
export default function Thumbnail({ file, className = "" }) {
  const ref = useRef(null);
  const [src, setSrc] = useState(null);
  // notebooks report no size until the tablet sets it; empty PDFs have nothing to draw
  const eligible = !file.isFolder && file.size <= THUMB_MAX_BYTES && (file.size > 0 || file.type === "notebook");

  useEffect(() => {
    setSrc(null);
    const el = ref.current;
    if (!eligible || !el) return;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        getThumbnail(file.id, file.lastModified).then((url) => !cancelled && url && setSrc(url));
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [file.id, file.lastModified, eligible]);

  return (
    <span ref={ref} className={"thumb " + className}>
      {src ? <img src={src} alt="" loading="lazy" draggable={false} /> : <FileIcon file={file} />}
    </span>
  );
}
