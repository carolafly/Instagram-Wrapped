import type { RawData, Vibe, VibeSource } from './types';

/*
 * "Your vibe": themes that keep showing up across what you saved (collection
 * names), what you searched for, and the reels you asked to see more of.
 *
 * Meta's exports don't say what a post is about, so this matches words against a
 * small keyword list per theme, in English, Spanish and German. A keyword of 5+
 * letters also matches longer words that start with it ("receta" → "recetas");
 * shorter ones, and ones marked with "!", must match exactly, to avoid false hits
 * ("essen!" is food, "essentials" isn't; "plant!" isn't "plantilla"). Place names count as
 * Travel only in collection names and searches, not in captions. Accents are ignored.
 */

const THEMES: [name: string, words: string][] = [
  ['Food', 'food foodie foodporn recipe recipes receta rezept cook cooking cocinar cocina kochen koch bake baking baker hornear backen dessert postre postres cake cakes tarta pastel kuchen pasta pizza brunch breakfast desayuno fruhstuck dinner cena lunch almuerzo coffee cafe kaffee vegan vegano vegetarian restaurant snack snacks salad ensalada salat soup sopa suppe bread chocolate schokolade meal meals comida comer! essen! sushi ramen tacos taco burger cookies galletas matcha wine vino wein cocktail coctel drinks bebidas tapas paella airfryer mealprep yummy delicious delicioso lecker sabroso foodstagram'],
  ['Travel', 'travel traveling travelling viaje viajes viajar reise reisen trip trips vacation vacaciones urlaub holiday holidays hotel hotels flight flights vuelo vuelos flug beach beaches playa playas strand island isla insel backpacking wanderlust roadtrip destination destino itiner turismo tourism interrail'],
  ['Fashion', 'fashion moda mode outfit outfits ootd style styling estilo streetwear dress dresses vestido vestidos kleid shoes zapatos schuhe sneakers jacket chaqueta jacke jeans vintage thrift thrifting wardrobe armario closet handbag bolso tasche jewelry joyas schmuck lookbook clothes ropa kleidung knitwear'],
  ['Beauty', 'makeup maquillaje skincare beauty belleza nails nagel nageldesign hair hairstyle hairstyles cabello pelo peinado peinados frisur frisuren haare lipstick labial perfume parfum fragrance manicure cosmetics serum lashes pestanas'],
  ['Fitness', 'fitness workout workouts entreno entrenamiento training gym pilates running runner correr laufen marathon maraton crossfit exercise ejercicio ejercicios muscle musculo cardio cycling ciclismo hiit lifting bodybuilding calisthenics'],
  ['Wellness', 'yoga meditation meditacion mindfulness wellness bienestar selfcare autocuidado mentalhealth therapy terapia anxiety ansiedad healthy saludable gesund nutrition nutricion ernahrung health gesundheit journaling breathwork motivation motivacion habits habitos productivity productividad'],
  ['Home & decor', 'home hogar interior interiors interiordesign decor deco decoracion homedecor furniture muebles mobel apartment apartamento wohnung livingroom bedroom dormitorio organization organizacion organizing cleaning chores limpieza renovation reforma ikea'],
   ['Plants', 'plant! plants planta! plantas pflanze pflanzen garden gardening jardin jardineria garten flower flowers flores blumen succulents houseplants huerto'],
  ['Pets & animals', 'cat cats gato gatos katze katzen kitten kittens gatito dog dogs perro perros perrito hund hunde puppy puppies cachorro welpe pet pets mascota mascotas haustier animal animals animales tier tiere horse horses caballo caballos pferd pferde bird birds pajaros vogel bunny conejo hamster wildlife'],
  ['Comedy', 'meme memes funny gracioso graciosa lustig comedy comedia humor humour joke jokes chiste chistes witz witze lol jaja jajaja jajaj haha hahaha hahah prank standup divertido'],
  ['Music', 'music musica musik song songs cancion canciones lied lieder concert concierto konzert festival playlist guitar guitarra gitarre piano singer cantante band dj vinyl vinilo spotify rap hiphop reggaeton techno kpop album lyrics letra'],
  ['Dance', 'dance dancing dancer baile bailar bailando tanz tanzen bachata choreo choreography coreografia ballet'],
  ['Art & design', 'art arte kunst design diseno illustration ilustracion drawing dibujo dibujos zeichnung painting pintura malerei sketch boceto graphicdesign typography tipografia architecture arquitectura architektur museum museo artist artista creative creativo ceramics ceramica keramik tattoo tattoos tatuaje tatuajes'],
  ['Photography', 'photo photos photography photographer fotografia fotografie camera camara kamera lightroom presets portrait retrato editing edicion videography'],
  ['Film & TV', 'movie movies pelicula peliculas cine kino series netflix tvshow anime manga marvel disney actor actriz trailer cinema'],
  ['DIY & crafts', 'diy craft crafts manualidades basteln knitting crochet ganchillo tejer stricken sewing coser nahen embroidery bordado handmade hechoamano upcycling pottery'],
  ['Books & learning', 'book books libro libros buch bucher reading lectura lesen booktok bookstagram novel novela author autor poetry poesia learn learning aprender lernen language idioma sprache english ingles study estudiar studium science ciencia wissenschaft history geschichte psychology psicologia philosophy filosofia education educacion'],
  ['Tech', 'tech technology tecnologia technik coding programming programacion developer software chatgpt iphone apple android gadget gadgets computer ordenador laptop ai! app! apps! nocode'],
  ['Gaming', 'gaming gamer videogame videogames videojuego videojuegos playstation xbox nintendo minecraft fortnite zelda pokemon twitch esports'],
  ['Sports', 'football futbol fussball soccer basketball baloncesto nba tennis tenis padel golf formula1 rugby nfl skiing esqui surf surfing skate skateboarding climbing escalada klettern olympics sport sports deporte deportes realmadrid barca champions laliga'],
  ['Outdoors', 'nature naturaleza natur! hiking senderismo wandern mountain mountains montana montanas berge camping acampada outdoor outdoors sunset atardecer ocean meer lake lago forest bosque wald adventure aventura abenteuer landscape paisaje'],
  ['Cars', 'car cars coche coches carro! carros auto autos motorcycle moto motos porsche bmw tesla ferrari supercar supercars'],
  ['Family', 'baby babies bebe bebes mom moms mama mum momlife mother madre mutter dad papa father padre vater parenting maternidad crianza toddler kids ninos kinder pregnancy embarazo schwanger family familia familie'],
  ['Weddings', 'wedding weddings boda bodas hochzeit bride novia braut engagement compromiso bridal bachelorette invitada despedida'],
  ['Money & career', 'money dinero geld finance finanzas finanzen investing inversion inversiones budget presupuesto career karriere business negocio negocios entrepreneur emprendedor emprendimiento marketing startup trabajo arbeit linkedin sidehustle crypto'],
];

