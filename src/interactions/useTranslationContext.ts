import { useEffect } from 'react';
import { useOS } from '../state/OSContext';
import { deriveContextualLanguage } from './contextualLanguage';

/** Register the expression actually being viewed, never a translation from another recipient. */
export function useTranslationContext(
  context: Parameters<typeof deriveContextualLanguage>[0],
  eventId?: string,
) {
  const { registerContextualLanguage, registerTranslationTarget, openTranslationInfo } = useOS();
  const { appId, recipientId, recipientName, viewMode } = context;
  useEffect(() => {
    registerContextualLanguage(appId, deriveContextualLanguage({ appId, recipientId, recipientName, viewMode }));
    registerTranslationTarget(appId, {
      eventId,
      canShowOriginal: Boolean(eventId),
      onShowOriginal: eventId ? () => openTranslationInfo(eventId, { showOriginal: true }) : undefined,
    });
  }, [appId, recipientId, recipientName, viewMode, eventId, registerContextualLanguage, registerTranslationTarget, openTranslationInfo]);
}
