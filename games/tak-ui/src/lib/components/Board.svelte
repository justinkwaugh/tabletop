<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { Tween } from 'svelte/motion'
    import { cubicInOut } from 'svelte/easing'
    import type { OffsetCoordinates } from '@tabletop/common'
    import {
        EndedBy,
        PieceKind,
        PlacedAs,
        spaceKey,
        spaceName,
        spacesOf,
        type BoardSize
    } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { sameSpace } from '$lib/model/session.svelte.js'
    import {
        CELL,
        convexHull,
        labelFontSize,
        PIECE_SCALE,
        PIECE_SIZE,
        SHADOW_OPACITY,
        SHADOW_SHIFT,
        viewFor,
        type BoardView
    } from '$lib/board/geometry.js'
    import {
        lookId,
        lookOf,
        shadowId,
        shadowOf,
        stanceOf,
        stoneShape,
        stoneTurn,
        type Look,
        type Shadow
    } from '$lib/board/looks.js'
    import { pieceTop, stackHeight } from '$lib/board/stackLayout.js'
    import { roadOutline } from '$lib/board/roadOutline.js'
    import { squeezeClip } from '$lib/board/footprint.js'
    import {
        cornerOrnament,
        landingOrnament,
        type CornerStyle,
        type LandingStyle
    } from '$lib/board/ornaments.js'
    import {
        layPieces,
        STACK_CAP,
        type PlacedPiece,
        type ShownBoard
    } from '$lib/board/pieceLayout.js'
    import { BoardAnimator, boardOf } from '$lib/animators/boardAnimator.svelte.js'
    import { boardImageOf } from '$lib/board/viewImages.js'

    // The scale the board is shown at, from its ScalingWrapper: labels are sized to stay readable.
    let { viewScale = 1 }: { viewScale?: number } = $props()

    const session = getGameSession()
    // How long the frame takes to rise over a tall stack, or come down again.
    const RAISE_TIME = 300
    const labelFont = $derived(labelFontSize(viewScale))

    const phone = new MediaQuery('width < 40rem')
    const size = $derived(session.gameState.board.size as BoardSize)
    const view: BoardView = $derived(
        viewFor(
            size,
            session.flatBoard,
            session.turns,
            session.diagonal,
            session.showCoordinates || !phone.current
        )
    )

    const options = $derived({
        flat: session.flatBoard,
        square: session.squarePieces,
        turns: session.turns,
        diagonal: view.diagonal
    })

    const animator = new BoardAnimator(
        session,
        () => ({ view, size, cap }),
        () => placed
    )

    // The board as shown: while a step plays, as the animator lays it; otherwise as the move
    // being chosen leaves it, or the game's own.
    const shown: ShownBoard = $derived(
        animator.shown ?? session.staged ?? boardOf(session.gameState)
    )
    const shownStacks = $derived(shown.stacks)

    // Every piece where it stands, far first; pieces in motion over everything else.
    const cap = $derived(session.shrinkStacks ? STACK_CAP : undefined)
    const placed: PlacedPiece[] = $derived.by(() => {
        const laid = layPieces(view, size, shown, cap)
        const stances = animator.stances
        if (stances.size === 0) return laid
        return laid.map((piece) => {
            const stance = stances.get(piece.id)
            return stance === undefined ? piece : { ...piece, stance }
        })
    })
    // Stacks taller than the frame keeps room for, and the hand carried over the far rows, raise
    // the frame: the board shrinks to keep them in view, and grows again when they come down.
    const raiseTarget = $derived(
        view.raiseFor([
            ...placed.map((piece) =>
                pieceTop(view, view.center(piece.coords).y, piece.z, piece.stance)
            ),
            ...animator.reach
        ])
    )
    const raise = Tween.of(() => raiseTarget, { duration: RAISE_TIME, easing: cubicInOut })
    const frame = $derived(view.raised(raise.current))

    const pieces: PlacedPiece[] = $derived.by(() => {
        const all = [...placed, ...animator.leaving]
        if (animator.flying.size === 0) return all
        return [
            ...all.filter((piece) => !animator.flying.has(piece.id)),
            ...all.filter((piece) => animator.flying.has(piece.id))
        ]
    })

    // The empty space a mouse is over: the piece a click would place there shows faintly on it.
    let hovered: OffsetCoordinates | undefined = $state()

    function onPointerEnter(event: PointerEvent, coords: OffsetCoordinates) {
        // A tap fires enter and leave round its click; only a real pointer hovers.
        if (event.pointerType === 'touch') return
        hovered = coords
    }

    function onPointerLeave(coords: OffsetCoordinates) {
        if (hovered && sameSpace(hovered, coords)) hovered = undefined
    }

    // The very stone the reserve gives next, in the kind chosen, standing where it would land.
    const ghost: PlacedPiece | undefined = $derived.by(() => {
        const as = session.placing
        const color = session.placingColor
        if (hovered === undefined || as === undefined || color === undefined) return undefined
        if (animator.shown || session.tapKind(hovered) !== 'place') return undefined
        const kind = as === PlacedAs.Capstone ? PieceKind.Capstone : PieceKind.Stone
        const id = session.gameState.board.nextPieceId(color, kind)
        if (id === undefined) return undefined
        const center = view.center(hovered)
        return {
            id,
            coords: hovered,
            z: 0,
            stance: stanceOf(size, id, as === PlacedAs.Wall),
            level: 0,
            squeeze: 0,
            x: center.x,
            y: center.y
        }
    })

    // The pieces in drawing order, the hover's among them: behind the rows nearer the viewer.
    const drawn: { piece: PlacedPiece; faint: boolean }[] = $derived.by(() => {
        const all = pieces.map((piece) => ({ piece, faint: false }))
        if (ghost === undefined) return all
        const y = ghost.y
        const at = all.findIndex((entry) => view.center(entry.piece.coords).y > y)
        all.splice(at === -1 ? all.length : at, 0, { piece: ghost, faint: true })
        return all
    })

    // How a space you may tap is marked: a frame on the board, brackets at its corners, a dot on
    // the surface a dropped piece would land on, or brackets and dot.
    const MARK_STYLE = 'both' as 'frame' | 'corners' | 'dot' | 'both'
    const framed = $derived(MARK_STYLE !== 'dot')
    type Dot = { coords: OffsetCoordinates; kind: string; x: number; y: number; z: number }
    const dots: Dot[] = $derived.by(() => {
        if (MARK_STYLE !== 'dot' && MARK_STYLE !== 'both') return []
        return session.taps.map((tap) => {
            const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, tap.coords))
            const z = stack ? stackHeight(view, size, stack, cap) : 0
            const center = view.center(tap.coords)
            return {
                coords: tap.coords,
                kind: tap.kind,
                x: center.x,
                y: center.y - view.height(z),
                z
            }
        })
    })

    // The pieces and dots in drawing order: a dot on top of its stack, under the hand over it and
    // behind the rows nearer the viewer.
    // The lifted pieces' shadow on the surface under them: the stack they came off, or the board.
    const HAND_SHADOW = true
    const handShadow: Dot | undefined = $derived.by(() => {
        const hand = shown.hand
        if (!HAND_SHADOW || hand === undefined || animator.shown) return undefined
        const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, hand.coords))
        const z = stack ? stackHeight(view, size, stack, cap) : 0
        const center = view.center(hand.coords)
        return { coords: hand.coords, kind: 'shadow', x: center.x, y: center.y - view.height(z), z }
    })

    type Item = { key: string; piece: PlacedPiece; faint: boolean } | { key: string; dot: Dot }
    const items: Item[] = $derived.by(() => {
        const all: Item[] = drawn.map((entry) => ({
            key: entry.faint ? 'ghost' : String(entry.piece.id),
            ...entry
        }))
        for (const dot of handShadow ? [handShadow, ...dots] : dots) {
            const y = view.center(dot.coords).y
            const at = all.findIndex((item) => {
                if (!('piece' in item)) return false
                const piece = item.piece
                return (
                    view.center(piece.coords).y > y ||
                    (sameSpace(piece.coords, dot.coords) && piece.z >= dot.z)
                )
            })
            const kind = dot.kind === 'shadow' ? 'shade' : 'dot'
            const item = { key: `${kind}-${spaceKey(size, dot.coords)}`, dot }
            all.splice(at === -1 ? all.length : at, 0, item)
        }
        return all
    })

    function lookFor(piece: PlacedPiece): Look {
        return lookOf(size, piece.id, piece.stance, options)
    }

    function squeezePath(piece: PlacedPiece, lowered: number): string {
        const shape = stoneShape(size, piece.id, options)
        return squeezeClip(shape, stoneTurn(piece.id, options), view.tilt, lowered)
    }

    // Every look in use, defined once.
    const looks: Look[] = $derived.by(() => {
        const used = new Map<string, Look>()
        for (const { piece } of drawn) {
            const look = lookFor(piece)
            used.set(lookId(look), look)
        }
        return [...used.values()]
    })

    function shadowFor(piece: PlacedPiece): Shadow {
        return shadowOf(size, piece.id, piece.stance, options)
    }

    // Each standing stack's stones, for its shadow; the hand casts none.
    const stackShadows = $derived(
        shownStacks.map((stack) => ({
            key: `${stack.coords.col},${stack.coords.row}`,
            pieces: placed.filter(
                (piece) =>
                    sameSpace(piece.coords, stack.coords) && piece.level < stack.pieces.length
            )
        }))
    )

    // Every shadow in use, defined once.
    const shadows: Shadow[] = $derived.by(() => {
        const used = new Map<string, Shadow>()
        for (const stack of stackShadows) {
            for (const piece of stack.pieces) {
                const shadow = shadowFor(piece)
                used.set(shadowId(shadow), shadow)
            }
        }
        return [...used.values()]
    })

    // The board drawn for this size and view, its grain along the screen or, turned a quarter, up it.
    const boardImage = $derived(boardImageOf(size, options))

    const spaces = $derived(spacesOf(size))

    // A road that won the game, whoever's it is. The winning move draws it in after it lands.
    const road = $derived.by(() => {
        const state = animator.leadsTo ?? session.gameState
        if (state.endedBy !== EndedBy.Road) return undefined
        const [winner] = state.winningPlayerIds
        return winner === undefined ? undefined : state.board.roadOf(state.colorOf(winner))
    })
    // The road as one shape: a fill and an outline that grow from the edge it starts on.
    const roadShape = $derived(road && roadOutline(view, road, 6))

    // A space's outline on the board's plane, inset from its cell.
    function cellOutline(coords: OffsetCoordinates, inset: number): string {
        const h = CELL / 2 - inset
        const corners = [
            [-h, -h],
            [h, -h],
            [h, h],
            [-h, h]
        ].map(([dx, dy]) => view.project(view.planAt(coords, dx, dy)))
        return `M ${corners.map((point) => `${point.x} ${point.y}`).join(' L ')} Z`
    }

    // A choice mark's path on the board's plane: the space's frame, or brackets at its corners.
    const MARK_INSET = 11
    const MARK_ARM = 20
    // Inlaid choice marks, and whether in brass or the plain marks' cyan.
    const ORNATE = true
    const BRASS = true
    const CORNER = 'bar' as CornerStyle
    const LANDING = 'diamond' as LandingStyle
    const cornerShape = $derived(
        ORNATE ? cornerOrnament(CORNER, CELL / 2 - MARK_INSET, view.angle) : undefined
    )
    const landingShape = $derived(ORNATE ? landingOrnament(LANDING, 11, view.angle) : undefined)

    // The landing mark: a filled dot or an open ring, its radius in board units.
    const DOT = 12
    const RING = false
    function markPath(coords: OffsetCoordinates): string {
        if (MARK_STYLE === 'frame') return cellOutline(coords, 9)
        const h = CELL / 2 - MARK_INSET
        const at = (dx: number, dy: number) => view.project(view.planAt(coords, dx, dy))
        return [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1]
        ]
            .map(([sx, sy]) => {
                const a = at(sx * (h - MARK_ARM), sy * h)
                const b = at(sx * h, sy * h)
                const d = at(sx * h, sy * (h - MARK_ARM))
                return `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${d.x} ${d.y}`
            })
            .join(' ')
    }

    // The tap area for a space: its cell on the board and up to the top of what stands on it, the
    // outline round the cell and the cell raised to that height.
    function tapArea(coords: OffsetCoordinates): string {
        const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, coords))
        const height = stack ? stackHeight(view, size, stack, cap) : 0
        const top = view.height(height + 12)
        const h = CELL / 2
        const cell = [
            [-h, -h],
            [h, -h],
            [h, h],
            [-h, h]
        ].map(([dx, dy]) => view.project(view.planAt(coords, dx, dy)))
        const hull = convexHull([
            ...cell,
            ...cell.map((point) => ({ x: point.x, y: point.y - top }))
        ])
        return `M ${hull.map((point) => `${point.x} ${point.y}`).join(' L ')} Z`
    }

    const clickable = $derived(
        spaces
            .filter((coords) => session.tapKind(coords) !== undefined)
            .toSorted((a, b) => view.center(a).y - view.center(b).y)
    )

    function describe(coords: OffsetCoordinates): string {
        const name = spaceName(coords)
        switch (session.tapKind(coords)) {
            case 'place':
                return `place a ${session.placing} on ${name}`
            case 'lift':
                return `lift the stack on ${name}`
            case 'fewer':
                return `carry one fewer from ${name}`
            default:
                return `drop a piece on ${name}`
        }
    }

    function isMarked(coords: OffsetCoordinates): boolean {
        return session.taps.some((tap) => sameSpace(tap.coords, coords))
    }

    // The faint piece goes as the real one drops.
    function choose(coords: OffsetCoordinates) {
        hovered = undefined
        session.chooseSpace(coords)
    }

    function onBoardClick(event: MouseEvent) {
        if (event.target instanceof Element && event.target.closest('.target')) return
        session.letGo()
    }

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            act()
        }
    }
