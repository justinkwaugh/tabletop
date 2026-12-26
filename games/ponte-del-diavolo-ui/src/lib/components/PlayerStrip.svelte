<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import type { CardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import type { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import IslandIcon from './IslandIcon.svelte'

    // A phone's small player cards, above the game: each opens the players' column.
    let {
        cards,
        ticker,
        onopen
    }: { cards: CardAnimator; ticker: ScoreTicker; onopen: () => void } = $props()

    const session = getGameSession()

    const ended = $derived(session.gameState.result !== undefined)

    const strip = $derived(
        session.gameState.players.map(({ playerId }) => {
            const standing = session.gameState.standing(playerId)
            return {
                playerId,
                color: cards.colorOf(playerId),
                name: session.getPlayerName(playerId),
                playing: !ended && cards.activeOf(playerId),
                winner: ended && session.gameState.winningPlayerIds.includes(playerId),
                label: `${session.getPlayerName(playerId)}: ${standing.points} points, ${standing.islands} islands, ${standing.bridges} bridges. Show the players`
            }
        })
    )

    const WATER = LOOK_URLS['board-water-12']
    const BRICK = LOOK_URLS['band-brick']
    const STONE = LOOK_URLS['band-stone']
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt']
</script>

<div
    class="strip"
    style:--water="url({WATER})"
    style:--brick="url({BRICK})"
    style:--stone="url({STONE})"
>
    {#each strip as card (card.playerId)}
        <button
            type="button"
            class="card {card.color}"
            class:playing={card.playing}
            class:winner={card.winner}
            aria-label={card.label}
            onclick={onopen}
        >
            <span class="inner" aria-hidden="true">
                <span class="points" {@attach ticker.count(card.playerId, 'points')}></span>
                <span class="caption">pts</span>
                <span class="tally ms-auto">
                    <IslandIcon color={card.color} tile={8} />
                    <span class="count" {@attach ticker.count(card.playerId, 'islands')}></span>
                </span>
                <span class="tally">
                    <img class="arch" src={BRIDGE_LOOK} alt="" />
                    <span class="count" {@attach ticker.count(card.playerId, 'bridges')}></span>
                </span>
            </span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 10px;
        padding: 6px 8px 4px;
    }

    /* The full cards' water, cut down to one row and framed in the side's own paving in place
       of the coping, a fine dark seam where paving meets water. */
    .card {
        container-type: inline-size;
        position: relative;
        display: flex;
        flex: 1;
        min-width: 0;
        height: 40px;
        border: 6px solid transparent;
        box-shadow:
            0 0 0 1px rgb(40 36 28 / 0.3),
            inset 0 0 0 1px rgb(20 30 35 / 0.35),
            inset 0 2px 3px rgb(10 20 25 / 0.25),
            var(--ponte-panel-shadow);
        color: var(--ponte-on-water);
        font-weight: 600;
        text-shadow: var(--ponte-on-water-shadow);
        text-align: start;
        overflow: hidden;
    }

    /* Brick runs on from square to square; the stone strip is a card wide. */
    .card.red {
        background:
            var(--water) 0 0 / 640px padding-box,
            var(--brick) 0 0 / 64px border-box;
    }

    .card.white {
        background:
            var(--water) 0 0 / 640px padding-box,
            var(--stone) center / 320px auto repeat-x border-box;
    }

    /* As the full cards: the playing side's water line along the foot of the water; the
       winner's in the last turn's gold. */
    .card::after {
        content: '';
        position: absolute;
        inset: auto 0 0;
        height: 4px;
        pointer-events: none;
    }

    .card.playing::after {
        background: var(--ponte-playing);
        box-shadow: 0 2px 6px rgb(94 240 255 / 0.8);
    }

    .card.winner::after {
        background: var(--ponte-last);
        box-shadow: 0 2px 6px rgb(255 201 60 / 0.8);
    }

    .inner {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 4px;
        min-width: 0;
        padding: 0 8px 2px;
    }

    .points {
        min-width: 1.2ch;
        font-size: 20px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        transform-origin: center;
    }

    .caption {
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .tally {
        display: flex;
        align-items: center;
        gap: 3px;
    }

    .tally + .tally {
        margin-left: 6px;
    }

    .count {
        min-width: 1.2ch;
        font-size: 15px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }

    .arch {
        width: 26px;
        flex: none;
    }

    /* The narrowest phones drop the caption and close the tallies up. */
    @container (width < 150px) {
        .caption {
            display: none;
        }

        .inner {
            padding: 0 6px 2px;
        }

        .tally + .tally {
            margin-left: 3px;
        }
    }
</style>
