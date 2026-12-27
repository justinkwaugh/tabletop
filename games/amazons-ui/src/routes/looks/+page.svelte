<script lang="ts">
    // Draws every look for scripts/render-looks.mjs to save (`window.amazonsLooks`), or, with
    // `?explore`, a side-by-side of each material on a piece of the board for choosing between.
    // `?amazon=` and `?arrow=` pick the materials the saved looks use; `?part=pieces`,
    // `?part=amazons-<color>[-flat]`, `?part=amazon-shadows[-flat]` or `?part=craters-<key>` draws
    // only that share of them, so the script can draw them side by side.
    import type { Attachment } from 'svelte/attachments'
    import { Color } from '@tabletop/common'
    import type { AmazonColor } from '@tabletop/amazons'
    import {
        AMAZON_VARIANTS,
        ARROW_VARIANTS,
        amazonLooks,
        amazonRaster,
        amazonShadowLooks,
        arrowRaster,
        boardLooks,
        rubbleRaster,
        RUBBLE_OPTIONS,
        CRATER_OPTIONS,
        CRATER_CHOICES,
        craterLooks,
        craterRaster,
        designRaster,
        pieceLooks,
        type AmazonVariant,
        type ArrowVariant,
        type Look
    } from '$lib/board/art/catalog.js'
    import { drawBoardTop } from '$lib/board/art/boardLight.js'
    import { AMAZON_DESIGNS, facing } from '$lib/board/art/amazonDesigns.js'
    import type { Raster } from '$lib/board/art/noise.js'
    import { RIM_WIDTH, TILT } from '$lib/board/view.js'

    const params = new URL(window.location.href).searchParams
    const explore = params.has('explore')
    const rubble = params.has('rubble')
    const crater = params.has('crater')
    const designs = params.has('amazons')
    const headings = params.get('headings')
    const onboard = params.get('onboard')
    const amazonVariants = Object.keys(AMAZON_VARIANTS).filter(
        (key): key is AmazonVariant => key in AMAZON_VARIANTS
    )
    const arrowVariants = Object.keys(ARROW_VARIANTS).filter(
        (key): key is ArrowVariant => key in ARROW_VARIANTS
    )
    const amazon = amazonVariants.find((key) => key === params.get('amazon')) ?? 'marble'
    const arrow = arrowVariants.find((key) => key === params.get('arrow')) ?? 'jasper'
    const part = params.get('part')
    const craterKeys = Object.keys(CRATER_CHOICES).filter(
        (key) => part === null || part === `craters-${key}`
    )
    Reflect.set(window, 'amazonsCraterKeys', Object.keys(CRATER_CHOICES))
    // The amazons, a side and a view to each share, and the shadows at their feet, a view to each.
    const AMAZON_PARTS: { key: string; looks: () => Generator<Look> }[] = [
        ...([Color.White, Color.Black] satisfies AmazonColor[]).flatMap((color) =>
            [false, true].map((flat) => ({
                key: `amazons-${color}${flat ? '-flat' : ''}`,
                looks: () => amazonLooks(amazon, arrow, color, flat)
            }))
        ),
        ...[false, true].map((flat) => ({
            key: `amazon-shadows${flat ? '-flat' : ''}`,
            looks: () => amazonShadowLooks(flat)
        }))
    ]
    Reflect.set(
        window,
        'amazonsAmazonParts',
        AMAZON_PARTS.map(({ key }) => key)
    )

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
        const drawPieces = part === null || part === 'pieces'
        const amazonParts = AMAZON_PARTS.filter(({ key }) => part === null || part === key)
        const shares = [
            ...(drawPieces ? [pieceLooks(arrow)] : []),
            ...amazonParts.map(({ looks }) => looks())
        ]
        for (const share of shares) {
            for (const look of share) {
                pieces.push(look)
                shown = [...shown, { name: look.name, url: canvasOf(look.raster).toDataURL() }]
                await nextFrame()
            }
        }
        const boards: { name: string; dataUrl: string }[] = []
        for (const look of drawPieces ? boardLooks() : []) {
            const dataUrl = canvasOf(look.raster).toDataURL('image/webp', 0.86)
            boards.push({ name: look.name, dataUrl })
            shown = [...shown, { name: look.name, url: dataUrl }]
            await nextFrame()
        }
        const craters: Record<string, Look[]> = {}
        for (const key of craterKeys) {
            craters[key] = []
            for (const look of craterLooks(arrow, CRATER_CHOICES[key].style)) {
                craters[key].push(look)
                shown = [
                    ...shown,
                    { name: `${key} ${look.name}`, url: canvasOf(look.raster).toDataURL() }
                ]
                await nextFrame()
            }
        }
        const saved = (looks: Look[]) =>
            looks.map(({ name, raster }) => ({
                name,
                width: raster.width,
                height: raster.height,
                anchorX: raster.anchorX,
                anchorY: raster.anchorY,
                rgba: base64(raster.rgba)
            }))
        Reflect.set(window, 'amazonsLooks', {
            pieces: saved(pieces),
            boards,
            craters: Object.fromEntries(
                Object.entries(craters).map(([key, looks]) => [
                    key,
                    {
                        label: CRATER_CHOICES[key].label,
                        depth: CRATER_CHOICES[key].style.depth,
                        looks: saved(looks)
                    }
                ])
            )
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
                // A struck flagstone lies flat, squashed by the tilt as the board is.
                const strike = (column: number, row: number) => {
                    const raster = rubbleRaster(
                        arrowVariant,
                        (column + row) % 2 === 0,
                        column + row,
                        SAMPLE
                    )
                    context.drawImage(
                        canvasOf(raster),
                        column * SAMPLE,
                        lift + row * SAMPLE * TILT,
                        SAMPLE,
                        SAMPLE * TILT
                    )
                }
                strike(1, 0)
                strike(3, 1)
                strike(1, 2)
                place(arrowRaster(arrowVariant, 4, false, SAMPLE, 2), 1, 0)
                place(arrowRaster(arrowVariant, 2, false, SAMPLE, 2), 3, 1)
                const amazonAt = (color: AmazonColor, heading: number) =>
                    amazonRaster(variant, arrowVariant, color, heading, false, SAMPLE, 2)
                place(amazonAt(Color.White, 1), 0, 1)
                place(amazonAt(Color.Black, 4), 2, 1)
                place(arrowRaster(arrowVariant, 7, false, SAMPLE, 2), 1, 2)
                place(amazonAt(Color.Black, 6), 3, 3)
                place(amazonAt(Color.White, 3), 1, 3)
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

    // One busy patch of board, six squares by four, for each struck flagstone: arrows side by
    // side and leaning over amazons, at a desktop's size and a phone's.
    const PATCH: {
        arrows: [number, number, number][]
        amazons: [number, number, boolean, number][]
    } = {
        arrows: [
            [1, 0, 4],
            [2, 0, 2],
            [1, 1, 7],
            [2, 1, 3],
            [5, 0, 5],
            [4, 2, 6],
            [3, 3, 1],
            [0, 3, 0]
        ],
        amazons: [
            [0, 2, true, 1],
            [4, 1, false, 4],
            [2, 2, true, 7],
            [5, 3, false, 5]
        ]
    }
    // A struck flagstone for a square: drawn flat for the board's squash, or as the view sees it.
    // An arrow standing in a crater stands as deep as its floor, `sink` squares down.
    type Strike = (
        dark: boolean,
        seed: number,
        size: number,
        heading: number
    ) => { raster: Raster; flat: boolean; sink: number }
    function rubbleOptions(): [string, Strike][] {
        return Object.entries(RUBBLE_OPTIONS).map(([name, style]) => [
            name,
            (dark, seed, size) => ({
                raster: rubbleRaster(arrow, dark, seed, size, style),
                flat: true,
                sink: 0
            })
        ])
    }
    function craterOptions(): [string, Strike][] {
        const reference = RUBBLE_OPTIONS['F · Pale powder, few cracks']
        return [
            [
                'F · Flat, pale powder, few cracks (last round)',
                (dark, seed, size) => ({
                    raster: rubbleRaster(arrow, dark, seed, size, reference),
                    flat: true,
                    sink: 0
                })
            ],
            ...Object.entries(CRATER_OPTIONS).map(([name, style]): [string, Strike] => [
                name,
                (dark, seed, size, heading) => ({
                    raster: craterRaster(arrow, dark, seed, heading, size, false, style),
                    flat: false,
                    sink: style.depth
                })
            ])
        ]
    }
    async function drawPatches(options: [string, Strike][]): Promise<void> {
        const scales = [64, 32]
        const tops = new Map(scales.map((size) => [size, canvasOf(drawBoardTop(0, size))]))
        // Each piece drawn once, with its anchor, for every option.
        const pieces = new Map<string, { image: HTMLCanvasElement; x: number; y: number }>()
        const piece = (key: string, draw: () => Raster) => {
            let drawn = pieces.get(key)
            if (drawn === undefined) {
                const raster = draw()
                drawn = { image: canvasOf(raster), x: raster.anchorX, y: raster.anchorY }
                pieces.set(key, drawn)
            }
            return drawn
        }
        for (const [name, strike] of options) {
            const canvas = document.createElement('canvas')
            const cols = 6
            const rows = 4
            canvas.width = cols * 64 + 16 + cols * 32
            canvas.height = Math.round(rows * 64 * TILT) + 64
            const context = canvas.getContext('2d')
            if (context === null) throw Error('No canvas')
            let left = 0
            for (const size of scales) {
                const top = tops.get(size)
                if (top === undefined) throw Error('No top')
                const lift = size
                const offset = RIM_WIDTH * size
                context.drawImage(
                    top,
                    offset + 2 * size,
                    offset + 3 * size,
                    cols * size,
                    rows * size,
                    left,
                    lift,
                    cols * size,
                    rows * size * TILT
                )
                const sinks = new Map<string, number>()
                for (const [column, row, heading] of PATCH.arrows) {
                    const { raster, flat, sink } = strike(
                        (column + row) % 2 === 0,
                        column * 3 + row,
                        size,
                        heading
                    )
                    sinks.set(`${column},${row}`, sink)
                    const x = left + column * size
                    const y = lift + row * size * TILT
                    if (flat) {
                        context.drawImage(canvasOf(raster), x, y, size, size * TILT)
                    } else {
                        context.drawImage(
                            canvasOf(raster),
                            x + size / 2 - raster.anchorX,
                            y + (size * TILT) / 2 - raster.anchorY
                        )
                    }
                }
                const standing = [
                    ...PATCH.arrows.map(([column, row, heading]) => ({
                        column,
                        row,
                        raster: () => arrowRaster(arrow, heading, false, size, 2),
                        key: `arrow-${heading}-${size}`
                    })),
                    ...PATCH.amazons.map(([column, row, white, heading]) => ({
                        column,
                        row,
                        raster: () =>
                            amazonRaster(
                                amazon,
                                arrow,
                                white ? Color.White : Color.Black,
                                heading,
                                false,
                                size,
                                2
                            ),
                        key: `amazon-${white}-${heading}-${size}`
                    }))
                ].toSorted((a, b) => a.row - b.row || a.column - b.column)
                for (const { column, row, raster, key } of standing) {
                    const { image, x, y } = piece(key, raster)
                    context.drawImage(
                        image,
                        left + (column + 0.5) * size - x,
                        lift +
                            (row + 0.5) * size * TILT -
                            y +
                            (sinks.get(`${column},${row}`) ?? 0) * size * Math.sqrt(1 - TILT * TILT)
                    )
                }
                left += cols * 64 + 16
            }
            shown = [...shown, { name, url: canvas.toDataURL() }]
            await nextFrame()
        }
        status = 'ready'
    }

    // The amazons being tried, white and black, close up and at the size the board saves them.
    // `?amazons=A,C` draws only those.
    async function drawDesigns(): Promise<void> {
        const only = params
            .get('amazons')
            ?.split(',')
            .filter((key) => key !== '')
        const chosen = Object.entries(AMAZON_DESIGNS).filter(
            ([key]) => only === undefined || only.length === 0 || only.includes(key)
        )
        const close = Number(params.get('close') ?? 420)
        for (const [, design] of chosen) {
            const rasters = [
                designRaster(design, Color.White, false, close, 2),
                designRaster(design, Color.Black, false, close, 2),
                designRaster(design, Color.White, false, 160, 3),
                designRaster(design, Color.Black, false, 160, 3),
                designRaster(design, Color.White, true, 160, 3)
            ]
            const canvas = document.createElement('canvas')
            canvas.width = rasters.reduce((sum, raster) => sum + raster.width + 12, 0)
            canvas.height = Math.max(...rasters.map((raster) => raster.height))
            const context = canvas.getContext('2d')
            if (context === null) throw Error('No canvas')
            let left = 0
            for (const raster of rasters) {
                context.drawImage(canvasOf(raster), left, canvas.height - raster.height)
                left += raster.width + 12
            }
            shown = [...shown, { name: design.label, url: canvas.toDataURL() }]
            await nextFrame()
        }
        status = 'ready'
    }

    // One amazon facing each of the eight ways she can move or shoot, from +x round towards the
    // viewer, white and black: `?headings=B`, or several side by side with `?headings=B,B2`, and
    // only one colour with `&color=white`, only some headings with `&turns=1,2`, and
    // from straight above with `&flat`.
    async function drawHeadings(keys: string): Promise<void> {
        const size = Number(params.get('close') ?? 240)
        const turns =
            params.get('turns')?.split(',').map(Number) ?? Array.from({ length: 8 }, (_, k) => k)
        const colors = ([Color.White, Color.Black] satisfies AmazonColor[]).filter(
            (color) => !params.has('color') || params.get('color') === color
        )
        for (const key of keys.split(',')) {
            const design = AMAZON_DESIGNS[key]
            if (design === undefined) continue
            for (const color of colors) {
                const rasters = turns.map((k) =>
                    designRaster(
                        facing(design, (k * Math.PI) / 4),
                        color,
                        params.has('flat'),
                        size,
                        2
                    )
                )
                const canvas = document.createElement('canvas')
                canvas.width = rasters.reduce((sum, raster) => sum + raster.width + 8, 0)
                canvas.height = Math.max(...rasters.map((raster) => raster.height))
                const context = canvas.getContext('2d')
                if (context === null) throw Error('No canvas')
                let left = 0
                for (const raster of rasters) {
                    context.drawImage(canvasOf(raster), left, canvas.height - raster.height)
                    left += raster.width + 8
                }
                shown = [...shown, { name: `${design.label}, ${color}`, url: canvas.toDataURL() }]
                await nextFrame()
            }
        }
        status = 'ready'
    }

    // Amazons being tried on a patch of the board among arrows in their craters, facing every
    // way, as the board shows them and seen from straight above, at a desktop's size and a
    // phone's: `?onboard=B,B1`.
    const STANDING: [number, number, AmazonColor, number][] = [
        [0, 0, Color.Black, 7],
        [3, 1, Color.White, 0],
        [4, 1, Color.Black, 4],
        [0, 2, Color.White, 1],
        [2, 2, Color.White, 3],
        [5, 3, Color.Black, 6]
    ]
    type Standing = {
        label: string
        amazon: (color: AmazonColor, heading: number, flat: boolean, size: number) => Raster
    }
    async function drawOnBoard(entries: Standing[], views = [false, true]): Promise<void> {
        const scales = [64, 32]
        const cols = 6
        const rows = 4
        const style = CRATER_CHOICES.plain.style
        const tops = new Map(scales.map((size) => [size, canvasOf(drawBoardTop(0, size))]))
        for (const entry of entries) {
            for (const flat of views) {
                const tilt = flat ? 1 : TILT
                const canvas = document.createElement('canvas')
                canvas.width = cols * 64 + 16 + cols * 32
                canvas.height = Math.round(rows * 64 * tilt) + 96
                const context = canvas.getContext('2d')
                if (context === null) throw Error('No canvas')
                let left = 0
                for (const size of scales) {
                    const top = tops.get(size)
                    if (top === undefined) throw Error('No top')
                    const lift = flat ? size / 2 : size * 1.5
                    const offset = RIM_WIDTH * size
                    context.drawImage(
                        top,
                        offset + 2 * size,
                        offset + 3 * size,
                        cols * size,
                        rows * size,
                        left,
                        lift,
                        cols * size,
                        rows * size * tilt
                    )
                    const at = (raster: Raster, column: number, row: number, sink = 0) =>
                        context.drawImage(
                            canvasOf(raster),
                            left + (column + 0.5) * size - raster.anchorX,
                            lift + (row + 0.5) * size * tilt - raster.anchorY + sink
                        )
                    for (const [column, row, heading] of PATCH.arrows) {
                        const dark = (column + row) % 2 === 0
                        at(
                            craterRaster(arrow, dark, column * 3 + row, heading, size, flat, style),
                            column,
                            row
                        )
                    }
                    const sink = flat ? 0 : style.depth * size * Math.sqrt(1 - TILT * TILT)
                    const standing = [
                        ...PATCH.arrows.map(([column, row, heading]) => ({
                            column,
                            row,
                            sink,
                            raster: () => arrowRaster(arrow, heading, flat, size, 2)
                        })),
                        ...STANDING.map(([column, row, color, heading]) => ({
                            column,
                            row,
                            sink: 0,
                            raster: () => entry.amazon(color, heading, flat, size)
                        }))
                    ].toSorted((a, b) => a.row - b.row || a.column - b.column)
                    for (const { column, row, sink: down, raster } of standing) {
                        at(raster(), column, row, down)
                    }
                    left += cols * 64 + 16
                }
                shown = [
                    ...shown,
                    {
                        name: `${entry.label} · ${flat ? 'from above' : 'on the board'}`,
                        url: canvas.toDataURL()
                    }
                ]
                await nextFrame()
            }
        }
        status = 'ready'
    }

    const designsOnBoard = (keys: string): Standing[] =>
        keys.split(',').flatMap((key) => {
            const design = AMAZON_DESIGNS[key]
            if (design === undefined) return []
            return [
                {
                    label: design.label,
                    amazon: (color, heading, flat, size) =>
                        designRaster(facing(design, (heading * Math.PI) / 4), color, flat, size, 2)
                }
            ]
        })

    let started = false
    const start: Attachment = () => {
        if (started) return
        started = true
        void (onboard !== null
            ? drawOnBoard(designsOnBoard(onboard))
            : headings !== null
              ? drawHeadings(headings)
              : designs
                ? drawDesigns()
                : crater
                  ? drawPatches(craterOptions())
                  : rubble
                    ? drawPatches(rubbleOptions())
                    : explore
                      ? drawSamples()
                      : drawAll())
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
        max-width: min(100%, 1600px);
        background: repeating-conic-gradient(#6a7a5a 0% 25%, #59684b 0% 50%) 50% / 20px 20px;
    }

    figcaption {
        font: 12px sans-serif;
    }
</style>
