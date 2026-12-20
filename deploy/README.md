# Serverga joylash — https://neuroai.com.uz

Sayt `46.8.194.85` serverida ishlaydi. Bu server boshqa loyihalar bilan umumiy, shuning uchun NeuroAI ularga tegmaydi: alohida papka, alohida port, alohida Postgres roli va bazasi, xotira chegarasi.

| Nima | Qayerda |
|---|---|
| Domen | `neuroai.com.uz`; `www.neuroai.com.uz` va HTTP asosiy domenga 301. DNS (ahost.uz): `@` A → `46.8.194.85`, `www` CNAME → `neuroai.com.uz` |
| Kod (relizlar) | `/srv/neuroai/releases/<vaqt>-<commit>/`, ishlayotgani — `/srv/neuroai/current` symlink |
| Jarayon | pm2 `neuroai`, `127.0.0.1:3230` (tashqaridan koʻrinmaydi), 600 MB dan oshsa qayta ishga tushadi |
| Sozlamalar | `/srv/neuroai/.env` (chmod 600) — `DATABASE_URL`, `OPENAI_*`, `GEMINI_*`, `TTS_SIGNING_SECRET`. Gitda yoʻq |
| Baza | PostgreSQL 18, baza `neuroai`, rol `neuroai`. Jadvallar va namuna maʼlumotlar birinchi ishga tushishda oʻzi yaratiladi |
| nginx | `/etc/nginx/sites-available/neuroai` = [`nginx-neuroai.conf`](nginx-neuroai.conf). `/mediapipe`, `/audio`, `/icons` fayllarini Node.js'siz, toʻgʻridan-toʻgʻri `current/public` dan beradi (telefonda 30, 7 va 1 kun saqlanadi) |
| Zaxira | Har kecha 03:30 da `/srv/_backups/neuroai/` ga, oxirgi 7 tasi — [`backup-neuroai.sh`](backup-neuroai.sh) |
| SSL | Let's Encrypt, sertifikat `neuroai.com.uz` (`www` bilan), webroot `/srv/neuroai/acme`, `certbot.timer` oʻzi yangilaydi va nginx'ni qayta yuklaydi |

## Yangilash

Oʻzgarishlarni commit qiling, keyin shu kompyuterdan:

```bash
./scripts/deploy.sh
```

Skript build'ni shu kompyuterda qiladi (serverda xotira kam), yangi reliz papkasiga yuklaydi, `current` ni unga oʻtkazadi va pm2'ni toʻxtovsiz qayta yuklaydi. Keyin `/api/status` va `/panel` javob berishini tekshiradi; javob boʻlmasa, avtomatik oldingi relizga qaytadi. Oxirgi 5 ta reliz saqlanadi.

Skript papkada commit qilinmagan yoki git kuzatmaydigan fayl boʻlsa ishlamaydi (masalan, iCloud yaratgan `… 2.tsx` nusxalar). Bunday paytda toza nusxadan ishga tushiring: `git clone <repo> /tmp/neuroai && cd /tmp/neuroai && npm ci && ./scripts/deploy.sh`.

Oldingi versiyaga qoʻlda qaytish:

```bash
./scripts/deploy.sh rollback
```

## Kuzatish

```bash
ssh ubuntu@46.8.194.85 'pm2 logs neuroai --lines 50'
ssh ubuntu@46.8.194.85 'pm2 describe neuroai'
ssh ubuntu@46.8.194.85 'sudo tail -50 /var/log/nginx/neuroai.error.log'
```

## Demo kuni

Zalda hamma bitta Wi-Fi'da boʻlsa, sayt ularni bitta IP deb koʻradi va limit hammaga umumiy boʻlib qoladi. Zal IP manzilini (shu Wi-Fi'dan <https://ifconfig.me> ochilsa, koʻrinadi) vaqtincha limitdan chiqaring: serverdagi `/etc/nginx/sites-available/neuroai` faylida `geo $neuroai_trusted` ichiga `<IP> 1;` qatorini qoʻshing, keyin

```bash
ssh ubuntu@46.8.194.85 'sudo nginx -t && sudo systemctl reload nginx'
```

Demodan keyin qatorni olib tashlab, shu buyruqni takrorlang.

Namuna maʼlumotlarga tegish shart emas: ilova ularning sanasini har soatda tekshiradi, tarix doim kechagi kunda tugaydi (`refreshSampleDates`, `src/db/seed.ts`).

## Zaxirani tiklash

```bash
ssh ubuntu@46.8.194.85 'sudo ls -l /srv/_backups/neuroai'
```

Tiklash buyrugʻi [`backup-neuroai.sh`](backup-neuroai.sh) boshida yozilgan. U bazani butunlay oʻsha kungi holatga qaytaradi.

## Xavfsizlik

