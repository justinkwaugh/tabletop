<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { houseName } from '@tabletop/food-chain-magnate'
    import { houseTag } from '$lib/utils/deliveryTags.js'
    import { dinnerSummary } from '$lib/utils/dinnerSummary.js'
    import { list } from '$lib/utils/describe.js'
    import { reserveNews } from '$lib/utils/reserve.js'
    import { money } from '$lib/utils/staff.js'

    const session = getGameSession()
    const news = $derived(session.dinnerNews)
    const summary = $derived(news ? dinnerSummary(news.report, session.myPlayerId) : undefined)
    const mine = $derived(summary?.chains.find((chain) => chain.playerId === session.myPlayerId))
    const headline = $derived.by(() => {
        if (!mine) return ''
        if (mine.total < 0) return `You lost ${money(-mine.total)}.`
        return `You earned ${money(mine.total)}.`
    })
    const reserve = $derived(news?.report.reserveOpened)
    const shown = $derived(session.delivery?.house)
</script>

{#snippet house(number: number)}
    <button
        type="button"
        class="house fc-caps"
        class:on={shown === number}
        class:wide={houseTag(number).length > 2}
        aria-pressed={shown === number}
        aria-label="{houseName(number)}: see the delivery on the map"
        onclick={() => session.showDelivery(number)}>{houseTag(number)}</button
    >
{/snippet}

{#if news && summary}
    <div class="fc-panel" data-testid="fcm-dinner-summary">
        <p class="fc-prompt"><span class="fc-label">Dinnertime</span> {headline}</p>
        <ul class="chains" aria-label="What each chain earned at dinnertime">
            {#each summary.chains as chain (chain.playerId)}
                {@const look = session.chain(chain.playerId)}
                <li class:own={chain.playerId === session.myPlayerId}>
                    <img class="logo" src={look.art.logo} alt="" draggable="false" />
                    <span class="who">
                        {chain.playerId === session.myPlayerId
                            ? 'You'
                            : session.nameOf(chain.playerId)}
                    </span>
                    <span class="houses">
                        {#each chain.houses as number (number)}
                            {@render house(number)}
                        {:else}
                            <span class="fc-soft">No house</span>
                        {/each}
                    </span>
                    {#if chain.parts.some((part) => part.label !== 'sales')}
                        <span class="parts fc-soft"
                            >{chain.parts
                                .map((part) => `${money(part.amount)} ${part.label}`)
                                .join(' + ')}</span
                        >
                    {/if}
                    <b class="total fc-caps">{chain.total > 0 ? '+' : ''}{money(chain.total)}</b>
                </li>
            {/each}
        </ul>
        {#if summary.unserved.length > 0}
            <p class="line">
                <span class="fc-label">Not served</span>
                <span class="houses">
                    {#each summary.unserved as number (number)}
                        {@render house(number)}
                    {/each}
                </span>
            </p>
        {/if}
        {#if reserve}
            <p class="line fc-warn">
                The bank broke. The reserve adds {reserveNews(reserve)}.
            </p>
        {/if}
        {#if news.report.bankrupt.length > 0}
            <p class="line fc-warn">
                {list(news.report.bankrupt.map((playerId) => session.nameOf(playerId)))} could not pay
                for what they sold below cost.
            </p>
        {/if}
        <div class="fc-row foot">
            <button type="button" class="fc-button" onclick={() => session.acknowledgeDinner()}
                >Continue</button
            >
            <button
                type="button"
                class="fc-button quiet"
                onclick={() => (session.shownDinner = news.id)}>See the bills</button
            >
            <span class="fc-soft after">
                Choose a house to see its delivery on the map. This summary stays beside the map as
                “Last dinnertime” until the next dinner, and in the history.
            </span>
        </div>
    </div>
{/if}

<style>
    .fc-prompt {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 10px;
        font-size: 17px;
    }
    .chains {
        display: grid;
        grid-template-columns: auto auto auto 1fr auto;
        align-items: center;
        gap: 6px 10px;
        max-width: 620px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    .chains li {
        display: grid;
        grid-column: 1 / -1;
        grid-template-columns: subgrid;
        align-items: center;
    }
    .logo {
        width: 26px;
        height: 26px;
        border: 1.2px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .who {
        font-weight: 600;
    }
    .houses {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        font-size: 14px;
    }
    .house {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: var(--fc-ink);
        color: #f7edd6;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
    }
    .house.wide {
        width: auto;
        padding: 0 8px;
        border-radius: 14px;
        font-size: 12px;
    }
    .house.on {
        background: var(--fc-mustard);
        color: var(--fc-ink);
        box-shadow: 0 0 0 2px var(--fc-ink);
    }
    .parts {
        font-size: 13px;
    }
    .total {
        grid-column: 5;
        font-size: 19px;
        text-align: right;
    }
    .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 10px;
        margin: 0;
    }
    .foot {
        padding-top: 9px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .foot .quiet {
        min-height: 34px;
        font-size: 14.5px;
    }
    .after {
        flex: 1 1 260px;
        font-size: 13.5px;
    }
    @media (max-width: 639px) {
        .chains {
            grid-template-columns: auto auto 1fr auto;
        }
        .parts {
            grid-column: 2 / 4;
            grid-row: 2;
        }
        .total {
            grid-column: 4;
        }
    }
</style>
