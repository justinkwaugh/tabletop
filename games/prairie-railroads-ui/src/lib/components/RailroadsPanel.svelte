<script lang="ts">
    import { MachineState, RAILROADS, type RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { shareOfferChoices } from '$lib/utils/auction.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import LedgerRow from './LedgerRow.svelte'

    const gameSession = getGameSession()

    const offerable = $derived(
        shareOfferChoices(gameSession.gameState, gameSession.shareOffers).treasury.map(
            (offer) => offer.railroadId
        )
    )

    // A called game paid nothing, so the ledgers name no dividend or final payoff.
    const called = $derived(
        gameSession.shownState.result !== undefined &&
            gameSession.shownState.machineState !== MachineState.EndOfGame
    )

    // A share to offer, or the railroad to build (or to build for the player).
    function choiceFor(railroadId: RailroadId) {
        const shortName = railroadDefinition(railroadId).shortName
        if (offerable.includes(railroadId)) {
            return {
                label: `Offer a ${shortName} share`,
                onchoose: () => gameSession.offerShare(railroadId, false)
            }
        }
        if (gameSession.railroadChoices.includes(railroadId)) {
            return {
                label: `Choose ${shortName}`,
                onchoose: () => gameSession.selectRailroad(railroadId)
            }
        }
        return undefined
    }

    // The railroad up for auction, or the one building (or picked to build for the player).
    function isSelected(railroadId: RailroadId): boolean {
        return (
            gameSession.gameState.auction?.railroadId === railroadId ||
            gameSession.buildingRailroad === railroadId ||
            (gameSession.delegating && gameSession.selectedRailroad === railroadId)
        )
    }
</script>

<!-- The six ledgers as one table under the map: a row per railroad, figures only. -->
<section class="railroads" aria-label="Railroads">
    <div class="head" aria-hidden="true">
        <span class="name">Railroad</span>
        <span><b class="long">Treasury</b><b class="brief">Treas.</b></span>
        <span><b class="long">Shares left</b><b class="brief">Left</b></span>
        <span><b class="long">Income</b><b class="brief">Inc.</b></span>
        <span>Value</span>
        {#if !called}
            <span><b class="long">Dividend</b><b class="brief">Div.</b></span>
            <span><b class="long">Final payoff</b><b class="brief">Payoff</b></span>
        {/if}
    </div>
    {#each RAILROADS as railroad (railroad.id)}
        <LedgerRow
            railroadId={railroad.id}
            selected={isSelected(railroad.id)}
            choice={choiceFor(railroad.id)}
        />
    {/each}
</section>

<style>
    /* An atlas card: a slate edge with a fine rule just inside it, over the rows. */
    .railroads {
        --ledger-columns: minmax(0, 1fr) 84px 112px 68px 64px 80px 112px;
        position: relative;
        overflow: hidden;
        border: 1.5px solid var(--pr-slate);
        border-radius: 10px;
        background: var(--pr-card);
        color: var(--pr-ink);
    }

    .railroads::after {
        position: absolute;
        inset: 2.5px;
        border: 0.9px solid var(--pr-rule);
        border-radius: 7px;
        content: '';
        pointer-events: none;
    }

    /* Italic small capitals over a fine rule. */
    .head {
        display: grid;
        grid-template-columns: var(--ledger-columns);
        border-bottom: 1px solid var(--pr-rule);
        background: var(--pr-pill);
        color: var(--pr-muted);
        font-size: 12px;
        font-style: italic;
        font-variant: small-caps;
        text-align: right;
    }

    .head > span {
        padding: 3px 10px;
        white-space: nowrap;
    }

    .head .name {
        text-align: left;
    }

    .head b {
        font-weight: 400;
    }

    .brief {
        display: none;
    }

    @media (max-width: 639px) {
        .railroads {
            --ledger-columns: 60px repeat(6, minmax(0, 1fr));
        }

        .head > span {
            padding: 4px 3px;
            font-size: 9px;
            letter-spacing: 0;
        }

        .long {
            display: none;
        }

        .brief {
            display: inline;
        }
    }
</style>
