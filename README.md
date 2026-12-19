<p><img src="brand/neuroai-logo.svg" alt="NeuroAI" width="320"></p>

# NeuroAI

Insultdan keyingi afaziyali bemorlar uchun oʻzbek tilidagi AI reabilitatsiya hamrohi.

Bemor rasmga qarab soʻzni aytadi yoki iborani takrorlaydi. AI aytilganni matnga oʻgirib, maqsadli soʻz bilan solishtiradi va ball beradi. Oila bahoni tasdiqlaydi yoki tuzatadi, vrach esa qabullar orasidagi natijani grafikda koʻradi. AI hamroh (GPT) bemor bilan qisqa va sodda gaplashadi, javoblarini AI ovozi (**Gemini TTS**, lokal muqobil — ochiq **Navoiy TTS**) oʻzbek tilida oʻqib beradi.

| Sahifa | Nima bor |
|---|---|
| `/` | Landing page |
| `/panel` | Boshqaruv paneli: grafik, natijalar taqsimoti, KPI kartalar, faollik, jurnal, AI xulosa |
| `/bemor` | Nutq mashqi: tinglash → aytish → ball |
| `/yuz` | Yuz mashqlari (kuniga 2 marta): kamera, ovozli yoʻriqnoma, simmetriya, vrachga avtomatik hisobot |
| `/tana` | Tana mashqlari: qoʻl, panja va oyoq. Har tomonning harakat burchagi alohida oʻlchanadi, takrorlar sanaladi, hisobot vrachga ketadi |
| `/kartalar` | Muloqot kartalari: bosilganda ibora ovoz chiqarib aytiladi |
| `/hamroh` | AI hamroh: yozma suhbat va **ovozli qoʻngʻiroq** (qoʻlsiz, telefondagidek): Gemini Live ~1 soniyada oʻzbek, rus yoki ingliz tilida javob beradi; xavfli belgida 103 ogohlantirishi |
| `/oila` | Bugungi urinishlar, AI bahosini tasdiqlash, AI xulosa, muloqot maslahatlari |
| `/vrach` | 14 kunlik dinamika, rioya, AI–oila mosligi, ogohlantirishlar, vrach uchun AI xulosa |

## Ishga tushirish

Node.js 20+ kerak.

```bash
npm install
cp .env.example .env.local   # OPENAI_API_KEY ni kiriting
npm run dev
```

http://localhost:3000. Postgres oʻrnatish shart emas: `DATABASE_URL` boʻsh boʻlsa, loyiha ichidagi PGlite (Node.js ichida ishlaydigan Postgres) `.data/` papkasida ishlaydi. Jadvallar va namuna maʼlumotlar birinchi soʻrovda yaratiladi.

Kalitlarsiz ham sayt ishlaydi: ovozni tanish oʻchiq boʻlsa, natijani oila qoʻlda belgilaydi. Yuqori oʻng burchakdagi «Ovoz / Tanish / GPT» belgilari qaysi xizmat ulanganini koʻrsatadi.

### Telefonda sinash

Foydalanuvchilarning koʻpi telefondan kiradi, shuning uchun interfeys avval telefon uchun qilingan: pastki menyu (Panel, Nutq, Yuz, Hamroh, Menyu), iPhone «chuqurchasi» va pastki chizigʻi uchun joy, telefonda kartochka koʻrinishidagi jadval, kamera ustida mashq koʻrsatkichlari. Saytni bosh ekranga qoʻshsa, ilova kabi toʻliq ekranda ochiladi (PWA manifest).

Telefon brauzeri mikrofon va kamerani faqat **HTTPS** sahifada beradi. Ikki yoʻl:

