<script lang="ts">
    import { neighbours, type Space, SpaceKind } from '@tabletop/card-territory'
    import type { Point } from '@tabletop/common'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import {
        kindOn,
        territoryOn,
        type TableBoard,
        type TablePyramid as PyramidPiece
    } from '../board/tableBoard.js'
    import { cardFootprint, planCentre, tableFacing } from '../board/geometry.js'
    import { onTable } from '../board/view.js'
    import { plasticColor, PYRAMID_BASE, PYRAMID_HEIGHT } from '../board/pyramid.js'
    import {
        asPyramidColor,
        cardBox,
        type PlacedPiece as PlacedOf,
        screenCentre,
        spaceKey
    } from '../board/placement.js'
    import { BoardAnimator } from '../animators/boardAnimator.svelte.js'
    import { coinRadius } from '../board/coins.js'
    import {
        type Box,
        coinsOnCard,
        type LyingCoin,
        lyingCoins,
        overlap
    } from '../board/lyingCoins.js'
    import { coinLook } from '../board/coinLook.svelte.js'
    import PowerCoin from './PowerCoin.svelte'
    import { coinEdgePath } from './PowerCoin.svelte'
    import { pieceMark } from '../board/marks.js'
    import { snapOf } from '../board/snap.js'
    import CardBack from './CardBack.svelte'
    import { piledCards } from '../board/pile.js'
    import CardDrawing from './CardDrawing.svelte'
    import { BACK_WIDTH, type InkPlace } from '../animators/effects/powerEffects.svelte.js'
    import { backLook } from '../board/cardBacks.js'
    import { cardRules } from '../board/cardRules.js'
    import Pyramid from './Pyramid.svelte'
    import FacingPicker from './FacingPicker.svelte'
    import SpaceLetter from './SpaceLetter.svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import { prefersReducedMotion } from 'svelte/motion'
    import type { Attachment } from 'svelte/attachments'
    import type { FitBox, FitMotion } from '../board/boardFit.js'
    import { visualClientRect } from '@tabletop/frontend-components'

    type PlacedPiece = PlacedOf<PyramidPiece>

    const session = getTableSession()
    const pieceSize = (pieceId: number) => session.pieceSizeOf(pieceId)
    const animator = new BoardAnimator(session)
    const view = $derived(session.view)
    const layout = $derived(session.layout)
    // While a move plays the board draws the state it leads to, its pieces sliding into place.
    const shown = $derived(animator.shown ?? session.gameState)
    const shownBoard = $derived(session.boardOf(shown))
    // Choices are marked only on the state at rest.
    const marking = $derived(animator.shown === undefined && !session.updatingVisibleState)

    // The coins stand among the pyramids, drawn far ones first, so a coin shows whole over the
    // foot of a pyramid behind it come right up to it, and a pyramid nearer covers it. The board
    // draws them apart from their cards, except those a move carries off or passes over while it
    // plays (animator.stirred), drawn with their card under the pyramids.
    const coinsLifted = (space: Space) => !animator.stirred.has(spaceKey(space))

    // The spaces holding cards under their top one, or the viewer's own card laid face down.
    const stacks = $derived(
        shownBoard.territories.flatMap((space) => {
            const cards = session.stackAt(shown, space)
            const own = cards.at(-1)?.face !== undefined
            // A stack a move changes is marked once the move is over.
            const settled =
                animator.shown === undefined ||
                session.stackAt(session.gameState, space).length === cards.length
            return settled && (cards.length > 1 || own) ? [{ space, count: cards.length }] : []
        })
    )
    // The cards lying under another, each turned a little (board/pile.ts), from the bottom up.
    const piled = $derived([
        ...piledCards(shownBoard.territories, (space) => session.stackAt(shown, space)).values()
    ])
    // Where the first card goes, the one open space of a bare table.
    const MIDDLE: Space = { x: 0, y: 0 }
    const bare = $derived(session.spacesInPlayOf(shown).length === 0)
    const spaces = $derived.by(() => {
        const inPlay = bare ? [MIDDLE] : session.spacesInPlayOf(shown)
        const known = new Set(inPlay.map(spaceKey))
        return [...inPlay, ...session.markedSpaces.filter((space) => !known.has(spaceKey(space)))]
    })
    const wastelands = $derived(
        bare ? spaces : spaces.filter((space) => kindOn(shownBoard, space) === SpaceKind.Wasteland)
    )
    const pieces = $derived(session.placedPieces(shown, { memory: session.layouts, learn: true }))
    // A pyramid hopping over others is drawn above them until it lands.
    const drawnPieces = $derived(
        animator.airborne.size === 0
            ? pieces
            : [
                  ...pieces.filter(({ pyramid }) => !animator.airborne.has(pyramid.id)),
                  ...pieces.filter(({ pyramid }) => animator.airborne.has(pyramid.id))
              ]
    )
    const cards = $derived(shownBoard.territories.toSorted((a, b) => a.y - b.y || a.x - b.x))

    // The pyramids and, apart from their cards, the coins, far ones first; then the pyramids in the
    // air.
    type Layer =
        | { key: string; depth: number; piece: (typeof drawnPieces)[number]; coin?: undefined }
        | { key: string; depth: number; coin: LyingCoin; piece?: undefined }
    const layers: Layer[] = $derived.by(() => {
        const placed: Layer[] = drawnPieces.map((piece) => ({
            key: `piece-${piece.pyramid.id}`,
            depth: animator.airborne.has(piece.pyramid.id) ? -Infinity : piece.depth,
            piece
        }))
        const coins = cards.filter(coinsLifted).flatMap((territory) =>
            lyingCoins(layout, view, territory).map((coin, index): Layer => ({
                key: `coin-${territory.cardId}-${index}`,
                depth: coin.depth,
                coin
            }))
        )
        return [...placed, ...coins].toSorted((a, b) =>
            a.depth === b.depth ? 0 : b.depth - a.depth
        )
    })

    // A choice mark goes under the coins, even round a pyramid nearer than they are, which still
    // covers them: the coins' shapes are cut out of a mark that crosses them, with a mask the
    // size of the mark (none where it crosses no coin).
    const ids = $props.id()
    const MARK_REACH = 4
    // The box round a pyramid's choice marks, relative to the pyramid, and the coins they cross;
    // nothing where they cross none.
    function markHoles(piece: PlacedPiece, points: string | undefined) {
        if (!points) return undefined
        const xs: number[] = []
        const ys: number[] = []
        for (const pair of points.split(' ')) {
            const [x, y] = pair.split(',').map(Number)
            xs.push(x ?? 0)
            ys.push(y ?? 0)
        }
        const box = {
            x: Math.min(...xs) - MARK_REACH,
            y: Math.min(...ys) - MARK_REACH,
            width: Math.max(...xs) - Math.min(...xs) + 2 * MARK_REACH,
            height: Math.max(...ys) - Math.min(...ys) + 2 * MARK_REACH
        }
        const left = piece.at.x + box.x
        const top = piece.at.y + box.y
        const shown = { left, top, right: left + box.width, bottom: top + box.height }
        const coins = layers.flatMap(({ key, coin }) =>
            coin && overlap(coin.box, shown) ? [{ key, coin }] : []
        )
        return coins.length > 0 ? { ...box, coins } : undefined
    }

    function centreOf(space: Space) {
        return screenCentre(layout, view, space)
    }

    // The board is fitted to its cards, to the wasteland its pyramids stand on, and to the
    // spaces and facing picker a choice in hand needs seen. Other wasteland only peeks in at the
    // edges, PEEK past the margin, so it does not shrink the board; the svg reaches past
    // them (`drawn`), so the rest shows where the view has room. The peek is about fifteen pixels on a
    // phone; with a mouse it is wider, as a scrollbar beside the board may lie over a thin one
    // and take the pointer.
    const MARGIN = 10
    const mouse = new MediaQuery('(pointer: fine)')
    // The room the view menu's button in the board's top right takes, on screen, with a gap round it
    // that a stack's count, standing past its card's corner, fits in; and half a pyramid's width.
    const CONTROLS = { width: 52, height: 54 }
    // The room the zoom takes in its bottom right.
    const ZOOM = { width: 116, height: 42 }
    const PYRAMID_HALF = 26
    const PEEK = $derived(mouse.current ? 45 : 30)
    // How far the facing picker's buttons reach from its centre, in the board's units, and the
    // smallest a button is drawn on screen: where the board is drawn small, as on a phone, the
    // picker grows to keep its buttons big enough to tap.
    const PICKER_BUTTON = 25
    const SMALLEST_PICKER_BUTTON = 28
    const pickerReach = $derived(layout.pitch * 0.36)
    let unitsPerPx = $state(1)
    function measureUnit(svg: SVGSVGElement) {
        let frame = requestAnimationFrame(function measure() {
            const shown = visualClientRect(svg).width
            const drawn = svg.viewBox.baseVal.width
            if (shown > 0 && drawn > 0) {
                const next = drawn / shown
                if (Math.abs(next - unitsPerPx) > unitsPerPx * 0.005) unitsPerPx = next
            }
            frame = requestAnimationFrame(measure)
        })
        return () => cancelAnimationFrame(frame)
    }
    function growthAt(unitsPerPixel: number): number {
        return Math.max(1, (SMALLEST_PICKER_BUTTON * unitsPerPixel) / (2 * PICKER_BUTTON))
    }
    const pickerGrowth = $derived(growthAt(unitsPerPx))
    // A pyramid turned where it stands has the picker round it; one still to arrive, round its space.
    function pickerCentre(facing: { pieceId?: number; space: Space }) {
        const standing = pieces.find(
            ({ pyramid }) =>
                pyramid.id === facing.pieceId && spaceKey(pyramid) === spaceKey(facing.space)
        )
        return standing?.at ?? centreOf(facing.space)
    }
    function boxOf(space: Space): Box {
        const centre = planCentre(layout, space)
        const { across, deep } = cardFootprint(layout, space)
        return {
            left: centre.x - across / 2,
            right: centre.x + across / 2,
            top: onTable(view, centre.x, centre.y + deep / 2).y,
            bottom: onTable(view, centre.x, centre.y - deep / 2).y
        }
    }
    // The size of the view the board is fitted into.
    let viewSize: { width: number; height: number } | undefined = $state()
    function watchView(svg: SVGSVGElement) {
        const surface = svg.closest('.scaling-surface')
        if (!surface) return
        const observer = new ResizeObserver(([entry]) => {
            if (entry)
                viewSize = { width: entry.contentRect.width, height: entry.contentRect.height }
        })
        observer.observe(surface)
        return () => observer.disconnect()
    }

    const bounds = $derived.by(() => {
        const occupied = new Set(pieces.map(({ pyramid }) => spaceKey(pyramid)))
        const needed = new Set(marking ? session.markedSpaces.map((space) => spaceKey(space)) : [])
        // A bare table is seen as it will be with the first card down, which lands on its outline.
        const around = bare ? [MIDDLE, ...neighbours(MIDDLE)] : spaces
        const held = bare
            ? [MIDDLE]
            : spaces.filter(
                  (space) =>
                      kindOn(shownBoard, space) !== SpaceKind.Wasteland ||
                      occupied.has(spaceKey(space)) ||
                      needed.has(spaceKey(space))
              )
        const core = (held.length > 0 ? held : spaces).map(boxOf)
        const picking = marking ? session.facingFor : undefined
        let fitted = enclosing(core)
        if (picking) {
            for (let pass = 0; pass < 2; pass++) {
                const box = pickerBox(picking, growthAt(1 / fitScale(fitted)))
                fitted = enclosing([...core, box])
            }
        }
        const reach = { ...fitted }
        for (const space of around) {
            const box = boxOf(space)
            reach.left = Math.min(reach.left, Math.max(box.left, fitted.left - PEEK))
            reach.right = Math.max(reach.right, Math.min(box.right, fitted.right + PEEK))
            reach.top = Math.min(reach.top, Math.max(box.top, fitted.top - PEEK))
            reach.bottom = Math.max(reach.bottom, Math.min(box.bottom, fitted.bottom + PEEK))
        }
        // Room above for the pyramids standing tallest on the far cards.
        for (const piece of pieces) {
            const height = PYRAMID_HEIGHT[pieceSize(piece.pyramid.id)] * layout.pieceScale
            reach.top = Math.min(reach.top, piece.at.y - height * view.rise - 8)
        }
        // The view lays the board out from its top, so the height left over where the width limits
        // the fit lies below, for the hand's cards to rise into, and the wasteland above only
        // peeks in; but for what brings a card out from under the view menu's button, and the
        // title's flavours into view over the top row.
        const width = reach.right - reach.left + 2 * MARGIN
        const height = reach.bottom - reach.top + 2 * MARGIN
        if (viewSize && viewSize.width > 0 && viewSize.height > 0) {
            const scale = Math.min(viewSize.width / width, viewSize.height / height)
            const spare = viewSize.height / scale - height - 1
            const inset = (viewSize.width / scale - width) / 2
            const under = [
                ...core,
                ...pieces.map((piece) => ({
                    right: piece.at.x + PYRAMID_HALF * layout.pieceScale,
                    top:
                        piece.at.y -
                        PYRAMID_HEIGHT[pieceSize(piece.pyramid.id)] * layout.pieceScale * view.rise
                }))
            ].filter((box) => reach.right + MARGIN + inset - box.right < CONTROLS.width / scale)
            const covered = Math.max(
                0,
                session.headroom - (fitted.top - reach.top + MARGIN),
                ...under.map((box) => CONTROLS.height / scale - (box.top - reach.top + MARGIN))
            )
            // Where the height left over is not enough, the wasteland peeking in below gives way
            // too, the board drawn no smaller for it, as far as brings no card under the zoom.
            const overZoom = core.filter(
                (box) => reach.right + MARGIN + inset - box.right < ZOOM.width / scale
            )
            const lent = Math.max(
                0,
                Math.min(
                    covered - Math.max(0, spare),
                    (reach.bottom - fitted.bottom) * 0.7,
                    ...overZoom.map(
                        (box) => reach.bottom + MARGIN - box.bottom - ZOOM.height / scale
                    )
                )
            )
            reach.top -= Math.max(0, Math.min(spare, covered)) + lent
            reach.bottom -= lent
        }
        return {
            x: reach.left - MARGIN,
            y: reach.top - MARGIN,
            width: reach.right - reach.left + 2 * MARGIN,
            height: reach.bottom - reach.top + 2 * MARGIN
        }
    })
    // What the svg draws, reaching past what the board is fitted to: every space's outline, and
    // SPILL beyond for what a move throws about.
    const SPILL = 80
    const drawn = $derived.by((): FitBox => {
        const fitted: Box = {
            left: bounds.x,
            right: bounds.x + bounds.width,
            top: bounds.y,
            bottom: bounds.y + bounds.height
        }
        const { left, right, top, bottom } = enclosing([fitted, ...spaces.map(boxOf)])
        return {
            x: left - SPILL,
            y: top - SPILL,
            width: right - left + 2 * SPILL,
            height: bottom - top + 2 * SPILL
        }
    })

    // The board eases to a new fit rather than jumping to it: with a move, on the move's own
    // timeline (BoardAnimator), quickly as History steps or Undo takes it back; over a moment
    // when a choice marks spaces further out; and at once when the view is resized, the board's
    // look changes or the table is shown as it is, unmoved (board/boardFit).
    const boardFit = animator.fit
    let seen: { state: object; layout: object; view: object; size: object | undefined } | undefined
    function motionFor(now: {
        state: object
        layout: object
        view: object
        size: object | undefined
    }): FitMotion {
        const last = seen
        seen = now
        if (!last || prefersReducedMotion.current) return 'snap'
        if (now.layout !== last.layout || now.view !== last.view || now.size !== last.size) {
            return 'snap'
        }
        if (now.state !== last.state) return boardFit.expects(now.state) ? 'timeline' : 'snap'
        return 'settle'
    }
    const fitTo =
        (
            box: FitBox,
            drawn: FitBox,
            now: { state: object; layout: object; view: object; size: object | undefined }
        ): Attachment<SVGSVGElement> =>
        () => {
            boardFit.show(box, drawn, motionFor(now))
        }

    function enclosing(boxes: Box[]): Box {
        return {
            left: Math.min(...boxes.map((box) => box.left)),
            right: Math.max(...boxes.map((box) => box.right)),
            top: Math.min(...boxes.map((box) => box.top)),
            bottom: Math.max(...boxes.map((box) => box.bottom))
        }
    }

    // The scale the view would rest the board at, fitted round the box.
    function fitScale(box: Box): number {
        if (!viewSize || viewSize.width <= 0 || viewSize.height <= 0) return 1
        return Math.min(
            viewSize.width / (box.right - box.left + 2 * (MARGIN + PEEK)),
            viewSize.height / (box.bottom - box.top + 2 * (MARGIN + PEEK))
        )
    }

    // The mark on a stack as large on screen however far the board is drawn back.
    const stackMarkSize = $derived(
        viewSize && viewSize.width > 0 && viewSize.height > 0
            ? Math.max(
                  1,
                  0.76 / Math.min(viewSize.width / bounds.width, viewSize.height / bounds.height)
              )
            : 1
    )

    // Everything the facing picker draws: its halo, arrows and tick.
    function pickerBox(facing: { pieceId?: number; space: Space }, growth: number): Box {
        const centre = pickerCentre(facing)
        const reach = pickerReach * growth
        const button = PICKER_BUTTON * growth
        const across = Math.max(reach * 1.45, reach + button)
        const deep = Math.max(
            reach * 1.45 * view.tilt,
            reach * view.tilt + button,
            reach * 1.05 * view.tilt + button
        )
        return {
            left: centre.x - across,
            right: centre.x + across,
            top: centre.y - deep,
            bottom: centre.y + deep
        }
    }

    function isTargetSpace(space: Space): boolean {
        return marking && session.spaceTargets.has(spaceKey(space))
    }

    // A mark on the table round a pyramid's footprint, as Homeworlds draws them: a rounded
    // triangle round a lying pyramid, a rounded square round a standing one.
    const MARK_MARGIN = 6
    // A chosen pyramid that may also be tapped as a target keeps its chosen mark and gains a
    // target mark outside it, this much further out.
    const OUTER_MARK = 6
    function markPoints(piece: PlacedPiece, margin = MARK_MARGIN): string | undefined {
        return pieceMark(pieceSize(piece.pyramid.id), piece.pose, layout.pieceScale, margin)
            ?.map((point) => {
                const seen = onTable(view, point.x, point.y)
                return `${seen.x},${seen.y}`
            })
            .join(' ')
    }

    // ---- The turns since yours, marked in each colour ----
    // Drawn on the state at rest, under the choices.
    const recentShown = $derived(animator.shown === undefined && !session.updatingVisibleState)
    const recent = $derived(session.lastTurns)
    // A recent mark lies round a pyramid's foot where a choice mark would, and a choice mark on a
    // marked pyramid moves out past it, CHOICE_GAP beyond its outermost ring.
    const RECENT_MARGIN = 6
    const CHOICE_GAP = 6
    // A recent mark on a space lies just inside the card's edge; a choice mark, just outside it.
    const RECENT_INSET = 3
    // Deep on a card, light on the cloth; yellow always bright, edged in black on a card.
    function recentColor(factionId: number, space: Space): string {
        const color = asPyramidColor(session.gameState.faction(factionId).color)
        const onCard = territoryOn(session.boardOf(session.gameState), space) !== undefined
        return `var(--ct-recent-${color}${onCard && color !== 'yellow' ? '-deep' : ''})`
    }
    // Yellow on a card is edged in black rather than white: most of the deck's art is pale or
    // yellow, where a white edge and a bright line vanish, and only the dark edge parts the
    // line from the art.
    function recentEdge(factionId: number, space: Space): string | undefined {
        const color = asPyramidColor(session.gameState.faction(factionId).color)
        const onCard = territoryOn(session.boardOf(session.gameState), space) !== undefined
        return color === 'yellow' && onCard ? 'rgb(0 0 0 / 0.75)' : undefined
    }
    // A pyramid its own colour grew or shrank has a second, dashed ring for the size it was:
    // inside the solid one when it grew, outside when it shrank. One another colour resized has
    // the usual ring.
    const RESIZED_MARGIN = 11
    type Ring = { points: string; old: boolean; bare?: boolean }
    const recentPads = $derived(
        recent.pieces.flatMap((mark) => {
            const piece = pieces.find(({ pyramid }) => pyramid.id === mark.pieceId)
            const near = piece && markPoints(piece, RECENT_MARGIN)
            if (!piece || !near) return []
            let rings: Ring[] = [{ points: near, old: false }]
            const far = markPoints(piece, RESIZED_MARGIN)
            if (mark.resized && far && session.pieceFactionOf(mark.pieceId) === mark.factionId) {
                rings =
                    mark.resized === 'grown'
                        ? [
                              { points: far, old: false },
                              { points: near, old: true, bare: true }
                          ]
                        : [
                              { points: far, old: true, bare: true },
                              { points: near, old: false }
                          ]
            }
            return [{ ...mark, at: piece.at, space: piece.pyramid, rings }]
        })
    )
    // How far out a pyramid's choice mark goes: past its recent rings, if it has any shown.
    const choiceMargins = $derived(
        new Map(
            recentShown
                ? recentPads.map((pad) => [
                      pad.pieceId,
                      (pad.rings.length > 1 ? RESIZED_MARGIN : RECENT_MARGIN) + CHOICE_GAP
                  ])
                : []
        )
    )

    // Whether a point on screen lies inside a mark's outline, drawn round `at`.
    function inside(
        point: { x: number; y: number },
        at: { x: number; y: number },
        outline: string
    ) {
        const corners = outline.split(' ').map((pair) => {
            const [x, y] = pair.split(',').map(Number)
            return { x: (x ?? 0) + at.x, y: (y ?? 0) + at.y }
        })
        let crossings = 0
        corners.forEach((a, index) => {
            const b = corners[(index + 1) % corners.length] ?? a
            if (a.y > point.y !== b.y > point.y) {
                const x = a.x + ((point.y - a.y) / (b.y - a.y)) * (b.x - a.x)
                if (x > point.x) crossings += 1
            }
        })
        return crossings % 2 === 1
    }
    // Where pyramids left, unless one stands there now: the space's pyramids close up when one
    // leaves, and a mark round one that never moved would say it had.
    const recentGhosts = $derived.by(() => {
        const placedOn = new Map<TableBoard, PlacedPiece[]>()
        return recent.ghosts.flatMap((ghost) => {
            let placed = placedOn.get(ghost.board)
            if (!placed) {
                placed = session.placedOn(ghost.board, session.gameState, {
                    memory: session.layouts,
                    learn: false
                })
                placedOn.set(ghost.board, placed)
            }
            const piece = placed.find(({ pyramid }) => pyramid.id === ghost.pyramid.id)
            const points = piece && markPoints(piece, RECENT_MARGIN)
            if (!piece || !points) return []
            if (pieces.some((other) => inside(other.at, piece.at, points))) return []
            const key = `${ghost.pyramid.id}@${spaceKey(ghost.pyramid)}/${ghost.age}`
            const snap = ghost.removed
                ? snapOf(view, pieceSize(ghost.pyramid.id), piece.pose)
                : undefined
            const clip = `ct-snap-${key.replace(/[^a-z0-9]/gi, '-')}`
            return [
                {
                    ...ghost,
                    key,
                    at: piece.at,
                    points,
                    color: piece.color,
                    pose: piece.pose,
                    snap,
                    clip
                }
            ]
        })
    })

    function baseRing(pyramid: PyramidPiece) {
        const reach = PYRAMID_BASE[pieceSize(pyramid.id)] * 0.95 * layout.pieceScale
        return { rx: reach, ry: reach * view.tilt }
    }
