import { useId } from 'react';
import { PieceIcon } from '../board';
import type { Color } from '../game';

interface ChoiceProps<T extends string> {
  label: string;
  /** Shows the king of this colour beside the label. */
  icon?: Color;
  options: readonly { value: T; label: string; lang?: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A labelled group of large buttons where exactly one is chosen. */
export function Choice<T extends string>({
  label,
  icon,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  const labelId = useId();
  return (
    <fieldset className="choice" aria-labelledby={labelId}>
      <p id={labelId} className="choice-label">
        {icon && <PieceIcon color={icon} piece="king" />}
        {label}
      </p>
      <div className="choice-options">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            lang={option.lang}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
