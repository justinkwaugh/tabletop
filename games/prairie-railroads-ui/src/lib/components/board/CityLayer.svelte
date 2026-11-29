<script lang="ts">
    import { CityKind } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        GROWN_RING_GAP,
        HUB_RADIUS,
        START_HALF_SIZE,
        TARGET_REACH,
        cityRadius,
        type BoardLayout
    } from '$lib/utils/boardLayout.js'
    import { pointList } from '$lib/utils/mapGeometry.js'
    import { NAME_FONT_SIZE, mapLabels } from '$lib/utils/mapLabels.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    // Centred text sits on the alphabetic baseline, lowered by a share of its size.
    const INCOME_FONT_SIZE = 12
    const INCOME_SHIFT = INCOME_FONT_SIZE * 0.35

    const labels = $derived(mapLabels(layout.map))
    const cities = $derived(
        layout.map.cities.map((city) => ({
            city,
            at: layout.cities[city.id],
            radius: cityRadius(city),
            grown: gameSession.shownState.grown.includes(city.id),
            income: gameSession.shownState.cityIncome(city.id),
            label: labels.cityLabels[city.id],
            target: gameSession.growthTargets.includes(city.id)
        }))
    )

    // A hub is a hexagon with its fixed income inside, a corner at the top.
    function hexagon(at: { x: number; y: number }): string {
        return pointList(
            [0, 1, 2, 3, 4, 5].map((corner) => {
                const angle = (Math.PI / 3) * corner - Math.PI / 2
                return {
                    x: at.x + HUB_RADIUS * Math.cos(angle),
                    y: at.y + HUB_RADIUS * Math.sin(angle)
                }
            })
        )
    }

    // A growth target wears a gold ring where a grown city's ring would be: only cities that
    // have not grown are targets.
    const TARGET_GAP = GROWN_RING_GAP
</script>

<g class="cities">
    {#each cities as entry (entry.city.id)}
        {#if entry.city.kind === CityKind.Start}
            <rect
                x={entry.at.x - START_HALF_SIZE + 1}
                y={entry.at.y - START_HALF_SIZE + 1}
                width={(START_HALF_SIZE - 1) * 2}
                height={(START_HALF_SIZE - 1) * 2}
                fill="var(--pr-start)"
                stroke="var(--pr-panel)"
                stroke-width="1.5"
            ></rect>
            <rect
                x={entry.at.x - START_HALF_SIZE}
                y={entry.at.y - START_HALF_SIZE}
                width={START_HALF_SIZE * 2}
                height={START_HALF_SIZE * 2}
                fill="none"
                stroke="var(--pr-start)"
                stroke-width="1"
            ></rect>
        {:else if entry.city.kind === CityKind.Hub}
            <polygon
                points={hexagon(entry.at)}
                fill="var(--pr-panel)"
                stroke="var(--pr-ink)"
                stroke-width="1.8"
            ></polygon>
            <text class="income" x={entry.at.x} y={entry.at.y} dy={INCOME_SHIFT}
                >{entry.income}</text
            >
        {:else}
            {#if entry.grown}
                <circle
                    cx={entry.at.x}
                    cy={entry.at.y}
                    r={entry.radius + GROWN_RING_GAP}
                    fill="var(--pr-panel)"
                    stroke="var(--pr-grown)"
                    stroke-width="2.6"
                ></circle>
            {/if}
            <circle
                cx={entry.at.x}
                cy={entry.at.y}
                r={entry.radius}
                fill="var(--pr-panel)"
                stroke="var(--pr-ink)"
                stroke-width="1.6"
            ></circle>
            <text class="income" x={entry.at.x} y={entry.at.y} dy={INCOME_SHIFT}
                >{entry.income}</text
            >
        {/if}
        {#if entry.target}
            <!-- Everything within reach of the city takes the press; only the ring is drawn. -->
            <g
                class="target"
                role="button"
                tabindex="0"
                aria-label="Grow {entry.city.name}"
                onclick={() => gameSession.chooseGrowth(entry.city.id)}
                onkeydown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        void gameSession.chooseGrowth(entry.city.id)
                    }
                }}
            >
                <circle cx={entry.at.x} cy={entry.at.y} r={TARGET_REACH} fill="transparent"
                ></circle>
                <circle
                    class="ring"
                    cx={entry.at.x}
                    cy={entry.at.y}
                    r={entry.radius + TARGET_GAP}
                    fill="transparent"
                    stroke="var(--pr-gold)"
                    stroke-width="2.6"
                    stroke-dasharray="4 2.5"
                ></circle>
            </g>
        {/if}
        <text class="name" x={entry.label.x} y={entry.label.y} style:font-size="{NAME_FONT_SIZE}px"
            >{entry.city.name}</text
        >
    {/each}
</g>

<style>
    /* Only the targets take a press, so no city's icon, income or name covers a segment's. */
    .cities {
        pointer-events: none;
    }

    .target {
        cursor: pointer;
        outline: none;
        pointer-events: auto;
    }

    .target:focus-visible .ring {
        stroke: var(--pr-ink);
    }

    .income {
        fill: var(--pr-ink);
        font-size: 12px;
        font-weight: 800;
        text-anchor: middle;
    }

    .name {
        fill: var(--pr-ink);
        font-weight: 600;
        paint-order: stroke;
        stroke: var(--pr-paper);
        stroke-width: 3.5px;
        stroke-linejoin: round;
    }
</style>