</script>

<!-- Tapping off the choices is a shortcut for pointers; Undo lets go from the keyboard. -->
<div class="tap-off" role="presentation" onclick={onBoardClick}>
    <svg
        {@attach animator.attach}
        class="tak-board"
        viewBox="{frame.x} {frame.y} {frame.width} {frame.height}"
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="Tak board"
    >
        <defs>
            {#each looks as look (lookId(look))}
                <symbol
                    id={lookId(look)}
                    viewBox="{look.column * look.sheet.cell.width} {look.row *
                        look.sheet.cell.height} {look.sheet.cell.width} {look.sheet.cell.height}"
                >
                    <!-- The image is the whole sheet: clipped to its cell, so WebKit sizes the
                         piece's repaint area, and every fade of it, to the piece. -->
                    <clipPath id="{lookId(look)}-cell">
                        <rect
                            x={look.column * look.sheet.cell.width}
                            y={look.row * look.sheet.cell.height}
                            width={look.sheet.cell.width}
                            height={look.sheet.cell.height}
                        ></rect>
                    </clipPath>
                    <image
                        href={look.sheet.url}
                        width={look.sheet.width}
                        height={look.sheet.height}
                        clip-path="url(#{lookId(look)}-cell)"
                    ></image>
                </symbol>
            {/each}
            {#each shadows as shadow (shadowId(shadow))}
                <symbol
                    id={shadowId(shadow)}
                    viewBox="{shadow.column * shadow.sheet.cell.width} {shadow.row *
                        shadow.sheet.cell.height} {shadow.sheet.cell.width} {shadow.sheet.cell
                        .height}"
                >
                    <clipPath id="{shadowId(shadow)}-cell">
                        <rect
                            x={shadow.column * shadow.sheet.cell.width}
                            y={shadow.row * shadow.sheet.cell.height}
                            width={shadow.sheet.cell.width}
                            height={shadow.sheet.cell.height}
                        ></rect>
                    </clipPath>
                    <image
                        href={shadow.sheet.url}
                        width={shadow.sheet.width}
                        height={shadow.sheet.height}
                        clip-path="url(#{shadowId(shadow)}-cell)"
                    ></image>
                </symbol>
            {/each}
            <radialGradient id="tak-crease">
                <stop offset="0.6" stop-color="#1a0b03" stop-opacity="0.55"></stop>
                <stop offset="1" stop-color="#1a0b03" stop-opacity="0"></stop>
            </radialGradient>
        </defs>

        <!-- The board, ray traced as the pieces are (scripts/render-board.mjs): its cut grid,
             inlaid diamonds and edge, and its shadow on the table. -->
        <image
            href={boardImage.url}
            x={boardImage.x}
            y={boardImage.y}
            width={boardImage.width}
            height={boardImage.height}
            preserveAspectRatio="none"
            class="board-image"
        ></image>

        {#if view.labels.length > 0}
            {#each view.labels as label (label.key)}
                <text
                    x={label.at.x}
                    y={label.at.y}
                    dy={labelFont * 0.35}
                    font-size={labelFont}
                    class="coordinate-label">{label.text}</text
                >
            {/each}
        {/if}

        <!-- The winning road, traced round its spaces once the game is won by one. -->
        {#if roadShape}
            {@const { sides, middle, width } = roadShape}
            <g class="road">
                <!-- Stroked on the board's plane, so it narrows with the tilt as the spaces do. -->
                <g transform="matrix(1 0 0 {-view.tilt} 0 0)">
                    <path
                        d={middle.d}
                        class="fill"
                        stroke-width={width}
                        {@attach animator.roadSide(middle.length)}
                    ></path>
                </g>
                {#each sides as side, index (index)}
                    <path d={side.d} class="under" {@attach animator.roadSide(side.length)}></path>
                {/each}
                {#each sides as side, index (index)}
                    <path d={side.d} class="over" {@attach animator.roadSide(side.length)}></path>
                {/each}
            </g>
        {/if}

        <!-- Choice marks on the board round each space you may tap, hidden by what stands in front
             as the board is. -->
        {#if framed}
            <g class="marks" class:frame={MARK_STYLE === 'frame'} class:brass={BRASS}>
                {#each session.taps as tap (`${tap.kind}-${spaceKey(size, tap.coords)}`)}
                    <g class="mark mark-{tap.kind}" {@attach animator.mark()}>
                        {#if cornerShape}
                            {@const c = view.center(tap.coords)}
                            <g transform="translate({c.x} {c.y}) scale(1 {view.tilt})">
                                {#each cornerShape as piece, index (index)}
                                    {@render fitting(piece)}
                                {/each}
                            </g>
                        {:else}
                            <path d={markPath(tap.coords)} class="under"></path>
                            <path d={markPath(tap.coords)} class="over"></path>
                        {/if}
                    </g>
                {/each}
            </g>
        {/if}

        <!-- Each stack's shadow on the board: every stone's own, shifted away from the lamp by
             how high it stands, so a taller stack casts a longer shadow. -->
        <g class="shadows">
            {#each stackShadows as stack (stack.key)}
                <g {@attach animator.shadow(stack.key)} opacity={SHADOW_OPACITY}>
                    {#each stack.pieces as piece (piece.id)}
                        {@const shadow = shadowFor(piece)}
                        <use
                            href="#{shadowId(shadow)}"
                            transform="translate({piece.x + piece.z * SHADOW_SHIFT.x} {piece.y +
                                view.height(piece.z) -
                                piece.z * SHADOW_SHIFT.y * view.tilt}) scale({PIECE_SCALE})"
                            x={shadow.x}
                            y={shadow.y}
                            width={shadow.width}
                            height={shadow.height}
                        ></use>
                    {/each}
                </g>
            {/each}
        </g>

        <!-- A brass fitting in relief: its shadow on the wood, its edges lit on the far and left
             sides and shaded on the near and right, its face flat, any line cut into it. -->
        {#snippet fitting(fill: string, line?: string)}
            <path d={fill} class="fitting-cast" transform="translate(1.8 2.8)"></path>
            <path d={fill} class="fitting-shade" transform="translate(0.9 1.3)"></path>
            <path d={fill} class="fitting-light" transform="translate(-0.9 -1.3)"></path>
            <path d={fill} class="fitting"></path>
            {#if line}
                <path d={line} class="groove-light" transform="translate(0.6 0.9)"></path>
                <path d={line} class="groove"></path>
            {/if}
        {/snippet}

        {#snippet stone(piece: PlacedPiece)}
            {@const look = lookFor(piece)}
            <!-- A squeezed top stone, drawn lower, shows only what stands above its bottom edge
                 as it stood. -->
            {@const lowered = view.height(piece.squeeze) / PIECE_SCALE}
            <g transform="scale({PIECE_SCALE})">
                <!-- Resting on another stone, its shadow darkens the crease between them. -->
                {#if piece.level > 0}
                    <ellipse
                        cx="1"
                        cy={view.height(1.2) + 1 - lowered}
                        rx="37"
                        ry={37 * view.tilt}
                        fill="url(#tak-crease)"
                    ></ellipse>
                {/if}
                {#if piece.squeeze > 0}
                    <clipPath id="tak-squeeze-{piece.id}">
                        <path d={squeezePath(piece, lowered)}></path>
                    </clipPath>
                {/if}
                <!-- On a group: a use's x and y move its own clip. -->
                <g clip-path={piece.squeeze > 0 ? `url(#tak-squeeze-${piece.id})` : undefined}>
                    <use
                        href="#{lookId(look)}"
                        x={look.x}
                        y={look.y}
                        width={look.width}
                        height={look.height}
                    ></use>
                </g>
            </g>
        {/snippet}

        {#each items as item (item.key)}
            {#if 'dot' in item && item.dot.kind === 'shadow'}
                {@const shade = item.dot}
                <ellipse
                    cx={shade.x}
                    cy={shade.y}
                    rx={46}
                    ry={46 * view.tilt}
                    fill="url(#tak-crease)"
                    class="hand-shadow"
                ></ellipse>
            {:else if 'dot' in item}
                {@const dot = item.dot}
                <g
                    class="mark mark-dot mark-{dot.kind}"
                    class:brass={BRASS}
                    {@attach animator.mark()}
                >
                    {#if landingShape}
                        <g transform="translate({dot.x} {dot.y}) scale(1 {view.tilt})">
                            {@render fitting(landingShape.fill, landingShape.line)}
                        </g>
                    {:else if RING}
                        <ellipse
                            cx={dot.x}
                            cy={dot.y}
                            rx={DOT}
                            ry={DOT * view.tilt}
                            class="ring-under"
                        ></ellipse>
                        <ellipse
                            cx={dot.x}
                            cy={dot.y}
                            rx={DOT}
                            ry={DOT * view.tilt}
                            class="ring-over"
                        ></ellipse>
                    {:else}
                        <ellipse
                            cx={dot.x}
                            cy={dot.y}
                            rx={DOT + 2}
                            ry={(DOT + 2) * view.tilt}
                            class="dot-under"
                        ></ellipse>
                        <ellipse
                            cx={dot.x}
                            cy={dot.y}
                            rx={DOT}
                            ry={DOT * view.tilt}
                            class="dot-over"
                        ></ellipse>
                    {/if}
                </g>
            {:else}
                {@const { piece, faint } = item}
                <g transform="translate({piece.x} {piece.y})" class="piece" class:ghost={faint}>
                    {#if faint}
                        {@render stone(piece)}
                    {:else}
                        <g {@attach animator.piece(piece.id)}>
                            {@render stone(piece)}
                        </g>
                    {/if}
                </g>
            {/if}
        {/each}

        <g class="targets">
            {#each clickable as coords (spaceKey(size, coords))}
                {#if isMarked(coords)}
                    <!-- Its square, labelled, lies over everything below. -->
                    <path
                        d={tapArea(coords)}
                        class="target"
                        aria-hidden="true"
                        onclick={() => choose(coords)}
                    ></path>
                {:else}
                    <path
                        d={tapArea(coords)}
                        class="target"
                        role="button"
                        tabindex="0"
                        aria-label={describe(coords)}
                        onclick={() => choose(coords)}
                        onpointerenter={(event) => onPointerEnter(event, coords)}
                        onpointerleave={() => onPointerLeave(coords)}
                        onkeydown={(event) => onKey(event, () => choose(coords))}
                    ></path>
                {/if}
            {/each}
            <!-- A marked space takes a tap anywhere on its square, even where a stack or the hand
                 stands over it. -->
            {#each session.taps as tap (spaceKey(size, tap.coords))}
                <path
                    d={cellOutline(tap.coords, 0)}
                    class="target"
                    role="button"
                    tabindex="0"
                    aria-label={describe(tap.coords)}
                    onclick={() => choose(tap.coords)}
                    onkeydown={(event) => onKey(event, () => choose(tap.coords))}
                ></path>
            {/each}
        </g>
    </svg>
</div>

<style>
    .tap-off {
        display: contents;
    }

    .tak-board {
        overflow: visible;
        user-select: none;
    }

    .board-image,
    .piece,
    .shadows,
    .marks {
        pointer-events: none;
    }

    .ghost {
        opacity: 0.5;
    }

    .hand-shadow {
        pointer-events: none;
    }

    .coordinate-label {
        fill: var(--tak-label);
        font-weight: 600;
        letter-spacing: 0.6px;
        text-anchor: middle;
        pointer-events: none;
    }

    .road path {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .road .fill {
        stroke: var(--tak-road);
        stroke-opacity: 0.55;
        stroke-linecap: square;
        stroke-linejoin: miter;
    }

    .road .under {
        stroke: rgb(0 0 0 / 0.75);
        stroke-width: 6;
    }

    .road .over {
        stroke: var(--tak-road);
        stroke-width: 3.4;
    }

    .road {
        pointer-events: none;
    }

    .mark path {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .mark .dot-under {
        fill: rgb(0 0 0 / 0.8);
    }

    .mark .dot-over {
        fill: var(--mark);
    }

    .mark .ring-under {
        fill: none;
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 5;
    }

    .mark .ring-over {
        fill: none;
        stroke: var(--tak-mark);
        stroke-width: 2.6;
    }

    .marks,
    .mark-dot {
        --mark: var(--tak-mark);
    }

    .brass {
        --mark: #ffd060;
    }

    .mark .fitting-cast {
        fill: rgb(20 8 0 / 0.45);
    }

    .mark .fitting-shade {
        fill: #5a3608;
    }

    .mark .fitting-light {
        fill: #fff1bd;
    }

    .mark .fitting {
        fill: #e3b24c;
    }

    .mark .groove-light {
        fill: none;
        stroke: #fff1bd;
        stroke-width: 1;
    }

    .mark .groove {
        fill: none;
        stroke: #5a3608;
        stroke-width: 1;
    }

    .brass .under {
        stroke: rgb(0 0 0 / 0.85);
        stroke-width: 5.6;
    }

    .brass .over {
        stroke-width: 3;
    }

    .mark .under {
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 4.6;
    }

    .mark .over {
        stroke: var(--mark);
        stroke-width: 2.4;
    }

    .frame .mark-first .over,
    .frame .mark-next .over {
        stroke-dasharray: 9 6;
    }

    .target {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .target:focus-visible {
        stroke: var(--tak-mark);
        stroke-width: 1.4;
    }
</style>
