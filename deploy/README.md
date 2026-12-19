# Serverga joylash — https://neuroai.arkzone.uz

Sayt `46.8.194.85` serverida ishlaydi. Bu server boshqa loyihalar bilan umumiy, shuning uchun NeuroAI ularga tegmaydi: alohida papka, alohida port, alohida Postgres roli va bazasi, xotira chegarasi.

| Nima | Qayerda |
|---|---|
| Kod (relizlar) | `/srv/neuroai/releases/<vaqt>-<commit>/`, ishlayotgani — `/srv/neuroai/current` symlink |
| Jarayon | pm2 `neuroai`, `127.0.0.1:3230` (tashqaridan koʻrinmaydi), 600 MB dan oshsa qayta ishga tushadi |
| Sozlamalar | `/srv/neuroai/.env` (chmod 600) — `DATABASE_URL`, `OPENAI_*`, `GEMINI_*`, `TTS_SIGNING_SECRET`. Gitda yoʻq |
| Baza | PostgreSQL 18, baza `neuroai`, rol `neuroai`. Jadvallar va namuna maʼlumotlar birinchi ishga tushishda oʻzi yaratiladi |
| nginx | `/etc/nginx/sites-available/neuroai` = [`nginx-neuroai.conf`](nginx-neuroai.conf) |
| SSL | Let's Encrypt, webroot `/srv/neuroai/acme`, `certbot.timer` oʻzi yangilaydi va nginx'ni qayta yuklaydi |

## Yangilash

Oʻzgarishlarni commit qiling, keyin shu kompyuterdan:

```bash
./scripts/deploy.sh
```

Skript build'ni shu kompyuterda qiladi (serverda xotira kam), yangi reliz papkasiga yuklaydi, `current` ni unga oʻtkazadi va pm2'ni toʻxtovsiz qayta yuklaydi. Keyin `/api/status` va `/panel` javob berishini tekshiradi; javob boʻlmasa, avtomatik oldingi relizga qaytadi. Oxirgi 5 ta reliz saqlanadi.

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

## Bir martalik sozlash (qilingan)

1. `/srv/neuroai/{releases,acme}` papkalari, [`ecosystem.config.cjs`](ecosystem.config.cjs) → `/srv/neuroai/`.
2. Postgres: `CREATE ROLE neuroai LOGIN PASSWORD …; CREATE DATABASE neuroai OWNER neuroai;`
3. `/srv/neuroai/.env` — tasodifiy baza paroli va `TTS_SIGNING_SECRET`, API kalitlari.
4. Avval faqat HTTP nginx konfiguratsiyasi, keyin
   `sudo certbot certonly --webroot -w /srv/neuroai/acme -d neuroai.arkzone.uz --deploy-hook "systemctl reload nginx"`,
   soʻng toʻliq [`nginx-neuroai.conf`](nginx-neuroai.conf).
5. Birinchi `./scripts/deploy.sh` pm2 jarayonini yaratadi va `pm2 save` qiladi (server qayta yoqilsa ham ishga tushadi).
6. Port `/srv/PORTS.md` ga, qisqa maʼlumot `/srv/README.md` ga yozilgan.
