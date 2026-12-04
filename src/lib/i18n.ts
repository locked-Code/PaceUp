/**
 * Small, explicit localization layer. English is the source language; French
 * covers navigation, shell actions and the most-used workspace controls.
 * Pages that are not translated yet fall back to English rather than showing
 * raw keys.
 */

export const LOCALE_COOKIE = "paceup_locale";
export type Locale = "en" | "fr";

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === "fr" ? "fr" : "en";
}

const EN = {
  "nav.console": "Console",
  "nav.tasks": "My tasks",
  "nav.todos": "My to-dos",
  "nav.projects": "Projects",
  "nav.calendar": "Calendar",
  "nav.messages": "Messages",
  "nav.storage": "Files & storage",
  "nav.ai": "AI assistant",
  "nav.questionnaires": "Questionnaires",
  "nav.portfolio": "Portfolio",
  "nav.billing": "Billing",
  "nav.logs": "Activity log",
  "nav.notifications": "Notifications",
  "nav.feedback": "Feedback & surveys",
  "nav.settings": "Settings",
  "nav.organization": "Org console",
  "nav.institution": "Institution",
  "nav.supervision": "Supervision",
  "nav.account": "Account",
  "nav.admin": "Dashboard",
  "shell.search": "Search",
  "shell.language": "Language",
  "shell.collapse": "Collapse sidebar",
  "shell.expand": "Expand sidebar",
  "shell.logout": "Sign out",
  "shell.profile": "Profile & settings",
  "shell.trial": "trial days left",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.delete": "Delete",
  "common.close": "Close",
  "common.loading": "Loading…",
} as const;

const FR: Record<keyof typeof EN, string> = {
  "nav.console": "Tableau de bord",
  "nav.tasks": "Mes tâches",
  "nav.todos": "Mes listes",
  "nav.projects": "Projets",
  "nav.calendar": "Calendrier",
  "nav.messages": "Messages",
  "nav.storage": "Fichiers et stockage",
  "nav.ai": "Assistant IA",
  "nav.questionnaires": "Questionnaires",
  "nav.portfolio": "Portfolio",
  "nav.billing": "Facturation",
  "nav.logs": "Journal d’activité",
  "nav.notifications": "Notifications",
  "nav.feedback": "Avis et enquêtes",
  "nav.settings": "Paramètres",
  "nav.organization": "Console organisation",
  "nav.institution": "Établissement",
  "nav.supervision": "Encadrement",
  "nav.account": "Compte",
  "nav.admin": "Administration",
  "shell.search": "Rechercher",
  "shell.language": "Langue",
  "shell.collapse": "Réduire le menu",
  "shell.expand": "Déployer le menu",
  "shell.logout": "Se déconnecter",
  "shell.profile": "Profil et paramètres",
  "shell.trial": "jours d’essai restants",
  "common.save": "Enregistrer",
  "common.cancel": "Annuler",
  "common.delete": "Supprimer",
  "common.close": "Fermer",
  "common.loading": "Chargement…",
};

export type MessageKey = keyof typeof EN;

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { en: EN, fr: FR };

export function translate(locale: Locale, key: MessageKey): string {
  return DICTIONARIES[locale][key] ?? EN[key];
}

/** Maps a nav href to its message key. */
export function navKey(href: string): MessageKey | null {
  const map: Record<string, MessageKey> = {
    "/app": "nav.console",
    "/app/tasks": "nav.tasks",
    "/app/todos": "nav.todos",
    "/app/projects": "nav.projects",
    "/app/calendar": "nav.calendar",
    "/app/messages": "nav.messages",
    "/app/storage": "nav.storage",
    "/app/ai": "nav.ai",
    "/app/questionnaires": "nav.questionnaires",
    "/app/portfolio": "nav.portfolio",
    "/app/billing": "nav.billing",
    "/app/logs": "nav.logs",
    "/app/notifications": "nav.notifications",
    "/app/feedback": "nav.feedback",
    "/app/settings": "nav.settings",
    "/app/organization": "nav.organization",
    "/app/institution": "nav.institution",
    "/app/supervision": "nav.supervision",
    "/app/admin": "nav.admin",
  };
  return map[href] ?? null;
}
