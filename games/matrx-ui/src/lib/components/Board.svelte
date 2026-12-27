<script lang="ts">
    import {
        Color,
        coordinatesToNumber,
        sameCoordinates,
        type AxialCoordinates
    } from '@tabletop/common'
    import { CENTRE, PieceKind, type Entry } from '@tabletop/matrx'
    import { hopArc } from '$lib/board/hopArc.js'
    import { planeStrip } from '$lib/board/planeStrip.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        DOT_RADIUS,
        includesCoords,
        PIECE_RADIUS,
        RESERVE_DOT_RADIUS,
        MAX_FIT_SCALE,
        RESERVE_LINE_WIDTH,
        SPACING
    } from '$lib/board/geometry.js'
    import { discsOf, type BoardDisc } from '$lib/board/boardChange.js'
    import { turnOf, type Disc } from '$lib/board/pieceShape.js'
    import {
        centreTriangles as centreTrianglesOf,
        FINE_LINES,
        FINE_TILE,
        gridLines,
        tableArea as tableAreaOf,
        edgeFades,
        frameBox,
        type Box
    } from '$lib/board/boardLines.js'
    import { pushArrow, stackOutline, topRing, type RingArc } from '$lib/board/marks.js'
    import { BoardAnimator, type DrawnStack } from '$lib/animators/boardAnimator.svelte.js'
    import PieceDefs from './PieceDefs.svelte'
    import StandingStack from './StandingStack.svelte'
    import StagedPiece from './StagedPiece.svelte'
    import KindBadge from './KindBadge.svelte'
    import { badgeOf, badgeSpot, type BadgeSpot } from '$lib/board/badge.js'

    const session = getGameSession()
    const uid = $props.id()
    const lastTurnRampId = `matrx-last-turn-ramp-${uid}`

    const view = $derived(session.view)
    const geometry = $derived(view.geometry)
    const frame = $derived(view.frame())
    const playArea = $derived(view.playAreaOutline())

    const lines = $derived(gridLines(view))

    const animator = new BoardAnimator(session)
    let hoveredDot: number | undefined = $state()
    let hoveredTarget: number | undefined = $state()

    function toneOf(playerId: string): Disc['tone'] {
        return session.gameState.getPlayerState(playerId).color === Color.White ? 'light' : 'dark'
    }

    function toned(discs: readonly BoardDisc[]): Disc[] {
        return discs.map((disc) => ({
            tone: toneOf(disc.playerId),
            kind: disc.kind,
            turn: turnOf(disc.kind, disc.id, view.turned)
        }))
    }

    const reserves = $derived(
        session.gameState.turnManager.turnOrder.map((playerId, seat) => {
            const staged =
                session.myPlayer?.id === playerId && session.stagedKind === PieceKind.Gipf
            const inReserve =
                animator.reserveCounts?.get(playerId) ??
                session.gameState.getPlayerState(playerId).gipfPieces
            const count = inReserve - (staged ? 1 : 0)
            return {
                playerId,
                at: view.reserveDot(seat),
                line: view.reserveLine(seat),
                discs: toned(Array<BoardDisc>(count).fill({ playerId, kind: PieceKind.Gipf }))
            }
        })
    )

    const preview = $derived.by(() => {
        if (animator.entering || animator.pushedIn) return undefined
        if (animator.returned) return { ...animator.returned, drops: false }
        const dot = session.chosenDot
        if (dot === undefined) return undefined
        return { dot, discs: session.stagedDiscs, drops: true }
    })

    type Drawn =
        | { kind: 'stack'; key: number; coords: AxialCoordinates; stack: DrawnStack }
        | {
              kind: 'ghost'
              key: string
              coords: AxialCoordinates
              discs: BoardDisc[]
              lift: number
          }
        | {
              kind: 'entering' | 'preview'
              key: string
              coords: AxialCoordinates
              discs: BoardDisc[]
              drops: boolean
          }

    // Drawn at its dot's depth: the line it pushes moves with it, so the order holds as it slides.
    const drawOrder: Drawn[] = $derived.by(() => {
        const drawn: Drawn[] = animator.stacks.map((stack) => ({
            kind: 'stack',
            key: stack.key,
            coords: stack.coords,
            stack
        }))
        if (session.showLastTurn) {
            // Where a stack still stands, what was taken off its top hovers there in its place.
            for (const spot of session.lastTurn?.taken ?? []) {
                const standing = standingOn(spot.coords)
                drawn.push({
                    kind: 'ghost',
                    key: `ghost-${coordinatesToNumber(spot.coords)}`,
                    coords: spot.coords,
                    discs: discsOf(spot.units),
                    lift: standing === undefined ? 0 : view.topFace(standing)
                })
            }
        }
        const incoming = animator.entering ?? preview
        if (incoming) {
            drawn.push({
                kind: animator.entering ? 'entering' : 'preview',
                key: `incoming-${coordinatesToNumber(incoming.dot)}-${incoming.discs.map((disc) => disc.kind).join()}`,
                coords: incoming.dot,
                discs: incoming.discs,
                drops: preview?.drops ?? false
            })
        }
        return drawn.toSorted((a, b) => view.center(a.coords).y - view.center(b.coords).y)
    })

    // Each badge at the near right of its stack's top, or wherever nearer stacks leave it seen.
    const badgeSpots = $derived.by(() => {
        const spots = new Map<number, BadgeSpot>()
        if (!session.pieceBadges) return spots
        const stacks = drawOrder.flatMap((drawn) => (drawn.kind === 'stack' ? [drawn.stack] : []))
        const standing = stacks.map((stack) => {
            const center = view.center(stack.coords)
            return { center, top: center.y + view.topFace(stack.discs.length), base: center.y }
        })
        stacks.forEach((stack, index) => {
            if (stack.badge === undefined) return
            const nearer = standing.slice(index + 1)
            spots.set(stack.key, badgeSpot(standing[index], nearer, PIECE_RADIUS, view.tilt))
        })
        return spots
    })

    function incomingBadge(discs: readonly BoardDisc[]): string | undefined {
        return session.pieceBadges ? badgeOf(discs) : undefined
    }

    // Not on the real board: a reminder of TAMSK's extra move.
    const centre = $derived(view.center(CENTRE))
    const STATION_RADIUS = PIECE_RADIUS + 4
    const STATION_INNER = PIECE_RADIUS * 0.4
    const SPOT_RADIUS = PIECE_RADIUS * 0.13

    const tableArea = $derived(tableAreaOf(frame))

    // How far past each side of the frame the board's box shows the table at the board's fitted view,
    // in board units. Like a printed board, it holds still as you zoom and pan. Never negative.
    let boxReach = $state<Box>({ left: 0, top: 0, right: 0, bottom: 0 })
    // Where the box has more room, the grid still ends this near the frame, like a cut edge: closer on
    // a phone, where the cut edges sit close all round, than on the desktop layout (Tailwind's sm).
    let desktop = $state(false)
    const MAX_REACH = $derived(SPACING * (desktop ? 1 : 0.5))
    const seen = $derived.by(() => {
        const own = frameBox(frame)
        const reach = (side: number) => Math.min(side, MAX_REACH)
        return {
            left: own.left - reach(boxReach.left),
            top: own.top - reach(boxReach.top),
            right: own.right + reach(boxReach.right),
            bottom: own.bottom + reach(boxReach.bottom)
        }
    })
    const fades = $derived(edgeFades(seen, tableArea))

    function watchBox(svg: SVGSVGElement) {
        const box = svg.closest('.scaling-surface')
        const viewport = box?.firstElementChild
        const content = viewport?.firstElementChild
        if (!box || !viewport) return
        let frameId = 0
        // Measured only at the fitted view, so a resize made while zoomed in is taken up once the
        // view returns to fit. Two frames on, so the wrapper has fitted the board to a new size.
        const measure = () => {
            cancelAnimationFrame(frameId)
            frameId = requestAnimationFrame(() => {
                frameId = requestAnimationFrame(() => {
                    const own = svg.getBoundingClientRect()
                    const room = viewport.getBoundingClientRect()
                    if (own.width === 0 || own.height === 0) return
                    const inside =
                        own.left >= room.left - 1 &&
                        own.top >= room.top - 1 &&
                        own.right <= room.right + 1 &&
                        own.bottom <= room.bottom + 1
                    const fills =
                        Math.abs(own.width - room.width) <= 1 ||
                        Math.abs(own.height - room.height) <= 1 ||
                        Math.abs(own.width / frame.width - MAX_FIT_SCALE) < 0.01
                    if (!inside || !fills) return
                    const shown = box.getBoundingClientRect()
                    const perPixel = svg.viewBox.baseVal.width / own.width
                    const reach = (pixels: number) => Math.max(0, pixels * perPixel)
                    const next = {
                        left: reach(own.left - shown.left),
                        top: reach(own.top - shown.top),
                        right: reach(shown.right - own.right),
                        bottom: reach(shown.bottom - own.bottom)
                    }
                    desktop = window.matchMedia('(min-width: 640px)').matches
                    const sides = ['left', 'top', 'right', 'bottom'] as const
                    if (sides.some((side) => Math.abs(next[side] - boxReach[side]) > 0.5)) {
                        boxReach = next
                    }
                })
            })
        }
        const resized = new ResizeObserver(measure)
        resized.observe(box)
        // The wrapper zooms and pans by the content's inline transform.
        const viewed = new MutationObserver(measure)
        if (content) viewed.observe(content, { attributes: true, attributeFilter: ['style'] })
        return () => {
            resized.disconnect()
            viewed.disconnect()
            cancelAnimationFrame(frameId)
        }
    }
    const centreTriangles = $derived(centreTrianglesOf(view))
    const TOGGLE_RADIUS = PIECE_RADIUS * 0.66
    // Labels are centred from the alphabetic baseline, as WebKit mis-scales a central baseline
    // under the board's CSS zoom: 0.343 of their 17px font, measured.
    const LABEL_SHIFT = 17 * 0.343

    const chosen = $derived(session.chosenFrom !== undefined || session.chosenDot !== undefined)

    function onBoardClick(event: MouseEvent) {
        const target = event.target
        const choosable = '[role="button"]:not([aria-disabled="true"])'
        if (target instanceof Element && target.closest(choosable)) return
        session.letGo()
    }

    function isChosenDot(coords: AxialCoordinates) {
        return session.chosenDot !== undefined && sameCoordinates(session.chosenDot, coords)
    }

    function rowRole(coords: AxialCoordinates): 'removing' | 'keeping' | 'row' | undefined {
        if (session.chosenRow) {
            if (includesCoords(session.removing, coords)) return 'removing'
            if (includesCoords(session.keep, coords)) return 'keeping'
        }
        return session.rows.some((row) => includesCoords(row.reach, coords)) ? 'row' : undefined
    }

    function stackRole(coords: AxialCoordinates): string | undefined {
        const role = rowRole(coords)
        if (role) return role
        if (session.chosenFrom && sameCoordinates(session.chosenFrom, coords)) return 'chosen'
        return includesCoords(session.movable, coords) ? 'movable' : undefined
    }

    function chooseStack(coords: AxialCoordinates) {
        if (rowRole(coords)) {
            const inChosenRow = session.chosenRow && includesCoords(session.chosenRow.reach, coords)
            if (inChosenRow && includesCoords(session.rowPairs, coords)) {
                session.toggleKeep(coords)
            } else {
                session.chooseRowAt(coords)
            }
            return
        }
        session.chooseFrom(coords)
    }

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            act()
        }
    }

    function stackHeight(coords: AxialCoordinates): number {
        return (
            animator.stacks.find((stack) => sameCoordinates(stack.coords, coords))?.discs.length ??
            0
        )
    }

    function ring(discs: readonly BoardDisc[], radius: number, cy: number): RingArc[] {
        const [top] = toned(discs.slice(-1))
        return topRing(view, top, radius, cy)
    }

    // Bodies only: a shadow drawn twice shows darker.
    const occluding = $derived(
        animator.flier
            ? animator.stacks.filter((stack) => !animator.flier?.passes.includes(stack.key))
            : []
    )

    // The last turn's strip reaches just past a piece's edge, so it shows round each one it moved.
    const LAST_TURN_HALF = PIECE_RADIUS + 4
    const ARROW_HEAD = 8
    // A hop rises this share of its length on the board.
    const HOP_BOW = 0.22
    const HOP_INSET = PIECE_RADIUS * 0.45
    // How many discs still stand where something was taken, none on an emptied spot.
    function standingOn(coords: AxialCoordinates): number | undefined {
        return animator.stacks.find((stack) => sameCoordinates(stack.coords, coords))?.discs.length
    }

    // A potential's way runs from the top of where it stood, a disc above what it left behind, to
    // the top of the stack it went to.
    function topOf(coords: AxialCoordinates, above: number) {
        const center = view.center(coords)
        return { x: center.x, y: center.y + view.topFace((standingOn(coords) ?? 0) + above) }
    }
    const lastTurn = $derived(session.showLastTurn ? session.lastTurn : undefined)
    const lastTurnGridId = `matrx-last-turn-grid-${uid}`
