<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeStep, listed, stopAfter } from '$lib/utils/actionDescription.js'
    import { MachineState } from '@tabletop/doppelkopf'
    import AnnounceButtons from './AnnounceButtons.svelte'
    import ArmutButtons from './ArmutButtons.svelte'
    import DescriptionText from './DescriptionText.svelte'
    import PigToggle from './PigToggle.svelte'
    import ReservationButtons from './ReservationButtons.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const names = { name: (playerId: string) => gameSession.getPlayerName(playerId) }
    const reserving = $derived(state.machineState === MachineState.Reserving)
    const turnPlayerId = $derived(state.activePlayerIds[0])
    const giverName = $derived.by(() => {
        const giverId = state.armutGiverId()
        return giverId === undefined ? '' : gameSession.getPlayerName(giverId)
    })
    // What the players waited for are to do.
    const waitingTo = $derived.by(() => {
        switch (state.machineState) {
            case MachineState.Reserving:
                return state.forcedSoloistId() === undefined ? 'answer' : 'choose a compulsory solo'
            case MachineState.ArmutPassing:
                return 'pass the Armut'
            case MachineState.ArmutOffering:
                return `answer ${giverName}’s Armut`
            case MachineState.ArmutReturning:
                return 'give back 3 cards'
            default:
                return 'play a card'
        }
    })
    const waitingFor = $derived(
        state.activePlayerIds.map((playerId) => gameSession.getPlayerName(playerId))
    )

    // What led to the state on screen: in History View the step reached, otherwise the latest.
    const stepDescription = $derived(describeStep(gameSession.actions, names))
</script>

{#snippet steps()}{#each stepDescription as step, index (index)}{index > 0
            ? `${stopAfter(stepDescription[index - 1])} `
            : ''}<DescriptionText description={step} />{/each}{/snippet}

<div class="action-area">
    <div class="message">
    {#if gameSession.isViewingHistory}
        <p>
            {#if stepDescription.length > 0}{@render steps()}{:else}The deal{/if}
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
                .toSorted((a, b) => b.score - a.score)
                .map((player) => `${gameSession.getPlayerName(player.playerId)} ${player.score}`)
                .join(' · ')}
        </p>
    {:else if gameSession.isMyTurn}
        <p>
            {#if gameSession.mustPlaySolo}
                Choose your compulsory solo.
            {:else if reserving}
                Any reservation?
            {:else if gameSession.armutStep === 'pass'}
                Choose 3 cards to pass, all your trumps among them.
            {:else if gameSession.armutStep === 'return'}
                Choose 3 cards to give back.
            {:else if gameSession.asksMeArmut}
                Take {giverName}’s Armut?
            {:else if gameSession.pickedCard}
                Click the card again, or drag it into the center, to play it.
            {:else}
                Play a card{state.trick?.plays.length ? '' : ' to lead the trick'}:
                {gameSession.playsOnClick ? 'click' : 'double-click'} or drag it into the center.
            {/if}
        </p>
    {:else}
        <p>
            {#if turnPlayerId}
                Waiting for {listed(waitingFor)} to {waitingTo}.
            {/if}
            {#if stepDescription.length > 0}<span class="last"
                    >{@render steps()}{stopAfter(stepDescription.at(-1) ?? [])}</span
                >{/if}
        </p>
    {/if}
    </div>
    <ReservationButtons />
    <ArmutButtons />
    <PigToggle />
    <AnnounceButtons />
</div>

<style>
    .action-area {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        /* The buttons follow the prompt, where the eye already is. */
        gap: 4px 16px;
        /* As tall with the announcements as without them, so the table keeps its size. */
        min-height: 52px;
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

    .last {
        margin-left: 6px;
        opacity: 0.75;
    }

    @media (max-width: 640px) {
        .action-area {
            gap: 4px;
            min-height: 0;
            padding: 2px 8px 6px;
            font-size: 0.85rem;
            line-height: 1.3;
        }
    }
</style>
