import { type FormEvent, useId, useState } from 'react';
import { useI18n } from '../i18n';

const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** Beyond the times tables that children learn by heart. */
const newQuestion = () => ({ a: between(12, 19), b: between(6, 9) });

/** Keeps young children away from what is behind it. It is not a password. */
export function ParentCheck({ onPass }: { onPass: () => void }) {
  const { t } = useI18n();
  const [question, setQuestion] = useState(newQuestion);
  const [answer, setAnswer] = useState('');
  const [wrong, setWrong] = useState(false);
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (Number(answer) === question.a * question.b) {
      onPass();
      return;
    }
    setWrong(true);
    setAnswer('');
    setQuestion(newQuestion());
  }

  return (
    <form className="parent-check" onSubmit={submit}>
      <div className="field">
        <label htmlFor={id}>{t('parents.question', question)}</label>
        <input
          id={id}
          value={answer}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          onChange={(event) => setAnswer(event.target.value)}
        />
      </div>
      <button type="submit" disabled={!answer.trim()}>
        {t('parents.open')}
      </button>
      <p role="status">{wrong && t('parents.wrong')}</p>
    </form>
  );
}