// Countries, regions and cities (English, Spanish and local names). Travel, but only
// in collection names and searches: in a caption, a place is often just where the creator lives.
const PLACES = new Set(
  (
    'albania andorra argentina armenia australia austria belgium belgica bolivia bosnia brazil brasil bulgaria cambodia camboya ' +
    'canada chile china colombia croatia croacia cuba cyprus chipre czechia chequia denmark dinamarca ecuador egypt egipto ' +
    'estonia finland finlandia france francia germany alemania deutschland greece grecia guatemala honduras hungary hungria ' +
    'iceland islandia india indonesia ireland irlanda israel italy italia japan japon kenya korea corea latvia letonia lebanon ' +
    'libano lithuania lituania luxembourg malaysia malta mexico montenegro morocco marruecos nepal netherlands holanda ' +
    'nicaragua norway noruega panama paraguay peru philippines filipinas poland polonia portugal romania rumania scotland ' +
    'escocia serbia singapore slovakia slovenia eslovenia spain espana sweden suecia switzerland suiza tanzania thailand ' +
    'tailandia tunisia tunez turkey turquia ukraine uruguay usa vietnam venezuela wales zealand zelanda ' +
    'tromso lofoten pirineos pyrenees alps alpes dolomites dolomitas tuscany toscana provence andalucia valencia sevilla granada ' +
    'malaga mallorca ibiza menorca canarias tenerife asturias galicia cantabria bilbao porto lisbon lisboa paris london londres ' +
    'rome roma milan milano venice venecia florence florencia amsterdam berlin munich vienna viena prague praga budapest ' +
    'copenhagen stockholm oslo reykjavik dubrovnik athens atenas istanbul marrakech cairo dubai tokyo kyoto osaka seoul bangkok ' +
    'bali sydney newyork nyc california hawaii miami cancun tulum cusco patagonia lapland laponia scandinavia escandinavia ' +
    'europe europa asia africa caribbean caribe madrid barcelona'
  ).split(' '),
);
// Two regional-indicator letters make a flag emoji.
const FLAG = /[\u{1F1E6}-\u{1F1FF}]{2}/u;

