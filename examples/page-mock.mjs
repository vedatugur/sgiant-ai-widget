/**
 * A STAND-IN FOR THE PLATFORM'S PUBLIC ROUTES, for the assistant page example
 * (examples/page.html) and the screenshots of it.
 *
 * One function, `createPageMock`, answers a `Request` the way the api would:
 * the page read (the contract's fixtures, and the same page in English,
 * Russian and Chinese), the visitor pass (a real challenge, checked for real),
 * the chat (streamed, a canned answer, a form when asked for a room, a busy
 * refusal when asked to be busy), the business's forms, and since 3.6.0 the
 * hotel's availability: a card for a question with dates in it (available,
 * mixed, a price that arrives later, a check that cannot answer), the
 * page's own check, and a booking request that may be turned down (409),
 * refused as already sent (409 ALREADY_SENT, the same request twice) or
 * taken. Since 3.6.5 a reply has the real server's shape (`serverReply`). The same function
 * runs in the browser as a stand-in for `fetch` (GitHub Pages, no server) and
 * behind scripts/page-mock-server.mjs (a real server, real streaming).
 *
 * Everything in it is invented: the hotel, its phone, its texts.
 */

const FORM_STAY = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const FORM_TRANSFER = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";
/** A callback request (3.11.0): a name, and an e-mail or a phone, at least one. */
export const FORM_CONTACT = "5c2e8a41-6d3b-4f9e-a7c0-3b1d9e5f7a62";
/** 3.29.0: the lodging preset's "send to reception" form (sgiant-platform
 *  site-presets.ts RECEPTION_PRESET_FORM). */
export const FORM_RECEPTION = "7e3b1c90-4a2d-4f81-9b6e-2d5c8a1f0e93";
const RECEPTION_FORM = {
  tr: { name: "Resepsiyona ilet", fullName: "Adınız soyadınız", phone: "Telefon veya WhatsApp (ülke koduyla)", email: "E-posta", language: "Size hangi dilde dönelim?", dates: "Konaklama tarihleri (biliniyorsa)", guests: "Kişiler (yetişkin, çocuk ve yaşları)", summary: "Talebinizin özeti", summaryHelp: "Sohbetten hazırlandı; göndermeden önce okuyup düzeltebilirsiniz.", urgent: "Acil / bugün giriş yapacağım", thanks: "Teşekkürler! Talebiniz resepsiyona iletildi; paylaştığınız iletişim bilgisi üzerinden size dönülecek." },
  en: { name: "Send to reception", fullName: "Your name", phone: "Phone or WhatsApp (with country code)", email: "Email", language: "Which language should we answer in?", dates: "Stay dates (if known)", guests: "Guests (adults, children and their ages)", summary: "Summary of your request", summaryHelp: "Prepared from the chat; read and change it before sending.", urgent: "Urgent / arriving today", thanks: "Thank you! Your request was sent to reception; they will get back to you through the contact you gave." },
};
const CONTACT_FORM = {
  tr: { name: "Geri arama talebi", fullName: "Adınız" },
  en: { name: "Callback request", fullName: "Your name" },
  de: { name: "Rückrufbitte", fullName: "Ihr Name" },
  ru: { name: "Заявка на обратный звонок", fullName: "Ваше имя" },
  zh: { name: "回电请求", fullName: "您的姓名" },
  fr: { name: "Demande de rappel", fullName: "Votre nom" },
};

/** The page's texts in the languages the fixtures do not carry. */
const PAGE_TEXT = {
  en: {
    title: "Örnek Koy Otel (Demo) — Assistant",
    description:
      "Ask Örnek Koy Otel's assistant about rooms, prices and getting here. This hotel is an example; it is not real.",
    greeting:
      "Hello! Welcome to Örnek Koy Otel. Write to us about rooms, getting here or a booking request.",
    suggestions: [
      "What rooms do you have?",
      "How do I get here from the airport?",
      "Is breakfast included?",
      "Do you accept pets?",
    ],
    forms: ["Booking request", "Transfer request"],
    coverAlt: "A white stone hotel above a bay, olive trees in front",
    address: "Örnek Koy, Örnek İlçe, Türkiye",
  },
  ru: {
    title: "Örnek Koy Otel (демо) — ассистент",
    description:
      "Спросите ассистента Örnek Koy Otel о номерах, ценах и о том, как добраться. Этот отель — пример, он не настоящий.",
    greeting:
      "Здравствуйте! Добро пожаловать в Örnek Koy Otel. Напишите нам о номерах, дороге или заявке на бронирование.",
    suggestions: [
      "Какие у вас есть номера?",
      "Как добраться из аэропорта?",
      "Завтрак включён?",
      "Можно ли с домашними животными?",
    ],
    forms: ["Заявка на бронирование", "Заявка на трансфер"],
    coverAlt: "Белый каменный отель над бухтой, перед ним оливковые деревья",
    address: "Örnek Koy, Örnek İlçe, Турция",
  },
  zh: {
    title: "Örnek Koy Otel（演示）— 助手",
    description:
      "向 Örnek Koy Otel 的助手咨询房间、价格和交通。这家酒店只是示例，并不真实存在。",
    greeting: "您好！欢迎来到 Örnek Koy Otel。关于房间、交通或预订请求，都可以写信给我们。",
    suggestions: ["你们有哪些房型？", "从机场怎么过来？", "含早餐吗？", "可以带宠物吗？"],
    forms: ["预订请求", "接送请求"],
    coverAlt: "海湾上方的一座白色石头酒店，前面是橄榄树",
    address: "Örnek Koy, Örnek İlçe, 土耳其",
  },
  // French (3.11.0).
  fr: {
    title: "Örnek Koy Otel (démo) — Assistant",
    description:
      "Posez vos questions à l’assistant de l’Örnek Koy Otel sur les chambres, les prix et l’accès. Cet hôtel est un exemple ; il n’existe pas.",
    greeting:
      "Bonjour ! Bienvenue à l’Örnek Koy Otel. Écrivez-nous au sujet des chambres, de l’accès ou d’une demande de réservation.",
    suggestions: [
      "Quelles chambres proposez-vous ?",
      "Comment venir depuis l’aéroport ?",
      "Le petit-déjeuner est-il inclus ?",
      "Acceptez-vous les animaux ?",
      // Six (3.11.0): the page draws up to six.
      "À quelle heure peut-on arriver et partir ?",
      "Y a-t-il un parking gratuit à l’hôtel ?",
    ],
    forms: ["Demande de réservation", "Demande de transfert"],
    coverAlt: "Un hôtel en pierre blanche au-dessus d’une baie, des oliviers devant",
    address: "Örnek Koy, Örnek İlçe, Turquie",
  },
};

const EXTRA_LANGUAGES = [
  { code: "ru", name: "Русский", dir: "ltr" },
  { code: "zh", name: "简体中文", dir: "ltr" },
  { code: "fr", name: "Français", dir: "ltr" },
];

