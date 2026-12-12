# AMOR FATI download page

Statik landing page va APK direct download. Ishga tushadigan sahifa uchta yengil fayldan iborat: `index.html`, `styles.css`, `app.js`. Uchalasining jami hajmi 50 KB dan kam; build va runtime kutubxonasi kerak emas.

`src/app.js` — tahrirlash uchun o‘qilishi qulay manba. `CONFIG` shu fayl tepasida turadi. O‘zgartirgandan so‘ng ishlab chiqarish JS’ini yangilash:

```sh
npx --yes esbuild@0.25.12 src/app.js --minify --target=es2022 --outfile=app.js
```

## Mahalliy ko‘rish

Bu papkada `python -m http.server 8000` ishga tushirib `http://localhost:8000` ni oching.

## Ixtiyoriy media

- `assets/gameplay.mp4` qo‘shilsa, sahifa telefon ramkasida videoni ko‘rsatadi. Fayl bo‘lmasa, `assets/poster.jpg` qoladi.
- `assets/og-cover.jpg` ulashish preview’i, `assets/icon.png` favicon uchun.
- VirusTotal va Uptodown havolalari `src/app.js` dagi `CONFIG`da bo‘sh bo‘lsa ko‘rsatilmaydi.

APK GitHub Releases API’dan olinadi va 15 daqiqa `localStorage`da keshlanadi. GitHub API ishlamasa, zaxira versiya va URL ishlaydi. Cookie va tashqi QR API ishlatilmaydi.
