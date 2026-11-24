<script lang="ts">
    import { MachineState } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { shareOfferChoices } from '$lib/utils/auction.js'
    import { CARD_LOOK } from '$lib/utils/cards.js'
    import { growthChoiceButtons, growthResult } from '$lib/utils/growth.js'
    import AuctionPanel from './AuctionPanel.svelte'
    import BigShareCertificate from './BigShareCertificate.svelte'
    import CardFace from './CardFace.svelte'
    import CounterStrip from './CounterStrip.svelte'
    import GrowthResult from './GrowthResult.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import WaitingView from './WaitingView.svelte'

    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const machineState = $derived(state.machineState)
    const hand = $derived(
        gameSession.myPlayerId ? state.getPlayerState(gameSession.myPlayerId).hand : undefined
    )
    const growth = $derived(growthResult(state, gameSession.actions))
    const growthChoices = $derived(growthChoiceButtons(state, gameSession.growthTargets))
    const offers = $derived(shareOfferChoices(state, gameSession.shareOffers))
    const building = $derived(
        machineState === MachineState.ConstructingTrack ||
            machineState === MachineState.DelegatedBuild
    )
</script>

{#snippet inPlay()}
    {#if state.cardInPlay}
        <div class="in-play">
            <CardFace card={state.cardInPlay} small />
            {#if growth}
                <GrowthResult result={growth} />
            {/if}
        </div>
    {/if}
{/snippet}

<div class="panel">
    <CounterStrip />
    <div class="content">
        {#if gameSession.isViewingHistory}
            <WaitingView />
        {:else if machineState === MachineState.Bidding}
            <AuctionPanel />
        {:else if !gameSession.canAct}
            <WaitingView />
        {:else if machineState === MachineState.FreeBuild && state.freeBuild}
            <p class="prompt">
                Lay the <RailroadBadge railroadId={state.freeBuild.railroadId} /> free first segment:
                choose a lit segment.
            </p>
        {:else if machineState === MachineState.ChoosingCard}
            <p class="prompt">Play a card or draw.</p>
            <div class="hand">
                {#each gameSession.cardChoices as kind (kind)}
                    <button
                        type="button"
                        class="card-button"
                        style:--card={CARD_LOOK[kind].fill}
                        onclick={() => gameSession.playCard(kind)}
                    >
                        <b>{CARD_LOOK[kind].short}</b>
                        <i>{hand?.[kind]}</i>
                        <span>{CARD_LOOK[kind].name}</span>
                    </button>
                {/each}
                {#if gameSession.mayDraw}
                    <button
                        type="button"
                        class="card-button draw"
                        onclick={() => gameSession.drawCard()}
                    >
                        <b>Draw</b>
                        <span>{state.drawDeck.count()} left</span>
                    </button>
                {/if}
            </div>
        {:else if machineState === MachineState.ChoosingGrowth}
            {@render inPlay()}
            <p class="prompt">Choose a city to grow.</p>
            <div class="row">
                {#each growthChoices as choice (choice.cityId)}
                    <button
                        type="button"
                        class="city-button"
                        onclick={() => gameSession.chooseGrowth(choice.cityId)}
                    >
                        <b>{choice.name}</b>
                        {#if choice.gains.length > 0}
                            <small>
                                {#each choice.gains as gain, index (gain.railroadId)}
                                    {#if index > 0}<span class="dot">·</span>{/if}
                                    <RailroadBadge railroadId={gain.railroadId} /> +${gain.gain}
                                {/each}
                            </small>
                        {/if}
                    </button>
                {/each}
            </div>
        {:else if building}
            {@render inPlay()}
            {#if gameSession.delegating && gameSession.selectedRailroad && gameSession.delegateBuilders.length > 1}
                <p class="prompt">
                    Who builds for <RailroadBadge railroadId={gameSession.selectedRailroad} />?
                </p>
            {:else if gameSession.delegating}
                <p class="prompt">Choose a railroad to build for you.</p>
            {:else if !gameSession.selectedRailroad}
                <p class="prompt">Choose a railroad to build.</p>
            {:else}
                <p class="prompt">
                    Build for <RailroadBadge railroadId={gameSession.selectedRailroad} />: choose a
                    lit segment or box.
                </p>
            {/if}
        {:else if machineState === MachineState.OfferingStock}
            {@render inPlay()}
            <p class="prompt">Choose a share to offer.</p>
            {#if offers.treasury.length > 0}
                <div class="row">
                    {#each offers.treasury as offer (offer.railroadId)}
                        <BigShareCertificate
                            railroadId={offer.railroadId}
                            choice={{
                                label: `Offer a ${railroadDefinition(offer.railroadId).shortName} share`,
                                note: `min $${offer.minimum}`,
                                onchoose: () => gameSession.offerShare(offer.railroadId, false)
                            }}
                        />
                    {/each}
                </div>
            {/if}
            {#if offers.yours.length > 0}
                <div class="row">
                    <span class="group">Yours</span>
                    {#each offers.yours as offer (offer.railroadId)}
                        <BigShareCertificate
                            railroadId={offer.railroadId}
                            choice={{
                                label: `Offer one of your ${railroadDefinition(offer.railroadId).shortName} shares`,
                                note: `min $${offer.minimum}`,
                                onchoose: () => gameSession.offerShare(offer.railroadId, true)
                            }}
                        />
                    {/each}
                </div>
            {/if}
        {:else}
            <WaitingView />
        {/if}
    </div>
</div>

<style>
    .panel {
        position: relative;
        min-height: 64px;
        padding: 12px 14px;
    }

    .content {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    /* Clear of the counter strip at the top right. */
    .prompt,
    .in-play {
        padding-right: 160px;
    }

    .prompt {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
    }

    .in-play {
        display: flex;
        align-items: center;
        gap: 12px;
    }

    .row,
    .hand {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
    }

    .card-button {
        display: grid;
        grid-template-columns: auto auto;
        align-items: center;
        column-gap: 10px;
        min-width: 116px;
        min-height: 50px;
        border: 2px dashed var(--pr-gold);
        border-radius: 8px;
        padding: 6px 12px;
        background: var(--card);
        color: var(--pr-ink);
        text-align: left;
    }

    .card-button b {
        grid-row: 1;
        font-size: 20px;
    }

    .card-button i {
        grid-row: 1;
        justify-self: end;
        border: 1.5px solid var(--pr-ink);
        border-radius: 12px;
        padding: 0 8px;
        background: var(--pr-panel);
        font-size: 16px;
        font-style: normal;
        font-weight: 800;
    }

    .card-button span {
        grid-column: 1 / 3;
        grid-row: 2;
        color: var(--pr-ink-soft);
        font-size: 11px;
    }

    .card-button.draw {
        min-width: 96px;
        border: 2px dashed var(--pr-gold);
        background: var(--pr-panel);
    }

    .city-button {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-height: 36px;
        border: 2px dashed var(--pr-gold);
        border-radius: 7px;
        padding: 4px 10px;
        background: var(--pr-gold-fill);
        color: var(--pr-ink);
    }

    .city-button small {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: var(--pr-ink-soft);
        font-weight: 500;
    }

    .group {
        margin-right: 4px;
        color: var(--pr-muted);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .dot {
        color: var(--pr-muted);
    }

    @media (max-width: 639px) {
        .panel {
            padding: 10px;
        }

        .prompt,
        .in-play {
            padding-right: 0;
        }

        .prompt {
            font-size: 14px;
        }

        .hand {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 6px;
        }

        .card-button {
            min-width: 0;
        }
    }
</style>
