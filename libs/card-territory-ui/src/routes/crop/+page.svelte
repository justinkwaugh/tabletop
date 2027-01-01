<script lang="ts">
    // Setting where each card's square tile is cut from inside its art's black frame: drag a
    // tile's art to move its cut, double-click to put it back as saved; the zoom, the same for
    // every card, is set above, its saved level marked. Save writes board/squareFocus.ts through
    // the dev server.
    // Not part of any title.
    import { COIN_SIZE_RANGE, TAROT_CARDS, tarotCardName } from '@tabletop/card-territory'
    import {
        artSize,
        CardDrawing,
        coinLook,
        coinSlots,
        coinSpots,
        insideFrame,
        SQUARE_ACROSS,
        SQUARE_FOCUS,
        SQUARE_SIDE,
        SQUARE_ZOOM
    } from '$lib/index.js'
    import { useToolCards } from '../toolCards.js'

    useToolCards()

    const side = SQUARE_SIDE
    const size = { width: side, height: side }
    const ZOOM = { least: 1, most: 2, step: 0.005 }

    let saved = $state({
        zoom: SQUARE_ZOOM,
        focus: [...SQUARE_FOCUS],
        across: TAROT_CARDS.map((cardId) => SQUARE_ACROSS[cardId] ?? 0.5)
    })
    // Each card's cut held inside its art's black frame (board/squareCut.ts): a saved cut that
    // reached past it shows as changed until saved again.
    const inside = (level: number, cut: { across?: number; focus?: number }) =>
        insideFrame(side, { zoom: level, across: cut.across ?? 0.5, focus: cut.focus ?? 0.5 })
    let zoom = $state(Math.max(1, SQUARE_ZOOM))
    let focus = $state(
        TAROT_CARDS.map((cardId) => inside(SQUARE_ZOOM, { focus: SQUARE_FOCUS[cardId] }).focus)
    )
    let across = $state(
        TAROT_CARDS.map((cardId) => inside(SQUARE_ZOOM, { across: SQUARE_ACROSS[cardId] }).across)
    )
    let status = $state('')

    function setZoom(level: number) {
        zoom = level
        for (const cardId of TAROT_CARDS) {
            const cut = inside(level, { across: across[cardId], focus: focus[cardId] })
            focus[cardId] = cut.focus
            across[cardId] = cut.across
        }
    }

    const changed = (cardId: number) =>
        Math.abs((focus[cardId] ?? 0) - (saved.focus[cardId] ?? 0)) > 1e-4 ||
        Math.abs((across[cardId] ?? 0) - (saved.across[cardId] ?? 0)) > 1e-4
    const anyChanged = $derived(
        Math.abs(zoom - saved.zoom) > 1e-4 || TAROT_CARDS.some((cardId) => changed(cardId))
    )

    // Dragging a tile's art: the cut moves the other way, by the art's share the pointer moves.
    let dragging: { cardId: number; x: number; y: number; scale: number } | undefined
    function grab(event: PointerEvent & { currentTarget: SVGSVGElement }, cardId: number) {
        const target = event.currentTarget
        target.setPointerCapture(event.pointerId)
        const scale = target.getBoundingClientRect().width / (side + 4)
        dragging = { cardId, x: event.clientX, y: event.clientY, scale }
    }
    function drag(event: PointerEvent) {
        if (!dragging) return
        const { cardId, scale } = dragging
        const art = artSize(side, zoom)
        const dx = (event.clientX - dragging.x) / scale
        const dy = (event.clientY - dragging.y) / scale
        dragging = { ...dragging, x: event.clientX, y: event.clientY }
        const cut = inside(zoom, {
            across: (across[cardId] ?? 0.5) - dx / art.width,
            focus: (focus[cardId] ?? 0.5) - dy / art.height
        })
        focus[cardId] = cut.focus
        across[cardId] = cut.across
    }
    function drop() {
        dragging = undefined
    }
    function restore(cardId: number) {
        const cut = inside(zoom, {
            across: saved.across[cardId],
            focus: saved.focus[cardId]
        })
        focus[cardId] = cut.focus
        across[cardId] = cut.across
    }

    async function save() {
        status = 'Saving…'
        const cut = { zoom, focus: [...focus], across: [...across] }
        const response = await fetch('/__square-focus', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(cut)
        })
        if (response.ok) {
            saved = cut
            status = 'Saved to board/squareFocus.ts'
        } else {
            status = `Not saved: ${await response.text()}`
        }
    }
    function revert() {
        zoom = Math.max(1, saved.zoom)
        for (const cardId of TAROT_CARDS) restore(cardId)
        status = ''
    }

    const mark = (level: number) => ((level - ZOOM.least) / (ZOOM.most - ZOOM.least)) * 100
