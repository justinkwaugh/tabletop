<script lang="ts">
    import { assertExists, Color, GameResult } from '@tabletop/common'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import type { TileColor } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import IslandIcon from './IslandIcon.svelte'
    import { endingTallies } from './endingTallies.js'

    const session = getGameSession()

    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']

    // The winner over the counts that decided it: points, then islands and bridges while tied,
    // islands and bridges drawn as the cards draw them, the deciding count in bold.
    const ending = $derived.by(() => {
        const state = session.gameState
        const [a, b] = state.players.map((player) => ({
            playerId: player.playerId,
            standing: state.standing(player.playerId)
        }))
        assertExists(b, 'Ponte del Diavolo has two players')
        if (state.result === GameResult.Draw) {
            return {
                title: 'Draw',
                color: Color.White as TileColor,
                tallies: endingTallies(a.standing, b.standing)
            }
        }
        const [winnerId] = state.winningPlayerIds
        assertExists(winnerId, 'A won game names its winner')
        const [winner, loser] = winnerId === a.playerId ? [a, b] : [b, a]
        return {
            title:
                winnerId === session.myPlayer?.id
                    ? 'You win'
                    : `${session.getPlayerName(winnerId)} wins`,
            color: session.colorOf(winnerId),
            tallies: endingTallies(winner.standing, loser.standing)
        }
    })
</script>

<div class="ending">
    {#if session.gameCall}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <span class="winner">{ending.title}</span>
        <span class="tallies"
            >{#each ending.tallies as tally, at (tally.kind)}{#if at > 0}<span class="dot">·</span
                    >{/if}<span class="tally"
                    >{#if tally.kind === 'islands'}<IslandIcon
                            color={ending.color}
                            tile={10}
                        />{:else if tally.kind === 'bridges'}<img
                            class="bridge"
                            src={BRIDGE_LOOK}
                            alt=""
                        />{/if}<span class:decides={tally.decides}
                        >{tally.first}–{tally.second}</span
                    >{#if tally.kind === 'points'}&nbsp;points{:else}<span class="sr-only"
                            >&nbsp;{tally.kind}</span
                        >{/if}</span
                >{/each}</span
        >
    {/if}
</div>

<style>
    /* Two lines in the panel's 50px, so the board stays put when the game ends. */
    .ending {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 0;
        max-width: 100%;
        line-height: 1.2;
    }

    /* 22px for the winner and 20px for the island drawing on the counts' line fill the 50px
       with the panel's padding. */
    .winner {
        font-size: 20px;
        line-height: 22px;
        font-weight: 600;
        letter-spacing: 0.04em;
        white-space: nowrap;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--ponte-ink);
    }

    .tallies {
        display: flex;
        align-items: center;
        font-size: 15px;
        letter-spacing: 0.02em;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        color: var(--ponte-ink-quiet);
    }

    .tally {
        display: inline-flex;
        align-items: center;
    }

    /* Each drawing a little apart from its count. */
    .tally :global(.island) {
        margin-right: 5px;
    }

    .dot {
        padding: 0 8px;
    }

    .decides {
        font-weight: 700;
        color: var(--ponte-ink);
    }

    .bridge {
        width: 22px;
        margin-right: 5px;
    }

    @media (width < 640px) {
        .tallies {
            font-size: 13px;
        }
    }
</style>
