<script lang="ts">
    import FeastBarrel from '$lib/components/guilds/FeastBarrel.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import { GoodsGap, GoodsLine, goodsSize, type GoodsAsked } from '$lib/model/goodsAsked.js'
    import type { PlateGood } from '$lib/model/ownPlate.js'
    import { PhoneBox } from '$lib/model/plateRow.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    /** R-4.3.3, R-4.10.2 */
    let {
        goods = [],
        room,
        paint,
        phone,
        across,
        press
    }: {
        goods?: readonly PlateGood[]
        room?: GoodsAsked
        paint: SeatPaint
        phone: boolean
        across?: number
        press?: (choice: PlateGood) => void
    } = $props()

    const Pictures = {
        desk: { press: 46, good: 30, barrel: 36 },
        phone: { press: PhoneBox.press, good: 26, barrel: 32 }
    }
    let picture = $derived(phone ? Pictures.phone : Pictures.desk)
    let kept = $derived(room && goodsSize(room, picture.press, across))
    let parts = $derived(
        [
            { feeds: true, name: 'To feed a pawn', goods: goods.filter(({ feeds }) => feeds) },
            { feeds: false, name: 'For your supply', goods: goods.filter(({ feeds }) => !feeds) }
        ].filter((part) => part.goods.length > 0)
    )
</script>

{#snippet pieces(shown: readonly PlateGood[])}
    {#each shown as choice (choice.label)}
        <button
            type="button"
            class="good"
            class:feeds={choice.feeds}
            aria-label={choice.label}
            aria-pressed={choice.picked}
            title={choice.label}
            data-plate-good={choice.intoBarrel ? 'barrel' : choice.good}
            data-good-feeds={choice.feeds ? '' : undefined}
            onclick={() => press?.(choice)}
        >
            {#if choice.intoBarrel}
                <FeastBarrel {paint} size={picture.barrel} />
            {:else}
                <GoodToken good={choice.good} size={picture.good} />
            {/if}
        </button>
    {/each}
{/snippet}

{#if kept}
    <div style:width="{kept.width}px" style:height="{kept.height}px"></div>
{:else}
    <div
        class="goods"
        class:stacked={across !== undefined}
        style:--press="{picture.press}px"
        style:--gap="{GoodsGap}px"
        style:--line="{GoodsLine}px"
        style:--across={across}
        role="group"
        aria-label="The good this tile brings"
        data-plate-goods
    >
        {#each parts as part, index (part.name)}
            {#if index > 0}
                <span class="between" data-goods-line></span>
            {/if}
            {#if parts.length > 1}
                <div class="part" role="group" aria-label={part.name}>
                    {@render pieces(part.goods)}
                </div>
            {:else}
                {@render pieces(part.goods)}
            {/if}
        {/each}
    </div>
{/if}

<style>
    .goods,
    .part {
        display: flex;
        gap: var(--gap);
    }

    .goods:has(.part) {
        gap: 0;
    }

    .goods.stacked {
        flex-direction: column;
        align-items: center;
    }

    .stacked .part {
        max-width: calc(var(--across) * (var(--press) + var(--gap)) - var(--gap));
        flex-wrap: wrap;
    }

    .between {
        width: 1px;
        margin-inline: calc((var(--line) - 1px) / 2);
        background: var(--feudum-text-muted);
    }

    .stacked .between {
        width: 100%;
        height: 1px;
        margin: calc((var(--line) - 1px) / 2) 0;
    }

    .good {
        display: grid;
        width: var(--press);
        height: var(--press);
        flex-shrink: 0;
        place-items: center;
        border-radius: 8px;
        background: color-mix(in srgb, var(--feudum-parchment) 12%, transparent);
        line-height: 0;
        cursor: pointer;
    }

    .good.feeds {
        box-shadow: inset 0 0 0 2px var(--feudum-accent);
    }

    .good:hover {
        background: color-mix(in srgb, var(--feudum-parchment) 28%, transparent);
    }

    .good:focus-visible {
        outline: 2px solid var(--feudum-text);
        outline-offset: 2px;
    }
</style>
