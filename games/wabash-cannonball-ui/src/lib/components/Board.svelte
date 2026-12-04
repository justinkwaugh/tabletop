<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import { MapTags } from '$lib/utils/mapTags.svelte.js'
    import type { BoardRect } from '$lib/utils/pickFocus.js'
    import GroundLayer from './board/GroundLayer.svelte'
    import MapKey from './board/MapKey.svelte'
    import MapLayer from './board/MapLayer.svelte'
    import NameTagLayer from './board/NameTagLayer.svelte'
    import TargetLayer from './board/TargetLayer.svelte'
    import TrackLayer from './board/TrackLayer.svelte'

    // `tagsHidden` while the map is zoomed to a step's picks; `shown` reads the part of the board
    // on screen, so a name tag is placed inside it; `reach` is as far as the frame can show, where
    // the ground stops.
    let {
        tagsHidden = false,
        shown = () => undefined,
        reach = undefined
    }: {
        tagsHidden?: boolean
        shown?: () => BoardRect | undefined
        reach?: BoardRect
    } = $props()

    const tags = new MapTags(() => shown())

    // Where a pointer is on the board, in map units, from where the board is drawn: the board
    // sits in the wrapper's CSS zoom, which older Safari leaves out of its measurements unless
    // visualClientRect puts it back.
    function boardPoint(svg: SVGSVGElement, event: PointerEvent): Point | undefined {
        const rect = visualClientRect(svg)
        if (rect.width <= 0 || rect.height <= 0) return undefined
        return {
            x: ((event.clientX - rect.left) * BOARD_WIDTH) / rect.width,
            y: ((event.clientY - rect.top) * BOARD_HEIGHT) / rect.height
        }
    }

    function onPointerDown(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        if (event.pointerType === 'touch') {
            const client = { x: event.clientX, y: event.clientY }
            tags.touchStart(client, boardPoint(event.currentTarget, event), event.timeStamp)
        } else {
            tags.pointerDown()
        }
    }

    function onPointerMove(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        if (event.pointerType === 'touch') {
            tags.touchMove({ x: event.clientX, y: event.clientY })
        } else if (event.buttons === 0) {
            tags.hover(boardPoint(event.currentTarget, event))
        }
    }

    function onPointerUp(event: PointerEvent) {
        if (event.pointerType === 'touch') tags.touchEnd(event.timeStamp)
    }

    function onPointerCancel(event: PointerEvent) {
        if (event.pointerType === 'touch') tags.touchCancel()
    }

    function onPointerLeave(event: PointerEvent) {
        if (event.pointerType !== 'touch') tags.leave()
    }

    // Keyboard focus, not a tap's, on a pick shows its city's tag.
    function onFocusIn(event: FocusEvent) {
        const target = event.target
        if (target instanceof Element && target.matches(':focus-visible')) {
            tags.focus(target.closest('[data-hex]')?.getAttribute('data-hex') ?? undefined)
        }
    }
</script>

<!-- One surface: every layer is a group of this one SVG. The ground paints past its view box into
     the frame's margins, as far as the frame can reach. -->
<svg
    class="board"
    width={BOARD_WIDTH}
    height={BOARD_HEIGHT}
    viewBox="0 0 {BOARD_WIDTH} {BOARD_HEIGHT}"
    role="group"
    aria-label="Map"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerCancel}
    onpointerleave={onPointerLeave}
    onfocusin={onFocusIn}
    onfocusout={() => tags.blur()}
>
    <GroundLayer {reach} />
    <MapLayer />
    <MapKey />
    <TrackLayer />
    <TargetLayer takesClick={() => tags.takesClick()} />
    <NameTagLayer tagged={tagsHidden ? undefined : tags.tagged} />
</svg>

<style>
    .board {
        display: block;
        overflow: visible;
        user-select: none;
        -webkit-touch-callout: none;
    }
</style>
