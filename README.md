# Chess Game Review

Shaxmat partiyalaringizni o'z kompyuteringizda bepul tahlil qiladigan ilova. Baholarni brauzerda ishlaydigan Stockfish hisoblaydi.

![Game Review](docs/review.png)

## Imkoniyatlar

- **Game Review:** har bir yurishga belgi (Brilliant, Great, Best, Miss, Blunder va boshqalar), aniqlik foizi, ustunlik grafigi va eng yaxshi yurish.
- **Analysis:** jonli Stockfish, 2–5 ta davom, variantlar daraxti, pozitsiya qo'yish, PGN va FEN yuklash, tahlilni saqlash.
- **Partiya yuklash:** chess.com foydalanuvchi nomi orqali yoki PGN matni bilan.
- Donalarni surish, animatsiyalar va haqiqiy shaxmat donalari ovozlari. Telefon o'lchamiga ham moslashadi.

## Ishga tushirish

[Node.js](https://nodejs.org) 20 yoki undan yangi versiyasi kerak. Boshqa hech narsa o'rnatilmaydi.

- **Windows:** `start.bat` faylini ikki marta bosing.
- **Boshqa tizimlar:** `node server.mjs` ni ishga tushirib, <http://localhost:5173> ni oching.

Testlar: `npm test`

## Tugmalar

| Tugma | Vazifasi |
| --- | --- |
| `←` `→` | Oldingi va keyingi yurish |
| `Home` `End` | Partiya boshi va oxiri |
| `Probel` | Keyingi muhim lahza (Review) yoki eng yaxshi yurish (Analysis) |
| `P` `F` `M` | Avtomatik o'ynatish, doskani aylantirish, ovoz |

O'z dona yoki ovoz fayllaringizni `app/custom` papkasiga qo'yishingiz mumkin, nomlari `OQING.txt` da yozilgan.

## Litsenziya

Loyiha [GPL-3.0](LICENSE) asosida tarqatiladi, chunki tarkibida Stockfish bor. Foydalanilgan ishlar:

| Qism | Muallif | Litsenziya |
| --- | --- | --- |
| [Stockfish.js 19](https://github.com/nmrugg/stockfish.js) | Stockfish jamoasi, Nathan Rugg | GPL-3.0 |
| [chess.js](https://github.com/jhlywa/chess.js) | Jeff Hlywa | BSD-2-Clause |
| Debyutlar ro'yxati ([chess-openings](https://www.npmjs.com/package/chess-openings)) | paket mualliflari | WTFPL |
| Ovozlar ([manbalar](app/sounds/MANBALAR.txt)) | JJTaynos, IENBA, MattyCauldron | CC0 1.0 |

Bu mustaqil loyiha, chess.com bilan bog'liq emas.
