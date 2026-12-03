<script lang="ts">
    import { DOUBLE_LINK_COST, LINK_COST, MachineState } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { shareOfferChoices, type ShareOfferChoice } from '$lib/utils/auction.js'
    import { CARD_LOOK } from '$lib/utils/cards.js'
    import { growthChoiceButtons, growthResult } from '$lib/utils/growth.js'
    import { buildPrices, linkName } from '$lib/utils/build.js'
    import ActionBand from './ActionBand.svelte'
    import AuctionPanel from './AuctionPanel.svelte'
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
    // The card in play and its growth roll: small text in the band, after the prompt.
    const showInPlay = $derived(
        !gameSession.isViewingHistory &&
            !state.result &&
            gameSession.myStep &&
            state.cardInPlay !== undefined &&
            (machineState === MachineState.ChoosingGrowth ||
                building ||
                machineState === MachineState.OfferingStock)
    )
    // An action prompt, or the auction, is a band and a row of choices; the waiting view, the
    // history step and the game end keep the panel's own layout.
    const banded = $derived(
        !gameSession.isViewingHistory &&
            !state.result &&
            (machineState === MachineState.Bidding || gameSession.myStep)
    )
    const prices = $derived(
        gameSession.buildingRailroad && !gameSession.firstLink
            ? buildPrices(state, gameSession.buildingRailroad, singleOnly)
            : []
    )
</script>

