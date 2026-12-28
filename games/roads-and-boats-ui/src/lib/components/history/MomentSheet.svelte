<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import type { HistoryLine } from '$lib/history/lines.js'
    import type { Moment } from '$lib/history/moment.js'
    import { TILE_WIDTH, type Box } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import { boxInView } from '../board/MapBoard.svelte'
    import Icon from '../ui/Icon.svelte'
    import Name from '../ui/Name.svelte'
    import { modal } from '../ui/modal.js'
    import DeedView from './DeedView.svelte'
    import EntryLine from './EntryLine.svelte'
    import MomentMap from './MomentMap.svelte'

    // The map right after a line of the history. The table itself stays at the present: on a wide
    // screen this lies over it, beside the history, and on a phone it fills the screen.
    const session = getGameSession()
    const { past } = session

    let scaler: ScalingWrapper | undefined = $state()

    const CLOSEST = { compact: 0.75, wide: 0.95 }
    const MARGIN = 6
    // So much smaller than it could be, what happened is still easy to see.
    const NEAR_ENOUGH = 0.6

    // The first one opens where it happened, and the map glides from there to the next. It keeps
    // its scale where it can: a new one draws the whole map again, which costs a phone dear.
    let isOpen = false
    const lookThere: Attachment<HTMLElement> = (node) => {
        const { moment } = past
        if (!scaler || !moment) return
        untrack(() => {
            if (!scaler) return
            const { state, trace } = moment
            const animate = isOpen
            isOpen = true
            if (trace.tiles.length === 0) return scaler.fitToContent({ animate })
            const box = boxInView(state.land(), trace.tiles, TILE_WIDTH * 0.4)
            const closest = session.compact ? CLOSEST.compact : CLOSEST.wide
            const maxScale = animate ? keptScale(node, box, closest) : closest
            scaler.focusRect(box, { maxScale, padding: MARGIN, animate })
        })
    }
    const forgetView: Attachment = () => () => (isOpen = false)

    function keptScale(node: HTMLElement, box: Box, closest: number): number {
        const best = Math.min(
            closest,
            (node.clientWidth - 2 * MARGIN) / box.width,
            (node.clientHeight - 2 * MARGIN) / box.height
        )
        const scale = scaler?.viewScale() ?? closest
        return scale <= best && scale >= best * NEAR_ENOUGH ? scale : closest
    }

    function when({ turn, phase }: HistoryLine): string {
        const time = turn === undefined ? 'Setup' : `Turn ${turn}`
        return phase === undefined ? time : `${time}, ${PHASE_NAMES[phase]}`
    }

    const STEPS: Record<string, () => HistoryLine | undefined> = {
        ArrowLeft: () => past.earlier,
        ArrowRight: () => past.later,
        ArrowUp: () => undefined,
        ArrowDown: () => undefined
    }

    // The host steps the whole table through the game on the arrow keys, and this lies over it.
    function steer(event: KeyboardEvent) {
        const { target, key } = event
        const isTyping =
            target instanceof HTMLElement && target.closest('input, textarea, select') !== null
        if (!past.moment || isTyping) return
        if (key === 'Escape' && !session.compact) {
            event.stopPropagation()
            past.close()
        }
        const step = STEPS[key]
        if (!step) return
        event.stopPropagation()
        event.preventDefault()
        const line = step()
        if (line) past.read(line)
    }
</script>

<svelte:window onkeydowncapture={steer} />

