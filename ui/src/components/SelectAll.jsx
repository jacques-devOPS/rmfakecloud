import { Form } from "react-bootstrap";

// The box that selects every item of the folder, or none when all are selected; it says how
// many are. In the app's own action bar and in the lab's library toolbar.
export default function SelectAll({ selected, total, onToggle, disabled, className }) {
  const all = total > 0 && selected === total;
  return (
    <Form.Check
      type="checkbox"
      id="select-all"
      className={className}
      label={selected ? `${selected} selected` : "Select all"}
      checked={all}
      ref={(el) => el && (el.indeterminate = selected > 0 && !all)}
      disabled={disabled || !total}
      onChange={onToggle}
    />
  );
}
