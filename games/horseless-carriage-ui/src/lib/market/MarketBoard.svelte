<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { visualClientRect } from '@tabletop/frontend-components'
    import {
        Axis,
        DIMENSION_NAMES,
        MARKET_SIZE,
        NICHES_PER_SPEC,
        QUADRANTS,
        QUADRANT_NAMES,
        VEHICLES,
        cellKey,
        priceIn,
        requirement,
        segmentOf,
        vehicleCounts,
        type Cell,
        type Niche,
        type Rect
    } from '@tabletop/horseless-carriage'
    import { MarketScenes, windowKey } from '$lib/animators/marketScenes.svelte.js'
    import { pressKey } from '$lib/components/pressKey.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandPiece from '$lib/pieces/BrandPiece.svelte'
    import { yearOfLeaving } from '$lib/words/marketWords.js'
    import NicheContents from './NicheContents.svelte'
    import WindowFrame from './WindowFrame.svelte'
    import {
        BAR,
        BARS,
        BOARD,
        FIELD,
        NICHE,
        NICHES,
        ORIGIN,
        PITCH,
        SEGMENT_EDGES,
        nicheBox,
        nicheCorner,
        quadrantRect
    } from './marketShape.js'

    const session = getGameSession()
    const { sales, cards } = session
    const scenes = new MarketScenes(session)
    const market = $derived(scenes.drawn)

    const blocks = Array.from({ length: MARKET_SIZE / NICHES_PER_SPEC }, (_unused, index) => index)

    const leaving = $derived(yearOfLeaving(market))
    const fate = $derived(leaving && `leaves ${leaving}`)
    // The shades of the segments come from the company's own color.
    const tint = $derived(session.me ? session.colorOf(session.me.playerId) : 'var(--hc-ink-quiet)')

    const niches = $derived(
        NICHES.map((cell) => {
            const niche = market.niche(cell.x, cell.y)
            const key = cellKey(cell)
            return {
                cell,
                key,
                corner: nicheCorner(cell),
                segment: segmentOf(cell.x, cell.y),
                price: priceIn(market, cell),
                sparks: niche?.sparks ?? vehicleCounts(),
                buyers: niche?.buyers ?? vehicleCounts(),
                solid: VEHICLES.some(
                    (type) =>
                        (niche?.buyers[type] ?? 0) > 0 ||
                        cards.preview.get(key)?.includes(type) === true
                ),
                offer: sales.offers.get(key),
                later: sales.later.get(key),
                coming: cards.preview.get(key) ?? []
            }
        })
    )

    /** The window through which the sale in question goes, the one outline on the board by then. */
    const pane = $derived(sales.offer ? sales.window : undefined)
    // The market around it.
    const shade = $derived.by(() => {
        if (!pane) return undefined
        const { x, y, width, height } = nicheBox(pane)
        return `M${ORIGIN.x} ${ORIGIN.y}h${FIELD}v${FIELD}h${-FIELD}ZM${x} ${y}h${width}v${height}h${-width}Z`
    })

    let board: SVGSVGElement | undefined = $state()

    type Pointer = { clientX: number; clientY: number }

    // The place on the market in niches.
    function nicheAt({ clientX, clientY }: Pointer) {
        if (!board) throw Error('The board is not on screen')
        const { left, top, width, height } = visualClientRect(board)
        const scale = Math.min(width / BOARD.width, height / BOARD.height)
        const x = (clientX - left - (width - BOARD.width * scale) / 2) / scale
        const y = (clientY - top - (height - BOARD.height * scale) / 2) / scale
        return { x: (x - ORIGIN.x) / PITCH, y: MARKET_SIZE - (y - ORIGIN.y) / PITCH }
    }

    // The window can be taken anywhere, its frame included.
    const handle = $derived(pane && sales.isPlacing ? pane : undefined)
    const FRAME = 0.15
    function isOnHandle(pointer: Pointer): boolean {
        if (!handle) return false
        const { x, y } = nicheAt(pointer)
        return (
            x > handle.x - FRAME &&
            x < handle.x + handle.width + FRAME &&
            y > handle.y - FRAME &&
            y < handle.y + handle.height + FRAME
        )
    }

    // The window moves with the pointer instead of the view, which listens on an element around.
    const holdStill: Attachment<SVGSVGElement> = (node) => {
        const keep = (event: MouseEvent | TouchEvent) => {
            const [pointer, ...others] = event instanceof MouseEvent ? [event] : event.touches
            if (others.length === 0 && isOnHandle(pointer)) event.stopPropagation()
        }
        node.addEventListener('mousedown', keep)
        node.addEventListener('touchstart', keep, { passive: true })
        return () => {
            node.removeEventListener('mousedown', keep)
            node.removeEventListener('touchstart', keep)
        }
    }

    // A press on the window that has not moved yet may still choose the niche under it.
    let hold: { from: Pointer; pointerId: number; x: number; y: number } | undefined
    let isDragging = $state(false)
    let wasDragged = false
    const SLACK = 6

    function down(event: PointerEvent) {
        wasDragged = false
        if (!handle || event.button !== 0 || !event.isPrimary || !isOnHandle(event)) return
        const at = nicheAt(event)
        hold = {
            from: { clientX: event.clientX, clientY: event.clientY },
            pointerId: event.pointerId,
            x: at.x - handle.x - handle.width / 2,
            y: at.y - handle.y - handle.height / 2
        }
    }

    function drag(event: PointerEvent) {
        if (hold?.pointerId !== event.pointerId) return
        const { from, x, y } = hold
        const moved = Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY)
        if (!isDragging && moved < SLACK) return
        if (!isDragging) {
            isDragging = true
            board?.setPointerCapture(event.pointerId)
        }
        const at = nicheAt(event)
        sales.dragWindow(at.x - x, at.y - y)
    }

    function drop() {
        hold = undefined
        if (!isDragging) return
        isDragging = false
        wasDragged = true
        sales.dropWindow()
    }

    // The end of a drag is no press on the niche below.
    function swallowClick(event: MouseEvent) {
        if (wasDragged) event.stopPropagation()
        wasDragged = false
    }

    const isChosen = (cell: Cell) =>
        sales.niche !== undefined && cellKey(sales.niche) === cellKey(cell)
