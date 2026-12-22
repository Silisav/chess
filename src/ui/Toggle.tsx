interface ToggleProps {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}

/** A choice that is either on or off. The knob moves as well as changing colour. */
export function Toggle({ label, on, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      className="toggle"
      aria-checked={on}
      onClick={() => onChange(!on)}
    >
      {label}
      <span className="toggle-track" aria-hidden="true" />
    </button>
  );
}
