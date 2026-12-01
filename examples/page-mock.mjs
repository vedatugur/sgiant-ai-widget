/**
 * A STAND-IN FOR THE PLATFORM'S PUBLIC ROUTES, for the assistant page example
 * (examples/page.html) and the screenshots of it.
 *
 * One function, `createPageMock`, answers a `Request` the way the api would:
 * the page read (the contract's fixtures, and the same page in English,
 * Russian and Chinese), the visitor pass (a real challenge, checked for real),
 * the chat (streamed, a canned answer, a form when asked for a room, a busy
 * refusal when asked to be busy) and the business's form. The same function
 * runs in the browser as a stand-in for `fetch` (GitHub Pages, no server) and
 * behind scripts/page-mock-server.mjs (a real server, real streaming).
 *
 * Everything in it is invented: the hotel, its phone, its texts.
 */

const FORM_STAY = "4b9e0c2a-7d51-4f3e-9a6b-2c8d1e0f5a37";
const FORM_TRANSFER = "9a1f3e7c-2b84-4d6a-8e05-6c7b9d2a1f40";

/** The page's texts in the three languages the fixtures do not carry. */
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
};

const EXTRA_LANGUAGES = [
  { code: "ru", name: "Русский", dir: "ltr" },
  { code: "zh", name: "简体中文", dir: "ltr" },
];

/** What the assistant says, by page language. */
const REPLY = {
  tr: {
    plain:
      "Örnek Koy Otel'de üç tür oda var:\n\n- **Standart oda**: bahçe manzaralı, iki kişilik\n- **Deniz manzaralı oda**: balkonlu, iki kişilik\n- **Aile odası**: dört kişiye kadar\n\nKahvaltı her odada dahildir. Tarihlerinizi yazarsanız uygun odayı birlikte bakabiliriz.",
    form: "Talebinizi otele iletebilirim. Aşağıdaki formu doldurun; otel size en kısa sürede dönecek.",
    busy: "Şu anda çok yoğunuz, biraz sonra tekrar deneyin.",
    pass: "Bağlantınızı doğrulayamadık. Sayfayı yenileyip tekrar deneyin.",
  },
  en: {
    plain:
      "Örnek Koy Otel has three kinds of rooms:\n\n- **Standard room**: garden view, for two\n- **Sea-view room**: with a balcony, for two\n- **Family room**: up to four people\n\nBreakfast is included in every room. Tell me your dates and we can look for the right room together.",
    form: "I can pass your request to the hotel. Fill in the form below; the hotel will get back to you soon.",
    busy: "We are very busy right now. Please try again in a little while.",
    pass: "We could not verify your connection. Reload the page and try again.",
  },
  de: {
    plain:
      "Das Örnek Koy Otel hat drei Zimmerarten:\n\n- **Standardzimmer**: Gartenblick, für zwei\n- **Zimmer mit Meerblick**: mit Balkon, für zwei\n- **Familienzimmer**: bis zu vier Personen\n\nDas Frühstück ist in jedem Zimmer inklusive. Nennen Sie mir Ihre Reisedaten, dann suchen wir gemeinsam das passende Zimmer.",
    form: "Ich kann Ihre Anfrage an das Hotel weitergeben. Füllen Sie das Formular unten aus; das Hotel meldet sich bald bei Ihnen.",
    busy: "Gerade ist sehr viel los. Bitte versuchen Sie es gleich noch einmal.",
    pass: "Wir konnten Ihre Verbindung nicht prüfen. Laden Sie die Seite neu und versuchen Sie es noch einmal.",
  },
  ru: {
    plain:
      "В Örnek Koy Otel три типа номеров:\n\n- **Стандартный номер**: вид на сад, на двоих\n- **Номер с видом на море**: с балконом, на двоих\n- **Семейный номер**: до четырёх человек\n\nЗавтрак включён во все номера. Напишите даты поездки, и мы вместе подберём номер.",
    form: "Я могу передать вашу заявку в отель. Заполните форму ниже; отель скоро с вами свяжется.",
    busy: "Сейчас у нас очень много обращений. Попробуйте чуть позже.",
    pass: "Не удалось проверить ваше соединение. Обновите страницу и попробуйте снова.",
  },
  zh: {
    plain:
      "Örnek Koy Otel 有三种房型：\n\n- **标准间**：花园景观，可住两人\n- **海景房**：带阳台，可住两人\n- **家庭房**：最多可住四人\n\n所有房型都含早餐。告诉我您的日期，我们可以一起找到合适的房间。",
    form: "我可以把您的请求转给酒店。请填写下面的表单，酒店会尽快回复您。",
    busy: "我们现在非常忙，请稍后再试。",
    pass: "我们无法验证您的连接。请刷新页面后重试。",
  },
};

const LONG =
  "Here is everything about getting to Örnek Koy Otel.\n\n**From the airport.** The nearest airport is about 45 minutes away by car. We can book a transfer for you; the driver waits at arrivals with a sign carrying your name.\n\n**By bus.** Coaches leave the city's main station every hour. Get off at Örnek Koy; the hotel is a ten-minute walk downhill, and we can pick up your luggage.\n\n**By car.** Follow the coast road south and take the second exit after the harbour. Parking at the hotel is free.\n\n**Check-in** is from 14:00 and check-out until 11:00. If you arrive early, leave your bags at reception and have breakfast on the terrace.";