</script>

{#snippet tag(sum: string)}
    {@const width = 18 + 10 * sum.length}
    <rect class="tag" x={NICHE + 5 - width} y="-6" {width} height="27"></rect>
    <text class="sum" x={NICHE + 5 - width / 2} y="14">{sum}</text>
{/snippet}

{#snippet axis(which: Axis)}
    {@const dimension = market.tracks[which]}
    {@const isObsolete = market.tracks.obsolete === which}
    {@const bar = BARS[which]}
    {@const isUpright = which === Axis.Left}
    <g class="axis" data-axis={which} transform="translate({bar.x} {bar.y})">
        <rect width={bar.width} height={bar.height} rx="4" fill="var(--hc-{dimension})"></rect>
        {#if isObsolete && fate}
            <rect width={bar.width} height={bar.height} rx="4" fill="url(#hc-worn)"></rect>
        {/if}
        {#each blocks as block (block)}
            {@const along = (block * 2 + 1) * PITCH}
            <text
                class="needed"
                x={isUpright ? bar.width / 2 : along}
                y={isUpright ? FIELD - along + 8 : bar.height / 2 + 8}
                >{requirement(market, which, block * 2)}</text
            >
        {/each}
        <g
            transform={isUpright
                ? `translate(${bar.width / 2} ${FIELD / 2}) rotate(-90)`
                : `translate(${FIELD / 2} ${bar.height / 2})`}
        >
            <text class="spec" y="6.5">{DIMENSION_NAMES[dimension]}</text>
            {#if isObsolete && fate}
                <rect
                    x={2 * PITCH - 48}
                    y={3 - BAR / 2}
                    width="96"
                    height={BAR - 6}
                    fill="var(--hc-{dimension})"
                ></rect>
                <text class="fate" x={2 * PITCH} y="6">{fate}</text>
            {/if}
        </g>
    </g>
{/snippet}

<svg
    bind:this={board}
    class="market"
    class:compact={session.compact}
    class:dragging={isDragging}
    style:--tint={tint}
    viewBox="0 0 {BOARD.width} {BOARD.height}"
    width={BOARD.width}
    height={BOARD.height}
    role="group"
    aria-label="Market"
    onpointerdown={down}
    onpointermove={drag}
    onclickcapture={swallowClick}
    onpointerup={drop}
    onpointercancel={drop}
    {@attach holdStill}
    {@attach scenes.attach}
>
    <defs>
        <pattern
            id="hc-worn"
            width="11"
            height="11"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
        >
            <rect width="4.5" height="11" class="worn"></rect>
        </pattern>
    </defs>

    <rect class="ground" x={ORIGIN.x} y={ORIGIN.y} width={FIELD} height={FIELD}></rect>
    {#each niches as { cell, key, corner, segment } (key)}
        <rect
            class="niche segment-{segment}"
            x={corner.x}
            y={corner.y}
            width={NICHE}
            height={NICHE}
        >
            <title
                >{`${DIMENSION_NAMES[market.tracks[Axis.Bottom]]} ${requirement(market, Axis.Bottom, cell.x)}, ${DIMENSION_NAMES[market.tracks[Axis.Left]]} ${requirement(market, Axis.Left, cell.y)}`}</title
            >
        </rect>
    {/each}
    <path
        class="cross"
        d="M{ORIGIN.x + FIELD / 2} {ORIGIN.y}v{FIELD}M{ORIGIN.x} {ORIGIN.y + FIELD / 2}h{FIELD}"
    ></path>
    {#each SEGMENT_EDGES as edge (edge)}<path class="step" d={edge}></path>{/each}
    <rect class="frame-edge" x={ORIGIN.x} y={ORIGIN.y} width={FIELD} height={FIELD}></rect>
    {@render axis(Axis.Bottom)}
    {@render axis(Axis.Left)}

    {#each niches as { cell, key, corner, sparks, buyers, coming, offer, later, price, solid } (key)}
        <g
            transform="translate({corner.x} {corner.y})"
            class="content"
            data-niche={key}
            class:behind={sales.selling && offer === undefined}
        >
            <NicheContents {sparks} {buyers} {coming} />
            {#if price > 0 && !later && (pane ? !isChosen(cell) : !offer)}
                <text class="price" class:solid x={NICHE - 3} y={session.compact ? 16 : 14}
                    >${price}</text
                >
            {/if}
        </g>
    {/each}

    {#each scenes.laid.windows as placed (windowKey(placed))}
        <g data-window={windowKey(placed)}>
            <WindowFrame rect={placed.rect} playerId={placed.playerId} />
        </g>
    {/each}
    {#if pane && session.me}
        <path class="shade" d={shade} fill-rule="evenodd"></path>
        {#if handle}
            <rect class="handle" data-handle {...nicheBox(handle, FRAME * PITCH)}></rect>
        {/if}
        <WindowFrame rect={pane} playerId={session.me.playerId} fresh />
    {/if}

    {#each niches as { cell, key, corner, offer, later } (key)}
        {#if offer}
            {@const chosen = isChosen(cell)}
            <g
                class="offer"
                class:chosen
                transform="translate({corner.x} {corner.y})"
                role="button"
                tabindex="0"
                aria-label="Sell here for ${offer.earned}"
                aria-pressed={chosen}
                onclick={() => sales.pressNiche(cell)}
                onkeydown={(event) => pressKey(event, () => sales.pressNiche(cell))}
            >
                <rect class="target" x="-3" y="-3" width={PITCH} height={PITCH}></rect>
                <rect
                    class="frame"
                    class:quiet={pane}
                    x="-1"
                    y="-1"
                    width={NICHE + 2}
                    height={NICHE + 2}
                ></rect>
                {#if !pane || chosen}{@render tag(`$${offer.earned}`)}{/if}
            </g>
        {/if}
        {#if later}
            <g class="later" data-later={key} transform="translate({corner.x} {corner.y})"
                >{@render tag(`+$${later}`)}</g
            >
        {/if}
    {/each}

    {#each scenes.marked as cell (cellKey(cell))}
        {@const corner = nicheCorner(cell)}
        <rect
            class="mark"
            data-mark={cellKey(cell)}
            x={corner.x - 1}
            y={corner.y - 1}
            width={NICHE + 2}
            height={NICHE + 2}
        ></rect>
    {/each}
    {#if scenes.sale}
        {@const { niche, proceeds, playerId } = scenes.sale}
        {@const corner = nicheCorner(niche)}
        <g
            class="proceeds"
            data-mark={cellKey(niche)}
            transform="translate({corner.x + NICHE / 2} {corner.y + NICHE / 2})"
        >
            <rect x="-40" y="-19" width="80" height="38" rx="5" fill={session.colorOf(playerId)}
            ></rect>
            <text y="8" fill={session.inkOn(playerId)}>+${proceeds}</text>
        </g>
    {/if}

    {#each scenes.laid.cardsInPlay as { playerId, quadrant }, index (playerId)}
        {@const before = scenes.laid.cardsInPlay
            .slice(0, index)
            .filter((card) => card.quadrant === quadrant).length}
        {@const box = nicheBox(quadrantRect(quadrant))}
        <g data-card={playerId} transform="translate({box.x + 10 + before * 45} {box.y + 10})">
            <title>A card of {session.getPlayerName(playerId)}</title>
            <rect class="card" width="56" height="78" rx="6" fill={session.colorOf(playerId)}
            ></rect>
            <rect class="card-line" x="6" y="6" width="44" height="66" rx="3"></rect>
            <circle class="card-seal" cx="28" cy="39" r="18"></circle>
            <BrandPiece {playerId} size={25} x={28} y={39} />
        </g>
    {/each}
    {#if cards.card}
        {#each QUADRANTS as quadrant (quadrant)}
            {@const box = nicheBox(quadrantRect(quadrant), -3)}
            <g
                class="quadrant"
                class:chosen={cards.quadrant === quadrant}
                role="button"
                tabindex="0"
                aria-label="Quadrant {QUADRANT_NAMES[quadrant]}"
                aria-pressed={cards.quadrant === quadrant}
                onclick={() => cards.chooseQuadrant(quadrant)}
                onkeydown={(event) => pressKey(event, () => cards.chooseQuadrant(quadrant))}
            >
                <rect x={box.x} y={box.y} width={box.width} height={box.height}></rect>
                <circle cx={box.x + box.width / 2} cy={box.y + box.height / 2} r="31"></circle>
                <text x={box.x + box.width / 2} y={box.y + box.height / 2 + 11}
                    >{QUADRANT_NAMES[quadrant]}</text
                >
            </g>
        {/each}
    {/if}
</svg>

<style>
    .market {
        display: block;
        overflow: hidden;
        user-select: none;
    }

    .ground {
        fill: var(--hc-cream);
    }

    .niche {
        fill: color-mix(in srgb, var(--tint) var(--share), var(--hc-cream));
        stroke: var(--hc-ink);
        stroke-width: 1.2;
    }

    .segment-0 {
        --share: 0%;
    }

    .segment-1 {
        --share: 17%;
    }

    .segment-2 {
        --share: 36%;
    }

    .segment-3 {
        --share: 56%;
    }

    .cross {
        stroke: var(--hc-ink);
        stroke-width: 1.6;
    }

    .step,
    .frame-edge {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 4;
        stroke-linecap: square;
    }

    .frame-edge {
        stroke-width: 5;
    }

    text {
        font-family: var(--hc-display);
        text-anchor: middle;
        pointer-events: none;
    }

    .price {
        font-size: 12.5px;
        text-anchor: end;
        fill: var(--hc-ink);
    }

    .price.solid {
        fill: var(--hc-cream);
    }

    .axis rect:first-child {
        stroke: var(--hc-ink);
        stroke-width: 3;
    }

    .worn {
        fill: var(--hc-ink);
        opacity: 0.2;
    }

    .axis text {
        fill: #fff;
    }

    .needed {
        font-size: 21px;
    }

    .spec {
        font-size: 15px;
    }

    .fate {
        font-family: var(--hc-body);
        font-size: 17px;
    }

    .compact .price {
        font-size: 15px;
    }

    .compact .sum {
        font-size: 19px;
    }

    .content {
        pointer-events: none;
    }

    .behind {
        opacity: 0.7;
    }

    .offer,
    .quadrant {
        cursor: pointer;
        outline: none;
        touch-action: manipulation;
    }

    .target {
        fill: transparent;
    }

    .frame {
        fill: none;
        stroke: var(--hc-pick);
        stroke-width: 6;
    }

    .tag {
        fill: var(--hc-pick);
        stroke: var(--hc-ink);
        stroke-width: 2.5;
    }

    .sum {
        font-size: 17px;
        fill: var(--hc-ink);
    }

    .frame.quiet {
        stroke: transparent;
    }

    .offer.chosen .tag {
        fill: var(--hc-ink);
    }

    .offer.chosen .sum {
        fill: var(--hc-pick);
    }

    .handle {
        fill: transparent;
        cursor: grab;
    }

    .dragging,
    .dragging :is(.handle, .offer) {
        cursor: grabbing;
    }

    .later {
        pointer-events: none;
    }

    .later .tag {
        fill: var(--hc-cream);
    }

    .shade {
        fill: var(--hc-ink);
        opacity: 0.42;
        pointer-events: none;
    }

    .offer:focus-visible .frame,
    .quadrant:focus-visible rect {
        stroke: var(--hc-ink);
        stroke-width: 8;
    }

    .mark {
        fill: none;
        stroke: var(--hc-pick);
        stroke-width: 6;
        pointer-events: none;
    }

    .proceeds rect {
        stroke: var(--hc-ink);
        stroke-width: 3;
    }

    .proceeds text {
        font-size: 23px;
    }

    .card {
        stroke: var(--hc-ink);
        stroke-width: 4;
    }

    .card-line {
        fill: none;
        stroke: var(--hc-cream);
        stroke-width: 1.6;
    }

    .card-seal {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 2.5;
    }

    .quadrant rect {
        fill: color-mix(in srgb, var(--hc-pick) 16%, transparent);
        stroke: var(--hc-pick);
        stroke-width: 7;
    }

    .quadrant circle {
        fill: var(--hc-ink);
        stroke: var(--hc-pick);
        stroke-width: 4;
    }

    .quadrant text {
        font-size: 30px;
        fill: var(--hc-cream);
    }

    .quadrant.chosen rect {
        fill: transparent;
        stroke: var(--hc-ink);
    }

    .quadrant.chosen :is(circle, text) {
        display: none;
    }

    @media (hover: hover) {
        .quadrant:not(.chosen):hover rect {
            fill: color-mix(in srgb, var(--hc-pick) 36%, transparent);
        }

        .offer:not(.chosen):hover .frame {
            stroke: var(--hc-ink);
        }
    }
</style>
