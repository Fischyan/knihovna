# Knihovna

Domácí knihovna do telefonu i počítače: hledání, série, stavy čtení pro dva lidi, nákupní seznam a sken čárového kódu. Funguje i bez signálu.

V tomhle repozitáři je jen prázdná appka. **Žádné knihy, ceny ani stavy čtení tu nejsou.** Ty drží Google tabulka majitele a appka je načte až po otevření soukromého odkazu.

- `index.html`, `app.css`, `js/`: appka bez sestavování, nasazuje ji GitHub Pages z větve `gh-pages` (`git push origin main main:gh-pages`)
- `js/poradi.js`: rady, jak číst série se složitějším pořadím, vždy se zdrojem (obecné, neříkají nic o tom, co majitel má)
- `sw.js`: ukládá appku do zařízení; při každé změně souborů zvedni `VERZE`
- `skript/Kod.gs`: Apps Script k tabulce (úložiště, zálohy k obnovení, dohledání podle ISBN, ceny v e-shopech, hodnocení čtenářů, podklady k textům na vyžádání (shrnutí komentářů a celý příběh píše do skrytého listu Claude, až si o ně člověk řekne, pokyny v `skript/zadani-textu.md`) automatika na pozadí a nové díly anglických sérií i jejich odbočky z tabulek na anglické Wikipedii (naše řada se pozná podle ISBN, odbočky se jen ukážou a doplní na klepnutí): časový spouštěč volá každou hodinu `naPozadi`)
- `vendor/`: čtečka kódů [zbar-wasm](https://github.com/undecaf/zbar-wasm) (LGPL 2.1), použije se tam, kde ji nemá prohlížeč
- Zahraniční knihy hledá appka sama v Open Library (`najdiCizi` v `js/app.js`), bere vydání, které sedí na hledaný text, ne původní název díla.
- `js/fotky.js`: dohledání knih z fotek po dávkách a jejich průběžné ukládání (IndexedDB `knihovna-fotky`), po zavření appky se naváže.
- `js/cteni.js`, `vendor/cteni/`: čtení hřbetů z fotky přímo v zařízení. Modely [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv6 small (Apache 2.0, převod do ONNX z [RapidOCR](https://github.com/RapidAI/RapidOCR)) počítá [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT). `znaky.json` jsou jen česká a příbuzná písmena ze slovníku modelu. Stáhnou se při první fotce a zůstanou v zařízení. Po výměně modelů zvedni `SKLAD` v `js/cteni.js`
- `vendor/qrcode.js`: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), kód pro propojení dalšího telefonu

Zkoušky: `npm test`