{#snippet inPlay()}
    {#if showInPlay && state.cardInPlay}
        <span class="in-play">
            <SeatName playerId={turnPlayerId} />
            {state.cardInPlay.drawn ? 'drew' : 'played'}
            {CARD_LOOK[state.cardInPlay.kind].short}
            {#if growth}
                <GrowthResult result={growth} />
            {/if}
        </span>
    {/if}
{/snippet}

{#snippet offerButton(offer: ShareOfferChoice, ownShare: boolean)}
    {@const shortName = railroadDefinition(offer.railroadId).shortName}
    <button
        type="button"
        class="railroad-fill offer"
        style:--rr={RAILROAD_STYLE[offer.railroadId].fill}
        style:--rr-ink={RAILROAD_STYLE[offer.railroadId].band}
        aria-label={ownShare
            ? `Offer one of your ${shortName} shares`
            : `Offer a ${shortName} share`}
        disabled={!gameSession.canAct}
        onclick={() => gameSession.offerShare(offer.railroadId, ownShare)}
    >
        <b>{shortName}</b>
        <span>min ${offer.minimum}</span>
    </button>
{/snippet}

<!-- Every action prompt is one band (slate for a plain prompt, the railroad's colour while
     building or choosing for one) plus at most one row of solid choices; a turn with a single
     button keeps it in the band. -->
<div class="panel" class:banded>
    {#if !banded}
        <CounterStrip />
    {/if}
    {#if gameSession.isViewingHistory}
        <HistoryStep />
    {:else if state.result}
        <GameEndPanel />
    {:else if machineState === MachineState.Bidding}
        <AuctionPanel />
    {:else if !gameSession.myStep}
        <WaitingView />
    {:else if machineState === MachineState.FreeBuild && state.freeBuild}
        {@const railroadId = state.freeBuild.railroadId}
        <ActionBand {railroadId}>
            <b class="short">{railroadDefinition(railroadId).shortName}</b>
            <span class="prompt">Lay the free first segment</span>
        </ActionBand>
        <div class="choices">
            <span class="note">Choose a lit segment</span>
        </div>
    {:else if machineState === MachineState.ChoosingCard}
        <ActionBand>
            <span class="prompt">Play a card or draw.</span>
        </ActionBand>
        <div class="choices hand">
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
        <ActionBand>
            <span class="prompt">Choose a city to grow.</span>
            {@render inPlay()}
        </ActionBand>
        <div class="choices">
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
                                {#if index > 0}<span>·</span>{/if}
                                <RailroadBadge railroadId={gain.railroadId} /> +${gain.gain}
                            {/each}
                        </small>
                    {/if}
                </button>
            {/each}
        </div>
    {:else if building}
        {#if gameSession.delegating && gameSession.selectedRailroad && gameSession.delegateBuilders.length > 1}
            <ActionBand railroadId={gameSession.selectedRailroad}>
                <span class="prompt"
                    >Who builds for {railroadDefinition(gameSession.selectedRailroad)
                        .shortName}?</span
                >
                {@render inPlay()}
            </ActionBand>
            <div class="choices">
                {#each gameSession.delegateBuilders as builderId (builderId)}
                    {@const name = gameSession.getPlayerName(builderId)}
                    <button
                        type="button"
                        class="seat-button"
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.delegateBuild(builderId)}
                    >
                        <span
                            class="initial"
                            aria-hidden="true"
                            style:background={gameSession.colors.getPlayerUiColor(builderId)}
                            style:color={gameSession.colors.getPlayerTextColorValue(builderId)}
                            >{name.slice(0, 1)}</span
                        >
                        <span class="name">{name}</span>
                    </button>
                {/each}
            </div>
        {:else if gameSession.railroadChoices.length > 0}
            <ActionBand>
                <span class="prompt"
                    >{gameSession.delegating
                        ? 'Choose the railroad that builds.'
                        : 'Choose which of your railroads builds.'}</span
                >
                {@render inPlay()}
            </ActionBand>
            <div class="choices">
                {#each gameSession.railroadChoices as railroadId (railroadId)}
                    <button
                        type="button"
                        class="railroad-fill railroad-button"
                        style:--rr={RAILROAD_STYLE[railroadId].fill}
                        style:--rr-ink={RAILROAD_STYLE[railroadId].band}
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.selectRailroad(railroadId)}
                    >
                        <b>{railroadDefinition(railroadId).shortName}</b>
                        <span>Treasury ${state.railroad(railroadId).treasury}</span>
                    </button>
                {/each}
            </div>
        {:else if gameSession.buildingRailroad && gameSession.firstLink}
            {@const railroadId = gameSession.buildingRailroad}
            <ActionBand {railroadId}>
                <b class="short">{railroadDefinition(railroadId).shortName}</b>
                <span class="prompt"
                    >{linkName(state.map, gameSession.firstLink)} chosen. Add a second segment (${DOUBLE_LINK_COST}
                    in all) or build this one.</span
                >
                <button
                    type="button"
                    class="in-band"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.buildFirstLinkAlone()}
                >
                    Build one segment · ${LINK_COST}
                </button>
                {@render inPlay()}
            </ActionBand>
        {:else if gameSession.buildingRailroad}
            {@const railroadId = gameSession.buildingRailroad}
            <ActionBand {railroadId}>
                <b class="short">{railroadDefinition(railroadId).shortName}</b>
                <span class="prompt">Build</span>
                <span class="terms">treasury ${state.railroad(railroadId).treasury}</span>
                {@render inPlay()}
            </ActionBand>
            <div class="choices">
                <span class="note"
                    >Choose a lit {gameSession.westernTargets.length > 0
                        ? 'segment or box'
                        : 'segment'}</span
                >
                {#each prices as price (price.label)}
                    <span class="price">{price.label} <b>${price.cost}</b></span>
                {/each}
            </div>
        {/if}
    {:else if machineState === MachineState.OfferingStock}
        <ActionBand>
            <span class="prompt">Choose a share to offer.</span>
            {@render inPlay()}
        </ActionBand>
        <div class="choices">
            {#each offers.treasury as offer (offer.railroadId)}
                {@render offerButton(offer, false)}
            {/each}
            {#if offers.yours.length > 0}
                <span class="group">Yours</span>
                {#each offers.yours as offer (offer.railroadId)}
                    {@render offerButton(offer, true)}
                {/each}
            {/if}
        </div>
    {:else}
        <WaitingView />
    {/if}
</div>

<style>
    .panel {
        position: relative;
        min-height: 60px;
        padding: 8px 12px 7px;
    }

    .panel.banded {
        min-height: 0;
        padding: 4px;
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 10px;
        padding: 8px 8px 5px;
    }

    .note {
        color: var(--pr-ink-soft);
        font-size: 13.5px;
        font-style: italic;
    }

    /* The card in play and the roll: small italic text in the band's own colour. A phone leaves
       it to History, as it would take the band three lines. */
    .in-play {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 5px;
        font-size: 12.5px;
        font-style: italic;
    }

    .in-play :global(.grew) {
        color: inherit;
    }

    /* A badge keeps its edge on a band of its own colour. */
    .in-play :global(.badge) {
        box-shadow: 0 0 0 1px currentColor;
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

    /* Solid navy: the choice is a city on the map. */
    .city-button {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-height: 36px;
        border: 2px solid transparent;
        border-radius: 7px;
        padding: 5px 12px;
        background: var(--pr-lit);
        color: var(--pr-on-lit);
        font-weight: 700;
    }

    .city-button small {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-weight: 500;
    }

    /* Filled in the railroad's colour. */
    .railroad-fill {
        display: inline-flex;
        align-items: baseline;
        gap: 8px;
        min-height: 36px;
        border: 2px solid transparent;
        border-radius: 7px;
        padding: 6px 14px;
        background: var(--rr);
        color: var(--rr-ink);
        font-weight: 700;
        cursor: pointer;
    }

    .railroad-fill b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 17px;
        letter-spacing: 0.04em;
    }

    .railroad-fill span {
        font-size: 14px;
    }

    /* As large as the certificates it replaces. */
    .railroad-fill.offer {
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        min-width: 72px;
        min-height: 66px;
    }

    .railroad-fill.offer b {
        font-size: 19px;
    }

    .railroad-fill.offer span {
        font-size: 12.5px;
    }

    .seat-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 36px;
        border: 2px solid transparent;
        border-radius: 18px;
        padding: 3px 14px 3px 4px;
        background: var(--pr-lit);
        color: var(--pr-on-lit);
        font-weight: 700;
    }

    .initial {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pr-ink) 45%, transparent);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 13px;
    }

    /* The single button of a turn, in the band, outlined in the band's text colour. */
    .in-band {
        min-height: 36px;
        border: 2px solid currentColor;
        border-radius: 18px;
        padding: 0 16px;
        background: transparent;
        color: inherit;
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
        color: var(--pr-muted);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    @media (max-width: 639px) {
        .panel {
            padding: 10px;
        }

        .panel.banded {
            padding: 4px;
        }

        .choices {
            gap: 6px 8px;
            padding: 7px 4px 4px;
        }

        .note {
            font-size: 12.5px;
        }

        .in-play {
            display: none;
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
