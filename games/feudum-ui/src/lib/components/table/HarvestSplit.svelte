<script lang="ts">
    import CreamPlate from '$lib/components/pieces/CreamPlate.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import type { DealtGood, HarvestSplit } from '$lib/model/harvestDeal.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import {
        DealtGap,
        DealtGoodSize,
        splitAcross,
        SplitRowPadding
    } from '$lib/model/pictureSize.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    /** R-3.11.1, R-3.11.2 */
    let { split, paint, hold }: { split: HarvestSplit; paint: SeatPaint; hold?: PhoneHold } =
        $props()

    const Place = 32
    let across = $derived(splitAcross(hold))
</script>

{#snippet row(place: 'farm' | 'seat', label: string, goods: readonly DealtGood[])}
    <div class="row" role="group" aria-label={label} data-split-row={place}>
        <span class="place">
            {#if place === 'farm'}
                <LocationDisc kind="farm" size={Place} />
            {:else}
                <SeatToken kind="marker" {paint} size={Place} />
            {/if}
        </span>
        <span class="goods" style:--across={Math.min(across, goods.length)}>
            {#each goods as { row: name, good } (name)}
                <span data-row={name}>
                    <CreamPlate dealt={DealtGoodSize}>
                        <GoodToken {good} size={DealtGoodSize} />
                    </CreamPlate>
                </span>
            {/each}
        </span>
    </div>
{/snippet}

<div
    class:narrow={hold === 'sideways'}
    style:--row-padding="{SplitRowPadding / 2}px"
    style:--gap="{DealtGap}px"
    data-popup-split
>
    {#if split.farm.length > 0}
        {@render row('farm', 'Onto the farm', split.farm)}
    {/if}
    {#if split.seat.length > 0}
        {@render row('seat', `To ${paint.owner}`, split.seat)}
    {/if}
</div>

<style>
    .row {
        display: flex;
        align-items: center;
        gap: 13px;
        padding: var(--row-padding) 8px var(--row-padding) 10px;
    }

    .row + .row {
        border-top: 1px solid color-mix(in srgb, var(--feudum-accent) 40%, transparent);
    }

    .narrow .row {
        gap: 6px;
        padding-inline: 6px;
    }

    .narrow .goods {
        column-gap: 3px;
    }

    .place {
        display: flex;
        line-height: 0;
    }

    .goods {
        display: grid;
        grid-template-columns: repeat(var(--across), auto);
        gap: var(--gap);
        line-height: 0;
    }
</style>
