<script lang="ts">
    import { ScalingWrapper } from '@tabletop/frontend-components'
    import { MapAnimator } from '$lib/animators/mapAnimator.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { TALL_MAP, WIDE_MAP } from '$lib/utils/mapGeometry.js'
    import MapBoard from './MapBoard.svelte'

    // Below this width the wide map's pieces are too small to read or press.
    const NARROW_PX = 560

    const session = getGameSession()
    const animator = new MapAnimator(session)
    let width = $state(0)
    const tall = $derived(width > 0 && width < NARROW_PX)
    const layout = $derived(tall ? TALL_MAP : WIDE_MAP)
</script>

<div
    class="pane"
    bind:clientWidth={width}
    style:aspect-ratio="{layout.width} / {layout.height}"
    style:--most="{tall ? 100 : 62}dvh"
>
    {#if width > 0}
        {#key layout}
            <ScalingWrapper
                justify="center"
                controls="bottom-left"
                controlsYieldToTouch
                maxScale={2.2}
                renderAtViewScale
                expandable
            >
                <div style:width="{layout.width}px" style:height="{layout.height}px">
                    <MapBoard {layout} {tall} {animator} />
                </div>
            </ScalingWrapper>
        {/key}
    {/if}
</div>

<style>
    .pane {
        position: relative;
        flex: 0 0 auto;
        width: 100%;
        max-height: var(--most);
        overflow: hidden;
    }
</style>
