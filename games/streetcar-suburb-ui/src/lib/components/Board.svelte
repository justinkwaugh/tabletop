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
    import {
        CELL,
        LABEL_SIZE,
        round,
        pathOf,
        SHADOW_SHIFT,
        roundedPathOf
    } from '$lib/board/view.js'
    import {
        boardLook,
        buildingLook,
        buildingShadowLook,
        CUBE,
        cubeLook,
        DISC_SHADOW,
        discLook,
        houseLook,
        lookSheetOf,
        lookViewOf,
        PROJECTIONS,
        signLook,
        stackLook,
        stackShadowLook,
        stackVariant
    } from '$lib/board/looks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded, redrawWhenDecoded } from '$lib/board/decodedImages.svelte.js'
    import { edgeTarget, runs } from '$lib/board/shapes.js'
    import { PIECE_COLORS, lineColors, shadeOf, transitOf } from '$lib/board/palette.js'
    import { cyclist } from '$lib/board/cyclist.js'
    import { recentTurn } from '$lib/history/lastTurn.js'
    import { DRAWN, LOT_CORNER, STREET_HALF, TOWN_SCALE } from '$lib/board/townSizes.js'
    import {
        BoardAnimator,
        buildingKey,
        DUST_PUFFS,
        dustKey,
        houseKey,
        partKey,
        pavingKey,
        shadowKey,
        signKey,
        tramKey,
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
    // A building's count, set ten times larger inside scale(0.1): small text is snapped to whole
    // pixels on phones and drifts off its face.
    const countSize = $derived((town ? 0.24 : 0.2) * CELL * 10)
    // How far the roof's false front and parapet rise over the top storey.
    const ROOF = 0.18 * TOWN_SCALE
    const BLOCK = DRAWN.block
    // A block `level` storeys up: its walls show below the floor going on, that floor's slab over
    // them; past the top storey the roof goes on as the slab goes. Its shadow passes from each
    // storey's to the next's as it rises.
    function buildTo(element: SVGGElement, height: number, level: number) {
        const { depth, rise } = projection
        const walls = BLOCK.wallsAt(Math.min(level, height)) * rise * CELL
        const deck = 2 * BLOCK.halfDepth * depth * CELL
        const roof = Math.max(0, level - height) * (deck + ROOF * rise * CELL)
        const front = (BLOCK.halfDepth + BLOCK.forward) * depth * CELL
        const cut = level <= 0 ? CELL : front - walls - roof
        element.querySelector('.cut')?.setAttribute('y', String(round(cut)))
        element.querySelectorAll('.shade').forEach((shade, k) => {
            const storeys = k + 1
            const passing = storeys < height && level > storeys ? 1 - (level - storeys) : 1
            const shown = Math.min(passing, level - storeys + 1)
            shade.setAttribute('opacity', String(round(Math.min(1, Math.max(0, shown)))))
        })
        const slab = element.querySelector('.slab')
        slab?.setAttribute('transform', `translate(0 ${round(front - walls - deck)})`)
        slab?.setAttribute('opacity', String(level <= 0 ? 0 : Math.min(1, height + 1 - level)))
    }
    // A lot being paved: its kerb laid right round it, and asphalt poured out from its middle to the
    // kerb.
    function paveTo(element: SVGGElement, cell: Cell, at: number) {
        const laid = Math.min(1, at / 0.65)
        const poured = Math.max(0, (at - 0.3) / 0.7)
        for (const kerb of element.querySelectorAll('.kerb')) {
            kerb.setAttribute('stroke-dasharray', `${round(laid)} 1`)
        }
        const { x, y } = view.centre(cell)
        element
            .querySelector('.poured')
            ?.setAttribute(
                'transform',
                `translate(${round(x)} ${round(y)}) scale(${round(poured)}) translate(${round(-x)} ${round(-y)})`
            )
    }
    // A planned house as it is built once its sign is off the lot: 0 to 1, its timber frame goes up;
    // 1 to 2, its walls and then its roof close over the frame from the foot up; 2 to 3, its garden
    // spreads out from it, the lot's hexagon, raised at the back by the hedge's height, reaching past
    // the hedge and its shadow when it is done.
    const GARDEN_REACH = 0.64 * TOWN_SCALE
    // From the house's front at its foot to the back of its ridge, in space widths on the ground and
    // up.
    const HOME = { front: 0.24, back: 0.2, top: 0.36 }
    function homeTo(element: SVGGElement, at: number) {
        const { depth, rise } = projection
        const share = (from: number) => Math.min(1, Math.max(0, at - from))
        const foot = HOME.front * depth * CELL
        const height = foot + (HOME.back * depth + HOME.top * rise) * CELL
        const cutTo = (clip: string, shown: number) =>
            element.querySelector(clip)?.setAttribute('y', String(round(foot - height * shown)))
        cutTo('.frame-cut', share(0))
        cutTo('.house-cut', share(1))
        element.querySelector('.frame')?.setAttribute('opacity', at >= 2 ? '0' : '1')
        const shade = 0.5 * share(0) + 0.5 * share(1)
        element.querySelector('.shade')?.setAttribute('opacity', String(round(shade)))
        const garden = share(2)
        const r = garden === 0 ? 0 : (0.12 + (GARDEN_REACH - 0.12) * garden) * CELL
        const points = Array.from({ length: 6 }, (_, k) => {
            const angle = Math.PI / 2 + (k * Math.PI) / 3
            const back =
                garden > 0 && Math.sin(angle) > 0.1 ? 1.5 * DRAWN.hedgeHeight * rise * CELL : 0
            return { x: r * Math.cos(angle), y: -r * Math.sin(angle) * depth - back }
        })
        element.querySelector('.spread')?.setAttribute('d', pathOf(points))
    }
    // The dust where a sign's posts come out of the ground, about the foot of each in turn.
    const DUST = Array.from({ length: DUST_PUFFS }, (_, k) => {
        const post = k % 2 === 0 ? -0.14 : 0.14
        const aside = (Math.floor(k / 2) - 0.5) * 0.09
        return {
            x: (post + aside) * TOWN_SCALE,
            y: -0.07 * TOWN_SCALE,
            r: (0.055 + (k % 3) * 0.012) * TOWN_SCALE
        }
    })

    // The streetcar riding a stretch as it is laid, in space widths: a body in the line's colour,
    // a band of windows, a roof in the line's colour with a pale clerestory down it, and a trolley
    // pole trailing up from it to the wire. It is drawn from the corner it sets off from, its sides
    // where they face the viewer.
    const TRAM = {
        length: 0.34,
        width: 0.11,
        floor: 0.025,
        waist: 0.075,
        eaves: 0.135,
        roof: 0.155,
        pole: 0.14
    }
    const GLASS = '#3a4856'
    const CLERESTORY = '#ece6d6'
    type Face = { points: string; fill: string }
    // A stretch's directions, along it and across it, and where a point beside its first corner is
    // drawn, from that corner.
    function stretchFrame(lay: Laying) {
        const [a, b] = TOWN.edgeCorners(lay.edge)
        const from = TOWN.corners[lay.from].at
        const to = TOWN.corners[lay.from === a ? b : a].at
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        const u = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
        const n = { x: -u.y, y: u.x }
        const origin = view.at(from.x, from.y)
        // A point `along` the way and `across` it, `height` up.
        const point = (along: number, across: number, height: number) => {
            const p = view.at(
                from.x + u.x * along + n.x * across,
                from.y + u.y * along + n.y * across,
                height
            )
            return { x: p.x - origin.x, y: p.y - origin.y }
        }
        return { u, n, point }
    }
    function tramShape(lay: Laying): { faces: Face[]; pole: string } {
        const colors = colorsOf(lay.playerId)
        const frame = stretchFrame(lay)
        const { u, n } = frame
        const point = (along: number, across: number, height: number) => {
            const p = frame.point(along, across, height)
            return `${round(p.x)},${round(p.y)}`
        }
        const l = TRAM.length / 2
        const w = TRAM.width / 2
        const corners = [
            [l, -w],
            [l, w],
            [-l, w],
            [-l, -w]
        ]
        const faces: Face[] = []
        // The sides between two heights that face the viewer, who looks from where plan y is least.
        const sides = (bottom: number, top: number, color: string) => {
            corners.forEach(([a0, c0], k) => {
                const [a1, c1] = corners[(k + 1) % 4]
                const outAlong = Math.sign(a0 + a1)
                const outAcross = Math.sign(c0 + c1)
                const out = {
                    x: u.x * outAlong + n.x * outAcross,
                    y: u.y * outAlong + n.y * outAcross
                }
                if (out.y > -0.05) return
                const facing = Math.min(1, -out.y + 0.25 * out.x)
                faces.push({
                    points: [
                        point(a0, c0, bottom),
                        point(a1, c1, bottom),
                        point(a1, c1, top),
                        point(a0, c0, top)
                    ].join(' '),
                    fill: shadeOf(color, faceShade(facing))
                })
            })
        }
        const top = (along: number, across: number, height: number, fill: string) =>
            faces.push({
                points: [
                    point(-along, -across, height),
                    point(along, -across, height),
                    point(along, across, height),
                    point(-along, across, height)
                ].join(' '),
                fill
            })
        sides(TRAM.floor, TRAM.waist, colors.line)
        sides(TRAM.waist, TRAM.eaves, GLASS)
        sides(TRAM.eaves, TRAM.roof, colors.lane)
        top(l, w, TRAM.roof, colors.line)
        top(l * 0.7, w * 0.4, TRAM.roof, CLERESTORY)
        const pole = `M${point(-l * 0.2, 0, TRAM.roof)} L${point(-l * 1.05, 0, TRAM.roof + TRAM.pole)}`
        return { faces, pole }
    }
    // The streetcar, or the cyclist, `at` along: 0 to 1 riding the stretch with the lane's head, fading in as it sets
    // off; 1 to 2 stopped at its end, fading away.
    function tramTo(element: SVGGElement, lay: Laying, at: number) {
        const [a, b] = TOWN.edgeCorners(lay.edge)
        const from = view.corner(lay.from)
        const to = view.corner(lay.from === a ? b : a)
        const along = Math.min(at, 1)
        const x = from.x + (to.x - from.x) * along
        const y = from.y + (to.y - from.y) * along
        element.setAttribute('transform', `translate(${round(x)} ${round(y)})`)
        const opacity = at > 1 ? 2 - at : Math.min(1, at / 0.15)
        element.setAttribute('opacity', String(round(Math.max(0, opacity))))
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
        | { kind: 'tram'; key: string; lay: Laying; depth: number }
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
            ...animator.laying
                .filter((lay) => lay.tram)
                .map((lay): Thing => ({
                    kind: 'tram',
                    key: tramKey(lay.key),
                    lay,
                    depth: edgeDepth(lay.edge)
                }))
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

    // Widths in board units. In the town the line is a lane set into the middle of the street; on
    // the printed board, a marker line along the grid.
    const LANE = 0.095 * CELL
    // A building's forecourt covers its lot's lawn to the edge, inside a low kerb. The kerb stands
    // proud as three strokes: its pale top, its front showing straight below that, and its shade
    // falling away from the sun; and it shades the asphalt inside its near edges, which the rest is
    // drawn a little off. The front is not shifted along any edge, or that edge would look flat.
    // The corners are the lawn's: a hexagon's corner of radius r starts r × tan 30° along its edge.
    const KERB = {
        width: 0.03 * CELL,
        corner: LOT_CORNER / 2 / (0.5 - STREET_HALF),
        relief: 0.016 * CELL
    }
    const kerbShift = $derived(
        (across: number, down: number) =>
            `translate(${round(KERB.relief * across)} ${round(KERB.relief * down * view.tilt)})`
    )
    const MARKER = 0.11 * CELL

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

    // A building under a mouse or pen fades a little, so the streets and lines behind it show
    // through. Its picture's box, from its top down to the front of its lot.
    let pointer: Point | undefined = $state()
    function boardPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point | undefined {
        const ctm = svg.getScreenCTM()
        if (ctm === null) return undefined
        const at = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
        return { x: at.x, y: at.y }
    }
    function track(event: PointerEvent) {
        const svg = event.currentTarget as SVGSVGElement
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

    // On a phone, a finger held still on a building does the same until it lifts, and the tap it
    // ends in chooses nothing. A press held where no building stands is an ordinary tap.
    const HOLD = { delay: 350, slop: 8 }
    let press: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined
    let held = false
    function pressDown(event: PointerEvent) {
        letGo()
        held = false
        if (event.pointerType !== 'touch' || !event.isPrimary) return
        const svg = event.currentTarget as SVGSVGElement
        const { clientX, clientY } = event
        press = {
            x: clientX,
            y: clientY,
            timer: setTimeout(() => {
                press = undefined
                pointer = boardPoint(svg, clientX, clientY)
                held = seeThrough.size > 0
                if (!held) pointer = undefined
            }, HOLD.delay)
        }
    }
    function pressUp(event: PointerEvent) {
        if (event.pointerType !== 'touch') return
        letGo()
        if (held) pointer = undefined
    }
    function pressCancel() {
        letGo()
        held = false
        pointer = undefined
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
        return town
            ? buildingLook(item.color, item.height)
            : stackLook(item.color, item.height, stackVariant(item.id))
    }
</script>

{#snippet house(item: House)}
    {@const color = houseColor(item.id)}
    {@const isSettled = settled.has(item.cell)}
    {#if town && animator.settling.has(item.id)}
        {@render homeGoingUp(item)}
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

<!-- A house the town settles: its sign is pulled up, its frame goes up and is closed in over its
     shadow, each shown below a line that rises, and its garden and hedge spread out from it over the
     lawn, the settled picture shown through a hexagon that grows. The animator moves them. -->
{#snippet homeGoingUp(item: House)}
    {@const color = houseColor(item.id)}
    {@const key = houseKey(item)}
    {@const clipId = `${uid}-home-${item.id}`}
    <g {@attach animator.stage(key, homeTo)}>
        {#each ['frame', 'house'] as part (part)}
            <clipPath id="{clipId}-{part}">
                <rect class="{part}-cut" x={-CELL} y={CELL} width={2 * CELL} height={2 * CELL}
                ></rect>
            </clipPath>
        {/each}
        <clipPath id="{clipId}-garden"><path class="spread" d=""></path></clipPath>
        <g class="shade" opacity="0"><LookImage {sheet} look={houseLook(color, 'shadow')} /></g>
        <g class="frame" clip-path="url(#{clipId}-frame)">
            <LookImage {sheet} look={houseLook(color, 'frame')} />
        </g>
        <g clip-path="url(#{clipId}-house)">
            <LookImage {sheet} look={houseLook(color, 'bare')} />
        </g>
        <g clip-path="url(#{clipId}-garden)">
            <LookImage {sheet} look={houseLook(color, 'settled')} />
        </g>
    </g>
    <g {@attach animator.node(signKey(key))}><LookImage {sheet} look={signLook(color)} /></g>
{/snippet}

<!-- Seen straight down a stack's or a block's sides show as thin bands, so its top carries its count. -->
{#snippet count(item: Building)}
    {@const top = town
        ? (BLOCK.wallsAt(item.height) * projection.rise + BLOCK.roofMiddle - BLOCK.forward) * CELL
        : item.height * CUBE * projection.rise * CELL}
    <text
        class={['count', { painted: town }]}
        transform="translate(0 {round(-top)}) scale(0.1)"
        dy={countSize * 0.35}
        font-size={countSize}
        fill={PIECE_COLORS[item.color].ink}>{item.height}</text
    >
{/snippet}

{#snippet building(item: Building)}
    {#if town}<LookImage {sheet} look={buildingShadowLook(item.height)} />{/if}
    <LookImage {sheet} look={buildingLookOf(item)} />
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
        </g>
    {/each}
    {#each levels as level (level)}
        <g opacity="0" {@attach animator.node(partKey(key, 'cube', level))}>
            <LookImage {sheet} look={cubeLook(item.color, variant, level)} />
        </g>
    {/each}
{/snippet}

<!-- A block going up a storey at a time: the block drawn below a line that rises, and the slab of
     the floor going on at the line; under it, the shadow of each count of storeys in turn. The
     animator moves them. -->
{#snippet construction(item: Building)}
    {@const clipId = `${uid}-build-${item.id}`}
    {@const half = (BLOCK.halfWidth + 0.012) * CELL}
    {@const deck = round(2 * BLOCK.halfDepth * projection.depth * CELL)}
    <g
        {@attach animator.stage(buildingKey(item), (element, level) =>
            buildTo(element, item.height, level)
        )}
    >
        <clipPath id={clipId}>
            <rect class="cut" x={-CELL} y={CELL} width={2 * CELL} height={3 * CELL}></rect>
        </clipPath>
        {#each { length: item.height } as _, k (k)}
            <g class="shade" opacity="0"><LookImage {sheet} look={buildingShadowLook(k + 1)} /></g>
        {/each}
        <g clip-path="url(#{clipId})"><LookImage {sheet} look={buildingLookOf(item)} /></g>
        <g class="slab" opacity="0">
            <rect class="deck" x={-half} y={0} width={2 * half} height={deck}></rect>
            <rect
                class="slab-edge"
                x={-half}
                y={deck}
                width={2 * half}
                height={round(0.03 * projection.rise * CELL) + 1}
            ></rect>
        </g>
    </g>
{/snippet}

<!-- A building lot's paving inside its kerb, the kerb measured as one so it can be laid round. -->
{#snippet forecourt(cell: Cell)}
    {@const d = roundedPathOf(view.hexagon(cell, STREET_HALF), KERB.corner)}
    <g class="poured">
        <path {d} class="shaded-asphalt"></path>
        <path {d} class="asphalt" transform={kerbShift(1.6, -1.8)}></path>
    </g>
    <path
        {d}
        class="kerb far"
        pathLength="1"
        stroke-width={KERB.width}
        transform={kerbShift(1, -0.5)}
    ></path>
    <path
        {d}
        class="kerb near"
        pathLength="1"
        stroke-width={KERB.width}
        transform={kerbShift(0, 1.2)}
    ></path>
    <path {d} class="kerb" pathLength="1" stroke-width={KERB.width}></path>
{/snippet}

<!-- The puffs of dust a sign pulled up raises. -->
{#snippet dust(key: string)}
    {#each DUST as puff, k (k)}
        <g transform="translate({round(puff.x * CELL)} {round(-puff.y * projection.depth * CELL)})">
            <g opacity="0" {@attach animator.node(dustKey(key, k))}>
                <circle r={round(puff.r * CELL)} class="dust"></circle>
            </g>
        </g>
    {/each}
{/snippet}

<!-- A streetcar, or a cyclist on a bike path, riding a stretch as it is laid; the animator moves
     it. -->
{#snippet tram(lay: Laying)}
    <g
        class="tram"
        opacity="0"
        {@attach animator.stage(tramKey(lay.key), (element, at) => tramTo(element, lay, at))}
    >
        {#if transitOf(session.colorOf(lay.playerId)) === 'bike'}
            {@const rider = cyclist(stretchFrame(lay).point)}
            <path d={rider.wheels} class="bike wheels"></path>
            <path d={rider.frame} class="bike frame"></path>
            <path d={rider.limbs} class="bike limbs"></path>
            <path d={rider.body} class="bike body-edge"></path>
            <path d={rider.body} class="bike body" stroke={colorsOf(lay.playerId).light}></path>
            <circle cx={round(rider.head.x)} cy={round(rider.head.y)} r="1.8" class="helmet"
            ></circle>
        {:else}
            {@const shape = tramShape(lay)}
            {#each shape.faces as face, k (k)}
                <polygon points={face.points} fill={face.fill}></polygon>
            {/each}
            <path d={shape.pole} class="trolley-pole"></path>
        {/if}
    </g>
{/snippet}

<!-- `stretches` is the same line with each stretch a path of its own, where a bike path's dashes
     start afresh, so they keep their places as the line grows. -->
{#snippet line(d: string, playerId: string, stretches: string)}
    {@const colors = colorsOf(playerId)}
    {#if town}
        <!-- A lane set into the street: down its middle a streetcar's slot for the wheels, or a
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
        onclickcapture={swallow}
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
                    ? shadeOf('#8d7f66', faceShade(face.facing))
                    : shadeOf('#c9bfa9', faceShade(face.facing))}
                class="plate-face"
            ></path>
        {/each}
        <path d={view.plate} class="plate-under" class:abstract={!town}></path>
        {#if isDecoded(groundUrl)}
            {#key groundUrl}
                <image
                    href={groundUrl}
                    x={view.plateBox.x}
                    y={view.plateBox.y}
                    width={view.plateBox.width}
                    height={view.plateBox.height}
                    preserveAspectRatio="none"
                ></image>
            {/key}
        {/if}

        <!-- In the town each building stands on a paved forecourt, its lot no longer lawn, so a
             building reads apart from the houses as a cube does from a disc. It is laid before the
             building goes up, or fades in with it where a step has no action. -->
        {#if town && ready}
            {#each things as item (item.key)}
                {#if item.kind === 'building'}
                    {#if animator.constructing.has(item.building.id)}
                        <g
                            {@attach animator.stage(pavingKey(item.key), (element, at) =>
                                paveTo(element, item.cell, at)
                            )}
                        >
                            {@render forecourt(item.cell)}
                        </g>
                    {:else}
                        <g {@attach animator.node(shadowKey(item.key))}>
                            {@render forecourt(item.cell)}
                        </g>
                    {/if}
                {/if}
            {/each}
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
            <!-- The other player's last turn: its lines lit underneath. -->
            {#if recentLines.length > 0}
                <path
                    d={linePath(recentLines)}
                    class="recent-glow"
                    stroke-width={(town ? LANE : MARKER) + 5}
                ></path>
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
                 line in the player's colour. The first may go almost anywhere, so it shows nothing
                 until a street is pointed at. -->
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
            <path d={pathOf(view.hexagon(recent.cell, 0.16))} class="recent-lot"></path>
        {/if}
        {#if hoveredCell !== undefined}
            <path d={pathOf(view.hexagon(hoveredCell, 0.14))} class="lot-hover"></path>
        {/if}

        <!-- Pieces join the board only once its pictures are decoded: one drawn while its image is
             on the way can stay blank on a phone. -->
        {#if ready}
            <g class="pieces" {@attach redrawWhenDecoded(sheet.url)}>
                {#each things as item (item.key)}
                    {#if item.kind === 'tram'}
                        {@render tram(item.lay)}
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
                        >
                            <!-- Among discs and cubes, each piece's shadow lies apart, to stay on the board
                         as the piece is lifted. -->
                            {#if !town && !stacked}
                                <g {@attach animator.node(shadowKey(item.key))}>
                                    <LookImage
                                        {sheet}
                                        look={item.kind === 'house'
                                            ? DISC_SHADOW
                                            : stackShadowLook(
                                                  item.building.color,
                                                  item.building.height,
                                                  stackVariant(item.building.id)
                                              )}
                                    />
                                </g>
                            {/if}
                            <g {@attach animator.node(item.key)}>
                                {#if item.kind === 'house'}
                                    {@render house(item.house)}
                                {:else if stacked}
                                    {@render stacking(item.building)}
                                {:else if built}
                                    {@render construction(item.building)}
                                {:else}
                                    {@render building(item.building)}
                                {/if}
                            </g>
                            {#if view.topDown && item.kind === 'building' && !stacked && !built && !animator.rising.has(item.building.id)}
                                {@render count(item.building)}
                            {/if}
                            {#if town && item.kind === 'house' && (animator.clearing.has(item.house.id) || animator.settling.has(item.house.id))}
                                {@render dust(item.key)}
                            {/if}
                        </g>
                    {/if}
                {/each}
            </g>

            <!-- What taking the hovered house would build. -->
            {#each preview as item (item.cell)}
                {@const at = view.centre(item.cell)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                    {@render building(item)}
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
        -webkit-touch-callout: none;
    }

    .plate-shadow {
        fill: rgb(0 0 0 / 0.16);
    }

    .plate-shadow.near {
        fill: rgb(0 0 0 / 0.18);
    }

    .plate-under {
        fill: #bcd58a;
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

    /* Painted on a block's roof in the game's display letters. */
    .count.painted {
        font-family: var(--sc-display);
        font-weight: 400;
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
    .recent-glow {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .lane-edge {
        stroke-opacity: 0.45;
    }

    .tram polygon {
        stroke: #2b2b2b;
        stroke-width: 0.35;
        stroke-linejoin: round;
    }

    .trolley-pole {
        fill: none;
        stroke: #2b2b2b;
        stroke-width: 0.6;
        stroke-linecap: round;
    }

    .bike {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .wheels {
        stroke: #26272b;
        stroke-width: 0.95;
    }

    .frame {
        stroke: #f4f1e8;
        stroke-width: 1;
    }

    .limbs {
        stroke: #3a3140;
        stroke-width: 1.2;
    }

    .body-edge {
        stroke: #26272b;
        stroke-width: 3.2;
    }

    .body {
        stroke-width: 2.3;
    }

    .helmet {
        fill: #f4f1e8;
        stroke: #26272b;
        stroke-width: 0.4;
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

    .extension {
        stroke-dasharray: 2.4 3.2;
        stroke-linecap: butt;
        stroke-opacity: 0.85;
    }

    .line-preview {
        stroke-opacity: 0.6;
    }

    .recent-glow {
        stroke: var(--sc-recent);
        stroke-opacity: 0.55;
    }

    .recent-lot,
    .lot-hover {
        fill: none;
        pointer-events: none;
    }

    .slab {
        pointer-events: none;
    }

    .deck {
        fill: #cdc7bb;
    }

    .slab-edge {
        fill: #8e877a;
    }

    .dust {
        fill: #d8cdb4;
        pointer-events: none;
    }

    .shaded-asphalt {
        fill: #5c5955;
    }

    .asphalt {
        fill: #7a7772;
    }

    .kerb {
        fill: none;
        stroke: #b3aea4;
        stroke-linejoin: round;
    }

    .kerb.far {
        stroke: #4f4c49;
    }

    .kerb.near {
        stroke: #dbd6ca;
    }

    .recent-lot {
        stroke: var(--sc-recent);
        stroke-width: 1.6;
        stroke-dasharray: 3.5 2.5;
    }

    .lot-hover {
        stroke: var(--sc-mark);
        stroke-width: 1.6;
    }

    .ghost {
        opacity: 0.55;
        pointer-events: none;
    }

    .piece {
        transition: opacity 0.15s ease-out;
    }

    .see-through {
        opacity: 0.4;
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
