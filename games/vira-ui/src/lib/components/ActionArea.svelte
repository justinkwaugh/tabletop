<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { ActionType, MachineState } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeStep } from '$lib/utils/actionDescription.js'
    import { signed } from '$lib/utils/contractText.js'
    import { waitingText } from '$lib/utils/waiting.js'
    import ActionText from './ActionText.svelte'
    import BidPanel from './BidPanel.svelte'
    import CardsPanel from './CardsPanel.svelte'
    import DecidePanel from './DecidePanel.svelte'
    import TrumpPanel from './TrumpPanel.svelte'
    import UpgradePanel from './UpgradePanel.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const names = $derived(gameSession.names)
    const turnPlayerId = $derived(state.activePlayerIds[0])

    // What led to the state on screen: in History View the step reached, otherwise the latest.
    const stepDescription = $derived(
        describeStep(gameSession.actions, names, gameSession.consultableActionIds)
    )
    const leading = $derived(!state.trick?.plays.length)
    const waiting = $derived(
        turnPlayerId === undefined
            ? undefined
            : waitingText(state, gameSession.getPlayerName(turnPlayerId))
    )
</script>

<div class="action-area">
    {#if gameSession.isViewingHistory}
        <p>
            {#each stepDescription as line, index (index)}{#if index > 0}.
                {/if}<ActionText {line} />{:else}The deal{/each}
        </p>
    {:else if gameSession.gameCall}
        <CalledGameEnding class="called" />
    {:else if state.result}
        <p class="headline">
            {state.winningPlayerIds
                .map((playerId) => gameSession.getPlayerName(playerId))
                .join(' and ')}
            {state.winningPlayerIds.length === 1 ? 'wins' : 'win'}!
        </p>
        <p>
            {state.players
                .toSorted((a, b) => b.balance - a.balance)
                .map(
                    (player) =>
                        `${gameSession.getPlayerName(player.playerId)} ${signed(player.balance)}`
                )
                .join(' · ')} pinnar
        </p>
    {:else if gameSession.canTake(ActionType.Bid) || gameSession.canTake(ActionType.Pass)}
        <BidPanel />
    {:else if gameSession.canTake(ActionType.Upgrade)}
        <UpgradePanel />
    {:else if gameSession.canTake(ActionType.NameTrump)}
        <TrumpPanel />
    {:else if state.machineState === MachineState.Deciding && gameSession.canTake(ActionType.Stand)}
        <DecidePanel />
    {:else if gameSession.cardChoice}
        <CardsPanel choice={gameSession.cardChoice} />
    {:else if gameSession.canTake(ActionType.PlayCard)}
        <p>
            {#if gameSession.pickedCard}
                Click the raised card again, or drag it onto the table, to play it.
            {:else}
                Play a card{leading ? ' to lead the trick' : ''}: {gameSession.playsOnClick
                    ? 'click it'
                    : 'click it twice'}, or drag it onto the table.
            {/if}
        </p>
    {:else}
        <p>
            {#if waiting}{waiting}.{/if}
            {#if stepDescription.length > 0}<span class="last"
                    >{#each stepDescription as line, index (index)}{#if index > 0}.
                        {/if}<ActionText {line} />{/each}.</span
                >{/if}
        </p>
    {/if}
</div>

<style>
    .action-area {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 6px 14px 10px;
        font-size: 0.95rem;
    }

    .headline {
        font-size: 1.1rem;
        font-weight: 700;
        color: #e8c35a;
    }

    .action-area :global(.called) {
        font-size: 1.05rem;
    }

    .last {
        margin-left: 6px;
        opacity: 0.75;
    }

    .action-area :global(.panel) {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .action-area :global(.buttons) {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    /* A choice with its figures beside its buttons, or above them where there is no room. */
    .action-area :global(.offer) {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 6px 24px;
    }

    .action-area :global(.note) {
        margin-left: 6px;
        opacity: 0.8;
    }

    .action-area :global(.choice.strong) {
        font-weight: 700;
    }

    .action-area :global(.choice.danger) {
        border-color: #e07a6b;
        background: rgb(224 122 107 / 0.12);
    }

    .action-area :global(.choice:disabled) {
        opacity: 0.45;
        cursor: default;
    }

    .action-area :global(.choice.suit) {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .action-area :global(.choice .icon) {
        display: inline-flex;
        width: 18px;
        height: 18px;
        padding: 1px;
        border-radius: 3px;
        background: #f7f3ec;
    }

    .action-area :global(.choice .detail) {
        font-size: 0.8em;
        opacity: 0.75;
    }

    @media (max-width: 640px) {
        .action-area {
            gap: 4px;
            padding: 2px 8px 6px;
            font-size: 0.85rem;
            line-height: 1.3;
        }
    }
</style>
