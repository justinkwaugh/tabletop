<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { prefersReducedMotion } from 'svelte/motion'
    import type { BoundingBox, Point } from '@tabletop/common'
    import {
        houseColor,
        TOWN,
        type Building,
        type Cell,
        type EdgeId,
        type House
    } from '@tabletop/streetcar-suburb'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CELL, LABEL_SIZE, round, pathOf, SHADOW_SHIFT, boxOf } from '$lib/board/view.js'
    import {
        bareSignLook,
        bedLook,
        boardLook,
        buildingLook,
        buildingShadowLook,
        CUBE,
        cubeLook,
        cyclistLook,
        DISC_SHADOW,
        discLook,
        houseLook,
        lookSheetOf,
        lookViewOf,
        pedalSteps,
        PROJECTIONS,
        puffLook,
        PYRAMID_COUNTS,
        pyramidLook,
        pyramidShadowLook,
        pyramidTopLook,
        pyramidToppleLook,
        pyramidVariant,
        roofLook,
        SIGN_SHADOW,
        signLook,
        stackLook,
        stackShadowLook,
        stackVariant,
        storeyLook,
        streetcarLook,
        TOPPLE_TILTS
    } from '$lib/board/looks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded, redrawWhenDecoded } from '$lib/board/decodedImages.svelte.js'
    import { pyramidOutline, shareHidden, stackOutline, towerOutline } from '$lib/board/cover.js'
    import { pyramidAt, restingHeight } from '$lib/board/pyramid.js'
    import {
        closedPath,
        dashedOutline,
        edgeTarget,
        lotPath,
        runs,
        streetsPath
    } from '$lib/board/shapes.js'
    import { PIECE_COLORS, SOLID, lineColors, shadeOf, transitOf } from '$lib/board/palette.js'
    import { headingsOf, type Ride } from '$lib/board/ride.js'
    import {
        bedFoot,
        homeAt,
        homeFront,
        raisedBy,
        SIGN_DUST,
        TOWER_DUST,
        towerAt,
        towerFoot,
        type PartPose,
        type Puff
    } from '$lib/board/construction.js'
    import { recentTurn } from '$lib/history/lastTurn.js'
    import { GRID_HALF, HOUSE, LOT_CORNER, STREET_HALF } from '$lib/board/townSizes.js'
    import {
        BoardAnimator,
        buildingKey,
        dustKey,
        houseKey,
        partKey,
        shadowKey,
        signKey,
        riderKey,
        type Laying
    } from '$lib/animators/boardAnimator.svelte.js'
    import LookImage from './LookImage.svelte'

    // Whether the zoom controls and view menu stand under the board, which leaves them room.
    let { controlsBelow = true }: { controlsBelow?: boolean } = $props()

    const session = getGameSession()
    const animator = new BoardAnimator(session)

    const view = $derived(session.view)
    const frame = $derived(controlsBelow ? view.frame : view.closeFrame)
    const town = $derived(session.boardStyle === 'town')
    const lookView = $derived(lookViewOf(view.topDown))
    const groundUrl = $derived(LOOK_URLS[boardLook(session.boardStyle, lookView)])
    const sheetName = $derived(lookSheetOf(session.boardStyle, lookView))
    const sheet = $derived(LOOK_SHEETS[sheetName])
    // The board on show first, then the other view's and style's at low priority, so a switch is
    // quick.
    const loadLooks: Attachment = () => {
        void Promise.all([decodeImage(groundUrl), decodeImage(sheet.url)]).then(() => {
            const other = lookViewOf(!view.topDown)
            const otherStyle = town ? 'abstract' : 'town'
            void decodeImage(LOOK_URLS[boardLook(session.boardStyle, other)], 'low')
            void decodeImage(LOOK_SHEETS[lookSheetOf(session.boardStyle, other)].url, 'low')
            void decodeImage(LOOK_URLS[boardLook(otherStyle, lookView)], 'low')
            void decodeImage(LOOK_SHEETS[lookSheetOf(otherStyle, lookView)].url, 'low')
        })
    }
    const ready = $derived(isDecoded(groundUrl) && isDecoded(sheet.url))
    const uid = $props.id()

    // The town's pieces being made, drawn as the pictures are: in space widths, on the ground at
    // `depth` of a width and up at `rise` of a height.
    const projection = $derived(PROJECTIONS[lookView])
    // A stack's count, set ten times larger inside scale(0.1): small text is snapped to whole
    // pixels on phones and drifts off its face.
    const COUNT_SIZE = 0.2 * CELL * 10
    // A part set `up` from where it is drawn, and as far over that and squashed as its pose has it,
    // from its own foot.
    function placePart(element: Element | null, part: PartPose, foot: number, up = 0) {
        const y = foot * (1 - part.stretch) - up - part.lift * projection.rise * CELL
        const squash = part.stretch === 1 ? '' : ` scale(1 ${round(part.stretch)})`
        element?.setAttribute('transform', `translate(0 ${round(y)})${squash}`)
        element?.setAttribute('opacity', String(round(part.opacity)))
    }
    // A tower so many seconds into its building. Its shadow passes from each storey's to the next's
    // as they come down.
    function buildTo(element: SVGGElement, height: number, at: number) {
        const work = towerAt(height, at)
        element.querySelectorAll('.storey').forEach((storey, level) => {
            const drawn = towerFoot(Math.min(level, 1), projection)
            placePart(storey, work.storeys[level], drawn, raisedBy(level, projection))
        })
        const roof = element.querySelector('.roof')
        placePart(roof, work.roof, towerFoot(1, projection), raisedBy(height, projection))
        element.querySelectorAll('.bed').forEach((bed, index) => {
            const foot = bedFoot(index, projection)
            const size = work.beds[index]
            bed.setAttribute(
                'transform',
                `translate(${round(foot.x * (1 - size))} ${round(foot.y * (1 - size))}) scale(${round(size)})`
            )
        })
        element.querySelectorAll('.shade').forEach((shade, k) => {
            const nearest = Math.max(0, 1 - Math.abs(work.shade - k - 1))
            shade.setAttribute('opacity', String(round(nearest)))
        })
        element.querySelector('.finished')?.setAttribute('opacity', String(round(work.finish)))
    }
    // A house so many seconds into its building, once its sign is off the lot.
    function homeTo(element: SVGGElement, at: number) {
        const work = homeAt(at)
        const cutTo = (clip: string, y: number) =>
            element.querySelector(clip)?.setAttribute('y', String(round(y)))
        const foot = homeFront(-0.03, projection)
        const back = homeFront(HOUSE.ridge + 0.05, projection) - 0.5 * CELL
        cutTo('.frame-cut', work.frame <= 0 ? CELL : foot + (back - foot) * work.frame)
        cutTo(
            '.walls-cut',
            work.walls <= 0 ? CELL : homeFront(HOUSE.eaves * work.walls, projection)
        )
        if (work.walls >= 1) cutTo('.walls-cut', back)
        element.querySelector('.frame')?.setAttribute('opacity', work.walls >= 1 ? '0' : '1')
        placePart(element.querySelector('.roof'), work.roof, homeFront(HOUSE.eaves, projection))
        element.querySelector('.shade')?.setAttribute('opacity', String(round(work.shade)))
        // The finished house stands clear of the footing its frame stood on, which goes under it.
        const shown = Math.min(1, work.finish * 2)
        element.querySelector('.finished')?.setAttribute('opacity', String(round(shown)))
        const parts = Math.min(1, 2 - work.finish * 2)
        element.querySelector('.parts')?.setAttribute('opacity', String(round(parts)))
    }

    // A pyramid so many seconds into going up: the cube that topples shows the picture nearest its
    // tilt, and the cubes drawn together take over from each alone as they settle.
    function pyramidTo(element: SVGGElement, variant: number, at: number) {
        const work = pyramidAt(variant, at)
        const show = (part: string, opacity: number) =>
            element.querySelector(part)?.setAttribute('opacity', String(round(opacity)))
        const move = (part: string, cube: typeof work.top, drawnAt: number) => {
            const y = cube.y * projection.depth + (cube.z - drawnAt) * projection.rise + cube.lift
            element
                .querySelector(part)
                ?.setAttribute(
                    'transform',
                    `translate(${round(cube.x * CELL)} ${round(-y * CELL)})`
                )
        }
        const { right, left, top, paired, finished } = work
        element
            .querySelector('.first')
            ?.setAttribute('transform', `translate(0 ${round(-right.lift * CELL)})`)
        move('.second', left, restingHeight(TOPPLE_TILTS[left.step]))
        move('.third', top, restingHeight(0))
        show('.first', paired === 1 ? 0 : right.opacity)
        show('.second', paired === 1 ? 0 : left.opacity)
        show('.pair', finished ? 0 : paired)
        show('.third', finished ? 0 : top.opacity)
        show('.finished', finished ? 1 : 0)
        element.querySelectorAll('.tilt').forEach((tilted, step) => {
            tilted.setAttribute('visibility', step === left.step ? 'visible' : 'hidden')
        })
        element.querySelectorAll('.shade').forEach((shade, k) => {
            shade.setAttribute('opacity', String(round(work.shades[k])))
        })
    }

    // Each look the rider of a new stretch takes on its ride: its headings, and at each the steps of
    // a cyclist's pedals.
    type RiderLook = { look: string; heading: number; step: number; steps: number }
    function riderLooks(lay: Laying, ride: Ride): RiderLook[] {
        const cycles = transitOf(session.colorOf(lay.playerId)) === 'bike'
        return headingsOf(ride).flatMap((heading) => {
            const steps = cycles ? pedalSteps(heading) : 1
            return Array.from({ length: steps }, (_, step) => ({
                look: cycles ? cyclistLook(heading, step) : streetcarLook(heading),
                heading,
                step,
                steps
            }))
        })
    }
    // How far a cyclist goes for each step of the pedals, and how soon a rider is in full view.
    const PEDALLED = 0.085
    const RIDER_FADE = 0.16
    // Room round a piece that moves, drawn as nothing: Safari repaints a moving group a hair short of
    // its edge, and left a sliver of the streetcar's front behind it.
    const ROOM = 0.08
    function roomRound(looks: readonly string[]): BoundingBox {
        const parts = looks.flatMap((look) => sheet.looks[look] ?? [])
        return boxOf(
            parts.flatMap((part) =>
                [-ROOM, ROOM].map((room) => ({
                    x: (part.x + (room > 0 ? part.width : 0) + room) * CELL,
                    y: (part.y + (room > 0 ? part.height : 0) + room) * CELL
                }))
            )
        )
    }
    // The rider `distance` along its ride, shown on the leg it is on, between that leg's neighbours.
    // Past the ride's end it stands there, and goes as `distance` does by one.
    function riderTo(element: SVGGElement, ride: Ride, leg: number, distance: number) {
        const along = Math.min(distance, ride.length)
        const past = distance - along
        const now = ride.at(along)
        const shown = now.leg === leg ? Math.min(1, distance / RIDER_FADE) * (1 - past) : 0
        element.setAttribute('opacity', String(round(Math.max(0, shown))))
        if (now.leg !== leg) return
        const at = view.at(now.at.x, now.at.y)
        element.setAttribute('transform', `translate(${round(at.x)} ${round(at.y)})`)
        for (const look of element.querySelectorAll<SVGGElement>('.rider-look')) {
            const { heading, step, steps } = look.dataset
            const pedalled = Math.floor(along / PEDALLED) % Number(steps)
            const fits = Number(heading) === now.heading && Number(step) === pedalled
            look.setAttribute('visibility', fits ? 'visible' : 'hidden')
        }
    }
    function edgeDepth(edge: EdgeId): number {
        const [a, b] = view.edgeEnds(edge)
        return ((a.y + b.y) / 2) * 1000 + (a.x + b.x) / 2
    }

    // Settled houses stand beside a building that is up.
    const standing = $derived(
        animator.buildings.filter((building) => !animator.rising.has(building.id))
    )
    const settled = $derived(
        new Set(standing.flatMap((building) => TOWN.neighboursOf(building.cell)))
    )

    type Thing =
        | { kind: 'house'; key: string; house: House; cell: Cell; depth: number }
        | { kind: 'building'; key: string; building: Building; cell: Cell; depth: number }
        | { kind: 'rider'; key: string; lay: Laying; ride: Ride; leg: number; depth: number }
    const things: Thing[] = $derived(
        [
            ...animator.houses.map((house): Thing => ({
                kind: 'house',
                key: houseKey(house),
                house,
                cell: house.cell,
                depth: view.depthOf(house.cell)
            })),
            ...animator.buildings.map((building): Thing => ({
                kind: 'building',
                key: buildingKey(building),
                building,
                cell: building.cell,
                depth: view.depthOf(building.cell)
            })),
            ...animator.laying.flatMap((lay): Thing[] => {
                const { ride } = lay
                if (ride === undefined) return []
                return ride.legs.map((edge, leg) => ({
                    kind: 'rider',
                    key: riderKey(lay.key, leg),
                    lay,
                    ride,
                    leg,
                    depth: edgeDepth(edge)
                }))
            })
        ].toSorted((a, b) => a.depth - b.depth)
    )

    const players = $derived(session.gameState.players)
    function colorsOf(playerId: string) {
        return lineColors(session.colorOf(playerId))
    }

    // Lines lie on the board's plane: their paths are in plan points inside `view.planTransform`.
    function cornerAt(corner: number): Point {
        const { x, y } = TOWN.corners[corner].at
        return view.plan(x, y)
    }
    function span(from: Point, to: Point, along = 1): string {
        return `M${round(from.x)} ${round(from.y)} L${round(from.x + (to.x - from.x) * along)} ${round(from.y + (to.y - from.y) * along)}`
    }
    function segment(edge: EdgeId): string {
        const [a, b] = TOWN.edgeCorners(edge)
        return span(cornerAt(a), cornerAt(b))
    }
    function linePath(edges: readonly EdgeId[]): string {
        return runs(edges)
            .map((run) =>
                run
                    .map((corner, k) => {
                        const p = cornerAt(corner)
                        return `${k === 0 ? 'M' : 'L'}${round(p.x)} ${round(p.y)}`
                    })
                    .join(' ')
            )
            .join(' ')
    }
    function layingPath(lay: Laying, along: number): string {
        const [a, b] = TOWN.edgeCorners(lay.edge)
        if (along <= 0) return ''
        return span(cornerAt(lay.from), cornerAt(lay.from === a ? b : a), along)
    }

    // The streets as the ground is painted: in the town, with lots' corners rounded, and on the
    // printed board the thin lines of its grid.
    const streets = $derived(
        town ? { half: STREET_HALF, rounded: LOT_CORNER } : { half: GRID_HALF, rounded: 0 }
    )

    // Closed streets fade by their paint's opacity, which needs no layer of its own as an element's
    // opacity does.
    function paintIn(node: SVGPathElement) {
        const full = Number(getComputedStyle(node).fillOpacity)
        return {
            duration: prefersReducedMotion.current ? 0 : 180,
            css: (t: number) => `fill-opacity: ${t * full}`
        }
    }

    // Widths in board units. In the town the line is a lane that fills the street; on
    // the printed board, a marker line along the grid.
    const LANE = 0.115 * CELL
    const MARKER = 0.11 * CELL

    function outlineOf(item: Building): Point[] {
        if (town) return towerOutline(item.height, projection)
        if (session.inPyramid(item)) return pyramidOutline(pyramidVariant(item.id), projection)
        return stackOutline(item.color, item.height, stackVariant(item.id), projection)
    }

    // The lines behind a building that hides at least a quarter of a stretch of one.
    const HIDES = 0.25
    function hiddenBehind(item: Building) {
        const outline = outlineOf(item)
        const at = view.centre(item.cell)
        const hidden = (edge: EdgeId) => {
            const [a, b] = view.edgeEnds(edge).map(({ x, y }) => ({ x: x - at.x, y: y - at.y }))
            return shareHidden(outline, a, b)
        }
        const behind = (edge: EdgeId) => hidden(edge) > 0
        const lines = players.flatMap(({ playerId }) => {
            const edges = (animator.lines.get(playerId) ?? []).filter(behind)
            return edges.length === 0 ? [] : [{ playerId, edges }]
        })
        const laying = animator.laying.filter((lay) => behind(lay.edge))
        const drawn = [...lines.flatMap(({ edges }) => edges), ...laying.map((lay) => lay.edge)]
        return drawn.some((edge) => hidden(edge) >= HIDES)
            ? { at, outline, lines, laying }
            : undefined
    }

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
    const closed = $derived(session.closedEdges)
    function isOpen(edge: EdgeId): boolean {
        return session.gameState.lineOwner(edge) === undefined && !closed.includes(edge)
    }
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
    const consideredCell = $derived(hoveredCell ?? session.pickedCell)
    const preview = $derived(
        consideredCell === undefined || session.updatingVisibleState
            ? undefined
            : session.previewRemoval(consideredCell)
    )
    // What the preview shows in place of the houses there now, the nearer drawn over the farther.
    type Ghost =
        { key: string; cell: Cell; house: House } | { key: string; cell: Cell; building: Building }
    const ghosts: Ghost[] = $derived(
        [
            ...(preview?.settled ?? []).map((house) => ({
                key: houseKey(house),
                cell: house.cell,
                house
            })),
            ...(preview?.built ?? []).map((building) => ({
                key: buildingKey(building),
                cell: building.cell,
                building
            }))
        ].toSorted((a, b) => view.depthOf(a.cell) - view.depthOf(b.cell))
    )
    // The lots it changes.
    const changing: ReadonlySet<Cell> = $derived(
        new Set(
            preview === undefined || consideredCell === undefined
                ? []
                : [consideredCell, ...ghosts.map(({ cell }) => cell)]
        )
    )
    const mover = $derived(session.myPlayer?.id)

    // The street or lot under a finger, shown once it is held.
    let touched: typeof hovered
    function enter(event: PointerEvent, target: NonNullable<typeof hovered>) {
        if (event.pointerType === 'touch') touched = target
        else hovered = target
    }
    function leave() {
        touched = undefined
        hovered = undefined
    }

    // A building under a mouse or pen fades a little, so the streets and lines behind it show
    // through. Its picture's box, from its top down to the front of its lot.
    let pointer: Point | undefined = $state()
    function boardPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point | undefined {
        const ctm = svg.getScreenCTM()
        if (ctm === null) return undefined
        const at = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
        return { x: at.x, y: at.y }
    }
    type BoardPointerEvent = PointerEvent & { currentTarget: SVGSVGElement }
    function track(event: BoardPointerEvent) {
        const svg = event.currentTarget
        if (event.pointerType !== 'touch') {
            pointer = boardPoint(svg, event.clientX, event.clientY)
            return
        }
        if (held) {
            pointer = boardPoint(svg, event.clientX, event.clientY)
        } else if (
            press !== undefined &&
            Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD.slop
        ) {
            letGo()
        }
    }
    function untrack() {
        pointer = undefined
    }

    // On a phone, a finger held still does what a resting mouse does until it lifts: the building
    // under it fades, and the street or house under it shows what choosing it would do; a house
    // stays picked. The tap it ends in chooses nothing. A press held where there is none of these is
    // an ordinary tap.
    const HOLD = { delay: 350, slop: 8 }
    let press: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined
    let held = false
    let byTouch = false
    function pressDown(event: BoardPointerEvent) {
        letGo()
        held = false
        byTouch = event.pointerType === 'touch'
        if (event.pointerType !== 'touch' || !event.isPrimary) return
        const svg = event.currentTarget
        const { clientX, clientY } = event
        press = {
            x: clientX,
            y: clientY,
            timer: setTimeout(() => {
                press = undefined
                pointer = boardPoint(svg, clientX, clientY)
                hovered = touched
                held = seeThrough.size > 0 || hoveredEdge !== undefined || hoveredCell !== undefined
                if (!held) endHold()
            }, HOLD.delay)
        }
    }
    function pressUp(event: PointerEvent) {
        if (event.pointerType !== 'touch') return
        letGo()
        if (!held) return
        if (hoveredCell !== undefined) session.pickHouse(hoveredCell)
        endHold()
    }
    function pressCancel() {
        letGo()
        held = false
        endHold()
    }
    function endHold() {
        pointer = undefined
        hovered = undefined
    }
    function letGo() {
        if (press !== undefined) clearTimeout(press.timer)
        press = undefined
    }
    // The tap a hold ends in, and the menu a long press may open, are the hold's.
    function swallow(event: Event) {
        if (!held) return
        event.preventDefault()
        event.stopPropagation()
        if (event.type === 'click') held = false
    }
    // A tap on nothing that can be chosen lets a picked house go.
    function clicked(event: MouseEvent) {
        swallow(event)
        const onTarget = event.target instanceof Element && event.target.closest('.target')
        if (!event.defaultPrevented && !onTarget) session.pickHouse(undefined)
    }
    const holding: Attachment = () => () => letGo()
    const seeThrough: ReadonlySet<number> = $derived.by(() => {
        const at = pointer
        if (at === undefined) return new Set()
        return new Set(
            animator.buildings
                .filter((building) => {
                    const part = sheet.looks[buildingLookOf(building)]
                    if (part === undefined) return false
                    const centre = view.centre(building.cell)
                    return (
                        at.x >= centre.x + part.x * CELL &&
                        at.x <= centre.x + (part.x + part.width) * CELL &&
                        at.y >= centre.y + part.y * CELL &&
                        at.y <= centre.y + 0.2 * CELL
                    )
                })
                .map((building) => building.id)
        )
    })

    function chooseEdge(edge: EdgeId) {
        hovered = undefined
        void session.drawLine(edge)
    }
    function chooseHouse(cell: Cell) {
        hovered = undefined
        void session.removeHouse(cell)
    }
    // A finger covers what it points at, so its first tap on a house shows what taking it would do,
    // and stays, and a second takes it.
    function tapHouse(cell: Cell) {
        if (byTouch && session.pickedCell !== cell) session.pickHouse(cell)
        else chooseHouse(cell)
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
    // A lot's whole hexagon, or its middle while edges are offered too.
    function houseTarget(cell: Cell): string {
        return pathOf(view.hexagon(cell, both ? 0.21 : 0))
    }

    function labelOf(edge: EdgeId): string {
        return `Lay a line along ${TOWN.edgeName(edge)}`
    }

    const faceShade = (facing: number) => 0.55 + 0.35 * facing

    function buildingLookOf(item: Building): string {
        if (town) return buildingLook(item.color, item.height)
        if (session.inPyramid(item)) return pyramidLook(item.color, pyramidVariant(item.id), 3)
        return stackLook(item.color, item.height, stackVariant(item.id))
    }
    function cubesShadowLookOf(item: Building): string {
        if (session.inPyramid(item)) return pyramidShadowLook(pyramidVariant(item.id), 3)
        return stackShadowLook(item.color, item.height, stackVariant(item.id))
    }
</script>

{#snippet house(item: House)}
    {@const color = houseColor(item.id)}
    {@const isSettled = settled.has(item.cell)}
    {#if town && animator.settling.has(item.id)}
        {@render homeGoingUp(item)}
        {@render signPulledUp(item)}
    {:else if town && animator.clearing.has(item.id)}
        {@render signPulledUp(item)}
    {:else}
        <LookImage
            {sheet}
            look={!town
                ? discLook(color, !isSettled)
                : isSettled
                  ? houseLook(color, 'settled')
                  : signLook(color)}
        />
    {/if}
{/snippet}

<!-- A part of a piece that moves by itself. -->
{#snippet loose(look: string)}
    {@const room = roomRound([look])}
    <rect x={room.x} y={room.y} width={room.width} height={room.height} fill="none"></rect>
    <LookImage {sheet} {look} />
{/snippet}

<!-- A sign being pulled up, off its shadow. -->
{#snippet signPulledUp(item: House)}
    {@const key = signKey(houseKey(item))}
    <g {@attach animator.node(shadowKey(key))}>{@render loose(SIGN_SHADOW)}</g>
    <g {@attach animator.node(key)}>{@render loose(bareSignLook(houseColor(item.id)))}</g>
{/snippet}

<!-- A house being built, over its shadow: its frame, and over it the walls it is boarded with, each
     shown below a line that rises, and its roof. The animator moves them. -->
{#snippet homeGoingUp(item: House)}
    {@const color = houseColor(item.id)}
    {@const clipId = `${uid}-home-${item.id}`}
    <g {@attach animator.stage(houseKey(item), homeTo)}>
        {#each ['frame', 'walls'] as part (part)}
            <clipPath id="{clipId}-{part}">
                <rect class="{part}-cut" x={-CELL} y={CELL} width={2 * CELL} height={3 * CELL}
                ></rect>
            </clipPath>
        {/each}
        <g class="shade" opacity="0"><LookImage {sheet} look={houseLook(color, 'shadow')} /></g>
        <g class="parts">
            <g class="frame" clip-path="url(#{clipId}-frame)">
                <LookImage {sheet} look={houseLook(color, 'frame')} />
            </g>
            <g clip-path="url(#{clipId}-walls)">
                <LookImage {sheet} look={houseLook(color, 'walls')} />
            </g>
            <g class="roof" opacity="0">{@render loose(houseLook(color, 'roof'))}</g>
        </g>
        <g class="finished" opacity="0"><LookImage {sheet} look={houseLook(color, 'bare')} /></g>
    </g>
{/snippet}

<!-- Seen straight down a stack's sides show as thin bands, so its top carries its count, unless
     the viewer turns that off. (A town
     building's roof garden tells its height.) -->
{#snippet count(item: Building)}
    {@const top = (session.inPyramid(item) ? 2 : item.height) * CUBE * projection.rise * CELL}
    <text
        class="count"
        transform="translate(0 {round(-top)}) scale(0.1)"
        dy={COUNT_SIZE * 0.35}
        font-size={COUNT_SIZE}
        fill={PIECE_COLORS[item.color].ink}>{item.height}</text
    >
{/snippet}

{#snippet building(item: Building)}
    {#if town}<LookImage {sheet} look={buildingShadowLook(item.height)} />{/if}
    <LookImage {sheet} look={buildingLookOf(item)} />
    {@render through(item)}
{/snippet}

<!-- Where the viewer asks for it, a line partly hidden by a building shows faintly through it in
     the tilted view. -->
{#snippet through(item: Building)}
    {@const behind =
        session.linesThroughBuildings && !view.topDown ? hiddenBehind(item) : undefined}
    {#if behind !== undefined}
        {@const { at, outline, lines, laying } = behind}
        <clipPath id="{uid}-cover-{item.cell}"><path d={pathOf(outline)}></path></clipPath>
        <g
            clip-path="url(#{uid}-cover-{item.cell})"
            style:--through={1 - SOLID[session.boardStyle][item.color]}
        >
            <g
                class="plane"
                transform="translate({round(-at.x)} {round(-at.y)}) {view.planTransform}"
            >
                {#each lines as { playerId, edges } (playerId)}
                    <g class="lines through"
                        >{@render line(linePath(edges), playerId, edges.map(segment).join(' '))}</g
                    >
                {/each}
                {#each laying as lay (lay.key)}
                    {@const start = layingPath(lay, lay.laid ? 0 : 1)}
                    <g
                        class="lines through"
                        {@attach animator.layer(lay.key, (along) => layingPath(lay, along))}
                        >{@render line(start, lay.playerId, start)}</g
                    >
                {/each}
            </g>
        </g>
    {/if}
{/snippet}

<!-- A stack going up a cube at a time: under each count of cubes, its shadow and the stack drawn
     with that many, and each cube alone to drop onto the one below. The animator shows each in
     turn. -->
{#snippet stacking(item: Building)}
    {@const variant = stackVariant(item.id)}
    {@const key = buildingKey(item)}
    {@const levels = Array.from({ length: item.height }, (_, level) => level)}
    {#each levels as level (level)}
        <g opacity="0" {@attach animator.node(partKey(key, 'shadow', level + 1))}>
            <LookImage {sheet} look={stackShadowLook(item.color, level + 1, variant)} />
        </g>
    {/each}
    {#each levels as level (level)}
        <g opacity="0" {@attach animator.node(partKey(key, 'base', level + 1))}>
            <LookImage {sheet} look={stackLook(item.color, level + 1, variant)} />
            {#if level + 1 === item.height}{@render through(item)}{/if}
        </g>
    {/each}
    {#each levels as level (level)}
        <g opacity="0" {@attach animator.node(partKey(key, 'cube', level))}>
            <LookImage {sheet} look={cubeLook(item.color, variant, level)} />
        </g>
    {/each}
{/snippet}

<!-- Three cubes going up into a pyramid, over the shadow of each count of them in turn: the first,
     the second at each tilt it topples through, the two drawn together, the third, and all three
     drawn together. The animator moves them. -->
{#snippet piling(item: Building)}
    {@const variant = pyramidVariant(item.id)}
    <g
        {@attach animator.stage(buildingKey(item), (element, at) =>
            pyramidTo(element, variant, at)
        )}
    >
        {#each PYRAMID_COUNTS as count (count)}
            <g class="shade" opacity="0">
                <LookImage {sheet} look={pyramidShadowLook(variant, count)} />
            </g>
        {/each}
        <g class="first" opacity="0">{@render loose(pyramidLook(item.color, variant, 1))}</g>
        <g class="second" opacity="0">
            {#each TOPPLE_TILTS as _, step (step)}
                <g class="tilt" visibility="hidden">
                    {@render loose(pyramidToppleLook(item.color, step))}
                </g>
            {/each}
        </g>
        <g class="pair" opacity="0">
            <LookImage {sheet} look={pyramidLook(item.color, variant, 2)} />
        </g>
        <g class="third" opacity="0">{@render loose(pyramidTopLook(item.color, variant))}</g>
        <g class="finished" opacity="0">
            <LookImage {sheet} look={pyramidLook(item.color, variant, 3)} />
        </g>
    </g>
{/snippet}

<!-- A tower being built, over the shadow of each count of storeys in turn: its storeys, its roof and
     the beds of its garden. The animator moves them. -->
{#snippet construction(item: Building)}
    <g
        {@attach animator.stage(buildingKey(item), (element, at) =>
            buildTo(element, item.height, at)
        )}
    >
        {#each { length: item.height } as _, level (level)}
            <g class="shade" opacity="0">
                <LookImage {sheet} look={buildingShadowLook(level + 1)} />
            </g>
        {/each}
        {#each { length: item.height } as _, level (level)}
            <g class="storey" opacity="0">{@render loose(storeyLook(item.color, level))}</g>
        {/each}
        <g class="roof" opacity="0">
            {@render loose(roofLook(item.color))}
            {#each { length: item.height } as _, index (index)}
                <g class="bed"><LookImage {sheet} look={bedLook(item.color, index)} /></g>
            {/each}
        </g>
        <g class="finished" opacity="0">
            <LookImage {sheet} look={buildingLook(item.color, item.height)} />
            {@render through(item)}
        </g>
    </g>
{/snippet}

<!-- Puffs of dust, where a sign is pulled up or a building set down. -->
{#snippet dust(key: string, puffs: readonly Puff[])}
    {#each puffs as puff, k (k)}
        <g transform="translate({round(puff.x * CELL)} {round(-puff.y * projection.depth * CELL)})">
            <g opacity="0" {@attach animator.node(dustKey(key, k))}>{@render loose(puffLook(k))}</g>
        </g>
    {/each}
{/snippet}

<!-- A streetcar, or a cyclist on a bike path, riding a stretch as it is laid; the animator moves
     it, showing the look for where it is. -->
{#snippet rider(lay: Laying, ride: Ride, leg: number)}
    {@const looks = riderLooks(lay, ride)}
    {@const room = roomRound(looks.map(({ look }) => look))}
    <g
        class="rider"
        opacity="0"
        {@attach animator.stage(riderKey(lay.key, leg), (element, at) =>
            riderTo(element, ride, leg, at)
        )}
    >
        <rect x={room.x} y={room.y} width={room.width} height={room.height} fill="none"></rect>
        {#each looks as item (item.look)}
            <g
                class="rider-look"
                visibility="hidden"
                data-heading={item.heading}
                data-step={item.step}
                data-steps={item.steps}
            >
                <LookImage {sheet} look={item.look} />
            </g>
        {/each}
    </g>
{/snippet}

<!-- `stretches` is the same line with each stretch a path of its own, where a bike path's dashes
     start afresh, so they keep their places as the line grows. -->
{#snippet line(d: string, playerId: string, stretches: string)}
    {@const colors = colorsOf(playerId)}
    {#if town}
        <!-- A lane down the street: down its middle a streetcar's slot for the wheels, or a
             bike path's white dashes. -->
        <path {d} class="lane-edge" stroke={colors.dark} stroke-width={LANE + 1.2}></path>
        <path {d} class="lane" stroke={colors.lane} stroke-width={LANE}></path>
        {#if transitOf(session.colorOf(playerId)) === 'bike'}
            <path d={stretches} class="lane-dashes" stroke-width={0.9}></path>
        {:else}
            <path {d} class="lane-slot" stroke={colors.dark} stroke-width={0.9}></path>
        {/if}
    {:else}
        <path {d} class="marker-edge" stroke={colors.dark} stroke-width={MARKER + 0.9}></path>
        <path {d} class="marker" stroke={colors.line} stroke-width={MARKER}></path>
    {/if}
{/snippet}

<div class="board-wrap" {@attach animator.attach} {@attach loadLooks}>
    <svg
        class="board"
        class:abstract={!town}
        viewBox="{round(frame.x)} {round(frame.y)} {round(frame.width)} {round(frame.height)}"
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="Streetcar Suburb board"
        onpointermove={track}
        onpointerleave={untrack}
        onpointerdown={pressDown}
        onpointerup={pressUp}
        onpointercancel={pressCancel}
        onclickcapture={clicked}
        oncontextmenu={swallow}
        {@attach holding}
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
                    ? shadeOf('#a8997c', faceShade(face.facing))
                    : shadeOf('#c9bfa9', faceShade(face.facing))}
                class="plate-face"
            ></path>
        {/each}
        <path d={view.plate} class="plate-under" class:abstract={!town}></path>
        {#if isDecoded(groundUrl)}
            {#key groundUrl}
                <g class="ground" {@attach redrawWhenDecoded(groundUrl)}>
                    <image
                        href={groundUrl}
                        x={view.plateBox.x}
                        y={view.plateBox.y}
                        width={view.plateBox.width}
                        height={view.plateBox.height}
                        preserveAspectRatio="none"
                    ></image>
                </g>
            {/key}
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

        <!-- The board's plane: lines, and marks that lie on the ground. -->
        <g class="plane" transform={view.planTransform}>
            <!-- The streets closed to the player laying lines, dark green from kerb to kerb. -->
            {#if closed.length > 0}
                {@const { half, rounded } = streets}
                <clipPath id="{uid}-closed">
                    <path d={closedPath(view, closed, isOpen, half, rounded)}></path>
                </clipPath>
                <path
                    d={streetsPath(view, half, rounded)}
                    clip-path="url(#{uid}-closed)"
                    class="closed"
                    transition:paintIn
                ></path>
            {/if}

            <!-- The lots that taking the house pointed at, or picked, would change. -->
            {#each changing as cell (cell)}
                <path d={lotPath(view, cell, streets.half, streets.rounded)} class="changing"
                ></path>
            {/each}

            <!-- The other player's last turn: its lines lit underneath. -->
            {#if recentLines.length > 0}
                {#each ['edge', 'mark'] as part (part)}
                    <path
                        d={linePath(recentLines)}
                        class="recent {part}"
                        stroke-width={(town ? LANE : MARKER) + (part === 'edge' ? 6.6 : 5)}
                    ></path>
                {/each}
            {/if}

            {#each players as player (player.playerId)}
                {@const edges = animator.lines.get(player.playerId) ?? []}
                {#if edges.length > 0}
                    <g class="lines"
                        >{@render line(
                            linePath(edges),
                            player.playerId,
                            edges.map(segment).join(' ')
                        )}</g
                    >
                {/if}
            {/each}
            {#each animator.laying as lay (lay.key)}
                <g
                    class="lines"
                    {@attach animator.layer(lay.key, (along) => layingPath(lay, along))}
                >
                    {@render line(
                        layingPath(lay, lay.laid ? 0 : 1),
                        lay.playerId,
                        layingPath(lay, lay.laid ? 0 : 1)
                    )}
                </g>
            {/each}

            <!-- The second line must meet the first: the few streets it may take show as a dashed
                 line in the player's colour. The first may go on every street that is not dark
                 green, so it shows nothing more until a street is pointed at. -->
            {#key session.gameState}
                {#if mover !== undefined && drawable.size > 0}
                    {@const colors = colorsOf(mover)}
                    {#if secondLine}
                        {#each [...drawable] as edge (edge)}
                            <path
                                d={segment(edge)}
                                class="extension"
                                stroke={colors.line}
                                stroke-width={town ? LANE * 0.7 : MARKER * 0.8}
                                {@attach animator.mark}
                            ></path>
                        {/each}
                    {/if}
                    {#if hoveredEdge !== undefined}
                        <path
                            d={segment(hoveredEdge)}
                            class="line-preview"
                            stroke={colors.line}
                            stroke-width={town ? LANE : MARKER}
                        ></path>
                    {/if}
                {/if}
            {/key}
        </g>
        {#if recent.cell !== undefined}
            {@const lot = view.hexagon(recent.cell, 0.16)}
            <path d={dashedOutline(lot, 4.6, 2)} class="recent edge lot" stroke-width="3"></path>
            <path d={dashedOutline(lot, 3.6, 3)} class="recent mark lot" stroke-width="2"></path>
        {/if}
        {#if consideredCell !== undefined}
            {@const lot = pathOf(view.hexagon(consideredCell, 0.12))}
            <path d={lot} class="lot-hover edge"></path>
            <path d={lot} class="lot-hover"></path>
        {/if}

        <!-- Pieces join the board only once its pictures are decoded: one drawn while its image is
             on the way can stay blank on a phone. -->
        {#if ready}
            <g class="pieces" {@attach redrawWhenDecoded(sheet.url)}>
                {#each things as item (item.key)}
                    {#if item.kind === 'rider'}
                        {@render rider(item.lay, item.ride, item.leg)}
                    {:else}
                        {@const at = view.centre(item.cell)}
                        {@const stacked =
                            item.kind === 'building' && animator.stacking.has(item.building.id)}
                        {@const built =
                            town &&
                            item.kind === 'building' &&
                            animator.constructing.has(item.building.id)}
                        <g
                            transform="translate({round(at.x)} {round(at.y)})"
                            class="piece"
                            class:see-through={item.kind === 'building' &&
                                seeThrough.has(item.building.id)}
                            class:giving-way={item.kind === 'house' && changing.has(item.cell)}
                        >
                            <!-- Among discs and cubes, each piece's shadow lies apart, to stay on the board
                         as the piece is lifted. -->
                            {#if !town && !stacked}
                                <g {@attach animator.node(shadowKey(item.key))}>
                                    <LookImage
                                        {sheet}
                                        look={item.kind === 'house'
                                            ? DISC_SHADOW
                                            : cubesShadowLookOf(item.building)}
                                    />
                                </g>
                            {/if}
                            <g {@attach animator.node(item.key)}>
                                {#if item.kind === 'house'}
                                    {@render house(item.house)}
                                {:else if stacked && session.inPyramid(item.building)}
                                    {@render piling(item.building)}
                                {:else if stacked}
                                    {@render stacking(item.building)}
                                {:else if built}
                                    {@render construction(item.building)}
                                {:else}
                                    {@render building(item.building)}
                                {/if}
                            </g>
                            {#if view.topDown && !town && session.numbersOnBuildings && item.kind === 'building' && !stacked && !built && !animator.rising.has(item.building.id)}
                                {@render count(item.building)}
                            {/if}
                            {#if town && item.kind === 'house' && (animator.clearing.has(item.house.id) || animator.settling.has(item.house.id))}
                                {@render dust(item.key, SIGN_DUST)}
                            {:else if built}
                                {@render dust(item.key, TOWER_DUST)}
                            {/if}
                        </g>
                    {/if}
                {/each}
            </g>

            <!-- What taking the house pointed at, or picked, would build: buildings, and the houses
                 beside them, no longer to be taken. -->
            {#each ghosts as ghost (ghost.key)}
                {@const at = view.centre(ghost.cell)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                    {#if 'building' in ghost}
                        {@render building(ghost.building)}
                    {:else}
                        {@const color = houseColor(ghost.house.id)}
                        <LookImage
                            {sheet}
                            look={town ? houseLook(color, 'settled') : discLook(color, false)}
                        />
                    {/if}
                </g>
            {/each}
        {/if}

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
                        onclick={() => tapHouse(cell)}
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

    /* An iPhone may cut what lies past the svg's box, so every browser does: `view.frame` has the
       room. */
    .board {
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }

    .plate-shadow {
        fill: rgb(0 0 0 / 0.16);
    }

    .plate-shadow.near {
        fill: rgb(0 0 0 / 0.18);
    }

    .plate-under {
        fill: #b2d08a;
    }

    .plate-under.abstract {
        fill: #ddd6c2;
    }

    /* Outlined, to read over lawn, street and verge alike. */
    .count {
        text-anchor: middle;
        font-weight: 800;
        letter-spacing: 0;
        pointer-events: none;
    }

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
        stroke: rgb(255 255 250 / 0.7);
    }

    .lines path,
    .extension,
    .line-preview,
    .recent {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .lane-edge {
        stroke-opacity: 0.45;
    }

    /* Three dashes to a stretch, with half a gap at each end, so they fall alike from either. */
    .lane-dashes {
        stroke: #f4f1e8;
        stroke-opacity: 0.85;
        stroke-linecap: butt;
        stroke-dasharray: 4.2 3.498;
        stroke-dashoffset: 5.949;
    }

    .lane-slot {
        stroke-opacity: 0.5;
        stroke-linecap: butt;
    }

    /* A marker drawn on the card, a little darker where the ink pools at its edges, the card's
       grain showing through. */
    .marker-edge {
        stroke-opacity: 0.35;
    }

    .marker {
        stroke-opacity: 0.86;
    }

    .closed {
        fill: #7a9f55;
        fill-rule: evenodd;
        pointer-events: none;
    }

    .board.abstract .closed {
        fill: #93a64c;
    }

    .extension {
        stroke-dasharray: 2.4 3.2;
        stroke-linecap: butt;
        stroke-opacity: 0.85;
    }

    .line-preview {
        stroke-opacity: 0.6;
    }

    .recent.mark {
        stroke: var(--sc-recent);
    }

    .recent.edge {
        stroke: var(--sc-recent-edge);
    }

    .recent.lot {
        stroke-linecap: butt;
        stroke-linejoin: miter;
    }

    .through .lane-edge,
    .through .marker-edge {
        display: none;
    }

    .through .lane,
    .through .marker {
        stroke-opacity: var(--through);
    }

    .through .lane-dashes {
        stroke-opacity: calc(var(--through) * 0.85);
    }

    .through .lane-slot {
        stroke-opacity: calc(var(--through) * 0.5);
    }

    /* Cyan inside a thin black edge, to stand out from the lawn. */
    .lot-hover {
        fill: none;
        stroke: var(--sc-mark);
        stroke-width: 2.4;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .lot-hover.edge {
        stroke: #10151a;
        stroke-width: 3.8;
    }

    .ghost {
        opacity: 0.7;
        pointer-events: none;
    }

    .piece {
        transition: opacity 0.15s ease-out;
    }

    .see-through {
        opacity: 0.4;
    }

    .changing {
        fill: var(--sc-mark);
        fill-opacity: 0.55;
        pointer-events: none;
    }

    /* A house taken or settled in the preview, which shows what comes in its place. */
    .giving-way {
        opacity: 0;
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