/** What the assistant says, by page language. */
const REPLY = {
  tr: {
    plain:
      "Örnek Koy Otel'de üç tür oda var:\n\n- **Standart oda**: bahçe manzaralı, iki kişilik\n- **Deniz manzaralı oda**: balkonlu, iki kişilik\n- **Aile odası**: dört kişiye kadar\n\nKahvaltı her odada dahildir. Tarihlerinizi yazarsanız uygun odayı birlikte bakabiliriz.",
    form: "Talebinizi otele iletebilirim. Aşağıdaki formu doldurun; otel size en kısa sürede dönecek.",
    busy: "Şu anda çok yoğunuz, biraz sonra tekrar deneyin.",
    daily: "Bugün burada sorabileceğiniz soruların sınırına ulaştınız. Yarın yeniden yazabilir ya da bizimle doğrudan iletişime geçebilirsiniz.",
    pass: "Bağlantınızı doğrulayamadık. Sayfayı yenileyip tekrar deneyin.",
    items: "Otelimizde sunduklarımızdan bazıları:",
    oneItem: "İşte ayrıntıları:",
  },
  en: {
    plain:
      "Örnek Koy Otel has three kinds of rooms:\n\n- **Standard room**: garden view, for two\n- **Sea-view room**: with a balcony, for two\n- **Family room**: up to four people\n\nBreakfast is included in every room. Tell me your dates and we can look for the right room together.",
    form: "I can pass your request to the hotel. Fill in the form below; the hotel will get back to you soon.",
    busy: "We are very busy right now. Please try again in a little while.",
    items: "Here are some of the things we offer:",
    oneItem: "Here are the details:",
    daily: "You have reached today's limit of questions here. You can write again tomorrow, or contact us directly.",
    pass: "We could not verify your connection. Reload the page and try again.",
  },
  de: {
    plain:
      "Das Örnek Koy Otel hat drei Zimmerarten:\n\n- **Standardzimmer**: Gartenblick, für zwei\n- **Zimmer mit Meerblick**: mit Balkon, für zwei\n- **Familienzimmer**: bis zu vier Personen\n\nDas Frühstück ist in jedem Zimmer inklusive. Nennen Sie mir Ihre Reisedaten, dann suchen wir gemeinsam das passende Zimmer.",
    form: "Ich kann Ihre Anfrage an das Hotel weitergeben. Füllen Sie das Formular unten aus; das Hotel meldet sich bald bei Ihnen.",
    busy: "Gerade ist sehr viel los. Bitte versuchen Sie es gleich noch einmal.",
    daily: "Sie haben das heutige Limit an Fragen hier erreicht. Sie können morgen wieder schreiben oder uns direkt kontaktieren.",
    pass: "Wir konnten Ihre Verbindung nicht prüfen. Laden Sie die Seite neu und versuchen Sie es noch einmal.",
  },
  ru: {
    plain:
      "В Örnek Koy Otel три типа номеров:\n\n- **Стандартный номер**: вид на сад, на двоих\n- **Номер с видом на море**: с балконом, на двоих\n- **Семейный номер**: до четырёх человек\n\nЗавтрак включён во все номера. Напишите даты поездки, и мы вместе подберём номер.",
    form: "Я могу передать вашу заявку в отель. Заполните форму ниже; отель скоро с вами свяжется.",
    busy: "Сейчас у нас очень много обращений. Попробуйте чуть позже.",
    daily: "Вы исчерпали лимит вопросов на сегодня. Напишите снова завтра или свяжитесь с нами напрямую.",
    pass: "Не удалось проверить ваше соединение. Обновите страницу и попробуйте снова.",
  },
  zh: {
    plain:
      "Örnek Koy Otel 有三种房型：\n\n- **标准间**：花园景观，可住两人\n- **海景房**：带阳台，可住两人\n- **家庭房**：最多可住四人\n\n所有房型都含早餐。告诉我您的日期，我们可以一起找到合适的房间。",
    form: "我可以把您的请求转给酒店。请填写下面的表单，酒店会尽快回复您。",
    busy: "我们现在非常忙，请稍后再试。",
    daily: "您今天在这里的提问次数已用完。您可以明天再来，或直接与我们联系。",
    pass: "我们无法验证您的连接。请刷新页面后重试。",
  },
  fr: {
    plain:
      "L’Örnek Koy Otel propose trois types de chambres :\n\n- **Chambre standard** : vue sur le jardin, pour deux\n- **Chambre vue mer** : avec balcon, pour deux\n- **Chambre familiale** : jusqu’à quatre personnes\n\nLe petit-déjeuner est inclus dans toutes les chambres. Donnez-moi vos dates et nous chercherons ensemble la bonne chambre.",
    form: "Je peux transmettre votre demande à l’hôtel. Remplissez le formulaire ci-dessous ; l’hôtel vous répondra rapidement.",
    busy: "Nous sommes très sollicités en ce moment. Veuillez réessayer dans un instant.",
    daily: "Vous avez atteint la limite de questions pour aujourd’hui. Vous pourrez écrire de nouveau demain, ou nous contacter directement.",
    // The server's own sentence (visitor_pass_required), word for word.
    pass: "Nous n’avons pas pu vérifier votre connexion. Rechargez la page et réessayez.",
  },
};

const LONG =
  "Here is everything about getting to Örnek Koy Otel.\n\n**From the airport.** The nearest airport is about 45 minutes away by car. We can book a transfer for you; the driver waits at arrivals with a sign carrying your name.\n\n**By bus.** Coaches leave the city's main station every hour. Get off at Örnek Koy; the hotel is a ten-minute walk downhill, and we can pick up your luggage.\n\n**By car.** Follow the coast road south and take the second exit after the harbour. Parking at the hotel is free.\n\n**Check-in** is from 14:00 and check-out until 11:00. If you arrive early, leave your bags at reception and have breakfast on the terrace.";

/**
 * THE BOOKING REQUEST, as the platform's preset makes it (core/api
 * lib/site-forms.ts `bookingRequestPreset`): its words in each language, the
 * hotel's rooms with their ids, and its own consent sentence. Options carry
 * their Turkish values (the business's language).
 */
const BOOKING = {
  tr: { name: "Rezervasyon talebi", thanks: "Teşekkürler! Müsaitliği ve fiyatı kontrol edip size döneceğiz.", stay: "Giriş – çıkış", adults: "Yetişkin", children: "Çocuk", children_ages: "Çocukların yaşları", room_type: "Oda tipi", any: "Fark etmez", first_name: "Ad", last_name: "Soyad", email: "E-posta", phone: "Telefon", country: "Ülke", notes: "Notunuz", rooms: ["Standart oda", "Deniz manzaralı oda", "Aile odası", "Bahçe süiti"], consent: "Bilgilerimin Örnek Koy Otel tarafından bu talebe dönmek ve rezervasyon sisteminde benim adıma rezervasyon kaydetmek için kullanılmasını kabul ediyorum." },
  en: { name: "Booking request", thanks: "Thank you! We will check availability and price and get back to you.", stay: "Check-in – check-out", adults: "Adults", children: "Children", children_ages: "Children's ages", room_type: "Room type", any: "No preference", first_name: "First name", last_name: "Last name", email: "Email", phone: "Phone", country: "Country", notes: "Your note", rooms: ["Standard room", "Sea-view room", "Family room", "Garden suite"], consent: "I agree that Örnek Koy Otel may use my details to reply to this request and to record a reservation for me in its reservation system." },
  de: { name: "Buchungsanfrage", thanks: "Vielen Dank! Wir prüfen Verfügbarkeit und Preis und melden uns bei Ihnen.", stay: "Anreise – Abreise", adults: "Erwachsene", children: "Kinder", children_ages: "Alter der Kinder", room_type: "Zimmertyp", any: "Egal", first_name: "Vorname", last_name: "Nachname", email: "E-Mail", phone: "Telefon", country: "Land", notes: "Ihre Nachricht", rooms: ["Standardzimmer", "Zimmer mit Meerblick", "Familienzimmer", "Gartensuite"], consent: "Ich bin einverstanden, dass Örnek Koy Otel meine Angaben verwendet, um auf diese Anfrage zu antworten und in seinem Reservierungssystem eine Reservierung für mich anzulegen." },
  ru: { name: "Запрос на бронирование", thanks: "Спасибо! Мы проверим наличие мест и цену и свяжемся с вами.", stay: "Заезд – выезд", adults: "Взрослые", children: "Дети", children_ages: "Возраст детей", room_type: "Тип номера", any: "Не важно", first_name: "Имя", last_name: "Фамилия", email: "Эл. почта", phone: "Телефон", country: "Страна", notes: "Ваше сообщение", rooms: ["Стандартный номер", "Номер с видом на море", "Семейный номер", "Садовый люкс"], consent: "Я согласен(на), что Örnek Koy Otel может использовать мои данные, чтобы ответить на этот запрос и оформить для меня бронь в своей системе бронирования." },
  zh: { name: "预订请求", thanks: "谢谢！我们会查看空房和价格并与您联系。", stay: "入住 – 退房", adults: "成人", children: "儿童", children_ages: "儿童年龄", room_type: "房型", any: "无偏好", first_name: "名", last_name: "姓", email: "电子邮箱", phone: "电话", country: "国家", notes: "备注", rooms: ["标准间", "海景房", "家庭房", "花园套房"], consent: "我同意 Örnek Koy Otel 使用我的信息回复此请求，并在其预订系统中为我登记预订。" },
  fr: { name: "Demande de réservation", thanks: "Merci ! Nous vérifions la disponibilité et le prix, puis nous reviendrons vers vous.", stay: "Arrivée – départ", adults: "Adultes", children: "Enfants", children_ages: "Âge des enfants", room_type: "Type de chambre", any: "Pas de préférence", first_name: "Prénom", last_name: "Nom", email: "E-mail", phone: "Téléphone", country: "Pays", notes: "Votre message", rooms: ["Chambre standard", "Chambre vue mer", "Chambre familiale", "Suite jardin"], consent: "J’accepte que l’Örnek Koy Otel utilise mes informations pour répondre à cette demande et enregistrer une réservation à mon nom dans son système de réservation." },
};

/** The hotel's room types: ids, the price a night, how many guests. */
const ROOMS = [
  { id: "3f2a9c1e-0b7d-4e55-9a61-7d2c8e4b1a01", night: { TRY: 3250, EUR: 95 }, max: 2 },
  { id: "3f2a9c1e-0b7d-4e55-9a61-7d2c8e4b1a02", night: { TRY: 4400, EUR: 128.5 }, max: 3 },
  { id: "3f2a9c1e-0b7d-4e55-9a61-7d2c8e4b1a03", night: { TRY: 5600, EUR: 162 }, max: 4 },
  { id: "3f2a9c1e-0b7d-4e55-9a61-7d2c8e4b1a04", night: { TRY: 7900, EUR: 229 }, max: 4 },
];

