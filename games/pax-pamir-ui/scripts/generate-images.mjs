// Cuts and composes everything in ../src/lib/images from the published art of Pax Pamir.
// node scripts/generate-images.mjs <art folder> [group ...]   Needs ImageMagick and poppler.
import { execFile, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const [, , ART, ...only] = process.argv
if (!ART) throw Error('Say where the art is')
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'images')
const TMP = mkdtempSync(join(tmpdir(), 'pax-pamir-'))
process.on('exit', () => rmSync(TMP, { recursive: true, force: true }))
// Each convert is one of many side by side, so it keeps to one thread.
process.env.MAGICK_THREAD_LIMIT = '1'
const run = promisify(execFile)
const WEBP = (quality) => ['-strip', '-quality', String(quality), '-define', 'webp:method=6']

const jobs = []
const convert = (args, file) => jobs.push(() => run('convert', [...args, join(OUT, file)]))
const now = (args) => execFileSync('convert', args)
const front = (id) => join(ART, 'cards', 'fronts', `${String(id).padStart(3, '0')}.webp`)
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index)

// A printed card is 600 pixels wide with a white margin around it, half as wide again as shown.
const TRIM = ['-crop', '572x857+14+14', '+repage']

const groups = {
    cards() {
        for (const id of range(1, 93)) {
            convert([front(id), ...TRIM, ...WEBP(80)], `cards/${id}.webp`)
        }
        convert([front(99), ...TRIM, ...WEBP(80)], 'cards/topple.webp')
        for (const [id, name] of [
            [112, 'british'],
            [113, 'russian'],
            [114, 'afghan']
        ]) {
            convert([front(id), ...TRIM, ...WEBP(80)], `favors/${name}.webp`)
        }
    },
    vignettes() {
        for (const id of range(1, 93)) {
            convert(
                [front(id), '-crop', '412x172+175+156', '+repage', ...WEBP(78)],
                `vignettes/${id}.webp`
            )
        }
        convert(
            [front(99), '-crop', '572x330+14+14', '+repage', '-resize', '430x', ...WEBP(80)],
            'vignettes/topple.webp'
        )
    },
    portraits() {
        const boxes = [
            [107, '250x250+120+12', 'purple'],
            [108, '250x250+180+12', 'orange'],
            [109, '250x250+165+12', 'black'],
            [110, '250x250+195+14', 'yellow'],
            [111, '250x250+110+12', 'white']
        ]
        for (const [id, box, name] of boxes) {
            convert(
                [front(id), '-crop', box, '+repage', '-resize', '96x', ...WEBP(82)],
                `portraits/${name}.webp`
            )
        }
    },
    wazirs() {
        const wazir = (asset) =>
            join(ART, 'expansion', 'khyber-knives', 'cards', 'fronts', `${asset}.webp`)
        // The card, and a box around the head and shoulders clear of the words beside them.
        const boxes = [
            [55, 'transcaspian', '176x176+178+314'],
            [56, 'punjab', '176x176+180+320'],
            [57, 'kabul', '176x176+172+309'],
            [58, 'kandahar', '176x176+178+280'],
            [59, 'herat', '176x176+170+318'],
            [60, 'persia', '176x176+184+301']
        ]
        for (const [asset, region, box] of boxes) {
            convert([wazir(asset), ...WEBP(82)], `wazirs/${region}.webp`)
            convert(
                [wazir(asset), '-crop', box, '+repage', ...WEBP(84)],
                `wazirs/${region}-portrait.webp`
            )
        }
    },
    // The other 54 cards of Khyber Knives, 493 pixels wide and without a margin.
    khyber() {
        const PEOPLE = [16, 19, 34, 43, 49, 50, 53]
        const LAST_HEADLINE = 22
        // Where the picture under the arch of a capability is best cut, down from the top.
        const ARCH = 270
        const arches = new Map([
            [23, 190],
            [25, 370],
            [26, 340],
            [31, 360],
            [33, 300],
            [37, 365],
            [40, 370],
            [42, 320],
            [44, 190],
            [45, 185],
            [47, 180]
        ])
        for (const asset of range(1, 54)) {
            const number = String(asset).padStart(2, '0')
            const file = join(
                ART,
                'expansion',
                'khyber-knives',
                'cards',
                'fronts',
                `${number}.webp`
            )
            const box = PEOPLE.includes(asset)
                ? '355x148+139+122'
                : asset <= LAST_HEADLINE
                  ? '368x150+59+158'
                  : `352x184+68+${arches.get(asset) ?? ARCH}`
            convert([file, ...WEBP(80)], `cards/${asset + 193}.webp`)
            convert([file, '-crop', box, '+repage', ...WEBP(78)], `vignettes/${asset + 193}.webp`)
        }
    },
    icons() {
        for (const mode of ['military', 'intelligence', 'political', 'economic']) {
            convert(
                [join(ART, 'icons', `suit-${mode}.webp`), ...WEBP(90)],
                `icons/mode-${mode}.webp`
            )
            convert(
                [join(ART, 'icons', `star-${mode}.webp`), '-resize', '48x', ...WEBP(90)],
                `icons/star-${mode}.webp`
            )
        }
    },
    regimes() {
        for (const [id, mode] of [
            [103, 'military'],
            [104, 'intelligence'],
            [105, 'political'],
            [106, 'economic']
        ]) {
            convert(
                [front(id), '-crop', '572x236+14+632', '+repage', ...WEBP(80)],
                `regimes/${mode}.webp`
            )
        }
    },
    map() {
        const board = join(ART, 'board', 'board.webp')
        const small = join(TMP, 'board.png')
        // The board at 3600 pixels: two to a unit of its 1800-unit drawing.
        now([board, '-resize', '3600x', small])
        convert([small, '-crop', '2700x1434+826+154', '+repage', ...WEBP(80)], 'map/wide.webp')

        // For a phone the same map turned a quarter: north to the right, two columns of regions.
        const rules = join(ART, 'rules', 'Pax_Pamir_Rules_5.1.2015.pdf')
        execFileSync('pdfimages', ['-f', '1', '-l', '1', '-png', rules, join(TMP, 'page')])
        const sheet = join(TMP, 'sheet.png')
        now([
            join(TMP, 'page-000.png'),
            '-colorspace',
            'sRGB',
            '-alpha',
            'off',
            '-resize',
            '1200x1680^',
            '-gravity',
            'center',
            '-extent',
            '1200x1680',
            '-modulate',
            '101,92',
            sheet
        ])
        const layers = []
        const print = (file, x, y, compose) =>
            layers.push(
                file,
                '-geometry',
                `+${Math.round(x)}+${Math.round(y)}`,
                '-compose',
                compose,
                '-composite'
            )
        // Each region's disc, cut along its printed ring.
        const RING = 178
        const SIZE = 412
        const centers = {
            transcaspian: [766, 221],
            kabul: [1183, 221],
            punjab: [1622, 221],
            persia: [554, 650],
            herat: [978, 650],
            kandahar: [1398, 650]
        }
        const spots = {
            persia: [150, 140],
            transcaspian: [450, 140],
            herat: [150, 420],
            kabul: [450, 420],
            kandahar: [150, 700],
            punjab: [450, 700]
        }
        const halos = Object.values(spots).flatMap(([x, y]) => [
            '-draw',
            `circle ${x * 2},${y * 2} ${x * 2},${y * 2 - 244}`
        ])
        now([sheet, '-fill', 'rgba(150,118,62,0.24)', ...halos, sheet])
        for (const [region, [x, y]] of Object.entries(centers)) {
            const file = join(TMP, `${region}.png`)
            const mask = join(TMP, `${region}-mask.png`)
            now([
                '-size',
                `${RING * 2}x${RING * 2}`,
                'xc:black',
                '-fill',
                'white',
                '-draw',
                `circle ${RING},${RING} ${RING},1`,
                mask
            ])
            now([
                small,
                '-crop',
                `${RING * 2}x${RING * 2}+${x * 2 - RING}+${y * 2 - RING}`,
                '+repage',
                mask,
                '-alpha',
                'off',
                '-compose',
                'CopyOpacity',
                '-composite',
                '-resize',
                `${SIZE}x`,
                file
            ])
            const [cx, cy] = spots[region]
            print(file, cx * 2 - SIZE / 2, cy * 2 - SIZE / 2, 'Over')
        }
        // Mountains and the compass as ink alone, to be printed on the sheet.
        const ink = (name, [x, y, width, height], left, top, extra) => {
            const file = join(TMP, `${name}.png`)
            const soft = join(TMP, `${name}-soft.png`)
            now([
                '-size',
                `${width * 2}x${height * 2}`,
                'xc:black',
                '-fill',
                'white',
                '-draw',
                `rectangle 12,12 ${width * 2 - 12},${height * 2 - 12}`,
                '-blur',
                '0x6',
                soft
            ])
            now([
                '-size',
                `${width * 2}x${height * 2}`,
                'xc:white',
                '(',
                small,
                '-crop',
                `${width * 2}x${height * 2}+${x * 2}+${y * 2}`,
                '+repage',
                '-colorspace',
                'Gray',
                '-level',
                '0%,82%',
                ')',
                soft,
                '-composite',
                ...extra,
                file
            ])
            print(file, left, top, 'Multiply')
        }
        ink('salt', [1085, 683, 168, 61], -8, 507, ['-resize', '210x'])
        ink('kush', [1258, 464, 142, 88], 1000, 1044, ['-resize', '205x'])
        ink('bolan', [1600, 524, 138, 66], 2, 1064, ['-resize', '200x'])
        ink('compass', [474, 172, 80, 80], 1036, 480, [
            '-virtual-pixel',
            'white',
            '-distort',
            'SRT',
            '90'
        ])
        convert([sheet, ...layers, ...WEBP(80)], 'map/tall.webp')
    },
    // The newspapers on the backs of the Regime cards: their headlines as ink on nothing.
    news() {
        const press = (back, box, file) => {
            const mask = join(TMP, `${file.replace('/', '-')}.png`)
            now([
                join(ART, 'cards', 'backs', `${back}.webp`),
                '-rotate',
                '90',
                '+repage',
                '-crop',
                box,
                '+repage',
                '-colorspace',
                'Gray',
                '-negate',
                '-level',
                '28%,78%',
                mask
            ])
            const [size] = box.split('+')
            convert(
                [
                    '-size',
                    size,
                    'xc:#1d1a1c',
                    mask,
                    '-alpha',
                    'off',
                    '-compose',
                    'CopyOpacity',
                    '-composite',
                    '-trim',
                    '+repage',
                    ...WEBP(88)
                ],
                `${file}.webp`
            )
        }
        for (const [back, mode] of [
            ['war', 'military'],
            ['xenophobia', 'intelligence'],
            ['uprising', 'political'],
            ['trade', 'economic']
        ]) {
            press(back, '850x66+18+42', `news/${mode}`)
        }
        press('war', '262x134+36+130', 'news/colonial')
        press('war', '264x134+311+130', 'news/afghan')
        press('war', '256x150+596+128', 'news/struggle')
    },
    paper() {
        const board = join(ART, 'board', 'board.webp')
        // Two mirrored copies each way, so the tile repeats without a seam.
        const patch = join(TMP, 'paper.png')
        now([board, '-crop', '290x330+2275+620', '+repage', '-resize', '160x160!', patch])
        convert(
            [
                '(',
                patch,
                '(',
                '+clone',
                '-flop',
                ')',
                '+append',
                ')',
                '(',
                '+clone',
                '-flip',
                ')',
                '-append',
                ...WEBP(70)
            ],
            'paper.webp'
        )
        convert([join(ART, 'cover', 'base-box-vassal-500.jpg'), ...WEBP(84)], 'cover.webp')
    }
}

for (const dir of [
    'cards',
    'favors',
    'vignettes',
    'portraits',
    'wazirs',
    'icons',
    'regimes',
    'map',
    'news'
]) {
    mkdirSync(join(OUT, dir), { recursive: true })
}
for (const [name, group] of Object.entries(groups)) {
    if (only.length === 0 || only.includes(name)) group()
}
const workers = Array.from({ length: Math.max(2, availableParallelism() - 2) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job()
})
await Promise.all(workers)

// Every image as an import, which both Vite and the bundle understand.
const files = readdirSync(OUT, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.webp'))
    .map((file) => file.replace(/\.webp$/, ''))
    .toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }))
const nameOf = (file) => file.replace(/[/-](\w)/g, (_, letter) => letter.toUpperCase())
writeFileSync(
    join(OUT, '..', 'utils', 'artFiles.ts'),
    [
        '// Written by scripts/generate-images.mjs.',
        ...files.map((file) => `import ${nameOf(file)} from '$lib/images/${file}.webp'`),
        '',
        'export const artFiles: Readonly<Record<string, string>> = {',
        files.map((file) => `    '${file}': ${nameOf(file)}`).join(',\n'),
        '}',
        ''
    ].join('\n')
)
