<script lang="ts">
    // Placing the circles a pyramid alone on a card stands aside from (board/dodge.ts), on the
    // tarot art or on the minimal faces: tap a card to add a circle, drag one to move it, tap one
    // to pick it and set its size and weight above, double-click one to take it off. On the
    // minimal faces each suit's pips share one set, shown on its two, and its royalty another,
    // shown on its king. The dashed boxes are what every
    // minimal face keeps off as well, and, orange, the key boxes a minimal face without circles
    // still uses. A lone large pyramid shows where it would stand, and, dotted, how far it may
    // move from where it would stand without dodging, set with the Dodge slider (the game's own
    // reach until moved; the slider changes only this page). Save writes board/dodgeZones.ts
    // through the dev server.
    // Not part of any title.
    import {
        COIN_SIZE_RANGE,
        Facing,
        isMajor,
        isRoyalty,
        minorCard,
        PyramidSize,
        SUITS,
        suitOf,
        TAROT_CARDS,
        tarotCardName
    } from '@tabletop/card-territory'
    import type { Point } from '@tabletop/common'
    import {
        CARD_LONG,
        CARD_SHORT,
        CardDrawing,
        cardLayout,
        coinEdge,
        coinLook,
        coinSlots,
        coinSpots,
        coinZone,
        type DodgeCircle,
        dodgeZones,
        emblemBoxes,
        emblemKeyBoxes,
        faceCircles,
        faceToSet,
        footprintOf,
        MINIMAL_MAJOR_DODGE,
        MINIMAL_PIP_DODGE,
        MINIMAL_ROYAL_DODGE,
        MINIMAL_STYLE,
        nameZone,
        poseOfFacing,
        slotOffsets,
        SQUARE_SIDE,
        tableFacing,
        TAROT_DODGE,
        TILTED_VIEW
    } from '$lib/index.js'
    import { SUIT_KEYS, type SuitKey, useToolCards } from '../toolCards.js'

    useToolCards()

    type Circle = [x: number, y: number, r: number, weight: number]
    type Suits = Record<SuitKey, Circle[]>
    type Zones = { tarot: Circle[][]; majors: Circle[][]; pips: Suits; royals: Suits }

    const copy = (sets: readonly (readonly DodgeCircle[])[]): Circle[][] =>
        sets.map((set) => set.map(([x, y, r, weight]): Circle => [x, y, r, weight]))
    const copySuits = (suits: Readonly<Record<SuitKey, readonly DodgeCircle[]>>): Suits => ({
        cup: copy([suits.cup])[0] ?? [],
        coin: copy([suits.coin])[0] ?? [],
        sword: copy([suits.sword])[0] ?? [],
        rod: copy([suits.rod])[0] ?? []
    })
    // The circles as saved in board/dodgeZones.ts.
    const savedZones = (): Zones => ({
        tarot: copy(TAROT_DODGE),
        majors: copy(MINIMAL_MAJOR_DODGE),
        pips: copySuits(MINIMAL_PIP_DODGE),
        royals: copySuits(MINIMAL_ROYAL_DODGE)
    })
    let zones: Zones = $state(savedZones())
    let saved: Zones = $state.raw(savedZones())
    const anyChanged = $derived(JSON.stringify(zones) !== JSON.stringify(saved))
    let status = $state('')

    let plain = $state(false)
    let square = $state(false)
    let preview = $state(true)
    // How far a lone pyramid may stand aside, as a share of its size, tried here only.
    let reach = $state(MINIMAL_STYLE.dodge)
    // How large the cards are drawn, for tapping on a phone.
    let scale = $state(1.4)
    // A new circle's radius, in the card's units, and its weight.
    let radius = $state(14)
    let weight = $state(3)

    const size = $derived(
        square
            ? { width: SQUARE_SIDE, height: SQUARE_SIDE }
            : { width: CARD_SHORT, height: CARD_LONG }
    )
    // Every card on the tarot art; on the minimal faces the majors, then each suit's pips' set on
    // its two and its royalty's on its king.
    const cards = $derived(
        plain
            ? [
                  ...TAROT_CARDS.filter((cardId) => isMajor(cardId)),
                  ...SUITS.flatMap((suit) => [minorCard(suit, 2), minorCard(suit, 14)])
              ]
            : TAROT_CARDS
    )

    // The set a card's circles are kept in.
    function setOf(cardId: number): Circle[] {
        if (!plain) return (zones.tarot[cardId] ??= [])
        if (isMajor(cardId)) return (zones.majors[cardId] ??= [])
        const suit = suitOf(cardId)
        const sets = isRoyalty(cardId) ? zones.royals : zones.pips
        return sets[suit === undefined ? 'cup' : SUIT_KEYS[suit]]
    }
    // A set's name, so a circle picked is the set's, not the card's.
    function setKey(cardId: number): string {
        if (!plain) return `tarot ${cardId}`
        if (isMajor(cardId)) return `major ${cardId}`
        const suit = suitOf(cardId)
        const kind = isRoyalty(cardId) ? 'royal' : 'pip'
        return `${kind} ${suit === undefined ? '' : SUIT_KEYS[suit]}`
    }

    let selected: { key: string; cardId: number; index: number } | undefined = $state()
    const selectedCircle = $derived.by(() => {
        if (!selected) return undefined
        return setOf(selected.cardId)[selected.index]
    })
    // The picked circle's radius in the card's units, as drawn.
    const selectedRadius = $derived.by(() => {
        if (!selected || !selectedCircle) return undefined
        const [placed] = faceCircles(selected.cardId, size.width, size.height, plain, [
            selectedCircle
        ])
        return placed?.r
    })

    function setRadius(value: number) {
        radius = value
        if (!selected || !selectedCircle) return
        const { r } = faceToSet(
            selected.cardId,
            size.width,
            size.height,
            plain,
            { x: 0, y: 0 },
            value
        )
        selectedCircle[2] = r
    }
    function setWeight(value: number) {
        weight = value
        if (selectedCircle) selectedCircle[3] = value
    }
    function remove() {
        if (!selected) return
        setOf(selected.cardId).splice(selected.index, 1)
        selected = undefined
    }
    function clearCard(cardId: number) {
        setOf(cardId).splice(0)
        selected = undefined
    }

    function svgPoint(svg: SVGSVGElement, event: PointerEvent | MouseEvent): Point {
        const matrix = svg.getScreenCTM()?.inverse()
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
        return { x: point.x, y: point.y }
    }

    // A press on a card: on a circle it picks and drags it; on the card, a tap that does not move
    // adds one.
    let press:
        { cardId: number; index?: number; from: Point; grab: Point; moved: boolean } | undefined
    type SvgPointerEvent = PointerEvent & { currentTarget: SVGSVGElement }
    function down(event: SvgPointerEvent, cardId: number) {
        const svg = event.currentTarget
        const at = svgPoint(svg, event)
        const hit = event.target instanceof Element ? event.target.closest('[data-index]') : null
        if (hit) {
            const index = Number(hit.getAttribute('data-index'))
            selected = { key: setKey(cardId), cardId, index }
            const [placed] = faceCircles(cardId, size.width, size.height, plain, [
                setOf(cardId)[index] ?? [0, 0, 0, 0]
            ])
            svg.setPointerCapture(event.pointerId)
            press = {
                cardId,
                index,
                from: { x: event.clientX, y: event.clientY },
                grab: { x: at.x - (placed?.x ?? 0), y: at.y - (placed?.y ?? 0) },
                moved: false
            }
            if (placed) radius = placed.r
            const circle = setOf(cardId)[index]
            if (circle) weight = circle[3]
            return
        }
        press = { cardId, from: { x: event.clientX, y: event.clientY }, grab: at, moved: false }
    }
    function move(event: SvgPointerEvent) {
        if (!press) return
        const far = Math.hypot(event.clientX - press.from.x, event.clientY - press.from.y)
        if (far > 6) press.moved = true
        if (press.index === undefined) return
        const circle = setOf(press.cardId)[press.index]
        if (!circle) return
        const at = svgPoint(event.currentTarget, event)
        const spot = faceToSet(
            press.cardId,
            size.width,
            size.height,
            plain,
            { x: at.x - press.grab.x, y: at.y - press.grab.y },
            0
        )
        circle[0] = spot.x
        circle[1] = spot.y
    }
    function up() {
        if (press && press.index === undefined && !press.moved) {
            const { cardId, grab } = press
            const spot = faceToSet(cardId, size.width, size.height, plain, grab, radius)
            const set = setOf(cardId)
            set.push([spot.x, spot.y, spot.r, weight])
            selected = { key: setKey(cardId), cardId, index: set.length - 1 }
        }
        press = undefined
    }
    function cancel() {
        press = undefined
    }
    function removeAt(cardId: number, index: number) {
        setOf(cardId).splice(index, 1)
        selected = undefined
    }

    // Where a lone large pyramid, standing up, stands on the card as it stands on the table,
    // upright, its foot and its body rising from it, in the face's units, y down; and where it
    // would stand without dodging, and how far from there it may move.
    const layout = $derived({ ...cardLayout(square), plain })
    function lonePyramid(cardId: number, set: readonly Circle[]) {
        const card = { across: size.width, deep: size.height }
        const view = TILTED_VIEW
        const pose = poseOfFacing(tableFacing(layout, Facing.Up))
        const piece = footprintOf(PyramidSize.Large, pose, layout.pieceScale)
        const named = !plain || isMajor(cardId)
        const keepOff = {
            clear: coinZone(
                card,
                coinSlots(cardId).length,
                coinEdge(view.tilt, coinLook.size),
                coinLook.size
            ),
            ...(named ? { spare: nameZone(card) } : {}),
            rises: [1.3],
            tips: [undefined],
            dodge: dodgeZones(card, cardId, { plain }, set)
        }
        const [at] = slotOffsets(card, [piece], { ...keepOff, reach })
        const [from] = slotOffsets(card, [piece], { ...keepOff, reach: 0 })
        const x = at?.x ?? 0
        const y = -(at?.y ?? 0)
        const half = piece.across / 2
        const rise = 1.3 * piece.across
        return {
            x,
            y,
            half,
            deep: piece.deep / 2,
            top: y - piece.deep / 2 - rise,
            from: { x: from?.x ?? 0, y: -(from?.y ?? 0) },
            away: reach * Math.max(piece.across, piece.deep)
        }
    }

    const COLOURS = ['#4fc3f7', '#ffd54f', '#ff8a65', '#e040fb']
    const colourOf = (value: number) => COLOURS[Math.min(COLOURS.length, Math.max(1, value)) - 1]

    async function save() {
        status = 'Saving…'
        const sent = $state.snapshot(zones)
        const body = JSON.stringify(sent)
        const response = await fetch('/__dodge-zones', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body
        })
        if (response.ok) {
            saved = sent
            status = 'Saved to board/dodgeZones.ts'
        } else {
            status = `Not saved: ${await response.text()}`
        }
    }
    function revert() {
        zones = structuredClone(saved)
        selected = undefined
        status = ''
    }
    function keydown(event: KeyboardEvent) {
        if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
            event.preventDefault()
            remove()
        }
    }
