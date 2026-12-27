// Jak číst série, u kterých nestačí jít podle čísel dílů. Obecné rady k vydaným knihám, ne seznam toho, co má kdo doma.
// Každá rada má zdroj. Kde se doporučení liší, jsou tu obě varianty, první je výchozí.
// Kniha se pozná podle názvu. zvlast = skupiny na sobě nezávisí, dají se číst v libovolném pořadí.
// Skupina: [nadpis, knihy, popisek]. Kniha: název, nebo [název, poznámka].

const MAAS = ['Dvůr trnů a růží', 'Dvůr mlhy a hněvu', 'Dvůr křídel a zmaru', 'Dvůr mrazu a hvězd', 'Dvůr stříbrných plamenů'];
const MESTO = ['Rod země a krve', 'Rod nebes a dechu', ['Rod plamene a stínu', 'Potkávají se tu postavy z Dvorů.']];

export const NAVODY = [
  {
    serie: ['Úžasná Zeměplocha', 'Zeměplocha'],
    varianty: [{
      nazev: 'Po vnitřních sériích', zvlast: true,
      popis: 'Každá vnitřní série má svoje hrdiny a dá se číst samostatně. Uvnitř série drž pořadí, mezi sériemi můžeš přeskakovat. Sám Pratchett radil nezačínat úplně prvními knihami. Často se doporučuje začít Strážemi, Mortem nebo Soudnými sestrami.',
      zdroje: [['Terry Pratchett, cituje L-Space', 'https://wiki.lspace.org/Reading_Order'], ['rozdělení podle Libro.fm', 'https://blog.libro.fm/discworld-reading-order/']],
      skupiny: [
        ['Noční hlídka', ['Stráže! Stráže!', 'Muži ve zbrani', 'Nohy z jílu', 'Hrrr na ně!', 'Pátý elefant', 'Noční hlídka', 'Buch!', 'Šňupec'], 'Detektivky z Ankh-Morporku s velitelem Elániem. Dobré místo, kde začít.'],
        ['Smrť', ['Mort', 'Sekáč', 'Těžké melodično', 'Otec prasátek', 'Zloděj času'], 'Smrť, jeho učedník Mort a vnučka Zuzana. Dobré místo, kde začít.'],
        ['Čarodějky', [['Čaroprávnost', 'Z hlavních čarodějek je tu jen Bábi Zlopočasná, začít jde i Soudnými sestrami.'], 'Soudné sestry', 'Čarodějky na cestách', 'Dámy a pánové', 'Maškaráda', 'Carpe Jugulum'], 'Bábi Zlopočasná, Stařenka Oggová a jejich kolegyně z Lancre.'],
        ['Tonička Bolavá', ['Svobodnej národ', 'Klobouk s oblohou', 'Zimoděj', 'Obléknu si půlnoc', ['Pastýřská koruna', 'Poslední kniha celé Zeměplochy, nech si ji na konec.']], 'Mladá čarodějka z Křídy, psané i pro mladší čtenáře.'],
        ['Mrakoplaš a mágové', ['Barva kouzel', ['Lehké fantastično', 'Navazuje přímo na Barvu kouzel.'], 'Magický prazdroj', 'Erik', 'Zajímavé časy', 'Poslední kontinent', 'Poslední hrdina', ['Nevídaní akademikové', 'Hlavně o mázích z Neviditelné univerzity.']], 'Nejhorší mág na světě. Tady celá Zeměplocha začíná.'],
        ['Vlahoš von Rosret', ['Zaslaná pošta', 'Nadělat prachy', 'Pod parou'], 'Podvodník, který dostal na starost poštu, banku a železnici.'],
        ['Samostatné knihy', ['Pyramidy', 'Pohyblivé obrázky', 'Malí bohové', 'Pravda', 'Úžasný Mauric a jeho vzdělaní hlodavci', 'Podivný regiment'], 'Čti kdykoli, na ničem nezávisí. Na začátek se doporučují Malí bohové.'],
      ],
    }],
  },
  {
    serie: ['Z krve a popela', 'Z krve a popela/ Žár těla a ohně', 'Žár těla a ohně', 'Krev a popel'],
    varianty: [{
      nazev: 'Podle autorky',
      popis: 'Z krve a popela a Žár těla a ohně patří k sobě a mají se číst střídavě, tak jak vycházely. Děj obou řad se nakonec spojí.',
      zdroje: [['Jennifer L. Armentrout, její web', 'https://jenniferlarmentrout.com/faq/']],
      skupiny: [['', ['Z krve a popela', 'Království těla a ohně', 'Koruna z kostí a zlata', 'Ve stínu popela', 'Válka dvou královen', 'Světlo v plameni', 'Duše krve a popela', 'Oheň v těle', 'Zrozená z krve a popela', 'Bohyně krve a kostí']]],
    }],
  },
  {
    serie: ['Skleněný trůn'],
    varianty: [{
      nazev: 'Bez vyzrazení',
      popis: 'Krvavé ostří se odehrává před prvním dílem, ale prozrazuje věci, které si první tři díly schválně nechávají pro sebe. Proto až po Dědičce ohně.',
      zdroje: [['Business Insider', 'https://sg.news.yahoo.com/sarah-j-maas-fans-disagree-203818546.html']],
      skupiny: [['', ['Skleněný trůn', 'Půlnoční koruna', 'Dědička ohně', 'Krvavé ostří', 'Královna stínů', ['Říše bouří', 'Děj běží souběžně s Věží úsvitu, někdo je čte střídavě po kapitolách.'], 'Věž úsvitu', 'Království popela']]],
    }, {
      nazev: 'Podle času v příběhu',
      popis: 'Od začátku Celaenina příběhu. Část čtenářů to má radši, jen přijdeš o některá pozdější překvapení.',
      zdroje: [['část čtenářů, Business Insider', 'https://sg.news.yahoo.com/sarah-j-maas-fans-disagree-203818546.html'], ['The Works', 'https://www.theworks.co.uk/inspiration/book-inspiration/throne-of-glass-reading-order.html']],
      skupiny: [['', ['Krvavé ostří', 'Skleněný trůn', 'Půlnoční koruna', 'Dědička ohně', 'Královna stínů', ['Říše bouří', 'Děj běží souběžně s Věží úsvitu, někdo je čte střídavě po kapitolách.'], 'Věž úsvitu', 'Království popela']]],
    }],
  },
  {
    serie: ['Dvory', 'Dvůr trnů a růží', 'Půlměsíční město'],
    varianty: [{
      nazev: 'Dvory i Půlměsíční město',
      popis: 'Obě série se protnou ve třetím díle Půlměsíčního města. Čtenáři proto radí napřed pět Dvorů, pak Půlměsíční město a nakonec další Dvory. Povinné to není, šestý Dvůr jde pochopit i bez Půlměsíčního města.',
      zdroje: [['čtenáři, BookScouter', 'https://bookscouter.com/blog/crescent-city-series/'], ['Winter Is Coming', 'https://winteriscoming.net/do-you-have-to-read-throne-of-glass-crescent-city-before-acotar-6']],
      skupiny: [['', [...MAAS, ...MESTO, 'Dvůr roztříštěné harmonie', 'Dvůr zapomenuté melodie']]],
    }],
  },
  {
    serie: ['Duna'],
    varianty: [{
      nazev: 'Jak vycházely',
      popis: 'Napřed šest původních knih Franka Herberta. Knihy jeho syna vznikly později a počítají s tím, že původní Dunu znáš.',
      zdroje: [['Destructoid', 'https://www.destructoid.com/frank-herbert-dune-reading-order/']],
      skupiny: [
        ['Původní Duna', ['Duna', 'Spasitel Duny', 'Děti Duny', 'Božský imperátor Duny', 'Kacíři Duny', 'Kapitula: Duna']],
        ['Předehra k Duně', ['Atreidové', 'Harkonnenové', 'Corrinové']],
        ['Legendy Duny', ['Služebnický džihád', 'Křížová výprava strojů', 'Bitva o Corrin']],
        ['Závěr původní řady', ['Lovci Duny', 'Píseční červi Duny'], 'Navazují na Kapitulu, jde je číst i hned po ní.'],
      ],
    }, {
      nazev: 'Podle času v příběhu',
      popis: 'Od nejstarších událostí. Hodí se spíš na druhé čtení, začínáš slabšími předehrami a přijdeš o tajemství původní Duny.',
      zdroje: [['Destructoid', 'https://www.destructoid.com/frank-herbert-dune-reading-order/']],
      skupiny: [['', ['Služebnický džihád', 'Křížová výprava strojů', 'Bitva o Corrin', 'Atreidové', 'Harkonnenové', 'Corrinové', 'Duna', 'Spasitel Duny', 'Děti Duny', 'Božský imperátor Duny', 'Kacíři Duny', 'Kapitula: Duna', 'Lovci Duny', 'Píseční červi Duny']]],
    }],
  },
  {
    serie: ['Temné koruny', 'Tři temné koruny'],
    varianty: [{
      nazev: 'Bez vyzrazení',
      popis: 'Temné královny Fennbirnu jsou dvě novely z minulosti, ale prozrazují děj prvního dílu. Autorka radí přečíst napřed Tři temné koruny a nejspíš i Jeden temný trůn.',
      zdroje: [['Kendare Blake na Goodreads', 'https://www.goodreads.com/questions/1370600-in-what-order-are-we-supposed-to-read-the'], ['T. L. Branson', 'https://www.tlbranson.com/three-dark-crowns-series-order/']],
      skupiny: [['', ['Tři temné koruny', 'Jeden temný trůn', 'Temné královny Fennbirnu', 'Dvě temné vládkyně', 'Pět temných osudů']]],
    }],
  },
  {
    serie: ['Ďáblova noc'],
    varianty: [{
      nazev: 'S povídkami na svém místě',
      popis: 'Jeden svazek tu spojuje dvě povídky, které patří na různá místa série.',
      zdroje: [['číslování na Goodreads', 'https://www.goodreads.com/series/177464-devil-s-night']],
      skupiny: [['', ['Zvrácení', 'Temná touha', 'Hříšná posedlost', ['Konkláve & Ohňová noc', 'Konkláve přečti teď, Ohňovou noc až po Soumraku.'], 'Soumrak']]],
    }],
  },
  {
    serie: ['Vampýrská akademie', 'Pokrevní pouta'],
    varianty: [{
      nazev: 'Po vnitřních sériích',
      popis: 'Dvě série za sebou. Pokrevní pouta mají jinou hlavní hrdinku, ale navazují na konec Vampýrské akademie.',
      zdroje: [['Wikipedie', 'https://en.wikipedia.org/wiki/Bloodlines_(book_series)']],
      skupiny: [
        ['Vampýrská akademie', ['Vampýrská akademie', 'Mrazivý polibek', 'Stínem políbená', 'Krvavý slib', 'Spoutáni magií', 'Poslední oběť'], 'Příběh Rose.'],
        ['Pokrevní pouta', ['Pokrevní pouta', 'Zlatá lilie', 'Indigové kouzlo', 'Ohnivé srdce', 'Stříbrné stíny', 'Rubínový kruh'], 'Příběh alchymistky Sydney.'],
      ],
    }],
  },
  {
    serie: ['Kronika pozůstalých'],
    varianty: [{
      nazev: 'Po vnitřních sériích',
      popis: 'Zlodějský tanec a Zlodějská přísaha jsou samostatná dvojice z téhož světa. Pochopíš je i bez trilogie, ale vracejí se v nich její postavy, takže většina čtenářů radí začít trilogií.',
      zdroje: [['čtenáři na Goodreads', 'https://www.goodreads.com/questions/1260499-do-you-need-to-have-read-the-remnant']],
      skupiny: [['Kronika pozůstalých', ['Falešný polibek', 'Zrádné srdce', 'Temná krása']], ['Zlodějský tanec', ['Zlodějský tanec', 'Zlodějská přísaha']]],
    }],
  },
];

