<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { historyEntries, isEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import PanelFrame from './PanelFrame.svelte'
    import SaintLine from './SaintLine.svelte'
    import SaintName from './SaintName.svelte'
    import Who from './Who.svelte'

    const session = getGameSession()

    const verdict = $derived(
        historyEntries(session.actions).find((entry) => isEntry(entry, 'verdict'))
    )
    const winners = $derived(session.gameState.winningPlayerIds)
    const title = $derived.by(() => {
        if (session.gameCall) return 'The game was called'
        if (winners.length === 0) return 'Every city was lost'
        const names = winners.map((playerId) => session.nameOf(playerId))
        const you = winners.length === 1 && winners[0] === session.me?.playerId
        return `${names.join(' and ')} ${you ? 'have won' : winners.length > 1 ? 'share the win' : 'has won'}`
    })
    const standings = $derived(
        session.gameState.players.toSorted(
            (a, b) =>
                Number(winners.includes(b.playerId)) - Number(winners.includes(a.playerId)) ||
                Number(a.isEliminated) - Number(b.isEliminated)
        )
    )
</script>

<PanelFrame {title}>
    <div class="end">
        {#if session.gameCall}<CalledGameEnding />{/if}
        {#if verdict && isEntry(verdict, 'verdict')}
            {#each verdict.verdict.fulfilled as { playerId, saint, empty } (playerId)}
                <p>
                    <Who {playerId} /> fulfilled the wish of <SaintName {saint} />:
                    {SAINT_WORDS[saint].aim.toLowerCase()}.
                    {#if verdict.verdict.fulfilled.length > 1}{empty} empty hexes settle the tie.{/if}
                </p>
            {/each}
        {/if}
        {#each standings as player (player.playerId)}
            <div class="standing">
                <Who playerId={player.playerId} />
                <SaintLine {player} />
            </div>
        {/each}
    </div>
</PanelFrame>

<style>
    .end {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 2px 4px;
        font-size: 16px;
        line-height: 1.35;
    }

    p {
        margin: 0;
    }

    .standing {
        padding-top: 8px;
        border-top: 1px solid var(--aq-rule);
    }
</style>