</script>

<svelte:window onkeydown={keydown} />

<div class="page">
    <header>
        <span class="pair" role="group" aria-label="Faces">
            <button
                type="button"
                aria-pressed={!plain}
                onclick={() => ((plain = false), (selected = undefined))}>Tarot</button
            >
            <button
                type="button"
                aria-pressed={plain}
                onclick={() => ((plain = true), (selected = undefined))}>Minimal</button
            >
        </span>
        <span class="pair" role="group" aria-label="Shape">
            <button type="button" aria-pressed={!square} onclick={() => (square = false)}
                >Upright</button
            >
            <button type="button" aria-pressed={square} onclick={() => (square = true)}
                >Square</button
            >
        </span>
        <label>
            Radius
            <input
                type="range"
                min="3"
                max="60"
                step="0.5"
                value={selectedRadius ?? radius}
                oninput={(event) => setRadius(Number(event.currentTarget.value))}
            />
            {(selectedRadius ?? radius).toFixed(1)}
        </label>
        <span class="pair" role="group" aria-label="Weight">
            Weight
            {#each [1, 2, 3, 4] as value (value)}
                <button
                    type="button"
                    aria-pressed={(selectedCircle?.[3] ?? weight) === value}
                    style:--swatch={colourOf(value)}
                    class="swatch"
                    onclick={() => setWeight(value)}>{value}</button
                >
            {/each}
        </span>
        <button type="button" onclick={remove} disabled={!selected}>Delete circle</button>
        <label><input type="checkbox" bind:checked={preview} /> Lone pyramid</label>
        <label>
            Dodge
            <input type="range" min="0" max="1.5" step="0.05" bind:value={reach} />
            {reach.toFixed(2)}
            {#if reach !== MINIMAL_STYLE.dodge}
                <button type="button" class="small" onclick={() => (reach = MINIMAL_STYLE.dodge)}
                    >Game's {MINIMAL_STYLE.dodge}</button
                >
            {/if}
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
        <label>
            Cards
            <input type="range" min="0.8" max="3" step="0.1" bind:value={scale} />
        </label>
        <button type="button" onclick={save} disabled={!anyChanged}>Save</button>
        <button type="button" onclick={revert} disabled={!anyChanged}>Revert</button>
        <span class="status">{status}</span>
    </header>
    <p class="hint">
        Tap a card to add a circle; drag one to move it; tap one to pick it, then set its radius and
        weight above (Delete removes it); double-click one to take it off.
        {#if plain}
            Dashed: the emblem's middle, the number and royalty's crown, kept off on every minimal
            face; orange: the key boxes a face without circles still uses. A suit's two stands for
            all its pips, its king for all its royalty.
        {:else}
            Circles are placed on the art, so they follow it onto a square tile's cut.
        {/if}
    </p>
    <div class="deck">
        {#each cards as cardId (`${plain} ${cardId}`)}
            {@const set = setOf(cardId)}
            {@const circles = faceCircles(cardId, size.width, size.height, plain, set)}
            {@const lone = preview ? lonePyramid(cardId, set) : undefined}
            <figure>
                <svg
                    role="img"
                    aria-label={tarotCardName(cardId)}
                    viewBox="{-size.width / 2 - 2} {-size.height / 2 - 2} {size.width +
                        4} {size.height + 4}"
                    width={(size.width + 4) * scale}
                    height={(size.height + 4) * scale}
                    onpointerdown={(event) => down(event, cardId)}
                    onpointermove={move}
                    onpointerup={up}
                    onpointercancel={cancel}
                >
                    <CardDrawing
                        {cardId}
                        width={size.width}
                        height={size.height}
                        {plain}
                        coins={coinSpots(size, coinSlots(cardId).length)}
                    />
                    {#if plain}
                        {#each emblemBoxes(size.width, size.height, cardId, false) as box, index (index)}
                            <rect
                                class="auto"
                                x={box.left}
                                y={box.top}
                                width={box.right - box.left}
                                height={box.bottom - box.top}
                            ></rect>
                        {/each}
                        {#if set.length === 0}
                            {#each emblemKeyBoxes(size.width, size.height, cardId) as box, index (index)}
                                <rect
                                    class="old"
                                    x={box.left}
                                    y={box.top}
                                    width={box.right - box.left}
                                    height={box.bottom - box.top}
                                ></rect>
                            {/each}
                        {/if}
                    {/if}
                    {#if lone}
                        <g class="lone">
                            {#if lone.away > 0}
                                <circle
                                    class="reach"
                                    cx={lone.from.x}
                                    cy={lone.from.y}
                                    r={lone.away}
                                ></circle>
                                <circle class="from" cx={lone.from.x} cy={lone.from.y} r="1.6"
                                ></circle>
                                <line x1={lone.from.x} y1={lone.from.y} x2={lone.x} y2={lone.y}
                                ></line>
                            {/if}
                            <path
                                d="M {lone.x - lone.half} {lone.y +
                                    lone.deep} L {lone.x} {lone.top} L {lone.x +
                                    lone.half} {lone.y + lone.deep} Z"
                            ></path>
                            <rect
                                x={lone.x - lone.half}
                                y={lone.y - lone.deep}
                                width={lone.half * 2}
                                height={lone.deep * 2}
                            ></rect>
                        </g>
                    {/if}
                    {#each circles as circle, index (index)}
                        {@const picked =
                            selected?.key === setKey(cardId) && selected.index === index}
                        <g
                            class="circle"
                            class:picked
                            data-index={index}
                            role="button"
                            tabindex="-1"
                            aria-label="Circle {index + 1}, weight {circle.weight}"
                            ondblclick={() => removeAt(cardId, index)}
                        >
                            <circle
                                cx={circle.x}
                                cy={circle.y}
                                r={circle.r}
                                fill={colourOf(circle.weight)}
                                stroke={colourOf(circle.weight)}
                            ></circle>
                            <text x={circle.x} y={circle.y} dy="0.35em">{circle.weight}</text>
                        </g>
                    {/each}
                </svg>
                <figcaption>
                    {tarotCardName(cardId)}
                    {#if set.length}
                        <button type="button" class="small" onclick={() => clearCard(cardId)}
                            >Clear</button
                        >
                    {/if}
                </figcaption>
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
        gap: 10px 16px;
        padding: 8px 0 12px;
        background: #3b3550;
    }
    label,
    .pair {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    button {
        padding: 4px 10px;
        border: 1px solid #6b7280;
        border-radius: 5px;
        background: #4b4566;
        color: inherit;
    }
    button[aria-pressed='true'] {
        border-color: #5ef0ff;
        background: #2e6f7a;
    }
    button:disabled {
        opacity: 0.4;
    }
    .swatch {
        border-color: var(--swatch);
    }
    .swatch[aria-pressed='true'] {
        background: var(--swatch);
        color: #111;
    }
    button.small {
        padding: 0 6px;
        font-size: 11px;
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
        text-align: center;
    }
    figcaption {
        display: flex;
        justify-content: center;
        gap: 6px;
        margin-top: 2px;
    }
    svg {
        display: block;
        touch-action: pan-y;
        user-select: none;
        -webkit-user-select: none;
    }
    .circle {
        cursor: grab;
        touch-action: none;
    }
    .circle circle {
        fill-opacity: 0.3;
        stroke-width: 1.2;
    }
    .circle.picked circle {
        stroke: #5ef0ff;
        stroke-width: 2.4;
    }
    .circle text {
        fill: #111;
        font: 700 8px sans-serif;
        text-anchor: middle;
        pointer-events: none;
    }
    rect.auto {
        fill: none;
        stroke: rgb(255 255 255 / 0.7);
        stroke-width: 0.8;
        stroke-dasharray: 3 2;
        pointer-events: none;
    }
    rect.old {
        fill: none;
        stroke: #ff9800;
        stroke-width: 1;
        stroke-dasharray: 4 2;
        pointer-events: none;
    }
    .lone {
        pointer-events: none;
    }
    .lone path {
        fill: rgb(220 38 38 / 0.12);
        stroke: rgb(220 38 38 / 0.8);
        stroke-width: 0.8;
    }
    .lone .reach {
        fill: none;
        stroke: #fde047;
        stroke-width: 1;
        stroke-dasharray: 1.5 2;
    }
    .lone .from {
        fill: #fde047;
    }
    .lone line {
        stroke: #fde047;
        stroke-width: 0.8;
    }
    .lone rect {
        fill: none;
        stroke: #dc2626;
        stroke-width: 1;
        stroke-dasharray: 2 2;
    }
</style>
