<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { WAITRESS_FACE_ART } from '$lib/utils/art.js'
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
                active: gameState.activePlayerIds.includes(playerId),
                mine: playerId === session.myPlayerId,
                bankrupt: gameState.bankrupt.includes(playerId)
            }
        })
    })
    const breaksToEnd = $derived(session.rules.reserve ? 2 : 1)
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
                )}, {seat.open ? 'could sell at' : 'sells at'} {seat.price}{seat.waitresses
                    ? `, waitresses ${seat.waitresses}`
                    : ''}"
                class:shown={session.openCompany === seat.playerId}
                aria-expanded={session.openCompany === seat.playerId}
                onclick={() => session.toggleCompany(seat.playerId)}
            >
                <img class="logo" src={seat.chain.art.logo} alt="" draggable="false" />
                <span class="who">{seat.mine ? 'You' : session.nameOf(seat.playerId)}</span>
                <span class="cash fc-caps">{seat.bankrupt ? 'Out' : money(seat.cash)}</span>
                <span
                    class="price fc-caps"
                    title={seat.open
                        ? 'The prices it could charge, by who goes to work'
                        : 'Price of each item'}>{seat.price}</span
                >
                {#if seat.waitresses}
                    <span
                        class="waitresses fc-caps"
                        title="Waitresses at work: the most win a sale tied on price and distance"
                    >
                        <img class="face" src={WAITRESS_FACE_ART} alt="" draggable="false" />
                        {seat.waitresses}
                    </span>
                {/if}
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
        grid-template: 'logo who who who' auto 'logo cash price waitresses' auto / auto auto auto 1fr;
        align-items: center;
        gap: 2px 5px;
        min-width: 0;
        padding: 2px 5px 2px 2px;
        border: 2px solid var(--fc-ink);
        border-radius: 20px 8px 8px 20px;
        background: var(--fc-paper);
        color: var(--fc-ink);
        line-height: 1;
        cursor: pointer;
    }
    .seat.active {
        background: var(--fc-mustard);
    }
    .seat.out {
        opacity: 0.55;
    }
    .seat.shown {
        outline: 2.5px solid var(--fc-paper);
        outline-offset: 0;
    }
    .logo {
        grid-area: logo;
        width: 32px;
        height: 32px;
        border: 1.5px solid var(--fc-ink);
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
    .price,
    .waitresses {
        display: flex;
        align-items: center;
        box-sizing: border-box;
        height: 20px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 5px;
        font-size: 13px;
        white-space: nowrap;
    }
    .price {
        grid-area: price;
        padding: 0 5px;
        background: var(--fc-ink);
        color: var(--fc-paper);
    }
    .waitresses {
        grid-area: waitresses;
        justify-self: start;
        gap: 3px;
        padding: 0 5px 0 1px;
        background: #b9a3d0;
    }
    .face {
        width: 15px;
        height: 15px;
        border-radius: 3px;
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
            border-radius: 18px 7px 7px 18px;
        }
        .logo {
            width: 28px;
            height: 28px;
        }
        .cash {
            font-size: 15px;
        }
        .who {
            max-width: 96px;
            font-size: 10.5px;
        }
        .price,
        .waitresses {
            height: 18px;
            font-size: 11.5px;
        }
        .price {
            padding: 0 4px;
        }
        .face {
            width: 13px;
            height: 13px;
        }
        .amount {
            font-size: 18px;
        }
    }
</style>