const EXACT = new Map<string, string>();
const PREFIX: [string, string][] = [];
for (const [name, words] of THEMES) {
  for (const w of words.split(' ')) {
    if (w.endsWith('!')) EXACT.set(w.slice(0, -1), name);
    else if (w.length >= 5) PREFIX.push([w, name]);
    else EXACT.set(w, name);
  }
}
// Longest keywords first, so "cocinar" wins over a shorter clash.
PREFIX.sort((a, b) => b[0].length - a[0].length);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The themes a piece of text touches, each once. `places`: count place names and flags as Travel. */
export function themesOf(text: string, places = false): Set<string> {
  const out = new Set<string>();
  if (places && FLAG.test(text)) out.add('Travel');
  for (const w of words(text)) {
    if (places && PLACES.has(w)) {
      out.add('Travel');
      continue;
    }
    const exact = EXACT.get(w);
    if (exact) {
      out.add(exact);
      continue;
    }
    if (w.length < 5) continue;
    for (const [prefix, name] of PREFIX) {
      if (w.startsWith(prefix)) {
        out.add(name);
        break;
      }
    }
  }
  return out;
}

/** Each theme's share of one source, so a big source doesn't drown out a small one. */
function shares(items: { text: string; weight: number }[], places = false): Map<string, number> {
  const totals = new Map<string, number>();
  let sum = 0;
  for (const { text, weight } of items) {
    for (const theme of themesOf(text, places)) {
      totals.set(theme, (totals.get(theme) ?? 0) + weight);
      sum += weight;
    }
  }
  for (const [k, v] of totals) totals.set(k, v / sum);
  return totals;
}

const MAX_THEMES = 5;

export function computeVibe(d: RawData): Vibe {
  const bySource: [VibeSource, Map<string, number>][] = [
    // A collection counts more the more you've saved into it.
    ['saved', shares(d.collections.map((c) => ({ text: c.name, weight: 1 + Math.log2(1 + c.items) })), true)],
    ['searches', shares(d.searches.map((text) => ({ text, weight: 1 })), true)],
    ['reels', shares(d.seeMore.map((text) => ({ text, weight: 1 })))],
  ];

  const scores = new Map<string, { score: number; from: VibeSource[] }>();
  for (const [source, themeShares] of bySource) {
    for (const [theme, share] of themeShares) {
      const s = scores.get(theme) ?? { score: 0, from: [] };
      s.score += share;
      s.from.push(source);
      scores.set(theme, s);
    }
  }
  // Commonalities first: a theme found in two or three places beats a theme found in one.
  const themes = [...scores]
    .map(([name, s]) => ({ name, from: s.from, rank: s.score * (1 + 0.75 * (s.from.length - 1)) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, MAX_THEMES)
    .map(({ name, from }) => ({ name, from }));

  // Older exports have Instagram's own topic list; use it to fill in.
  for (const topic of d.adTopics) {
    if (themes.length >= MAX_THEMES) break;
    if (!themes.some((t) => t.name.toLowerCase() === topic.toLowerCase())) themes.push({ name: topic, from: ['instagram'] });
  }
  // Still thin: show your own biggest collection names as they are.
  if (themes.length < 2) {
    const own = [...d.collections].sort((a, b) => b.items - a.items).map((c) => c.name.trim());
    for (const name of own) {
      if (themes.length >= 3) break;
      if (name && name.length <= 24 && !themes.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
        themes.push({ name, from: ['saved'] });
      }
    }
  }

  // Not your vibe: themes you asked to see less of clearly more often than more of.
  const top = new Set(themes.map((t) => t.name));
  const lessCounts = new Map<string, number>();
  const unthemed: string[] = [];
  for (const text of d.seeLess) {
    const found = themesOf(text);
    if (found.size) for (const t of found) lessCounts.set(t, (lessCounts.get(t) ?? 0) + 1);
    // Short labels (see-less topics, ad categories) are fine to show as they are; captions aren't.
    else if (text.length <= 30) unthemed.push(text);
  }
  const moreCounts = new Map<string, number>();
  for (const text of d.seeMore) for (const t of themesOf(text)) moreCounts.set(t, (moreCounts.get(t) ?? 0) + 1);
  const lessShare = (n: number) => n / Math.max(1, d.seeLess.length);
  const moreShare = (name: string) => (moreCounts.get(name) ?? 0) / Math.max(1, d.seeMore.length);
  const notVibe = [...lessCounts]
    .filter(([name, n]) => !top.has(name) && lessShare(n) > 2 * moreShare(name))
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  for (const label of unthemed) if (!notVibe.some((n) => n.toLowerCase() === label.toLowerCase())) notVibe.push(label);

  const sources: VibeSource[] = [];
  if (d.collections.length) sources.push('saved');
  if (d.searches.length) sources.push('searches');
  if (d.seeMore.length) sources.push('reels');
  if (!sources.length && d.adTopics.length) sources.push('instagram');

  return { themes, notVibe: notVibe.slice(0, 3), sources };
}
