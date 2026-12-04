<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        CHIP_WIDTH,
        CUBE_RADIUS,
        TARGET_REACH,
        type BoardLayout
    } from '$lib/utils/boardLayout.js'
    import { linkChips, linkName } from '$lib/utils/build.js'
    import { oneWayArrow, pointList } from '$lib/utils/mapGeometry.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    // Centred chip text sits on the alphabetic baseline, lowered by a share of its size.
    const CHIP_FONT_SIZE = 11
    // The navy "+$n" pill, centred on its chip's place.
    const TAG_WIDTH = CHIP_WIDTH
    const TAG_HEIGHT = 17
    // Preussische Ostbahn's cube: a rounded square with a dark edge.
    const CUBE_SIZE = 15

    const builtBy: Map<string, RailroadId> = $derived(
        new Map(gameSession.shownState.track.map((built) => [built.linkId, built.railroadId]))
    )

    // The staged first segment of a double build is drawn built but pending, and pressing it
    // again deselects it; every other target is lit with what it would add to the income. While
    // a save is in flight nothing is lit and nothing takes a press.
    const pending = $derived(gameSession.firstLink)
    const lit: Map<string, number> = $derived(
        new Map(
            linkChips(
                gameSession.shownState,
                gameSession.canAct
                    ? gameSession.linkTargets.filter((linkId) => linkId !== pending)
                    : []
            ).map((chip) => [chip.linkId, chip.gain])
        )
    )

    const segments = $derived(
        layout.map.links.map((trackLink) => {
            const placed = layout.links[trackLink.id]
            const railroadId = builtBy.get(trackLink.id)
            const tail = trackLink.oneWayFrom === trackLink.ends[1] ? placed.to : placed.from
            const head = tail === placed.from ? placed.to : placed.from
            return {
                id: trackLink.id,
                name: linkName(layout.map, trackLink.id),
                placed,
                fill: railroadId ? RAILROAD_STYLE[railroadId].fill : undefined,
                arrow: trackLink.oneWayFrom ? pointList(oneWayArrow(tail, head)) : undefined,
                pending: trackLink.id === pending,
                gain: lit.get(trackLink.id),
                chip: layout.incomeChips[trackLink.id]
            }
        })
    )

    function press(linkId: string) {
        void gameSession.clickLink(linkId)
    }

    function onKey(event: KeyboardEvent, linkId: string) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            press(linkId)
        }
    }
</script>

