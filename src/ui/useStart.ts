import { useState } from 'react';

/** Saves something new. When the device cannot, such as when it is full, `failed` says so. */
export function useStart(save: () => Promise<void>) {
  const [failed, setFailed] = useState(false);
  return {
    failed,
    start: () => {
      setFailed(false);
      save().catch(() => setFailed(true));
    },
  };
}
