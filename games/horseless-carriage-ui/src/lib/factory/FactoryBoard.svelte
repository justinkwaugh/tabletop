<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { Attachment } from 'svelte/attachments'
    import { visualClientRect } from '@tabletop/frontend-components'
    import {
        FloorKind,
        brochuresOf,
        cellKey,
        draftLayout,
        emptyOrder,
        floorRect,
        indicatorId,
        stationRect,
        type Rect
    } from '@tabletop/horseless-carriage'
    import { FactoryArrivals } from '$lib/animators/factoryArrivals.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import FactoryKeys from './FactoryKeys.svelte'
    import FactoryPicture from './FactoryPicture.svelte'
    import FactoryTags from './FactoryTags.svelte'
    import {
        CELL,
        SIDE_TURNS,
        boundsOf,
        expansionRect,
        floorPose,
        outlineOf,
        scaled,
        sideTowards,
        stationPose,
        type Box
    } from './floorShape.js'
    import { placeTags } from './tags.js'
    import { needWords } from '$lib/words/buildWords.js'
    import { ground } from '$lib/images/files.js'
    import { stationArt } from '$lib/images/stationArt.js'

    // How large the board is drawn, for buttons that keep their size, and what of it is on screen,
    // measured from its own corner.
    let { scale, view }: { scale: number; view: Box } = $props()

    const session = getGameSession()
    const { works } = session

    const arrivals = new FactoryArrivals(session)
    const host = $derived(arrivals.host)
    const isEditing = $derived(session.isAtHome && works.building)
    // A plan that has been handed in lies there for its own player alone.
    const plan = $derived(
        isEditing ? works.shown : ((session.isAtHome ? host.order : undefined) ?? emptyOrder())
    )
    const layout = $derived(draftLayout(host.factory, plan))
    const brochures = $derived(brochuresOf(session.gameState, host, layout))

    const floors = $derived(host.factory.floors.map(floorRect))
    const room = $derived(isEditing && works.expansionRoom.length > 0)
    const bounds = $derived(
        boundsOf(
            [
                ...floors,
                ...(plan.expansion ? [expansionRect(plan.expansion)] : []),
                ...(room ? works.expansionRoom.map(expansionRect) : [])
            ],
            0.6
        )
    )

    /** Where the corner of the drawing lies, which moves as the floor grows. */
    export function corner(): Point {
        return { x: bounds.x, y: bounds.y }
    }

    const chosenRect: Rect | undefined = $derived.by(() => {
        if (!isEditing) return undefined
        return works.chosen && stationRect(works.chosen)
    })
    const marked = (ids: ReadonlySet<string>): Rect[] =>
        isEditing ? layout.pieces.filter(({ id }) => ids.has(id)).map(({ rect }) => rect) : []
    const faulty = $derived(marked(works.faulty))
    const unfinished = $derived(marked(works.unfinished))
    const freshIds = $derived(
        new Set([...plan.stations.map(({ id }) => id), ...plan.indicators.map(indicatorId)])
    )
    const isWiring = $derived(isEditing && works.tool?.kind === 'arrow')

    // On a small floor only the chosen piece says what it waits for.
    const tags = $derived.by(() => {
        if (!isEditing || isWiring || works.isHolding) return []
        const boxes = new Map(layout.pieces.map(({ id, rect }) => [id, scaled(rect)]))
        const needs = [...works.needs].flatMap(([id, problem]) => {
            const station = layout.station(id)
            const box = boxes.get(id)
            if (!station || !box || (session.compact && id !== works.chosen?.id)) return []
            return [{ id, box, text: needWords(problem, station.type) }]
        })
        return placeTags(needs, boxes, bounds, scale)
    })

    let board: SVGSVGElement | undefined = $state()

    function pointAt({ clientX, clientY }: { clientX: number; clientY: number }): Point {
        if (!board) throw Error('The board is not on screen')
        const { left, top, width, height } = visualClientRect(board)
        return {
            x: (bounds.x + ((clientX - left) / width) * bounds.width) / CELL,
            y: (bounds.y + ((clientY - top) / height) * bounds.height) / CELL
        }
    }

    // A piece being dragged moves instead of the view, which listens on an element around this one.
    const holdStill: Attachment<SVGSVGElement> = (node) => {
        const keep = (event: MouseEvent | TouchEvent) => {
            if (event instanceof MouseEvent) {
                if (event.button === 0 && works.isDraggable(pointAt(event))) event.stopPropagation()
                return
            }
            const [touch, ...others] = event.touches
            if (others.length > 0 || !works.isDraggable(pointAt(touch))) return
            event.stopPropagation()
            event.preventDefault()
        }
        node.addEventListener('mousedown', keep)
        node.addEventListener('touchstart', keep, { passive: false })
        return () => {
            node.removeEventListener('mousedown', keep)
            node.removeEventListener('touchstart', keep)
        }
    }

    const lendFloor: Attachment<SVGSVGElement> = (node) => {
        works.floorAt = ({ x, y }) =>
            node.contains(document.elementFromPoint(x, y))
                ? pointAt({ clientX: x, clientY: y })
                : undefined
        return () => (works.floorAt = undefined)
    }

    let pressed: { at: Point; screen: Point; grabbed: boolean; pointerId: number } | undefined
    const SLACK = 6

    function down(event: PointerEvent) {
        if (!isEditing || event.button !== 0 || !event.isPrimary) return
        const at = pointAt(event)
        pressed = {
            at,
            screen: { x: event.clientX, y: event.clientY },
            grabbed: false,
            pointerId: event.pointerId
        }
    }

    function move(event: PointerEvent) {
        if (!isEditing) return
        const at = pointAt(event)
        if (event.pointerType === 'mouse') works.aim = at
        if (!pressed || pressed.pointerId !== event.pointerId) return
        const { x, y } = pressed.screen
        if (Math.hypot(event.clientX - x, event.clientY - y) < SLACK && !pressed.grabbed) return
        if (!pressed.grabbed) {
            if (!works.isDraggable(pressed.at)) {
                pressed = undefined
                return
            }
            pressed.grabbed = true
            board?.setPointerCapture(event.pointerId)
            works.grab(pressed.at)
        }
        works.dragTo(at)
    }

    function up(event: PointerEvent) {
        const press = pressed
        pressed = undefined
        if (!press || !isEditing) return
        if (press.grabbed) works.release()
        else works.press(pointAt(event))
    }

    function cancel() {
        if (pressed?.grabbed) works.letGo()
        pressed = undefined
    }

    const ghost = $derived(isEditing ? works.ghost : undefined)
