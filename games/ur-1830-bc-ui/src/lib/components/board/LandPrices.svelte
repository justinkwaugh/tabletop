<script lang="ts">
    import {
        INTERVENTION_BOX,
        LAND_TYPES,
        priceAt,
        type LandType,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'
    import { ZIGGURAT } from './CityMark.svelte'

    // What settled land trades at, by type, cheapest type first: the ordinary price, then a
    // city's, the next price up the bar.
    let { prices }: { prices: UrGameState['prices'] } = $props()

    const NAME: Record<LandType, string> = {
        hills: 'Hills',
        forest: 'Forest',
        savannah: 'Savannah',
        desert: 'Desert'
    }

    // A city takes the next highest box among the land markers, or its own when none is higher.
    function cityBox(boxes: Record<LandType, number>, type: LandType): number {
        const higher = LAND_TYPES.map((other) => boxes[other]).filter((box) => box > boxes[type])
        return higher.length > 0 ? Math.min(...higher) : boxes[type]
    }

    const cells = $derived(
        LAND_TYPES.toReversed().map((type) => ({
            type,
            land: priceAt(prices[type]),
            city: priceAt(cityBox(prices, type)),
            low: prices[type] <= INTERVENTION_BOX
        }))
    )
</script>

<div class="land">
    <div class="prices" role="table" aria-label="Land prices">
        <div class="line" role="row">
            <span class="label" role="rowheader">Market</span>
            {#each cells as cell (cell.type)}
                <span
                    class="cell"
                    class:low={cell.low}
                    role="cell"
                    style:--land={BOARD_TERRAIN[cell.type].paper}
                    title="{NAME[cell.type]}: {cell.land}, city {cell.city}"
                >
                    <span class="price">{cell.land}</span>
                    <span class="slash">/</span>
                    <svg class="city" viewBox="-44 -35 88 69" aria-label="city">
                        <path d={ZIGGURAT} fill="currentColor"></path>
                    </svg>
                    <span class="price city-price">{cell.city}</span>
                </span>
            {/each}
        </div>
    </div>
</div>

<style>
    .land {
        container-type: inline-size;
    }
    .prices {
        display: flex;
        font-family: 'Ur Inter', sans-serif;
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        color: var(--ur-bitumen);
    }
    .line {
        display: grid;
        grid-template-columns: max-content repeat(4, max-content);
        align-items: center;
        gap: 4px;
    }
    .label {
        text-align: right;
        color: #8a7860;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }
    .cell {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 3px;
        padding: 1px 6px;
        border-radius: 3px;
        background: var(--land);
        box-shadow: inset 0 0 0 1px rgba(28, 18, 12, 0.35);
        white-space: nowrap;
    }
    .price {
        min-width: 3ch;
        text-align: right;
        font-weight: 700;
    }
    .cell.low .price:not(.city-price) {
        color: #9c2a20;
    }
    .slash {
        opacity: 0.55;
    }
    .city {
        flex: none;
        width: 11px;
        height: 9px;
        opacity: 0.8;
        margin-left: 2px;
    }
    .city-price {
        text-align: left;
    }
    /* A phone's panel: tighter chips so the four land types share one line. */
    @container (max-width: 380px) {
        .prices {
            font-size: 12px;
        }
        .line {
            grid-template-columns: 40px repeat(4, minmax(0, 1fr));
            gap: 3px;
            width: 100%;
        }
        .label {
            font-size: 9px;
            letter-spacing: 0;
        }
        .cell {
            gap: 1px;
            padding: 1px 3px;
        }
        .price {
            min-width: 0;
        }
        .city {
            width: 10px;
            height: 8px;
            margin-left: 1px;
        }
    }
</style>