/** The business's form, in each language; options carry their Turkish values. */
const FORM_WORDS = {
  tr: { name: "Rezervasyon talebi", stay: "Giriş ve çıkış tarihi", people: "Kişi sayısı", room: "Oda tipi", rooms: ["Standart oda", "Deniz manzaralı oda", "Aile odası"], guest: "Adınız soyadınız", phone: "Telefon", email: "E-posta", note: "Notunuz", noteHelp: "Özel bir isteğiniz varsa yazın.", consent: "Bilgilerimin Örnek Koy Otel tarafından bu talebe dönmek için kullanılmasını kabul ediyorum." },
  en: { name: "Booking request", stay: "Check-in and check-out dates", people: "Number of guests", room: "Room type", rooms: ["Standard room", "Sea-view room", "Family room"], guest: "Your full name", phone: "Phone", email: "Email", note: "Your note", noteHelp: "Tell us about any special wish.", consent: "I agree that Örnek Koy Otel uses my details to answer this request." },
  de: { name: "Reservierungsanfrage", stay: "Anreise- und Abreisedatum", people: "Anzahl der Gäste", room: "Zimmerart", rooms: ["Standardzimmer", "Zimmer mit Meerblick", "Familienzimmer"], guest: "Ihr vollständiger Name", phone: "Telefon", email: "E-Mail", note: "Ihre Nachricht", noteHelp: "Schreiben Sie uns besondere Wünsche.", consent: "Ich bin damit einverstanden, dass das Örnek Koy Otel meine Angaben verwendet, um diese Anfrage zu beantworten." },
  ru: { name: "Заявка на бронирование", stay: "Даты заезда и выезда", people: "Количество гостей", room: "Тип номера", rooms: ["Стандартный номер", "Номер с видом на море", "Семейный номер"], guest: "Ваше имя и фамилия", phone: "Телефон", email: "Эл. почта", note: "Ваше сообщение", noteHelp: "Напишите, если у вас есть особые пожелания.", consent: "Я согласен(на), что Örnek Koy Otel использует мои данные, чтобы ответить на эту заявку." },
  zh: { name: "预订请求", stay: "入住和退房日期", people: "入住人数", room: "房型", rooms: ["标准间", "海景房", "家庭房"], guest: "您的姓名", phone: "电话", email: "电子邮箱", note: "备注", noteHelp: "如有特殊要求，请写在这里。", consent: "我同意 Örnek Koy Otel 使用我的信息来回复此请求。" },
};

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
  const used = new Set();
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
    // Each language's address, on this page, so the menu really switches.
    for (const l of p.languages) l.address = o.pageAddress(l.code);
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
    const wantsForm = /talep|request|anfrage|заявк|请求|oda ayır|book|reserv|бронир|预订/.test(q);
    const text = /long|uzun|ulaşım|get here/.test(q) ? LONG : wantsForm ? r.form : r.plain;
    for (const w of words(text, lang)) frames.push({ type: "text", d: w }, { wait: wordMs });
    if (wantsForm) {
      const prefill = { stay: { from: "2027-06-12", to: "2027-06-16" }, people: "2", room: "Deniz manzaralı oda" };
      frames.push({ type: "text", d: `\n\n[[site-form:${JSON.stringify({ id: FORM_STAY, prefill })}]]` });
    }
    frames.push({ type: "done", messageId: crypto.randomUUID() });
    return stream(frames);
  }

  function forms(lang) {
    const w = FORM_WORDS[lang] ?? FORM_WORDS.tr;
    const tr = FORM_WORDS.tr;
    const consent = Object.fromEntries(Object.entries(FORM_WORDS).map(([k, v]) => [k, v.consent]));
    const translated = lang !== "tr";
    return {
      privacyUrl: "https://ornek-koy-otel.example/gizlilik",
      language: FORM_WORDS[lang] ? lang : "tr",
      consent,
      forms: [
        {
          id: FORM_STAY,
          name: w.name,
          thanks: null,
          fields: [
            { id: "stay", type: "dateRange", label: w.stay, required: true },
            { id: "people", type: "number", label: w.people, required: true, min: 1, max: 8 },
            { id: "room", type: "select", label: w.room, required: false, options: w.rooms, ...(translated ? { optionValues: tr.rooms } : {}) },
            { id: "name", type: "text", label: w.guest, required: true },
            { id: "phone", type: "phone", label: w.phone, required: true },
            { id: "email", type: "email", label: w.email, required: false },
            { id: "note", type: "textarea", label: w.note, help: w.noteHelp, required: false },
          ],
        },
        { id: FORM_TRANSFER, name: lang === "tr" ? "Transfer talebi" : w.name, thanks: null, fields: [{ id: "name", type: "text", label: w.guest, required: true }] },
      ],
    };
  }

  async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^.*(?=\/public\/ai\/)/, "");
    if (!path.startsWith("/public/ai/")) return null;
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST" } });
    if (path === "/public/ai/site-page") {
      const p = await pageFor(url.searchParams.get("lang") ?? "tr", url.searchParams.get("fixture") ?? "v1");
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
    if (path === "/public/ai/chat") return chat(await request.json());
    if (path === "/public/ai/site-forms") return json(forms(url.searchParams.get("lang") ?? "tr"));
    if (path === "/public/ai/site-forms/submit") {
      const b = await request.json();
      log.push({ route: "submit", body: b });
      if (!passes.has(b.visitorPass)) return json({ code: "VISITOR_PASS" }, 400);
      return json({ ok: true, thanks: null }, 201);
    }
    return json({ code: "NOT_FOUND" }, 404);
  }

  return { handle, log };
}
