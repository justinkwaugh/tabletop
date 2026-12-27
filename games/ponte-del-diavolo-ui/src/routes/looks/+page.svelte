<script lang="ts">
    import { onMount } from 'svelte'
    import { Color } from '@tabletop/common'
    import { BoardSize, DARK, LIGHT, type TileColor } from '@tabletop/ponte-del-diavolo'
    import {
        RIM_HEIGHT,
        RIM_WIDTH,
        BASE_DEPTH,
        WATER_LEVEL,
        boardView,
        type Box,
        type QuarterTurns
    } from '$lib/board/view.js'
    import { lightOf } from '$lib/board/pieces.js'
    import {
        FOOT,
        SPRITE_PIXELS,
        TILE_FORM,
        TILE_VARIANTS,
        meniscusBox,
        meniscusName,
        meniscusRings,
        spriteBox,
        spriteName,
        tileFoot
    } from '$lib/board/tileSprite.js'
    import { AMBIENT, tileFrame } from '$lib/board/tileLooks.js'
    import { renderBrick, renderSide, renderStone, type Relief } from '$lib/board/stoneTexture.js'
    import { bridgeBox, bridgeLook } from '$lib/board/bridgeShape.js'
    import { rasterBridge } from '$lib/board/bridgeRaster.js'
    import { shadeBridge } from '$lib/board/bridgeLooks.js'
    import {
        BRIDGE_RUNS,
        DRAWN_FROM,
        bridgeBoxKey,
        bridgeGlowName,
        bridgeName
    } from '$lib/board/bridgeSprite.js'
    import { drawCoping, drawFace, drawWater, type Picture } from '$lib/board/boardLooks.js'
    import { boardLookNames } from '$lib/board/boardShapes.js'
    import { GLOW, glowBox, tileGlowName } from '$lib/board/glow.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { BRIDGE_BOXES } from '$lib/board/bridgeBoxes.js'
    import { TILE_ICON, TILE_ICON_LOOKS, tileIconName } from '$lib/board/tileIcon.js'

    // Every tile's and bridge's picture, for scripts/render-looks.mjs to save: each colour's
    // looks in each of the eight ways the board is seen, and each way a bridge lies on screen in
    // each tilt, with its box for each way it runs in each way the board is seen; and the
    // board's water, coping and wall faces for each size of board; and the glow behind a tile
    // and each bridge; the paving of the player cards' name bands; and the small traced tiles of
    // the cards and history. Drawn here, and nowhere else in the game; the page takes a few
    // minutes. With ?only=glows it draws just the glows, from the pictures already saved, with
    // ?only=bands just the bands, and with ?only=icons just the small tiles, from the pictures
    // already saved.

    const RELIEF: Relief = { rough: 1, pits: 1, erosion: 1, wear: 1 }
    const COLORS: TileColor[] = [LIGHT, DARK]
    const TURNS: QuarterTurns[] = [0, 1, 2, 3]
    // Textures are drawn this many pixels across a square, the pictures at twice their size,
    // then halved.
    const TEXTURE = 384
    const SUPER = 2
    const SIZES = [BoardSize.Eight, BoardSize.Ten, BoardSize.Twelve]
    const TOTAL = COLORS.length * TILE_VARIANTS * 8 + BRIDGE_RUNS.length * 4 + SIZES.length * 4 + 2

    let looks: string | undefined = $state()
    // Each bridge picture's box on the board, from the screen point of DRAWN_FROM.
    let boxes: string | undefined = $state()
    let shown: { name: string; url: string }[] = $state([])
    let progress = $state('')

    function canvasOf(data: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        canvas
            .getContext('2d')!
            .putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
        return canvas
    }

    const pause = () => new Promise((resolve) => setTimeout(resolve, 0))

    onMount(async () => {
        const out: Record<string, string> = {}
        const frames: Record<string, Box> = {}
        const only = new URLSearchParams(location.search).get('only')
        if (only === 'glows' || only === 'bands' || only === 'icons') {
            if (only === 'glows') await drawGlows(out, LOOK_URLS, BRIDGE_BOXES)
            else if (only === 'icons') await drawIcons(out, LOOK_URLS)
            else drawBands(out)
            boxes = JSON.stringify({})
            looks = JSON.stringify(out)
            return
        }
        for (const color of COLORS) {
            for (let variant = 0; variant < TILE_VARIANTS; variant += 1) {
                for (const turns of TURNS) {
                    const tilted = boardView(BoardSize.Eight, false, turns)
                    const light = lightOf(tilted)
                    const seed = variant + 1
                    const top = canvasOf(
                        color === Color.White
                            ? renderStone(seed, TEXTURE, light, TILE_FORM, RELIEF)
                            : renderBrick(seed, TEXTURE, light, TILE_FORM, RELIEF),
                        TEXTURE,
                        TEXTURE
                    )
                    const frame = tileFrame(tilted, color)
                    const sideHeight = Math.round(TEXTURE * (frame.side.zTop - frame.side.zBottom))
                    const side = canvasOf(
                        renderSide(
                            color === Color.White ? 'stone' : 'brick',
                            seed,
                            TEXTURE,
                            sideHeight,
                            light,
                            TILE_FORM,
                            frame.side,
                            RELIEF,
                            AMBIENT
                        ),
                        TEXTURE,
                        sideHeight
                    )
                    for (const flat of [false, true]) {
                        const view = boardView(BoardSize.Eight, flat, turns)
                        const name = spriteName(color, variant, view)
                        out[name] = compose(view, color, top, side)
                        shown = [...shown, { name, url: out[name] }]
                    }
                    progress = `${Object.keys(out).length} of ${TOTAL}`
                    await pause()
                }
            }
        }
        for (const run of BRIDGE_RUNS) {
            for (const turns of TURNS) {
                for (const flat of [false, true]) {
                    const view = boardView(BoardSize.Eight, flat, turns)
                    frames[bridgeBoxKey(run, view)] = bridgeFrame(view, run)
                    // A turned board's bridge lying as another already drawn shares its picture.
                    const name = bridgeName(run, view)
                    if (out[name] !== undefined) continue
                    out[name] = drawBridge(view, run)
                    shown = [...shown, { name, url: out[name] }]
                    progress = `${Object.keys(out).length} of ${TOTAL}`
                    await pause()
                }
            }
        }
        for (const turns of TURNS) {
            for (const flat of [false, true]) {
                const view = boardView(BoardSize.Eight, flat, turns)
                const name = meniscusName(view)
                if (out[name] !== undefined) continue
                out[name] = drawMeniscus(view)
                shown = [...shown, { name, url: out[name] }]
            }
        }
        for (const size of SIZES) {
            const n = boardView(size, false, 0).side
            const names = boardLookNames(n)
            const pictures: [string, Picture][] = [
                [names.water, drawWater(n)],
                [names.coping, drawCoping(n)],
                [names.far, drawFace(n, RIM_HEIGHT, RIM_HEIGHT - WATER_LEVEL)],
                [names.near, drawFace(n + 2 * RIM_WIDTH, RIM_HEIGHT + BASE_DEPTH)]
            ]
            for (const [name, { data, width, height }] of pictures) {
                out[name] = canvasOf(data, width, height).toDataURL('image/webp', 0.9)
                shown = [...shown, { name, url: out[name] }]
                progress = `${Object.keys(out).length} of ${TOTAL}`
                await pause()
            }
        }
        await drawGlows(out, { ...out }, frames)
        await drawIcons(out, { ...out })
        drawBands(out)
        boxes = JSON.stringify(frames)
        looks = JSON.stringify(out)
    })

    // The player cards' name bands paved in each side's tiles, lit as the top-down view is: a
    // square of brick, which runs on into the next square, and a strip of stone a card wide
    // (BAND.stone pixels across 320 on screen), cut from the middle of a square.
    const BAND = { brick: 128, stone: 640, stoneRows: 96 }
    function drawBands(out: Record<string, string>) {
        const light = lightOf(boardView(BoardSize.Eight, true, 0))
        const whole = { gap: -1, corner: 0, round: 0 }
        out['band-brick'] = canvasOf(
            renderBrick(3, BAND.brick, light, whole, RELIEF),
            BAND.brick,
            BAND.brick
        ).toDataURL('image/webp', 0.9)
        const stone = canvasOf(
            renderStone(2, BAND.stone, light, whole, RELIEF),
            BAND.stone,
            BAND.stone
        )
        const strip = document.createElement('canvas')
        strip.width = BAND.stone
        strip.height = BAND.stoneRows
        strip
            .getContext('2d')!
            .drawImage(
                stone,
                0,
                (BAND.stone - BAND.stoneRows) / 2,
                BAND.stone,
                BAND.stoneRows,
                0,
                0,
                BAND.stone,
                BAND.stoneRows
            )
        out['band-stone'] = strip.toDataURL('image/webp', 0.9)
        shown = [
            ...shown,
            { name: 'band-brick', url: out['band-brick'] },
            { name: 'band-stone', url: out['band-stone'] }
        ]
    }

    // The glows behind a tile and each bridge, from their pictures.
    async function drawGlows(
        out: Record<string, string>,
        pictures: Record<string, string>,
        bridgeBoxes: Record<string, Box>
    ) {
        for (const turns of TURNS) {
            for (const flat of [false, true]) {
                const view = boardView(BoardSize.Eight, flat, turns)
                const name = tileGlowName(view)
                if (out[name] === undefined) {
                    out[name] = await drawGlow(
                        pictures[spriteName(COLORS[0], 0, view)],
                        spriteBox(view)
                    )
                    shown = [...shown, { name, url: out[name] }]
                }
                for (const run of BRIDGE_RUNS) {
                    const glow = bridgeGlowName(run, view)
                    if (out[glow] !== undefined) continue
                    const look = bridgeName(run, view)
                    out[glow] = await drawGlow(pictures[look], bridgeBoxes[bridgeBoxKey(run, view)])
                    shown = [...shown, { name: glow, url: out[glow] }]
                }
                progress = `${Object.keys(out).length} drawn`
                await pause()
            }
        }
    }

    // The small tiles, from the tilted board's tile pictures: each squeezed into a square, as
    // they are shown, its outline grown by TILE_ICON.line, blurred and filled dark behind it.
    async function drawIcons(out: Record<string, string>, pictures: Record<string, string>) {
        const { pixels, pad, line, blur, ink } = TILE_ICON
        const size = pixels + 2 * pad
        for (const color of COLORS) {
            for (const look of TILE_ICON_LOOKS) {
                const image = new Image()
                image.src = pictures[`tile-${color}-${look}-tilt0`]
                await image.decode()
                const grown = document.createElement('canvas')
                grown.width = size
                grown.height = size
                const grow = grown.getContext('2d')!
                const STEPS = 16
                for (let k = 0; k < STEPS; k += 1) {
                    const angle = (k / STEPS) * Math.PI * 2
                    grow.drawImage(
                        image,
                        pad + line * Math.cos(angle),
                        pad + line * Math.sin(angle),
                        pixels,
                        pixels
                    )
                }
                grow.globalCompositeOperation = 'source-in'
                grow.fillStyle = ink
                grow.fillRect(0, 0, size, size)
                const icon = document.createElement('canvas')
                icon.width = size
                icon.height = size
                const context = icon.getContext('2d')!
                context.filter = `blur(${blur}px)`
                context.drawImage(grown, 0, 0)
                context.filter = 'none'
                context.drawImage(image, pad, pad, pixels, pixels)
                const name = tileIconName(color, look)
                out[name] = icon.toDataURL('image/webp', 0.9)
                shown = [...shown, { name, url: out[name] }]
            }
        }
    }

    // A piece's glow: its outline grown, blurred and filled gold, with the piece cut out.
    async function drawGlow(url: string, box: Box): Promise<string> {
        const image = new Image()
        image.src = url
        await image.decode()
        const s = GLOW.pixels
        const outer = glowBox(box)
        const width = Math.round(outer.width * s)
        const height = Math.round(outer.height * s)
        const x = (box.x - outer.x) * s
        const y = (box.y - outer.y) * s
        const w = box.width * s
        const h = box.height * s
        const grown = document.createElement('canvas')
        grown.width = width
        grown.height = height
        const grow = grown.getContext('2d')!
        const STEPS = 24
        for (let k = 0; k < STEPS; k += 1) {
            const angle = (k / STEPS) * Math.PI * 2
            grow.drawImage(
                image,
                x + GLOW.grow * s * Math.cos(angle),
                y + GLOW.grow * s * Math.sin(angle),
                w,
                h
            )
        }
        grow.drawImage(image, x, y, w, h)
        const glow = document.createElement('canvas')
        glow.width = width
        glow.height = height
        const context = glow.getContext('2d', { willReadFrequently: true })!
        context.filter = `blur(${GLOW.blur * s}px)`
        context.drawImage(grown, 0, 0)
        context.filter = 'none'
        const pixels = context.getImageData(0, 0, width, height)
        const gold = [
            parseInt(GLOW.color.slice(1, 3), 16),
            parseInt(GLOW.color.slice(3, 5), 16),
            parseInt(GLOW.color.slice(5, 7), 16)
        ]
        for (let i = 0; i < pixels.data.length; i += 4) {
            pixels.data[i] = gold[0]
            pixels.data[i + 1] = gold[1]
            pixels.data[i + 2] = gold[2]
            pixels.data[i + 3] = Math.min(255, pixels.data[i + 3] * GLOW.strength)
        }
        context.putImageData(pixels, 0, 0)
        context.globalCompositeOperation = 'destination-out'
        context.drawImage(image, x, y, w, h)
        return glow.toDataURL('image/webp', 0.85)
    }

    // A bridge drawn from DRAWN_FROM along `run`, twice the size it is saved, then halved, and
    // the box it fills from DRAWN_FROM's point on screen.
    // A bridge's box on the board, from the screen point of DRAWN_FROM.
    function bridgeFrame(view: ReturnType<typeof boardView>, run: { dx: number; dy: number }) {
        const to = { column: DRAWN_FROM.column + run.dx, row: DRAWN_FROM.row + run.dy }
        const box = bridgeBox(view, bridgeLook(view, DRAWN_FROM, to).faces)
        const from = view.at(DRAWN_FROM.column, DRAWN_FROM.row)
        return { ...box, x: box.x - from.x, y: box.y - from.y }
    }

    function drawBridge(view: ReturnType<typeof boardView>, run: { dx: number; dy: number }) {
        const to = { column: DRAWN_FROM.column + run.dx, row: DRAWN_FROM.row + run.dy }
        const look = bridgeLook(view, DRAWN_FROM, to)
        const context = { sun: lightOf(view), look, seed: 1 }
        const { pixels } = rasterBridge(
            view,
            look.faces,
            (face, u, v, z) => shadeBridge(face, u, v, z, context),
            SPRITE_PIXELS * SUPER,
            bridgeBox(view, look.faces)
        )
        const halved = (image: ImageData) => {
            const big = document.createElement('canvas')
            big.width = image.width
            big.height = image.height
            big.getContext('2d')!.putImageData(image, 0, 0)
            const small = document.createElement('canvas')
            small.width = Math.round(image.width / SUPER)
            small.height = Math.round(image.height / SUPER)
            const halve = small.getContext('2d')!
            halve.imageSmoothingQuality = 'high'
            halve.drawImage(big, 0, 0, small.width, small.height)
            return small.toDataURL('image/webp', 0.9)
        }
        return halved(pixels)
    }

    // The meniscus round a tile, twice the size it is saved, then halved.
    function drawMeniscus(view: ReturnType<typeof boardView>): string {
        const box = meniscusBox(view)
        const width = Math.round(box.width * SPRITE_PIXELS)
        const height = Math.round(box.height * SPRITE_PIXELS)
        const big = document.createElement('canvas')
        big.width = width * SUPER
        big.height = height * SUPER
        const context = big.getContext('2d')!
        const scale = SPRITE_PIXELS * SUPER
        context.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale)
        for (const ring of meniscusRings(view)) {
            context.fillStyle = `rgb(255 255 255 / ${ring.alpha})`
            context.fill(new Path2D(ring.d))
        }
        const small = document.createElement('canvas')
        small.width = width
        small.height = height
        const halve = small.getContext('2d')!
        halve.imageSmoothingQuality = 'high'
        halve.drawImage(big, 0, 0, width, height)
        return small.toDataURL('image/webp', 0.9)
    }

    function compose(
        view: ReturnType<typeof boardView>,
        color: TileColor,
        top: HTMLCanvasElement,
        side: HTMLCanvasElement
    ): string {
        const box = spriteBox(view)
        const width = Math.round(box.width * SPRITE_PIXELS)
        const height = Math.round(box.height * SPRITE_PIXELS)
        const big = document.createElement('canvas')
        big.width = width * SUPER
        big.height = height * SUPER
        const context = big.getContext('2d')!
        const scale = SPRITE_PIXELS * SUPER
        context.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale)
        context.imageSmoothingQuality = 'high'
        const frame = tileFrame(view, color)
        if (!view.flat) {
            const wall = new Path2D(frame.wall)
            const gradient = context.createLinearGradient(frame.span.left, 0, frame.span.right, 0)
            for (const stop of frame.stops) gradient.addColorStop(stop.offset, stop.color)
            context.fillStyle = gradient
            context.fill(wall)
            context.save()
            context.clip(wall)
            context.transform(...frame.side.matrix)
            context.drawImage(side, 0, 0, 1, 1)
            context.restore()
            // The foot: under the water, the wet band above it, and the meniscus over the part
            // under the water.
            const foot = tileFoot(view)
            const under = new Path2D(foot.under)
            context.fillStyle = FOOT.under
            context.fill(under)
            context.fillStyle = FOOT.wet
            context.fill(new Path2D(foot.wet))
            context.save()
            context.clip(under)
            for (const ring of foot.rings) {
                context.fillStyle = `rgb(255 255 255 / ${ring.alpha})`
                context.fill(new Path2D(ring.d))
            }
            context.restore()
        }
        context.save()
        context.transform(...frame.top)
        const { gap, corner } = TILE_FORM
        context.beginPath()
        context.roundRect(gap, gap, 1 - 2 * gap, 1 - 2 * gap, corner)
        context.clip()
        context.drawImage(top, 0, 0, 1, 1)
        context.restore()

        const small = document.createElement('canvas')
        small.width = width
        small.height = height
        const halve = small.getContext('2d')!
        halve.imageSmoothingQuality = 'high'
        halve.drawImage(big, 0, 0, width, height)
        return small.toDataURL('image/webp', 0.9)
    }
</script>

<section data-looks={looks} data-boxes={boxes}>
    <p>{looks ? 'Done' : 'Drawing'} {progress}</p>
    <div class="grid">
        {#each shown as look (look.name)}
            <figure>
                <img src={look.url} alt={look.name} />
                <figcaption>{look.name}</figcaption>
            </figure>
        {/each}
    </div>
</section>

<style>
    section {
        padding: 12px;
        background: #9cc6e4;
        font: 12px system-ui;
    }
    .grid {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    figure {
        margin: 0;
    }
    img {
        display: block;
        width: 125px;
    }
</style>