/**
 * WHAT THE DEMO HOTEL OFFERS (3.8.0), beyond the fixture's two: a family
 * room and a boat trip, so the strip is a row that scrolls. Their photos,
 * like the fixture's, are drawn by `itemPicture` (no photograph of any
 * real place).
 */
const EXTRA_ITEMS = [
  {
    id: "7e1b3d5f-2a4c-4e6a-8b0d-1f3e5a7c9b21",
    name: "Aile Odası",
    summary: { tr: "Dört kişiye kadar, iki ayrı yatak alanıyla.", en: "Up to four people, with two separate sleeping areas.", de: "Bis zu vier Personen, mit zwei getrennten Schlafbereichen." },
    price: { tr: "Gecelik 162 EUR'dan", en: "From 162 EUR a night", de: "Ab 162 EUR pro Nacht" },
    facts: { tr: [["Kişi", "En çok 4"], ["Alan", "36 m²"], ["Yatak", "1 çift, 2 tek"], ["Manzara", "Bahçe"]], en: [["Guests", "Up to 4"], ["Size", "36 m²"], ["Beds", "1 double, 2 single"], ["View", "Garden"]], de: [["Personen", "Bis zu 4"], ["Größe", "36 m²"], ["Betten", "1 Doppel, 2 Einzel"], ["Aussicht", "Garten"]] },
    photos: ["d1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6", "e2f3a4b5-c6d7-4e8f-90a1-b2c3d4e5f6a7", "f3a4b5c6-d7e8-4f90-a1b2-c3d4e5f6a7b8"],
    alt: { tr: "Geniş bir aile odası", en: "A large family room", de: "Ein großes Familienzimmer" },
    action: { kind: "availability" },
  },
  {
    id: "8f2c4e6a-3b5d-4f7b-9c1e-2a4c6e8a0c32",
    name: "Koy turu",
    summary: { tr: "Sabah kalkan teknemizle koylarda yarım gün. Öğle yemeği dahil.", en: "A half day around the bays on our morning boat. Lunch included.", de: "Ein halber Tag in den Buchten mit unserem Morgenboot. Mittagessen inklusive." },
    price: { tr: "Kişi başı 40 EUR", en: "40 EUR per person", de: "40 EUR pro Person" },
    facts: { tr: [["Süre", "4 saat"]], en: [["Length", "4 hours"]], de: [["Dauer", "4 Stunden"]] },
    photos: ["a4b5c6d7-e8f9-4a0b-b1c2-d3e4f5a6b7c8"],
    alt: { tr: "Koyda demirli bir tekne", en: "A boat at anchor in a bay", de: "Ein Boot vor Anker in einer Bucht" },
    action: { kind: "request", formId: FORM_TRANSFER },
  },
];

/**
 * An item's photo, drawn (3.8.0): a solid ground and a few soft shapes in a
 * colour of its own, the photo's id and width written in a corner. SVG,
 * served where the platform serves its webp.
 */
export function itemPicture(p, w) {
  let h = 0;
  for (const ch of String(p)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const width = Number(w) || 640;
  const height = Math.round((width * 3) / 4);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 400 300">` +
    `<rect width="400" height="300" fill="hsl(${hue} 45% 62%)"/>` +
    `<circle cx="${80 + (h % 200)}" cy="90" r="46" fill="hsl(${(hue + 40) % 360} 70% 82%)"/>` +
    `<path d="M0 230 Q 100 ${170 + (h % 40)} 200 220 T 400 210 V300 H0z" fill="hsl(${(hue + 180) % 360} 35% 40%)"/>` +
    `<text x="12" y="288" font-family="system-ui,sans-serif" font-size="14" fill="#fff">${String(p).slice(0, 8)} · ${width}w</text></svg>`
  );
}

/** The general consent (the transfer form's), by language. */
const CONSENT = {
  tr: "Bilgilerimin Örnek Koy Otel tarafından bu talebe dönmek için kullanılmasını kabul ediyorum.",
  en: "I agree that Örnek Koy Otel uses my details to answer this request.",
  de: "Ich bin damit einverstanden, dass das Örnek Koy Otel meine Angaben verwendet, um diese Anfrage zu beantworten.",
  ru: "Я согласен(на), что Örnek Koy Otel использует мои данные, чтобы ответить на эту заявку.",
  zh: "我同意 Örnek Koy Otel 使用我的信息来回复此请求。",
  fr: "J’accepte que l’Örnek Koy Otel utilise mes informations pour répondre à cette demande.",
};

/** The submit's refusals, in the platform's own words (core/api
 *  lib/availability.ts SUBMIT_REFUSALS). */
const REFUSALS = {
  AVAILABILITY_NOT_SHOWN: { en: "Check availability for these dates first.", tr: "Önce bu tarihler için müsaitliğe bakın.", de: "Prüfen Sie zuerst die Verfügbarkeit für diese Daten.", ru: "Сначала проверьте наличие мест на эти даты.", zh: "请先查询这些日期的空房情况。", fr: "Vérifiez d’abord les disponibilités pour ces dates." },
  NOT_AVAILABLE_FOR_DATES: { en: "There are no rooms of this type for these dates. Try other dates or room types.", tr: "Bu tarihlerde bu tipte oda yok. Başka tarih ya da oda tipi deneyin.", de: "Für diese Daten gibt es keine Zimmer dieser Art. Versuchen Sie andere Daten oder Zimmertypen.", ru: "На эти даты нет номеров этого типа. Попробуйте другие даты или другой тип номера.", zh: "这些日期没有此类房间。请尝试其他日期或房型。", fr: "Il n’y a pas de chambre de ce type pour ces dates. Essayez d’autres dates ou un autre type de chambre." },
  NO_LONGER_AVAILABLE: { en: "Since you checked, these dates are no longer available. Try other dates.", tr: "Baktığınızdan bu yana bu tarihler doldu. Başka tarih deneyin.", de: "Seit Ihrer Abfrage sind diese Daten nicht mehr verfügbar. Versuchen Sie andere Daten.", ru: "С момента вашей проверки эти даты стали недоступны. Попробуйте другие даты.", zh: "自您查询以来，这些日期已无空房。请尝试其他日期。", fr: "Depuis votre recherche, ces dates ne sont plus disponibles. Essayez d’autres dates." },
};

/**
 * A CANNED CONVERSATION FOR THE AVAILABILITY CARD: one question per kind of
 * card, in each language. `?avail` on the example puts them in the opening
 * questions. A question with a date in it and one of the kind's words gets
 * the same card when typed.
 */
export const CANNED = {
  tr: { available: "12–16 Haziran için 2 yetişkin ve 6 yaşında bir çocuk için oda var mı?", mixed: "12–16 Haziran'da aile odası müsait mi?", pending: "12–16 Haziran için fiyatlarla odalar?", cannot: "12–16 Haziran'a şimdi bakabilir misiniz?", full: "24–28 Temmuz'da yer var mı, dolu mu?" },
  en: { available: "Is there a room for 12–16 June, 2 adults and a child of 6?", mixed: "Is the family room free on 12–16 June?", pending: "Rooms with prices for 12–16 June?", cannot: "Can you check 12–16 June right now?", full: "Are you full on 24–28 July?" },
  de: { available: "Gibt es ein Zimmer vom 12. bis 16. Juni für 2 Erwachsene und ein Kind (6)?", mixed: "Ist das Familienzimmer vom 12. bis 16. Juni frei?", pending: "Zimmer mit Preisen für den 12. bis 16. Juni?", cannot: "Können Sie den 12. bis 16. Juni jetzt prüfen?", full: "Sind Sie vom 24. bis 28. Juli ausgebucht?" },
  ru: { available: "Есть ли номер на 12–16 июня для 2 взрослых и ребёнка 6 лет?", mixed: "Свободен ли семейный номер 12–16 июня?", pending: "Номера с ценами на 12–16 июня?", cannot: "Можете проверить 12–16 июня прямо сейчас?", full: "У вас всё занято на 24–28 июля?" },
  zh: { available: "6月12日至16日，2位成人和1位6岁儿童，有房吗？", mixed: "6月12日至16日家庭房有空吗？", pending: "6月12日至16日的房间和价格？", cannot: "现在能查一下6月12日至16日吗？", full: "7月24日至28日都订满了吗？" },
  fr: { available: "Avez-vous une chambre du 12 au 16 juin pour 2 adultes et un enfant de 6 ans ?", mixed: "La chambre familiale est-elle libre du 12 au 16 juin ?", pending: "Chambres avec prix pour le 12 au 16 juin ?", cannot: "Pouvez-vous vérifier le 12 au 16 juin maintenant ?", full: "Êtes-vous complet du 24 au 28 juillet ?" },
};

/**
 * Two checks in one turn (3.6.3): the server writes one card per check,
 * after the reply's words, in the order the checks were made.
 */
