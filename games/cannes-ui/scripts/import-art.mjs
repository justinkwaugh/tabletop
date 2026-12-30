// Makes the pictures in src/lib/images from the scans of the printed game, which git leaves out. Put them
// in the folder scans beside this package's sources first, then: node scripts/import-art.mjs
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'
import sharp from 'sharp'
import { cutStills, drawItems } from './item-art.mjs'

const source = fileURLToPath(new URL('../scans', import.meta.url))
const IMAGES = fileURLToPath(new URL('../src/lib/images/', import.meta.url))
for (const folder of ['tiles', 'items', 'stills']) mkdirSync(IMAGES + folder, { recursive: true })

const HEX = { width: 400, height: 463 }

const hexes = readdirSync(`${source}/hexes`)
    .map((file) => file.replace(/\.png$/, ''))
    // A second, smaller scan of another tile, and the back, which the game never shows.
    .filter((name) => name !== 'party-3-invites' && name !== 'hex-back')

async function tile(name) {
    const isCannes = name === 'promenade'
    const width = HEX.width * (isCannes ? 2 : 1)
    await sharp(`${source}/hexes/${name}.png`)
        .resize({ width, height: HEX.height, fit: 'fill' })
        .webp({ quality: 80, effort: 6 })
        .toFile(`${IMAGES}tiles/${name}.webp`)
}

await Promise.all([
    ...hexes.map(tile),
    drawItems(source, `${IMAGES}items`),
    cutStills(source, `${IMAGES}stills`),
    sharp(`${source}/tokens/cigar.png`)
        .resize({ width: 240 })
        .webp({ quality: 85, effort: 6 })
        .toFile(`${IMAGES}cigar.webp`),
    sharp(`${source}/box/cover-front.jpg`).webp({ quality: 88 }).toFile(`${IMAGES}cover.webp`)
])

// Every picture is imported one by one because the UI bundle does not resolve import.meta.glob.
const identifierOf = (folder, name) =>
    `${folder}-${name}`.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
const listed = ['tiles', 'items', 'stills'].map((folder) => ({
    folder,
    names: readdirSync(IMAGES + folder)
        .map((file) => file.replace(/\.webp$/, ''))
        .toSorted()
}))
const text = [
    '// Written by scripts/import-art.mjs.',
    ...listed.flatMap(({ folder, names }) =>
        names.map((name) => `import ${identifierOf(folder, name)} from './${folder}/${name}.webp'`)
    ),
    '',
    ...listed.map(({ folder, names }) => {
        const entries = names.map((name) => `['${name}', ${identifierOf(folder, name)}]`)
        return `export const ${folder.toUpperCase()}: ReadonlyMap<string, string> = new Map([${entries}])\n`
    })
].join('\n')
const path = `${IMAGES}artFiles.ts`
writeFileSync(path, await format(text, { ...(await resolveConfig(path)), filepath: path }))
