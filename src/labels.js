// Every X interface text the extension relies on, in English and Spanish.
// If X renames a button, or to support another language, edit only this file.
(() => {
  const HANDLE = '@([A-Za-z0-9_]+)';

  const FOLLOW = new RegExp(`^(?:Follow|Follow back|Seguir a|Seguir también a) ${HANDLE}$`, 'i');
  const FOLLOWING = new RegExp(`^(?:Following|Unfollow|Siguiendo a|Dejar de seguir a) ${HANDLE}$`, 'i');
  const MORE = /^(?:More|More options|Más opciones)$/i;
  // Needs a verb as well as "list", so that "View Lists" / "Ver listas" does not match.
  const ADD_TO_LIST = /^(?:Add|Agregar|Añadir)\b.*\b(?:Lists?|Listas?)\b/i;

  // Text of the extension's own notice.
  const NOTICE = {
    en: { followed: (h) => `You followed @${h}`, add: 'Add to list', close: 'Close' },
    es: { followed: (h) => `Ahora sigues a @${h}`, add: 'Añadir a lista', close: 'Cerrar' },
  };

  const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
  const handleFrom = (regex, text) => clean(text).match(regex)?.[1].toLowerCase() ?? null;

  globalThis.XFL_LABELS = {
    followHandle: (text) => handleFrom(FOLLOW, text),
    followingHandle: (text) => handleFrom(FOLLOWING, text),
    isMore: (text) => MORE.test(clean(text)),
    isAddToList: (text) => ADD_TO_LIST.test(clean(text)),
    mentions: (text, handle) =>
      new RegExp(`@${handle}(?![A-Za-z0-9_])`, 'i').test(text || ''),
    notice: (lang) => (/^es\b/i.test(lang || '') ? NOTICE.es : NOTICE.en),
  };
})();
