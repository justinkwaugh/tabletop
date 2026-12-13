<script lang="ts">
    import { Tween } from 'svelte/motion'
    import { MediaQuery } from 'svelte/reactivity'
    import { cubicInOut } from 'svelte/easing'
    import type { OffsetCoordinates, Point } from '@tabletop/common'
    import {
        EndedBy,
        pieceColor,
        PieceKind,
        PlacedAs,
        spaceKey,
        spaceName,
        spacesOf
    } from '@tabletop/tak'
    import { Color } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { layTable } from '$lib/components/tableView.js'
    import { sameSpace } from '$lib/model/session.svelte.js'
    import {
        CELL,
        convexHull,
        FLAT_PIECE,
        labelFontSize,
        PIECE_SCALE,
        PIECE_SIZE,
        SHADOW_OPACITY,
        STACK_STEP,
        STONE_THICKNESS,
        viewFor,
        type BoardView
    } from '$lib/board/geometry.js'
    import {
        lookId,
        lookOf,
        pieceQuarter,
        shadowId,
        shadowOf,
        stanceOf,
        stoneShape,
        stoneTurn,
        type Look,
        type Shadow
    } from '$lib/board/looks.js'
    import { HAND_HOVER, pieceTop, stackHeight, standingHeight } from '$lib/board/stackLayout.js'
    import { faceOutline, nearBand } from '$lib/board/footprint.js'
    import type { ShownStack } from '$lib/board/movePlan.js'
    import { roadOutline, stripOf } from '$lib/board/roadOutline.js'
    import { BAR_WIDTH, cornerOrnament, landingOrnament } from '$lib/board/ornaments.js'
    import { layPieces, type PlacedPiece, type ShownBoard } from '$lib/board/pieceLayout.js'
    import { BoardAnimator, boardOf } from '$lib/animators/boardAnimator.svelte.js'
    import { TakAnimator } from '$lib/animators/takAnimator.svelte.js'
    import { calloutEntry } from '$lib/animators/calloutEntry.js'
    import { takSpaceOf } from '$lib/board/takCallout.js'
    import { TAK_GLOW } from '$lib/board/takGlow.js'
    import { labelGlyph, labelTransform, numberGlyphs } from '$lib/board/labelText.js'
    import { TAK_LETTERING } from '$lib/board/takLettering.js'
    import { boardImageOf } from '$lib/board/viewImages.js'
    import { pointStrip, spaceFace } from '$lib/board/lastMoveShape.js'
    import { FULL_SHADE, LEFT_SHADE, landedShades, type MoveSpaces } from '$lib/board/moveSpaces.js'

    // The scale the board is shown at, from its ScalingWrapper: labels are sized to stay readable.
    let { viewScale = 1 }: { viewScale?: number } = $props()

    const session = getGameSession()
    // How long the frame takes to rise over a tall stack, or come down again.
    const RAISE_TIME = 300
    // How far, in board units, the board may slide down for pieces passing over the far rows.
    const SLIDE = 90

    // "Tak!" in the box's lettering, standing a little over the stack's top.
    const CALLOUT_GAP = 8
    const labelFont = $derived(labelFontSize(viewScale))

    const size = $derived(session.gameState.board.size)
    const view: BoardView = $derived(
        viewFor(
            size,
            session.flatBoard,
            session.turns,
            session.diagonal,
            session.showCoordinates,
            session.onPoints
        )
    )

    const options = $derived({
        flat: session.flatBoard,
        square: session.squarePieces,
        turns: session.turns,
        diagonal: view.diagonal,
        points: view.points
    })

    const animator = new BoardAnimator(
        session,
        () => ({ view, size, square: options.square }),
        () => placed
    )

    // The board as shown: while a step plays, as the animator lays it; otherwise as the move
    // being chosen leaves it, or the game's own.
    const shown: ShownBoard = $derived(
        animator.shown ?? session.staged ?? boardOf(session.gameState)
    )
    const shownStacks = $derived(shown.stacks)

    // Seen straight down, a stack of two or more shows on its top piece how many stones it holds,
    // once that piece is at rest: with a mouse, the stack under it; without one, every stack with
    // stones standing small beside it.
    const COUNT_SIZE = { centre: 24, corner: 20 }
    const COUNT_CORNER = 19
    function countAt(piece: PlacedPiece): { x: number; y: number; size: number; under?: number } {
        const scale = piece.scale ?? 1
        if (piece.stance !== 'wall') return { x: 0, y: 0, size: COUNT_SIZE.centre * scale }
        const stack = shownStacks.find((other) => sameSpace(other.coords, piece.coords))
        const under = stack?.pieces.at(-2)
        // The wall's sheet holds its two diagonals, by quarter turn. Its shadow falls away from
        // the lamp at the near left, up and to the right: the count takes the clear corner on the
        // lamp's side, far left of a wall rising to the right, near left of one falling.
        const rising = (pieceQuarter(piece.id) + options.turns) % 2 === 0
        const corner = COUNT_CORNER * scale
        return {
            x: -corner,
            y: rising ? -corner : corner,
            size: COUNT_SIZE.corner * scale,
            under
        }
    }
    const canHover = new MediaQuery('hover: hover')
    // The space a mouse is over, any space, for the count of the stack there.
    let pointedAt: OffsetCoordinates | undefined = $state()
    const counts: ReadonlyMap<number, number> = $derived.by(() => {
        if (!options.flat) return new Map()
        const moving = animator.drawnWith
        const shows = (stack: ShownStack) =>
            canHover.current
                ? pointedAt !== undefined && sameSpace(stack.coords, pointedAt)
                : stack.pieces.length > size
        return new Map(
            shownStacks.flatMap((stack) => {
                const top = stack.pieces.at(-1)
                if (top === undefined || stack.pieces.length < 2 || moving.has(top)) return []
                return shows(stack) ? [[top, stack.pieces.length]] : []
            })
        )
    })
    // Over the board, the space whose tap area or hover area the mouse is in.
    function onPointerOver(event: PointerEvent) {
        if (event.pointerType === 'touch') return
        const area = event.target instanceof Element ? event.target.closest('[data-space]') : null
        const key = area?.getAttribute('data-space')
        pointedAt = key
            ? spaces.find((coords) => String(spaceKey(size, coords)) === key)
            : undefined
    }
    // Every stack's space, for a mouse over it: under the tap areas, which name their own.
    const hoverSpaces = $derived(
        options.flat && canHover.current
            ? shownStacks
                  .map((stack) => stack.coords)
                  .toSorted((a, b) => view.center(a).y - view.center(b).y)
            : []
    )

    // Seen straight down, each walnut stone resting on a full walnut stone, which a soft shade
    // along its near edge parts it from, `CREASE_DEPTH` deep in look units.
    const CREASE_DEPTH = 3
    const creased: ReadonlySet<number> = $derived.by(() => {
        if (!options.flat) return new Set()
        const full = placed.filter((piece) => !piece.mini)
        const at = (piece: PlacedPiece) =>
            `${piece.coords.col},${piece.coords.row},${piece.level},${piece.held === true}`
        const byPlace = new Map(full.map((piece) => [at(piece), piece]))
        return new Set(
            full
                .filter((piece) => {
                    if (piece.stance !== 'flat') return false
                    const below = byPlace.get(at({ ...piece, level: piece.level - 1 }))
                    return (
                        below !== undefined &&
                        pieceColor(size, piece.id) === Color.Black &&
                        pieceColor(size, below.id) === Color.Black
                    )
                })
                .map((piece) => piece.id)
        )
    })

    // Every piece where it stands, far first; pieces in motion over everything else.
    const placed: PlacedPiece[] = $derived.by(() => {
        const laid = layPieces(view, size, shown, options.square)
        const stances = animator.stances
        if (stances.size === 0) return laid
        return laid.map((piece) => {
            const stance = stances.get(piece.id)
            return stance === undefined ? piece : { ...piece, stance }
        })
    })
    // Stacks taller than the frame keeps room for raise the frame: the board shrinks to keep them
    // in view, and grows again when they come down. The hand, and pieces carried over the far
    // rows, only pass: for them the board slides down first, its near edge passing under the
    // controls below it, and shrinks only for what that leaves out.
    const topOf = (piece: PlacedPiece) =>
        pieceTop(
            view,
            view.center(piece.coords).y,
            piece.z,
            piece.stance,
            standingHeight(size, piece.id, piece.stance, options.square)
        )
    // "Tak!" over the piece that brought it, while no move is chosen or played: drawn, unseen, as
    // the move bringing it starts, where that move will leave it.
    const takCallout = new TakAnimator<SVGGElement>(session, calloutEntry)
    const calloutAt = $derived.by(() => {
        const coming = takCallout.coming
        const coords = coming ? takSpaceOf(coming.to, coming.action) : session.takSpace
        if (coords === undefined || session.plan || (animator.shown && !coming)) return undefined
        const stack = placed.filter((piece) => sameSpace(piece.coords, coords))
        if (stack.length === 0) return undefined
        return { x: view.center(coords).x, y: Math.min(...stack.map(topOf)) - CALLOUT_GAP }
    })
    const lastingRaise = $derived(view.raiseFor(placed.filter((piece) => !piece.held).map(topOf)))
    const raiseTarget = $derived(view.raiseFor([...placed.map(topOf), ...animator.reach]))
    const growTarget = $derived(lastingRaise + Math.max(0, raiseTarget - lastingRaise - SLIDE))
    // Only within one view: turning, tilting or relabelling the board moves its stacks' tops
    // with it, and the new view is drawn at once in its own frame, so it never settles in two
    // steps. The tween catches up a frame later; until it does, its view is the old one.
    const raised = Tween.of<{ view: BoardView; raise: number; grow: number }>(
        () => ({ view, raise: raiseTarget, grow: growTarget }),
        {
            duration: (from, to) => (from.view === to.view ? RAISE_TIME : 0),
            easing: cubicInOut,
            interpolate: (from, to) => (t) => ({
                view: to.view,
                raise: from.raise + (to.raise - from.raise) * t,
                grow: from.grow + (to.grow - from.grow) * t
            })
        }
    )
    const frame = $derived(
        raised.current.view === view
            ? view.raised(raised.current.raise, raised.current.grow)
            : view.raised(raiseTarget, growTarget)
    )

    // In drawing order: a piece in motion where the animator draws it, the rest by row and level.
    const pieces: PlacedPiece[] = $derived.by(() => {
        const all = [...placed, ...animator.leaving]
        const drawnWith = animator.drawnWith
        if (drawnWith.size === 0) return all
        const keyed = all.map((piece, index) => {
            const how = drawnWith.get(piece.id)
            if (how === 'top') return { piece, index, row: Infinity, level: 0 }
            const at = how ?? piece
            return { piece, index, row: view.center(at.coords).y, level: at.level }
        })
        keyed.sort((a, b) =>
            a.row === b.row ? a.level - b.level || a.index - b.index : a.row - b.row
        )
        return keyed.map((entry) => entry.piece)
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
            x: center.x,
            y: center.y,
            ...(options.flat ? { scale: FLAT_PIECE } : {})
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

    // Where on each space you may tap a dropped piece would land: the top of what stands there on
    // the board the choices were made on. A move's step lays out the board it leads to while the
    // marks fade, and a diamond there would rise onto the piece landing under it.
    type Dot = { coords: OffsetCoordinates; kind: string; x: number; y: number; z: number }
    const tappedStacks = $derived((session.staged ?? boardOf(session.gameState)).stacks)
    const dots: Dot[] = $derived.by(() => {
        return session.taps.map((tap) => {
            const stack = tappedStacks.find((candidate) => sameSpace(candidate.coords, tap.coords))
            const z = stack ? stackHeight(view, size, stack, options.square) : 0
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
    // It is the lowest lifted piece's own, cast from as high as the hand hovers, and on a stack it
    // falls only on the top face of the stone there (`under`), as a standing piece's does.
    const HAND_SHADOW = true
    type HandShade = Dot & { piece: PlacedPiece; under?: PlacedPiece }
    const handShadow: HandShade | undefined = $derived.by(() => {
        const hand = shown.hand
        if (!HAND_SHADOW || hand === undefined || animator.shown) return undefined
        const held = placed.filter((piece) => piece.held)
        const piece = held.find((candidate) => candidate.id === hand.pieces[0])
        if (piece === undefined) return undefined
        const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, hand.coords))
        const top = stack?.pieces.at(-1)
        const under = placed.find((candidate) => candidate.id === top && !candidate.held)
        // The top face of the stone there: seen straight down, where its foot is.
        const z = under ? under.z + (view.tilt === 1 ? 0 : STONE_THICKNESS) : 0
        const center = view.center(hand.coords)
        return {
            coords: hand.coords,
            kind: 'shadow',
            x: center.x,
            y: center.y - view.height(z),
            z,
            piece,
            ...(under ? { under } : {})
        }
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
            // The hand's shadow keeps its node as the hand goes, so it can follow it.
            const key = dot.kind === 'shadow' ? 'hand-shade' : `dot-${spaceKey(size, dot.coords)}`
            const item = { key, dot }
            all.splice(at === -1 ? all.length : at, 0, item)
        }
        return all
    })

    function lookFor(piece: PlacedPiece): Look {
        return lookOf(size, piece.id, piece.stance, options)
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

    // A wall or capstone at rest on top of a stack, or of the pieces lifted with it, casts its own
    // shadow on the top face of the stone under it, as it casts it on the board. A flat stone
    // covers the face it rests on. `faceDrop` is how far below the piece's foot that face lies, in
    // look units: none seen straight down, where the looks show a face where its foot is.
    const FACE_SHADOW = 0.32
    const faceDrop = $derived(view.tilt === 1 ? 0 : (STACK_STEP - STONE_THICKNESS) / PIECE_SCALE)
    const restsOn: ReadonlyMap<number, number> = $derived(
        new Map(
            [...shownStacks, ...(shown.hand ? [shown.hand] : [])].flatMap((stack) => {
                const top = stack.pieces.at(-1)
                const under = stack.pieces.at(-2)
                return top === undefined || under === undefined ? [] : [[top, under]]
            })
        )
    )
    function castOn(piece: PlacedPiece): number | undefined {
        if (piece.stance === 'flat' || animator.drawnWith.has(piece.id)) return
        return restsOn.get(piece.id)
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
        const cast = handShadow ? [handShadow.piece] : []
        for (const piece of [...stackShadows.flatMap((stack) => stack.pieces), ...cast]) {
            const shadow = shadowFor(piece)
            used.set(shadowId(shadow), shadow)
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

    function planOutline(coords: OffsetCoordinates, offsets: readonly Point[]): string {
        const shown = offsets.map(({ x, y }) => view.project(view.planAt(coords, x, y)))
        return `M ${shown.map((point) => `${point.x} ${point.y}`).join(' L ')} Z`
    }

    // A space's outline on the board's plane, inset from its cell.
    function cellOutline(coords: OffsetCoordinates, inset: number): string {
        const h = CELL / 2 - inset
        return planOutline(coords, [
            { x: -h, y: -h },
            { x: h, y: -h },
            { x: h, y: h },
            { x: -h, y: h }
        ])
    }

    // Up to the grooves, the diamonds cut away, a face to each space. On the points a tile round
    // the crossing, outlined; a move's spaces join in one strip from the space it left to the last
    // it dropped on.
    const SPACE_FACE = spaceFace()
    function stripOutline({ from, landed }: MoveSpaces): string {
        const start = from ?? landed[0]
        const end = landed[landed.length - 1]
        const reach = { x: (end.col - start.col) * CELL, y: (end.row - start.row) * CELL }
        return planOutline(start, pointStrip(reach))
    }
    // Each space at its shade: the space a stack left at half strength, those it dropped on more
    // strongly as more of the carry was put down.
    function spaceFaces(spaces: MoveSpaces) {
        const faces = (coords: OffsetCoordinates, shade: number) => [
            { d: planOutline(coords, SPACE_FACE), opacity: shade }
        ]
        const shades = landedShades(spaces)
        return [
            ...(spaces.from ? faces(spaces.from, LEFT_SHADE) : []),
            ...spaces.landed.flatMap((coords, index) => faces(coords, shades[index]))
        ]
    }
    const uid = $props.id()
    const rampId = `tak-last-move-ramp-${uid}`
    // Along a move's strip on screen, a stop at each space's centre at its shade.
    function rampOf(from: OffsetCoordinates, spaces: MoveSpaces) {
        const start = centreOf(from)
        const end = centreOf(spaces.landed[spaces.landed.length - 1])
        const run = { x: end.x - start.x, y: end.y - start.y }
        const along = (coords: OffsetCoordinates) => {
            const at = centreOf(coords)
            return ((at.x - start.x) * run.x + (at.y - start.y) * run.y) / (run.x ** 2 + run.y ** 2)
        }
        const shades = landedShades(spaces)
        return {
            start,
            end,
            stops: [
                { offset: 0, shade: LEFT_SHADE },
                ...spaces.landed.map((coords, index) => ({
                    offset: along(coords),
                    shade: shades[index]
                }))
            ]
        }
    }
    function centreOf(coords: OffsetCoordinates): Point {
        return view.project(view.planAt(coords, 0, 0))
    }

    // Choice marks inlaid in brass: a bar at each corner of a space you may tap, and a diamond on
    // the surface a dropped piece would land on.
    const MARK_INSET = 11
    // A fitting's layers, each shifted as the `fitting` snippet shifts its own.
    const ROAD_RELIEF = [
        { kind: 'cast', dx: 1.8, dy: 2.8 },
        { kind: 'shade', dx: 0.9, dy: 1.3 },
        { kind: 'light', dx: -0.9, dy: -1.3 },
        { kind: 'face', dx: 0, dy: 0 }
    ]
    const cornerShape = $derived(cornerOrnament(CELL / 2 - MARK_INSET, view.angle))
    const landingShape = $derived(landingOrnament(11, view.angle))

    // The road as one shape: a fill and an outline that grow from the edge it starts on, the
    // outline a brass bar like the choice marks', its outer edge where theirs is.
    const roadShape = $derived(road && roadOutline(view, road, MARK_INSET + BAR_WIDTH / 2))

    // The tap area for a space: its cell on the board and up to the top of what stands on it, the
    // outline round the cell and the cell raised to that height.
    function tapArea(coords: OffsetCoordinates): string {
        const stack = shownStacks.find((candidate) => sameSpace(candidate.coords, coords))
        const height = stack ? stackHeight(view, size, stack, options.square) : 0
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
            case 'along':
                return `drop one on each space up to ${name}`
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
        {@attach takCallout.attach}
        {@attach layTable(() => ({ frame, size, flat: session.flatBoard }))}
        class="tak-board"
        viewBox="{frame.x} {frame.y} {frame.width} {frame.height}"
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="Tak board"
        onpointerover={onPointerOver}
        onpointerleave={() => (pointedAt = undefined)}
    >
        <defs>
            <linearGradient id="tak-lettering-cream" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fdf3da"></stop>
                <stop offset="1" stop-color="#ecd5a4"></stop>
            </linearGradient>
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
                {@const glyph = labelGlyph(label.text)}
                <path
                    d={glyph.d}
                    transform={labelTransform(
                        glyph,
                        label.at.x,
                        label.at.y,
                        labelFont * label.scale
                    )}
                    class="coordinate-label"
                ></path>
            {/each}
        {/if}

        {#if session.lastMove}
            {@const move = session.lastMove}
            <g class="last-move">
                {#if view.points}
                    {#if move.from}
                        {@const ramp = rampOf(move.from, move)}
                        <linearGradient
                            id={rampId}
                            gradientUnits="userSpaceOnUse"
                            x1={ramp.start.x}
                            y1={ramp.start.y}
                            x2={ramp.end.x}
                            y2={ramp.end.y}
                        >
                            {#each ramp.stops as { offset, shade }, index (index)}
                                <stop {offset} class="ramp-stop" stop-opacity={shade}></stop>
                            {/each}
                        </linearGradient>
                    {/if}
                    <path
                        d={stripOutline(move)}
                        style:fill={move.from ? `url(#${rampId})` : undefined}
                        fill-opacity={move.from ? undefined : FULL_SHADE}
                        class="strip"
                    ></path>
                {:else}
                    {#each spaceFaces(move) as { d, opacity }, index (index)}
                        <path {d} fill-opacity={opacity}></path>
                    {/each}
                {/if}
            </g>
        {/if}

        <!-- The winning road, traced round its spaces once the game is won by one. -->
        {#if roadShape && view.perspective}
            <!-- In perspective, laid out on the board's plane as filled strips, each corner
                 projected, so the road narrows with the distance as the spaces do. -->
            {@const { sides, middle, width } = roadShape}
            {@const project = (point: Point) => view.project(point)}
            <g class="road road-strips">
                <path
                    d={stripOf(middle, 1, width, project)}
                    class="fill"
                    {@attach animator.roadFill((t) => stripOf(middle, t, width, project))}
                ></path>
                {#each ROAD_RELIEF as layer (layer.kind)}
                    <g transform="translate({layer.dx} {layer.dy * view.tilt})">
                        {#each sides as side, index (index)}
                            <path
                                d={stripOf(side, 1, BAR_WIDTH, project)}
                                class="fitting-{layer.kind}"
                                {@attach animator.roadFill((t) =>
                                    stripOf(side, t, BAR_WIDTH, project)
                                )}
                            ></path>
                        {/each}
                    </g>
                {/each}
            </g>
        {:else if roadShape}
            {@const { sides, middle, width } = roadShape}
            {@const plane = `matrix(1 0 0 ${-view.tilt} 0 0)`}
            <g class="road">
                <!-- Stroked on the board's plane, so it narrows with the tilt as the spaces do. -->
                <g transform={plane}>
                    <path
                        d={middle.d}
                        class="fill"
                        stroke-width={width}
                        {@attach animator.roadSide(middle.length)}
                    ></path>
                </g>
                <!-- A brass bar in relief, as the choice marks' fittings are. -->
                {#each ROAD_RELIEF as layer (layer.kind)}
                    <g transform="translate({layer.dx} {layer.dy * view.tilt}) {plane}">
                        {#each sides as side, index (index)}
                            <path
                                d={side.d}
                                class="fitting-{layer.kind}"
                                stroke-width={BAR_WIDTH}
                                {@attach animator.roadSide(side.length)}
                            ></path>
                        {/each}
                    </g>
                {/each}
            </g>
        {/if}

        <!-- Choice marks on the board round each space you may tap, hidden by what stands in front
             as the board is. -->
        <g class="marks">
            {#each session.taps as tap (`${tap.kind}-${spaceKey(size, tap.coords)}`)}
                {@const c = view.center(tap.coords)}
                <g class="mark mark-{tap.kind}" {@attach animator.mark()}>
                    <g transform="translate({c.x} {c.y}) scale(1 {view.tilt})">
                        {#each cornerShape as piece, index (index)}
                            {@render fitting(piece)}
                        {/each}
                    </g>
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
                            transform="translate({piece.x + view.shadowShift(piece.z).x} {piece.y +
                                view.height(piece.z) +
                                view.shadowShift(piece.z).y}) scale({PIECE_SCALE *
                                (piece.scale ?? 1)})"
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
             sides and shaded on the near and right, its face flat. -->
        {#snippet fitting(fill: string)}
            <path d={fill} class="fitting-cast" transform="translate(1.8 2.8)"></path>
            <path d={fill} class="fitting-shade" transform="translate(0.9 1.3)"></path>
            <path d={fill} class="fitting-light" transform="translate(-0.9 -1.3)"></path>
            <path d={fill} class="fitting"></path>
        {/snippet}

        {#snippet stone(piece: PlacedPiece)}
            {@const look = lookFor(piece)}
            {@const under = castOn(piece)}
            <g transform="scale({PIECE_SCALE * (piece.scale ?? 1)})">
                {#if under !== undefined}
                    {@const cast = shadowFor(piece)}
                    <g transform="translate(0 {view.height(faceDrop)})">
                        <clipPath id="tak-face-{piece.id}">
                            <path
                                d={faceOutline(
                                    stoneShape(size, under, options),
                                    stoneTurn(under, options),
                                    view.tilt
                                )}
                            ></path>
                        </clipPath>
                        <!-- On a group: a use's x and y move its own clip. -->
                        <g clip-path="url(#tak-face-{piece.id})" opacity={FACE_SHADOW}>
                            <use
                                href="#{shadowId(cast)}"
                                x={cast.x}
                                y={cast.y}
                                width={cast.width}
                                height={cast.height}
                            ></use>
                        </g>
                    </g>
                {/if}
                <use
                    href="#{lookId(look)}"
                    x={look.x}
                    y={look.y}
                    width={look.width}
                    height={look.height}
                ></use>
                <!-- Small beside its stack, a stone's own rim blurs away: one drawn round it keeps
                     stones of a colour apart, the same round each so each band shows as thick. -->
                <!-- Seen straight down, walnut on walnut barely parts at the stones' soft rims: a
                     soft shade where the two meet, along the near edge, does. -->
                {#if creased.has(piece.id)}
                    {@const band = nearBand(
                        stoneShape(size, piece.id, options),
                        stoneTurn(piece.id, options),
                        CREASE_DEPTH
                    )}
                    <linearGradient
                        id="tak-crease-{piece.id}"
                        gradientUnits="userSpaceOnUse"
                        x1="0"
                        y1={band.edge}
                        x2="0"
                        y2={band.edge + CREASE_DEPTH}
                    >
                        <stop offset="0" stop-color="#0d0603" stop-opacity="0.55"></stop>
                        <stop offset="1" stop-color="#0d0603" stop-opacity="0"></stop>
                    </linearGradient>
                    <path d={band.d} fill="url(#tak-crease-{piece.id})"></path>
                {/if}
                {#if piece.mini}
                    <path
                        d={faceOutline(
                            stoneShape(size, piece.id, options),
                            stoneTurn(piece.id, options),
                            1
                        )}
                        class="mini-rim"
                    ></path>
                {/if}
            </g>
        {/snippet}

        <!-- Straight down, a piece's top shows round its foot: the count stands there, on a wall
             in the corner of the stone under it that its diagonal leaves clear. -->
        {#snippet count(piece: PlacedPiece, value: number)}
            {@const at = countAt(piece)}
            {@const light = pieceColor(size, at.under ?? piece.id) === Color.Black}
            {#each numberGlyphs(value, at.x, at.y, at.size) as digit, index (index)}
                <path
                    d={digit.d}
                    transform={digit.transform}
                    class={['stack-count', light && 'light']}
                ></path>
            {/each}
        {/snippet}

        {#each items as item (item.key)}
            {#if 'dot' in item && item.dot.kind === 'shadow' && handShadow}
                {@const shade = handShadow}
                {@const cast = shadowFor(shade.piece)}
                {@const shift = view.shadowShift(HAND_HOVER)}
                {@const under = shade.under}
                <g transform="translate({shade.x} {shade.y})" class="hand-shadow">
                    {#if under}
                        <clipPath id="tak-hand-face">
                            <path
                                transform="scale({PIECE_SCALE * (under.scale ?? 1)})"
                                d={faceOutline(
                                    stoneShape(size, under.id, options),
                                    stoneTurn(under.id, options),
                                    view.tilt
                                )}
                            ></path>
                        </clipPath>
                    {/if}
                    <g clip-path={under ? 'url(#tak-hand-face)' : undefined}>
                        <g data-x={shade.x} data-y={shade.y} {@attach animator.handShade()}>
                            <use
                                href="#{shadowId(cast)}"
                                transform="translate({shift.x} {shift.y}) scale({PIECE_SCALE *
                                    (shade.piece.scale ?? 1)})"
                                x={cast.x}
                                y={cast.y}
                                width={cast.width}
                                height={cast.height}
                                opacity={under ? FACE_SHADOW : SHADOW_OPACITY}
                            ></use>
                        </g>
                    </g>
                </g>
            {:else if 'dot' in item}
                {@const dot = item.dot}
                <g class="mark mark-dot mark-{dot.kind}" {@attach animator.mark()}>
                    <g transform="translate({dot.x} {dot.y}) scale(1 {view.tilt})">
                        {@render fitting(landingShape)}
                    </g>
                </g>
            {:else}
                {@const { piece, faint } = item}
                <g transform="translate({piece.x} {piece.y})" class="piece" class:ghost={faint}>
                    {#if faint}
                        {@render stone(piece)}
                    {:else}
                        <g {@attach animator.piece(piece.id)}>
                            {@render stone(piece)}
                            {#if counts.has(piece.id) && !piece.held}
                                {@render count(piece, counts.get(piece.id) ?? 0)}
                            {/if}
                        </g>
                    {/if}
                </g>
            {/if}
        {/each}

        {#if calloutAt}
            <g transform="translate({calloutAt.x} {calloutAt.y})" class="tak-callout">
                <g {@attach takCallout.drawn}>
                    <!-- The soft dark glow round it, pre-rendered (scripts/render-lettering.mjs). -->
                    <image
                        href={TAK_GLOW.url}
                        x={TAK_GLOW.x}
                        y={TAK_GLOW.y}
                        width={TAK_GLOW.width}
                        height={TAK_GLOW.height}
                    ></image>
                    <path d={TAK_LETTERING} class="lettering"></path>
                </g>
            </g>
        {/if}

        <g class="targets">
            {#each hoverSpaces as coords (spaceKey(size, coords))}
                <path d={tapArea(coords)} class="hover-area" data-space={spaceKey(size, coords)}
                ></path>
            {/each}
            {#each clickable as coords (spaceKey(size, coords))}
                {#if isMarked(coords)}
                    <!-- Its square, labelled, lies over everything below. -->
                    <path
                        d={tapArea(coords)}
                        class="target"
                        data-space={spaceKey(size, coords)}
                        aria-hidden="true"
                        onclick={() => choose(coords)}
                    ></path>
                {:else}
                    <path
                        d={tapArea(coords)}
                        class="target"
                        data-space={spaceKey(size, coords)}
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
                    data-space={spaceKey(size, tap.coords)}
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

    .tak-callout {
        pointer-events: none;
    }

    .lettering {
        fill: url(#tak-lettering-cream);
        stroke: #8a2410;
        stroke-width: 2.6;
        stroke-linejoin: round;
        paint-order: stroke;
    }

    .stack-count {
        fill: #5b3b22;
        opacity: 0.75;
        pointer-events: none;
    }

    .stack-count.light {
        fill: #f3e6cf;
        opacity: 0.8;
    }

    .coordinate-label {
        fill: var(--tak-label);
        pointer-events: none;
    }

    .last-move {
        fill: var(--tak-last-move);
        pointer-events: none;
    }

    .last-move .strip {
        stroke: var(--tak-last-move-edge);
        stroke-width: 1.5;
        stroke-linejoin: round;
    }

    .last-move .ramp-stop {
        stop-color: var(--tak-last-move);
    }

    .road path {
        fill: none;
        stroke-linecap: square;
        stroke-linejoin: miter;
    }

    .road .fill {
        stroke: var(--tak-road);
        stroke-opacity: 0.75;
    }

    .road .fitting-cast {
        stroke: rgb(20 8 0 / 0.45);
    }

    .road .fitting-shade {
        stroke: #5a3608;
    }

    .road .fitting-light {
        stroke: #fff1bd;
    }

    .road .fitting-face {
        stroke: #e3b24c;
    }

    .road {
        pointer-events: none;
    }

    .road.road-strips path {
        stroke: none;
    }

    .road-strips .fill {
        fill: var(--tak-road);
        fill-opacity: 0.75;
    }

    .road-strips .fitting-cast {
        fill: rgb(20 8 0 / 0.45);
    }

    .road-strips .fitting-shade {
        fill: #5a3608;
    }

    .road-strips .fitting-light {
        fill: #fff1bd;
    }

    .road-strips .fitting-face {
        fill: #e3b24c;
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

    .mini-rim {
        fill: none;
        stroke: #120a05;
        stroke-width: 8;
        stroke-linejoin: round;
    }

    .hover-area {
        fill: transparent;
    }

    .target {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .target:focus-visible {
        stroke: var(--tak-select);
        stroke-width: 1.4;
    }
</style>
