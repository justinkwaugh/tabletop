<script lang="ts">
    import type { BoundingBox, Point } from '@tabletop/common'
    import type { KingdomCharter } from '@tabletop/feudum'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { onDestroy, untrack, type Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { cubicOut } from 'svelte/easing'
    import { kingdomCharterOf, type SeatLadder } from '$lib/model/charterLadder.js'
    import { charterPlaceOf, ladderWidthOf, type CharterSlide } from '$lib/model/charterPlace.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { readNameOf } from '$lib/model/readName.js'
    import { readPlaceOf, type ReadPlace } from '$lib/model/readPlace.js'
    import { rulesNoteOf } from '$lib/model/rulesText.js'
    import { fanPlaceOf, glassPlaceOf, type GlassPlace } from '$lib/model/spacePlace.js'
    import type { ReadNow, SpaceFace, TableLayers } from '$lib/model/tableLayers.svelte.js'
    import { getBoardViewport } from '$lib/components/map/boardViewport.js'
    import { nextInRound } from '$lib/utils/focusRound.js'
    import { pieceSlotOf, type PieceSlot } from '$lib/utils/pieceSlot.js'
    import { titleRootOf } from '$lib/utils/titleRoot.js'
    import EnlargedFaceView from './EnlargedFaceView.svelte'
    import ReadLadder from './ReadLadder.svelte'
    import ReadNote from './ReadNote.svelte'
    import ReadSteps from './ReadSteps.svelte'
    import StackFan from './StackFan.svelte'
    import { setTableLayers } from './tableLayersContext.js'

    let {
        read,
        layers,
        map,
        ladderOf,
        hold,
        reducedMotion,
        byKeys,
        glass
    }: {
        read: ReadNow
        layers: TableLayers
        map: CharterSlide
        ladderOf: (charter: KingdomCharter, holder: string | undefined) => SeatLadder
        hold: PhoneHold | undefined
        reducedMotion: boolean
        byKeys: () => boolean
        glass: Snippet<[SpaceFace, GlassPlace]>
    } = $props()

    setTableLayers(undefined)

    const GrowMs = 400
    const PlaceGrowMs = 300
    const GoneMs = 200
    const SwipeReach = 40
    const DragReach = 8
    const ScrollStep = 40

    const noteId = $props.id()

    interface Measured {
        readonly page: BoundingBox
        readonly view: BoundingBox
        readonly slot: PieceSlot | undefined
    }
    let measured: Measured | undefined = $state.raw(undefined)
    let growing = $state(true)
    let piece: HTMLElement | undefined = $state.raw(undefined)
    let rules: ReadNote | undefined = $state.raw(undefined)

    let face = $derived(read.face)
    let name = $derived(readNameOf(face))
    let note = $derived(rulesNoteOf(face))
    let shape = $derived(face.kind === 'writ' ? ('card' as const) : face.kind)
    let words = $derived(face.kind === 'space' ? face.words : undefined)
    let charter = $derived(kingdomCharterOf(face))
    let steps = $derived(read.of > 1)
    let ladder = $derived(
        charter && ladderOf(charter, face.kind === 'writ' ? face.holder : undefined)
    )
    let ladderTall = $derived.by(() => {
        void charter
        return 0
    })
    let room = $derived.by(() => {
        if (!measured) {
            return undefined
        }
        const { page, view } = measured
        return { page, view, ...(hold ? { hold } : {}) }
    })
    let from = $derived.by(() => {
        if (!measured) {
            return undefined
        }
        const { view, slot } = measured
        return slot ?? { x: view.x + view.width / 2, y: view.y + view.height / 2, width: 0 }
    })
    let charterPlace = $derived.by(() => {
        // The first one waits for its ladder's height; a piece already there steps on meanwhile.
        if (!room || !charter || (ladderTall === 0 && !untrack(() => piece))) {
            return undefined
        }
        const now = map.charterMap()
        return (
            now &&
            charterPlaceOf(
                { ...room, map: now },
                { spaces: charter.spaces, ladder: ladderTall, steps }
            )
        )
    })
    let glassAt = $derived(
        face.kind === 'space' && from && room
            ? glassPlaceOf(room, from, face.glass.tray)
            : undefined
    )
    let fanAt = $derived(
        face.kind === 'stack' && from && room ? fanPlaceOf(room, from, face.epochs) : undefined
    )
    let place: ReadPlace | undefined = $derived.by(() => {
        if (charter) {
            return charterPlace
        }
        const onMap = glassAt ?? fanAt
        if (onMap) {
            return { piece: onMap.piece }
        }
        if (!from || !room || shape === 'space' || shape === 'stack') {
            return undefined
        }
        return readPlaceOf(shape, room, {
            from,
            steps,
            told: note !== undefined
        })
    })

    const boardViewport = getBoardViewport()
    const measure: Attachment<HTMLElement> = (page) => {
        const view = boardViewport()
        const { opening } = untrack(() => read)
        const take = () => {
            const piece = opening.place?.()
            measured = {
                page: boxOf(page),
                view: boxOf(view ?? page),
                // A pick that begins under it takes the disc it was read from off the page.
                slot: piece?.isConnected ? pieceSlotOf(piece) : measured?.slot
            }
        }
        let frame = 0
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(take)
        })
        observer.observe(page)
        if (view) {
            observer.observe(view)
        }
        untrack(take)
        return () => {
            cancelAnimationFrame(frame)
            observer.disconnect()
        }
    }

    const slideTheMap: Attachment = () => {
        const corner = charterPlace?.corner
        if (corner && ladderTall > 0) {
            untrack(() => map.standForCharter(corner))
        }
    }

    onDestroy(() => layers.forget(read.opening))

    function boxOf(element: Element): BoundingBox {
        const { x, y, width, height } = visualClientRect(element)
        return { x, y, width, height }
    }

    function between(slot: PieceSlot, { x, y, width, height }: BoundingBox) {
        const across = slot.x - (x + width / 2)
        const down = slot.y - (y + height / 2)
        const small = slot.width / width
        return {
            duration: shape === 'space' || shape === 'stack' ? PlaceGrowMs : GrowMs,
            easing: cubicOut,
            css: (t: number, u: number) =>
                `transform: translate(${across * u}px, ${down * u}px) rotate(${slot.turn * u}deg) scale(${small + (1 - small) * t});`
        }
    }

    function grow(box: BoundingBox) {
        const slot = measured?.slot
        return reducedMotion || !slot ? { duration: 0 } : between(slot, box)
    }

    function takeFocus(to: HTMLElement | SVGElement | undefined) {
        // TypeScript's own FocusOptions has no focusVisible yet, so the options are named first.
        const taken = { preventScroll: true, focusVisible: byKeys() }
        to?.focus(taken)
    }

    /**
     * docs/hidden-information.md: nothing of it is left on the page. By hand, since what is going
     * away follows no state.
     */
    function clear(going: Element) {
        const layer = going.parentElement
        const ways = going.getAnimations()
        layer?.removeAttribute('aria-label')
        layer?.replaceChildren()
        for (const way of ways) {
            way.finish()
        }
    }

    /** It goes at once if another seat looks on meanwhile. */
    function goBack(going: Element, box: BoundingBox) {
        if (going.parentElement) {
            going.parentElement.inert = true
        }
        takeFocus(layers.goesHome?.focus())
        if (reducedMotion || !layers.goesHome) {
            return { duration: 0 }
        }
        const home = layers.goesHome.place?.()
        const path = home?.isConnected
            ? between(pieceSlotOf(home), box)
            : { duration: GoneMs, css: (t: number) => `transform: scale(${t});` }
        return {
            ...path,
            tick: () => {
                if (!layers.goesHome) {
                    clear(going)
                }
            }
        }
    }

    const way =
        (going: Element, { box }: { box: BoundingBox }) =>
        ({ direction }: { direction: 'in' | 'out' } = { direction: 'in' }) =>
            direction === 'in' ? grow(box) : goBack(going, box)

    let downAt: number | undefined
    let swiped = false
    let onMap: { at: Point; slides: boolean } | undefined

    function down(event: PointerEvent) {
        if (!event.isPrimary) {
            return
        }
        const { clientX: x, clientY: y } = event
        swiped = false
        onMap = hold && charter && isOnMap(event) ? { at: { x, y }, slides: false } : undefined
        downAt = onMap ? undefined : x
    }

    function isOnMap({ target, clientX, clientY }: PointerEvent): boolean {
        if (!measured || !(target instanceof Element) || !target.closest('[data-backdrop]')) {
            return false
        }
        const { x, y, width, height } = measured.view
        return clientX >= x && clientX <= x + width && clientY >= y && clientY <= y + height
    }

    function move({ isPrimary, clientX: x, clientY: y }: PointerEvent) {
        if (!onMap || !isPrimary) {
            return
        }
        const by = { x: x - onMap.at.x, y: y - onMap.at.y }
        if (onMap.slides || Math.hypot(by.x, by.y) >= DragReach) {
            onMap = { at: { x, y }, slides: true }
            map.slideByHand(by)
        }
    }

    function up(event: PointerEvent) {
        if (!event.isPrimary) {
            return
        }
        if (onMap) {
            swiped = onMap.slides
            onMap = undefined
            return
        }
        const by = downAt === undefined ? 0 : event.clientX - downAt
        downAt = undefined
        swiped = Math.abs(by) >= SwipeReach
        if (swiped) {
            step(by < 0 ? 1 : -1)
        }
    }

    export function takenBack() {
        onMap = undefined
    }

    function step(by: 1 | -1) {
        layers.step(by)
        takeFocus(piece)
    }

    function keyed(event: KeyboardEvent & { currentTarget: HTMLElement }) {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            rules?.scroll(event.key === 'ArrowUp' ? -ScrollStep : ScrollStep)
        } else if (event.key === 'Tab') {
            event.preventDefault()
            takeFocus(nextInRound(event.currentTarget, event))
        }
    }

    /** The click a swipe ends in is not a press; one from the keyboard always is. */
    function press(event: MouseEvent) {
        if (!swiped || event.detail === 0) {
            layers.closeEnlarged()
        }
        swiped = false
    }