1. **Jonli sayt**: https://neuroai.arkzone.uz — HTTPS, telefonda darhol ishlaydi.
2. **Shu kompyuterdan, bir Wi-Fi'da:**
   ```bash
   npm run dev:phone
   ```
   Telefonda `https://<kompyuter-IP>:3000` ni oching (IP: macOS'da `ipconfig getifaddr en0`). Sertifikat oʻzi yaratilgani uchun brauzer ogohlantiradi: «Batafsil → baribir ochish» ni bosing.

iPhone'da ovoz faqat bosishdan keyin chiqadi: ilova birinchi teginishda ovozni «ochib» qoʻyadi, shuning uchun qoʻngʻiroq va mashq ovozlari keyin ham eshitiladi. Telefonning ovozsiz (silent) rejimi yoqilgan boʻlsa, iPhone ovozni chiqarmasligi mumkin.

### Oʻzbekcha ovoz: Gemini TTS (asosiy) va Navoiy (lokal)

`GEMINI_API_KEY` boʻlsa, ovozni **Gemini TTS** («Achernar» ovozi) yaratadi: bitta gap ~4 soniya. Avval `gemini-3.8-flash-lite-tts` (oʻzbekcha iboralarda 98–99% tushunarli), limiti tugasa `gemini-3.8-flash-tts` (94–98%) ishlaydi. Tier 1 da har birining limiti kuniga ~100, daqiqasiga 10 soʻrov, shuning uchun barcha doimiy iboralar oldindan faylga yoziladi (`npm run tts:pregen`, uch tilda 168 ta). Nutqni tanish uchun serverda `STT_PROVIDER=openai`: 11 ta mashq soʻzida shovqin bilan ham 11/11, ~0,8 s.


**Navoiy TTS** — ochiq oʻzbek ovoz modeli (CosyVoice2 asosida), `speech-service/` dagi Python servisda kompyuterning oʻzida ishlaydi (maʼlumot tashqariga chiqmaydi). Oʻrnatish: `speech-service/README.md`. Uni tanlash uchun `TTS_PROVIDER=navoiy`.

Barcha doimiy iboralarni (mashqlar, kartalar, javoblar) oldindan ovozga aylantirib qoʻying:

```bash
npm run tts:pregen
```

Fayllar `public/audio/tts/` ga yoziladi va sayt ularni darhol ijro etadi. Shu tufayli Vercel'dagi saytda ham, servis ishlamasa ham, bu iboralar eshitiladi. AI yozgan dinamik matnlar uchun `GEMINI_API_KEY` (yoki Navoiy servisi) kerak. Navoiy bilan yaratish: `npm run tts:pregen -- --force --engine=navoiy`.

Apple M4 CPU'da Navoiy 1 soniya audio uchun ~2,5–4 soniya sarflaydi va ~5 GB RAM oladi, shuning uchun jonli suhbat uchun Gemini tavsiya etiladi.

Yaratilgan ovozlarni avtomatik tekshirish: har bir fayl qayta matnga oʻgiriladi va asl ibora bilan solishtiriladi. Past ball olganlarini quloq bilan eshitib koʻring:

```bash
npm run tts:check
```

### Kalitlar (`.env.local`)

| Oʻzgaruvchi | Nima uchun |
|---|---|
| `OPENAI_API_KEY` | Hamroh javoblari, AI xulosalar (`gpt-5.4`) va ovozni matnga oʻgirish (`gpt-4o-transcribe`) |
| `SPEECH_SERVICE_URL` | Navoiy servisi manzili (standart: `http://127.0.0.1:8008`) |
| `GEMINI_API_KEY` | Oʻzbekcha ovoz (Gemini TTS) va nutqni tanish (Gemini) |
| `AISHA_API_KEY` | Ixtiyoriy: Aisha TTS/STT zaxirasi |
| `DATABASE_URL` | Production bazasi (Neon) |

`.env.local` hech qachon commit qilinmaydi.

## Tillar: oʻzbek (asosiy), rus, ingliz

Sarlavhadagi **UZ · RU · EN** tugmasi tilni almashtiradi; tanlov `lang` cookie'sida bir yil saqlanadi. Manzillar hamma tilda bir xil (`/panel`, `/bemor`…); `/ru/panel` yoki `/en` havolasi sahifani shu tilda ochadi va tilni eslab qoladi. Birinchi kirishda til — oʻzbekcha.

- **Qanday ishlaydi.** Barcha sahifalar `src/app/[lang]/` ostida, `next.config.ts` dagi `rewrites` soʻrovni cookie'dagi tilga yoʻnaltiradi (`src/proxy.ts` faqat `/ru/…` havolasidagi tilni eslab qoladi). Matnlar kodda oʻzbekcha turadi va `t("…")` bilan oʻraladi; rus va ingliz tarjimalari `src/i18n/messages/ru.ts`, `en.ts` da (kalit — oʻzbekcha matn). Tarjima topilmasa oʻzbekchasi chiqadi.
- **Mashqlar.** Standart soʻzlar (`suv` → «вода» / “water”) `src/lib/exercise-i18n.ts` da; bemor shu tilda aytadi, nutq shu tilda tanilib, shu soʻz bilan solishtiriladi. Logoped qoʻshgan soʻzlar yozilganicha qoladi.
- **AI.** Hamroh, xulosalar, yuz mashqi hisobotlari va real vaqtli qoʻngʻiroq tanlangan tilda javob beradi; xavfli belgilar (103) uch tilda ham tekshiriladi.
- **Ovoz.** Oldindan yozilgan iboralar: `npm run tts:pregen` (yoki `-- --lang=ru`) — ruscha va inglizcha fayllar `public/audio/tts/ru|en/` ga yoziladi. Navoiy faqat oʻzbekcha gapiradi.
- **Tekshirish.** `npx tsx scripts/check-i18n.mts` — tarjimasi yoʻq matnlarni koʻrsatadi.

## Texnologiyalar

- **Next.js 16** (App Router, Cache Components), **TypeScript**, **Tailwind CSS 4**, **Recharts**
- **PostgreSQL**: lokalda PGlite, productionda Neon; **Drizzle ORM** va SQL migratsiyalar
- **Ovoz**: brauzerda yozish → 16 kHz WAV → STT (Gemini / OpenAI / Aisha) → ball; ovoz: **Gemini TTS**, lokal **Navoiy TTS** yoki Aisha
- **Matn**: OpenAI Responses API (`gpt-5.4`; `OPENAI_MODEL` bilan oʻzgartiriladi)

## Ovozli qoʻngʻiroq qanday ishlaydi

**Real vaqt rejimi (asosiy, `GEMINI_API_KEY` boʻlsa):** Gemini Live API (`gemini-4-live`, zaxirada `gemini-3.8-live`). Brauzer mikrofonni 16 kHz oqim bilan yuboradi, model oʻzbekcha ovozli javobni oqim bilan qaytaradi — **javob bemor gapirib boʻlgach ~1–1,7 soniyada** boshlanadi (oddiy rejimda ~10 s). Gap tugashini server aniqlaydi (tanlangan kutish vaqti bilan), subtitrlar modelning oʻz transkripsiyasidan (`uz-UZ` va oʻzbekcha soʻzlar roʻyxati bilan). API kalit brauzerga berilmaydi: `/api/live/token` bir martalik vaqtinchalik token yaratadi, hamroh qoidalari, ovoz va kutish vaqti token ichiga qulflanadi. Xavfli belgilar (insult, yiqilish) bemorning transkripsiyasida tekshiriladi va 103 ogohlantirishi chiqadi. Gemini kaliti boʻlmasa, quyidagi oddiy rejim avtomatik ishlaydi.

**Oddiy rejim (zaxira):**

- «Ovozli qoʻngʻiroq» tugmasi bosilgach tugma kerak emas: brauzer mikrofonni doimiy tinglaydi, gap qachon boshlanib qachon tugaganini oʻzi aniqlaydi (`src/lib/audio/voice-activity.ts`). Birinchi soniyada xona shovqini (televizor, ventilyator) oʻlchanadi, chegara shunga moslashadi.
- **Kutish vaqti** qoʻngʻiroq ekranida tanlanadi: Qisqa 1,5 s · Oʻrtacha 2,5 s (standart) · Uzoq 3,5 s. Shuncha jimlikdan keyingina gap tugagan hisoblanadi; pauza paytida «Davom etsangiz, tinglayman…» chizigʻi toʻlib boradi.
- **Davom ettirish:** javob tayyorlanayotganda bemor gapni davom ettirsa, ikkala boʻlak bitta yozuvga qoʻshilib qayta yuboriladi — gap uzilib qolmaydi. Yoʻtal kabi qisqa tovushlar eʼtiborsiz qoldiriladi.
- Gap tugagach 0,9 soniyadan keyin «Ha, tushundim» / «Eshitdim» eshitiladi (bemor davom etsa bekor qilinadi); shu vaqtda nutq matnga oʻgiriladi va GPT bitta qisqa gap bilan javob yozadi.
- Javob bitta sintez bilan, uzilishsiz aytiladi. Hamroh gapirayotganda mikrofon oʻchadi (karnaydan qaytgan ovoz uni toʻxtatmasligi uchun); quloqchin bilan «gapini boʻlish» ixtiyoriy yoqiladi.
- Hamroh gapirayotganda bemor gapirsa, u toʻxtaydi va tinglaydi (aks-sado chiqmasligi uchun bu paytda sezgirlik pasaytiriladi). Mikrofonni oʻchirish, gapini boʻlish va tugatish tugmalari bor; ekranda subtitr koʻrinadi.
- **Kechikish:** bir navbat ≈ kutish vaqti + nutqni tanish ~1,5 s + GPT ~2 s + Gemini ovozi ~3–6 s. Navoiy (CPU) bilan ovoz qismi ~6–14 s.

## Yuz mashqlari qanday ishlaydi

- Kamera tasviri **brauzerdan chiqmaydi**: MediaPipe Face Landmarker (`public/mediapipe/`) yuzdagi 478 nuqta va 52 ta mimika koʻrsatkichini (blendshape) qurilmaning oʻzida oʻlchaydi.
- Seans boshida 3 soniya bemorning tabiiy (boʻshashgan) yuzi oʻlchanadi, keyingi harakatlar shunga nisbatan hisoblanadi.
- 6 ta mashq: qosh koʻtarish, koʻz yumish, lab yopiq tabassum, tishlarni koʻrsatish, lablarni choʻchchaytirish, burunni jiyirish. Har biri 3 marta, 2 soniya ushlab turiladi. Takror hisoblanganda signal chalinadi, yoʻriqnoma oldindan yaratilgan ovozda oʻqiladi.
- Chap va oʻng tomon alohida oʻlchanadi, **simmetriya** = kuchsizroq tomon / kuchliroq tomon. «Oson rejim» juda kuchsiz mushaklar uchun chegarani pasaytiradi.
- Seans tugagach GPT vrach uchun hisobot va bemor uchun qisqa fikr yozadi (kalit boʻlmasa — shablon). Hisobot vrach panelidagi «Hisobotlar» qutisiga tushadi, `TELEGRAM_BOT_TOKEN` va `TELEGRAM_DOCTOR_CHAT_ID` berilsa Telegramga ham yuboriladi.
- Kamera va mikrofon faqat `localhost` yoki `https` manzilda ishlaydi.
- Mashqlar roʻyxati — demo retsept; real foydalanishda uni nevrolog yoki reabilitolog belgilaydi (`src/lib/face/exercises.ts`).

## Tana mashqlari qanday ishlaydi

- Uch qism, har biri 2 ta mashq: **qoʻl** (yonga koʻtarish, tirsakni bukish), **panja** (ochish va yumish, barmoqlarni tekkizish), **oyoq** (tizzani koʻtarish, oyoqni yozish). Hammasi oʻtirgan holda; qoʻl yelka balandligidan yuqori koʻtarilsa (100° dan oshsa), ekran va ovoz ogohlantiradi, chunki kuchsiz yelkaga bu zarar qilishi mumkin.
- Kamera tasviri **brauzerdan chiqmaydi**: MediaPipe Pose Landmarker (33 nuqta) yoki Hand Landmarker (har panjada 21 nuqta) qurilmaning oʻzida ishlaydi. Modellar Google'ning rasmiy manzilidan yuklanadi (5,8 va 7,8 MB) va brauzer keshida turadi.
- Chap va oʻng tomon **alohida** oʻlchanadi va sanaladi: burchak belgiga yetishi, ushlab turilishi va qaytishi kerak. Natijaga faqat kamida 0,3 soniya ushlangan burchak yoziladi, bitta xato kadr hisobga olinmaydi.
- Ball: 50% takrorlar, 30% harakat hajmi (sogʻlom meʼyorga nisbatan), 20% chap va oʻng nisbati. Server ballni oʻzi qayta hisoblaydi.
- Seansdan keyin GPT (yoki shablon) vrachga hisobot yozadi. Vrach panelida va PDF'da har tomonning 7 kunlik oʻrtachasi va oldingi haftaga nisbatan oʻzgarishi koʻrinadi.
- Burchak telefon kamerasi bilan taxminan oʻlchanadi va goniometr oʻrnini bosmaydi. Mashqlar roʻyxati demo retsept (`src/lib/body/exercises.ts`), real foydalanishda uni mutaxassis belgilaydi.
- Oʻlchash va sanash mantigʻini tekshirish: `npx tsx scripts/check-body.mts`.

## Ball qanday hisoblanadi

Afaziyali nutqni har qanday STT xato taniydi, shuning uchun erkin tanishga tayanilmaydi. Mashqda kutilgan soʻz oldindan maʼlum: STT natijasi shu soʻzga harf boʻyicha qanchalik yaqinligi (Levenshtein) va iboralarda soʻzlar qamrovi boʻyicha 0–100 ball olinadi. 85 dan yuqori — «toʻgʻri», 50–84 — «qisman». Maqsadli soʻz STT modeliga **berilmaydi**, aks holda model toʻgʻri javobni «eshitib» qoʻyadi. Yakuniy bahoni oila tasdiqlaydi. Kod: `src/lib/scoring.ts`.

## Xavfsizlik

- Hamroh tashxis qoʻymaydi, dori maslahat bermaydi. Insult belgilari, yiqilish yoki oʻziga zarar haqida yozilsa, GPT'ga yuborilmasdan darhol 103 ogohlantirishi chiqadi (`src/lib/ai/companion.ts`).
- TTS endpointi faqat maʼlum iboralarni yoki serverimiz imzolagan AI matnini ovozlashtiradi, shuning uchun ochiq demo bepul ovoz API'siga aylanmaydi.

## Jonli sayt

**https://neuroai.arkzone.uz** — oʻz serverimizda (PostgreSQL, nginx, HTTPS). Yangilash: `./scripts/deploy.sh`, tafsilotlar: [deploy/README.md](deploy/README.md).

## Deploy (Vercel + Neon)

1. neon.tech da bepul Postgres yarating.
2. Vercel'da repoyni import qiling, `DATABASE_URL` va `OPENAI_API_KEY` ni kiriting.
3. Deploy. `GEMINI_API_KEY` ni ham kiriting (jonli ovoz va nutqni tanish uchun). Navoiy servisi Vercel'da ishlamaydi; doimiy iboralar oldindan yaratilgan fayllardan eshitiladi.

## Halollik uchun eslatmalar

- Paneldagi 12 kunlik tarix — **namuna maʼlumot** (`is_sample = true`). Sahifada «Namuna maʼlumotlar bilan» belgisi bor.
- Kod Claude Code (Anthropic) yordamida yozilgan. Mahsulot ichida OpenAI gpt-5.4 (matn), Google Gemini TTS va Gemini nutqni tanish, ixtiyoriy OpenAI gpt-4o-transcribe, Navoiy TTS (aisha-org, Apache-2.0) va Aisha ishlatiladi. MVP pasportida shunday koʻrsatilsin.
- Navoiy uchun namuna ovoz (reference) faqat egasining roziligi bilan ishlatiladi.
