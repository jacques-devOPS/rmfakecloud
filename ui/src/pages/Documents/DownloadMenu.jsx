import { Dropdown } from "react-bootstrap";
import { AiOutlineDownload } from "react-icons/ai";

import { DOWNLOADS } from "../../layout/blocks";

// The Download button and its menu, the same everywhere (#191): the viewer's toolbar, the
// toolbars of a layout and the library's action bar. `onDownload` gets the format's id;
// `children` is what the button shows (the icon when left out); other props go to the
// Dropdown (align, as, className).
export default function DownloadMenu({ onDownload, children, variant = "outline-secondary", title = "Download", disabled, ...props }) {
  return (
    <Dropdown {...props}>
      <Dropdown.Toggle size="sm" variant={variant} aria-label="Download" title={title} disabled={disabled}>
        {children ?? <AiOutlineDownload />}
      </Dropdown.Toggle>
      <Dropdown.Menu>
        {DOWNLOADS.map(({ id, name }) => <Dropdown.Item key={id} onClick={() => onDownload(id)}>{name}</Dropdown.Item>)}
      </Dropdown.Menu>
    </Dropdown>
  );
}