</script>

<div>
    <svg
        bind:this={board}
        class="factory"
        class:editing={isEditing}
        viewBox="{bounds.x} {bounds.y} {bounds.width} {bounds.height}"
        width={bounds.width}
        height={bounds.height}
        role="group"
        aria-label="Factory floor"
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={cancel}
        onpointerleave={() => (works.aim = undefined)}
        {@attach holdStill}
        {@attach lendFloor}
        {@attach arrivals.attach}
    >
        {#snippet laid()}
            {#if room}
                <path class="room" d={outlineOf(works.expansionRoom.map(expansionRect))}></path>
            {/if}
            {#if plan.expansion}
                {@const pose = floorPose({ kind: FloorKind.Expansion, ...plan.expansion })}
                <image
                    class="extension"
                    href={ground.factoryFloorAddonA}
                    transform={pose.transform}
                    width={pose.width}
                    height={pose.height}
                ></image>
                {@const box = scaled(expansionRect(plan.expansion))}
                <rect
                    class="extension-edge"
                    class:chosen={isEditing && works.tool?.kind === 'expansion'}
                    x={box.x + 1.5}
                    y={box.y + 1.5}
                    width={box.width - 3}
                    height={box.height - 3}
                ></rect>
            {/if}
            {#if isEditing && works.floorGhost}
                {@const pose = floorPose({ kind: FloorKind.Expansion, ...works.floorGhost })}
                {@const box = scaled(expansionRect(works.floorGhost))}
                <g class="ghost" data-floor-ghost>
                    <image
                        href={ground.factoryFloorAddonA}
                        transform={pose.transform}
                        width={pose.width}
                        height={pose.height}
                    ></image>
                    <rect
                        class="extension-edge"
                        x={box.x + 1.5}
                        y={box.y + 1.5}
                        width={box.width - 3}
                        height={box.height - 3}
                    ></rect>
                </g>
            {/if}
            {#if works.tool?.kind === 'arrow' && works.chosen && isEditing}
                {@const { dimension } = works.tool}
                {#each works.arrowCells as cell (cellKey(cell))}
                    <g class="spot" transform="translate({cell.x * CELL} {cell.y * CELL})">
                        <rect x="3" y="3" width={CELL - 6} height={CELL - 6}></rect>
                        <path
                            d="M11 10H20.5L30 20 20.5 30H11L17 20Z"
                            transform="rotate({SIDE_TURNS[sideTowards(cell, works.chosen)]} 20 20)"
                            fill="var(--hc-{dimension})"
                        ></path>
                    </g>
                {/each}
            {/if}
        {/snippet}

        <FactoryPicture
            factory={layout.factory}
            brand={host.brand}
            {brochures}
            planned={freshIds}
            dimmed={isWiring ? (id) => id !== works.chosen?.id && !freshIds.has(id) : undefined}
            under={laid}
        />

        {#if unfinished.length > 0}
            <path class="unfinished" d={outlineOf(unfinished)}></path>
        {/if}
        {#each faulty as rect, index (index)}
            {@const box = scaled(rect)}
            <rect
                class="fault"
                x={box.x + 2}
                y={box.y + 2}
                width={box.width - 4}
                height={box.height - 4}
            ></rect>
        {/each}
        {#if ghost}
            {@const { href, quarters } = stationArt(
                ghost.type,
                host.brand,
                ghost.placement.mirrored
            )}
            {@const pose = stationPose({ type: ghost.type, ...ghost.placement }, quarters)}
            <g class="ghost">
                <image {href} transform={pose.transform} width={pose.width} height={pose.height}
                ></image>
            </g>
        {/if}
        {#if chosenRect}
            {@const box = scaled(chosenRect)}
            <rect class="chosen" x={box.x} y={box.y} width={box.width} height={box.height}></rect>
        {/if}
        <FactoryTags {tags} {scale} />
    </svg>
    {#if isEditing && !works.isHolding && !works.carried && view.width > 0}
        <!-- The wall is no part of the drawing: iPhones cut off what an SVG paints past its own edge. -->
        <svg
            class="wall"
            viewBox="{bounds.x + view.x} {bounds.y + view.y} {view.width} {view.height}"
            width={view.width}
            height={view.height}
            style:left="{view.x}px"
            style:top="{view.y}px"
        >
            <FactoryKeys
                {scale}
                view={{ ...view, x: bounds.x + view.x, y: bounds.y + view.y }}
                {tags}
            />
        </svg>
    {/if}
</div>

<style>
    div {
        position: relative;
    }

    svg {
        display: block;
        overflow: hidden;
        user-select: none;
        -webkit-touch-callout: none;
    }

    .wall {
        position: absolute;
        pointer-events: none;
    }

    .editing {
        cursor: pointer;
    }

    .unfinished {
        fill: none;
        stroke: var(--hc-waits);
        stroke-width: 6;
        stroke-dasharray: 7 6;
        pointer-events: none;
    }

    .fault {
        fill: rgb(178 58 23 / 0.22);
        stroke: #ff6d3d;
        stroke-width: 5;
        pointer-events: none;
    }

    .chosen {
        fill: none;
        stroke: var(--hc-pick);
        stroke-width: 7;
        pointer-events: none;
    }

    .ghost {
        opacity: 0.72;
        pointer-events: none;
    }

    /* Neutral, as red is for what is wrong. */
    .spot rect {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 2;
    }

    .spot path {
        stroke: var(--hc-ink);
        stroke-width: 2.5;
        stroke-linejoin: round;
    }

    @media (hover: hover) {
        .spot:hover rect {
            fill: var(--hc-pick);
        }
    }

    .extension-edge {
        fill: none;
        stroke: var(--hc-cream);
        stroke-width: 4;
        stroke-dasharray: 11 6;
    }

    .extension-edge.chosen {
        stroke: var(--hc-pick);
        stroke-dasharray: none;
        stroke-width: 7;
    }

    .room {
        fill: none;
        stroke: var(--hc-on);
        stroke-width: 3;
        stroke-dasharray: 5 8;
    }
</style>
