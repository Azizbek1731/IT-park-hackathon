# Serverga joylash — https://neuroai.com.uz

Sayt `46.8.194.85` serverida ishlaydi. Bu server boshqa loyihalar bilan umumiy, shuning uchun NeuroAI ularga tegmaydi: alohida papka, alohida port, alohida Postgres roli va bazasi, xotira chegarasi.

| Nima | Qayerda |
|---|---|
| Domen | `neuroai.com.uz`; `www.neuroai.com.uz` va HTTP asosiy domenga 301. DNS (ahost.uz): `@` A → `46.8.194.85`, `www` CNAME → `neuroai.com.uz` |
| Kod (relizlar) | `/srv/neuroai/releases/<vaqt>-<commit>/`, ishlayotgani — `/srv/neuroai/current` symlink |
| Jarayon | pm2 `neuroai`, `127.0.0.1:3230` (tashqaridan koʻrinmaydi), 600 MB dan oshsa qayta ishga tushadi |
| Sozlamalar | `/srv/neuroai/.env` (chmod 600) — `DATABASE_URL`, `OPENAI_*`, `GEMINI_*`, `TTS_SIGNING_SECRET`. Gitda yoʻq |
| Baza | PostgreSQL 18, baza `neuroai`, rol `neuroai`. Jadvallar va namuna maʼlumotlar birinchi ishga tushishda oʻzi yaratiladi |
| nginx | `/etc/nginx/sites-available/neuroai` = [`nginx-neuroai.conf`](nginx-neuroai.conf) |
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

## Xavfsizlik

- API kalitlari faqat serverdagi `/srv/neuroai/.env` da; build va relizlarda `.env` fayllar yoʻq.
- AI soʻrovlari (`/api/ai`, `/api/live`, `/api/tts`, `/api/stt`, `/api/transcribe`) nginx'da IP boʻyicha minutiga 30 ta bilan cheklangan — begona odam kalitlar hisobidan koʻp sarflay olmaydi. Oshsa `429` qaytadi.
- HTTPS majburiy (HSTS); `Permissions-Policy` mikrofon va kamerani faqat shu saytga beradi.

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
