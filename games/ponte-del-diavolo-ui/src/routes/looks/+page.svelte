<script lang="ts">
    import { onMount } from 'svelte'
    import { Color } from '@tabletop/common'
    import { BoardSize, type TileColor } from '@tabletop/ponte-del-diavolo'
    import { boardView, type QuarterTurns } from '$lib/board/view.js'
    import { lightOf } from '$lib/board/pieces.js'
    import {
        SPRITE_PIXELS,
        TILE_FORM,
        TILE_VARIANTS,
        spriteBox,
        spriteName
    } from '$lib/board/tileSprite.js'
    import { AMBIENT, tileFrame } from '$lib/board/tileLooks.js'
    import { renderBrick, renderSide, renderStone, type Relief } from '$lib/board/stoneTexture.js'

    // Every tile's picture, for scripts/render-looks.mjs to save: each colour's looks, in each
    // of the eight ways the board is seen. Drawn here, and nowhere else in the game; the page
    // takes a minute or two.

    const RELIEF: Relief = { rough: 1, pits: 1, erosion: 1, wear: 1 }
    const COLORS: TileColor[] = [Color.White, Color.Red] as TileColor[]
    const TURNS: QuarterTurns[] = [0, 1, 2, 3]
    // Textures are drawn this many pixels across a square, the pictures at twice their size,
    // then halved.
    const TEXTURE = 384
    const SUPER = 2

    let looks: string | undefined = $state()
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
                    progress = `${Object.keys(out).length} of ${COLORS.length * TILE_VARIANTS * 8}`
                    await pause()
                }
            }
        }
        looks = JSON.stringify(out)
    })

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

<section data-looks={looks}>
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
