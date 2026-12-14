import { SUPPORTED_LOCALE_OPTIONS, type UpdateFrequencyTier } from '@metroai/domain';
import { getFrequencyLabel, translate, type TranslationKey } from '../i18n/translations';
import { useSessionStore } from '../state/session-store';

export function useTranslation() {
  const locale = useSessionStore((s) => s.locale);
  const setLocale = useSessionStore((s) => s.setLocale);

  return {
    locale,
    setLocale,
    locales: SUPPORTED_LOCALE_OPTIONS,
    t: (key: TranslationKey) => translate(locale, key),
    frequencyLabel: (tier: UpdateFrequencyTier) => getFrequencyLabel(locale, tier),
  };
}
