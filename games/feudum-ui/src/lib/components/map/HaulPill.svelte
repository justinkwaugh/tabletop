<script lang="ts">
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import { ChipGap } from '$lib/model/chipLayout.js'
    import { ChipHeight } from '$lib/model/chipSize.js'
    import { HaulRim } from '$lib/model/haulTabs.js'
    import { chipLayout, ChipPieceSize, fansGoods, HaulFan } from '$lib/model/spaceChips.js'

    let { chip, tells = false }: { chip: BoardChip; tells?: boolean } = $props()

    const PlateMargin = 1

    let layout = $derived(chipLayout(chip))
    let left = $derived(-layout.innerWidth / 2)
    let fans = $derived(fansGoods(chip))
    let good = $derived(fans ? HaulFan.good : ChipPieceSize)
    let pieces = $derived(
        (chip.art ?? []).map((art, index) => ({ art, ...layout.pieces[index] })).toReversed()
    )
</script>

{#snippet number(x: number, text: string | undefined, named: Record<string, number | undefined>)}
    <text
        {x}
        y="8.5"
        font-size="24"
        font-weight="800"
        fill={tells ? 'var(--feudum-told-ink)' : 'var(--feudum-accent)'}
        style:font-family="var(--feudum-font-number)"
        {...named}>{text}</text
    >
{/snippet}

<rect
    x={left}
    y={-ChipHeight / 2}
    width={layout.innerWidth}
    height={ChipHeight}
    rx={ChipHeight / 2}
    fill="var(--feudum-primary)"
    stroke={tells ? 'var(--feudum-text-muted)' : 'var(--feudum-accent)'}
    stroke-width={HaulRim}
></rect>
{#each pieces as { art, x, text } (x)}
    {#if art.kind === 'good'}
        <rect
            x={left + x - PlateMargin}
            y={-good / 2 - PlateMargin}
            width={good + 2 * PlateMargin}
            height={good + 2 * PlateMargin}
            rx={fans ? 5 : 6}
            fill="var(--feudum-good-plate)"
            stroke={fans ? 'var(--feudum-primary)' : undefined}
            stroke-width="1.6"
            data-chip-plate
        ></rect>
        <GoodToken good={art.good} size={good} x={left + x} y={-good / 2} />
        {#if text !== undefined}
            {@render number(left + x + good + ChipGap, text, { 'data-chip-count': art.count })}
        {/if}
    {:else if art.kind === 'total'}
        {@render number(left + x, text, { 'data-chip-total': art.count })}
    {/if}
{/each}
