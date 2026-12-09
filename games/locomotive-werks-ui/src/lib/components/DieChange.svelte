<script lang="ts">
    import { faceAfterSale, type SalePlan } from '@tabletop/locomotive-werks'
    import SaleDie from './SaleDie.svelte'

    // What a sale does to its order die, as the engine will do it: a lowered die as the die
    // before → the die after, with no numerals; a die that fills as the die with a tick and
    // "fills", with no arrow. `separated` adds the dot that leads into the units on a button.
    let {
        plan,
        size,
        separated = false
    }: { plan: SalePlan; size: number; separated?: boolean } = $props()

    const after = $derived(faceAfterSale(plan))
</script>

<span class="change">
    {#if after === undefined}
        <SaleDie face={plan.face} {size} fills />
        <span class="fills">fills</span>{#if separated}<span class="dot">·</span>{/if}
    {:else}
        <SaleDie face={plan.face} {size} />
        <span class="arrow" aria-hidden="true">→</span>
        <SaleDie face={after} {size} />
    {/if}
</span>

<style>
    .change {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 3px;
    }

    .arrow {
        padding: 0 1px;
        font:
            700 15px 'Helvetica Neue',
            Arial,
            sans-serif;
    }

    .fills {
        margin-left: 4px;
        font-weight: 700;
    }

    .dot {
        margin: 0 1px;
        font-weight: 700;
    }
</style>
