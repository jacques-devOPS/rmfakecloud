import { BsChevronRight } from "react-icons/bs";
import { Button } from "react-bootstrap";

// the folder tree library's hidden top node (#90): never shown, never selected
const TREE_ROOT = "__REACT_ARBORIST_INTERNAL_ROOT__";

export default function NameTag({ node, onSelect }) {
    if (node.parent && node.parent.id !== TREE_ROOT) {
        return (<>
            <NameTag node={node.parent} onSelect={onSelect} />
            <BsChevronRight />
            <Button variant="outline" onClick={() => onSelect(node)}>{node.data.name}</Button>
        </>)
    }
    // No parent means this is the root - render it
    return <Button variant="outline" onClick={() => onSelect(node)}>{node.data.name}</Button>
}