/**
 * Cuts the publisher's art into the images the UI draws, in src/lib/images. The source files are
 * too large for the repository; pass the folder holding BR_Board_RGB.pdf, BR_Rulebook_Web.pdf and
 * SVG/.
 *
 * Needs poppler's `pdfimages` and `pdftoppm`, and ImageMagick's `convert` built with WebP.
 *
 *   node games/bridges-of-shangri-la-ui/scripts/generate-images.mjs /workspace/bridgesart
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = process.argv[2]
if (!source) throw new Error("Pass the folder holding the publisher's art")

const images = fileURLToPath(new URL('../src/lib/images/', import.meta.url))
const work = mkdtempSync(join(tmpdir(), 'bridges-art-'))
const run = (command, ...args) =>
    execFileSync(command, args, { stdio: ['ignore', 'ignore', 'inherit'] })
const WEBP = ['-quality', '86', '-define', 'webp:alpha-quality=92']

const ICONS = {
    'Asset 2': 'book',
    'Asset 3': 'candle',
    'Asset 4': 'claw',
    'Asset 5': 'eye',
    'Asset 6': 'mask',
    'Asset 7': 'moon',
    'Asset 8': 'mushroom'
}

// The rulebook's scholars, by the index pdfimages gives each picture; its outline follows it.
const SCHOLARS = {
    moon: '065',
    mushroom: '327',
    mask: '480',
    candle: '528',
    book: '715',
    claw: '807'
}

function embeddedPng(svg) {
    const match = /base64,([^"]+)"/.exec(readFileSync(svg, 'utf8'))
    if (!match) throw new Error(`${svg} holds no picture`)
    const file = join(work, `${svg.split('/').at(-1)}.png`)
    writeFileSync(file, Buffer.from(match[1], 'base64'))
    return file
}

try {
    mkdirSync(join(images, 'icons'), { recursive: true })
    mkdirSync(join(images, 'scholars'), { recursive: true })

    run('pdfimages', '-j', join(source, 'BR_Board_RGB.pdf'), join(work, 'board'))
    run(
        'convert',
        join(work, 'board-000.jpg'),
        '-resize',
        '2400x2400',
        '-quality',
        '82',
        join(images, 'board.webp')
    )

    for (const [asset, name] of Object.entries(ICONS)) {
        run(
            'convert',
            embeddedPng(join(source, 'SVG', `${asset}.svg`)),
            '-trim',
            '+repage',
            ...WEBP,
            join(images, 'icons', `${name}.webp`)
        )
    }

    // The standing marker: the mastiff on the rulebook's orange card, cut round it with a flat foot
    const mastiff = join(work, 'mastiff.png')
    run(
        'convert',
        embeddedPng(join(source, 'SVG', 'peace.svg')),
        '-trim',
        '+repage',
        '-resize',
        '520x',
        '-background',
        'none',
        '-gravity',
        'center',
        '-extent',
        '660x640',
        mastiff
    )
    const card = join(work, 'card.png')
    run(
        'convert',
        mastiff,
        '-alpha',
        'extract',
        '-threshold',
        '35%',
        '-morphology',
        'Close',
        'Disk:30',
        '-morphology',
        'Dilate',
        'Disk:18',
        '-fill',
        'white',
        '-draw',
        'rectangle 74,500 556,590',
        '-blur',
        '0x7',
        '-threshold',
        '50%',
        '-fill',
        'black',
        '-draw',
        'rectangle 0,580 660,640',
        '-blur',
        '0x1',
        card
    )
    run(
        'convert',
        '(',
        '-size',
        '660x640',
        'xc:#fbae62',
        card,
        '-alpha',
        'off',
        '-compose',
        'CopyOpacity',
        '-composite',
        ')',
        mastiff,
        '-compose',
        'Over',
        '-composite',
        '-trim',
        '+repage',
        '-resize',
        '420x',
        ...WEBP,
        join(images, 'peace.webp')
    )

    run('pdfimages', '-png', join(source, 'BR_Rulebook_Web.pdf'), join(work, 'rules'))
    for (const [name, index] of Object.entries(SCHOLARS)) {
        const outline = String(Number(index) + 1).padStart(3, '0')
        run(
            'convert',
            join(work, `rules-${index}.png`),
            join(work, `rules-${outline}.png`),
            '-alpha',
            'off',
            '-compose',
            'CopyOpacity',
            '-composite',
            '-trim',
            '+repage',
            '-resize',
            '520x520',
            ...WEBP,
            join(images, 'scholars', `${name}.webp`)
        )
    }

    run(
        'pdftoppm',
        '-r',
        '110',
        '-f',
        '1',
        '-l',
        '1',
        '-png',
        join(source, 'BR_Rulebook_Web.pdf'),
        join(work, 'cover')
    )
    run(
        'convert',
        join(work, 'cover-1.png'),
        '-crop',
        '908x908+0+134',
        '+repage',
        '-resize',
        '400x400',
        '-quality',
        '88',
        join(images, 'bridges-cover.webp')
    )
} finally {
    rmSync(work, { recursive: true, force: true })
}
