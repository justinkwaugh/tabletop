<script lang="ts">
    import {
        MODE_OF_ACTION,
        REGIME_NAMES,
        SPECIAL_ACTION_NAMES,
        type Impact,
        type Mode,
        type SpecialAction
    } from '@tabletop/pax-pamir'
    import { IMPACT_NAMES } from '$lib/utils/cardText.js'
    import { modeArt } from '$lib/utils/art.js'
    import { MODE_COLORS } from '$lib/utils/palette.js'
    import type { PictogramName } from '$lib/utils/pictograms.js'
    import Pictogram from './Pictogram.svelte'

    // One of the icons in the middle of a card: a special action on its colored plate, an impact
    // in plain ink, or the regime the card brings.
    let {
        action,
        impact,
        regime,
        height = 21
    }: { action?: SpecialAction; impact?: Impact; regime?: Mode; height?: number } = $props()

    const label = $derived(
        action
            ? SPECIAL_ACTION_NAMES[action]
            : impact
              ? IMPACT_NAMES[impact]
              : regime
                ? `Regime change: ${REGIME_NAMES[regime]}`
                : ''
    )
    const icon: PictogramName | undefined = $derived(action ?? impact)
    const color = $derived(action ? MODE_COLORS[MODE_OF_ACTION[action]] : 'transparent')
</script>

<span
    class="plate"
    class:action={action !== undefined}
    role="img"
    aria-label={label}
    title={label}
    style:height="{height}px"
    style:width="{height * 1.32}px"
    style:background={color}
>
    {#if icon}
        <Pictogram
            name={icon}
            size={height * (icon === 'counterEspionage' ? 1.06 : 0.78)}
            plate={color}
        />
    {:else if regime}
        <svg viewBox="0 0 26 20" width={height * 1.3} {height} aria-hidden="true">
            <path
                d="M3 18C2 8 8 4 17 4.5V.8L25 7l-8 6V9C9.5 8.5 7 11 7.5 18Z"
                fill={MODE_COLORS[regime]}
            ></path>
        </svg>
        <img src={modeArt(regime)} alt="" style:width="{height * 0.78}px" />
    {/if}
</span>

<style>
    .plate {
        position: relative;
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        color: var(--pp-ink);
        vertical-align: middle;
    }
    .plate.action {
        border-radius: 3px;
        box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.55);
        color: #fff;
    }
    .plate > svg {
        position: absolute;
        inset: 0;
    }
    img {
        position: absolute;
        bottom: -1px;
        right: 1px;
    }
</style>
