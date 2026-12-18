<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { ActionType, isDirection, MachineState, netScore } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionText from './ActionText.svelte'
    import { describeStep } from '$lib/utils/actionDescription.js'
    import { DirectionHints, ruleText } from '$lib/utils/contractText.js'
    import ContractChoice from './ContractChoice.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const names = $derived(gameSession.names)
    const turnPlayerId = $derived(state.activePlayerIds[0])

    // What led to the state on screen: in History View the step reached, otherwise the latest.
    const stepDescription = $derived(describeStep(gameSession.actions, names))
    const leading = $derived(!state.trick?.plays.length)
    const choosing = $derived(state.machineState === MachineState.ChoosingContract)
    // Where the direction changes during the hand, the player is told which this trick is.
    const directionNote = $derived.by(() => {
        if (!state.trick || !state.declaration) {
            return undefined
        }
        const rule = state.currentRule()
        return isDirection(rule)
            ? `This trick is ${ruleText(rule, gameSession.cardNames)}: ${DirectionHints[rule]}.`
            : undefined
    })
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
                .toSorted((a, b) => netScore(b) - netScore(a))
                .map((player) => `${gameSession.getPlayerName(player.playerId)} ${netScore(player)}`)
                .join(' · ')}
        </p>
    {:else if gameSession.canTake(ActionType.ChooseContract)}
        <ContractChoice />
    {:else if gameSession.isMyTurn}
        <p>
            {#if gameSession.pickedCard}
                Click the raised card again, or drag it onto the table, to play it.
            {:else}
                Play a card{leading ? ' to lead the trick' : ''}: {gameSession.playsOnClick
                    ? 'click it'
                    : 'click it twice'}, or drag it onto the table.
            {/if}
        </p>
        {#if directionNote}
            <p class="note">{directionNote}</p>
        {/if}
    {:else}
        <p>
            {#if turnPlayerId}
                Waiting for {gameSession.getPlayerName(turnPlayerId)} to {choosing
                    ? 'choose a contract'
                    : 'play a card'}.
            {/if}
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
        color: #f2c94c;
    }

    .action-area :global(.called) {
        font-size: 1.05rem;
    }

    .note {
        font-size: 0.85rem;
        color: #f2c94c;
    }

    .last {
        margin-left: 6px;
        opacity: 0.75;
    }

    @media (max-width: 640px) {
        .action-area {
            gap: 4px;
            padding: 2px 8px 6px;
            font-size: 0.85rem;
            line-height: 1.3;
        }

        .note {
            font-size: 0.75rem;
        }
    }
</style>
