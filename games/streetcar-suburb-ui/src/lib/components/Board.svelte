<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Point } from '@tabletop/common'
    import {
        houseColor,
        TOWN,
        type Building,
        type Cell,
        type EdgeId,
        type House
    } from '@tabletop/streetcar-suburb'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CELL, LABEL_SIZE, round, pathOf, SHADOW_SHIFT } from '$lib/board/view.js'
    import { boardLook, buildingLook, houseLook, houseStyle, lookViewOf } from '$lib/board/looks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { cubeStack, disc, edgeTarget, houseMark } from '$lib/board/shapes.js'
    import { lineColors, PIECE_COLORS, shadeOf } from '$lib/board/palette.js'
    import { recentTurn } from '$lib/history/lastTurn.js'
    import {
        BoardAnimator,
        buildingKey,
        houseKey,
        type Laying
    } from '$lib/animators/boardAnimator.svelte.js'
    import LookImage from './LookImage.svelte'

    const session = getGameSession()
    const animator = new BoardAnimator(session)

    const view = $derived(session.view)
    const town = $derived(session.boardStyle === 'town')
    const lookView = $derived(lookViewOf(view.topDown))
    const groundUrl = $derived(LOOK_URLS[boardLook(lookView)])
    const sheet = $derived(LOOK_SHEETS[lookView])
    // The board on show first, then the other view's at low priority, so a switch is quick.
    const loadLooks: Attachment = () => {
        void Promise.all([decodeImage(groundUrl), decodeImage(sheet.url)]).then(() => {
            const other = lookViewOf(!view.topDown)
            void decodeImage(LOOK_URLS[boardLook(other)], 'low')
            void decodeImage(LOOK_SHEETS[other].url, 'low')
        })
    }
    const townReady = $derived(isDecoded(groundUrl) && isDecoded(sheet.url))

    const origin = { x: 0, y: 0 }
    const discShape = $derived(disc(view, origin))
    const stacks = $derived([1, 2, 3].map((height) => cubeStack(view, origin, height)))

    // Settled houses stand beside a building that is up.
    const standing = $derived(
        animator.buildings.filter((building) => !animator.rising.has(building.id))
    )
    const settled = $derived(
        new Set(standing.flatMap((building) => TOWN.neighboursOf(building.cell)))
    )

    type Thing =
        | { kind: 'house'; key: string; house: House; cell: Cell }
        | { kind: 'building'; key: string; building: Building; cell: Cell }
    const things: Thing[] = $derived(
        [
            ...animator.houses.map((house): Thing => ({
                kind: 'house',
                key: houseKey(house),
                house,
                cell: house.cell
            })),
            ...animator.buildings.map((building): Thing => ({
                kind: 'building',
                key: buildingKey(building),
                building,
                cell: building.cell
            }))
        ].toSorted((a, b) => view.depthOf(a.cell) - view.depthOf(b.cell))
    )

    const players = $derived(session.gameState.players)
    function colorsOf(playerId: string) {
        return lineColors(session.colorOf(playerId))
    }

    function segment(edge: EdgeId, along = 1): string {
        const [a, b] = view.edgeEnds(edge)
        return `M${round(a.x)} ${round(a.y)} L${round(a.x + (b.x - a.x) * along)} ${round(a.y + (b.y - a.y) * along)}`
    }
    function linePath(edges: readonly EdgeId[]): string {
        return edges.map((edge) => segment(edge)).join(' ')
    }
    function layingPath(lay: Laying, along: number): string {
        const [a, b] = TOWN.edgeCorners(lay.edge)
        const start = view.corner(lay.from)
        const end = view.corner(lay.from === a ? b : a)
        if (along <= 0) return ''
        return `M${round(start.x)} ${round(start.y)} L${round(start.x + (end.x - start.x) * along)} ${round(start.y + (end.y - start.y) * along)}`
    }

    // The line's width on screen, in board units: the tram's bed, its colour, and its ties.
    const BED = 0.16 * CELL
    const LINE = 0.12 * CELL
    const ABSTRACT_LINE = 0.13 * CELL

    const recent = $derived(
        recentTurn(
            session.actions.slice(0, session.gameState.actionCount),
            session.gameState.activePlayerIds[0]
        )
    )
    const recentLines = $derived(recent.edges.filter((edge) => session.gameState.lineOwner(edge)))

    // What can be chosen now.
    const drawable = $derived(session.drawableEdges)
    const secondLine = $derived(session.turnLines.length === 1)
    const removable = $derived(session.removableCells)
    const choosing = $derived(drawable.size > 0 || removable.size > 0)
    // While both can be done, edges keep to the streets and lots to their middles.
    const both = $derived(drawable.size > 0 && removable.size > 0)

    let hovered: { kind: 'edge'; edge: EdgeId } | { kind: 'house'; cell: Cell } | undefined =
        $state()
    const hoveredEdge = $derived(
        hovered?.kind === 'edge' && drawable.has(hovered.edge) ? hovered.edge : undefined
    )
    const hoveredCell = $derived(
        hovered?.kind === 'house' && removable.has(hovered.cell) ? hovered.cell : undefined
    )
    const preview = $derived(
        hoveredCell === undefined || session.updatingVisibleState
            ? []
            : session.previewRemoval(hoveredCell)
    )
    const mover = $derived(session.myPlayer?.id)

    function enter(event: PointerEvent, target: NonNullable<typeof hovered>) {
        // A tap fires enter and leave round its click; the preview is for a pointer that rests.
        if (event.pointerType === 'touch') return
        hovered = target
    }
    function leave() {
        hovered = undefined
    }

    function chooseEdge(edge: EdgeId) {
        hovered = undefined
        void session.drawLine(edge)
    }
    function chooseHouse(cell: Cell) {
        hovered = undefined
        void session.removeHouse(cell)
    }
    function onKey(event: KeyboardEvent, choose: () => void) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        choose()
    }

    const edgeTargets = $derived(
        [...drawable]
            .map((edge) => ({ edge, path: edgeTarget(view, edge, both ? 0.42 : 1) }))
            .toSorted((a, b) => midY(a.edge) - midY(b.edge))
    )
    function midY(edge: EdgeId): number {
        const [a, b] = view.edgeEnds(edge)
        return a.y + b.y
    }
    function midpoint(edge: EdgeId): Point {
        const [a, b] = view.edgeEnds(edge)
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }
    // A lot's whole hexagon, or its middle while edges are offered too, with the house's height
    // above it, which stands over the lot behind.
    function houseTarget(cell: Cell): string {
        const ground = view.hexagon(cell, both ? 0.21 : 0)
        const raise = view.topDown ? 0 : view.lift(0.3)
        return pathOf(ground.map((p, k) => (k === 1 || k === 2 ? { x: p.x, y: p.y - raise } : p)))
    }
    const lotMarks = $derived(
        [...removable].map((cell) => ({ cell, path: pathOf(view.hexagon(cell, 0.15)) }))
    )

    function labelOf(edge: EdgeId): string {
        return `Lay a line along ${TOWN.edgeName(edge)}`
    }

    const faceShade = (facing: number) => 0.55 + 0.35 * facing