- API kalitlari faqat serverdagi `/srv/neuroai/.env` da; build va relizlarda `.env` fayllar yoʻq.
- nginx IP boʻyicha cheklaydi, oshsa `429` qaytadi — begona odam kalitlar hisobidan koʻp sarflay olmaydi:
  - AI soʻrovlari (`/api/ai`, `/api/live`, `/api/tts`, `/api/stt`, `/api/transcribe`) — minutiga 90 ta;
  - yuz/tana seansi va mashq rejasini saqlash (seansda GPT hisobot yozadi) — minutiga 10 ta.
- Bu faqat bitta manzilni toʻxtatadi. Umumiy xarajat chegarasini OpenAI va Google konsollarida ham qoʻying.
- HTTPS majburiy (HSTS); `Permissions-Policy` mikrofon va kamerani faqat shu saytga beradi.
- Kirish, roʻyxatdan oʻtish va kod endpointlari (`/api/auth/login|register|code|verify|resend`) nginx'da IP boʻyicha minutiga 20 ta bilan cheklangan; bitta raqamga 10 marta notoʻgʻri paroldan keyin parol 15 daqiqa qabul qilinmaydi. AI endpointlari faqat tizimga kirganlarga ochiq.

## Hisoblar va Telegram bot

- Login — telefon raqami. Uni `@neuroaiuz_bot` tasdiqlaydi: bemor (yoki yaqini) `/royxat` formasini toʻldiradi, botni ochib «Raqamimni yuborish» ni bosadi, kelgan 6 xonali kodni saytga kiritadi. Keyin parol bilan yoki «Telegram kodi bilan» kiradi.
- Kod 10 daqiqa amal qiladi, 5 marta notoʻgʻri kiritilsa bekor boʻladi; bitta Telegram hisobiga soatiga 6 tagacha kod ketadi. Sayt raqam roʻyxatdan oʻtgan-oʻtmaganini oshkor qilmaydi.
- Admin: `ADMIN_PHONES` dagi raqam (masalan `+998901234567`). Roʻyxatdan oʻtish shart emas: `/kirish` da raqamni yozib, «Telegram kodi bilan kirish» — admin hisobi oʻzi ochiladi.
- Vrachni admin `/admin` da ismi va raqami bilan qoʻshadi, parolsiz: vrach ham birinchi marta Telegram kodi bilan kiradi. Bemor `/vrachim` da vrachni tanlaydi va faqat oʻsha vrach uning maʼlumotlarini koʻradi.
- Bot: `TELEGRAM_BOT_TOKEN` va `ADMIN_PHONES` serverdagi `/srv/neuroai/.env` da (oʻzgartirgach `pm2 reload neuroai`). Sayt ishga tushganda Telegram'ga oʻzi ulanib, xabarlarni kutadi (`src/lib/telegram/poll.ts`): webhook bu yerda ishlamaydi, Telegram'dan Oʻzbekistondagi serverga keladigan ulanishlar yoʻlda filtrlanadi. Yangi botning tavsiflari: kompyuterda `npm run bot:setup`.
- Bitta tokenni ikki joyda ishlatmang (masalan lokal `TELEGRAM_POLLING=on`): xabarlar ikkalasi oʻrtasida boʻlinib ketadi.
- Demo: `/kirish` dagi «Demo: bemor» va «Demo: vrach» namuna bemor va uning vrachini ochadi (parolsiz, 1 kunlik sessiya). Haqiqiy bemorlar demo vrachni tanlay olmaydi. Oʻchirish: `DEMO_LOGIN=off`.

## Bir martalik sozlash (2026-12-19, qilingan)

Avval sayt `neuroai.arkzone.uz` da edi; 2026-12-19 da u serverdan toʻliq olib tashlandi (nginx, sertifikat, baza) va NeuroAI `neuroai.com.uz` uchun noldan oʻrnatildi:

1. `/srv/neuroai/{releases,acme}` papkalari, [`ecosystem.config.cjs`](ecosystem.config.cjs) → `/srv/neuroai/`.
2. Postgres: `CREATE ROLE neuroai LOGIN PASSWORD …; CREATE DATABASE neuroai OWNER neuroai;`
3. `/srv/neuroai/.env` — tasodifiy baza paroli va `TTS_SIGNING_SECRET`, API kalitlari.
4. Birinchi `./scripts/deploy.sh` pm2 jarayonini yaratadi va `pm2 save` qiladi (server qayta yoqilsa ham ishga tushadi).
5. Avval faqat HTTP nginx konfiguratsiyasi, keyin
   `sudo certbot certonly --webroot -w /srv/neuroai/acme -d neuroai.com.uz -d www.neuroai.com.uz --cert-name neuroai.com.uz --deploy-hook "systemctl reload nginx"`,
   soʻng toʻliq [`nginx-neuroai.conf`](nginx-neuroai.conf).
6. Port `/srv/PORTS.md` ga, qisqa maʼlumot `/srv/README.md` ga yozilgan.
