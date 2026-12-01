import type { PageLanguagePack } from "./page-words";

/**
 * AN ASSISTANT PAGE IN GERMAN.
 *
 * MACHINE-DRAFTED, NOT YET REVIEWED BY A NATIVE SPEAKER (2026-12-01). Every
 * sentence here was written by an AI from the English, in plain words and
 * the polite "Sie", for guests who are not technical. Have a German speaker
 * read it before a German page is shown to real guests, and remove this
 * paragraph when they have.
 */
export const PAGE_PACK_DE: PageLanguagePack = {
  code: "de",
  page: {
    skipToChat: "Zum Chat springen",
    newConversation: "Neues Gespräch",
    newConversationTitle: "Ein neues Gespräch beginnen?",
    newConversationBody: "Dieses Gespräch wird von diesem Gerät gelöscht.",
    newConversationYes: "Neu beginnen",
    newConversationNo: "Behalten",
    language: "Sprache",
    switchToLight: "Zum hellen Modus wechseln",
    switchToDark: "Zum dunklen Modus wechseln",
    oneMoment: "Einen Moment …",
    leaveRequest: "Anfrage senden: {form}",
    contactTitle: "Kontakt",
    contactCall: "Anrufen",
    contactWhatsapp: "WhatsApp",
    contactEmail: "E-Mail",
    contactWebsite: "Website",
    contactMap: "Route",
    privacy: "Datenschutzhinweis",
    poweredBy: "Bereitgestellt von {brand}",
    closedTitle: "Der Assistent antwortet gerade nicht.",
    closedBody: "Sie erreichen {name} weiterhin direkt:",
    offline:
      "Keine Verbindung. Ihre Nachricht bleibt hier; Sie können sie senden, sobald Sie wieder online sind.",
    busyContact: "Gerade ist viel los. Sie erreichen uns direkt:",
    passFailed:
      "Wir konnten Ihre Verbindung nicht prüfen. Laden Sie die Seite neu und versuchen Sie es noch einmal.",
    reload: "Seite neu laden",
    demo: "Dies ist eine Demo; es wird nichts gebucht.",
  },
  window: {
    siteUnavailable: "Der Assistent ist auf dieser Website gerade nicht verfügbar.",
    unnamedAssistant: "Assistent",
    previewNoWriting: "In der Vorschau können Sie nicht schreiben.",
    savedNotice:
      "Dieses Gespräch wird gespeichert und kann vom Unternehmen gelesen werden.",
    siteFormOptional: "(optional)",
    siteFormPrefilled: "Aus Ihrem Chat ausgefüllt; Sie können es ändern.",
    siteFormSend: "Senden",
    siteFormNotNow: "Jetzt nicht",
    siteFormPrivacy: "Datenschutzhinweis",
    siteFormRequired: "Bitte füllen Sie dieses Feld aus.",
    siteFormPhone: "Die Telefonnummer scheint unvollständig oder falsch zu sein.",
    siteFormEmail: "Die E-Mail-Adresse scheint falsch zu sein.",
    siteFormDateOrder: "Das Abreisedatum muss nach dem Anreisedatum liegen.",
    siteFormConsent: "Bitte setzen Sie das Häkchen bei der Einwilligung.",
    siteFormFailed:
      "Das Senden hat nicht geklappt. Ihre Angaben stehen noch im Formular; bitte versuchen Sie es noch einmal.",
    siteFormCheckIn: "Anreise",
    siteFormCheckOut: "Abreise",
    siteFormThanks:
      "Vielen Dank, Ihre Anfrage ist bei uns angekommen. Wir melden uns so bald wie möglich.",
    siteFormNumberRange: "Geben Sie eine Zahl ein: mindestens {min}, höchstens {max}.",
    siteFormNumberMin: "Geben Sie eine Zahl ein: mindestens {min}.",
    siteFormNumberMax: "Geben Sie eine Zahl ein: höchstens {max}.",
    siteFormClosed:
      "Dieses Formular kann nicht mehr gesendet werden. Sie können Ihre Anfrage hier schreiben.",
    clearChat: "Dieses Gespräch löschen",
    panelAria: "Chat mit {name}",
    conversation: "Gespräch",
    streamLostRecovering:
      "Die Verbindung wurde unterbrochen. Wenn die Antwort hier nicht erscheint, senden Sie Ihre Nachricht bitte noch einmal.",
    askAnything: "Ihre Frage an {name} …",
    messageAria: "Nachricht an {name}",
    send: "Senden",
    sending: "Wird gesendet …",
    statusThinking: "Denkt nach …",
    errorSnag: "{name} konnte gerade nicht antworten. Bitte versuchen Sie es noch einmal.",
    tryAgain: "Noch einmal versuchen",
    close: "Schließen",
    cancel: "Abbrechen",
    confirm: "Bestätigen",
    loading: "Wird geladen …",
    requiredFields: "Bitte füllen Sie zuerst die markierten Felder aus.",
    done: "Fertig ✓",
    prev: "Zurück",
    next: "Weiter",
    submit: "Absenden",
    otherOption: "+ Andere …",
    questionConfirm: "Senden",
    questionPlaceholder: "Ihre Antwort …",
    questionSendFailed:
      "Ihre Antwort konnte nicht gesendet werden. Warten Sie, bis die aktuelle Antwort fertig ist, und versuchen Sie es dann noch einmal.",
  },
};
