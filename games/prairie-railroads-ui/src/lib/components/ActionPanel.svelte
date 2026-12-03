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
    const turnPlayerId = $derived(state.turnPlayerId())
    // The card in play and its growth roll follow the prompt, on a line of their own.
    const showInPlay = $derived(
        !gameSession.isViewingHistory &&
            !state.result &&
            gameSession.myStep &&
            state.cardInPlay !== undefined &&
            (machineState === MachineState.ChoosingGrowth ||
                building ||
                machineState === MachineState.OfferingStock)
    )
    // The auction draws its own band, which carries the counters.
    const banded = $derived(
        !gameSession.isViewingHistory && !state.result && machineState === MachineState.Bidding
    )
    const prices = $derived(
        gameSession.buildingRailroad && !gameSession.firstLink
            ? buildPrices(state, gameSession.buildingRailroad, singleOnly)
            : []
    )
</script>

{#snippet inPlay()}
    {#if state.cardInPlay}
        <p class="in-play">
            <SeatName playerId={turnPlayerId} />
            {state.cardInPlay.drawn ? 'drew' : 'played'}
            {CARD_LOOK[state.cardInPlay.kind].short}
            {#if growth}
                <GrowthResult result={growth} />
            {/if}
        </p>
    {/if}
{/snippet}

<div class="panel" class:banded>
    {#if !banded}
        <CounterStrip />
    {/if}
    <div class="content">
        {#if gameSession.isViewingHistory}
            <HistoryStep />
        {:else if state.result}
            <GameEndPanel />
        {:else if machineState === MachineState.Bidding}
            <AuctionPanel />
        {:else if !gameSession.myStep}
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
                        disabled={!gameSession.canAct}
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
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.drawCard()}
                    >
                        <b>Draw</b>
                        <span>{state.drawDeck.count()} left</span>
                    </button>
                {/if}
            </div>
        {:else if machineState === MachineState.ChoosingGrowth}
            <p class="prompt">Choose a city to grow.</p>
            <div class="row">
                {#each growthChoices as choice (choice.cityId)}
                    <button
                        type="button"
                        class="city-button"
                        disabled={!gameSession.canAct}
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
            {#if gameSession.delegating && gameSession.selectedRailroad && gameSession.delegateBuilders.length > 1}
                <p class="prompt">
                    Who builds for <RailroadBadge railroadId={gameSession.selectedRailroad} />?
                </p>
                <div class="row">
                    {#each gameSession.delegateBuilders as builderId (builderId)}
                        <button
                            type="button"
                            class="seat-button"
                            disabled={!gameSession.canAct}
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
                            disabled={!gameSession.canAct}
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
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.buildFirstLinkAlone()}
                    >
                        Build one segment · ${LINK_COST}
                    </button>
                </div>
            {:else if gameSession.buildingRailroad}
                <div class="lead">
                    <BigShareCertificate
                        railroadId={gameSession.buildingRailroad}
                        label="Treasury"
                        note="${state.railroad(gameSession.buildingRailroad).treasury}"
                    />
                    <div class="lead-text">
                        <b class="title"
                            >Build for {railroadDefinition(gameSession.buildingRailroad)
                                .shortName}</b
                        >
                        <span class="sub"
                            >Choose a lit {gameSession.westernTargets.length > 0
                                ? 'segment or box'
                                : 'segment'}
                            {#each prices as price (price.label)}
                                <span class="price">{price.label} <b>${price.cost}</b></span>
                            {/each}
                        </span>
                    </div>
                </div>
            {/if}
        {:else if machineState === MachineState.OfferingStock}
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
        {#if showInPlay}
            {@render inPlay()}
        {/if}
    </div>
</div>

<style>
    .panel {
        position: relative;
        min-height: 60px;
        padding: 8px 12px 7px;
    }

    .panel.banded {
        padding: 4px;
    }

    .content {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    /* Clear of the counter strip at the top right. */
    .prompt,
    .lead {
        padding-right: 160px;
    }

    .prompt {
        margin: 0;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 18px;
        font-weight: 700;
    }

    .lead {
        display: flex;
        align-items: center;
        gap: 10px;
    }

    .lead-text {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
    }

    .title {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 20px;
        font-weight: 700;
    }

    .sub {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        font-size: 13.5px;
        font-style: italic;
    }

    /* The card in play and the roll: a muted second line. */
    .in-play {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
        margin: 0;
        color: var(--pr-muted);
        font-size: 12.5px;
        font-style: italic;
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
        border: 2px solid var(--pr-lit);
        border-radius: 8px;
        padding: 6px 12px;
        background: var(--card);
        color: var(--pr-ink);
        text-align: left;
    }

    .card-button b {
        grid-row: 1;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 20px;
    }

    .card-button i {
        grid-row: 1;
        justify-self: end;
        border: 1.5px solid var(--pr-ink);
        border-radius: 12px;
        padding: 0 8px;
        background: var(--pr-card);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 16px;
        font-style: normal;
        font-weight: 700;
    }

    .card-button span {
        grid-column: 1 / 3;
        grid-row: 2;
        color: var(--pr-ink-soft);
        font-size: 11px;
    }

    .card-button.draw {
        min-width: 96px;
        background: var(--pr-chit);
    }

    .city-button {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-height: 36px;
        border: 2px solid var(--pr-lit);
        border-radius: 7px;
        padding: 4px 10px;
        background: var(--pr-lit-fill);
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
        border: 2px solid var(--pr-lit);
        border-radius: 7px;
        padding: 4px 10px;
        background: var(--pr-lit-fill);
        color: var(--pr-ink-soft);
        font-weight: 700;
    }

    .seat-button {
        border: 2px solid var(--pr-slate);
        background: var(--pr-chit);
        color: var(--pr-ink);
    }

    .dark-button {
        min-height: 36px;
        border: 2px solid var(--pr-lit);
        border-radius: 18px;
        padding: 0 16px;
        background: var(--pr-lit);
        color: var(--pr-on-lit);
        font-weight: 700;
    }

    /* While a save is in flight, every button keeps its place in the panel's colours. */
    button:disabled {
        border-color: var(--pr-line);
        background: var(--pr-pill);
        color: var(--pr-grid);
        cursor: default;
    }

    button:disabled :is(i, span, small) {
        border-color: var(--pr-line);
        color: var(--pr-grid);
    }

    .price {
        border: 1px solid var(--pr-line);
        border-radius: 10px;
        padding: 1px 9px;
        background: var(--pr-pill);
        color: var(--pr-ink-soft);
        font-size: 12.5px;
        font-style: normal;
        white-space: nowrap;
    }

    .price b {
        color: var(--pr-ink);
        font-family: 'Prairie Alegreya', Georgia, serif;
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

        .panel.banded {
            padding: 4px;
        }

        .prompt,
        .lead {
            padding-right: 0;
        }

        .prompt {
            font-size: 16px;
        }

        .title {
            font-size: 16px;
        }

        .sub {
            font-size: 12.5px;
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