export const CANNED_TWO = {
  tr: "12–16 Haziran ve 24–28 Temmuz için iki tarihe de bakar mısınız?",
  en: "Can you check both 12–16 June and 24–28 July?",
  de: "Können Sie beide Zeiträume prüfen, 12.–16. Juni und 24.–28. Juli?",
  ru: "Проверьте обе даты: 12–16 июня и 24–28 июля?",
  zh: "能同时查一下6月12日至16日和7月24日至28日吗？",
  fr: "Pouvez-vous vérifier les deux, du 12 au 16 juin et du 24 au 28 juillet ?",
};
const LEAD_TWO = {
  tr: "İki tarihe de baktım: 12–16 Haziran'da yer var, 24–28 Temmuz'da boş oda yok.",
  en: "I checked both: there is room on 12–16 June, and nothing is free on 24–28 July.",
  de: "Ich habe beide Zeiträume geprüft: Vom 12. bis 16. Juni ist etwas frei, vom 24. bis 28. Juli nichts.",
  ru: "Я проверил обе даты: на 12–16 июня есть места, на 24–28 июля свободных номеров нет.",
  zh: "两个日期我都查了：6月12日至16日有空房，7月24日至28日没有空房。",
  fr: "J’ai vérifié les deux : il y a de la place du 12 au 16 juin, et rien n’est libre du 24 au 28 juillet.",
};

/** What the assistant says before each card. */
const LEAD = {
  tr: { available: "12–16 Haziran için baktım. Seçenekler aşağıda; fiyatlar tüm konaklamanın toplamıdır.", mixed: "12–16 Haziran için baktım. Aile odası bu tarihlerde uygun değil; diğerleri aşağıda.", pending: "12–16 Haziran için baktım; otelin fiyatları geliyor.", cannot: "Şu anda müsaitliğe bakamıyorum, ama talebinizi otele iletebilirsiniz.", full: "24–28 Temmuz için baktım: bu tarihlerde boş oda yok." },
  en: { available: "I checked 12–16 June. Here is what is free; prices are the total for the whole stay.", mixed: "I checked 12–16 June. The family room is not available for these dates; the others are below.", pending: "I checked 12–16 June; the hotel's prices are on their way.", cannot: "I can't check availability right now, but you can still send the hotel a request.", full: "I checked 24–28 July: no room is free on these dates." },
  de: { available: "Ich habe den 12. bis 16. Juni geprüft. Das ist frei; die Preise gelten für den ganzen Aufenthalt.", mixed: "Ich habe den 12. bis 16. Juni geprüft. Das Familienzimmer ist an diesen Daten nicht verfügbar; die anderen sehen Sie unten.", pending: "Ich habe den 12. bis 16. Juni geprüft; die Preise des Hotels kommen gleich.", cannot: "Ich kann die Verfügbarkeit gerade nicht prüfen, aber Sie können dem Hotel eine Anfrage senden.", full: "Ich habe den 24. bis 28. Juli geprüft: An diesen Daten ist kein Zimmer frei." },
  ru: { available: "Я проверил 12–16 июня. Вот что свободно; цены указаны за всё проживание.", mixed: "Я проверил 12–16 июня. Семейного номера на эти даты нет; остальные ниже.", pending: "Я проверил 12–16 июня; цены отеля сейчас подойдут.", cannot: "Сейчас я не могу проверить наличие мест, но вы можете отправить отелю запрос.", full: "Я проверил 24–28 июля: на эти даты свободных номеров нет." },
  zh: { available: "我查询了6月12日至16日。以下是有空的房间，价格为整个住宿的总价。", mixed: "我查询了6月12日至16日。家庭房这些日期无房，其他房型见下方。", pending: "我查询了6月12日至16日，酒店的价格马上就到。", cannot: "目前无法查询空房，但您仍可以向酒店发送请求。", full: "我查询了7月24日至28日：这些日期没有空房。" },
  fr: { available: "J’ai vérifié du 12 au 16 juin. Voici ce qui est libre ; les prix sont le total pour tout le séjour.", mixed: "J’ai vérifié du 12 au 16 juin. La chambre familiale n’est pas disponible à ces dates ; les autres sont ci-dessous.", pending: "J’ai vérifié du 12 au 16 juin ; les prix de l’hôtel arrivent.", cannot: "Je ne peux pas vérifier les disponibilités pour le moment, mais vous pouvez quand même envoyer une demande à l’hôtel.", full: "J’ai vérifié du 24 au 28 juillet : aucune chambre n’est libre à ces dates." },
};

const KIND_WORDS = {
  full: /dolu|full|ausgebucht|занято|订满|complet/i,
  mixed: /aile|family|famil|семейн|家庭/i,
  pending: /fiyat|price|preis|цен|价格|prix/i,
  cannot: /şimdi|right now|jetzt|сейчас|现在|maintenant/i,
  available: /oda|room|zimmer|номер|房|müsait|available|frei|chambre|libre/i,
};

/**
 * 3.29.0, a lodging page's new answers: a check for several rooms (the
 * first card carries the party and the server's totals) and the "send to
 * reception" form, opened with the server's prefill. `?lodging` on the
 * example puts these among the opening questions.
 */
export const CANNED_LODGING = {
  tr: { party: "12–16 Haziran için 3 oda: ikisi 2 yetişkin, biri 2 yetişkin, 4 yaşında çocuk ve bebek", reception: "Erken giriş mümkün mü? Resepsiyona sorar mısınız?" },
  en: { party: "3 rooms for 12–16 June: two for 2 adults, one for 2 adults, a child of 4 and a baby", reception: "Is an early check-in possible? Can you ask reception?" },
};
const PARTY_WORDS = /\b[2-4] oda|\b[2-4] rooms|iki oda|üç oda|two rooms|three rooms|[2-4] zimmer|[2-4] номер|[2-4] ?间|[2-4] chambres/i;
const RECEPTION_WORDS = /resepsiyon|reception|rezeption|ресепшн|前台|réception/i;
/** The party the canned question asks for: two rooms alike, one other. */
const PARTY = [
  { adults: 2, childrenAges: [] },
  { adults: 2, childrenAges: [] },
  { adults: 2, childrenAges: [4, 0] },
];

/** The stay every canned question asks about. */
const STAY = { checkIn: "2027-06-12", checkOut: "2027-06-16", adults: 2, childrenAges: [6] };
/** The stay the "full" question asks about: nothing is free. */
const STAY_FULL = { checkIn: "2027-07-24", checkOut: "2027-07-28", adults: 2, childrenAges: [] };

/** A kept conversation's cards (`?kept` on the example): an old check
 *  the api still has, and one it no longer has. */
export const KEPT_CHECKS = { old: "6c1d0f3a-5e2b-4a7c-8d90-0a1b2c3d4e5f", gone: "6c1d0f3a-5e2b-4a7c-8d90-ffffffffffff" };

/**
 * WHAT THE REAL SERVER DOES WITH A MODEL'S REPLY (sgiant-platform
 * ai-public-chat, 3.6.5 of this mock): every directive the model wrote is
 * taken out of its words, wherever it stood; then the turn's cards, one per
 * check, in the order checked; then at most one `[[site-form]]`, the first
 * the model asked for, after the text. `words` is streamed as text; `tail`
 * is one `assistant_delta` ("" when there is nothing to add).
 *
 * Written with nothing from around it, so a test can run this very function
 * in a page (`String(serverReply)`).
 */
