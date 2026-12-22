import { type FormEvent, useId, useState } from 'react';
import { type MessageKey, useI18n } from '../i18n';
import { CODE_LENGTH } from '../remote';
import { problemKey } from './problemKey';

interface CodeFormProps {
  label: string;
  /** What the button does. */
  action: string;
  /** Gets the digits. When it fails, the form says why. */
  onSubmit: (code: string) => Promise<void>;
}

/** For the long codes that bring devices and families together. */
export function CodeForm({ label, action, onSubmit }: CodeFormProps) {
  const { t } = useI18n();
  const id = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey>();
  const digits = code.replace(/\D/g, '');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || digits.length !== CODE_LENGTH) return;
    setBusy(true);
    setProblem(undefined);
    try {
      await onSubmit(digits);
    } catch (error) {
      setProblem(problemKey(error));
    }
    setBusy(false);
  }

  return (
    <form className="profile-form" onSubmit={(event) => void submit(event)}>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          className="code-input"
          value={code}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0000 0000 0000"
          maxLength={24}
          aria-describedby={`${id}-problem`}
          onChange={(event) => {
            setCode(event.target.value);
            setProblem(undefined);
          }}
        />
      </div>
      <p id={`${id}-problem`} className="form-problem" role="alert">
        {problem && t(problem)}
      </p>
      <button
        type="submit"
        className="button-primary"
        disabled={busy || digits.length !== CODE_LENGTH}
      >
        {action}
      </button>
    </form>
  );
}
