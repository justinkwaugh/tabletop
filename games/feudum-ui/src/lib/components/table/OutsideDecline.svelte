<script lang="ts">
    import DeclineFace from '$lib/components/map/DeclineFace.svelte'
    import { DeclineRadius } from '$lib/model/chipSize.js'
    import type { PopupPress } from '$lib/model/cardFlows.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { outsideCross, OutsideGap, type OutsideStand } from '$lib/model/popupPlacement.js'

    let {
        decline,
        hold,
        over = hold === 'upright',
        gap = OutsideGap
    }: { decline: PopupPress; hold?: PhoneHold } & OutsideStand = $props()

    let size = $derived(outsideCross(hold))
</script>

<button
    type="button"
    class="outside"
    class:over
    style:--cross="{size}px"
    style:--gap="{gap}px"
    style:min-width="0"
    style:min-height="0"
    aria-label={decline.label}
    title={decline.label}
    data-popup-decline
    data-popup-decline-outside
    onclick={() => void decline.press()}
>
    <svg
        viewBox="{-DeclineRadius} {-DeclineRadius} {2 * DeclineRadius} {2 * DeclineRadius}"
        width={size}
        height={size}
        overflow="visible"
        aria-hidden="true"
    >
        <DeclineFace />
    </svg>
</button>

<style>
    /* Its places are measured from inside the popup's 2 px rim. */
    .outside {
        position: absolute;
        top: -2px;
        left: calc(100% + 2px + var(--gap));
        width: var(--cross);
        height: var(--cross);
        line-height: 0;
    }

    .outside.over {
        top: auto;
        right: -2px;
        bottom: calc(100% + 2px + var(--gap));
        left: auto;
    }

    .outside::after {
        position: absolute;
        content: '';
        inset: -9px -10px -9px calc(-1 * var(--gap));
    }

    .outside.over::after {
        inset: -3px;
    }
</style>
