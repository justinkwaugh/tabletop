<script lang="ts">
    import type { BoardLookPreference } from '@tabletop/prairie-railroads'
    import {
        LAND_EDGES,
        NAME_STYLE,
        NameKind,
        RIVER_WIDTH,
        landHalo,
        type Ground
    } from '$lib/utils/ground.js'

    let {
        look,
        ground,
        landOutline,
        washId,
        seaId,
        radius
    }: {
        // The player's board look: the atlas or classic.
        look: BoardLookPreference
        ground: Ground
        // Classic's land: the board's own outline.
        landOutline: string
        // The id of the atlas land's west-to-east wash.
        washId: string
        // The id of classic's hatched surround.
        seaId: string
        // The rounding of the frame's corners, which the ground's own corners follow.
        radius: number
    } = $props()

    // Classic's surround: a pale sea-grey hatched at 45°, as the board was drawn before the atlas.
    const HATCH = 7

    const STATE_LINE_DASH = '6 3 1.5 3'
    // A name in Kansas stands on a halo of the land under it.
    const HALO_WIDTH = 3

    function inkOf(kind: NameKind): string {
        switch (kind) {
            case NameKind.State:
            case NameKind.SmallState:
                return 'var(--pr-ground-state-ink)'
            case NameKind.Feature:
                return 'var(--pr-ground-hills)'
            default:
                return 'var(--pr-ground-river-ink)'
        }
    }
</script>

<!-- One static group under everything else, in the player's board look. The atlas: Kansas washed
     from shortgrass in the west to tallgrass in the east, its neighbours in parchment, the Flint
     Hills, the thin rivers (the Missouri water-lined), the state lines and their names. Classic: the
     board's flat land on a hatched surround, with no geography or names. Both fill the same extent
     under the same frame. Drawn only; nothing in it takes a press. -->
<g class="ground" aria-hidden="true" data-board-look={look}>
    {#if look === 'classic'}
        <defs>
            <pattern
                id={seaId}
                width={HATCH}
                height={HATCH}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
            >
                <rect width={HATCH} height={HATCH} fill="var(--pr-ground-sea)"></rect>
                <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2={HATCH}
                    stroke="var(--pr-ground-sea-hatch)"
                    stroke-width="1.5"
                ></line>
            </pattern>
        </defs>
        <rect
            x={ground.extent.x}
            y={ground.extent.y}
            width={ground.extent.width}
            height={ground.extent.height}
            rx={radius}
            fill="url(#{seaId})"
        ></rect>
        <path
            d={landOutline}
            fill="var(--pr-land)"
            stroke="var(--pr-ground-land-edge)"
            stroke-width="1.6"
        ></path>
    {:else}
        <defs>
            <linearGradient
                id={washId}
                gradientUnits="userSpaceOnUse"
                x1={LAND_EDGES.west}
                y1="0"
                x2={LAND_EDGES.east}
                y2="0"
            >
                <stop offset="0" style:stop-color="var(--pr-ground-west)"></stop>
                <stop offset="1" style:stop-color="var(--pr-ground-east)"></stop>
            </linearGradient>
        </defs>
        <rect
            x={ground.extent.x}
            y={ground.extent.y}
            width={ground.extent.width}
            height={ground.extent.height}
            rx={radius}
            fill="var(--pr-ground-neighbours)"
        ></rect>
        <path d={ground.land} fill="url(#{washId})"></path>
        <path
            d={ground.hachure}
            fill="none"
            stroke="var(--pr-ground-hills)"
            stroke-width="1"
            stroke-linecap="round"
        ></path>
        {#each ground.riverPaths as river (river.weight)}
            {#each river.linings as lining, index (index)}
                <path
                    d={lining.d}
                    fill="none"
                    stroke="var(--pr-ground-lining)"
                    stroke-width={lining.width}
                    stroke-opacity={lining.opacity}
                    stroke-linejoin="round"
                ></path>
            {/each}
            <path
                d={river.centre}
                fill="none"
                stroke="var(--pr-ground-river)"
                stroke-width={RIVER_WIDTH[river.weight]}
                stroke-linecap="round"
                stroke-linejoin="round"
            ></path>
        {/each}
        <path d={ground.land} fill="none" stroke="var(--pr-ground-border)" stroke-width="1.4"
        ></path>
        <path
            d={ground.stateLines}
            fill="none"
            stroke="var(--pr-ground-border)"
            stroke-width="1"
            stroke-dasharray={STATE_LINE_DASH}
            stroke-opacity="0.7"
        ></path>
        {#each ground.names as name (name.text)}
            {@const style = NAME_STYLE[name.kind]}
            <text
                class="geography"
                x={name.x}
                y={name.y}
                transform={name.rotation
                    ? `rotate(${name.rotation} ${name.x} ${name.y})`
                    : undefined}
                fill={inkOf(name.kind)}
                stroke={name.inside ? landHalo(name.x) : undefined}
                stroke-width={name.inside ? HALO_WIDTH : undefined}
                style:font-size="{style.size}px"
                style:letter-spacing="{style.spacing}px"
                style:font-style={style.italic ? 'italic' : 'normal'}>{name.text}</text
            >
        {/each}
    {/if}
</g>

<style>
    .ground {
        pointer-events: none;
    }

    .geography {
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-weight: 400;
        text-anchor: middle;
        paint-order: stroke;
        stroke-linejoin: round;
    }
</style>
