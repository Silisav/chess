import { LOCALES, localeSetting, useI18n } from '../i18n';
import { Choice } from './Choice';

/** Each language is named in itself, so anyone can find theirs. */
export function LanguageChoice({ note }: { note: string }) {
  const { locale, t } = useI18n();
  return (
    <Choice
      label={t('language.label')}
      note={note}
      options={LOCALES.map(({ code, name }) => ({ value: code, label: name, lang: code }))}
      value={locale}
      onChange={localeSetting.set}
    />
  );
}