</script>

<div class="page">
    <header>
        <label class="zoom">
            <span>Zoom {zoom.toFixed(3)}</span>
            <span class="track">
                <input
                    type="range"
                    min={ZOOM.least}
                    max={ZOOM.most}
                    step={ZOOM.step}
                    value={zoom}
                    oninput={(event) => setZoom(Number(event.currentTarget.value))}
                />
                <span class="saved" style:left="{mark(saved.zoom)}%" title="Saved">
                    ▲ {saved.zoom.toFixed(3)}
                </span>
            </span>
        </label>
        <label>
            Coins
            <input
                type="range"
                min={COIN_SIZE_RANGE.min}
                max={COIN_SIZE_RANGE.max}
                step={COIN_SIZE_RANGE.step}
                bind:value={coinLook.size}
            />
            {coinLook.size}×
        </label>
        <button type="button" onclick={save} disabled={!anyChanged}>Save</button>
        <button type="button" onclick={revert} disabled={!anyChanged}>Revert</button>
        <span class="status">{status}</span>
    </header>
    <p class="hint">
        Drag a tile's art to move its cut; double-click a tile to put it back as saved.
    </p>
    <div class="deck">
        {#each TAROT_CARDS as cardId (cardId)}
            <figure class:changed={changed(cardId)}>
                <svg
                    role="img"
                    aria-label={tarotCardName(cardId)}
                    viewBox="{-side / 2 - 2} {-side / 2 - 2} {side + 4} {side + 4}"
                    width={side + 4}
                    height={side + 4}
                    onpointerdown={(event) => grab(event, cardId)}
                    onpointermove={drag}
                    onpointerup={drop}
                    onpointercancel={drop}
                    ondblclick={() => restore(cardId)}
                >
                    <CardDrawing
                        {cardId}
                        width={side}
                        height={side}
                        coins={coinSpots(size, coinSlots(cardId).length)}
                        crop={{
                            zoom,
                            across: across[cardId] ?? 0.5,
                            focus: focus[cardId] ?? 0.5
                        }}
                    />
                </svg>
                <figcaption>{tarotCardName(cardId)}</figcaption>
            </figure>
        {/each}
    </div>
</div>

<style>
    .page {
        min-height: 100vh;
        padding: 12px;
        background: #3b3550;
        color: #eee;
        font: 13px sans-serif;
    }
    header {
        position: sticky;
        top: 0;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 16px;
        padding: 8px 0 18px;
        background: #3b3550;
    }
    .zoom {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .track {
        position: relative;
        display: inline-block;
        width: 320px;
    }
    .track input {
        width: 100%;
    }
    .saved {
        position: absolute;
        top: 100%;
        transform: translateX(-50%);
        color: #fbbf24;
        font-size: 11px;
        white-space: nowrap;
        pointer-events: none;
    }
    button {
        padding: 4px 12px;
        border: 1px solid #6b7280;
        border-radius: 5px;
        background: #4b4566;
        color: inherit;
    }
    button:disabled {
        opacity: 0.4;
    }
    .status {
        color: #a7f3d0;
    }
    .hint {
        margin: 0 0 10px;
        color: #bbb;
    }
    .deck {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
    }
    figure {
        margin: 0;
        padding: 2px;
        border-radius: 8px;
        text-align: center;
    }
    figure.changed {
        outline: 2px solid #fbbf24;
    }
    svg {
        display: block;
        cursor: grab;
        touch-action: none;
        user-select: none;
    }
    svg:active {
        cursor: grabbing;
    }
</style>