</script>

<!-- Tapping off the choices is a shortcut for pointers; Undo lets go from the keyboard. -->
<div class="tap-off" role="presentation" onclick={onBoardClick}>
    <svg
        class="matrx-board"
        viewBox={frame.viewBox}
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="MATRX GIPF board"
        {@attach animator.attach}
        {@attach watchBox}
    >
        <defs>
            <PieceDefs prefix="matrx-board" />
            <pattern
                id="matrx-board-fine"
                patternUnits="userSpaceOnUse"
                width={FINE_TILE.width}
                height={FINE_TILE.height}
                patternTransform="translate({centre.x} {centre.y}) scale(1 {view.tilt})"
            >
                {#each FINE_LINES as line, index (index)}
                    <line {...line} class="fine-line"></line>
                {/each}
            </pattern>
            <radialGradient id="matrx-board-fade">
                <stop offset="0.7" class="fade-stop clear"></stop>
                <stop offset="1" class="fade-stop"></stop>
            </radialGradient>
            {#each fades as fade (fade.side)}
                <linearGradient
                    id="matrx-board-fade-{fade.side}"
                    gradientUnits="userSpaceOnUse"
                    {...fade.line}
                >
                    <stop offset="0" class="fade-stop"></stop>
                    <stop offset="0.5" class="fade-stop" stop-opacity="0.45"></stop>
                    <stop offset="1" class="fade-stop clear"></stop>
                </linearGradient>
            {/each}
        </defs>

        <!-- The grid fades into the table under a gradient of the table's colour, not a mask: a mask
         the size of the table doubled the board's repaint in WebKit. -->
        <rect {...tableArea} class="fine"></rect>
        <rect {...tableArea} fill="url(#matrx-board-fade)" class="fade"></rect>
        {#each fades as fade (fade.side)}
            <rect {...fade.rect} fill="url(#matrx-board-fade-{fade.side})" class="fade"></rect>
        {/each}
        <polygon points={playArea} class="play-area"></polygon>
        <polygon points={centreTriangles} class="fine"></polygon>

        <g class="lines">
            {#each lines as line, index (index)}
                <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y}></line>
            {/each}
            {#each reserves as reserve (reserve.playerId)}
                <line
                    x1={reserve.line.from.x}
                    y1={reserve.line.from.y}
                    x2={reserve.line.to.x}
                    y2={reserve.line.to.y}
                    style:stroke-width={RESERVE_LINE_WIDTH}
                ></line>
            {/each}
        </g>

        {#if session.centreMark}
            <g transform="translate({centre.x} {centre.y})" class="station">
                <ellipse rx={STATION_RADIUS} ry={STATION_RADIUS * view.tilt}></ellipse>
                <ellipse rx={STATION_INNER} ry={STATION_INNER * view.tilt} class="hub"></ellipse>
            </g>
        {/if}

        {#if session.showCoordinates}
            {#each session.notation.labels as label (label.key)}
                <text x={label.at.x} y={label.at.y} dy={LABEL_SHIFT} class="coordinate-label"
                    >{label.text}</text
                >
            {/each}
        {/if}

        {#if lastTurn}
            <g class="last-turn">
                <!-- The board's own fine grid, lit in the last turn's colour, lying where the
                     board's grid lies so the two match line for line. Defined here so its lines
                     take this group's colour. -->
                <pattern
                    id={lastTurnGridId}
                    patternUnits="userSpaceOnUse"
                    width={FINE_TILE.width}
                    height={FINE_TILE.height}
                    patternTransform="translate({centre.x} {centre.y}) scale(1 {view.tilt})"
                >
                    <rect width={FINE_TILE.width} height={FINE_TILE.height} class="grid-wash"
                    ></rect>
                    {#each FINE_LINES as line, index (index)}
                        <line {...line} class="grid-line"></line>
                    {/each}
                </pattern>
                {#each lastTurn.moves as move, index (index)}
                    {#if move.kind === 'push'}
                        <!-- A push's strip, faded at its dot and full where it ended. -->
                        {@const points = move.path.map((coords) => view.center(coords))}
                        {@const start = points[0]}
                        {@const end = points[points.length - 1]}
                        {@const strip = planeStrip(points, LAST_TURN_HALF, view.tilt)}
                        <linearGradient
                            id="{lastTurnRampId}-{index}"
                            gradientUnits="userSpaceOnUse"
                            x1={start.x}
                            y1={start.y}
                            x2={end.x}
                            y2={end.y}
                        >
                            <stop offset="0" class="fade-in-stop" stop-opacity="0.8"></stop>
                            <stop offset="1" class="fade-in-stop" stop-opacity="0"></stop>
                        </linearGradient>
                        <path d={strip} style:fill="url(#{lastTurnGridId})" class="strip"></path>
                        <path d={strip} style:fill="url(#{lastTurnRampId}-{index})"></path>
                    {:else}
                        <!-- A potential's move: where it stood dashed, where it went filled. -->
                        {@const from = view.center(move.from)}
                        {@const to = view.center(move.to)}
                        <ellipse
                            cx={from.x}
                            cy={from.y}
                            rx={LAST_TURN_HALF}
                            ry={LAST_TURN_HALF * view.tilt}
                            style:fill="url(#{lastTurnGridId})"
                            class="left"
                        ></ellipse>
                        <ellipse
                            cx={to.x}
                            cy={to.y}
                            rx={LAST_TURN_HALF}
                            ry={LAST_TURN_HALF * view.tilt}
                            style:fill="url(#{lastTurnGridId})"
                            class="landed"
                        ></ellipse>
                    {/if}
                {/each}
            </g>
        {/if}

        {#each geometry.dots as coords (coordinatesToNumber(coords))}
            {@const center = view.center(coords)}
            {@const entry = includesCoords(session.entryDots, coords)}
            <g
                transform="translate({center.x} {center.y})"
                class="dot"
                class:entry
                role="button"
                tabindex={entry ? 0 : -1}
                aria-disabled={!entry}
                aria-label="dot {session.notation.name(coords)}"
                onclick={() => session.chooseDot(coords)}
                onkeydown={(event) => onKey(event, () => session.chooseDot(coords))}
                onpointerenter={(event) => {
                    if (event.pointerType !== 'touch') hoveredDot = coordinatesToNumber(coords)
                }}
                onpointerleave={() => (hoveredDot = undefined)}
                onfocus={() => (hoveredDot = coordinatesToNumber(coords))}
                onblur={() => (hoveredDot = undefined)}
            >
                {#if entry}
                    <ellipse rx={DOT_RADIUS * 2.4} ry={DOT_RADIUS * 2.4 * view.tilt} class="dot-hit"
                    ></ellipse>
                {/if}
                <ellipse rx={DOT_RADIUS} ry={DOT_RADIUS * view.tilt} class="dot-core"></ellipse>
            </g>
        {/each}

        {#each reserves as reserve (reserve.playerId)}
            <g transform="translate({reserve.at.x} {reserve.at.y})" class="reserve-dot">
                <ellipse
                    rx={RESERVE_DOT_RADIUS}
                    ry={RESERVE_DOT_RADIUS * view.tilt}
                    class="dot-core"
                ></ellipse>
                {#if reserve.discs.length > 0}
                    <StandingStack
                        discs={reserve.discs}
                        {view}
                        parts={animator.reserveParts(reserve.playerId)}
                        shadow={animator.reserveShadow(reserve.playerId)}
                    />
                {/if}
            </g>
        {/each}

        <g {@attach animator.marks()}>
            {#each session.entryDots as coords (coordinatesToNumber(coords))}
                {@const center = view.center(coords)}
                <g
                    class="dot-ring"
                    class:chosen={isChosenDot(coords)}
                    class:faded={chosen && !isChosenDot(coords)}
                    class:hovered={hoveredDot === coordinatesToNumber(coords)}
                >
                    {#each ['under', 'over'] as layer (layer)}
                        <ellipse
                            cx={center.x}
                            cy={center.y}
                            rx={DOT_RADIUS * 2.4}
                            ry={DOT_RADIUS * 2.4 * view.tilt}
                            class={layer}
                        ></ellipse>
                    {/each}
                </g>
            {/each}
            {#each session.targets as entry (coordinatesToNumber(entry.line[0]))}
                {@const center = view.center(entry.line[0])}
                <g
                    class="target-ring"
                    class:hovered={hoveredTarget === coordinatesToNumber(entry.line[0])}
                >
                    {#each ['under', 'over'] as layer (layer)}
                        <ellipse
                            cx={center.x}
                            cy={center.y}
                            rx={PIECE_RADIUS + 2}
                            ry={(PIECE_RADIUS + 2) * view.tilt}
                            class={layer}
                        ></ellipse>
                    {/each}
                </g>
            {/each}
            {#each session.moveTargets as coords (coordinatesToNumber(coords))}
                {@const center = view.center(coords)}
                {#if stackHeight(coords) === 0}
                    <g
                        class="target-ring"
                        class:hovered={hoveredTarget === coordinatesToNumber(coords)}
                    >
                        {#each ['under', 'over'] as layer (layer)}
                            <ellipse
                                cx={center.x}
                                cy={center.y}
                                rx={PIECE_RADIUS + 2}
                                ry={(PIECE_RADIUS + 2) * view.tilt}
                                class={layer}
                            ></ellipse>
                        {/each}
                    </g>
                {/if}
            {/each}
        </g>

        {#each drawOrder as drawn (drawn.key)}
            {@const center = view.center(drawn.coords)}
            {#if drawn.kind === 'ghost'}
                <!-- A ghost of what was taken there in the last turn, in its colours. -->
                <g transform="translate({center.x} {center.y + drawn.lift})" class="ghost-stack">
                    <StandingStack discs={toned(drawn.discs)} {view} />
                </g>
            {:else if drawn.kind === 'stack'}
                {@const stack = drawn.stack}
                {@const role = stackRole(stack.coords)}
                {@const faceY = view.topFace(stack.discs.length)}
                {@const target = includesCoords(session.moveTargets, stack.coords)}
                {@const spot = badgeSpots.get(stack.key)}
                <g
                    transform="translate({center.x} {center.y})"
                    class="stack role-{role ?? 'none'}"
                    role="button"
                    tabindex={role ? 0 : -1}
                    aria-disabled={!role}
                    aria-label="stack {session.notation.name(stack.coords)}"
                    onclick={() => role && chooseStack(stack.coords)}
                    onkeydown={(event) => role && onKey(event, () => chooseStack(stack.coords))}
                >
                    <g {@attach animator.stack(drawn.key, 'whole')}>
                        <StandingStack
                            discs={toned(stack.discs)}
                            {view}
                            bodyId="matrx-stack-{stack.key}"
                            body={animator.stack(drawn.key, 'body')}
                            shadow={animator.stack(drawn.key, 'shadow')}
                            parts={animator.parts(drawn.key)}
                        />
                    </g>
                    {#if role || target}
                        <g {@attach animator.marks()}>
                            {#if target}
                                {#each ['under', 'over'] as layer (layer)}
                                    {#each ring(stack.discs, PIECE_RADIUS - 3, faceY) as arc, index (index)}
                                        <path
                                            d={arc.d}
                                            pathLength={arc.length}
                                            class="top-ring role-target {layer}"
                                            class:hovered={hoveredTarget === drawn.key}
                                        ></path>
                                    {/each}
                                {/each}
                            {:else if role === 'row' || role === 'movable' || role === 'chosen'}
                                {#each role === 'row' ? ['over'] : ['under', 'over'] as layer (layer)}
                                    {#each ring(stack.discs, PIECE_RADIUS - 3, faceY) as arc, index (index)}
                                        <path
                                            d={arc.d}
                                            pathLength={arc.length}
                                            class="top-ring role-{role} {layer}"
                                            class:faded={chosen && role === 'movable'}
                                        ></path>
                                    {/each}
                                {/each}
                            {:else}
                                {#if includesCoords(session.rowPairs, stack.coords)}
                                    {#each ring(stack.discs, TOGGLE_RADIUS, faceY) as arc, index (index)}
                                        <path
                                            d={arc.d}
                                            pathLength={arc.length}
                                            class="toggle-ring role-{role}"
                                        ></path>
                                    {/each}
                                {/if}
                                <ellipse
                                    cy={faceY}
                                    rx={SPOT_RADIUS}
                                    ry={SPOT_RADIUS * view.tilt}
                                    class="mark-spot role-{role}"
                                ></ellipse>
                            {/if}
                        </g>
                    {/if}
                    <!-- The badge over the marks, moving with the stack's top. -->
                    {#if stack.badge && spot}
                        <g {@attach animator.stack(drawn.key, 'badge')}>
                            <g
                                id="matrx-badge-{stack.key}"
                                {@attach animator.stack(drawn.key, 'badgeBody')}
                            >
                                <KindBadge
                                    letter={stack.badge}
                                    {view}
                                    face={faceY}
                                    radius={PIECE_RADIUS}
                                    {spot}
                                />
                            </g>
                        </g>
                    {/if}
                </g>
            {:else if drawn.kind === 'entering'}
                <g transform="translate({center.x} {center.y})" class="entering">
                    <g {@attach animator.enteringPiece()}>
                        <StandingStack
                            discs={toned(drawn.discs)}
                            {view}
                            shadow={animator.enteringShadow()}
                            parts={animator.enteringParts}
                            badge={incomingBadge(drawn.discs)}
                        />
                    </g>
                </g>
            {:else}
                <g transform="translate({center.x} {center.y})" class="entering">
                    <StagedPiece
                        discs={toned(drawn.discs)}
                        {view}
                        drops={drawn.drops}
                        badge={incomingBadge(drawn.discs)}
                        lifts={() =>
                            session.releasedByPlayer &&
                            animator.entering === undefined &&
                            !animator.pushedIn}
                    />
                </g>
            {/if}
        {/each}

        {#if animator.flier}
            {@const flier = animator.flier}
            {@const center = view.center(flier.coords)}
            <g transform="translate({center.x} {center.y})" class="flier">
                <g {@attach animator.flierNode('whole')}>
                    <StandingStack
                        discs={toned([flier.disc])}
                        {view}
                        body={animator.flierNode('body')}
                        shadow={animator.flierNode('shadow')}
                    />
                </g>
            </g>
            {#each occluding as stack (stack.key)}
                {@const center = view.center(stack.coords)}
                <use
                    href="#matrx-stack-{stack.key}"
                    transform="translate({center.x} {center.y})"
                    {@attach animator.occluder(stack)}
                ></use>
                {#if badgeSpots.has(stack.key)}
                    <use
                        href="#matrx-badge-{stack.key}"
                        transform="translate({center.x} {center.y})"
                        {@attach animator.occluder(stack)}
                    ></use>
                {/if}
            {/each}
        {/if}

        <!-- A potential's move over the stacks, from where it stood to where it went: an arc for
             a hop, straight for a YINSH's slide. -->
        {#if lastTurn}
            <g class="last-turn">
                {#each lastTurn.moves as move, index (index)}
                    {#if move.kind !== 'push'}
                        {@const from = topOf(move.from, 1)}
                        {@const to = topOf(move.to, 0)}
                        {@const reach = Math.hypot(to.x - from.x, (to.y - from.y) / view.tilt)}
                        {@const hop = hopArc(
                            from,
                            to,
                            move.kind === 'hop' ? reach * HOP_BOW : 0,
                            ARROW_HEAD,
                            HOP_INSET
                        )}
                        <path d={hop.path} class="hop"></path>
                        <path d={hop.head} class="head"></path>
                    {/if}
                {/each}
            </g>
        {/if}

        <!-- Above the pieces, nearer ones last; tapping the staged stack is tapping its dot. -->
        {#snippet pushTarget(entry: Entry, part: 'area' | 'arrow')}
            {@const center = view.center(entry.line[0])}
            {@const key = coordinatesToNumber(entry.line[0])}
            <g
                class="target"
                role="button"
                tabindex={part === 'area' ? 0 : -1}
                aria-label={part === 'area'
                    ? `push to ${session.notation.name(entry.line[0])}`
                    : undefined}
                aria-hidden={part === 'arrow' ? 'true' : undefined}
                onclick={() => session.push(entry.line[0])}
                onkeydown={(event) => onKey(event, () => session.push(entry.line[0]))}
                onpointerenter={(event) => {
                    if (event.pointerType !== 'touch') hoveredTarget = key
                }}
                onpointerleave={() => (hoveredTarget = undefined)}
                onfocus={() => (hoveredTarget = key)}
                onblur={() => (hoveredTarget = undefined)}
            >
                {#if part === 'area'}
                    <path
                        d={stackOutline(view, stackHeight(entry.line[0]))}
                        transform="translate({center.x} {center.y})"
                        class="target-hit"
                    ></path>
                {:else}
                    {#each ['under', 'over'] as layer (layer)}
                        <path d={pushArrow(view, entry.dot, entry.line[0])} class="arrow {layer}"
                        ></path>
                    {/each}
                {/if}
            </g>
        {/snippet}
        <g {@attach animator.marks()}>
            {#each session.targets as entry (coordinatesToNumber(entry.line[0]))}
                {@render pushTarget(entry, 'area')}
            {/each}
            {#if preview && session.chosenDot !== undefined}
                {@const dot = session.chosenDot}
                {@const center = view.center(dot)}
                <path
                    d={stackOutline(view, preview.discs.length)}
                    transform="translate({center.x} {center.y})"
                    class="target-hit target"
                    role="button"
                    tabindex="-1"
                    aria-label="stack on {session.notation.name(dot)}"
                    onclick={() => session.chooseDot(dot)}
                    onkeydown={(event) => onKey(event, () => session.chooseDot(dot))}
                ></path>
            {/if}
            {#each session.targets as entry (coordinatesToNumber(entry.line[0]))}
                {@render pushTarget(entry, 'arrow')}
            {/each}
            {#each session.moveTargets.toSorted((a, b) => view.center(a).y - view.center(b).y) as coords (coordinatesToNumber(coords))}
                {@const center = view.center(coords)}
                {@const key = coordinatesToNumber(coords)}
                <path
                    d={stackOutline(view, stackHeight(coords))}
                    transform="translate({center.x} {center.y})"
                    class="target-hit target"
                    role="button"
                    tabindex="0"
                    aria-label="move to {session.notation.name(coords)}"
                    onclick={() => session.movePotential(coords)}
                    onkeydown={(event) => onKey(event, () => session.movePotential(coords))}
                    onpointerenter={(event) => {
                        if (event.pointerType !== 'touch') hoveredTarget = key
                    }}
                    onpointerleave={() => (hoveredTarget = undefined)}
                    onfocus={() => (hoveredTarget = key)}
                    onblur={() => (hoveredTarget = undefined)}
                ></path>
            {/each}
        </g>
    </svg>
</div>

<style>
    .tap-off {
        display: contents;
    }

    .matrx-board {
        overflow: visible;
        user-select: none;
    }

    .play-area {
        fill: var(--matrx-play);
    }

    .fine {
        fill: url(#matrx-board-fine);
        pointer-events: none;
    }

    .fade {
        pointer-events: none;
    }

    .fade-stop {
        stop-color: var(--matrx-table);
    }

    .fade-stop.clear {
        stop-opacity: 0;
    }

    .fine-line {
        stroke: var(--matrx-fine);
        stroke-width: 0.35;
    }

    .last-turn {
        pointer-events: none;
    }

    .last-turn {
        --tint: var(--matrx-last-turn);
        --tint-edge: var(--matrx-last-turn-edge);
    }

    .last-turn .grid-wash {
        fill: var(--tint);
        fill-opacity: 0.22;
    }

    .last-turn .grid-line {
        stroke: var(--tint);
        stroke-width: 1.3;
    }

    /* A push's grid fades in from its dot as the board's grid fades into the table: under a
       gradient of the table's colour. */
    .last-turn .fade-in-stop {
        stop-color: var(--matrx-table);
    }

    .last-turn .strip {
        stroke: var(--tint-edge);
        stroke-width: 1.5;
        stroke-linejoin: round;
    }

    .last-turn .landed {
        stroke: var(--tint-edge);
        stroke-width: 1.5;
    }

    .last-turn .left {
        fill-opacity: 0.5;
        stroke: var(--tint-edge);
        stroke-width: 1.5;
        stroke-dasharray: 4 3.5;
    }

    /* A potential's way, dotted, with a small arrowhead. */
    .last-turn .hop {
        fill: none;
        stroke: var(--tint);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-dasharray: 0.1 6.5;
    }

    .last-turn .head {
        fill: var(--tint);
        stroke: rgb(0 0 0 / 0.6);
        stroke-width: 0.8;
        stroke-linejoin: round;
    }

    .ghost-stack {
        opacity: 0.4;
        pointer-events: none;
    }

    .lines line {
        stroke: var(--matrx-line);
        stroke-width: 1.6;
    }

    .station ellipse {
        fill: none;
        stroke: var(--matrx-line);
        stroke-width: 1.6;
    }

    .station ellipse.hub {
        fill: var(--matrx-play);
    }

    .coordinate-label {
        fill: var(--matrx-label);
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-anchor: middle;
        pointer-events: none;
    }

    .dot,
    .stack {
        outline: none;
    }

    .dot-core {
        fill: var(--matrx-line);
    }

    .dot.entry {
        cursor: pointer;
    }

    .dot-hit {
        fill: transparent;
    }

    .reserve-dot {
        pointer-events: none;
    }

    .under {
        stroke: rgb(0 0 0 / 0.8);
    }

    .dot-ring {
        pointer-events: none;
    }

    .dot-ring .under {
        fill: rgb(94 240 255 / 0.16);
        stroke-width: 3.8;
    }

    .dot-ring .over {
        fill: none;
        stroke: var(--matrx-mark);
        stroke-width: 2;
    }

    .dot-ring.hovered .under {
        fill: rgb(94 240 255 / 0.3);
    }

    .dot-ring.faded,
    .top-ring.faded {
        opacity: 0.4;
    }

    .dot-ring.chosen .under {
        fill: rgb(94 240 255 / 0.38);
        stroke-width: 5.3;
    }

    .dot-ring.chosen .over {
        stroke-width: 3.5;
    }

    /* A stack with nothing to choose lets clicks through to the dot or target behind it. */
    .stack.role-none {
        pointer-events: none;
    }

    .stack:not(.role-none) {
        cursor: pointer;
    }

    .top-ring {
        fill: none;
        stroke-width: 2.5;
        pointer-events: none;
    }

    .top-ring.role-row {
        stroke: var(--matrx-row);
        stroke-opacity: 0.6;
        stroke-dasharray: 5 4;
    }

    .top-ring.role-movable.over,
    .top-ring.role-target.over {
        stroke: var(--matrx-mark);
    }

    .top-ring.role-movable.under {
        stroke-width: 4.3;
    }

    .top-ring.role-chosen.over {
        stroke: var(--matrx-mark);
        stroke-width: 3.5;
    }

    .top-ring.role-chosen.under {
        stroke-width: 5.3;
    }

    .top-ring.role-target.over {
        stroke-dasharray: 5 4;
    }

    .top-ring.role-target.under {
        stroke: #000;
        stroke-width: 4.3;
        stroke-dasharray: 2.5 6.5;
        stroke-dashoffset: -1.25;
        stroke-linecap: square;
    }

    .top-ring.role-target.hovered.over {
        stroke-dasharray: none;
        stroke-width: 3.5;
    }

    .top-ring.role-target.hovered.under {
        stroke: rgb(0 0 0 / 0.8);
        stroke-dasharray: none;
        stroke-width: 5.3;
        stroke-linecap: butt;
    }

    .toggle-ring {
        fill: none;
        stroke-width: 3;
        pointer-events: none;
    }

    .toggle-ring.role-removing {
        stroke: var(--matrx-row);
    }

    .toggle-ring.role-keeping {
        stroke: var(--matrx-keep);
    }

    .mark-spot {
        stroke: rgb(0 0 0 / 0.35);
        stroke-width: 1;
        pointer-events: none;
    }

    .mark-spot.role-removing {
        fill: var(--matrx-row);
    }

    .mark-spot.role-keeping {
        fill: var(--matrx-keep);
    }

    .entering,
    .flier {
        pointer-events: none;
    }

    use {
        pointer-events: none;
    }

    .target {
        cursor: pointer;
        outline: none;
    }

    .arrow {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .arrow.under {
        stroke-width: 5.3;
    }

    .arrow.over {
        stroke: var(--matrx-mark);
        stroke-width: 3.5;
    }

    .target-ring {
        pointer-events: none;
    }

    .target-ring .under {
        fill: rgb(94 240 255 / 0.14);
        stroke: #000;
        stroke-width: 3.8;
        stroke-dasharray: 3 6;
        stroke-dashoffset: -1;
        stroke-linecap: square;
    }

    .target-ring .over {
        fill: none;
        stroke: var(--matrx-mark);
        stroke-width: 2;
        stroke-dasharray: 5 4;
    }

    .target-ring.hovered .under {
        fill: rgb(94 240 255 / 0.3);
        stroke: rgb(0 0 0 / 0.8);
        stroke-dasharray: none;
        stroke-linecap: butt;
    }

    .target-ring.hovered .over {
        stroke-dasharray: none;
    }

    .target-hit {
        fill: transparent;
    }
</style>
