<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CHIP_HEIGHT, type BoardLayout } from '$lib/utils/boardLayout.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    // Preussische Ostbahn's cube, as on a segment.
    const CUBE_SIZE = 15
    const CHIP_FONT_SIZE = 11

    // The boxes the building railroad may take, each lit with what a Western Build costs now;
    // none while a save is in flight.
    const targets = $derived(new Set(gameSession.canAct ? gameSession.westernTargets : []))
    const cost = $derived(gameSession.gameState.westernBuildCost())

    function press(boxId: string) {
        void gameSession.buildWesternBuild(boxId)
    }

    function onKey(event: KeyboardEvent, boxId: string) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            press(boxId)
        }
    }

    const builtBy: Map<string, RailroadId> = $derived(
        new Map(
            gameSession.shownState.westernBuilds.map((built) => [built.boxId, built.railroadId])
        )
    )
</script>

<g class="western">
    {#each layout.westernBoxes as box (box.id)}
        {@const railroadId = builtBy.get(box.id)}
        {@const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }}
        {@const lit = targets.has(box.id)}
        <line
            x1={box.x + box.width}
            y1={centre.y}
            x2={box.leaderTo.x}
            y2={box.leaderTo.y}
            stroke="var(--pr-track)"
            stroke-width="1.4"
            stroke-dasharray="2 4"
        ></line>
        <text class="row" x={centre.x} y={box.y - 3}>{box.row}</text>
        <rect
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            rx="3"
            fill={lit ? 'var(--pr-lit-fill)' : 'var(--pr-card)'}
            stroke={lit ? 'var(--pr-lit)' : 'var(--pr-frame)'}
            stroke-width={lit ? 3 : 2}
        ></rect>
        {#if railroadId}
            <rect
                x={centre.x - CUBE_SIZE / 2}
                y={centre.y - CUBE_SIZE / 2}
                width={CUBE_SIZE}
                height={CUBE_SIZE}
                rx={CUBE_SIZE / 7}
                fill={RAILROAD_STYLE[railroadId].fill}
                stroke="var(--pr-ink)"
                stroke-opacity="0.55"
            ></rect>
        {:else}
            <text class="mark" x={centre.x} y={centre.y} dy={16 * 0.35}>W</text>
        {/if}
        {#if lit}
            {@const chip = layout.costChips[box.id]}
            <rect
                x={chip.x}
                y={chip.y}
                width={chip.width}
                height={chip.height}
                rx={CHIP_HEIGHT / 2}
                fill="var(--pr-lit)"
            ></rect>
            <text
                class="chip"
                x={chip.x + chip.width / 2}
                y={chip.y + chip.height / 2}
                dy={CHIP_FONT_SIZE * 0.35}
                style:font-size="{CHIP_FONT_SIZE}px">${cost}</text
            >
            <!-- The wider box round it takes the press; only the focus ring is ever drawn. -->
            <g
                class="target"
                role="button"
                tabindex="0"
                aria-label="Western Build in box {box.row}, ${cost}"
                data-box={box.id}
                onclick={() => press(box.id)}
                onkeydown={(event) => onKey(event, box.id)}
            >
                <rect
                    x={box.target.x}
                    y={box.target.y}
                    width={box.target.width}
                    height={box.target.height}
                    fill="transparent"
                ></rect>
                <rect
                    class="focus-ring"
                    x={box.x - 4}
                    y={box.y - 4}
                    width={box.width + 8}
                    height={box.height + 8}
                    fill="transparent"
                ></rect>
            </g>
        {/if}
    {/each}
</g>

<style>
    .target {
        cursor: pointer;
        outline: none;
    }

    .target:focus-visible .focus-ring {
        stroke: var(--pr-ink);
        stroke-width: 2;
    }

    .chip {
        fill: var(--pr-on-lit);
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-weight: 700;
        text-anchor: middle;
    }

    .row {
        fill: var(--pr-grid);
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 9.5px;
        text-anchor: middle;
    }

    .mark {
        fill: var(--pr-ink);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 16px;
        font-weight: 700;
        text-anchor: middle;
    }
</style>
