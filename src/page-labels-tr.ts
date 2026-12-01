import { WIDGET_LABELS_TR } from "./labels-tr";
import { visitorWords, type PageLanguagePack } from "./page-words";

/**
 * AN ASSISTANT PAGE IN TURKISH. The window's words are the window's own
 * Turkish (`WIDGET_LABELS_TR`, approved by the owner), so the two never
 * differ. The page's words follow the design's (#725, section 3).
 */
export const PAGE_PACK_TR: PageLanguagePack = {
  code: "tr",
  page: {
    skipToChat: "Sohbete geç",
    newConversation: "Yeni sohbet",
    newConversationTitle: "Yeni bir sohbet başlatılsın mı?",
    newConversationBody: "Bu sohbet bu cihazdan silinecek.",
    newConversationYes: "Yeni sohbet başlat",
    newConversationNo: "Vazgeç",
    language: "Dil",
    switchToLight: "Açık renge geç",
    switchToDark: "Koyu renge geç",
    oneMoment: "Bir saniye…",
    leaveRequest: "Talep bırak: {form}",
    contactTitle: "İletişim",
    contactCall: "Ara",
    contactWhatsapp: "WhatsApp",
    contactEmail: "E-posta",
    contactWebsite: "Web sitesi",
    contactMap: "Yol tarifi",
    privacy: "Gizlilik metni",
    poweredBy: "{brand} ile çalışır",
    closedTitle: "Asistan şu anda yanıt vermiyor.",
    closedBody: "{name} ile doğrudan iletişime geçebilirsiniz:",
    offline:
      "Bağlantı yok. Mesajınız burada kalır; bağlantı gelince gönderebilirsiniz.",
    busyContact: "Şu an yoğunuz; bize doğrudan ulaşabilirsiniz:",
    passFailed:
      "Bağlantınızı doğrulayamadık. Sayfayı yenileyip tekrar deneyin.",
    reload: "Sayfayı yenile",
    demo: "Bu bir demo; hiçbir rezervasyon yapılmaz.",
  },
  window: visitorWords(WIDGET_LABELS_TR),
};
