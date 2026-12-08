<script lang="ts">
    import { cityById, cityIn, type HexId } from '@tabletop/ride-the-rails'
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { hexPoints } from '$lib/utils/boardGeometry.js'
    import { hexIdOf } from '$lib/utils/hexElements.js'
    import { LongPress, TAP_TO_CLICK_MS } from '$lib/utils/longPress.js'
    import type { LitHexView } from '$lib/utils/pickMarks.js'

    let { views }: { views: readonly LitHexView[] } = $props()

    const gameSession = getGameSession()

    // Displayed Game State: the shown state's map, each hex one target round all its cells.
    const HEXES = $derived(
        gameSession.boardFrame.hexIds.map((hexId) => ({ hexId, points: hexPoints(hexId) }))
    )
    const labels: ReadonlyMap<HexId, string> = $derived(
        new Map(views.map((view) => [view.hexId, view.label]))
    )
    // The cities a journey's route reaches: unlit, but a press on one cuts the route back to it, so
    // they are kept clear as the lit hexes are (Contract, Pick conventions).
    const routeHexIds: ReadonlySet<HexId> = $derived(
        new Set(
            gameSession.journeyDraft?.draftLinks.map((link) => cityById(link.cityId).hexId) ?? []
        )
    )

    type Touch = { x: number; y: number; at: number }

    // U-1, U-5: one listener for every hex; the whole hex is the hit target. A browser may move a
    // tap's click onto a nearby button (a lit hex) when the finger lands beside it, so a press by
    // touch or pen goes to the hex under the point where it lifted, and only a press with no hex
    // there (beyond the map's edge) keeps the browser's target.
    //
    // Contract, Look: city name tag. A finger held still on a city shows its tag until it lifts
    // (`LongPress`); the click a browser sends for that lift presses nothing.
    const pressOnClick: Attachment<SVGGElement> = (group) => {
        const document = group.ownerDocument
        let lastTouch: Touch | undefined
        const longPress = new LongPress({
            onHold: (hexId) => gameSession.showNameTag(hexId),
            onRelease: () => gameSession.hideNameTag()
        })
        const cityHexAt = (target: EventTarget | null): HexId | undefined => {
            const hexId =
                target instanceof Node && group.contains(target) ? hexIdOf(target) : undefined
            return hexId && cityIn(hexId) ? hexId : undefined
        }
        const noteDown = (event: PointerEvent) => longPress.down(event, cityHexAt(event.target))
        const noteMove = (event: PointerEvent) => longPress.move(event)
        const noteCancel = (event: PointerEvent) => longPress.drop(event)
        const noteLift = (event: PointerEvent) => {
            longPress.up(event)
            lastTouch =
                event.pointerType === 'mouse'
                    ? undefined
                    : { x: event.clientX, y: event.clientY, at: event.timeStamp }
        }
        const hexUnder = (touch: Touch | undefined): HexId | undefined => {
            if (!touch) return undefined
            const element = document.elementFromPoint(touch.x, touch.y)
            return element && group.contains(element) ? hexIdOf(element) : undefined
        }
        const press = (event: MouseEvent) => {
            if (longPress.swallowsClick(event)) {
                lastTouch = undefined
                return
            }
            const touch =
                lastTouch && event.timeStamp - lastTouch.at < TAP_TO_CLICK_MS
                    ? lastTouch
                    : undefined
            lastTouch = undefined
            const hexId = hexUnder(touch) ?? hexIdOf(event.target)
            if (hexId) void gameSession.pressHex(hexId)
        }
        // Capture on the document, as the board's pan may hold the pointer while the finger is
        // down, and a second finger landing anywhere makes a pinch.
        document.addEventListener('pointerdown', noteDown, { capture: true })
        document.addEventListener('pointermove', noteMove, { capture: true })
        document.addEventListener('pointerup', noteLift, { capture: true })
        document.addEventListener('pointercancel', noteCancel, { capture: true })
        group.addEventListener('click', press)
        return () => {
            longPress.cancel()
            document.removeEventListener('pointerdown', noteDown, { capture: true })
            document.removeEventListener('pointermove', noteMove, { capture: true })
            document.removeEventListener('pointerup', noteLift, { capture: true })
            document.removeEventListener('pointercancel', noteCancel, { capture: true })
            group.removeEventListener('click', press)
        }
    }

    // Contract, Look: city name tag. A mouse resting on a city, lit or not, shows its tag; on every
    // other hex, or off the map, none. A mouse dragging the board shows none, and touch and pen
    // show it by a long press alone. Nothing depends on it: a hover is never a press.
    //
    // A drag hides the tag at its first move, though the mouse is still over the same city (no new
    // target, so no `pointerover`); a click that does not move keeps it. The tag comes back at the
    // next city the mouse rests on with no button held.
    const nameTagOnHover: Attachment<SVGGElement> = (group) => {
        const document = group.ownerDocument
        const hover = (event: PointerEvent) => {
            if (event.pointerType !== 'mouse') return
            const hexId = event.buttons === 0 ? hexIdOf(event.target) : undefined
            if (hexId) gameSession.showNameTag(hexId)
            else gameSession.hideNameTag()
        }
        const drag = (event: PointerEvent) => {
            if (event.pointerType === 'mouse' && event.buttons !== 0) gameSession.hideNameTag()
        }
        const leave = (event: PointerEvent) => {
            if (event.pointerType === 'mouse') gameSession.hideNameTag()
        }
        group.addEventListener('pointerover', hover)
        group.addEventListener('pointerleave', leave)
        // Captured on the document, as the board's pan may hold the pointer once the drag starts.
        document.addEventListener('pointermove', drag, { capture: true })
        return () => {
            group.removeEventListener('pointerover', hover)
            group.removeEventListener('pointerleave', leave)
            document.removeEventListener('pointermove', drag, { capture: true })
            gameSession.hideNameTag()
        }
    }

    function pressOnKey(event: KeyboardEvent, hexId: HexId) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            void gameSession.pressHex(hexId)
        }
    }
</script>

<!-- Lit hexes are buttons in map order (the Tab order), named by place and effect. -->
<g class="hits" {@attach pressOnClick} {@attach nameTagOnHover}>
    {#each HEXES as hex (hex.hexId)}
        {@const label = labels.get(hex.hexId)}
        {#if label}
            <polygon
                points={hex.points}
                data-hex-id={hex.hexId}
                role="button"
                tabindex="0"
                aria-label={label}
                class="hit lit"
                data-keep-clear
                fill="transparent"
                stroke="transparent"
                stroke-width="5"
                onkeydown={(event) => pressOnKey(event, hex.hexId)}
            ></polygon>
        {:else}
            <polygon
                points={hex.points}
                data-hex-id={hex.hexId}
                class="hit"
                fill="transparent"
                aria-hidden="true"
                data-keep-clear={routeHexIds.has(hex.hexId) ? '' : undefined}
            ></polygon>
        {/if}
    {/each}
</g>

<style>
    /* Only a hex's own area takes presses; a lit hex's focus stroke does not reach its neighbours. */
    .hit {
        cursor: pointer;
        pointer-events: fill;
    }
    .hit.lit:focus {
        outline: none;
    }
    .hit.lit:focus-visible {
        stroke: var(--rtr-ink);
    }
</style>
