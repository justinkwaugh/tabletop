<script lang="ts">
    import { GOODS, MARKET_RATE, type Good } from '@tabletop/antiquity'
    import type { Dealing } from '$lib/model/stagedSelection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_NAMES } from '$lib/words/goodWords.js'
    import DealTabs from './DealTabs.svelte'
    import GoodToken from './GoodToken.svelte'
    import TradeSlip from './TradeSlip.svelte'

    const session = getGameSession()
    const { market } = session

    const theirs = $derived(
        market.partners.find(({ player }) => player.playerId === market.partner)?.player.estate
            .goods
    )
    const wanted = $derived(
        market.withBank || market.partner === undefined
            ? 'What you can get'
            : `${session.getPlayerName(market.partner)}’s goods, as last seen`
    )

    function theirsLeft(good: Good): number | undefined {
        if (!theirs) return undefined
        return Math.max(0, theirs[good] - market.dealing.take.filter((one) => one === good).length)
    }
</script>

{#snippet written(side: keyof Dealing, blanks: number)}
    {@const goods = market.dealing[side]}
    {#each goods as good, index (index)}
        <button
            type="button"
            aria-label="Put back {GOOD_NAMES[good]}"
            onclick={() => market.remove(side, index)}><GoodToken {good} size={30} /></button
        >
    {/each}
    {#if market.withBank}
        {#each { length: blanks - goods.length }, index (index)}<span class="blank"></span>{/each}
    {:else if goods.length === 0}nothing{/if}
{/snippet}

{#snippet pool(title: string, left: (good: Good) => number | undefined, side: keyof Dealing)}
    <section>
        <h4>{title}</h4>
        <div class="goods">
            {#each GOODS as good (good)}
                {@const count = left(good)}
                {@const open = market.canChoose(side, good)}
                <button
                    type="button"
                    disabled={!open}
                    aria-label={GOOD_NAMES[good]}
                    onclick={() => market[side](good)}
                    ><GoodToken {good} size={30} faint={!open} /><b class:none={count === 0}
                        >{open ? count : count || ''}</b
                    ></button
                >
            {/each}
        </div>
    </section>
{/snippet}

<div class="deal">
    <DealTabs />
    <div class="slip" class:open={!market.withBank}>
        <TradeSlip>
            {#snippet give()}{@render written('give', MARKET_RATE)}{/snippet}
            {#snippet get()}{@render written('take', 1)}{/snippet}
        </TradeSlip>
    </div>
    {@render pool('Your goods', (good) => market.givable(good), 'give')}
    {@render pool(wanted, theirsLeft, 'take')}
</div>

<style>
    .deal {
        color: var(--aq-list-text);
    }

    .slip {
        margin: 9px 0 10px;
    }

    /* Room for ten goods a side, so the goods to choose from stay where they are. */
    .open :global(.goods) {
        align-content: flex-start;
        align-items: flex-start;
        min-height: 66px;
    }

    .blank {
        width: 30px;
        height: 30px;
        border: 1.5px dashed var(--aq-ink-off);
        border-radius: 4px;
    }

    h4 {
        margin: 0 4px 4px;
        overflow: hidden;
        font-size: 14.5px;
        font-weight: 500;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--aq-list-quiet);
    }

    section + section {
        margin-top: 12px;
    }

    section .goods {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 4px;
    }

    section button {
        display: flex;
        align-items: center;
        gap: 5px;
        min-height: 38px;
        padding-left: 4px;
        font-size: 16px;
    }

    section b.none {
        font-weight: 400;
        color: var(--aq-list-quiet);
    }

    section button:disabled b {
        color: var(--aq-ink-off);
    }

    @container game (width < 780px) {
        section + section {
            margin-top: 5px;
        }

        section .goods {
            grid-template-columns: repeat(10, 1fr);
            gap: 0;
        }

        section button {
            flex-direction: column;
            gap: 1px;
            min-height: 48px;
            padding: 0;
        }

        section b {
            min-height: 16px;
            line-height: 1;
        }
    }

    /* Beside its panel, on a phone on its side. */
    @container stage (width < 340px) {
        .open :global(.goods) {
            min-height: 32px;
        }

        section .goods {
            grid-template-columns: repeat(5, 1fr);
        }

        section button {
            flex-direction: row;
            justify-content: center;
            min-height: 36px;
        }
    }

    @container stage (height < 260px) {
        .open :global(.goods) {
            min-height: 32px;
        }
    }

    @container stage (width < 220px) {
        section .goods {
            grid-template-columns: repeat(4, 1fr);
        }
    }

    /* A low window: one row of goods a side keeps the slip in sight. */
    @container offers (height < 205px) {
        .slip {
            margin: 4px 0 5px;
        }

        .open :global(.goods) {
            align-content: center;
            align-items: center;
            min-height: 32px;
        }

        h4 {
            margin-bottom: 1px;
        }

        section + section {
            margin-top: 2px;
        }

        section .goods {
            grid-template-columns: repeat(10, 1fr);
            gap: 0;
        }

        section button {
            flex-direction: column;
            gap: 0;
            min-height: 46px;
            padding: 0;
            font-size: 14.5px;
            line-height: 1.1;
        }
    }
</style>
