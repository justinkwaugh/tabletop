<script lang="ts">
    import { GOODS, countGoods, type Good } from '@tabletop/antiquity'
    import { getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import type { Venture } from '$lib/model/landDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { producerName } from '$lib/words/goodWords.js'
    import { ventureProblem } from '$lib/words/prompts.js'
    import GoodToken from '../GoodToken.svelte'

    const session = getGameSession()
    const flights = getGoodsFlights()
    const { land } = session

    const tool = $derived(session.tool)
    const color = $derived(session.colorOf(session.me?.playerId))
    const goods = $derived(session.me?.cities.goods)
    const paying = $derived(countGoods(land.payment ?? []))

    const byGood = $derived(
        new Map(
            land.ventures.flatMap((venture): [Good, Venture][] =>
                venture.tool.kind === 'producer' ? [[venture.tool.good, venture]] : []
            )
        )
    )
    const others = $derived(land.ventures.filter((venture) => venture.tool.kind !== 'producer'))
    const spent = $derived(land.carts === 0)
</script>

<div class="cells" class:cleaning={land.canClean} class:spent>
    {#each GOODS as good (good)}
        {@const venture = byGood.get(good)}
        {@const held = goods?.[good] ?? 0}
        {#if venture}
            {@const open = ventureProblem(session, venture) === undefined}
            {@const chosen = tool?.kind === 'producer' && tool.good === good}
            <button
                type="button"
                class:open
                class:chosen
                aria-pressed={chosen}
                aria-label="{producerName(good)}: you have {held}{open
                    ? `, it would bring ${venture.best}`
                    : ''}"
                disabled={spent}
                onclick={() => land.pickUp(venture.tool)}
                {@attach flights.slot(good)}
            >
                <GoodToken {good} size={27} faint={held === 0 && (!open || spent)} />
                <span class="counts">
                    {#if held > 0}<b class:paid={paying[good] > 0}>{held - paying[good]}</b>{/if}
                    {#if open && !spent}<span class="more">+{venture.best}</span>{/if}
                </span>
            </button>
        {/if}
    {/each}
    {#each others as venture (venture.tool.kind)}
        {@const open = ventureProblem(session, venture) === undefined}
        {@const chosen = tool?.kind === venture.tool.kind}
        <button
            type="button"
            class="thing {venture.tool.kind}"
            class:open
            class:chosen
            aria-pressed={chosen}
            disabled={spent}
            onclick={() => land.pickUp(venture.tool)}
        >
            <svg viewBox="-28 -31 56 58" aria-hidden="true">
                {#if venture.tool.kind === 'inn'}
                    <path fill={color} d="M-23 24V-4L0 -28 23 -4V24Z"></path>
                    <path class="door" d="M-7 22V5H7V22Z"></path>
                {:else}
                    <path fill={color} d="M-24 -20H-12V-12H-6V-20H6V-12H12V-20H24V22H-24Z"></path>
                    <path class="door" d="M-7 21V4H7V21Z"></path>
                {/if}
            </svg>
            <span>{venture.tool.kind === 'inn' ? 'Inn' : 'City'}</span>
        </button>
    {/each}
    {#if land.canClean}
        <button
            type="button"
            class="thing clean open"
            class:chosen={tool?.kind === 'clean'}
            aria-pressed={tool?.kind === 'clean'}
            onclick={() => land.pickUp({ kind: 'clean' })}
        >
            <svg viewBox="-28 -28 56 56" aria-hidden="true"
                ><path fill="#c3c878" d="M-24 0-12 -21H12L24 0 12 21H-12Z"></path></svg
            >
            <span>Clean</span>
        </button>
    {/if}
</div>

<style>
    .cells {
        display: grid;
        flex: none;
        grid-template-columns: repeat(6, 1fr);
        gap: 3px;
        padding: 4px 5px;
        border-block: 1px solid #17120d;
        background: var(--aq-paper);
    }

    .cleaning {
        grid-template-columns: repeat(7, 1fr);
    }

    button {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        min-width: 0;
        height: 41px;
        border: 2px solid transparent;
        border-radius: 3px;
        color: var(--aq-ink);
    }

    .open:not(:disabled) {
        border: 1px solid var(--aq-rule);
        background: var(--aq-paper-bright);
    }

    .chosen.chosen:not(:disabled) {
        border: 2px solid var(--aq-ink);
        background: var(--aq-paper-bright);
    }

    .counts {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        min-width: 17px;
        line-height: 1.05;
        font-variant-numeric: tabular-nums lining-nums;
    }

    b {
        font-size: 17px;
    }

    .paid {
        color: var(--aq-rubric);
    }

    .more {
        font-size: 14.5px;
        font-weight: 700;
        color: var(--aq-go);
    }

    .thing {
        flex-direction: column;
        gap: 0;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.05;
    }

    .thing svg {
        width: 22px;
        height: 22px;
        stroke: var(--aq-ink);
        stroke-width: 4;
        stroke-linejoin: round;
    }

    .thing:not(.open) {
        color: var(--aq-ink-off);
    }

    .thing:not(.open) svg {
        opacity: 0.4;
    }

    .door {
        fill: var(--aq-ink);
        stroke: none;
    }

    .inn {
        grid-area: 1 / 6;
    }

    .city {
        grid-area: 2 / 6;
    }

    .clean {
        grid-area: 1 / 7 / span 2;
        height: 100%;
    }

    /* Beside the board, on a phone on its side. */
    @container dock (width < 300px) {
        .cells {
            grid-template-columns: repeat(4, 1fr);
        }

        .cleaning {
            grid-template-columns: repeat(5, 1fr);
        }

        button,
        .thing {
            grid-area: auto;
            height: 34px;
        }
    }

    @container dock (width < 190px) {
        .cells,
        .cleaning {
            grid-template-columns: repeat(3, 1fr);
        }
    }
</style>
