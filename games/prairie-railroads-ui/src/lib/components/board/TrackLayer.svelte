<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        CHIP_HEIGHT,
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
    const CHIP_FONT_SIZE = 10.5

    const builtBy: Map<string, RailroadId> = $derived(
        new Map(gameSession.shownState.track.map((built) => [built.linkId, built.railroadId]))
    )

    // The staged first segment of a double build is drawn built but pending, and pressing it
    // again deselects it; every other target is lit with what it would add to the income.
    const pending = $derived(gameSession.firstLink)
    const lit: Map<string, number> = $derived(
        new Map(
            linkChips(
                gameSession.shownState,
                gameSession.linkTargets.filter((linkId) => linkId !== pending)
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
        {#if segment.gain !== undefined}
            <line
                x1={segment.placed.from.x}
                y1={segment.placed.from.y}
                x2={segment.placed.to.x}
                y2={segment.placed.to.y}
                stroke="var(--pr-gold-fill)"
                stroke-width="13"
                stroke-linecap="round"
            ></line>
        {/if}
    {/each}
    {#each segments as segment (segment.id)}
        <line
            x1={segment.placed.from.x}
            y1={segment.placed.from.y}
            x2={segment.placed.to.x}
            y2={segment.placed.to.y}
            stroke={segment.fill ?? 'var(--pr-track)'}
            stroke-width={segment.fill ? 5 : 2.5}
            stroke-dasharray={segment.pending ? '7 5' : undefined}
        ></line>
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.arrow}
            <polygon points={segment.arrow} fill="var(--pr-ink)"></polygon>
        {/if}
        {#if segment.fill}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS}
                fill={segment.fill}
                stroke="var(--pr-panel)"
                stroke-width="1.5"
            ></circle>
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={segment.pending ? CUBE_RADIUS + 2.5 : CUBE_RADIUS + 0.8}
                fill="none"
                stroke={segment.pending ? 'var(--pr-gold)' : 'var(--pr-ink)'}
                stroke-width={segment.pending ? 2.4 : 0.8}
            ></circle>
        {:else if segment.gain !== undefined}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS - 0.5}
                fill="var(--pr-gold-fill)"
                stroke="var(--pr-gold)"
                stroke-width="2"
                stroke-dasharray="3 2"
            ></circle>
        {:else}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS - 1}
                fill="var(--pr-panel)"
                stroke="var(--pr-cube)"
                stroke-width="1.3"
            ></circle>
        {/if}
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.gain !== undefined}
            <rect
                x={segment.chip.x}
                y={segment.chip.y}
                width={segment.chip.width}
                height={segment.chip.height}
                rx={CHIP_HEIGHT / 2}
                fill="var(--pr-gold)"
            ></rect>
            <text
                class="chip"
                x={segment.chip.x + segment.chip.width / 2}
                y={segment.chip.y + segment.chip.height / 2}
                dy={CHIP_FONT_SIZE * 0.35}
                style:font-size="{CHIP_FONT_SIZE}px">+${segment.gain}</text
            >
        {/if}
    {/each}
    <!-- The targets: everything within reach of the segment's line, short of its crowded ends,
         and of its cube circle takes the press. Only the focus ring is ever drawn. -->
    {#each segments as segment (segment.id)}
        {#if segment.gain !== undefined || segment.pending}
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
        fill: var(--pr-ink);
        font-weight: 800;
        text-anchor: middle;
    }
</style>
