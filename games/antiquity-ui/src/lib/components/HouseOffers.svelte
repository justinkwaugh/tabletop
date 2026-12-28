<script lang="ts" module>
    export const HOUSES_IN_ROW = 4
</script>

<script lang="ts">
    import { BuildingType, costSize } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import HouseCost from './HouseCost.svelte'
    import PieceIcon from './PieceIcon.svelte'

    let { all }: { all: boolean } = $props()

    const session = getGameSession()
    const { city } = session

    const cheapest = $derived(
        city.houses.toSorted(
            (a, b) =>
                Number(b.affordable) - Number(a.affordable) ||
                costSize(a.cost) - costSize(b.cost) ||
                a.house - b.house
        )
    )
    const heldHouse = $derived(session.tool?.kind === 'building' ? session.tool.house : undefined)
    const shown = $derived.by(() => {
        if (all) return city.houses
        const next = cheapest.slice(0, HOUSES_IN_ROW)
        const held = city.houses.find(({ house }) => house === heldHouse)
        const row = held && !next.includes(held) ? [...next.slice(0, -1), held] : next
        return row.toSorted((a, b) => a.house - b.house)
    })
    const rows = $derived(
        Array.from({ length: Math.ceil(shown.length / HOUSES_IN_ROW) }, (_unused, index) =>
            shown.slice(index * HOUSES_IN_ROW, (index + 1) * HOUSES_IN_ROW)
        )
    )
</script>

{#each rows as row, index (row[0].house)}
    <div class="row">
        <span class="heads">
            {#if index === 0}<PieceIcon type={BuildingType.House} square={40} />{/if}
            <span class="label">Cost</span>
        </span>
        <div class="houses">
            {#each row as { house, cost, affordable, free } (house)}
                <button
                    type="button"
                    class="house"
                    class:held={heldHouse === house}
                    aria-pressed={heldHouse === house}
                    onclick={() => city.pickUp(BuildingType.House, house)}
                >
                    <HouseCost {house} {cost} {free} off={!affordable} held={heldHouse === house} />
                </button>
            {/each}
        </div>
    </div>
{/each}

<style>
    .row {
        display: grid;
        grid-template-columns: 62px minmax(0, 1fr);
        gap: 6px;
        padding: 6px 5px 0;
    }

    .row + .row {
        border-top: 1px solid var(--aq-list-line);
    }

    .heads {
        position: relative;
        display: grid;
        justify-items: center;
    }

    .label {
        position: absolute;
        top: 41px;
        font-size: 14px;
        line-height: 1.2;
        color: var(--aq-list-quiet);
    }

    .houses {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }

    .held {
        background: var(--aq-paper-bright);
        outline: 2px solid var(--aq-ink);
        outline-offset: -1px;
    }

    @media (hover: hover) {
        .house:not(.held):hover {
            background: var(--aq-list-hover);
        }
    }

    @container stage (width < 340px) {
        .row {
            grid-template-columns: 58px minmax(0, 1fr);
            gap: 10px;
        }

        .houses {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @container stage (width < 220px) {
        .row {
            grid-template-columns: minmax(0, 1fr);
        }

        .heads {
            display: none;
        }
    }

    @container offers (height < 205px) {
        .row {
            grid-template-columns: auto auto;
            border: 0;
            padding-block: 0;
        }

        .houses {
            grid-template-columns: repeat(4, 74px);
        }
    }
</style>
