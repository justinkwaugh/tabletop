<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { FourthKing, kingOf, MachineState } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { biddingSince, describeStep, spokenKingName } from '$lib/utils/actionDescription.js'
    import AnnouncementChoices from './AnnouncementChoices.svelte'
    import {
        bidHeading,
        kingInTalonPrompt,
        LayAwayRuleText,
        meinSpielSummary
    } from '$lib/utils/contractText.js'
    import CalledKingBadge from './CalledKingBadge.svelte'
    import CardChip from './CardChip.svelte'
    import DescriptionText from './DescriptionText.svelte'
    import ContractTerms from './ContractTerms.svelte'
    import KingChip from './KingChip.svelte'
    import ContractMenu from './ContractMenu.svelte'

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const names = { name: (playerId: string) => gameSession.getPlayerName(playerId) }
    const turnPlayerId = $derived(state.activePlayerIds[0])

    const Waiting: Partial<Record<MachineState, string>> = {
        [MachineState.Bidding]: 'to bid',
        [MachineState.ChoosingContract]: 'to name the contract',
        [MachineState.CallingKing]: 'to call a king',
        [MachineState.ChoosingTalonHalf]: 'to take half of the talon',
        [MachineState.LayingAway]: 'to lay away cards',
        [MachineState.Announcing]: 'to announce',
        [MachineState.Playing]: 'to play a card'
    }

    const waitingFor = $derived(
        state.machineState === MachineState.ChoosingTalonHalf && state.isCalledKingInTalon()
            ? 'to give up or play alone'
            : Waiting[state.machineState]
    )

    // Ruleset 3 lets declarer call a King of their own and play alone; the prompt says so then.
    const mayCallOwnKing = $derived(
        gameSession.callableKings.some(
            (king) => king !== FourthKing && gameSession.myHand.includes(kingOf(king))
        )
    )

    // What led to the state on screen: in History View the step reached, otherwise the latest.
    const stepDescription = $derived(
        describeStep(gameSession.actions, names)
    )

    // The bidding since I last spoke, so I need not open the history to see it.
    const bidding = $derived(
        state.machineState === MachineState.Bidding && !gameSession.isViewingHistory
            ? biddingSince(gameSession.actions, gameSession.myPlayer?.id, names)
            : undefined
    )

    const standingContract = $derived.by(() => {
        if (state.result) {
            return undefined
        }
        if (state.machineState === MachineState.Bidding && state.auction.bid) {
            const { playerId, ...choice } = state.auction.bid
            return { label: 'Highest bid', playerId, choice, calledKing: undefined }
        }
        if (state.machineState === MachineState.Announcing && state.contract) {
            const { contract, bird, declarerId, calledKing } = state.contract
            return {
                label: 'Contract',
                playerId: declarerId,
                choice: { contract, bird },
                calledKing
            }
        }
        return undefined
    })

</script>

