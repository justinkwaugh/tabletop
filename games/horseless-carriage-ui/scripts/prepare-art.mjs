// Cuts the published art, which is too large for the repository, down to the pictures the table uses,
// and lists them in src/lib/images/files.ts, since the UI bundle does not resolve import.meta.glob:
//   node scripts/prepare-art.mjs <folder of the published art>
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'
import sharp from 'sharp'

const SOURCE = process.argv[2]
if (!SOURCE) throw Error('Pass the folder of the published art')
const IMAGES = fileURLToPath(new URL('../src/lib/images/', import.meta.url))

const camel = (name) => name.replace(/-(\w)/g, (_match, letter) => letter.toUpperCase())
const folder = (name) => {
    rmSync(IMAGES + name, { recursive: true, force: true })
    mkdirSync(IMAGES + name, { recursive: true })
    return `${IMAGES}${name}/`
}

async function copyAll(from, to, { names, width, rename = camel, quality = 84 } = {}) {
    const files = readdirSync(`${SOURCE}/${from}`).filter(
        (file) => !names || names.test(file.replace(/\.\w+$/, ''))
    )
    await Promise.all(
        files.map(async (file) => {
            const picture = sharp(`${SOURCE}/${from}/${file}`)
            const { width: own } = await picture.metadata()
            await picture
                .resize({ width: Math.min(own, width ?? own) })
                .webp({ quality, alphaQuality: 90, effort: 6 })
                .toFile(`${to}${rename(file.replace(/\.\w+$/, ''))}.webp`)
        })
    )
}

// The gold lettering of the cover, cut out of its gray ground.
async function logo(file) {
    const { data, info } = await sharp(`${SOURCE}/box/cover.png`)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    const scale = info.width / 1000
    const area = {
        left: Math.round(85 * scale),
        top: Math.round(55 * scale),
        width: Math.round(835 * scale),
        height: Math.round(335 * scale)
    }
    const cut = Buffer.alloc(area.width * area.height * 4)
    for (let y = 0; y < area.height; y++) {
        for (let x = 0; x < area.width; x++) {
            const from = ((y + area.top) * info.width + x + area.left) * info.channels
            const [red, green, blue] = data.subarray(from, from + 3)
            const gold = Math.max(0, Math.min(1, ((red + green) / 2 - blue - 22) / 60))
            cut.set([red, green, blue, Math.round(gold * 255)], (y * area.width + x) * 4)
        }
    }
    await sharp(cut, { raw: { width: area.width, height: area.height, channels: 4 } })
        .resize({ width: Math.min(area.width, 240) })
        .webp({ quality: 86, alphaQuality: 90 })
        .toFile(file)
}

// The drawing on a station in the white line of a blueprint, on nothing.
async function blueprint(file) {
    const { data, info } = await sharp(`${IMAGES}stations/${file}`)
        .resize({ width: 260, withoutEnlargement: true })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    const shades = Array.from({ length: info.width * info.height }, (_unused, index) => {
        const [red, green, blue] = data.subarray(index * 3, index * 3 + 3)
        return (red * 0.3 + green * 0.59 + blue * 0.11) / 255
    })
    const middle = shades.toSorted((a, b) => a - b)[shades.length >> 1]
    // On a dark ground only what is darker still is drawn.
    const isDark = middle < 0.6 && /marketing|claxon|research/.test(file)
    const ink = isDark ? Math.max(0.16, middle * 0.72) : 0.62
    const drawing = Buffer.alloc(shades.length * 4)
    shades.forEach((shade, index) => {
        const alpha = Math.max(0, Math.min(1, (ink - shade) / Math.min(0.4, ink)))
        drawing.set([235, 244, 252, Math.round(alpha * 255)], index * 4)
    })
    await sharp(drawing, { raw: { width: info.width, height: info.height, channels: 4 } })
        .webp({ quality: 60, alphaQuality: 72, effort: 6 })
        .toFile(`${IMAGES}blueprints/${file}`)
}

const stations = folder('stations')
folder('blueprints')
const tokens = folder('tokens')
const tracks = folder('tracks')
const ground = folder('ground')
await Promise.all([
    copyAll('stations', stations),
    copyAll('departments', stations),
    copyAll('dealerships', stations),
    copyAll('mainlines', stations),
    copyAll('tracks', tracks, { quality: 82, width: 940 }),
    copyAll('tokens', tokens, { names: /^timecard-marker$/, width: 70 }),
    copyAll('boards', ground, { names: /^factory-floor(-addon)?-a$/, quality: 62 }),
    logo(`${ground}logo.webp`)
])
await Promise.all(readdirSync(stations).map(blueprint))
await sharp(`${SOURCE}/box/cover.png`)
    .resize({ width: 600 })
    .webp({ quality: 82 })
    .toFile(`${IMAGES}horseless-carriage-cover.webp`)

const listed = ['stations', 'blueprints', 'tokens', 'tracks', 'ground'].map((name) => ({
    name,
    files: readdirSync(IMAGES + name)
        .map((file) => file.replace(/\.webp$/, ''))
        .toSorted()
}))
const idOf = (name, file) => camel(`${name}-${file}`)
const source = [
    '// Written by scripts/prepare-art.mjs.',
    ...listed.flatMap(({ name, files }) =>
        files.map((file) => `import ${idOf(name, file)} from './${name}/${file}.webp'`)
    ),
    ...listed.map(
        ({ name, files }) =>
            `\nexport const ${name} = {${files.map((file) => `${file}: ${idOf(name, file)}`)}} as const`
    )
].join('\n')
const path = `${IMAGES}files.ts`
writeFileSync(path, await format(source, { ...(await resolveConfig(path)), filepath: path }))
