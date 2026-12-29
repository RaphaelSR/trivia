type PrivacyScript = { openPrivacy: () => void }

/** O script de medição do domínio publicado; não existe em desenvolvimento nem quando é bloqueado. */
const privacyScript = () => (window as Window & { rrAnalytics?: PrivacyScript }).rrAnalytics

export const hasPrivacyChoices = (): boolean => Boolean(privacyScript())

export const openPrivacyChoices = (): void => privacyScript()?.openPrivacy()
