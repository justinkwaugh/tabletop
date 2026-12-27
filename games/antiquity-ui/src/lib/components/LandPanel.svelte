<script lang="ts">
    import { BuildingType, ProducerKind } from '@tabletop/antiquity'
    import { canExchange } from '$lib/model/payment.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_NAMES, counted, producerName } from '$lib/words/goodWords.js'
    import { doneWords, landPrompt, ventureProblem } from '$lib/words/prompts.js'
    import CostTag from './CostTag.svelte'
    import GoodToken from './GoodToken.svelte'
    import Man from './Man.svelte'
    import PanelFrame from './PanelFrame.svelte'
    import Payment from './Payment.svelte'

    const session = getGameSession()
    const { land } = session

    const tool = $derived(session.tool)
    const color = $derived(session.colorOf(session.me?.playerId))
    const round = $derived(session.gameState.round())

    const stock = $derived(land.site?.stock.length)
    // The harvest of this round takes the first good, and the man is home the round after the last.
    const homeIn = $derived(stock === undefined ? undefined : round + stock)

    const forced = $derived(session.me?.estate.works(BuildingType.ForcedLabour) ?? false)
</script>

{#snippet carts()}
    {#each { length: land.carts } as _unused, index (index)}<Man fill={color} size={21} />{/each}
{/snippet}

{#snippet head()}
    <div class="head">
        <div class="carts">
            {@render carts()}<span>{counted(land.carts, 'cart')} still to send</span>
        </div>
        <div class="detail">
            {#if tool?.kind === 'producer' && stock !== undefined && homeIn !== undefined}
                {#if forced}
                    <b>{counted(stock, 'hex', 'hexes')} of {GOOD_NAMES[tool.good].toLowerCase()}.</b
                    >
                    Forced labour takes three at every harvest.
                {:else}
                    <b>{GOOD_NAMES[tool.good]} for {counted(stock, 'round')}.</b> Your man is home
                    for round {homeIn}.
                {/if}
            {:else if tool?.kind === 'producer'}
                The number on a hex is the goods it would give.
            {:else if tool?.kind === 'inn'}
                Your zone of control grows by two hexes around it.
            {:else if tool?.kind === 'city'}
                Room for 6 by 6 squares, on free land that touches no other city.{#if !session.introductory}
                    Every city pollutes 3 hexes a round.{/if}
            {:else if tool?.kind === 'clean'}
                The hex and all those around it are cleaned.
            {:else if land.done}
                {doneWords(session)}
            {:else}
                Goods are the most each can give now.
            {/if}
        </div>
        {#if tool}
            <div class="row">
                {#if tool.kind !== 'clean'}
                    <Payment
                        payment={land.payment}
                        exchangeable={(index) =>
                            tool.kind !== 'producer' &&
                            session.me !== undefined &&
                            land.payment !== undefined &&
                            canExchange(land.cost, session.me.estate.goods, land.payment, index)}
                        onexchange={(index) => land.exchange(index)}
                    />
                {/if}
            </div>
        {/if}
    </div>
{/snippet}

{#snippet primary()}
    <button
        type="button"
        class="aq-button wide"
        class:go={land.done}
        disabled={land.canCommit || session.busy}
        onclick={() => land.endTurn()}
        >{land.carts > 0 ? `End turn, ${counted(land.carts, 'cart')} not sent` : 'End turn'}</button
    >
{/snippet}

<PanelFrame title={landPrompt(session)} {head} foot={primary} sideways steady>
    <div class="ventures">
        <div class="heads"><span class="cost">Cost</span><span class="best">Goods</span></div>
        {#if land.canClean}
            <button
                type="button"
                class="venture"
                class:held={tool?.kind === 'clean'}
                aria-pressed={tool?.kind === 'clean'}
                onclick={() => land.pickUp({ kind: 'clean' })}
            >
                <svg class="icon" viewBox="-28 -28 56 56" aria-hidden="true"
                    ><path class="hex" d="M-24 0-12 -21H12L24 0 12 21H-12Z"></path></svg
                >
                <b class="name">Clean land</b>
                <span class="cost">Alchemy</span>
                <span class="best"></span>
            </button>
        {/if}
        {#each land.ventures as venture (`${venture.tool.kind}-${venture.tool.kind === 'producer' ? venture.tool.good : ''}`)}
            {@const reason = ventureProblem(session, venture)}
            <button
                type="button"
                class="venture"
                class:held={venture === land.venture}
                class:off={reason !== undefined}
                aria-pressed={venture === land.venture}
                disabled={land.carts === 0}
                onclick={() => land.pickUp(venture.tool)}
            >
                {#if venture.tool.kind === 'producer'}
                    <GoodToken good={venture.tool.good} size={29} />
                    <b class="name">{producerName(venture.tool.good)}</b>
                {:else if venture.tool.kind === 'inn'}
                    <svg class="icon" viewBox="-28 -31 56 58" aria-hidden="true"
                        ><path fill={color} d="M-23 24V-4L0 -28 23 -4V24Z"></path><path
                            class="door"
                            d="M-7 22V5H7V22Z"
                        ></path></svg
                    >
                    <b class="name">Inn</b>
                {:else}
                    <svg class="icon" viewBox="-28 -28 56 56" aria-hidden="true"
                        ><path fill={color} d="M-24 -20H-12V-12H-6V-20H6V-12H12V-20H24V22H-24Z"
                        ></path><path class="door" d="M-7 21V4H7V21Z"></path></svg
                    >
                    <b class="name">City</b>
                {/if}
                <span class="cost">
                    {#if reason}<span class="reason">{reason}</span>
                    {:else if venture.tool.kind === 'producer' && venture.tool.producer === ProducerKind.Farm}
                        {#if land.freeSeed}no seed needed{:else}<GoodToken
                                good={venture.tool.good}
                                size={18}
                            />{/if}
                    {:else}<CostTag cost={venture.cost} />{/if}
                </span>
                <span class="best">{reason ? '' : (venture.best ?? '')}</span>
            </button>
        {/each}
    </div>
</PanelFrame>

<style>
    .head {
        display: flex;
        flex-direction: column;
        flex: 1;
        font-size: 15.5px;
        line-height: 1.3;
    }

    .carts {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 24px;
        margin-top: 3px;
    }

    .carts span {
        margin-left: 4px;
    }

    .detail {
        min-height: 41px;
        margin-top: 4px;
    }

    .row {
        display: flex;
        flex: 1;
        align-items: flex-end;
        justify-content: space-between;
        gap: 8px;
    }

    .ventures {
        display: flex;
        flex-direction: column;
    }

    .venture {
        display: grid;
        grid-template-columns: 32px 1fr auto 34px;
        align-items: center;
        gap: 12px;
        min-height: 36px;
        padding: 1px 5px;
        border-bottom: 1px solid var(--aq-rule);
        text-align: left;
        line-height: 1.2;
    }

    .heads {
        display: grid;
        grid-template-columns: 1fr 40px;
        gap: 6px;
        padding: 0 5px 4px;
        border-bottom: 1px solid var(--aq-rule);
    }

    .heads span {
        font-family: var(--aq-body);
        font-size: 14.5px;
        font-weight: 500;
        line-height: 1.2;
        color: var(--aq-ink-quiet);
    }

    .held {
        background: var(--aq-paper-bright);
        outline: 2px solid var(--aq-ink);
        outline-offset: -1px;
    }

    .name {
        font-family: var(--aq-display);
        font-size: 18px;
        font-weight: 600;
        font-variation-settings: 'opsz' 9;
        line-height: 1.15;
    }

    .cost {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        font-size: 14.5px;
        color: var(--aq-ink-quiet);
    }

    .reason {
        color: var(--aq-rubric);
    }

    .best {
        font-family: var(--aq-display);
        font-size: 23px;
        font-weight: 600;
        font-variation-settings: 'opsz' 9;
        line-height: 1;
        text-align: right;
    }

    .off :global(.good),
    .off .icon {
        opacity: 0.4;
    }

    .off .name {
        color: var(--aq-ink-off);
    }

    .icon {
        width: 29px;
        height: 29px;
        stroke: var(--aq-ink);
        stroke-width: 4;
        stroke-linejoin: round;
    }

    .door {
        fill: var(--aq-ink);
        stroke: none;
    }

    .hex {
        fill: #c3c878;
    }

    @media (hover: hover) {
        .venture:not(.held):not(:disabled):hover {
            background: var(--aq-paper-hover);
        }
    }

    @container offers (height < 205px) {
        .ventures {
            flex-direction: row;
        }

        .heads {
            display: none;
        }

        .venture {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            gap: 3px;
            width: 92px;
            padding: 6px 3px;
            border: 0;
            text-align: center;
        }

        .name {
            font-size: 14.5px;
            line-height: 1.1;
        }

        .cost {
            min-height: 20px;
            justify-content: center;
            font-size: 13px;
            line-height: 1.1;
        }

        .best {
            font-size: 20px;
        }
    }
</style>
