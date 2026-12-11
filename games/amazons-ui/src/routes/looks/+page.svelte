<script lang="ts">
    // Draws every look for scripts/render-looks.mjs to save (`window.amazonsLooks`), or, with
    // `?explore`, a side-by-side of each material on a piece of the board for choosing between.
    // `?amazon=` and `?arrow=` pick the materials the saved looks use.
    import type { Attachment } from 'svelte/attachments'
    import { Color } from '@tabletop/common'
    import {
        AMAZON_VARIANTS,
        ARROW_VARIANTS,
        amazonRaster,
        arrowRaster,
        boardLooks,
        pieceLooks,
        type AmazonVariant,
        type ArrowVariant,
        type Look
    } from '$lib/board/art/catalog.js'
    import { drawBoardTop } from '$lib/board/art/boardLight.js'
    import type { Raster } from '$lib/board/art/noise.js'
    import { RIM_WIDTH, TILT } from '$lib/board/view.js'

    const params = new URL(window.location.href).searchParams
    const explore = params.has('explore')
    const amazonVariants = Object.keys(AMAZON_VARIANTS).filter(
        (key): key is AmazonVariant => key in AMAZON_VARIANTS
    )
    const arrowVariants = Object.keys(ARROW_VARIANTS).filter(
        (key): key is ArrowVariant => key in ARROW_VARIANTS
    )
    const amazon = amazonVariants.find((key) => key === params.get('amazon')) ?? 'ivory'
    const arrow = arrowVariants.find((key) => key === params.get('arrow')) ?? 'jasper'

    let status = $state('drawing')
    let shown: { name: string; url: string }[] = $state([])

    function canvasOf(raster: Raster): HTMLCanvasElement {
        const canvas = document.createElement('canvas')
        canvas.width = raster.width
        canvas.height = raster.height
        const context = canvas.getContext('2d')
        if (context === null) throw Error('No canvas')
        context.putImageData(
            new ImageData(Uint8ClampedArray.from(raster.rgba), raster.width, raster.height),
            0,
            0
        )
        return canvas
    }

    function base64(bytes: Uint8ClampedArray): string {
        let text = ''
        for (let i = 0; i < bytes.length; i += 0x8000) {
            text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        }
        return btoa(text)
    }

    const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0))

    async function drawAll() {
        const pieces: Look[] = []
        for (const look of pieceLooks(amazon, arrow)) {
            pieces.push(look)
            shown = [...shown, { name: look.name, url: canvasOf(look.raster).toDataURL() }]
            await nextFrame()
        }
        const boards: { name: string; dataUrl: string }[] = []
        for (const look of boardLooks()) {
            const dataUrl = canvasOf(look.raster).toDataURL('image/webp', 0.86)
            boards.push({ name: look.name, dataUrl })
            shown = [...shown, { name: look.name, url: dataUrl }]
            await nextFrame()
        }
        Reflect.set(window, 'amazonsLooks', {
            pieces: pieces.map(({ name, raster }) => ({
                name,
                width: raster.width,
                height: raster.height,
                anchorX: raster.anchorX,
                anchorY: raster.anchorY,
                rgba: base64(raster.rgba)
            })),
            boards
        })
        status = 'ready'
    }

    // A few squares of the board with pieces on them, composed as the board draws them.
    const SAMPLE = 100
    async function drawSamples(): Promise<void> {
        const top = canvasOf(drawBoardTop(0, SAMPLE))
        for (const variant of amazonVariants) {
            for (const arrowVariant of arrowVariants) {
                const started = performance.now()
                const canvas = document.createElement('canvas')
                const cells = 4
                canvas.width = cells * SAMPLE
                canvas.height = Math.round(cells * SAMPLE * TILT) + SAMPLE
                const context = canvas.getContext('2d')
                if (context === null) throw Error('No canvas')
                const lift = SAMPLE
                const offset = RIM_WIDTH * SAMPLE
                context.drawImage(
                    top,
                    offset + 2 * SAMPLE,
                    offset + 3 * SAMPLE,
                    cells * SAMPLE,
                    cells * SAMPLE,
                    0,
                    lift,
                    cells * SAMPLE,
                    cells * SAMPLE * TILT
                )
                const place = (raster: Raster, column: number, row: number) => {
                    const piece = canvasOf(raster)
                    context.drawImage(
                        piece,
                        (column + 0.5) * SAMPLE - raster.anchorX,
                        lift + (row + 0.5) * SAMPLE * TILT - raster.anchorY
                    )
                }
                place(arrowRaster(arrowVariant, 4, false, SAMPLE, 2), 1, 0)
                place(arrowRaster(arrowVariant, 2, false, SAMPLE, 2), 3, 1)
                place(amazonRaster(variant, Color.White, false, SAMPLE, 2), 0, 1)
                place(amazonRaster(variant, Color.Black, false, SAMPLE, 2), 2, 1)
                place(arrowRaster(arrowVariant, 7, false, SAMPLE, 2), 1, 2)
                place(amazonRaster(variant, Color.Black, false, SAMPLE, 2), 3, 3)
                place(amazonRaster(variant, Color.White, false, SAMPLE, 2), 1, 3)
                console.log(variant, arrowVariant, Math.round(performance.now() - started), 'ms')
                shown = [
                    ...shown,
                    {
                        name: `${AMAZON_VARIANTS[variant].label} · ${ARROW_VARIANTS[arrowVariant].label}`,
                        url: canvas.toDataURL()
                    }
                ]
                await nextFrame()
            }
        }
        status = 'ready'
    }

    let started = false
    const start: Attachment = () => {
        if (started) return
        started = true
        void (explore ? drawSamples() : drawAll())
    }
</script>

<main {@attach start} data-status={status}>
    <h1>Amazons looks · {status}</h1>
    <div class="grid">
        {#each shown as { name, url } (name)}
            <figure>
                <img src={url} alt={name} />
                <figcaption>{name}</figcaption>
            </figure>
        {/each}
    </div>
</main>

<style>
    main {
        padding: 16px;
        background: #2d3a2a;
        color: #eee;
        min-height: 100vh;
    }

    .grid {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        align-items: flex-end;
    }

    figure {
        margin: 0;
    }

    img {
        max-width: 900px;
        background: repeating-conic-gradient(#6a7a5a 0% 25%, #59684b 0% 50%) 50% / 20px 20px;
    }

    figcaption {
        font: 12px sans-serif;
    }
</style>
