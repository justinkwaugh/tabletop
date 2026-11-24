<script lang="ts">
    import { DOUBLE_LINK_COST, LINK_COST, MachineState } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { shareOfferChoices } from '$lib/utils/auction.js'
    import { CARD_LOOK } from '$lib/utils/cards.js'
    import { growthChoiceButtons, growthResult } from '$lib/utils/growth.js'
    import { buildPrices, linkName } from '$lib/utils/build.js'
    import AuctionPanel from './AuctionPanel.svelte'
    import BigShareCertificate from './BigShareCertificate.svelte'
    import CardFace from './CardFace.svelte'
    import CounterStrip from './CounterStrip.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import GrowthResult from './GrowthResult.svelte'
    import HistoryStep from './HistoryStep.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'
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
    const singleOnly = $derived(
        building && state.cardInPlay !== undefined && state.buildsSingleOnly()
    )
    const prices = $derived(
        gameSession.buildingRailroad && !gameSession.firstLink
            ? buildPrices(state, gameSession.buildingRailroad, singleOnly)
            : []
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
            <HistoryStep />
        {:else if state.result}
            <GameEndPanel />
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
                <div class="row">
                    {#each gameSession.delegateBuilders as builderId (builderId)}
                        <button
                            type="button"
                            class="seat-button"
                            onclick={() => gameSession.delegateBuild(builderId)}
                        >
                            <SeatName playerId={builderId} />
                        </button>
                    {/each}
                </div>
            {:else if gameSession.railroadChoices.length > 0}
                <p class="prompt">
                    {gameSession.delegating
                        ? 'Choose the railroad that builds.'
                        : 'Choose which of your railroads builds.'}
                </p>
                <div class="row">
                    {#each gameSession.railroadChoices as railroadId (railroadId)}
                        <button
                            type="button"
                            class="railroad-button"
                            onclick={() => gameSession.selectRailroad(railroadId)}
                        >
                            <RailroadBadge {railroadId} />
                            <span>${state.railroad(railroadId).treasury}</span>
                        </button>
                    {/each}
                </div>
            {:else if gameSession.buildingRailroad && gameSession.firstLink}
                <p class="prompt">
                    {linkName(state.map, gameSession.firstLink)} chosen. Add a second segment (${DOUBLE_LINK_COST}
                    in all) or build this one.
                </p>
                <div class="row">
                    <button
                        type="button"
                        class="dark-button"
                        onclick={() => gameSession.buildFirstLinkAlone()}
                    >
                        Build one segment · ${LINK_COST}
                    </button>
                </div>
            {:else if gameSession.buildingRailroad}
                <p class="prompt">
                    Build for <RailroadBadge railroadId={gameSession.buildingRailroad} />: choose a
                    lit {gameSession.westernTargets.length > 0 ? 'segment or box' : 'segment'}.
                </p>
                {#if prices.length > 0}
                    <div class="row">
                        {#each prices as price (price.label)}
                            <span class="price">{price.label} <b>${price.cost}</b></span>
                        {/each}
                    </div>
                {/if}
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

    .railroad-button,
    .seat-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 36px;
        border: 2px dashed var(--pr-gold);
        border-radius: 7px;
        padding: 4px 10px;
        background: var(--pr-gold-fill);
        color: var(--pr-ink-soft);
        font-weight: 600;
    }

    .seat-button {
        border: 1.5px solid var(--pr-ink);
        background: var(--pr-panel);
        color: var(--pr-ink);
    }

    .dark-button {
        min-height: 36px;
        border-radius: 7px;
        padding: 6px 14px;
        background: var(--pr-ink);
        color: var(--pr-panel);
        font-weight: 700;
    }

    .price {
        border: 1px solid var(--pr-line);
        border-radius: 14px;
        padding: 2px 10px;
        background: var(--pr-pill);
        color: var(--pr-ink-soft);
        font-size: 13px;
    }

    .price b {
        color: var(--pr-ink);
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
