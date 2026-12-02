<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import type { OffsetCoordinates } from '@tabletop/common'
    import { EndedBy, spaceKey, spaceName, spacesOf, type BoardSize } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { sameSpace } from '$lib/model/session.svelte.js'
    import {
        CELL,
        PIECE_SCALE,
        SHADOW_OPACITY,
        SHADOW_SHIFT,
        viewFor,
        type BoardView
    } from '$lib/board/geometry.js'
    import { lookId, lookOf, shadowId, shadowOf, type Look, type Shadow } from '$lib/board/looks.js'
    import { stackHeight } from '$lib/board/stackLayout.js'
    import {
        layPieces,
        STACK_CAP,
        type PlacedPiece,
        type ShownBoard
    } from '$lib/board/pieceLayout.js'
    import { BoardAnimator, boardOf } from '$lib/animators/boardAnimator.svelte.js'
    import { BOARD_IMAGES } from '$lib/board/boardImages.js'

    const session = getGameSession()

    const phone = new MediaQuery('width < 40rem')
    const size = $derived(session.gameState.board.size as BoardSize)
    const view: BoardView = $derived(
        viewFor(size, session.flatBoard, session.turns, session.showCoordinates || !phone.current)
    )

    const options = $derived({
        flat: session.flatBoard,
        square: session.squarePieces,
        turns: session.turns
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
    const placed: PlacedPiece[] = $derived(layPieces(view, size, shown, cap))
    const pieces: PlacedPiece[] = $derived.by(() => {
        const all = [...placed, ...animator.leaving]
        if (animator.flying.size === 0) return all
        return [
            ...all.filter((piece) => !animator.flying.has(piece.id)),
            ...all.filter((piece) => animator.flying.has(piece.id))
        ]
    })

    function lookFor(piece: PlacedPiece): Look {
        return lookOf(size, piece.id, piece.stance, options)
    }

    // Every look in use, defined once.
    const looks: Look[] = $derived.by(() => {
        const used = new Map<string, Look>()
        for (const piece of pieces) {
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
    const boardImage = $derived.by(() => {
        const name = `${session.flatBoard ? 'flat' : 'tilted'}-${size}-${session.turns % 2 === 1 ? 'vertical' : 'level'}`
        const image = BOARD_IMAGES[name]
        if (image === undefined) throw Error(`No board image ${name}`)
        return image
    })

    const spaces = $derived(spacesOf(size))

    // A road that won the game, whoever's it is.
    const road = $derived.by(() => {
        const state = session.gameState
        if (state.endedBy !== EndedBy.Road || animator.shown) return undefined
        const [winner] = state.winningPlayerIds
        return winner === undefined ? undefined : state.board.roadOf(state.colorOf(winner))
    })

    // A space's outline on the board's plane, inset from its cell.
    function cellOutline(coords: OffsetCoordinates, inset: number): string {
        const c = view.plan(coords)
        const h = CELL / 2 - inset
        const corners = [
            { x: c.x - h, y: c.y - h },
            { x: c.x + h, y: c.y - h },
            { x: c.x + h, y: c.y + h },
            { x: c.x - h, y: c.y + h }
        ].map((point) => view.project(point))
        return `M ${corners.map((point) => `${point.x} ${point.y}`).join(' L ')} Z`
    }

    // The tap area for a space: its cell on the board and up to the top of what stands on it.
    function tapArea(coords: OffsetCoordinates): string {
        const c = view.center(coords)
        const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, coords))
        const height = stack ? stackHeight(size, stack.pieces, stack.wall, cap) : 0
        const top = view.height(height + 12)
        const w = CELL / 2
        const d = (CELL / 2) * view.tilt
        return `M ${c.x - w} ${c.y + d} H ${c.x + w} V ${c.y - d - top} H ${c.x - w} Z`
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
        viewBox={view.viewBox}
        width={view.frame.width}
        height={view.frame.height}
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
                    <image href={look.sheet.url} width={look.sheet.width} height={look.sheet.height}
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
                    <image
                        href={shadow.sheet.url}
                        width={shadow.sheet.width}
                        height={shadow.sheet.height}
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
                <text x={label.at.x} y={label.at.y} dy="5.6" class="coordinate-label"
                    >{label.text}</text
                >
            {/each}
        {/if}

        <!-- The winning road, traced round its spaces once the game is won by one. -->
        {#if road}
            <g class="road">
                {#each road as coords (spaceKey(size, coords))}
                    <path d={cellOutline(coords, 6)} class="under"></path>
                    <path d={cellOutline(coords, 6)} class="over"></path>
                {/each}
            </g>
        {/if}

        <!-- Choice marks on the board round each space you may tap. -->
        <g class="marks">
            {#each session.taps as tap (`${tap.kind}-${spaceKey(size, tap.coords)}`)}
                <g class="mark mark-{tap.kind}" {@attach animator.mark()}>
                    <path d={cellOutline(tap.coords, 9)} class="under"></path>
                    <path d={cellOutline(tap.coords, 9)} class="over"></path>
                </g>
            {/each}
        </g>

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

        {#each pieces as piece (piece.id)}
            {@const look = lookFor(piece)}
            <g transform="translate({piece.x} {piece.y})" class="piece">
                <g {@attach animator.piece(piece.id)}>
                    <g transform="scale({PIECE_SCALE})">
                        <!-- Resting on another stone, its shadow darkens the crease between them. -->
                        {#if piece.level > 0}
                            <ellipse
                                cx="1"
                                cy={view.height(1.2) + 1}
                                rx="37"
                                ry={37 * view.tilt}
                                fill="url(#tak-crease)"
                            ></ellipse>
                        {/if}
                        <use
                            href="#{lookId(look)}"
                            x={look.x}
                            y={look.y}
                            width={look.width}
                            height={look.height}
                        ></use>
                    </g>
                </g>
            </g>
        {/each}

        <g class="targets">
            {#each clickable as coords (spaceKey(size, coords))}
                <path
                    d={tapArea(coords)}
                    class="target"
                    role="button"
                    tabindex="0"
                    aria-label={describe(coords)}
                    onclick={() => session.chooseSpace(coords)}
                    onkeydown={(event) => onKey(event, () => session.chooseSpace(coords))}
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

    .coordinate-label {
        fill: var(--tak-label);
        font-size: 16px;
        font-weight: 600;
        letter-spacing: 0.6px;
        text-anchor: middle;
        pointer-events: none;
    }

    .road path {
        fill: none;
        stroke-linejoin: round;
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
    }

    .mark .under {
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 4.6;
    }

    .mark .over {
        stroke: var(--tak-mark);
        stroke-width: 2.4;
    }

    .mark-first .over,
    .mark-next .over {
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
