import { LOCALES, localeSetting, useI18n } from '../i18n';
import { Choice } from './Choice';

/** Changes the whole app. Each language is named in itself, so anyone can find theirs. */
export function LanguageChoice() {
  const { locale, t } = useI18n();
  return (
    <Choice
      label={t('language.label')}
      options={LOCALES.map(({ code, name }) => ({ value: code, label: name, lang: code }))}
      value={locale}
      onChange={localeSetting.set}
    />
  );
}
