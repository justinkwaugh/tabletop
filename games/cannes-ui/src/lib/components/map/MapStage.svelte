<script lang="ts">
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Remaining from '../head/Remaining.svelte'
    import MapBoard, { MAX_FIT_SCALE } from './MapBoard.svelte'
    import MapControls from './MapControls.svelte'
    import TileNote from './TileNote.svelte'

    let { head, desk }: { head: Snippet; desk: Snippet } = $props()

    const session = getGameSession()

    let scaler: ScalingWrapper | undefined = $state()
    let isHeld = $state(false)
    let width = $state(0)
    let height = $state(0)
    let controlsWidth = $state(0)
    let remainingWidth = $state(0)
    let controlsHeight = $state(0)
    let remainingHeight = $state(0)
    const MARGIN = 8
    const stage = $derived({ width, height })
    const isCornerFree = $derived(isHeld || (session.layout.compact && session.site !== undefined))
    const isLow = $derived(session.layout.compact && height < width)
    const corners = $derived({
        left: { width: controlsWidth + MARGIN, height: controlsHeight + MARGIN },
        right: { width: remainingWidth + MARGIN, height: remainingHeight + MARGIN }
    })

    const watchHolding: Attachment<HTMLElement> = (node) => {
        const hold = ({ target }: Event) => {
            isHeld = !(target instanceof Element && target.closest('.note, [popover]'))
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

<div class="stage" class:compact={session.layout.compact} {@attach watchHolding}>
    <ScalingWrapper
        bind:this={scaler}
        bind:expanded={session.mapFills}
        justify="center"
        controls={session.layout.compact ? 'none' : 'bottom-left'}
        controlsYieldToTouch
        expandable
        renderAtViewScale
        overpan="both"
        maxScale={3.4}
        maxFitScale={MAX_FIT_SCALE}
    >
        <MapBoard viewScale={scaler?.viewScale() ?? 1} {stage} {corners} />
        {#snippet overlay()}
            <div class="over" bind:clientWidth={width} bind:clientHeight={height}>
                <div
                    class="corner left"
                    class:gone={isCornerFree}
                    bind:clientWidth={controlsWidth}
                    bind:clientHeight={controlsHeight}
                >
                    {#if session.layout.compact}
                        <MapControls
                            upright={isLow}
                            onfull={() => scaler?.toggleExpanded()}
                            onwhole={() => scaler?.fitToContent({ animate: true })}
                        />
                    {/if}
                </div>
                <div
                    class="corner right"
                    class:gone={isCornerFree}
                    bind:clientWidth={remainingWidth}
                    bind:clientHeight={remainingHeight}
                >
                    {#if session.layout.compact}<div class="remaining">
                            <Remaining brief />
                        </div>{/if}
                </div>
                <TileNote />
            </div>
        {/snippet}
        {#snippet toolbar()}{#if session.mapFills && !session.layout.sideways}{@render head()}{/if}{/snippet}
        {#snippet below()}{#if session.mapFills && !session.layout.sideways}{@render desk()}{/if}{/snippet}
        {#snippet beside()}{#if session.mapFills && session.layout.sideways}{@render desk()}{/if}{/snippet}
    </ScalingWrapper>
</div>

<style>
    .stage {
        --zoom-controls-border: 0;
        --zoom-controls-radius: 5px;
        --zoom-controls-background: var(--cn-film);
        --zoom-controls-color: var(--cn-light);
        --zoom-controls-off-color: #6b6668;
        --zoom-controls-margin: 12px;
        --zoom-controls-padding: 6px 10px;
        --full-screen-background: var(--cn-wall);
        --full-screen-padding: 0;
        position: relative;
        grid-area: map;
        min-width: 0;
        min-height: 0;
        margin: 9px 0;
        overflow: clip;
        border-radius: 7px;
        background: var(--cn-wall);
    }

    .compact {
        margin: 6px 0;
    }

    .over {
        position: absolute;
        inset: 0;
        overflow: clip;
        pointer-events: none;
    }

    .corner {
        position: absolute;
        top: 8px;
        pointer-events: auto;
    }

    .left {
        left: 8px;
    }

    .right {
        right: 8px;
    }

    .remaining {
        padding: 3px 7px 4px 5px;
        border-radius: 5px;
        background: var(--cn-film);
    }

    .gone {
        visibility: hidden;
    }
</style>