{#snippet steps()}{#each stepDescription as step, index (index)}{index > 0 ? '. ' : ''}<DescriptionText
            description={step}
        />{/each}{/snippet}

<div class="action-area">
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
        {#if state.machineState === MachineState.Bidding}
            <p>Bid for the contract{gameSession.canSayMeinSpiel ? ', or reserve the game' : ''}.</p>
            <div class="choices">
                {#if gameSession.biddableChoices.length > 0}
                    <ContractMenu
                        label="Bid"
                        title="Choose your bid"
                        choices={gameSession.biddableChoices}
                        onchoose={(choice) => gameSession.bid(choice)}
                    />
                {/if}
                {#if gameSession.canSayMeinSpiel}
                    <button
                        type="button"
                        class="choice"
                        title={meinSpielSummary()}
                        onclick={() => gameSession.sayMeinSpiel()}>Mein Spiel</button
                    >
                {/if}
                {#if gameSession.canPass}
                    <button type="button" class="choice quiet" onclick={() => gameSession.pass()}
                        >Pass</button
                    >
                {/if}
            </div>
            {#if gameSession.canSayMeinSpiel}
                <p class="note"><strong>Mein Spiel:</strong> {meinSpielSummary()}</p>
            {/if}
        {:else if state.machineState === MachineState.ChoosingContract}
            <p>Nobody outbid your “Mein Spiel”. Name your contract.</p>
            <div class="choices">
                <ContractMenu
                    label="Name contract"
                    title="Name your contract"
                    choices={gameSession.nameableChoices}
                    onchoose={(choice) => gameSession.chooseContract(choice)}
                    openAtOnce
                />
            </div>
        {:else if state.machineState === MachineState.CallingKing}
            <p>
                Call a king. Its holder becomes your secret partner{#if mayCallOwnKing}; call your
                    own to play alone{/if}.
            </p>
            <div class="choices">
                {#each gameSession.callableKings as king (king)}
                    <button
                        type="button"
                        class="king-call"
                        aria-label="Call {spokenKingName(king)}"
                        onclick={() => gameSession.callKing(king)}
                        ><KingChip {king} /></button
                    >
                {/each}
            </div>
        {:else if state.machineState === MachineState.ChoosingTalonHalf}
            {#if gameSession.canGiveUp}
                <p>{kingInTalonPrompt(state.declared())}</p>
                <div class="choices">
                    <button type="button" class="choice" onclick={() => gameSession.giveUp()}
                        >Give up</button
                    >
                </div>
            {:else}
                <p>Take one half of the talon. The other half goes to your opponents.</p>
            {/if}
        {:else if state.machineState === MachineState.LayingAway}
            <p>
                Choose {gameSession.layAwayCount} cards to lay away ({gameSession.chosenToLayAway
                    .length}/{gameSession.layAwayCount}). {LayAwayRuleText[
                    state.contractDefinition().layAway
                ]}
            </p>
            <div class="choices">
                <button
                    type="button"
                    class="choice"
                    disabled={!gameSession.canConfirmLayAway}
                    onclick={() => gameSession.confirmLayAway()}>Lay away</button
                >
            </div>
        {:else if state.machineState === MachineState.Announcing}
            <AnnouncementChoices />
        {:else if state.machineState === MachineState.Playing}
            <p>
                {#if gameSession.pickedCard}
                    Click the active card again, or drag it into the center, to play it.
                {:else}
                    Play a card{state.trick?.plays.length ? '' : ' to lead the trick'}:
                    {gameSession.playsOnClick ? 'click' : 'double-click'} or drag it into the center.
                {/if}
            </p>
        {/if}
    {:else}
        <p>
            {#if turnPlayerId}
                Waiting for {gameSession.getPlayerName(turnPlayerId)}
                {waitingFor ?? ''}.
            {/if}
            {#if stepDescription.length > 0}<span class="last">{@render steps()}.</span>{/if}
        </p>
    {/if}
    {#each gameSession.timingWarnings as warning (warning.cardId)}
        <p class="timing">
            <CardChip cardId={warning.cardId} />:
            {warning.text}
        </p>
    {/each}
    {#if bidding && bidding.said.length > 0}
        <p class="standing">
            <span>{bidding.spoken ? 'Since your last bid' : 'So far'}:</span>
            {bidding.said.join(' · ')}.
        </p>
    {/if}
    {#if standingContract && !gameSession.isViewingHistory}
        <p class="standing">
            <span>{standingContract.label}:</span>
            <ContractTerms choice={standingContract.choice}
                ><strong
                    >{gameSession.getPlayerName(standingContract.playerId)}’s {bidHeading(
                        standingContract.choice
                    )}{#if standingContract.calledKing}, <CalledKingBadge
                            king={standingContract.calledKing}
                        />{/if}</strong
                ></ContractTerms
            >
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

    .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .choice:disabled {
        opacity: 0.4;
    }

    /* Each King is its chip, as the contract line shows it once called. */
    .king-call {
        padding: 0;
        border: none;
        border-radius: 6px;
        background: none;
        font-size: 1.3rem;
        cursor: pointer;
        transition: translate 0.12s;
    }

    .king-call:hover {
        translate: 0 -2px;
    }

    .king-call:focus-visible {
        outline: 2px solid #f2c94c;
        outline-offset: 2px;
    }

    .quiet {
        border-style: dashed;
    }

    .note {
        font-size: 0.8rem;
        opacity: 0.75;
    }

    .standing {
        font-size: 0.85rem;
        line-height: 1.3;
        opacity: 0.85;
    }

    /* Why a card in the hand is ringed in red. */
    .timing {
        font-size: 0.85rem;
        line-height: 1.3;
        color: #f39a8c;
    }

    .standing span {
        color: #f2c94c;
        font-weight: 600;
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

        .choices {
            gap: 4px;
        }

        .note,
        .standing {
            font-size: 0.75rem;
        }
    }
</style>
