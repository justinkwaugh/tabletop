<script lang="ts">
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import type { Snippet } from 'svelte'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { MachineState, tileOf, type TileId } from '@tabletop/roads-and-boats'
    import { centeredOn, framed, type Box } from '$lib/map/framing.js'
    import { TILE_WIDTH, distance, tileCenter } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import MapControls from './MapControls.svelte'
    import TurnNotice from './TurnNotice.svelte'
    import WonderButton from './WonderButton.svelte'
    import MapBoard, { MAP_SCALE, boxInView, mapBox } from './board/MapBoard.svelte'
    import Strip from './desk/Strip.svelte'
    import TakeBack from './desk/TakeBack.svelte'

    let { head, foot, column }: { head: Snippet; foot: Snippet; column: Snippet } = $props()

    const session = getGameSession()
    const { map } = session

    let scaler: ScalingWrapper | undefined = $state()
    let isHeld = $state(false)

    const OPENING_SCALE = 0.75
    // The whole map stays in place. This much closer, any tile can come to the middle.
    const CLOSER = 1.06
    const whole = $derived(mapBox(session.land))

    const inView = $derived((tiles: readonly TileId[], margin: number): Box =>
        boxInView(session.land, tiles, margin)
    )

    let broughtClose = map.closeUp.value
    const bringClose: Attachment = () => {
        const { value: closeUp } = map.closeUp
        if (!closeUp || !scaler || closeUp === broughtClose) return
        broughtClose = closeUp
        untrack(() =>
            scaler?.focusRect(inView([closeUp.tile], TILE_WIDTH * 0.45), {
                maxScale: 2.6,
                animate: true
            })
        )
    }

    // Where the player's work is, for the map to open on it.
    const matter: readonly TileId[] = $derived.by(() => {
        const { me, gameState } = session
        const marked = map.marks.map(({ tile }) => tile)
        if (marked.length > 0 || !me) return marked
        const mine = gameState.transportersOf(me.playerId).map(({ place }) => tileOf(place))
        return [...new Set([...mine, ...(me.home ? [tileOf(me.home)] : [])])]
    })

    // The tile the player looks at, then where they can go from it, the nearest first.
    const inQuestion: readonly TileId[] = $derived.by(() => {
        const { focus } = session
        if (focus === undefined) return map.choosing ? matter : []
        const from = tileCenter(focus)
        const targets = map.choosing ? map.marks.map(({ tile }) => tile) : []
        const nearest = targets.toSorted(
            (a, b) => distance(tileCenter(a), from) - distance(tileCenter(b), from)
        )
        return [...new Set([focus, ...nearest])]
    })

    // The map stays where the player put it. It moves only for a new question about tiles that lie
    // out of sight, or behind the ground at its lower edge. A tile that was not pressed on the map
    // comes to its middle.
    type Shown = {
        decision?: string
        question?: string
        covered: number
        timesSought: number
        middle?: TileId
        closer?: number
    }
    let shown: Shown = { covered: 0, timesSought: 0 }
    const follow: Attachment<HTMLElement> = (node) => {
        const { compact, decision, focus, stripCover: covered, isViewingHistory } = session
        const mode = session.chosen('mode')?.kind
        const { choosing, timesSought } = map
        if (!scaler || isViewingHistory) return
        untrack(() => {
            const before = shown
            const question = focus && [focus, mode, choosing, timesSought].join()
            const isSame = question === before.question
            const middle = map.lastPressed === focus ? undefined : focus
            const closer =
                compact && middle !== undefined && scaler?.isZoomedOut()
                    ? scaler.viewScale() * CLOSER
                    : undefined
            const view = isSame
                ? { middle: before.middle, closer: before.closer }
                : { middle, closer }
            shown = { decision, question, covered, timesSought, ...view }
            if (!compact) {
                if (focus !== undefined && timesSought !== before.timesSought) reveal(node, [focus])
            } else if (before.decision === undefined && matter.length > 0) {
                scaler?.focusRect(overStrip(matter, 10, covered / OPENING_SCALE), {
                    maxScale: OPENING_SCALE
                })
            } else if (question !== undefined && isNew(before)) reveal(node, inQuestion)
            else if (before.decision !== decision && question === undefined) reveal(node, matter)
        })
    }

    function isNew({ question, covered }: typeof shown): boolean {
        return question !== shown.question || covered < shown.covered
    }

    // As many of the tiles as the map has room for, in their order.
    function reveal(node: HTMLElement, tiles: readonly TileId[]) {
        if (!scaler || tiles.length === 0) return
        const { closer } = shown
        const scale = closer ?? scaler.viewScale()
        const covered = shown.covered / scale
        const around = (count: number, least = 0) =>
            evenly(overStrip(tiles.slice(0, count), 12, covered), least)
        const fits = (count: number) => {
            const box = around(count)
            return (
                box.width * scale <= node.clientWidth - 12 &&
                box.height * scale <= node.clientHeight - 12
            )
        }
        let count = 1
        while (count < tiles.length && fits(count + 1)) count += 1
        const box = around(count, node.clientWidth / scale)
        if (closer === undefined) return scaler.revealRect(box, { animate: true, padding: 6 })
        const height = node.clientHeight / scale
        const frame = framed(box, height, (whole.height * MAP_SCALE - height) / 2)
        scaler.focusRect(frame, { maxScale: closer, padding: 0, animate: true })
    }

    function evenly(box: Box, least: number): Box {
        if (shown.middle === undefined) return box
        const { x, width } = inView([shown.middle], 0)
        return centeredOn(x + width / 2, box, least)
    }

    // With room below the tiles for the ground that covers the lower edge of the map.
    function overStrip(tiles: readonly TileId[], margin: number, covered: number): Box {
        const box = inView(tiles, margin)
        return { ...box, height: box.height + covered }
    }

    const setStage: Attachment<HTMLElement> = (node) => {
        map.stage = node
        return () => {
            if (map.stage === node) map.stage = undefined
        }
    }

    // The buttons over the map give way while it is dragged or pinched.
    const watchHolding: Attachment<HTMLElement> = (node) => {
        const hold = ({ target }: Event) => {
            isHeld = !(target instanceof Element && target.closest('.strip, [popover]'))
        }
        const drag = (event: MouseEvent) => {
            if (event.buttons === 1) hold(event)
        }
        const release = () => (isHeld = false)
        node.addEventListener('touchmove', hold, { passive: true })
        node.addEventListener('touchend', release)
        node.addEventListener('touchcancel', release)
        node.addEventListener('mousemove', drag)
        window.addEventListener('mouseup', release)
        return () => {
            node.removeEventListener('touchmove', hold)
            node.removeEventListener('touchend', release)
            node.removeEventListener('touchcancel', release)
            node.removeEventListener('mousemove', drag)
            window.removeEventListener('mouseup', release)
        }
    }
