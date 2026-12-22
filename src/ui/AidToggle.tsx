import { useI18n } from '../i18n';
import { type Aid, aidSettings, useAid } from '../settings';
import { Toggle } from './Toggle';

export function AidToggle({ aid }: { aid: Aid }) {
  const { t } = useI18n();
  return (
    <Toggle
      label={t(`aid.${aid}`)}
      on={useAid(aid)}
      onChange={(on) => aidSettings[aid].set(on ? 'on' : 'off')}
    />
  );
}
