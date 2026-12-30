// Makes the counters of the goods and movies from the scans of the printed ones. The picture and its
// framing stay as printed; the ground around the subject is washed so that the subject stands out at
// the size of a recipe on a phone.
import sharp from 'sharp'

const PALE = { lighten: 0.42, tint: [1, 0.965, 1] }
const GREEN = { lighten: 0, tint: [0.6, 0.84, 0.55] }

// The ground is what runs from the edge inward within the tolerance of the edge's own color. Where
// the subject has nearly that color too, its outline is traced on a square of 480 instead.
const ITEMS = {
    people: { file: 'resources/people.jpg' },
    beer: { file: 'resources/beer.jpg', wash: PALE, tolerance: 46 },
    chip: { file: 'resources/chip.jpg', wash: PALE, tolerance: 70 },
    computer: {
        file: 'resources/computer.jpg',
        wash: GREEN,
        outline:
            '118,40 124,14 146,2 200,5 430,24 443,32 446,80 452,130 450,190 440,220 420,235 408,322 436,358 428,376 420,410 400,455 370,470 280,472 160,466 60,446 24,424 28,390 50,345 75,322 150,318 135,292 94,280 100,240 112,150'
    },
    script: {
        file: 'resources/script.jpg',
        wash: GREEN,
        outline:
            '50,150 90,118 130,78 165,64 190,72 208,96 372,82 392,120 420,220 455,318 460,346 456,360 360,380 262,400 205,396 122,400 100,330 70,250 34,185 32,152'
    },
    effects: { file: 'resources/special-effects.jpg', wash: GREEN, tolerance: 52 },
    star: {
        file: 'resources/star.jpg',
        wash: GREEN,
        outline: '31,23 463,21 465,480 30,480'
    },
    action: {
        file: 'movies/action.png',
        wash: { lighten: 0, tint: [0.98, 0.9, 0.85] },
        tolerance: 60
    },
    girlie: {
        file: 'movies/girlie.png',
        wash: { lighten: 0, tint: [0.88, 0.83, 0.99] },
        tolerance: 44
    },
    'sci-fi': {
        file: 'movies/scifi.png',
        wash: { lighten: 0, tint: [0.82, 0.76, 0.7] },
        tolerance: 48
    }
}

const middle = (values) => values.toSorted((a, b) => a - b)[values.length >> 1]

async function outside(outline, raw) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${raw.width}" height="${raw.height}">
        <rect width="100%" height="100%" fill="#fff"/><polygon points="${outline}"/></svg>`
    return await sharp(Buffer.from(svg)).extractChannel(0).raw().toBuffer()
}

async function aroundSubject(colors, raw, tolerance) {
    const { width, height } = raw
    const soft = await sharp(colors, { raw }).blur(2.2).raw().toBuffer()
    const MARGIN = 6
    const edge = []
    for (let x = MARGIN; x < width - MARGIN; x += 3)
        edge.push(MARGIN * width + x, (height - MARGIN - 1) * width + x)
    for (let y = MARGIN; y < height - MARGIN; y += 3)
        edge.push(y * width + MARGIN, y * width + width - MARGIN - 1)
    const ground = [0, 1, 2].map((channel) =>
        middle(edge.map((pixel) => soft[pixel * 3 + channel]))
    )
    const isGround = (pixel) =>
        Math.hypot(
            soft[pixel * 3] - ground[0],
            soft[pixel * 3 + 1] - ground[1],
            (soft[pixel * 3 + 2] - ground[2]) * 0.9
        ) < tolerance

    const mask = Buffer.alloc(width * height)
    const open = []
    const reach = (x, y) => {
        const pixel = y * width + x
        if (x < 0 || y < 0 || x >= width || y >= height || mask[pixel] || !isGround(pixel)) return
        mask[pixel] = 255
        open.push(pixel)
    }
    for (let x = 0; x < width; x++) for (const y of [0, 3, height - 1]) reach(x, y)
    for (let y = 0; y < height; y++) for (const x of [0, width - 1]) reach(x, y)
    while (open.length > 0) {
        const pixel = open.pop()
        const x = pixel % width
        const y = (pixel - x) / width
        reach(x + 1, y)
        reach(x - 1, y)
        reach(x, y + 1)
        reach(x, y - 1)
    }
    return mask
}

async function washGround(colors, raw, { wash, outline, tolerance }) {
    const mask = outline ? await outside(outline, raw) : await aroundSubject(colors, raw, tolerance)
    const soft = await sharp(mask, { raw: { ...raw, channels: 1 } })
        .median(5)
        .blur(2.5)
        .extractChannel(0)
        .raw()
        .toBuffer()
    return Buffer.from(
        colors.map((value, index) => {
            const channel = index % 3
            const share = soft[(index - channel) / 3] / 255
            const washed = (value + (255 - value) * wash.lighten) * wash.tint[channel]
            return value * (1 - share) + washed * share
        })
    )
}

async function drawItem(source, target, name, item) {
    const isMovie = item.file.startsWith('movies/')
    const raw = isMovie
        ? { width: 336, height: 496, channels: 3 }
        : { width: 480, height: 480, channels: 3 }
    const scan = sharp(`${source}/${item.file}`)
    const { width, height } = await scan.metadata()
    // The scans have a sliver of the counter's edge around them.
    const margin = Math.round(width * (isMovie ? 0.035 : 0.05))
    const picture = await scan
        .removeAlpha()
        .extract({
            left: margin,
            top: margin,
            width: width - margin * 2,
            height: height - margin * 2
        })
        .blur(isMovie ? 1 : 0.7)
        .png()
        .toBuffer()
    const colors = await sharp(picture)
        .resize(raw.width, raw.height, { fit: 'fill' })
        .removeAlpha()
        .raw()
        .toBuffer()
    const washed = item.wash ? await washGround(colors, raw, item) : colors
    const small = await sharp(washed, { raw })
        .resize(isMovie ? 136 : 128, isMovie ? 200 : 128, { fit: 'fill' })
        .png()
        .toBuffer()
    await sharp(small)
        .modulate({ saturation: 1.12 })
        .linear(1.18, -24)
        .sharpen({ sigma: 0.9, m1: 0.6, m2: 1.6 })
        .webp({ quality: 90, effort: 6 })
        .toFile(`${target}/${name}.webp`)
}

// Stills for the box office: the scene painted on the studio's tile, in the shape of a film frame.
const STILLS = {
    action: { file: 'hexes/studio-action.png', left: 56, top: 212, width: 308 },
    girlie: { file: 'hexes/studio-girlie.png', left: 90, top: 211, width: 308 },
    'sci-fi': { file: 'hexes/studio-scifi.png', left: 118, top: 264, width: 273 }
}

export const cutStills = (source, target) =>
    Promise.all(
        Object.entries(STILLS).map(([name, { file, left, top, width }]) =>
            sharp(`${source}/${file}`)
                .flatten({ background: '#fff' })
                .extract({ left, top, width, height: Math.round((width * 64) / 84) })
                .resize(168, 128, { fit: 'fill' })
                .modulate({ saturation: 1.1 })
                .linear(1.08, -10)
                .webp({ quality: 86, effort: 6 })
                .toFile(`${target}/${name}.webp`)
        )
    )

export const drawItems = (source, target) =>
    Promise.all(Object.entries(ITEMS).map(([name, item]) => drawItem(source, target, name, item)))
