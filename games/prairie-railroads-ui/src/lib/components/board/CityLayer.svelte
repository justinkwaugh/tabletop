<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        GROWN_RING_GAP,
        START_HALF_SIZE,
        TARGET_REACH,
        cityRadius,
        type BoardLayout
    } from '$lib/utils/boardLayout.js'
    import { pointList } from '$lib/utils/mapGeometry.js'
    import { nameHalo } from '$lib/utils/boardLook.js'
    import { NAME_FONT_SIZE, mapLabels, nameBox } from '$lib/utils/mapLabels.js'
    import { CITY_CENTRE_RADIUS, OUTER_RING_GAP, placeLook } from '$lib/utils/placeStyle.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    // Centred text sits on the alphabetic baseline, lowered by a share of its size.
    const INCOME_SHIFT = 0.36
    // A start city's ink square, and the cream inset drawn inside it.
    const START_INSET = 7.5

    const labels = $derived(mapLabels(layout.map))
    const cities = $derived(
        layout.map.cities.map((city) => {
            const grown = gameSession.shownState.grown.includes(city.id)
            return {
                city,
                at: layout.cities[city.id],
                radius: cityRadius(city),
                grown,
                look: placeLook(city, grown),
                income: gameSession.shownState.cityIncome(city.id),
                label: labels.cityLabels[city.id],
                // No ring while a save is in flight.
                target: gameSession.canAct && gameSession.growthTargets.includes(city.id)
            }
        })
    )

    // A hub is a hexagon with its fixed income inside, a corner at the top.
    function hexagon(at: { x: number; y: number }, radius: number): string {
        return pointList(
            [0, 1, 2, 3, 4, 5].map((corner) => {
                const angle = (Math.PI / 3) * corner - Math.PI / 2
                return {
                    x: at.x + radius * Math.cos(angle),
                    y: at.y + radius * Math.sin(angle)
                }
            })
        )
    }
</script>

<g class="cities">
    {#each cities as entry (entry.city.id)}
        {@const look = entry.look}
        <g data-city={entry.city.id}>
            {#if look.shape === 'square'}
                <rect
                    class="place"
                    x={entry.at.x - START_HALF_SIZE}
                    y={entry.at.y - START_HALF_SIZE}
                    width={START_HALF_SIZE * 2}
                    height={START_HALF_SIZE * 2}
                    fill="var(--pr-start)"
                ></rect>
                <rect
                    x={entry.at.x - START_INSET}
                    y={entry.at.y - START_INSET}
                    width={START_INSET * 2}
                    height={START_INSET * 2}
                    fill="none"
                    stroke="var(--pr-land)"
                    stroke-width="1.4"
                ></rect>
            {:else if look.shape === 'hexagon'}
                <polygon
                    class="place"
                    points={hexagon(entry.at, look.radius)}
                    fill="var(--pr-hub)"
                    stroke="var(--pr-slate)"
                    stroke-width="2.2"
                ></polygon>
                <text
                    class="income"
                    x={entry.at.x}
                    y={entry.at.y}
                    dy={look.incomeSize * INCOME_SHIFT}
                    style:font-size="{look.incomeSize}px">{entry.income}</text
                >
            {:else}
                {#if look.outerRing}
                    <circle
                        cx={entry.at.x}
                        cy={entry.at.y}
                        r={look.radius + OUTER_RING_GAP}
                        fill="none"
                        stroke="var(--pr-grown-ring)"
                        stroke-width="1.3"
                    ></circle>
                {/if}
                <circle
                    class="place"
                    cx={entry.at.x}
                    cy={entry.at.y}
                    r={look.radius}
                    fill={look.rim ? 'var(--pr-city-rim)' : look.fill}
                    stroke="var(--pr-ink)"
                    stroke-width={look.strokeWidth}
                ></circle>
                {#if look.rim}
                    <circle cx={entry.at.x} cy={entry.at.y} r={CITY_CENTRE_RADIUS} fill={look.fill}
                    ></circle>
                {/if}
                <text
                    class="income"
                    x={entry.at.x}
                    y={entry.at.y}
                    dy={look.incomeSize * INCOME_SHIFT}
                    style:font-size="{look.incomeSize}px">{entry.income}</text
                >
            {/if}
        </g>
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
                    r={entry.radius + GROWN_RING_GAP}
                    fill="transparent"
                    stroke="var(--pr-lit)"
                    stroke-width="3"
                ></circle>
            </g>
        {/if}
        <text
            class="name"
            x={entry.label.x}
            y={entry.label.y}
            style:font-size="{NAME_FONT_SIZE}px"
            style:stroke={nameHalo(
                gameSession.boardLook,
                entry.label.x + nameBox(entry.city.name, entry.label).width / 2
            )}>{entry.city.name}</text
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
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-weight: 700;
        text-anchor: middle;
    }

    /* Unhinted, so a name keeps the width its placement was sized for at any zoom: hinting rounds
       each glyph to whole device pixels, which at the board's small scales widens it. Only the
       names: the whole board unhinted repaints slower on a phone. */
    .name {
        fill: var(--pr-ink);
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-weight: 400;
        text-rendering: geometricPrecision;
        paint-order: stroke;
        stroke-width: 3px;
        stroke-linejoin: round;
    }
</style>