{#snippet stepTo(line: HistoryLine | undefined, words: string, icon: 'left' | 'right')}
    <button
        type="button"
        class="rb-button step"
        disabled={!line}
        aria-label="{words} line of the history"
        onclick={() => line && past.read(line)}
        ><Icon name={icon} size={19} />{#if session.onStrip}<span>{words}</span>{/if}</button
    >
{/snippet}

{#snippet sheet(line: HistoryLine, moment: Moment)}
    <div class="sheet" class:tall={session.onStrip}>
        <h2>{when(line)}</h2>
        <div class="what">
            {#if line.deed && line.entry.kind === 'work'}
                <Name playerId={line.entry.playerId} />
                <DeedView deed={line.deed} fill={session.colorOf(line.entry.playerId)} />
            {:else}<EntryLine entry={line.entry} brief />{/if}
        </div>
        <div class="steps" role="group" aria-label="Other lines">
            {@render stepTo(past.earlier, 'Previous', 'left')}
            {@render stepTo(past.later, 'Next', 'right')}
        </div>
        <button
            type="button"
            class="rb-button close"
            aria-label="Back to the present"
            onclick={() => past.close()}><Icon name="close" size={18} /></button
        >
        <div class="map" {@attach lookThere} {@attach forgetView}>
            <ScalingWrapper
                bind:this={scaler}
                justify="center"
                controls={session.compact ? 'none' : 'bottom-left'}
                renderAtViewScale
                overpan="both"
                maxScale={3}
                maxFitScale={1.6}
            >
                <MomentMap {moment} />
            </ScalingWrapper>
        </div>
    </div>
{/snippet}

{#if past.line && past.moment}
    {#if session.compact}
        <dialog aria-label="The map at that time" {@attach modal} onclose={() => past.close()}>
            {@render sheet(past.line, past.moment)}
        </dialog>
    {:else}
        <section aria-label="The map at that time">
            {@render sheet(past.line, past.moment)}
        </section>
    {/if}
{/if}

<style>
    section {
        z-index: 2;
        grid-area: 2 / 1 / 3 / -1;
        min-width: 0;
        min-height: 0;
    }

    dialog {
        width: 100vw;
        max-width: none;
        height: 100dvh;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        overflow: hidden;
        color: var(--rb-ink);
    }

    .sheet {
        display: grid;
        grid-template:
            'when what steps close' 80px
            'map map map map' minmax(0, 1fr) / auto minmax(0, 1fr) auto auto;
        gap: 0 14px;
        align-items: center;
        height: 100%;
        background: var(--rb-cardboard);
    }

    h2 {
        grid-area: when;
        margin: 0;
        padding-left: 28px;
        font: 900 22px/1 var(--rb-cut);
        white-space: nowrap;
    }

    .what {
        display: flex;
        flex-wrap: wrap;
        grid-area: what;
        align-items: center;
        gap: 1px 8px;
        max-height: 100%;
        padding-block: 2px;
        overflow: hidden auto;
        font-size: 17px;
        line-height: 1.2;
        scrollbar-width: thin;
        scrollbar-color: var(--rb-off) transparent;
    }

    .steps {
        display: flex;
        grid-area: steps;
        gap: 6px;
    }

    .step,
    .close {
        justify-content: center;
        width: 44px;
        min-height: 44px;
        padding: 0;
    }

    .close {
        grid-area: close;
        margin-right: 8px;
    }

    .map {
        --zoom-controls-border: 2px solid var(--rb-ink);
        --zoom-controls-radius: 4px;
        --zoom-controls-background: var(--rb-board);
        --zoom-controls-color: var(--rb-ink);
        --zoom-controls-off-color: var(--rb-off);
        --zoom-controls-margin: 12px;
        --zoom-controls-padding: 6px 10px;
        grid-area: map;
        height: 100%;
        min-height: 0;
        border-top: 2.5px solid var(--rb-ink);
        background: var(--rb-night);
    }

    .tall {
        grid-template:
            'when close' auto
            'what what' auto
            'map map' minmax(0, 1fr)
            'steps steps' auto / minmax(0, 1fr) auto;
        gap: 0;
    }

    .tall h2 {
        padding-left: 13px;
    }

    .tall .close {
        margin: 7px 7px 0 0;
    }

    .tall .what {
        min-height: 44px;
        max-height: 112px;
        padding: 3px 13px 8px;
        font-size: 16px;
    }

    .tall .map {
        border-bottom: 2.5px solid var(--rb-ink);
    }

    .tall .steps {
        padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px));
    }

    .tall .step {
        display: flex;
        flex: 1;
        gap: 8px;
        align-items: center;
        width: auto;
    }

    .tall .step:last-child {
        flex-direction: row-reverse;
    }
</style>