export function serverReply(modelText, cardIds = [], formWanted = undefined, offerings = []) {
  // The model's request for the card of what the business offers (3.8.0):
  // names, resolved by the server against the enabled items (letter case
  // and spacing aside), at most four, unknown names dropped.
  const wanted = [];
  const ask = /\[\[\s*show-offerings\s*:\s*(\{[\s\S]*?\})\s*\](?:\s*\])+/i.exec(String(modelText));
  if (ask) {
    try {
      const fold = (t) => String(t).normalize("NFKC").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
      for (const name of JSON.parse(ask[1]).names ?? []) {
        const item = offerings.find((o) => fold(o.name) === fold(name));
        if (item && !wanted.includes(item.id) && wanted.length < 4) wanted.push(item.id);
      }
    } catch {
      /* not a request the server would take */
    }
  }
  const directive = /\[\[\s*([a-z][a-z0-9-]*)\s*(?::\s*(\{[\s\S]*?\})\s*)?\](?:\s*\])+/gi;
  let form = formWanted ?? null;
  const words = String(modelText)
    .replace(directive, (_all, tag, json) => {
      if (form === null && String(tag).toLowerCase() === "site-form" && json) {
        try {
          form = JSON.parse(json);
        } catch {
          /* not a form the server would send */
        }
      }
      return "";
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/ {2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const parts = cardIds.map((id) => `[[availability:${JSON.stringify({ id })}]]`);
  // After the availability cards, before the form; none in a turn with cards.
  if (wanted.length && !cardIds.length) parts.push(`[[offering:${JSON.stringify({ ids: wanted })}]]`);
  if (form) parts.push(`[[site-form:${JSON.stringify(form)}]]`);
  return { words, tail: parts.length ? `\n\n${parts.join("\n\n")}` : "" };
}

/**
 * "E-MAIL OR PHONE: AT LEAST ONE" AS THE SERVER JUDGES IT (3.11.0): a form
 * with `contactRule: "email_or_phone"` whose e-mail and phone fields are all
 * blank is refused 400 FIELDS, each of them named: "emailOrPhone", or
 * "required" for one required by itself. Null when it passes (each field is
 * then judged as itself). Written with nothing from around it, as
 * `serverReply` is, so a test can run it in a page.
 */
export function emailOrPhoneRefusal(form, answers) {
  if (!form || form.contactRule !== "email_or_phone") return null;
  const fields = (form.fields || []).filter((f) => f.type === "email" || f.type === "phone");
  if (!fields.length) return null;
  const given = fields.some((f) => typeof (answers || {})[f.id] === "string" && answers[f.id].trim() !== "");
  if (given) return null;
  const problems = {};
  for (const f of fields) problems[f.id] = f.required ? "required" : "emailOrPhone";
  return { error: "Some fields are missing or wrong.", code: "FIELDS", problems };
}

/**
 * THE SAME BOOKING REQUEST TWICE IN ONE CONVERSATION IS REFUSED (the real
 * server, 3.6.4): 409 `ALREADY_SENT` with a sentence for the visitor in their
 * language. The same request is the same conversation, form, dates and
 * room; other dates or another room are a new request. `seen` is the
 * server's memory (an array, so a test can keep it in a tab). Returns the
 * refusal's body, or null when the request is new (and remembers it).
 * Written with nothing from around it, as `serverReply` is.
 */
export function alreadySent(seen, body) {
  const a = (body && body.answers) || {};
  const stay = a.stay || {};
  const key = JSON.stringify([body.threadId ?? null, body.formId, stay.from ?? null, stay.to ?? null, a["room-type"] ?? null, ...(body.party ? [[...body.party.rooms]] : [])]);
  if (!seen.includes(key)) {
    seen.push(key);
    return null;
  }
  const said = {
    tr: "Bu rezervasyon talebini zaten gönderdiniz. Size döneceğiz.",
    en: "You have already sent this booking request. We will get back to you.",
    de: "Sie haben diese Buchungsanfrage bereits gesendet. Wir melden uns bei Ihnen.",
    ru: "Вы уже отправили эту заявку на бронирование. Мы с вами свяжемся.",
    zh: "您已发送过此预订请求，我们会与您联系。",
    // The server's French, word for word (3.11.0).
    fr: "Vous avez déjà envoyé cette demande. Nous reviendrons vers vous.",
  };
  return { error: said.en, code: "ALREADY_SENT", message: said[body.language] ?? said.tr };
}

const b64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function leadingZeroBits(text) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  let z = 0;
  for (const b of h) {
    if (b === 0) {
      z += 8;
      continue;
    }
    z += Math.clz32(b) - 24;
    break;
  }
  return z;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "access-control-allow-origin": "*" },
  });

/**
 * @param {{ loadFixture: (name: string) => Promise<any>, assets: string, pageAddress: (lang: string) => string, bits?: number, wordMs?: number }} o
 *   `assets`: the address the pictures are served under (on the api's origin);
 *   `pageAddress`: the example page in a language, for the language menu.
 */
