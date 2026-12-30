<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Name from '../ui/Name.svelte'
    import Ticket from '../ui/Ticket.svelte'

    const session = getGameSession()
    const ranking = $derived(
        session.gameState.players.toSorted(
            (a, b) =>
                b.score - a.score ||
                Number(session.gameState.winningPlayerIds.includes(b.playerId)) -
                    Number(session.gameState.winningPlayerIds.includes(a.playerId))
        )
    )
</script>

<div class="end">
    <h2>The End</h2>
    <ol>
        {#each ranking as { playerId, score } (playerId)}
            <li><Name {playerId} /><Ticket profit={score} /></li>
        {/each}
    </ol>
</div>

<style>
    .end {
        display: flex;
        gap: 22px;
        align-items: center;
    }

    h2 {
        flex: none;
        margin: 0;
        padding: 14px 20px 16px;
        border-radius: 5px;
        rotate: -1.5deg;
        font: 400 32px/1 var(--cn-title);
        white-space: nowrap;
        color: var(--cn-light);
        background: var(--cn-slate);
    }

    ol {
        flex: 1;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 8px 26px;
        max-width: 620px;
        margin: 0;
        padding: 0;
        font-size: 18px;
        list-style: none;
    }

    @container desk (width < 480px) {
        .end {
            gap: 12px;
        }

        h2 {
            width: min-content;
            padding: 12px;
            font-size: 25px;
            white-space: normal;
        }

        ol {
            grid-template-columns: minmax(0, 1fr);
            gap: 5px;
            font-size: 17px;
        }
    }

    li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
    }
</style>
