import { useId } from 'react';
import { PieceIcon } from '../board';
import type { Color } from '../game';

interface ChoiceProps<T extends string> {
  label: string;
  /** Shows the king of this colour beside the label. */
  icon?: Color;
  /** Says what the choice applies to. */
  note?: string;
  options: readonly { value: T; label: string; lang?: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A labelled group of large buttons where exactly one is chosen. */
export function Choice<T extends string>({
  label,
  icon,
  note,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  const labelId = useId();
  return (
    <fieldset className="choice" aria-labelledby={labelId}>
      <h3 id={labelId}>
        {icon && <PieceIcon color={icon} piece="king" />}
        {label}
      </h3>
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
      {note && <p className="choice-note">{note}</p>}
    </fieldset>
  );
}
