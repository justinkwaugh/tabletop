<script lang="ts">
    import { VEHICLES, type Vehicle, type VehicleCounts } from '@tabletop/horseless-carriage'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'
    import { NICHE } from './marketShape.js'

    // Buyers fill their niche with the color of what they want. A spark, which brings them back
    // every year, is a flame at the bottom.
    let {
        sparks,
        buyers,
        coming = []
    }: { sparks: VehicleCounts; buyers: VehicleCounts; coming?: readonly Vehicle[] } = $props()

    const wanted = $derived(
        VEHICLES.filter((vehicle) => buyers[vehicle] > 0 || coming.includes(vehicle))
    )
    const bands = $derived(
        wanted.map((vehicle, index) => {
            const height = NICHE / wanted.length
            const count = buyers[vehicle]
            const isShared = wanted.length > 1
            const isNumbered = count > 2
            const isSmall = count > 1 || isShared
            const scale = isShared ? 0.26 : isSmall ? 0.31 : 0.5
            // Shared by two, the cars leave the corner of the price free.
            const middle = NICHE / 2 + (isShared ? (index === 0 ? -7 : 5) : 0)
            const apart = isShared ? 23 : 27
            const drawn = isNumbered ? 1 : count
            const cars = Array.from({ length: drawn }, (_unused, at) => ({
                x: middle + (isNumbered ? 9 : (at - (drawn - 1) / 2) * apart) - 50 * scale,
                y: height / 2 + (isSmall ? 3 : 6) - 50 * scale
            }))
            return { vehicle, y: index * height, height, count, isNumbered, scale, cars }
        })
    )
    const flames = $derived(
        VEHICLES.flatMap((vehicle) => [
            ...Array.from({ length: sparks[vehicle] }, () => ({ vehicle, isNew: false })),
            ...coming.filter((other) => other === vehicle).map(() => ({ vehicle, isNew: true }))
        ])
    )
</script>

{#each bands as { vehicle, y, height, count, isNumbered, scale, cars } (vehicle)}
    <g transform="translate(0 {y})">
        <rect class="band" width={NICHE} {height} fill="var(--hc-{vehicle})"></rect>
        {#if isNumbered}<text x="6" y={height / 2 + 9}>{count}</text>{/if}
        {#each cars as { x, y: top }, index (index)}
            <path
                class="car"
                d={VEHICLE_SHAPES[vehicle]}
                transform="translate({x} {top}) scale({scale})"
            ></path>
        {/each}
    </g>
{/each}
{#each flames as { vehicle, isNew }, index (index)}
    <path
        class="flame"
        class:new={isNew}
        d={isNew ? 'M0 0l7 -14l7 14z' : 'M0 0l4.6 -9.5l4.6 9.5z'}
        transform="translate({2.5 + index * 9.5} {NICHE - 2})"
        fill={wanted.includes(vehicle) ? 'var(--hc-cream)' : `var(--hc-${vehicle})`}
    ></path>
{/each}

<style>
    .band {
        stroke: var(--hc-ink);
        stroke-width: 1.2;
    }

    .car,
    text {
        fill: var(--hc-cream);
    }

    .flame {
        stroke: var(--hc-ink);
        stroke-width: 1.1;
    }

    .flame.new {
        fill: var(--hc-pick);
        stroke-width: 1.8;
    }

    text {
        font-family: var(--hc-display);
        font-size: 18px;
    }
</style>
