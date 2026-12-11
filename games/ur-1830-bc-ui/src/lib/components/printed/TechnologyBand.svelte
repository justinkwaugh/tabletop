<script lang="ts">
    import {
        ERAS,
        ERA_DEFINITIONS,
        Era,
        OWNER_YIELD,
        availableEra,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { KingdomColor } from '$lib/utils/palette.js'

    // The top of the printed board: the title in both corners, the six places of the development
    // order, and the five technology boxes with what each era brings.
    let { gameState, width }: { gameState: UrGameState; width: number } = $props()

    const HEIGHT = 292
    const OCHRE = '#d9a24e'
    const BOX_WIDTH = 196
    const BOX_HEIGHT = 112
    const BOX_TOP = 82
    const gap = $derived((width - ERAS.length * BOX_WIDTH) / (ERAS.length + 1))
    const boxX = (index: number) => gap + index * (BOX_WIDTH + gap)

    const current = $derived(availableEra(gameState))
    const order = $derived(gameState.development?.order ?? [])

    // What happens as each era dawns, as the board prints it.
    const NOTES: Partial<Record<Era, string[]>> = {
        [Era.Three]: ['1+1 diggers leave.', 'Assimilation possible.'],
        [Era.Four]: ['2 diggers and independent', 'nations disappear.'],
        [Era.Millennium]: ['3 diggers leave.']
    }

    function figure(value: number | 'M') {
        return String(value)
    }
</script>

<svg
    {width}
    height={HEIGHT}
    viewBox="0 0 {width} {HEIGHT}"
    class="block"
    role="img"
    aria-label="Technology"
>
    <!-- The title, as in both top corners of the board -->
    {#each [{ x: 22, anchor: 'start' }, { x: width - 22, anchor: 'end' }] as corner (corner.x)}
        <text
            x={corner.x}
            y="44"
            text-anchor={corner.anchor}
            class="title"
            fill="none"
            stroke={OCHRE}
            stroke-width="1.6">UR, 1830 BC</text
        >
        <line
            x1={corner.anchor === 'start' ? corner.x : corner.x - 210}
            x2={corner.anchor === 'start' ? corner.x + 210 : corner.x}
            y1="56"
            y2="56"
            stroke={OCHRE}
            stroke-width="1.6"
        ></line>
    {/each}

    <!-- The development order: an hourglass in each state's place -->
    {#each [0, 1, 2, 3, 4, 5] as place (place)}
        {@const x = width / 2 - 3 * 44 + place * 44 + 4}
        {@const kingdomId = order[place]}
        <rect {x} y="16" width="36" height="36" fill="#5a3626" stroke={OCHRE} stroke-width="1.4"
        ></rect>
        {#if kingdomId}
            <path
                d="M{x + 9},{22} h18 l-9,12 l9,12 h-18 l9,-12 z"
                fill={KingdomColor[kingdomId]}
                stroke="#1c120c"
                stroke-width="1.4"
            ></path>
        {:else}
            <text
                x={x + 18}
                y="35"
                text-anchor="middle"
                dominant-baseline="central"
                class="place"
                fill={OCHRE}>{place + 1}</text
            >
        {/if}
    {/each}

    <!-- The technology boxes -->
    {#each ERAS as era, index (era)}
        {@const definition = ERA_DEFINITIONS[era]}
        {@const x = boxX(index)}
        {@const left = definition.cards === undefined ? undefined : gameState.cardsLeft[era - 1]}
        {@const spent = left === 0}
        {@const iconY = BOX_TOP + BOX_HEIGHT + 26}
        <g opacity={spent ? 0.45 : 1}>
            <text
                x={x + BOX_WIDTH / 2}
                y={BOX_TOP - 10}
                text-anchor="middle"
                class="small"
                fill={OCHRE}
                >{definition.cards === undefined
                    ? 'unlimited'
                    : `${left} of ${definition.cards} cards`}</text
            >
            <rect
                {x}
                y={BOX_TOP}
                width={BOX_WIDTH}
                height={BOX_HEIGHT}
                fill={era === current ? '#5e3a24' : 'none'}
                stroke={OCHRE}
                stroke-width={era === current ? 4 : 1.8}
            ></rect>
            <text
                x={x + BOX_WIDTH / 2}
                y={BOX_TOP + 58}
                text-anchor="middle"
                class="crew"
                fill={OCHRE}>{definition.crew.label}</text
            >
            <text x={x + 12} y={BOX_TOP + BOX_HEIGHT - 12} class="small" fill={OCHRE}
                >○ {figure(definition.reservoir.capacity)} · {definition.reservoir.price}</text
            >
            <text
                x={x + BOX_WIDTH - 12}
                y={BOX_TOP + BOX_HEIGHT - 12}
                text-anchor="end"
                class="small"
                fill={OCHRE}>△ {figure(definition.pump.reach)} · {definition.pump.price}</text
            >
            <text x={x + 12} y={BOX_TOP + 24} class="small" fill={OCHRE}
                >{definition.crew.price}</text
            >
            <!-- What an area yields and the rain each river brings -->
            <rect
                x={x + BOX_WIDTH / 2 - 62}
                y={iconY - 14}
                width="28"
                height="28"
                fill="#e0a233"
                stroke="#1c120c"
                stroke-width="1.2"
            ></rect>
            <text
                x={x + BOX_WIDTH / 2 - 48}
                y={iconY}
                text-anchor="middle"
                dominant-baseline="central"
                class="icon">{definition.yieldPerArea}</text
            >
            <path
                d="M{x + BOX_WIDTH / 2},{iconY - 15} l13,7.5 v15 l-13,7.5 l-13,-7.5 v-15 z"
                fill="#9a5db4"
                stroke="#1c120c"
                stroke-width="1.2"
            ></path>
            <text
                x={x + BOX_WIDTH / 2}
                y={iconY}
                text-anchor="middle"
                dominant-baseline="central"
                class="icon">{OWNER_YIELD}</text
            >
            <path
                d="M{x + BOX_WIDTH / 2 + 48},{iconY -
                    16} c-7,10 -11,15 -11,20 a11,11 0 0 0 22,0 c0,-5 -4,-10 -11,-20 z"
                fill="#4f8fd0"
                stroke="#1c120c"
                stroke-width="1.2"
            ></path>
            <text
                x={x + BOX_WIDTH / 2 + 48}
                y={iconY + 5}
                text-anchor="middle"
                dominant-baseline="central"
                class="icon">{definition.waterPerRiver}</text
            >
            {#each NOTES[era] ?? [] as note, line (line)}
                <text
                    x={x + BOX_WIDTH / 2}
                    y={iconY + 36 + line * 18}
                    text-anchor="middle"
                    class="note"
                    fill={OCHRE}>{note}</text
                >
            {/each}
        </g>
    {/each}
</svg>

<style>
    .title {
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 34px;
        letter-spacing: 0.04em;
    }
    .place {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 20px;
    }
    .crew {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 44px;
    }
    .small {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 600;
        font-size: 16px;
    }
    .icon {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 800;
        font-size: 14px;
        fill: #1c120c;
    }
    .note {
        font-family: 'Ur Inter', sans-serif;
        font-size: 14px;
    }
</style>