</script>

<div
    class="frame"
    class:compact={session.compact}
    {@attach bringClose}
    {@attach follow}
    {@attach watchHolding}
>
    <ScalingWrapper
        bind:this={scaler}
        bind:expanded={session.mapFills}
        justify="center"
        controls={session.compact ? 'none' : 'bottom-left'}
        controlsYieldToTouch
        expandable
        renderAtViewScale
        overpan="both"
        coveredBottom={session.stripCover}
        maxScale={3}
        maxFitScale={1.6}
        onManualViewChange={() => (shown = { ...shown, middle: undefined, closer: undefined })}
    >
        <MapBoard />
        {#snippet overlay()}
            <div class="over" {@attach setStage}>
                <div class="corner left" class:gone={isHeld}>
                    {#if session.compact}
                        <MapControls
                            onfull={() => scaler?.toggleExpanded()}
                            onwhole={() => {
                                map.closeUp.forget()
                                scaler?.fitToContent({ animate: true })
                            }}
                        />
                    {/if}
                </div>
                <div class="corner right" class:gone={isHeld}>
                    {#if session.machineState !== MachineState.Auctioning}<WonderButton />{/if}
                </div>
                {#if session.sideways}<div class="corner low" class:gone={isHeld}>
                        <TakeBack />
                    </div>{/if}
                <TurnNotice />
                {#if session.onStrip}<Strip />{/if}
            </div>
        {/snippet}
        {#snippet toolbar()}
            {#if session.mapFills && !session.sideways}{@render head()}{/if}
        {/snippet}
        {#snippet below()}{#if session.mapFills && session.onStrip}{@render foot()}{/if}{/snippet}
        {#snippet beside()}
            {#if session.mapFills && !session.onStrip}{@render column()}{/if}
        {/snippet}
    </ScalingWrapper>
</div>

<style>
    .frame {
        --zoom-controls-border: 2px solid var(--rb-ink);
        --zoom-controls-radius: 4px;
        --zoom-controls-background: var(--rb-board);
        --zoom-controls-color: var(--rb-ink);
        --zoom-controls-off-color: var(--rb-off);
        --zoom-controls-margin: 12px;
        --zoom-controls-padding: 6px 10px;
        --full-screen-background: var(--rb-night);
        --full-screen-padding: 0;
        position: relative;
        grid-area: map;
        min-width: 0;
        min-height: 0;
        background: var(--rb-night);
    }

    .over {
        position: absolute;
        inset: 0;
        container: stage / size;
        overflow: clip;
        pointer-events: none;
    }

    .corner {
        position: absolute;
        top: 7px;
        pointer-events: auto;
    }

    .left {
        left: 7px;
    }

    .right {
        right: 7px;
    }

    .corner.low {
        top: auto;
        right: 7px;
        bottom: 7px;
        max-width: calc(100% - 14px);
        font-size: 16px;
    }

    .low > :global(.sign) {
        max-width: 232px;
        margin-bottom: 0;
        font-size: 14px;
    }

    .gone {
        visibility: hidden;
    }
</style>