<g class="track">
    {#each segments as segment (segment.id)}
        <line
            x1={segment.placed.from.x}
            y1={segment.placed.from.y}
            x2={segment.placed.to.x}
            y2={segment.placed.to.y}
            stroke="var(--pr-track)"
            stroke-width="2.2"
        ></line>
    {/each}
    <!-- Built track: the railroad's colour on a dark casing. -->
    {#each segments as segment (segment.id)}
        {#if segment.fill}
            <line
                x1={segment.placed.from.x}
                y1={segment.placed.from.y}
                x2={segment.placed.to.x}
                y2={segment.placed.to.y}
                stroke="var(--pr-frame)"
                stroke-opacity="0.55"
                stroke-width="7.4"
                stroke-linecap="round"
                stroke-dasharray={segment.pending ? '9 6' : undefined}
            ></line>
            <line
                x1={segment.placed.from.x}
                y1={segment.placed.from.y}
                x2={segment.placed.to.x}
                y2={segment.placed.to.y}
                stroke={segment.fill}
                stroke-width="5"
                stroke-linecap="round"
                stroke-dasharray={segment.pending ? '9 6' : undefined}
            ></line>
        {/if}
    {/each}
    <!-- A lit segment: a navy ring with a pale fill along it, short of crowded ends. -->
    {#each segments as segment (segment.id)}
        {#if segment.gain !== undefined}
            {@const reach = segment.placed.reach}
            {@const short = reach.from.x === reach.to.x && reach.from.y === reach.to.y}
            {@const from = short ? segment.placed.from : reach.from}
            {@const to = short ? segment.placed.to : reach.to}
            <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--pr-lit)"
                stroke-width="18"
                stroke-linecap="round"
            ></line>
            <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--pr-lit-fill)"
                stroke-width="13"
                stroke-linecap="round"
            ></line>
            <line
                x1={segment.placed.from.x}
                y1={segment.placed.from.y}
                x2={segment.placed.to.x}
                y2={segment.placed.to.y}
                stroke="var(--pr-lit)"
                stroke-width="2.2"
            ></line>
        {/if}
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.fill}
            <rect
                x={segment.placed.cube.x - CUBE_SIZE / 2}
                y={segment.placed.cube.y - CUBE_SIZE / 2}
                width={CUBE_SIZE}
                height={CUBE_SIZE}
                rx={CUBE_SIZE / 7}
                fill={segment.fill}
                stroke="var(--pr-ink)"
                stroke-opacity="0.55"
            ></rect>
            {#if segment.pending}
                <circle
                    cx={segment.placed.cube.x}
                    cy={segment.placed.cube.y}
                    r={CUBE_RADIUS + 3.5}
                    fill="none"
                    stroke="var(--pr-lit)"
                    stroke-width="2.4"
                ></circle>
            {/if}
        {:else if segment.gain !== undefined}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r="5.6"
                fill="var(--pr-white)"
                stroke="var(--pr-lit)"
                stroke-width="2"
            ></circle>
        {:else}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r="5.2"
                fill="var(--pr-spot)"
                stroke="var(--pr-track)"
                stroke-width="1.4"
            ></circle>
        {/if}
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.arrow}
            <polygon points={segment.arrow} fill="var(--pr-ink)"></polygon>
        {/if}
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.gain !== undefined}
            {@const centre = {
                x: segment.chip.x + segment.chip.width / 2,
                y: segment.chip.y + segment.chip.height / 2
            }}
            <rect
                x={centre.x - TAG_WIDTH / 2}
                y={centre.y - TAG_HEIGHT / 2}
                width={TAG_WIDTH}
                height={TAG_HEIGHT}
                rx={TAG_HEIGHT / 2}
                fill="var(--pr-lit)"
            ></rect>
            <text class="chip" x={centre.x} y={centre.y} dy={CHIP_FONT_SIZE * 0.35}
                >+${segment.gain}</text
            >
        {/if}
    {/each}
    <!-- The targets: everything within reach of the segment's line, short of its crowded ends,
         and of its cube circle takes the press. Only the focus ring is ever drawn. -->
    {#each segments as segment (segment.id)}
        {#if segment.gain !== undefined || (segment.pending && gameSession.canAct)}
            {@const reach = segment.placed.reach}
            <g
                class="target"
                role="button"
                tabindex="0"
                aria-label={segment.pending
                    ? `${segment.name}, chosen`
                    : `Build ${segment.name}, +$${segment.gain}`}
                aria-pressed={segment.pending ? 'true' : undefined}
                data-link={segment.id}
                onclick={() => press(segment.id)}
                onkeydown={(event) => onKey(event, segment.id)}
            >
                {#if reach.from.x !== reach.to.x || reach.from.y !== reach.to.y}
                    <line
                        x1={reach.from.x}
                        y1={reach.from.y}
                        x2={reach.to.x}
                        y2={reach.to.y}
                        stroke="transparent"
                        stroke-width={TARGET_REACH * 2}
                        stroke-linecap="round"
                        pointer-events="stroke"
                    ></line>
                {/if}
                <circle
                    cx={segment.placed.cube.x}
                    cy={segment.placed.cube.y}
                    r={TARGET_REACH}
                    fill="transparent"
                ></circle>
                <circle
                    class="focus-ring"
                    cx={segment.placed.cube.x}
                    cy={segment.placed.cube.y}
                    r={CUBE_RADIUS + 6}
                    fill="transparent"
                ></circle>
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
        font-size: 11px;
        font-weight: 700;
        text-anchor: middle;
    }
</style>
