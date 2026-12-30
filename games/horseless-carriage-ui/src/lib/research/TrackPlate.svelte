<script lang="ts">
    import {
        DIMENSION_NAMES,
        STATION_NAMES,
        RESEARCH_TRACKS,
        type Dimension
    } from '@tabletop/horseless-carriage'
    import { pressKey } from '$lib/components/pressKey.js'
    import { TRACK_ART } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/counted.js'
    import BrandPiece from '$lib/pieces/BrandPiece.svelte'
    import {
        CARD,
        PLATE,
        SPOT,
        arrivalSpot,
        levelMiddle,
        markerSpots,
        minimumSpot,
        type Spot
    } from './trackShape.js'

    // A track with everything on it, drawn in the units of its plate.
    let { dimension, still = false }: { dimension: Dimension; still?: boolean } = $props()
    const session = getGameSession()
    const { research, works } = session

    const minimum = $derived(session.gameState.minimums[dimension])
    const access = $derived(works.levelOf(dimension))
    const pointer = $derived(minimumSpot(session.gameState, dimension))
    const markers = $derived([...markerSpots(session.gameState, dimension)])

    const PIECE = 40
    const RAISED = 44
    const LIFT = 2

    const isList = $derived(!still && research.listsMarkers)

    // The marker that is aimed at, drawn over the others, with the way it would go.
    const raised = $derived.by(() => {
        const { aimed } = research
        if (still || aimed?.track !== dimension) return undefined
        if (!research.canMove(aimed.ownerId, dimension)) return undefined
        const from = markers.find(([id]) => id === aimed.ownerId)?.[1]
        if (!from) return undefined
        const level = session.gameState.getPlayerState(aimed.ownerId).level(dimension) + 1
        const to = arrivalSpot(session.gameState, dimension, level)
        return { playerId: aimed.ownerId, from, to, hop: hopBetween(from, to) }
    })

    /** An arc from the top of one piece to the top of another place, with its arrowhead. */
    function hopBetween(from: Spot, to: Spot): string {
        const [startY, endY] = [from.y - 30, to.y - 30]
        const peak = Math.min(startY, endY) - 44
        const lean = 20
        return `M${from.x} ${startY}C${from.x + lean} ${peak} ${to.x - lean} ${peak} ${to.x} ${endY}M${to.x - 17} ${endY - 11}L${to.x} ${endY}L${to.x + 9} ${endY - 18}`
    }
</script>

{#snippet key(level: number)}
    {@const card = { dimension, level }}
    {@const movers = research.moversOn(card).length}
    {#if movers > 0}
        {@const open = () => research.open(card)}
        <rect
            id="hc-card-{dimension}-{level}"
            class="key"
            class:open={research.openCard?.dimension === dimension &&
                research.openCard.level === level}
            x={levelMiddle(level) - CARD.width / 2}
            y={CARD.top}
            width={CARD.width}
            height={CARD.height}
            rx="22"
            role="button"
            tabindex="0"
            aria-haspopup="dialog"
            aria-label="{DIMENSION_NAMES[dimension]} {level}: {counted(movers, 'marker')} to move"
            onclick={open}
            onkeydown={(event) => pressKey(event, open)}
        ></rect>
    {/if}
{/snippet}

<g role="group" aria-label="{DIMENSION_NAMES[dimension]} research">
    <image href={TRACK_ART[dimension]} width={PLATE.width} height={PLATE.height}></image>
    {#each RESEARCH_TRACKS[dimension] as { level, station } (level)}
        <rect
            class="card"
            class:closed={level > access}
            x={levelMiddle(level) - CARD.width / 2}
            y={CARD.top}
            width={CARD.width}
            height={CARD.height}
            rx="22"
        >
            <title>{`${DIMENSION_NAMES[dimension]} ${level}: ${STATION_NAMES[station]}`}</title>
        </rect>
    {/each}
    <g
        class="minimum"
        data-marker="minimum:{dimension}"
        transform="translate({pointer.x} {pointer.y})"
    >
        <title>The minimum buyers accept</title>
        <path d="M-28 -21H28V9L0 34L-28 9Z"></path>
        <text y="11">{minimum}</text>
    </g>
    {#each markers as [playerId, { x, y }] (playerId)}
        <g data-marker="{playerId}:{dimension}" transform="translate({x} {y})">
            <BrandPiece {playerId} size={PIECE} />
            {#if !still && !isList && research.canMove(playerId, dimension)}
                {@const move = { ownerId: playerId, track: dimension }}
                {@const next = session.gameState.getPlayerState(playerId).level(dimension) + 1}
                <rect
                    class="room movable"
                    x={-SPOT.width / 2}
                    y={-SPOT.height / 2}
                    width={SPOT.width}
                    height={SPOT.height}
                    role="button"
                    tabindex="0"
                    aria-label="Move the {DIMENSION_NAMES[
                        dimension
                    ].toLowerCase()} marker of {session.getPlayerName(playerId)} to {next}"
                    onclick={() => research.advance(move)}
                    onkeydown={(event) => pressKey(event, () => research.advance(move))}
                    onpointerenter={({ pointerType }) => {
                        if (pointerType === 'mouse') research.aim(move)
                    }}
                    onpointerleave={() => research.release(move)}
                    onfocus={({ currentTarget }) => {
                        if (currentTarget.matches(':focus-visible')) research.aim(move)
                    }}
                    onblur={() => research.release(move)}
                ></rect>
            {:else}
                <rect
                    class="room"
                    x={-SPOT.width / 2}
                    y={-SPOT.height / 2}
                    width={SPOT.width}
                    height={SPOT.height}
                >
                    <title>{session.getPlayerName(playerId)}</title>
                </rect>
            {/if}
        </g>
    {/each}
    {#if isList}
        {#each RESEARCH_TRACKS[dimension] as { level } (level)}
            {@render key(level)}
        {/each}
        {@render key(0)}
    {/if}
    {#if raised}
        {@const { playerId, from, to, hop } = raised}
        <g class="raised" data-raised={playerId}>
            <g opacity="0.6" transform="translate({to.x} {to.y})">
                <BrandPiece {playerId} size={PIECE} />
            </g>
            <path class="hop under" d={hop}></path>
            <path class="hop" d={hop}></path>
            <g transform="translate({from.x} {from.y - LIFT})">
                <BrandPiece {playerId} size={RAISED} lit />
            </g>
        </g>
    {/if}
</g>

<style>
    .card {
        fill: transparent;
    }

    .closed {
        fill: rgb(20 19 18 / 0.45);
    }

    .minimum path {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 5;
    }

    .minimum text {
        font-family: var(--hc-display);
        font-size: 29px;
        text-anchor: middle;
        fill: var(--hc-ink);
    }

    /* Only its room takes the mouse, never a piece, which can reach over a neighbor's. */
    .room {
        fill: transparent;
        outline: none;
    }

    .movable {
        cursor: pointer;
    }

    .raised {
        pointer-events: none;
    }

    .hop {
        fill: none;
        stroke: var(--hc-cream);
        stroke-width: 7;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .under {
        stroke: var(--hc-ink);
        stroke-width: 15;
    }

    .key {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .key:is(.open, :focus-visible) {
        stroke: var(--hc-cream);
        stroke-width: 12;
    }
</style>