</script>

<!-- A card's shadow, falling down the screen to the right whichever way the card lies. -->
{#snippet cardShadow(box: ReturnType<typeof cardBox>)}
    <rect
        class="card-shadow"
        transform="translate(4 {6 * view.tilt}) scale(1 {view.tilt}) rotate({box.turn})"
        x={-box.width / 2}
        y={-box.height / 2}
        width={box.width}
        height={box.height}
        rx="10"
    ></rect>
{/snippet}

<!-- A tap here on nothing choosable is caught by the table round the board, which lets go. -->
<!-- A flavour's own shapes, under its card backs or over them, each drawn by the effect alone. -->
{#snippet inks(place: InkPlace)}
    {#each animator.effects.inks.filter((each) => each.place === place) as { ink, index } (index)}
        {@const shade = typeof ink.fill === 'object' ? ink.fill : undefined}
        {#if shade?.round}
            <radialGradient
                id="{ids}-ink-{index}"
                fx={shade.round.x}
                fy={shade.round.y}
                cx={(shade.round.x + 0.5) / 2}
                cy={(shade.round.y + 0.5) / 2}
                r={shade.round.r ?? 0.62}
            >
                {#each shade.stops as [at, color] (at)}
                    <stop offset={at} stop-color={color}></stop>
                {/each}
            </radialGradient>
        {:else if shade}
            {@const angle = ((shade.angle ?? 90) * Math.PI) / 180}
            <linearGradient
                id="{ids}-ink-{index}"
                x1={0.5 - Math.cos(angle) / 2}
                y1={0.5 - Math.sin(angle) / 2}
                x2={0.5 + Math.cos(angle) / 2}
                y2={0.5 + Math.sin(angle) / 2}
            >
                {#each shade.stops as [at, color] (at)}
                    <stop offset={at} stop-color={color}></stop>
                {/each}
            </linearGradient>
        {/if}
        <path
            class="fx-ink"
            fill={shade
                ? `url(#${ids}-ink-${index})`
                : typeof ink.fill === 'string'
                  ? ink.fill
                  : 'none'}
            stroke={ink.stroke ?? 'none'}
            stroke-width={ink.width ?? 1}
            stroke-linejoin="round"
            stroke-linecap="round"
            {@attach animator.effects.ink(index)}
        ></path>
    {/each}
{/snippet}

<div class="tap-off" {@attach animator.attach}>
    <svg
        class="board"
        {@attach watchView}
        {@attach boardFit.attach}
        {@attach fitTo(bounds, drawn, { state: shown, layout, view, size: viewSize })}
        {@attach marking && session.facingFor ? measureUnit : undefined}
    >
        <!-- Wasteland: the empty spaces beside a territory, faintly marked on the cloth. -->
        {#each wastelands as space (spaceKey(space))}
            {@const centre = centreOf(space)}
            {@const box = cardBox(layout, space)}
            <g transform="translate({centre.x} {centre.y}) scale(1 {view.tilt}) rotate({box.turn})">
                <rect
                    class="wasteland"
                    x={-box.width / 2}
                    y={-box.height / 2}
                    width={box.width}
                    height={box.height}
                    rx="8"
                ></rect>
            </g>
        {/each}

        <!-- The cards under a space's top one, showing round its edges. -->
        {#each piled as { cardId, lean, space } (cardId)}
            {@const centre = centreOf(space)}
            {@const box = cardBox(layout, space)}
            {@const turn = box.turn + lean}
            <g transform="translate({centre.x} {centre.y})">
                <g {@attach animator.piledCard(cardId)}>
                    {@render cardShadow({ ...box, turn })}
                    <g transform="scale(1 {view.tilt}) rotate({turn})">
                        <CardDrawing
                            {cardId}
                            width={box.width}
                            height={box.height}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            coins={coinsOnCard(layout, view, { cardId, ...space })}
                            table={{ turn, tilt: view.tilt }}
                        />
                    </g>
                </g>
            </g>
        {/each}

        {#each cards as territory (territory.cardId)}
            {@const centre = centreOf(territory)}
            {@const box = cardBox(layout, territory)}
            <g transform="translate({centre.x} {centre.y})">
                <g {@attach animator.card(territory.cardId)}>
                    {@render cardShadow(box)}
                    <g transform="scale(1 {view.tilt}) rotate({box.turn})">
                        <CardDrawing
                            cardId={territory.cardId}
                            width={box.width}
                            height={box.height}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            coins={coinsOnCard(layout, view, territory)}
                            table={{ turn: box.turn, tilt: view.tilt }}
                            drawCoins={!coinsLifted(territory)}
                        />
                    </g>
                </g>
            </g>
        {/each}

        {#each animator.leavingCards as leaving (leaving.territory.cardId)}
            {@const box = cardBox(layout, leaving.territory)}
            <g transform="translate({leaving.at.x} {leaving.at.y})">
                <g {@attach animator.leavingCard(leaving.territory.cardId)}>
                    {@render cardShadow(box)}
                    <g transform="scale(1 {view.tilt}) rotate({box.turn})">
                        <CardDrawing
                            cardId={leaving.territory.cardId}
                            width={box.width}
                            height={box.height}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            coins={coinsOnCard(layout, view, leaving.territory)}
                            table={{ turn: box.turn, tilt: view.tilt }}
                        />
                    </g>
                </g>
            </g>
        {/each}

        <!-- What a power's flavour lays on a card, for the new one to cover. -->
        {#if animator.effects.drawn}
            <g class="fx">{@render inks('beneath')}</g>
        {/if}

        {#each animator.arrivingCards as arriving (arriving.territory.cardId)}
            {@const box = cardBox(layout, arriving.territory)}
            <g transform="translate({arriving.at.x} {arriving.at.y})">
                <g {@attach animator.arrivingCard(arriving.territory.cardId)}>
                    {@render cardShadow(box)}
                    <g transform="scale(1 {view.tilt}) rotate({box.turn})">
                        <CardDrawing
                            cardId={arriving.territory.cardId}
                            width={box.width}
                            height={box.height}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            coins={coinsOnCard(layout, view, arriving.territory)}
                            table={{ turn: box.turn, tilt: view.tilt }}
                        />
                    </g>
                </g>
            </g>
        {/each}

        <!-- The turns since yours: territories laid or changed, and spaces emptied. -->
        {#if recentShown}
            {#each recent.emptied as mark (spaceKey(mark))}
                {@const centre = centreOf(mark)}
                {@const box = cardBox(layout, mark)}
                <g
                    class="recent"
                    style:--recent={recentColor(mark.factionId, mark)}
                    style:--recent-edge={recentEdge(mark.factionId, mark)}
                    transform="translate({centre.x} {centre.y}) scale(1 {view.tilt}) rotate({box.turn})"
                >
                    <rect
                        class="recent-band old card"
                        x={-box.width / 2 + RECENT_INSET}
                        y={-box.height / 2 + RECENT_INSET}
                        width={box.width - 2 * RECENT_INSET}
                        height={box.height - 2 * RECENT_INSET}
                        rx="7"
                    ></rect>
                    <rect
                        class="recent-line old card"
                        x={-box.width / 2 + RECENT_INSET}
                        y={-box.height / 2 + RECENT_INSET}
                        width={box.width - 2 * RECENT_INSET}
                        height={box.height - 2 * RECENT_INSET}
                        rx="7"
                    ></rect>
                </g>
            {/each}
            {#each recent.laid as mark (spaceKey(mark))}
                {@const centre = centreOf(mark)}
                {@const box = cardBox(layout, mark)}
                <g
                    class="recent"
                    style:--recent={recentColor(mark.factionId, mark)}
                    style:--recent-edge={recentEdge(mark.factionId, mark)}
                    transform="translate({centre.x} {centre.y}) scale(1 {view.tilt}) rotate({box.turn})"
                >
                    <rect
                        class="recent-band card"
                        x={-box.width / 2 + RECENT_INSET}
                        y={-box.height / 2 + RECENT_INSET}
                        width={box.width - 2 * RECENT_INSET}
                        height={box.height - 2 * RECENT_INSET}
                        rx="7"
                    ></rect>
                    <rect
                        class="recent-line card"
                        x={-box.width / 2 + RECENT_INSET}
                        y={-box.height / 2 + RECENT_INSET}
                        width={box.width - 2 * RECENT_INSET}
                        height={box.height - 2 * RECENT_INSET}
                        rx="7"
                    ></rect>
                </g>
            {/each}
            <!-- Pyramids that arrived or changed, and where pyramids left, on the cloth under them. -->
            {#each recentGhosts as ghost (ghost.key)}
                <g
                    class="recent"
                    class:removed={ghost.removed}
                    style:--recent={recentColor(ghost.factionId, ghost.pyramid)}
                    style:--recent-edge={recentEdge(ghost.factionId, ghost.pyramid)}
                    transform="translate({ghost.at.x} {ghost.at.y})"
                    data-piece={ghost.pyramid.id}
                >
                    <polygon class="recent-band old" points={ghost.points}></polygon>
                    <polygon class="recent-line old" points={ghost.points}></polygon>
                    <!-- A pyramid taken off the board stays as a faded copy of itself, to show
                         whose it was and how big; one moved away is on the board elsewhere. -->
                    {#if ghost.snap}
                        <!-- Snapped in two across its length, the tip end knocked askew. -->
                        <g class="removed-piece" transform="scale({layout.pieceScale})">
                            <defs>
                                <clipPath id="{ghost.clip}-base" clipPathUnits="userSpaceOnUse">
                                    <polygon points={ghost.snap.base}></polygon>
                                </clipPath>
                                <clipPath id="{ghost.clip}-tip" clipPathUnits="userSpaceOnUse">
                                    <polygon points={ghost.snap.tip}></polygon>
                                </clipPath>
                            </defs>
                            <g clip-path="url(#{ghost.clip}-base)">
                                <Pyramid
                                    color={ghost.color}
                                    size={pieceSize(ghost.pyramid.id)}
                                    pose={ghost.pose}
                                    {view}
                                    bitmap
                                />
                            </g>
                            <g
                                transform={ghost.snap.tipTransform}
                                clip-path="url(#{ghost.clip}-tip)"
                            >
                                <Pyramid
                                    color={ghost.color}
                                    size={pieceSize(ghost.pyramid.id)}
                                    pose={ghost.pose}
                                    {view}
                                    bitmap
                                />
                            </g>
                        </g>
                    {/if}
                </g>
            {/each}
            {#each recentPads as pad (pad.pieceId)}
                <g
                    class="recent"
                    style:--recent={recentColor(pad.factionId, pad.space)}
                    style:--recent-edge={recentEdge(pad.factionId, pad.space)}
                    transform="translate({pad.at.x} {pad.at.y})"
                    data-piece={pad.pieceId}
                >
                    {#each pad.rings as ring, index (index)}
                        <polygon
                            class="recent-band"
                            class:old={ring.old}
                            class:bare={ring.bare}
                            points={ring.points}
                        ></polygon>
                        <polygon class="recent-line" class:old={ring.old} points={ring.points}
                        ></polygon>
                    {/each}
                </g>
            {/each}
        {/if}

        <!-- Every space in play takes taps; targets are marked. -->
        {#each spaces as space (spaceKey(space))}
            {@const centre = centreOf(space)}
            {@const box = cardBox(layout, space)}
            {@const target = isTargetSpace(space)}
            {@const chosen = marking && session.selectedSpace === spaceKey(space)}
            {@const winner =
                marking && !animator.celebrating
                    ? session.wonSpaces.get(spaceKey(space))
                    : undefined}
            <g transform="translate({centre.x} {centre.y}) scale(1 {view.tilt}) rotate({box.turn})">
                {#if target || chosen || winner}
                    <rect
                        class="space-mark-band"
                        x={-box.width / 2 - 3}
                        y={-box.height / 2 - 3}
                        width={box.width + 6}
                        height={box.height + 6}
                        rx="11"
                    ></rect>
                    <rect
                        class="space-mark"
                        class:chosen
                        class:won={winner !== undefined}
                        style:--won={winner && plasticColor(winner, 'lit')}
                        x={-box.width / 2 - 3}
                        y={-box.height / 2 - 3}
                        width={box.width + 6}
                        height={box.height + 6}
                        rx="11"
                    ></rect>
                {/if}
                <rect
                    class="space-hit"
                    role="button"
                    tabindex={target ? 0 : -1}
                    aria-disabled={!target}
                    aria-label="Space {space.x}, {space.y}"
                    x={-box.width / 2}
                    y={-box.height / 2}
                    width={box.width}
                    height={box.height}
                    onclick={() => session.tapSpace(space)}
                    onkeydown={(event) => {
                        if (event.key === 'Enter') session.tapSpace(space)
                    }}
                ></rect>
            </g>
        {/each}

        <!-- What a title draws of its own round cards, under the pyramids. -->
        {#if marking && !animator.celebrating && session.frames}
            <g class="fx">
                {#each session.frames as { ink, d, opacity, width }, index (index)}
                    <path
                        class="fx-ink"
                        {d}
                        {opacity}
                        fill={typeof ink.fill === 'string' ? ink.fill : 'none'}
                        stroke={ink.stroke ?? 'none'}
                        stroke-width={width ?? ink.width ?? 1}
                        stroke-linejoin="round"
                        stroke-linecap="round"
                    ></path>
                {/each}
            </g>
        {/if}

        <!-- A power's flavour on the table, under the pyramids: its rings, ripples and wash. -->
        {#if animator.effects.drawn}
            <g class="fx">
                {@render inks('under')}
            </g>
        {/if}

        {#each layers as layer (layer.key)}
            {#if layer.coin}
                {@const coin = layer.coin}
                <g
                    class="lifted-coin"
                    transform="translate({coin.centre.x} {coin.centre
                        .y}) scale(1 {view.tilt}) rotate({coin.turn})"
                >
                    <PowerCoin
                        kind={coin.kind}
                        x={coin.at.x}
                        y={coin.at.y}
                        r={coinRadius()}
                        thickness={coinLook.thickness}
                        table={{ turn: coin.turn, tilt: view.tilt }}
                    />
                </g>
            {:else}
                {@const piece = layer.piece}
                {@const ring = baseRing(piece.pyramid)}
                {@const target = marking && session.pieceTargets.has(piece.pyramid.id)}
                {@const chosen =
                    marking &&
                    (session.selectedPiece === piece.pyramid.id ||
                        session.markedMinion === piece.pyramid.id)}
                <g transform="translate({piece.at.x} {piece.at.y})">
                    {#if (target || chosen) && !animator.turning.has(piece.pyramid.id)}
                        {@const margin = choiceMargins.get(piece.pyramid.id) ?? MARK_MARGIN}
                        {@const mark = markPoints(piece, margin)}
                        {@const outer =
                            target && chosen ? markPoints(piece, margin + OUTER_MARK) : undefined}
                        {@const under = markHoles(piece, outer ?? mark)}
                        {@const maskId = `${ids}-mark-${piece.pyramid.id}`}
                        {#if under}
                            <mask
                                id={maskId}
                                maskUnits="userSpaceOnUse"
                                x={under.x}
                                y={under.y}
                                width={under.width}
                                height={under.height}
                            >
                                <rect
                                    x={under.x}
                                    y={under.y}
                                    width={under.width}
                                    height={under.height}
                                    fill="white"
                                ></rect>
                                {#each under.coins as { key, coin } (key)}
                                    <g
                                        transform="translate({coin.centre.x - piece.at.x} {coin
                                            .centre.y -
                                            piece.at
                                                .y}) scale(1 {view.tilt}) rotate({coin.turn}) translate({coin
                                            .at.x} {coin.at.y})"
                                    >
                                        {#if coinLook.thickness > 0}
                                            <path
                                                d={coinEdgePath(
                                                    coinRadius(),
                                                    (coinLook.thickness * coinRadius()) / view.tilt
                                                )}
                                                transform="rotate({-coin.turn})"
                                                stroke="black"
                                                stroke-width={coinRadius() * 0.09}
                                            ></path>
                                        {/if}
                                        <circle r={coinRadius() * 1.045}></circle>
                                    </g>
                                {/each}
                            </mask>
                        {/if}
                        <g mask={under ? `url(#${maskId})` : undefined}>
                            {#if outer}
                                <polygon class="piece-mark-band" points={outer}></polygon>
                                <polygon class="piece-mark" points={outer}></polygon>
                            {/if}
                            {#if mark}
                                <polygon class="piece-mark-band" points={mark}></polygon>
                                <polygon class="piece-mark" class:chosen points={mark}></polygon>
                            {/if}
                        </g>
                    {/if}
                    <!-- The drawing takes no taps: they fall to the pyramid's own hit area when it
                         is a choice, else to the card it stands on. -->
                    <g class="piece-art" {@attach animator.piece(piece.pyramid.id)}>
                        <g transform="scale({layout.pieceScale})">
                            <Pyramid
                                color={piece.color}
                                size={pieceSize(piece.pyramid.id)}
                                pose={animator.turning.get(piece.pyramid.id) ?? piece.pose}
                                {view}
                                bitmap={!animator.exchanging.has(piece.pyramid.id)}
                            />
                        </g>
                    </g>
                    <ellipse
                        class="piece-hit"
                        role="button"
                        tabindex={target ? 0 : -1}
                        aria-disabled={!target}
                        aria-label="Pyramid {piece.pyramid.id}"
                        cy={-PYRAMID_HEIGHT[pieceSize(piece.pyramid.id)] *
                            layout.pieceScale *
                            view.rise *
                            0.3}
                        rx={ring.rx * 0.7}
                        ry={ring.rx * 0.85}
                        onclick={() => session.tapPiece(piece.pyramid.id)}
                        onkeydown={(event) => {
                            if (event.key === 'Enter') session.tapPiece(piece.pyramid.id)
                        }}
                    ></ellipse>
                </g>
            {/if}
        {/each}

        {#each animator.leavingPieces as leaving (leaving.pyramid.id)}
            <g transform="translate({leaving.at.x} {leaving.at.y})">
                <g {@attach animator.leavingPiece(leaving.pyramid.id)}>
                    <g transform="scale({layout.pieceScale})">
                        <Pyramid
                            color={leaving.color}
                            size={pieceSize(leaving.pyramid.id)}
                            pose={leaving.pose}
                            {view}
                            bitmap={!animator.exchanging.has(leaving.pyramid.id)}
                        />
                    </g>
                </g>
            </g>
        {/each}

        <!-- A power's flavour over the pyramids: blades, sparks, shards, drops, leaves and glints. -->
        {#if animator.effects.drawn}
            <g class="fx">
                {@render inks('behind')}
                {#each animator.effects.backs as { edge }, index (index)}
                    <!-- Placed and moved by the effect alone (effects/powerEffects). -->
                    <g class="fx-back" {@attach animator.effects.back(index)}>
                        <CardBack
                            width={BACK_WIDTH}
                            height={cardRules.tallLong}
                            look={backLook(session.faces)}
                        />
                        <rect
                            x={-BACK_WIDTH / 2}
                            y={-cardRules.tallLong / 2}
                            width={BACK_WIDTH}
                            height={cardRules.tallLong}
                            rx="9"
                            fill="none"
                            stroke={edge ?? '#241a10'}
                            stroke-width={edge ? 15 : 6}
                        ></rect>
                    </g>
                {/each}
                {@render inks('over')}
                {#each animator.effects.shards as shard (shard.key)}
                    <!-- Placed and moved by the effect alone (effects/powerEffects). -->
                    <polygon
                        class="fx-shard"
                        points={shard.points}
                        fill={shard.fill}
                        {@attach animator.effects.shard(shard)}
                    ></polygon>
                {/each}
            </g>
        {/if}

        <!-- On a stack's far right corner, clear of its coins, how many cards it holds; or, on the
             viewer's own card laid face down, an eye. Either opens the cards to look through. -->
        {#each stacks as { space, count } (spaceKey(space))}
            {@const centre = centreOf(space)}
            {@const foot = cardFootprint(layout, space)}
            <g
                class="stack-mark"
                role="button"
                tabindex="0"
                aria-label={count > 1
                    ? `${count} cards here: look through them`
                    : 'Look at your face-down card'}
                transform="translate({centre.x + foot.across / 2 - 5} {centre.y -
                    (foot.deep / 2) * view.tilt +
                    5}) scale({stackMarkSize})"
                onclick={(event) => {
                    event.stopPropagation()
                    session.lookThrough(space, visualClientRect(event.currentTarget))
                }}
                onkeydown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    session.lookThrough(space, visualClientRect(event.currentTarget))
                }}
            >
                <circle class="stack-tap" r="21"></circle>
                <circle class="stack-disc" r="11"></circle>
                {#if count > 1}
                    <text y="4.6">{count}</text>
                {:else}
                    <path class="eye" d="M-6.5 0Q0 -7.5 6.5 0Q0 7.5 -6.5 0Z"></path>
                    <circle class="pupil" r="2.1"></circle>
                {/if}
            </g>
        {/each}

        <!-- Over the pyramids, each space the offered cards go to, lettered as the cards are. -->
        {#if marking}
            {#each [...session.cardSpaces].filter(([key, letter]) => letter && session.spaceTargets.has(key)) as [key, letter] (key)}
                {@const [x = 0, y = 0] = key.split(',').map(Number)}
                {@const centre = centreOf({ x, y })}
                {@const box = cardBox(layout, { x, y })}
                <g
                    transform="translate({centre.x} {centre.y}) scale(1 {view.tilt}) rotate({box.turn})"
                >
                    <SpaceLetter
                        {letter}
                        width={box.width}
                        height={box.height}
                        edge="right"
                        r={Math.min(box.width, box.height) * 0.16}
                        turn={box.turn}
                        tilt={view.tilt}
                    />
                </g>
            {/each}
        {/if}

        {#if marking && session.facingFor}
            <FacingPicker
                at={pickerCentre(session.facingFor)}
                tilt={view.tilt}
                reach={pickerReach * pickerGrowth}
                grow={pickerGrowth}
                choices={session.facingChoices}
                optional={session.facingOptional}
                toTable={(facing) => tableFacing(layout, facing)}
                onchoose={(facing) => session.chooseFacing(facing)}
            />
        {/if}
    </svg>
</div>

<style>
    .lifted-coin {
        pointer-events: none;
    }

    .tap-off {
        display: contents;
    }

    .board {
        overflow: hidden;
    }

    .wasteland {
        fill: rgb(239 230 208 / 0.035);
        stroke: rgb(239 230 208 / 0.22);
        stroke-width: 2;
        stroke-dasharray: 10 8;
    }

    .card-shadow {
        fill: rgb(5 0 15 / 0.45);
    }

    .space-hit {
        fill: transparent;
        outline: none;
    }

    .space-hit[aria-disabled='false'] {
        cursor: pointer;
    }

    .space-mark-band {
        fill: none;
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 7;
    }

    .space-mark {
        fill: rgb(94 240 255 / 0.08);
        stroke: var(--ct-mark);
        stroke-width: 3.2;
    }

    .space-mark.chosen {
        stroke: var(--ct-target);
        fill: rgb(255 182 72 / 0.1);
    }

    /* The spaces that won the game, in the winner's colour, or gold. */
    .space-mark.won {
        stroke: var(--won);
        stroke-width: 4.4;
        fill: none;
    }

    /* The turns since yours: a loop in the colour over a light wash of it, dashed where things
       left. A line about as heavy as the choice marks', with only a thin edge either side to part
       it from the card art and the cloth: a wide band turns each dash into a block. */
    .recent .recent-band {
        stroke: var(--recent-edge, rgb(255 255 255 / 0.8));
        stroke-width: 4;
        fill: color-mix(in srgb, var(--recent) 50%, transparent);
    }

    .recent .recent-line {
        fill: none;
        stroke: var(--recent);
        stroke-width: 2.4;
    }

    .recent .recent-band.card {
        stroke-width: 4.4;
    }

    .recent .recent-line.card {
        stroke-width: 2.8;
    }

    .recent .old {
        stroke-dasharray: 7 5;
    }

    .recent .recent-band.old {
        fill: color-mix(in srgb, var(--recent) 24%, transparent);
    }

    /* A wash over a whole card is lighter, to leave its art readable. */
    .recent .recent-band.card {
        fill: color-mix(in srgb, var(--recent) 18%, transparent);
    }

    /* A resized pyramid's ring for its old size, washed only inside its solid ring. */
    .recent .recent-band.bare {
        fill: none;
    }

    .removed-piece {
        opacity: 0.65;
    }

    .piece-mark-band {
        fill: none;
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 6;
    }

    .piece-mark {
        fill: rgb(94 240 255 / 0.12);
        stroke: var(--ct-mark);
        stroke-width: 2.6;
    }

    .piece-mark.chosen {
        stroke: var(--ct-target);
        fill: rgb(255 182 72 / 0.14);
    }

    .piece-art {
        pointer-events: none;
    }

    .piece-hit {
        fill: transparent;
        pointer-events: none;
        outline: none;
    }

    .piece-hit[aria-disabled='false'] {
        pointer-events: all;
        cursor: pointer;
    }

    .space-hit:focus-visible,
    .piece-hit:focus-visible {
        stroke: white;
        stroke-width: 3;
    }

    .fx {
        pointer-events: none;
    }

    .stack-mark {
        cursor: pointer;
        outline: none;
    }

    .stack-tap {
        fill: transparent;
    }

    .stack-disc {
        fill: var(--ct-panel);
        stroke: var(--ct-gold);
        stroke-width: 1.5;
    }

    .stack-mark:focus-visible .stack-disc {
        stroke: white;
        stroke-width: 2.5;
    }

    @media (hover: hover) {
        .stack-mark:hover .stack-disc {
            stroke: var(--ct-ink);
            stroke-width: 2.2;
        }
    }

    .stack-mark text {
        fill: var(--ct-ink);
        font-size: 13px;
        font-weight: 700;
        text-anchor: middle;
        pointer-events: none;
    }

    .stack-mark .eye {
        fill: none;
        stroke: var(--ct-ink);
        stroke-width: 1.4;
        pointer-events: none;
    }

    .stack-mark .pupil {
        fill: var(--ct-ink);
        pointer-events: none;
    }

    .fx-shard {
        stroke: rgb(0 0 0 / 0.25);
        stroke-width: 0.5;
        stroke-linejoin: round;
    }
</style>
