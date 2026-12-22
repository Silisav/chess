import { LOCALES, localeSetting, useI18n } from '../i18n';
import { Choice } from './Choice';
import { Dialog } from './Dialog';

/** Each language is named in itself, so anyone can find theirs. One tap picks it and closes. */
export function LanguageDialog({ onClose }: { onClose: () => void }) {
  const { locale, t } = useI18n();
  return (
    <Dialog title={LOCALES.map(({ code }) => code.toUpperCase()).join(' · ')} onClose={onClose}>
      <Choice
        label={t('language.label')}
        options={LOCALES.map(({ code, name }) => ({ value: code, label: name, lang: code }))}
        value={locale}
        onChange={(code) => {
          localeSetting.set(code);
          onClose();
        }}
      />
    </Dialog>
  );
}
