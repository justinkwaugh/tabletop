// Paints the ground beside the map, one picture for each kind of land, from the middle of a hex of
// it. The picture repeats without a seam, and has less contrast than the hex so that goods and
// buttons stand out on it. Run it after changing the hex art:
//   node scripts/paint-grounds.mjs
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const IMAGES = fileURLToPath(new URL('../src/lib/images/', import.meta.url))

const SIZE = { width: 352, height: 200 }

// The part of a hex between its two upright sides, and the lawn between the towers of the city.
const MIDDLE = { left: 2, top: 106, ...SIZE }
const LAWN = { left: 72, top: 142, width: 208, height: 118 }

const GROUNDS = {
    woods: { hex: 'woods-01', contrast: 0.62 },
    pasture: { hex: 'pasture-02', contrast: 0.8 },
    rock: { hex: 'rock-01', contrast: 0.55 },
    mountain: { hex: 'mountain-02', contrast: 0.5 },
    desert: { hex: 'desert-03', contrast: 0.75 },
    sea: { hex: 'sea-04', contrast: 0.8 },
    polder: { hex: 'polder-01', contrast: 0.7 },
    'polder-wet': { hex: 'polder-wet-01', contrast: 0.7 },
    city: { hex: 'city', contrast: 0.8, part: LAWN }
}

async function paint(name, { hex, contrast, part = MIDDLE }) {
    const middle = await sharp(`${IMAGES}hexes/${hex}.webp`)
        .extract(part)
        .resize(SIZE)
        .removeAlpha()
        .png()
        .toBuffer()
    const { channels } = await sharp(middle).stats()
    const calm = await sharp(middle)
        .linear(
            channels.map(() => contrast),
            channels.map(({ mean }) => mean * (1 - contrast))
        )
        .toBuffer()
    const across = await sharp(calm).flop().toBuffer()
    const { width, height } = SIZE
    const row = await sharp({
        create: { width: width * 2, height, channels: 3, background: '#000' }
    })
        .composite([
            { input: calm, left: 0, top: 0 },
            { input: across, left: width, top: 0 }
        ])
        .png()
        .toBuffer()
    const below = await sharp(row).flip().toBuffer()
    await sharp({
        create: { width: width * 2, height: height * 2, channels: 3, background: '#000' }
    })
        .composite([
            { input: row, left: 0, top: 0 },
            { input: below, left: 0, top: height }
        ])
        .webp({ quality: 62, effort: 6 })
        .toFile(`${IMAGES}grounds/${name}.webp`)
}

mkdirSync(`${IMAGES}grounds`, { recursive: true })
await Promise.all(Object.entries(GROUNDS).map(([name, ground]) => paint(name, ground)))
