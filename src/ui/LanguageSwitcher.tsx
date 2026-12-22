import { LOCALES, setLocale, useI18n } from '../i18n';

export function LanguageSwitcher() {
  const { locale, t } = useI18n();
  return (
    <fieldset className="language-switcher" aria-label={t('language.label')}>
      {LOCALES.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={code === locale}
          onClick={() => setLocale(code)}
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}
