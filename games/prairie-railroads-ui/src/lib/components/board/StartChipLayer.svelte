<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { BoardLayout } from '$lib/utils/boardLayout.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { shownStartChips } from '$lib/utils/startChips.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    // Centred chip text sits on the alphabetic baseline, lowered by a share of its size.
    const CHIP_FONT_SIZE = 12

    const chips = $derived(shownStartChips(gameSession.shownState, layout))
</script>

<!-- Which railroads may start where: a chip in each one's colour with its short name, in the east
     band level with each start city. A started railroad keeps only the chip where it started. -->
<g class="start-chips" aria-hidden="true">
    {#each chips as chip (`${chip.railroadId}@${chip.cityId}`)}
        <g data-railroad={chip.railroadId} data-city={chip.cityId}>
            <rect
                x={chip.x}
                y={chip.y}
                width={chip.width}
                height={chip.height}
                rx="3"
                fill={RAILROAD_STYLE[chip.railroadId].fill}
                stroke="var(--pr-ink)"
                stroke-opacity="0.55"
            ></rect>
            <text
                x={chip.x + chip.width / 2}
                y={chip.y + chip.height / 2}
                dy={CHIP_FONT_SIZE * 0.35}
                fill={RAILROAD_STYLE[chip.railroadId].text}
                >{railroadDefinition(chip.railroadId).shortName}</text
            >
        </g>
    {/each}
</g>

<style>
    .start-chips {
        pointer-events: none;
    }

    text {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.2px;
        text-anchor: middle;
    }
</style>
