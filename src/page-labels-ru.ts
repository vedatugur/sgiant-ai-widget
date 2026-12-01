import type { PageLanguagePack } from "./page-words";

/**
 * AN ASSISTANT PAGE IN RUSSIAN.
 *
 * MACHINE-DRAFTED, NOT YET REVIEWED BY A NATIVE SPEAKER (2026-12-01). Every
 * sentence here was written by an AI from the English, in plain words and
 * the polite "вы", for guests who are not technical. The business's name is
 * never put where Russian would have to decline it: it stands in quotes, or
 * the sentence does without it. Have a Russian speaker read it before a
 * Russian page is shown to real guests, and remove this paragraph when they
 * have.
 */
export const PAGE_PACK_RU: PageLanguagePack = {
  code: "ru",
  page: {
    skipToChat: "Перейти к чату",
    newConversation: "Новый разговор",
    newConversationTitle: "Начать новый разговор?",
    newConversationBody: "Этот разговор будет удалён с этого устройства.",
    newConversationYes: "Начать новый",
    newConversationNo: "Оставить",
    language: "Язык",
    switchToLight: "Включить светлую тему",
    switchToDark: "Включить тёмную тему",
    oneMoment: "Секунду…",
    leaveRequest: "Оставить заявку: {form}",
    contactTitle: "Контакты",
    contactCall: "Позвонить",
    contactWhatsapp: "WhatsApp",
    contactEmail: "Эл. почта",
    contactWebsite: "Сайт",
    contactMap: "Как добраться",
    privacy: "Политика конфиденциальности",
    poweredBy: "Работает на {brand}",
    closedTitle: "Ассистент сейчас не отвечает.",
    closedBody: "Связаться с «{name}» можно напрямую:",
    offline:
      "Нет соединения. Сообщение останется здесь; отправьте его, когда связь появится.",
    busyContact: "Сейчас у нас много обращений. Свяжитесь с нами напрямую:",
    passFailed:
      "Не удалось проверить ваше соединение. Обновите страницу и попробуйте снова.",
    reload: "Обновить страницу",
    demo: "Это демоверсия; ничего не бронируется.",
  },
  window: {
    siteUnavailable: "Ассистент сейчас недоступен на этом сайте.",
    unnamedAssistant: "Ассистент",
    previewNoWriting: "В предпросмотре писать нельзя.",
    savedNotice: "Этот разговор сохраняется, и компания может его прочитать.",
    siteFormOptional: "(необязательно)",
    siteFormPrefilled: "Заполнено по вашему чату; можно изменить.",
    siteFormSend: "Отправить",
    siteFormNotNow: "Не сейчас",
    siteFormPrivacy: "Политика конфиденциальности",
    siteFormRequired: "Заполните это поле.",
    siteFormPhone: "Номер телефона выглядит неполным или неверным.",
    siteFormEmail: "Адрес электронной почты выглядит неверным.",
    siteFormDateOrder: "Дата выезда должна быть позже даты заезда.",
    siteFormConsent: "Чтобы продолжить, отметьте согласие.",
    siteFormFailed:
      "Не удалось отправить. Ваши данные остались в форме; попробуйте ещё раз.",
    siteFormCheckIn: "Заезд",
    siteFormCheckOut: "Выезд",
    siteFormThanks: "Спасибо, ваша заявка получена. Мы ответим как можно скорее.",
    siteFormNumberRange: "Введите число: не меньше {min} и не больше {max}.",
    siteFormNumberMin: "Введите число: не меньше {min}.",
    siteFormNumberMax: "Введите число: не больше {max}.",
    siteFormClosed:
      "Эту форму больше нельзя отправить. Напишите ваш запрос здесь.",
    clearChat: "Очистить этот разговор",
    panelAria: "Чат: {name}",
    conversation: "Разговор",
    streamLostRecovering:
      "Связь прервалась. Если ответ здесь не появится, отправьте сообщение ещё раз.",
    askAnything: "Напишите ваш вопрос…",
    messageAria: "Сообщение для «{name}»",
    send: "Отправить",
    sending: "Отправка…",
    statusThinking: "Думает…",
    errorSnag: "Не удалось получить ответ. Попробуйте ещё раз.",
    tryAgain: "Повторить",
    close: "Закрыть",
    cancel: "Отмена",
    confirm: "Подтвердить",
    loading: "Загрузка…",
    requiredFields: "Сначала заполните отмеченные поля.",
    done: "Готово ✓",
    prev: "Назад",
    next: "Далее",
    submit: "Отправить",
    otherOption: "+ Другое…",
    questionConfirm: "Отправить",
    questionPlaceholder: "Ваш ответ…",
    questionSendFailed:
      "Не удалось отправить ответ. Дождитесь окончания текущего ответа и попробуйте снова.",
  },
};
