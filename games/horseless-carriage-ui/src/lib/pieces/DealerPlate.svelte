<script lang="ts">
    import {
        DIMENSIONS,
        VEHICLES,
        WINDOW_SIZES,
        stationName,
        type Brochure,
        type VehicleCounts
    } from '@tabletop/horseless-carriage'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import SpecChip from './SpecChip.svelte'
    import VehicleMark from './VehicleMark.svelte'

    // The enamel plate of a dealership: what its cars can do, how many there are and its window.
    let {
        brochure,
        playerId,
        stock = brochure.makes,
        note
    }: {
        brochure: Brochure
        playerId: string
        stock?: VehicleCounts
        /** Said in place of the window. */
        note?: string
    } = $props()
    const session = getGameSession()
    const view = $derived(WINDOW_SIZES[brochure.window])
    const wares = $derived(VEHICLES.filter((vehicle) => brochure.makes[vehicle] > 0))
    const words = $derived(brochure.meetsMinimums ? note : 'Below minimum')
</script>

<span class="plate hc-plate">
    <span
        class="band"
        style:color={session.inkOn(playerId)}
        style:background={session.colorOf(playerId)}
        >{stationName(brochure.type, session.brandOf(playerId))}</span
    >
    <span class="specs">
        {#each DIMENSIONS as dimension (dimension)}<SpecChip
                {dimension}
                value={brochure.specs[dimension]}
                size={session.compact ? 18 : 23}
                off={brochure.specs[dimension] === 0}
            />{/each}
    </span>
    <span class="foot">
        {#each wares as vehicle (vehicle)}<VehicleMark
                {vehicle}
                count={stock[vehicle]}
                size={wares.length > 1 ? 24 : session.compact ? 28 : 33}
            />{/each}
        {#if words}<small>{words}</small>
        {:else}
            <svg
                viewBox="0 0 {view.width * 9 + 2} {view.height * 9 + 2}"
                width={view.width * 9 + 2}
                height={view.height * 9 + 2}
                role="img"
                aria-label="Window of {view.width} by {view.height} niches"
            >
                {#each { length: view.width * view.height } as _pane, index (index)}
                    <rect
                        x={1 + (index % view.width) * 9}
                        y={1 + Math.floor(index / view.width) * 9}
                        width="9"
                        height="9"
                    ></rect>
                {/each}
            </svg>
        {/if}
    </span>
</span>

<style>
    .plate {
        display: flex;
        flex: none;
        flex-direction: column;
        width: 166px;
        padding-top: 3px;
    }

    .band {
        overflow: hidden;
        height: 25px;
        padding-left: 8px;
        border-block: 2.5px solid var(--hc-ink);
        font-family: var(--hc-display);
        font-size: 14px;
        line-height: 19px;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .specs {
        display: flex;
        gap: 4px;
        justify-content: space-between;
        padding: 4px 9px 0;
    }

    .foot {
        display: flex;
        gap: 7px;
        align-items: center;
        height: 30px;
        padding: 0 9px;
        font-size: 18px;
    }

    svg {
        margin-left: auto;
    }

    rect {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 1.7;
    }

    small {
        margin-left: auto;
        font-size: 14px;
        white-space: nowrap;
    }

    @container game (width < 780px) {
        .plate {
            width: 130px;
            padding-top: 2px;
            border-width: 2.5px;
        }

        .band {
            height: 19px;
            padding-left: 6px;
            border-width: 2px;
            font-size: 12px;
            line-height: 14px;
        }

        .specs {
            padding: 3px 6px 0;
        }

        .foot {
            gap: 5px;
            height: 24px;
            padding: 0 6px;
            font-size: 15px;
        }

        small {
            font-size: 12.5px;
        }
    }
</style>