</script>

<div
    class="layer"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={name}
    data-table-layer="enlarged"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onkeydown={keyed}
>
    {#if place}
        {@const { piece: box, note: noteAt, arrows, dots } = place}
        <button
            type="button"
            class="grown {shape}"
            class:growing
            style:left="{box.x}px"
            style:top="{box.y}px"
            style:width="{box.width}px"
            style:height="{box.height}px"
            aria-label="{name}: put it back"
            aria-describedby={note || words ? noteId : undefined}
            data-enlarged={face.kind}
            onclick={press}
            bind:this={piece}
            {@attach takeFocus}
            transition:way|global={{ box }}
            onintroend={() => (growing = false)}
        >
            {#if face.kind === 'space'}
                {#if glassAt}
                    {@render glass(face, glassAt)}
                {/if}
            {:else if face.kind === 'stack'}
                {#if fanAt}
                    <StackFan {face} at={fanAt} />
                {/if}
            {:else}
                <EnlargedFaceView {face} width={box.width} />
                <span class="ring" aria-hidden="true"></span>
            {/if}
        </button>
        {#if words}
            <p id={noteId} class="sr-only">{words}</p>
        {/if}
        {#if note && noteAt && !charter}
            <ReadNote
                bind:this={rules}
                id={noteId}
                {note}
                at={noteAt}
                waits={growing}
                onPress={press}
            />
        {/if}
        {#if arrows}
            <ReadSteps {arrows} {dots} at={read.at} of={read.of} onStep={step} />
        {/if}
    {/if}
    {#if room && charter && ladder && note}
        {#key charter}
            <ReadLadder
                id={noteId}
                {note}
                {ladder}
                at={charterPlace?.ladder}
                width={ladderWidthOf(room)}
                waits={growing}
                onTall={(height) => (ladderTall = height)}
            />
        {/key}
    {/if}
    <button
        type="button"
        class="backdrop"
        aria-label="Put it back"
        tabindex="-1"
        data-backdrop
        onclick={press}
    ></button>
    <div class="page" aria-hidden="true" {@attach measure} {@attach slideTheMap}></div>
</div>

<style>
    .layer {
        position: fixed;
        inset: 0;
        z-index: 71;
        pointer-events: none;
        touch-action: none;
        user-select: none;
    }

    .page {
        position: absolute;
        inset: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
            env(safe-area-inset-left);
        visibility: hidden;
    }

    .backdrop {
        position: absolute;
        z-index: -1;
        inset: 0;
        cursor: default;
        pointer-events: auto;
    }

    .grown {
        position: absolute;
        padding: 0;
        border-radius: 14px;
        box-shadow: 0 10px 34px 6px color-mix(in srgb, var(--feudum-halo) 80%, transparent);
        cursor: zoom-out;
        line-height: 0;
        pointer-events: auto;
        transform-origin: center;
    }

    .grown.growing {
        z-index: 1;
    }

    .grown.tile {
        border-radius: 10px;
    }

    .grown.stack {
        border-radius: 12px;
        box-shadow:
            0 4px 0 3px color-mix(in srgb, var(--feudum-halo) 35%, transparent),
            0 8px 0 7px color-mix(in srgb, var(--feudum-halo) 18%, transparent);
    }

    .grown.space,
    .grown.bead {
        border-radius: 50%;
    }

    .grown > :global(*) {
        pointer-events: none;
    }

    .ring {
        position: absolute;
        inset: 0;
        outline: 2px solid var(--feudum-gilt);
        border-radius: inherit;
    }

    .card .ring {
        inset: 0.4% 3%;
        outline-offset: 1px;
    }

    .layer:global([inert]) > :global(:not(.grown)) {
        display: none;
    }
</style>
