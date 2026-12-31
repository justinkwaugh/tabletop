// Writes images/cardUrls.generated.ts: the face image of each card, by card id.
// The faces are the 1909 Rider–Waite–Smith "Roses & Lilies" scans (public domain), cut to the
// board's 7:12 card and encoded as WebP outside the repository. Strength, the Hermit and Death
// are mirrored, so the coins in the top left corner do not cover their figures; their numerals,
// names and Smith's monograms are laid back as printed. The Wands and Pentacles are named Rods and
// Coins, in the deck's own letters (reletter-cards.py). Rerun after changing the files.
import { readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'

const imagesDir = fileURLToPath(new URL('../src/lib/images/cards/', import.meta.url))
const target = fileURLToPath(new URL('../src/lib/images/cardUrls.generated.ts', import.meta.url))
const suits = ['cups', 'coins', 'swords', 'rods']
const names = [
    ...Array.from({ length: 22 }, (_, major) => `major-${String(major).padStart(2, '0')}`),
    ...suits.flatMap((suit) =>
        Array.from({ length: 14 }, (_, rank) => `${suit}-${String(rank + 1).padStart(2, '0')}`)
    )
]
const present = new Set(readdirSync(imagesDir))
for (const name of names) {
    if (!present.has(`${name}.webp`)) throw Error(`Missing card face ${name}.webp`)
}
const lines = [
    '// Written by scripts/write-card-urls.mjs: each card face, by card id. Do not edit.',
    ...names.map((name, id) => `import card${id} from './cards/${name}.webp'`),
    '',
    `export const CARD_URLS: readonly string[] = [${names.map((_, id) => `card${id}`).join(', ')}]`,
    ''
]
const options = await prettier.resolveConfig(target)
writeFileSync(target, await prettier.format(lines.join('\n'), { ...options, filepath: target }))
