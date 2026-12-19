<script lang="ts">
    import { stepsNearer } from '@tabletop/food-chain-magnate'
    import { flip } from 'svelte/animate'
    import SaleBadges from './SaleBadges.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { seatSettle } from '$lib/utils/seatSettle.js'
    import { money, priceText, spanText } from '$lib/utils/staff.js'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    // Bankrupt chains have left the turn order and stand last.
    const seats = $derived.by(() => {
        const order = gameState.turnManager.turnOrder
        const out = gameState.players
            .map((player) => player.playerId)
            .filter((playerId) => !order.includes(playerId))
        return [...order, ...out].map((playerId, index) => {
            const player = gameState.getPlayerState(playerId)
            const price = session.priceOf(playerId)
            const waitresses = session.waitressesOf(playerId)
            return {
                playerId,
                place: index + 1,
                chain: session.chain(playerId),
                cash: player.cash,
                price: priceText(price),
                open: price.low !== price.high,
                waitresses: waitresses.high > 0 ? spanText(waitresses) : undefined,
                nearer: stepsNearer(player),
                active: gameState.activePlayerIds.includes(playerId),
                mine: playerId === session.myPlayerId,
                bankrupt: gameState.bankrupt.includes(playerId)
            }
        })
    })
    const breaksToEnd = $derived(session.rules.reserve ? 2 : 1)
    const settle = $derived(seatSettle(session.restoredSilently))
</script>

<div class="strip">
    {#snippet bank()}
        <span class="fc-label">Bank</span>
        <span class="amount fc-caps">{money(gameState.bank)}</span>
        <span class="breaks" aria-label="{gameState.bankBreaks} of {breaksToEnd} breaks">
            {#each { length: breaksToEnd }, index (index)}
                <span class="break" class:broken={index < gameState.bankBreaks}></span>
            {/each}
        </span>
    {/snippet}
    {#if session.rules.reserve}
        <button
            type="button"
            class="bank"
            title="The bank: the game ends when it breaks the second time. Choose it to see the reserve."
            onclick={() => (session.reserveShown = true)}
        >
            {@render bank()}
        </button>
    {:else}
        <span class="bank" title="The bank: the game ends when it breaks">{@render bank()}</span>
    {/if}
    <span class="seats">
        {#each seats as seat (seat.playerId)}
            <button
                type="button"
                class="seat"
                class:active={seat.active}
                class:out={seat.bankrupt}
                aria-label="{session.nameOf(seat.playerId)}, {seat.chain.name}: {money(
                    seat.cash
                )}, {seat.open ? 'could sell at' : 'sells at'} {seat.price}{seat.nearer > 0
                    ? `, counted ${seat.nearer} nearer`
                    : ''}{seat.waitresses ? `, waitresses ${seat.waitresses}` : ''}"
                class:shown={session.openCompany === seat.playerId}
                aria-expanded={session.openCompany === seat.playerId}
                onclick={() => session.toggleCompany(seat.playerId)}
                animate:flip={settle}
            >
                <img class="logo" src={seat.chain.art.logo} alt="" draggable="false" />
                <span class="who">{seat.mine ? 'You' : session.nameOf(seat.playerId)}</span>
                <span class="cash fc-caps">{seat.bankrupt ? 'Out' : money(seat.cash)}</span>
                <span class="chips">
                    <span
                        class="price fc-caps"
                        title={seat.open
                            ? 'The prices it could charge, depending on who goes to work'
                            : 'Price of each item'}>{seat.price}</span
                    >
                    <SaleBadges nearer={seat.nearer} waitresses={seat.waitresses} />
                </span>
            </button>
        {/each}
    </span>
</div>

<style>
    .strip {
        display: flex;
        align-items: center;
        gap: 6px 12px;
        padding: 6px 10px;
        background: var(--fc-counter-high);
        border-bottom: 2px solid var(--fc-ink);
    }
    .bank {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        flex-shrink: 0;
        padding: 0;
        border: 0;
        background: none;
        line-height: 1;
    }
    button.bank {
        cursor: pointer;
    }
    .bank .fc-label {
        color: var(--fc-mint);
        font-size: 11px;
    }
    .amount {
        font-size: 21px;
        color: var(--fc-paper);
    }
    .breaks {
        display: flex;
        gap: 3px;
        margin-top: 2px;
    }
    .break {
        width: 14px;
        height: 5px;
        border: 1.2px solid var(--fc-mint);
        border-radius: 2px;
    }
    .break.broken {
        background: var(--fc-red);
        border-color: var(--fc-red);
    }
    .seats {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        gap: 6px;
        min-width: 0;
    }
    .seat {
        display: grid;
        grid-template: 'logo who who' auto 'logo cash chips' auto / auto auto 1fr;
        align-items: center;
        gap: 2px 5px;
        min-width: 0;
        padding: 2px 5px 2px 0;
        border: 2px solid var(--fc-ink);
        border-radius: calc(var(--logo) / 2) 8px 8px calc(var(--logo) / 2);
        background: var(--fc-paper);
        color: var(--fc-ink);
        line-height: 1;
        cursor: pointer;
        /* The pill's whole height, and how far the logo of the chain to act stands out of it. */
        --logo: 43px;
        --grown: 0px;
        /* Room beside the logo beyond the pill's gap, which a grown logo takes up. */
        --clear: 2px;
    }
    .seat.active {
        background: var(--fc-mustard);
        --grown: 3px;
    }
    .seat.out {
        opacity: 0.55;
    }
    .seat.shown {
        outline: 2.5px solid var(--fc-paper);
        outline-offset: 0;
    }
    /* The logo is the pill's rounded end, its ring on the pill's own border. A grown logo stands
       out of the pill on every side and takes no more room in it, so the rest of the pill is
       the same for every chain. */
    .logo {
        grid-area: logo;
        box-sizing: border-box;
        width: calc(var(--logo) + 2 * var(--grown));
        height: calc(var(--logo) + 2 * var(--grown));
        /* Wider than the column it is laid out in, which the site's image reset would not allow. */
        max-width: none;
        margin: calc(-4px - var(--grown)) calc(var(--clear) - var(--grown))
            calc(-4px - var(--grown)) calc(-2px - var(--grown));
        border: 2px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .who {
        grid-area: who;
        max-width: 150px;
        overflow: hidden;
        font-size: 11.5px;
        font-weight: 600;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .cash {
        grid-area: cash;
        font-size: 17px;
        text-align: left;
    }
    .chips {
        grid-area: chips;
        display: flex;
        gap: 5px;
        --mark-height: 20px;
        --mark-font: 13px;
    }
    .price {
        display: flex;
        align-items: center;
        box-sizing: border-box;
        height: var(--mark-height);
        padding: 0 5px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 5px;
        background: var(--fc-ink);
        color: var(--fc-paper);
        font-size: var(--mark-font);
        white-space: nowrap;
    }
    @media (max-width: 639px) {
        .strip {
            padding: 5px 6px;
            gap: 6px;
        }
        .seats {
            gap: 4px;
        }
        .seat {
            gap: 2px 4px;
            padding-right: 4px;
            --logo: 39px;
            --clear: 1px;
        }
        .cash {
            font-size: 15px;
        }
        .who {
            max-width: 96px;
            font-size: 10.5px;
        }
        .chips {
            gap: 4px;
            --mark-height: 18px;
            --mark-font: 11.5px;
        }
        .price {
            padding: 0 4px;
        }
        .amount {
            font-size: 18px;
        }
    }
</style>
