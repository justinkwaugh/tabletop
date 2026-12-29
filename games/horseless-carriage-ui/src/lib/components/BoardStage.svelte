<script lang="ts">
    import type { ComponentProps, Snippet } from 'svelte'
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Dock from './Dock.svelte'

    // A board that zooms, and fills the screen together with the step it belongs to.
    let {
        controls,
        overpan = 'none',
        insetTop = 0,
        origin,
        overlay,
        justify = 'center',
        children
    }: {
        controls: ComponentProps<typeof ScalingWrapper>['controls']
        overpan?: ComponentProps<typeof ScalingWrapper>['overpan']
        insetTop?: number
        origin?: ComponentProps<typeof ScalingWrapper>['origin']
        overlay?: ComponentProps<typeof ScalingWrapper>['overlay']
        justify?: ComponentProps<typeof ScalingWrapper>['justify']
        children: Snippet
    } = $props()

    // How far the keys to the places reach down over the board, with some air.
    const KEYS = 34

    const session = getGameSession()
    let scaler: ScalingWrapper | undefined = $state()

    // F mirrors a piece while there is one to mirror.
    const canFill = () =>
        !session.aidOpen && !(session.keysReachFactory && session.works.isFlipping)

    export function fit(options?: { animate: boolean }) {
        scaler?.fitToContent(options)
    }

    export function scale(): number {
        return scaler?.viewScale() ?? 1
    }

    /** The part of the board on screen, from the board's own corner. */
    export function view() {
        return scaler?.viewRect()
    }
</script>

{#snippet dock()}<Dock />{/snippet}

<div class="stage">
    <ScalingWrapper
        bind:this={scaler}
        bind:expanded={session.boardFills}
        {controls}
        controlsYieldToTouch
        expandable
        allowFullscreenShortcut={canFill}
        renderAtViewScale
        {overpan}
        insetTop={insetTop + (session.keysHang ? KEYS : 0)}
        {origin}
        {overlay}
        {justify}
        centered
        maxScale={3}
        maxFitScale={1.7}
        below={session.boardFills ? dock : undefined}
    >
        {@render children()}
    </ScalingWrapper>
</div>

<style>
    .stage {
        flex: 1;
        min-height: 0;
    }
</style>
