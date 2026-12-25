<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import SourceIcon from './SourceIcon.svelte'
    import {
        scoreBreakdown,
        type ScoreSources,
        SOURCES,
        totalOf
    } from '$lib/scoring/scoreBreakdown.js'

    const session = getGameSession()

    const ranking = $derived(session.gameState.players.toSorted((a, b) => b.score - a.score))
    const breakdown = $derived(
        scoreBreakdown(
            session.actions,
            ranking.map((player) => player.playerId)
        )
    )
    const LABELS: Record<keyof ScoreSources, string> = {
        founding: 'Founding',
        firstPeriod: 'Districts at the first period’s end',
        finalFounded: 'Founded districts at the game’s end',
        finalUnfounded: 'Unfounded districts at the game’s end',
        palace: 'Palace'
    }
    const shown = $derived(
        SOURCES.filter((source) => [...breakdown.values()].some((sources) => sources[source] > 0))
    )
    // Points the game's history does not show, as in a position set up part way through a game.
    const earlierOf = (playerId: string) =>
        session.gameState.getPlayerState(playerId).score - totalOf(sourcesOf(playerId))
    const anyEarlier = $derived(ranking.some((player) => earlierOf(player.playerId) !== 0))
    function sourcesOf(playerId: string): ScoreSources {
        const sources = breakdown.get(playerId)
        assertExists(sources, 'Every player is in the breakdown')
        return sources
    }
</script>

<table class="breakdown">
    <thead>
        <tr>
            <th></th>
            {#each shown as source (source)}
                <th class="source" title={LABELS[source]}
                    ><SourceIcon {source} /><span class="sr-only">{LABELS[source]}</span></th
                >
            {/each}
            {#if anyEarlier}<th
                    ><span class="long">Earlier</span><span class="short">Prior</span></th
                >{/if}
            <th>Total</th>
        </tr>
    </thead>
    <tbody>
        {#each ranking as player (player.playerId)}
            <tr>
                <th class="name">
                    <span class="swatch" style:background={session.playerFill(player.playerId)}
                    ></span><span class="who">{session.nameOf(player.playerId)}</span>
                </th>
                {#each shown as source (source)}
                    <td class="source">{sourcesOf(player.playerId)[source]}</td>
                {/each}
                {#if anyEarlier}<td>{earlierOf(player.playerId)}</td>{/if}
                <td class="total">{player.score}</td>
            </tr>
        {/each}
    </tbody>
</table>

<style>
    .breakdown {
        border-collapse: collapse;
        font-size: 15px;
        font-variant-numeric: lining-nums tabular-nums;
        line-height: 1.25;
        color: var(--mx-ink);
    }

    .breakdown th,
    .breakdown td {
        padding: 1px 9px;
        text-align: right;
        white-space: nowrap;
    }

    .breakdown thead th {
        font-size: 13px;
        font-weight: 700;
        color: var(--mx-ink-quiet);
        border-bottom: 1px solid var(--mx-panel-rule);
    }

    .breakdown .source {
        text-align: center;
    }

    .breakdown .name {
        text-align: left;
        font-weight: 700;
    }

    .breakdown .total {
        font-family: var(--mx-display);
        font-size: 1.1em;
    }

    .who {
        display: inline-block;
        max-width: 11em;
        overflow: hidden;
        text-overflow: ellipsis;
        vertical-align: bottom;
    }

    .swatch {
        display: inline-block;
        width: 10px;
        height: 10px;
        margin-right: 6px;
        border-radius: 2px;
    }

    .short {
        display: none;
    }

    @container (width < 640px) {
        .breakdown {
            font-size: 13.5px;
        }

        .breakdown th,
        .breakdown td {
            padding: 0 4px;
        }

        .who {
            max-width: clamp(6em, calc(100cqw - 205px), 11em);
        }

        .long {
            display: none;
        }

        .short {
            display: inline;
        }
    }
</style>
