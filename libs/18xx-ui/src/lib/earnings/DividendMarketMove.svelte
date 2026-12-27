<script lang="ts">
    import type { StockMarketChart, StockMarketMove } from '@tabletop/18xx'
    import { counted } from '../presentation/count.js'
    let { chart, price, move }: { chart: StockMarketChart; price: number; move?: StockMarketMove } =
        $props()
    const steps = $derived(move?.steps ?? 0)
    const to = $derived(move && chart.space(move.toMarketSpaceId))
    const falls = $derived.by(() => {
        if (!move || !to) return false
        const from = chart.space(move.fromMarketSpaceId)
        // Neighbouring spaces can share a price, as 1817's acquisition spaces do.
        return to.price === from.price ? to.column < from.column : to.price < from.price
    })
</script>

{#if to && steps}
    <b
        >{price}
        <span
            class="arrows"
            class:falls
            role="img"
            aria-label="{falls ? 'down' : 'up'} {counted(steps, 'step')}"
            >{#each { length: steps }, index (index)}<span>{falls ? '↓' : '→'}</span>{/each}</span
        >
        {to.price}</b
    >
{:else}
    <b>stays at {price}</b>
{/if}

<style>
    b {
        font-weight: 600;
        white-space: nowrap;
    }
    .arrows {
        display: inline-flex;
        gap: 4px;
        margin: 0 3px;
        font-size: 1.25em;
        line-height: 1;
    }
    .falls {
        color: var(--rail-negative, #b33a32);
    }
</style>
