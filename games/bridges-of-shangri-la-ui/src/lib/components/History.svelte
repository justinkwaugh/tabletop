<script lang="ts">
    import { isCallGameAction } from '@tabletop/common'
    import { CalledGameDescription, createTimeAgo, PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { marksOf } from '$lib/utils/boardMarks.js'
    import { historyTurns, type HistoryTurn } from '$lib/utils/historyEntries.js'
    import ActionLine from './ActionLine.svelte'

    const session = getGameSession()
    const timeAgo = createTimeAgo()

    const actions = $derived(session.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0)))
    const callAction = $derived(actions.find(isCallGameAction))
    const turns = $derived(
        historyTurns(actions, session.gameState.deploymentPlacements(), (playerId) =>
            session.getPlayerName(playerId)
        ).toReversed()
    )
    const firstDeployment = $derived(turns.findIndex((turn) => turn.deployment))
    const finishedAt = $derived(session.isViewingHistory ? undefined : session.game.finishedAt)

    function highlight(turn: HistoryTurn) {
        if (!session.isViewingHistory) {
            session.highlight(marksOf(turn.lines.map(({ action }) => action)))
        }
    }
</script>

<div class="history">
    {#if finishedAt}
        <div class="milestone">
            <span>Game over</span>
            {#if !callAction}
                <span>
                    {#each session.gameState.winningPlayerIds as playerId (playerId)}
                        <PlayerName {playerId} />
                    {/each}
                </span>
            {/if}
            <span class="when">{timeAgo.format(finishedAt)}</span>
        </div>
    {/if}
    {#if callAction}
        <div class="milestone"><CalledGameDescription action={callAction} /></div>
    {/if}
    {#each turns as turn, index (turn.key)}
        {#if index === firstDeployment}
            <div class="milestone">Deployment</div>
        {/if}
        <article
            class="turn"
            onpointerenter={(event) => event.pointerType === 'mouse' && highlight(turn)}
            onpointerleave={() => session.highlight(undefined)}
        >
            <div class="head">
                <PlayerName playerId={turn.playerId} />
                {#if turn.lastAt}<span class="when">{timeAgo.format(turn.lastAt)}</span>{/if}
            </div>
            {#each turn.lines as { action, line } (action.id)}
                <ActionLine {line} />
            {/each}
        </article>
    {/each}
    <div class="milestone">
        <span>Game started</span>
        <span class="when">{timeAgo.format(session.game.createdAt)}</span>
    </div>
</div>

<style>
    .history {
        display: flex;
        flex-direction: column;
        gap: 8px;
        height: 100%;
        overflow: auto;
        padding: 8px;
        border-radius: 8px;
        background: #fde3b4;
        color: #1b1712;
    }

    .turn {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 5px 6px 7px;
        border-bottom: 1px solid rgb(27 23 18 / 0.25);
    }

    .turn:hover {
        background: #fff4dc;
    }

    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font:
            18px/1.3 'Bridges Display',
            Georgia,
            serif;
    }

    .when {
        font:
            400 14px/1 'Bridges Body',
            system-ui,
            sans-serif;
        opacity: 0.75;
    }

    .milestone {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        justify-content: space-between;
        padding: 6px 8px;
        border-radius: 5px;
        background: #0a7fc2;
        color: #ffffff;
        font:
            19px/1.2 'Bridges Display',
            Georgia,
            serif;
    }
</style>
