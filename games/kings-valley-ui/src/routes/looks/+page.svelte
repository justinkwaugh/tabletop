<script lang="ts">
    // Draws the looks for scripts/render-looks.mjs to save (`window.kingsValleyLooks`): with
    // `?look=<name>` that one piece look, with `?part=boards` the board's pictures (`&style=<name>`
    // for one style's), and with no query every look, shown for a look over. With
    // `?part=sheets` it draws nothing, and names the looks each sheet holds. `&draft` draws a piece
    // with one sample to a pixel, quickly, for a look at how it moves before drawing it well.
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { BOARD_STYLES } from '@tabletop/kings-valley'
    import { boardLooks, lookSheets, pieceLooks } from '$lib/board/art/catalog.js'
    import type { Raster } from '$lib/board/art/noise.js'

    const params = new URL(window.location.href).searchParams
    const only = params.get('look')
    const supersample = params.has('draft') ? 1 : undefined
    const part = params.get('part')
    const boards = part === 'boards'
    const style = BOARD_STYLES.find((name) => name === params.get('style'))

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

    function saved(name: string, raster: Raster) {
        return {
            name,
            width: raster.width,
            height: raster.height,
            anchorX: raster.anchorX,
            anchorY: raster.anchorY,
            rgba: base64(raster.rgba)
        }
    }

    async function drawAll() {
        if (part === 'sheets') {
            const sheets = lookSheets().map(({ name, looks }) => ({
                name,
                looks: looks.map((look) => look.name)
            }))
            Reflect.set(window, 'kingsValleyLooks', { sheets })
            status = 'ready'
            return
        }
        const pieces = []
        const pictures = []
        if (!boards) {
            for (const look of pieceLooks()) {
                if (only !== null && look.name !== only) continue
                const raster = look.draw(supersample)
                pieces.push(saved(look.name, raster))
                shown = [...shown, { name: look.name, url: canvasOf(raster).toDataURL() }]
                await nextFrame()
            }
        }
        if (boards || only === null) {
            for (const look of boardLooks(style)) {
                const dataUrl = canvasOf(look.draw()).toDataURL('image/webp', 0.86)
                pictures.push({ name: look.name, dataUrl })
                shown = [...shown, { name: look.name, url: dataUrl }]
                await nextFrame()
            }
        }
        Reflect.set(window, 'kingsValleyLooks', { pieces, boards: pictures })
        status = 'ready'
    }

    // Drawn once: what drawAll reads as it goes must not run it again.
    const start: Attachment = () => {
        untrack(() => void drawAll())
    }
</script>

<main {@attach start}>
    <h1>King's Valley looks: {status}</h1>
    <div class="grid">
        {#each shown as look (look.name)}
            <figure>
                <img src={look.url} alt={look.name} />
                <figcaption>{look.name}</figcaption>
            </figure>
        {/each}
    </div>
</main>

<style>
    main {
        padding: 16px;
        background: #6b6356;
        min-height: 100vh;
        color: #f4efe4;
        font-family: system-ui, sans-serif;
    }

    .grid {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
    }

    figure {
        margin: 0;
    }

    img {
        max-width: 480px;
        background: repeating-conic-gradient(#5d564a 0 25%, #73695b 0 50%) 0 0 / 16px 16px;
    }
</style>
