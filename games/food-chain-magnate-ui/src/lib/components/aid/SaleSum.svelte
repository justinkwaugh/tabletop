<script lang="ts">
    import type { Sale } from '@tabletop/food-chain-magnate'
    import { saleSum } from '$lib/utils/deliveryTags.js'
    import { money } from '$lib/utils/staff.js'
    import GoodIcon from '../GoodIcon.svelte'

    let { sale, total = false }: { sale: Sale; total?: boolean } = $props()
    const sum = $derived(saleSum(sale))
</script>

{#if sum}
    <span class="sum">
        <span class="part">{sum.items} × {money(sum.price)}</span>
        {#if sum.garden}
            <span class="part">× 2 <span class="why">garden</span></span>
        {/if}
        {#each sum.bonuses as bonus (bonus.good)}
            <span class="part">
                + {bonus.count > 1 ? `${bonus.count} × ` : ''}{money(bonus.each)}
                <GoodIcon good={bonus.good} size={14} />
                <span class="why">milestone</span>
            </span>
        {/each}
        {#if total}
            <span class="part">= <b>{money(sale.income)}</b></span>
        {/if}
    </span>
{/if}

<style>
    .sum {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 5px;
    }
    .part {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
    }
    .why {
        color: var(--fc-ink-soft);
    }
</style>
