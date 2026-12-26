// Anek Tamil (SIL Open Font License) carries both Tamil and Latin, so engraved legends and screens share one voice.
import ta from '@fontsource-variable/anek-tamil/files/anek-tamil-tamil-wght-normal.woff2'; import la from '@fontsource-variable/anek-tamil/files/anek-tamil-latin-wght-normal.woff2';
export async function loadFonts() {
  for (const [src, unicodeRange] of [[ta, 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC'], [la, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215']]) { const f = new FontFace('Anek Tamil', `url(${src})`, { weight: '100 800', unicodeRange }); document.fonts.add(await f.load()); }
}