export function createPageMock(o) {
  const bits = o.bits ?? 18;
  const wordMs = o.wordMs ?? 28;
  const passes = new Set();
  /** The checks made, by id: their kind, stay, conversation and reads. */
  const checks = new Map();
  /** The language of the last turn: a check carries none of its own. */
  let lastLang = "tr";
  const used = new Set();
  /** The booking requests taken, for `alreadySent`. */
  const sent = [];
  /** What was sent, for a test or a curious reader. */
  const log = [];

  const image = (kind, w) =>
    kind === "cover"
      ? `${o.assets}/cover.svg${w ? `?w=${w}` : ""}`
      : kind === "logo-dark"
        ? `${o.assets}/logo-dark.svg`
        : kind === "symbol"
          ? `${o.assets}/symbol.svg`
          : `${o.assets}/logo-light.svg`;

  async function pageFor(lang, which) {
    if (which === "moved") return o.loadFixture("site-page.moved.json");
    const base =
      which === "off"
        ? await o.loadFixture("site-page.off.json")
        : lang === "de"
          ? await o.loadFixture("site-page.v1.de.json")
          : await o.loadFixture("site-page.v1.json");
    const p = structuredClone(base);
    p.languages = [...p.languages, ...EXTRA_LANGUAGES.map((l) => ({ ...l, address: `${p.address}/?lang=${l.code}` }))];
    const t = PAGE_TEXT[lang];
    if (t) {
      p.language = lang;
      p.title = t.title;
      p.description = t.description;
      if (p.state === "open") {
        p.greeting = t.greeting;
        p.suggestions = t.suggestions;
        p.forms = p.forms.map((f, i) => ({ ...f, name: t.forms[i] }));
        if (p.cover) p.cover.alt = t.coverAlt;
      }
      p.contact.address = t.address;
    }
    // The pictures, on this server instead of the fixture's api.example.
    if (p.logo) {
      p.logo.src = image("logo");
      p.logo.srcDark = image("logo-dark");
      p.logo.symbol = image("symbol");
    }
    if (p.cover) {
      p.cover.src = image("cover", 1280);
      p.cover.srcset = [640, 1280, 1920].map((w) => `${image("cover", w)} ${w}w`).join(", ");
      p.cover.og = image("cover", 1200);
    }
    // Telegram and WeChat (3.11.0), the QR code on this server as the
    // platform serves the logo. Invented, as the rest.
    p.contact.telegram = "https://t.me/ornekkoyotel";
    p.contact.wechat = "ornek_koy_otel";
    p.contact.wechatQr = `${o.assets}/wechat-qr.svg`;
    // Each language's address, on this page, so the menu really switches.
    for (const l of p.languages) l.address = o.pageAddress(l.code);
    // What the hotel offers (3.8.0): the fixture's items and two more, their
    // photos on this server (examples/page.html: "?items=N", "?nophotos").
    if (Array.isArray(p.offerings) && p.state === "open") {
      const L = ["tr", "en", "de"].includes(lang) ? lang : "en";
      p.offerings = [
        ...p.offerings,
        ...EXTRA_ITEMS.map((x) => ({
          id: x.id,
          name: x.name,
          summary: x.summary[L],
          price: x.price[L],
          facts: x.facts[L].map(([label, value]) => ({ label, value })),
          photos: x.photos.map((ph, i) => ({ p: ph, v: "1", width: 1600, height: 1200, alt: i === 0 ? x.alt[L] : "" })),
          action: x.action,
        })),
      ];
      p.offeringImage = `${new URL(o.assets).origin}/public/ai/site-page/image?slug=${p.slug}&kind=item`;
    }
    return p;
  }

  function stream(frames) {
    const enc = new TextEncoder();
    return new Response(
      new ReadableStream({
        async start(ctrl) {
          for (const f of frames) {
            if (f.wait) await new Promise((r) => setTimeout(r, f.wait));
            else ctrl.enqueue(enc.encode(JSON.stringify(f) + "\n"));
          }
          ctrl.close();
        },
      }),
      { headers: { "content-type": "application/x-ndjson", "access-control-allow-origin": "*" } }
    );
  }

  function words(text, lang) {
    // Chinese has no spaces: a few characters at a time.
    if (lang === "zh") return text.match(/[\s\S]{1,3}/g) ?? [];
    return text.split(/(?<=\s)/);
  }

  async function chat(body) {
    log.push({ route: "chat", body });
    const lang = REPLY[body.language] ? body.language : "en";
    lastLang = lang;
    const r = REPLY[lang];
    const threadId = body.threadId ?? crypto.randomUUID();
    if (!passes.has(body.visitorPass))
      return stream([{ type: "error", code: "visitor_pass_required", retry: true, message: r.pass }]);
    const q = String(body.content ?? "").toLowerCase();
    const frames = [{ type: "thread", threadId }, { wait: 450 }];
    if (/busy|yoğun|meşgul/.test(q)) {
      frames.push({ type: "error", code: "site_hourly_limit", retry: false, message: r.busy });
      return stream(frames);
    }
    // The visitor's own daily limit (3.6.2), as platform sends it
    // (7a151abb): the server's sentence, no time.
    if (/limit|sınır|лимит|上限/.test(q)) {
      frames.push({ type: "error", code: "visitor_daily_limit", retry: false, message: r.daily ?? REPLY.en.daily });
      return stream(frames);
    }
    // SEVERAL ROOMS (3.29.0): one read per different guests, the first card
    // carrying the party; the totals are the server's (here, this stand-in's).
    if (PARTY_WORDS.test(q) && /\d/.test(q)) {
      const pending = KIND_WORDS.pending.test(q);
      const made = partyChecks(PARTY, STAY, threadId, lang, (i) => (pending && i ? "pending" : "available"));
      frames.push({ type: "status", status: "checking_availability" }, { wait: 1500 });
      const lead = lang === "tr"
        ? "3 oda için baktım. Her odanın fiyatı kendi kartında; tüm odaların toplamı ilk kartta."
        : "I checked 3 rooms. Each room's prices are on its card; the total for all rooms is on the first card.";
      const reply = serverReply(lead, made);
      for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      frames.push({ type: "assistant_delta", text: reply.tail });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // SEND TO RECEPTION (3.29.0): the server opens the form with its own
    // prefill: a summary from the visitor's words, the newest checked stay
    // and the reply's language; never a name, phone or e-mail. (The platform
    // does not fill the urgent box; "acil"/"urgent" here ticks it, to see
    // that a checkbox's suggestion is drawn.)
    if (RECEPTION_WORDS.test(q)) {
      const t = RECEPTION_FORM[lang] ?? RECEPTION_FORM.en;
      const stay = [...checks.values()].filter((c) => c.threadId === threadId).at(-1)?.stay ?? STAY;
      const guests = lang === "tr"
        ? `${stay.adults} yetişkin${stay.childrenAges.length ? `, ${stay.childrenAges.length} çocuk (yaş: ${stay.childrenAges.join(", ")})` : ""}`
        : `${stay.adults} adults${stay.childrenAges.length ? `, ${stay.childrenAges.length} children (ages ${stay.childrenAges.join(", ")})` : ""}`;
      const reason = lang === "tr" ? "Erken giriş talebi: otel personelinin karar vermesi gerekiyor." : "Early check-in request: hotel staff must decide.";
      const prefill = {
        "reception-summary": `${reason}\n\n“${String(body.content ?? "").trim()}”`,
        "reception-language": lang === "tr" ? "Türkçe" : "English",
        "reception-dates": { from: stay.checkIn, to: stay.checkOut },
        "reception-guests": guests,
        ...(/acil|urgent/i.test(q) ? { "reception-urgent": true } : {}),
      };
      const said = lang === "tr"
        ? "Bunu otel personeli değerlendirmeli. Aşağıdaki formu kontrol edip resepsiyona gönderebilirsiniz."
        : "Hotel staff need to decide this. Check the form below and send it to reception.";
      const reply = serverReply(said, [], { id: FORM_RECEPTION, prefill });
      for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      frames.push({ type: "assistant_delta", text: reply.tail });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // Two checks in one turn (3.6.3): two cards, after the words.
    const two = /iki tarih|both|beide|обе|同时|les deux/.test(q) && /\d/.test(q);
    // A model's slip the window must survive (3.6.3, `bracket` in the
    // question): one closing bracket too many, arriving in a chunk of its own.
    const slip = /bracket|köşeli/.test(q);
    // A question with a date in it about rooms: the availability card.
    const canned = Object.entries(CANNED[lang] ?? {}).find(([, t]) => t.toLowerCase() === q.trim());
    const kind = canned
      ? canned[0]
      : /\d/.test(q)
        ? Object.entries(KIND_WORDS).find(([, re]) => re.test(q))?.[0]
        : undefined;
    if (kind || two) {
      const made = (two ? ["available", "full"] : [kind]).map((k) => {
        const id = crypto.randomUUID();
        checks.set(id, { kind: k, stay: k === "full" ? STAY_FULL : STAY, threadId, lang, gets: 0 });
        return id;
      });
      // The tool runs (3.6.2): a status frame, a held gap, then the answer
      // word by word.
      frames.push({ type: "status", status: "checking_availability" }, { wait: 1800 });
      // What the model wrote: its words, and for a card question that also
      // asks for a request ("talep", "request") its own form directive
      // between them (seen live with 3.6.2), and a card directive of its own
      // making. THE SERVER TAKES EVERY ONE OF THEM OUT (`serverReply`) and
      // sends, after the words, the turn's cards (one per check, in a
      // paragraph of their own) and then at most one form, in one
      // `assistant_delta` (sgiant-platform ai-public-chat `cardDirectives`).
      let model = two ? LEAD_TWO[lang] : LEAD[lang][kind];
      if (/tale[pb]|request|anfrage|заявк|请求|demande/.test(q)) {
        const prefill = { stay: { from: STAY.checkIn, to: STAY.checkOut }, adults: 2, children: 1, "children-ages": "6" };
        model = `${model}\n\n[[site-form:${JSON.stringify({ id: FORM_STAY, prefill })}]]\n\n[[availability:{"id":"model-made"}]]`;
      }
      const reply = serverReply(model, made);
      for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      // A slip the window must survive (`bracket`): one closing bracket too
      // many, arriving in a chunk of its own.
      if (slip) frames.push({ type: "text", d: `${reply.tail}]` }, { wait: 120 }, { type: "text", d: "]" });
      else frames.push({ type: "assistant_delta", text: reply.tail });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // What the hotel offers (3.8.0): the model asks for the card by names,
    // the server places it after the words.
    const items = (await pageFor(lang, "v1")).offerings ?? [];
    const one = items.find((i) => q.includes(i.name.toLocaleLowerCase("tr")));
    if (/sunduk|neler var|what do you offer|offer|angebot|предлага|服务/.test(q) || one) {
      const names = one ? [one.name] : items.slice(0, 3).map((i) => i.name);
      const said = one ? (r.oneItem ?? REPLY.en.oneItem) : (r.items ?? REPLY.en.items);
      const reply = serverReply(`${said}\n\n[[show-offerings:${JSON.stringify({ names })}]]`, [], undefined, items);
      for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      if (reply.tail) frames.push({ type: "assistant_delta", text: reply.tail });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // An answer helper under a question (3.12.0): the server writes it last,
    // as `[[answer:{…}]]`, and the page draws it under the reply. Ask
    // "tarih sor" / "ask for dates", "kaç kişi" / "how many", "oda seç" /
    // "which room" or "varış günü" / "arrival day" to see each kind.
    const HELPER_ASKS = [
      [/tarih sor|ask for dates/, { tr: ["Hangi tarihlerde gelmek istersiniz?", { kind: "date_range", label: "Giriş – çıkış tarihi", stay: true }], en: ["Which dates would you like to stay?", { kind: "date_range", label: "Check-in – check-out", stay: true }] }],
      [/kaç kişi|how many/, { tr: ["Kaç kişi konaklayacaksınız?", { kind: "number", label: "Kişi sayısı", min: 1, max: 8, unit: "kişi" }], en: ["How many guests will stay?", { kind: "number", label: "Number of guests", min: 1, max: 8, unit: "guests", unitOne: "guest" }] }],
      [/oda seç|which room/, { tr: ["Nasıl bir oda tercih edersiniz?", { kind: "choice", label: "Oda tercihi", options: ["Deniz manzaralı", "Bahçe katı", "Fark etmez"] }], en: ["Which kind of room do you prefer?", { kind: "choice", label: "Room", options: ["Sea view", "Garden level", "No preference"] }] }],
      [/varış günü|arrival day/, { tr: ["Hangi gün varacaksınız?", { kind: "date", label: "Varış günü" }], en: ["Which day will you arrive?", { kind: "date", label: "Arrival day" }] }],
    ];
    const helperAsk = HELPER_ASKS.find(([re]) => re.test(q));
    if (helperAsk) {
      const [said, spec] = helperAsk[1][lang] ?? helperAsk[1].en;
      const today = new Date().toISOString().slice(0, 10);
      const helper = spec.kind.startsWith("date") ? { ...spec, min: today } : spec;
      for (const w of words(said, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      frames.push({ type: "assistant_delta", text: `\n\n[[answer:${JSON.stringify(helper)}]]` });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // The hand-off card (3.43.0): ask "ekiple görüş" / "talk to the team".
    if (/ekip|talk to|the team/.test(q)) {
      const [said, message] =
        lang === "tr"
          ? ["Elbette, ekibimiz size yardımcı olur. Mesajınızı sizin için hazırladım.", "Merhaba, 12–14 Haziran için 2 kişilik deniz manzaralı oda bakıyoruz.\nYanımızda küçük bir köpek olacak, uygun mudur?\nTeşekkürler."]
          : ["Of course, our team can help. I have written your message for you.", "Hello, we are looking for a sea view room for two, 12 to 14 June.\nWe travel with a small dog, is that all right?\nThank you."];
      for (const w of words(said, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      frames.push({ type: "assistant_delta", text: `\n\n[[handoff:${JSON.stringify({ text: message })}]]` });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    // A callback request (3.11.0): the form with "e-mail or phone".
    if (/geri ara|callback|rückruf|rappel|перезвон|回电/.test(q)) {
      const reply = serverReply(`${r.form}\n\n[[site-form:${JSON.stringify({ id: FORM_CONTACT, prefill: {} })}]]`, []);
      for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
      if (reply.tail) frames.push({ type: "assistant_delta", text: reply.tail });
      frames.push({ type: "done", messageId: crypto.randomUUID() });
      return stream(frames);
    }
    const wantsForm = /talep|request|anfrage|заявк|请求|oda ayır|book|reserv|réserv|demande|бронир|预订/.test(q);
    let text = /long|uzun|ulaşım|get here/.test(q) ? LONG : wantsForm ? r.form : r.plain;
    if (wantsForm) {
      const prefill = { stay: { from: "2027-06-12", to: "2027-06-16" }, adults: 2, "room-type": "Deniz manzaralı oda" };
      text = `${text}\n\n[[site-form:${JSON.stringify({ id: FORM_STAY, prefill })}]]`;
    }
    // The model's form directive comes back after the words, from the server.
    const reply = serverReply(text, []);
    for (const w of words(reply.words, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
    if (reply.tail) frames.push({ type: "assistant_delta", text: reply.tail });
    frames.push({ type: "done", messageId: crypto.randomUUID() });
    return stream(frames);
  }

  function forms(lang) {
    const w = BOOKING[lang] ?? BOOKING.tr;
    const tr = BOOKING.tr;
    const translated = lang !== "tr";
    const f = (role, type, required, extra = {}) => ({ id: role.replace(/_/g, "-"), type, label: w[role], required, role, ...extra });
    const consentOf = (pick) => Object.fromEntries(Object.keys(BOOKING).map((k) => [k, pick(k)]));
    return {
      privacyUrl: "https://ornek-koy-otel.example/gizlilik",
      language: BOOKING[lang] ? lang : "tr",
      consent: consentOf((k) => CONSENT[k]),
      forms: [
        {
          id: FORM_STAY,
          name: w.name,
          thanks: w.thanks,
          kind: "booking_request",
          consent: consentOf((k) => BOOKING[k].consent),
          fields: [
            f("stay", "dateRange", true),
            f("adults", "number", true, { min: 1, max: 10 }),
            f("children", "number", false, { min: 0, max: 6 }),
            f("children_ages", "text", false),
            f("room_type", "select", false, {
              options: [...w.rooms, w.any],
              ...(translated ? { optionValues: [...tr.rooms, tr.any] } : {}),
              optionRefs: [...ROOMS.map((r) => r.id), ""],
            }),
            f("first_name", "text", true),
            f("last_name", "text", true),
            f("email", "email", true),
            f("phone", "phone", false),
            f("country", "text", false),
            f("notes", "textarea", false),
          ],
        },
        // 3.29.0: send to reception, as the lodging preset makes it.
        (() => {
          const t = RECEPTION_FORM[lang] ?? RECEPTION_FORM.en;
          const r = (id, type, label, required, extra = {}) => ({ id: `reception-${id}`, type, label, required, ...extra });
          return {
            id: FORM_RECEPTION,
            name: t.name,
            thanks: t.thanks,
            contactRule: "email_or_phone",
            fields: [
              r("name", "text", t.fullName, true),
              r("phone", "phone", t.phone, false),
              r("email", "email", t.email, false),
              r("language", "select", t.language, false, { role: "language", options: ["Türkçe", "English", "Deutsch", "Русский", "中文", "Français"] }),
              r("dates", "dateRange", t.dates, false, { role: "dates" }),
              r("guests", "text", t.guests, false, { role: "guests" }),
              r("summary", "textarea", t.summary, true, { role: "summary", help: t.summaryHelp }),
              r("urgent", "checkbox", t.urgent, false, { role: "urgent" }),
            ],
          };
        })(),
        { id: FORM_TRANSFER, name: lang === "tr" ? "Transfer talebi" : "Transfer", thanks: null, fields: [{ id: "name", type: "text", label: w.first_name, required: true }] },
        // 3.11.0: one way to reach the visitor, either.
        {
          id: FORM_CONTACT,
          name: (CONTACT_FORM[lang] ?? CONTACT_FORM.tr).name,
          thanks: null,
          contactRule: "email_or_phone",
          fields: [
            { id: "full-name", type: "text", label: (CONTACT_FORM[lang] ?? CONTACT_FORM.tr).fullName, required: true },
            { id: "email", type: "email", label: w.email, required: false },
            { id: "phone", type: "phone", label: w.phone, required: false },
          ],
        },
      ],
    };
  }

  /** A card as the api answers it, for a kind of check and a stay. */
  function card(id, kind, stay, lang, gets, noParty = false) {
    const w = BOOKING[lang] ?? BOOKING.en;
    const currency = lang === "tr" ? "TRY" : "EUR";
    const nights = Math.round((Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86400000);
    const guests = stay.adults + stay.childrenAges.length;
    const asOf = new Date(Date.now() - 3 * 60_000).toISOString();
    const priced = !(kind === "pending" && gets < 2);
    // In a party (3.29.0) a child of 2 or more adds a fifth to the night, so
    // its rooms have totals of their own; an infant adds nothing. Every
    // other card is priced as before.
    const kids = checks.get(id)?.inParty ? stay.childrenAges.filter((x) => x >= 2).length : 0;
    const price = (r) =>
      priced ? { total: ((Math.round(r.night[currency] * 100) * nights * (5 + kids)) / 500).toFixed(2), currency, nights, taxesIncluded: true, asOf } : null;
    // The rooms an item names carry its first photo (3.8.0): the sea room
    // is the fixture's "Deniz Odası", the family room the demo's own.
    const ROOM_ITEMS = {
      1: { id: "6d2c8e1a-3b7f-4a95-8c04-1e9f2b7d5a63", p: "b3e7a910-5c2d-4f68-9e1a-7d4c2b8f6e05", v: "7c4e1a9b2d3f5e60" },
      2: { id: EXTRA_ITEMS[0].id, p: EXTRA_ITEMS[0].photos[0], v: "1" },
    };
    const room = (i, reasons) => ({
      id: ROOMS[i].id,
      name: w.rooms[i],
      verdict: reasons.length ? "not_available" : "available",
      reasons,
      price: reasons.length ? null : price(ROOMS[i]),
      ...(ROOM_ITEMS[i]
        ? { offering: { id: ROOM_ITEMS[i].id, photo: { p: ROOM_ITEMS[i].p, v: ROOM_ITEMS[i].v, width: 1600, height: 1200, alt: "" } } }
        : {}),
    });
    const fits = (i) => (guests > ROOMS[i].max ? [{ code: "too_many_guests", max: ROOMS[i].max }] : []);
    let rooms;
    if (kind === "cannot") rooms = [];
    else if (kind === "full") rooms = [room(0, [{ code: "sold_out" }]), room(1, [{ code: "sold_out" }]), room(2, [{ code: "stop_sell" }])];
    else if (kind === "mixed")
      rooms = [room(0, fits(0)), room(1, fits(1)), room(2, nights < 5 ? [{ code: "min_stay", nights: 5 }] : fits(2)), room(3, [{ code: "closed_to_arrival" }])];
    else if (kind === "check")
      rooms = [room(0, fits(0)), room(1, nights < 3 ? [{ code: "min_stay", nights: 3 }] : fits(1)), room(2, fits(2)), room(3, [{ code: "sold_out" }])];
    else rooms = [room(0, fits(0)), room(1, fits(1)), room(2, fits(2))];
    return {
      v: 1,
      id,
      status: kind === "cannot" ? "cannot_check" : "checked",
      asOf: kind === "cannot" ? null : asOf,
      timeZone: "Europe/Istanbul",
      stay: { ...stay, nights },
      anyAvailable: rooms.some((r) => r.verdict === "available"),
      rooms,
      priceState: kind === "cannot" ? "none" : priced ? "shown" : "pending",
      ...(priced ? {} : { retryAfterMs: 2500 }),
      // No room free: the server sends no booking request (3.6.2).
      bookingRequest: rooms.length && !rooms.some((r) => r.verdict === "available") ? null : {
        formId: FORM_STAY,
        prefill: {
          stay: { from: stay.checkIn, to: stay.checkOut },
          adults: stay.adults,
          children: stay.childrenAges.length,
          "children-ages": stay.childrenAges.join(", "),
        },
      },
      isDemo: true,
      ...(noParty ? {} : partyOf(id, lang)),
    };
  }

  /** One check per different guests, the first carrying the party (3.29.0)
   *  and the others saying which card that is; their ids in that order. */
  function partyChecks(rooms, stay, threadId, lang, kindOf) {
    const ids = new Map();
    for (const r of rooms) {
      const key = `${r.adults}|${r.childrenAges.join(",")}`;
      if (ids.has(key)) continue;
      const id = crypto.randomUUID();
      checks.set(id, { kind: kindOf(ids.size), stay: { checkIn: stay.checkIn, checkOut: stay.checkOut, ...r }, threadId, lang, gets: 0, inParty: true });
      ids.set(key, id);
    }
    const made = [...ids.values()];
    checks.get(made[0]).party = rooms.map((r) => ({ ...r, checkId: ids.get(`${r.adults}|${r.childrenAges.join(",")}`) }));
    for (const id of made.slice(1)) checks.get(id).partOf = made[0];
    return made;
  }

  /**
   * THE PARTY ON A SEVERAL-ROOM CHECK'S FIRST CARD (3.29.0), made as the
   * platform's `partyTotals` makes it: per room type free with a price on
   * every room's card, each room's total and their sum (in cents, so no
   * float is summed). `complete: false` while a room's price is coming.
   * This stand-in is the server. With it goes the one request for all the
   * rooms (channel-calendar `several_rooms_in_one_request`): the types free
   * for each, and the sea room for one of them at most.
   */
  function partyOf(id, lang) {
    const c = checks.get(id);
    if (c?.partOf) return { partOf: c.partOf };
    if (!c?.party) return {};
    const cards = new Map([...new Set(c.party.map((r) => r.checkId))].map((k) => {
      const x = checks.get(k);
      return [k, card(k, x.kind, x.stay, lang, x.gets, true)];
    }));
    const complete = [...cards.values()].every((k) => k.priceState !== "pending");
    const first = cards.get(c.party[0].checkId);
    const totals = [];
    for (const t of first.rooms) {
      const per = c.party.map((r) => cards.get(r.checkId).rooms.find((x) => x.id === t.id && x.verdict === "available")?.price ?? null);
      if (per.some((p) => !p)) continue;
      const cents = per.reduce((n, p) => n + Math.round(Number(p.total) * 100), 0);
      totals.push({ roomTypeId: t.id, name: t.name, perRoom: per.map((p) => p.total), total: (cents / 100).toFixed(2), currency: per[0].currency });
    }
    const own = card(id, c.kind, c.stay, lang, c.gets, true).bookingRequest;
    const asked = c.party.map((r) => ({
      ...r,
      options: cards
        .get(r.checkId)
        .rooms.filter((x) => x.verdict === "available")
        .map((x) => ({
          roomTypeId: x.id,
          name: x.name,
          price: x.price && { total: x.price.total, currency: x.price.currency },
          ...(x.id === ROOMS[1].id ? { atMost: 1 } : {}),
        })),
    }));
    const fits = asked.every((r) => r.options.length);
    return {
      party: { rooms: c.party, roomsLeft: { [ROOMS[1].id]: 1 }, totals: totals.filter((t) => t.roomTypeId !== ROOMS[1].id), complete },
      ...(own && fits ? { bookingRequest: { ...own, rooms: asked } } : {}),
    };
  }

  /** A booking request, judged as the api's gate would. */
  function judge(b, lang) {
    const said = (code) => json({ error: REFUSALS[code].en, code, message: REFUSALS[code][lang] ?? REFUSALS[code].en }, 409);
    const a = b.answers ?? {};
    // The page's own form is sent from the visit, with no card to name, for
    // one room or several (3.40.0); this stand-in calls nothing full there.
    if (!b.threadId && !b.party?.checkId) return null;
    // SEVERAL ROOMS: the card of this conversation and its rooms, nothing
    // the page says of the guests or the prices.
    if (b.party) {
      const c = checks.get(b.party.checkId);
      if (!c?.party || c.threadId !== b.threadId || b.party.rooms?.length !== c.party.length) return said("AVAILABILITY_NOT_SHOWN");
      return /^late@/i.test(String(a.email ?? "")) ? said("NO_LONGER_AVAILABLE") : null;
    }
    const stay = a.stay ?? {};
    const shown = [...checks.entries()].filter(
      ([, c]) => c.threadId === b.threadId && c.kind !== "cannot" && c.stay.checkIn === stay.from && c.stay.checkOut === stay.to
    );
    const cannot = [...checks.values()].some((c) => c.threadId === b.threadId && c.kind === "cannot");
    if (!shown.length && !cannot) return said("AVAILABILITY_NOT_SHOWN");
    if (shown.length) {
      const [id, c] = shown[shown.length - 1];
      const at = BOOKING.tr.rooms.indexOf(a["room-type"]);
      const rooms = card(id, c.kind, c.stay, lang, 9).rooms;
      if (at >= 0 && rooms[at] && rooms[at].verdict !== "available") return said("NOT_AVAILABLE_FOR_DATES");
      if (!rooms.some((r) => r.verdict === "available")) return said("NOT_AVAILABLE_FOR_DATES");
    }
    if (/^late@/i.test(String(a.email ?? ""))) return said("NO_LONGER_AVAILABLE");
    return null;
  }

  async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^.*(?=\/public\/ai\/)/, "");
    if (!path.startsWith("/public/ai/")) return null;
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST" } });
    if (path === "/public/ai/site-page") {
      lastLang = url.searchParams.get("lang") ?? "tr";
      const p = await pageFor(lastLang, url.searchParams.get("fixture") ?? "v1");
      return json(p);
    }
    if (path === "/public/ai/visitor-pass/challenge") {
      const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const salt = b64url(crypto.getRandomValues(new Uint8Array(16)));
      return json({ challenge, salt, difficulty: bits, expiresAt: new Date(Date.now() + 300_000).toISOString(), sig: "mock" });
    }
    if (path === "/public/ai/visitor-pass") {
      const b = await request.json();
      log.push({ route: "pass", body: b });
      if (used.has(b.challenge)) return json({ code: "USED" }, 409);
      if (!/^[0-9]{1,16}$/.test(b.nonce) || (await leadingZeroBits(b.salt + b.challenge + b.nonce)) < b.difficulty)
        return json({ code: "BAD_SOLUTION" }, 400);
      used.add(b.challenge);
      const pass = `mock-pass-${b64url(crypto.getRandomValues(new Uint8Array(12)))}`;
      passes.add(pass);
      return json({ pass, expiresAt: new Date(Date.now() + 1_800_000).toISOString() });
    }
    if (path === "/public/ai/site-page/image" && url.searchParams.get("kind") === "item")
      return new Response(itemPicture(url.searchParams.get("p") ?? "", url.searchParams.get("w")), {
        headers: { "content-type": "image/svg+xml", "cache-control": "max-age=31536000, immutable" },
      });
    if (path === "/public/ai/chat") return chat(await request.json());
    if (path === "/public/ai/site-forms") return json(forms(url.searchParams.get("lang") ?? "tr"));
    if (path === "/public/ai/site-forms/submit") {
      const b = await request.json();
      log.push({ route: "submit", body: b });
      if (!passes.has(b.visitorPass)) return json({ code: "VISITOR_PASS" }, 400);
      if (b.formId === FORM_STAY) {
        const refused = judge(b, b.language ?? "tr");
        if (refused) return refused;
        const again = alreadySent(sent, b);
        if (again) return json(again, 409);
        return json({ ok: true, id: crypto.randomUUID(), thanks: (BOOKING[b.language] ?? BOOKING.tr).thanks }, 201);
      }
      if (b.formId === FORM_CONTACT) {
        const def = forms(b.language ?? "tr").forms.find((f) => f.id === FORM_CONTACT);
        const refused = emailOrPhoneRefusal(def, b.answers);
        if (refused) return json(refused, 400);
        return json({ ok: true, id: crypto.randomUUID(), thanks: null }, 201);
      }
      return json({ ok: true, thanks: null }, 201);
    }
    if (path === "/public/ai/availability/check") {
      const b = await request.json();
      log.push({ route: "check", body: b });
      if (!passes.has(b.visitorPass)) return json({ code: "VISITOR_PASS" }, 400);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.checkIn ?? "") || !(b.checkOut > b.checkIn))
        return json({ error: "not a stay", code: "STAY", reason: "dates" }, 400);
      if (Array.isArray(b.rooms) && b.rooms.length > 1) {
        const rooms = b.rooms.map((r) => ({ adults: r.adults, childrenAges: r.childrenAges ?? [] }));
        const [first] = partyChecks(rooms, b, b.threadId, lastLang, () => "available");
        return json(card(first, "available", checks.get(first).stay, lastLang, 9));
      }
      const id = crypto.randomUUID();
      const stay = { checkIn: b.checkIn, checkOut: b.checkOut, adults: b.adults ?? 1, childrenAges: b.childrenAges ?? [] };
      checks.set(id, { kind: "check", stay, threadId: b.threadId, lang: lastLang, gets: 1 });
      return json(card(id, "check", stay, lastLang, 9));
    }
    const m = /^\/public\/ai\/availability\/([0-9a-f-]{36})$/.exec(path);
    if (m) {
      const id = m[1];
      log.push({ route: "card", id });
      if (id === KEPT_CHECKS.old) return json(card(id, "available", STAY, lastLang, 9));
      const c = checks.get(id);
      if (!c || c.threadId !== url.searchParams.get("threadId")) return json({ code: "NOT_FOUND" }, 404);
      c.gets++;
      // A party's other rooms are read as the first card is (3.29.0).
      if (c.party) for (const r of c.party) if (r.checkId !== id) checks.get(r.checkId).gets = Math.max(checks.get(r.checkId).gets, c.gets);
      return json(card(id, c.kind, c.stay, c.lang, c.gets));
    }
    return json({ code: "NOT_FOUND" }, 404);
  }

  return { handle, log };
}
