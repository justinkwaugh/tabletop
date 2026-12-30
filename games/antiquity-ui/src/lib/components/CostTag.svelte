<script lang="ts">
    import { Good, type Cost, type Shortfall } from '@tabletop/antiquity'
    import { kindsAsked } from '$lib/words/costWords.js'
    import GoodToken from './GoodToken.svelte'

    let { cost, short, size = 19 }: { cost: Cost; short?: Shortfall; size?: number } = $props()

    const named = $derived([
        ...tokens(Good.Wood, cost.wood ?? 0, short?.wood ?? 0),
        ...tokens(Good.Stone, cost.stone ?? 0, short?.stone ?? 0)
    ])

    function tokens(good: Good, count: number, missing: number) {
        return Array.from({ length: count }, (_unused, index) => ({
            good,
            faint: index >= count - missing
        }))
    }
    const kinds = $derived(kindsAsked(cost))
</script>

<span class="cost">
    {#each named as { good, faint }, index (index)}<GoodToken {good} {faint} {size} />{/each}
    {#each kinds as kind, index (kind)}<span>{kind}{index < kinds.length - 1 ? ',' : ''}</span
        >{/each}
</span>

<style>
    .cost {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 4px;
    }
</style>
