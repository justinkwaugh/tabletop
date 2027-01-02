<script lang="ts">
    // Draws the looks for scripts/render-looks.mjs to save (`window.streetcarLooks`): with
    // `?look=<name>&sheet=<view>` that one piece look, with `?part=boards` the ground's pictures,
    // and with no query every look, shown for a look over. With `?part=sheets` it draws nothing,
    // and names the looks each sheet holds. `&draft` draws with one sample to a pixel.
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { boardLooks, lookSheets, pieceLooks } from '$lib/board/art/catalog.js'
    import type { Raster } from '$lib/board/art/noise.js'

    const params = new URL(window.location.href).searchParams
    const only = params.get('look')
    const onlySheet = params.get('sheet')
    // `&prefix=<start>` draws only the looks whose names start so, to look over a few.
    const prefix = params.get('prefix')
    const supersample = params.has('draft') ? 1 : undefined
    const part = params.get('part')
    const boards = part === 'boards'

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
        if (part === 'sheets') {
            const sheets = lookSheets().map(({ name, looks }) => ({
                name,
                looks: looks.map((look) => look.name)
            }))
            Reflect.set(window, 'streetcarLooks', { sheets })
            status = 'ready'
            return
        }
        const pieces = []
        const pictures = []
        if (!boards) {
            for (const look of pieceLooks()) {
                if (only !== null && look.name !== only) continue
                if (prefix !== null && !look.name.startsWith(prefix)) continue
                if (onlySheet !== null && look.sheet !== onlySheet) continue
                const raster = look.draw(supersample)
                pieces.push({
                    name: look.name,
                    sheet: look.sheet,
                    width: raster.width,
                    height: raster.height,
                    anchorX: raster.anchorX,
                    anchorY: raster.anchorY,
                    rgba: base64(raster.rgba)
                })
                shown = [
                    ...shown,
                    { name: `${look.name} (${look.sheet})`, url: canvasOf(raster).toDataURL() }
                ]
                await nextFrame()
            }
        }
        if (boards || (only === null && onlySheet === null && prefix === null)) {
            for (const look of boardLooks()) {
                const dataUrl = canvasOf(look.draw()).toDataURL('image/webp', 0.88)
                pictures.push({ name: look.name, dataUrl })
                shown = [...shown, { name: look.name, url: dataUrl }]
                await nextFrame()
            }
        }
        Reflect.set(window, 'streetcarLooks', { pieces, boards: pictures })
        status = 'ready'
    }

    // Drawn once: what drawAll reads as it goes must not run it again.
    const start: Attachment = () => {
        untrack(() => void drawAll())
    }
</script>

<main {@attach start}>
    <h1>Streetcar Suburb looks: {status}</h1>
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
        background: #6d7a63;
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
        max-width: 900px;
        background: repeating-conic-gradient(#8a9a7c 0 25%, #96a688 0 50%) 0 0 / 16px 16px;
    }
</style>
