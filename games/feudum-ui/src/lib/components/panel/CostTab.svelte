<script lang="ts">
    import AnyGood from '$lib/components/pieces/AnyGood.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import TextMark from '$lib/components/pieces/TextMark.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import {
        costCount,
        CostPicture,
        CostTabHeight,
        costWords,
        gainedCount,
        type CostPiece
    } from '$lib/model/costTab.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { CardBox } from '$lib/utils/cardShape.js'

    /** R-4.3.3, R-4.4.2 */
    let {
        costs,
        paint,
        gives = [],
        side = false,
        stacked = false,
        lit = false
    }: {
        costs: readonly CostPiece[]
        paint: SeatPaint
        gives?: readonly CostPiece[]
        side?: boolean
        stacked?: boolean
        lit?: boolean
    } = $props()

    let size = $derived(side ? CostPicture.side : CostPicture.popup)
    let writWidth = $derived((size * CardBox.width) / CardBox.height)
</script>

{#snippet pieces(shown: readonly CostPiece[], gained: boolean)}
    {#each shown as cost, index (index)}
        <span
            class="inline-flex items-center gap-0.5"
            data-cost-piece={cost.kind}
            data-cost-short={cost.kind === 'good' && cost.short ? '' : undefined}
            aria-hidden="true"
        >
            {#if cost.kind === 'shilling'}
                <ShillingToken value={1} {size} />
            {:else if cost.kind === 'good'}
                <span class="good" class:short={cost.short}>
                    <GoodToken good={cost.good} {size} />
                </span>
            {:else if cost.kind === 'goods'}
                <AnyGood {size} />
            {:else if cost.kind === 'bead'}
                <svg viewBox="0 0 20 20" width={size} height={size} data-cost-bead>
                    <circle
                        cx="10"
                        cy="10"
                        r="7"
                        fill="var(--feudum-bead)"
                        stroke="var(--feudum-ink)"
                        stroke-width="1.4"
                    ></circle>
                </svg>
            {:else if cost.kind === 'marker'}
                <SeatToken kind="marker" {paint} {size} />
            {:else if cost.kind === 'writ'}
                <WritFace faceShown={false} width={writWidth} />
            {:else if cost.kind === 'seal'}
                <SealFace faceShown={false} {size} />
            {:else if cost.kind === 'vessel'}
                <VesselToken vessel={cost.vessel} size={size + 4} />
            {:else if cost.kind === 'vp'}
                <TextMark kind="vp" label="vp" />
            {:else if cost.kind === 'beads'}
                <SealFace faceShown beadValue={cost.bead} {size} />
                <svg viewBox="0 0 10 10" width="10" height="10" data-cost-arrow>
                    <path
                        d="M1 5 H8 M5.5 2.5 L8 5 L5.5 7.5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.4"
                    ></path>
                </svg>
                <SealFace faceShown={false} {size} />
            {/if}
            {#if cost.kind === 'pips'}
                {#each { length: cost.of } as _, pip (pip)}
                    <span
                        class="pip"
                        class:filled={pip < cost.filled}
                        data-cost-pip={pip < cost.filled ? 'filled' : 'empty'}
                    ></span>
                {/each}
            {:else if cost.kind !== 'beads'}
                {@const count = gained ? gainedCount(cost.count) : costCount(cost.count)}
                {#if count !== undefined}
                    <span data-cost-count>{count}</span>
                {/if}
            {/if}
        </span>
    {/each}
{/snippet}

<div
    class="tab"
    class:side
    class:stacked={stacked && costs.length > 0 && gives.length > 0}
    class:told={side && !lit}
    style:--tab-height="{CostTabHeight}px"
    role="img"
    aria-label={costWords(costs, gives)}
    data-cost-tab
>
    {@render pieces(costs, false)}
    {#if gives.length > 0}
        <svg viewBox="0 0 12 10" width="12" height="10" aria-hidden="true" data-cost-arrow>
            <path
                d="M1 5 H10 M7 2 L10 5 L7 8"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
            ></path>
        </svg>
        <span class="inline-flex items-center gap-1" data-cost-gives>
            {@render pieces(gives, true)}
        </span>
    {/if}
</div>

<style>
    .tab {
        display: inline-flex;
        box-sizing: border-box;
        height: var(--tab-height);
        align-items: center;
        gap: 6px;
        padding: 0 8px;
        border: 2px solid var(--feudum-accent);
        border-bottom-width: 0;
        border-radius: 10px 10px 0 0;
        background-color: var(--feudum-surface-raised);
        color: var(--feudum-accent-light);
        font-size: 17px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .tab.side {
        max-width: 100%;
        height: auto;
        min-height: var(--tab-height);
        flex-wrap: wrap;
        justify-content: center;
        gap: 2px 4px;
        padding: 2px 6px;
        border-bottom-width: 2px;
        border-radius: 10px;
    }

    .tab.stacked {
        min-height: 44px;
        align-content: center;
    }

    .tab.stacked [data-cost-gives] {
        flex-basis: 100%;
        justify-content: center;
    }

    .tab.told {
        border-color: var(--feudum-text-muted);
        color: var(--feudum-told-ink);
    }

    /* R-4.3.3 Drawn, with no filter, which phones are slow at. */
    .good {
        display: inline-flex;
        border-radius: 50%;
        line-height: 0;
    }

    .tab:not(.side) .good:not(.short) {
        border-radius: 5px;
        background: var(--feudum-good-plate);
        box-shadow: 0 0 0 2px var(--feudum-good-plate);
    }

    .good.short {
        box-shadow: 0 0 0 2px var(--feudum-danger);
    }

    /* R-3.11.3 */
    .pip {
        width: 10px;
        height: 10px;
        border: 1.5px solid currentColor;
        border-radius: 50%;
    }

    .pip.filled {
        background-color: currentColor;
    }
</style>