</script>

{#snippet house(item: House)}
    {@const color = houseColor(item.id)}
    {@const isSettled = settled.has(item.cell)}
    {#if town}
        <LookImage {sheet} look={houseLook(color, houseStyle(item.id), isSettled)} />
    {:else}
        {@const piece = PIECE_COLORS[color]}
        <ellipse
            cx={SHADOW_SHIFT.x * 6}
            cy={SHADOW_SHIFT.y * 6 * view.tilt}
            rx={discShape.rx}
            ry={discShape.ry}
            class="disc-shadow"
        ></ellipse>
        {#if discShape.side}
            <path
                d={discShape.side}
                fill={shadeOf(piece.fill, 0.72)}
                stroke={piece.edge}
                class="disc-side"
            ></path>
        {/if}
        <path d={discShape.top} fill={piece.fill} stroke={piece.edge} class="disc-top"></path>
        {#if isSettled}
            <path d={houseMark(view, discShape.centre, 0.25)} class="house-mark" stroke={piece.ink}
            ></path>
        {/if}
    {/if}
{/snippet}

{#snippet building(item: Building)}
    {#if town}
        <LookImage {sheet} look={buildingLook(item.color, item.height)} />
    {:else}
        {@const piece = PIECE_COLORS[item.color]}
        {#each stacks[item.height - 1] as cube, level (level)}
            {#each cube as face, k (k)}
                <path
                    d={face.path}
                    fill={shadeOf(piece.fill, face.shade)}
                    stroke={piece.edge}
                    class="cube"
                ></path>
            {/each}
        {/each}
    {/if}
{/snippet}

{#snippet line(d: string, playerId: string)}
    {@const colors = colorsOf(playerId)}
    {#if town}
        <path {d} class="line-bed" stroke-width={BED}></path>
        <path {d} class="line" stroke={colors.line} stroke-width={LINE}></path>
        <path {d} class="line-ties" stroke={colors.dark} stroke-width={LINE * 0.72}></path>
    {:else}
        <path {d} class="line" stroke={colors.dark} stroke-width={ABSTRACT_LINE + 2}></path>
        <path {d} class="line" stroke={colors.line} stroke-width={ABSTRACT_LINE}></path>
    {/if}
{/snippet}

<div class="board-wrap" {@attach animator.attach} {@attach loadLooks}>
    <svg
        class="board"
        class:abstract={!town}
        viewBox={view.viewBox}
        width={view.frame.width}
        height={view.frame.height}
        role="group"
        aria-label="Streetcar Suburb board"
    >
        <!-- The plate's shadow on the table, two steps of a shape. -->
        <path
            d={view.plate}
            class="plate-shadow"
            transform="translate({SHADOW_SHIFT.x * CELL} {SHADOW_SHIFT.y * CELL * view.tilt +
                view.lift(0.16)})"
        ></path>
        <path
            d={view.plate}
            class="plate-shadow near"
            transform="translate({SHADOW_SHIFT.x * CELL * 0.4} {SHADOW_SHIFT.y *
                CELL *
                0.4 *
                view.tilt +
                view.lift(0.16)})"
        ></path>
        {#each view.faces as face, k (k)}
            <path
                d={face.path}
                fill={town
                    ? shadeOf('#8d7f66', faceShade(face.facing))
                    : shadeOf('#c9bfa9', faceShade(face.facing))}
                class="plate-face"
            ></path>
        {/each}
        {#if town}
            <path d={view.plate} class="plate-under"></path>
            {#if isDecoded(groundUrl)}
                <image
                    href={groundUrl}
                    x={view.plateBox.x}
                    y={view.plateBox.y}
                    width={view.plateBox.width}
                    height={view.plateBox.height}
                    preserveAspectRatio="none"
                ></image>
            {/if}
        {:else}
            <path d={view.plate} class="paper"></path>
            <path d={view.grid} class="grid"></path>
        {/if}

        {#if session.showCoordinates}
            <g class="labels" font-size={LABEL_SIZE}>
                {#each view.labels as label (label.key)}
                    <text x={round(label.at.x)} y={round(label.at.y)} dy={LABEL_SIZE * 0.35}
                        >{label.text}</text
                    >
                {/each}
            </g>
        {/if}

        <!-- The other player's last turn: its lines lit underneath, the lot it emptied outlined. -->
        {#if recentLines.length > 0}
            <path
                d={linePath(recentLines)}
                class="recent-glow"
                stroke-width={(town ? BED : ABSTRACT_LINE) + 5}
            ></path>
        {/if}
        {#if recent.cell !== undefined}
            <path d={pathOf(view.hexagon(recent.cell, 0.16))} class="recent-lot"></path>
        {/if}

        {#each players as player (player.playerId)}
            {@const edges = animator.lines.get(player.playerId) ?? []}
            {#if edges.length > 0}
                <g class="lines">{@render line(linePath(edges), player.playerId)}</g>
            {/if}
        {/each}
        {#each animator.laying as lay (lay.key)}
            <g class="lines" {@attach animator.layer(lay.key, (along) => layingPath(lay, along))}>
                {@render line(layingPath(lay, lay.laid ? 0 : 1), lay.playerId)}
            </g>
        {/each}

        <!-- Lots a house may be taken from, on the ground, so what stands nearer covers them. -->
        {#key session.gameState}
            {#each lotMarks as mark (mark.cell)}
                <g
                    class="lot-mark"
                    class:quiet={drawable.size > 0}
                    class:hot={mark.cell === hoveredCell}
                    {@attach animator.mark}
                >
                    <path d={mark.path} class="mark-band"></path>
                    <path d={mark.path} class="mark-line"></path>
                </g>
            {/each}
        {/key}

        <!-- Pieces join the board only once its pictures are decoded: one drawn while its image is
             on the way can stay blank on a phone. -->
        {#if !town || townReady}
            {#each things as item (item.key)}
                {@const at = view.centre(item.cell)}
                <g transform="translate({round(at.x)} {round(at.y)})">
                    <g {@attach animator.node(item.key)}>
                        {#if item.kind === 'house'}
                            {@render house(item.house)}
                        {:else}
                            {@render building(item.building)}
                        {/if}
                    </g>
                </g>
            {/each}
        {/if}

        <!-- What taking the hovered house would build. -->
        {#each preview as item (item.cell)}
            {@const at = view.centre(item.cell)}
            <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                {@render building(item)}
            </g>
        {/each}

        {#key session.gameState}
            {#if mover !== undefined && drawable.size > 0}
                {@const colors = colorsOf(mover)}
                {#if secondLine}
                    {#each [...drawable] as edge (edge)}
                        <g {@attach animator.mark}>
                            <path d={segment(edge)} class="mark-band edge-band"></path>
                            <path d={segment(edge)} class="mark-line edge-line"></path>
                        </g>
                    {/each}
                {:else}
                    <g class="edge-dots" {@attach animator.markSet}>
                        {#each [...drawable] as edge (edge)}
                            {@const at = midpoint(edge)}
                            <circle cx={round(at.x)} cy={round(at.y)} r="1.7"></circle>
                        {/each}
                    </g>
                {/if}
                {#if hoveredEdge !== undefined}
                    <path
                        d={segment(hoveredEdge)}
                        class="line preview"
                        stroke={colors.line}
                        stroke-width={town ? LINE : ABSTRACT_LINE}
                    ></path>
                {/if}
            {/if}
        {/key}

        {#if choosing && !session.updatingVisibleState}
            <g class="targets">
                {#each edgeTargets as target (target.edge)}
                    <path
                        d={target.path}
                        class="target"
                        role="button"
                        tabindex="0"
                        aria-label={labelOf(target.edge)}
                        onclick={() => chooseEdge(target.edge)}
                        onkeydown={(event) => onKey(event, () => chooseEdge(target.edge))}
                        onpointerenter={(event) =>
                            enter(event, { kind: 'edge', edge: target.edge })}
                        onpointerleave={leave}
                    ></path>
                {/each}
                {#each [...removable].toSorted((a, b) => view.depthOf(a) - view.depthOf(b)) as cell (cell)}
                    <path
                        d={houseTarget(cell)}
                        class="target"
                        role="button"
                        tabindex="0"
                        aria-label="Take the house on {TOWN.cellName(cell)}"
                        onclick={() => chooseHouse(cell)}
                        onkeydown={(event) => onKey(event, () => chooseHouse(cell))}
                        onpointerenter={(event) => enter(event, { kind: 'house', cell })}
                        onpointerleave={leave}
                    ></path>
                {/each}
            </g>
        {/if}
    </svg>
</div>

<style>
    .board-wrap {
        display: contents;
    }

    .board {
        overflow: visible;
        user-select: none;
        -webkit-user-select: none;
    }

    .plate-shadow {
        fill: rgb(0 0 0 / 0.16);
    }

    .plate-shadow.near {
        fill: rgb(0 0 0 / 0.18);
    }

    .plate-under {
        fill: #6d9a4c;
    }

    .paper {
        fill: var(--sc-paper);
        stroke: var(--sc-paper-edge);
        stroke-width: 1.5;
    }

    .grid {
        fill: none;
        stroke: var(--sc-grid);
        stroke-width: 1.2;
        stroke-linejoin: round;
    }

    /* Outlined, to read over lawn, street and verge alike. */
    .labels text {
        fill: var(--sc-label);
        stroke: rgb(20 24 20 / 0.7);
        stroke-width: 2.6px;
        paint-order: stroke;
        text-anchor: middle;
        font-weight: 700;
        letter-spacing: 0.4px;
    }

    .board.abstract .labels text {
        fill: var(--sc-label-paper);
        stroke: none;
    }

    .disc-shadow {
        fill: rgb(0 0 0 / 0.22);
    }

    .disc-top {
        stroke-width: 1;
    }

    .house-mark {
        fill: none;
        stroke-width: 1.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .cube {
        stroke-width: 0.7;
        stroke-linejoin: round;
    }

    .disc-side {
        stroke-width: 0.8;
    }

    .lines path,
    .line {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .line-bed {
        fill: none;
        stroke: #2d2a27;
        stroke-linecap: round;
    }

    /* The ties across the track, faint under the line's colour. */
    .line-ties {
        fill: none;
        stroke-dasharray: 0.8 1.7;
        opacity: 0.35;
    }

    .line.preview {
        opacity: 0.75;
        pointer-events: none;
    }

    .recent-glow {
        fill: none;
        stroke: var(--sc-recent);
        stroke-linecap: round;
        stroke-linejoin: round;
        opacity: 0.6;
    }

    .recent-lot {
        fill: none;
        stroke: var(--sc-recent);
        stroke-width: 1.6;
        stroke-dasharray: 3.5 2.5;
    }

    .lot-mark,
    .edge-dots,
    .recent-glow,
    .recent-lot {
        pointer-events: none;
    }

    .mark-band {
        pointer-events: none;
        fill: none;
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 3.4;
        stroke-linejoin: round;
    }

    .mark-line {
        fill: none;
        stroke: var(--sc-mark);
        stroke-width: 1.4;
        stroke-linejoin: round;
    }

    /* While lines are still to be laid, the lots stay in the background. */
    .lot-mark.quiet .mark-band {
        stroke-width: 2;
        stroke: rgb(0 0 0 / 0.35);
        stroke-dasharray: 1.5 4.5;
    }

    .lot-mark.quiet .mark-line {
        stroke-width: 0.9;
        stroke-dasharray: 1.5 4.5;
    }

    .lot-mark.hot .mark-line {
        stroke-width: 2;
        stroke-dasharray: none;
    }

    .edge-band,
    .edge-line {
        stroke-linecap: round;
    }

    .edge-band {
        stroke-width: 5;
    }

    .edge-line {
        stroke-width: 2.4;
    }

    .edge-dots circle {
        fill: var(--sc-mark);
        stroke: rgb(0 0 0 / 0.7);
        stroke-width: 0.9;
    }

    .ghost {
        opacity: 0.55;
        pointer-events: none;
    }

    .target {
        fill: transparent;
        stroke: none;
        cursor: pointer;
        outline: none;
    }

    .target:focus-visible {
        stroke: var(--sc-mark);
        stroke-width: 2;
    }
</style>
