import { useState } from "react";
import { Button, Form, InputGroup, Modal } from "react-bootstrap";
import { toast } from "react-toastify";

import apiservice from "../../services/api.service";

// The window that names a new folder and makes it in `parentId`, for every button that asks for
// one. A failure is said, and the window stays with the name.
export default function NewFolder({ show, parentId, onHide, onDone }) {
  const [name, setName] = useState("");
  const create = async () => {
    try {
      await apiservice.createFolder({ name, parentId });
    } catch (e) {
      toast.error(e?.message || String(e));
      return;
    }
    setName("");
    onHide();
    onDone(name);
  };
  return (
    <Modal show={show} onHide={onHide}>
      <Modal.Header closeButton>Create a new folder</Modal.Header>
      <Modal.Body>
        <InputGroup className="mb-3">
          <Form.Control autoFocus={true} type="text" value={name} onChange={(e) => setName(e.currentTarget.value)} />
          <Button variant="primary" onClick={create}>Create</Button>
        </InputGroup>
      </Modal.Body>
    </Modal>
  );
}