const klic = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const podleSerie = new Map(NAVODY.flatMap((n) => n.serie.map((s) => [klic(s), n])));
export const navod = (serie) => podleSerie.get(klic(serie)) || null;

// Rozdělí knihy podle vybrané varianty. Vrací skupiny [{ nadpis, popis, polozky: [{ nazev, pozn, poradi, b }] }],
// b chybí u knihy, která v knihovně není. Díly série, které návod nezná, zůstanou na konci, ať se nic neztratí.
export function rozdel(varianta, s, vse) {
  const zname = new Set(), podleNazvu = new Map();
  // Napřed knihy téhle série, ať stejně pojmenovaná cizí kniha nepřebije tu správnou.
  for (const b of [...s.dily, ...vse.filter((x) => navod(x.serie) === navod(s.klic))]) if (!podleNazvu.has(klic(b.nazev))) podleNazvu.set(klic(b.nazev), b);
  let n = 0;
  const skupiny = varianta.skupiny.map(([nadpis, knihy, popis = '']) => {
    if (varianta.zvlast) n = 0;
    return { nadpis, popis, polozky: knihy.map((k) => {
      const [nazev, pozn = ''] = [].concat(k), b = podleNazvu.get(klic(nazev));
      if (b) zname.add(b.id);
      return { nazev, pozn, poradi: ++n, b };
    }) };
  });
  const zbytek = s.dily.filter((b) => !zname.has(b.id));
  if (zbytek.length) skupiny.push({ nadpis: 'Další díly', popis: 'V doporučeném pořadí zatím nejsou.', polozky: zbytek.map((b) => ({ nazev: b.nazev, pozn: '', poradi: 0, b })) });
  return skupiny;
}
// Řady, ve kterých se hledá další díl na řadě: nezávislé vnitřní série každá zvlášť, jinak všechno za sebou.
export function rady(varianta, s, vse) {
  const sk = rozdel(varianta, s, vse).map((x) => x.polozky.map((p) => p.b).filter(Boolean));
  return varianta.zvlast ? sk : [sk.flat()];
}
