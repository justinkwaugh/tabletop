<script lang="ts">
    import { StartingGoodsChosen, titled, type Good } from '@tabletop/feudum'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import { seatOf } from '$lib/model/actionPanel.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import type { StartingGoodsPanel } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SteadyPress } from '$lib/utils/steadyPress.js'
    import { BarrelPath } from '$lib/utils/trackShape.js'
    import { SackPath } from '$lib/utils/pieceShapes.js'
    import GoodsPips from './GoodsPips.svelte'

    let { panel, hold }: { panel: StartingGoodsPanel; hold?: PhoneHold } = $props()

    const gameSession = getGameSession()
    const { leavingAnimator } = gameSession
    const steadyPress = new SteadyPress()

    const Order = ['food', 'wood', 'iron', 'saltpeter', 'sulfur'] as const satisfies readonly Good[]
    const Places = [
        { to: 'supply', label: 'Keep the sulfur', word: 'Supply' },
        { to: 'barrel', label: 'Put the sulfur into the barrel', word: 'Barrel' }
    ] as const
    const Sizes = {
        desk: { good: 76, sulfur: 42, place: 44, taken: 26 },
        phone: { good: 40, sulfur: 28, place: 28, taken: 20 }
    } as const

    let paint = $derived(gameSession.paintOf(seatOf(gameSession)))
    let shown = $derived(
        Order.flatMap((name) =>
            panel.goods.filter(({ good, refusal }) => good === name && !refusal)
        )
    )
    let picked = $derived(shown.filter(({ picked }) => picked).map(({ good }) => good))
    let sizes = $derived(hold ? Sizes.phone : Sizes.desk)
    let sideways = $derived(hold === 'sideways')
    let asks = $derived(panel.sulfurTo !== undefined)
</script>

{#snippet barrel(size: number)}
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <path d={BarrelPath} fill={paint.fill} stroke={paint.edge} stroke-width="1.6"></path>
    </svg>
{/snippet}

<!-- R-1.4.8 -->
{#snippet places()}
    <div
        class="sulfur"
        class:waiting={!asks}
        role="group"
        aria-label="Where the sulfur goes"
        data-sulfur-to
    >
        {#if !sideways}
            <GoodToken good="sulfur" size={sizes.sulfur} />
        {/if}
        {#each Places as { to, label, word } (to)}
            <button
                type="button"
                class="place"
                class:on={panel.sulfurTo === to}
                aria-pressed={panel.sulfurTo === to}
                aria-label={label}
                disabled={!asks}
                data-sulfur-place={to}
                onclick={() => gameSession.chooseSulfurDestination(to)}
            >
                {#if to === 'supply'}
                    <svg
                        viewBox="0 0 24 24"
                        width={sizes.place}
                        height={sizes.place}
                        aria-hidden="true"
                    >
                        <path
                            d={SackPath}
                            fill="var(--feudum-wood-piece)"
                            stroke="var(--feudum-wood-dark)"
                            stroke-width="1.2"
                        ></path>
                    </svg>
                {:else}
                    <span class="barrel" data-card-barrel>{@render barrel(sizes.place)}</span>
                {/if}
                <span class="word">{word}</span>
            </button>
        {/each}
    </div>
{/snippet}

{#snippet take()}
    <button
        type="button"
        class="take"
        aria-label={panel.primary?.label ?? 'Take'}
        disabled={!panel.primary?.enabled}
        data-goods-take
        onclick={() => gameSession.sendStartingGoods()}
    >
        <span>Take</span>
        {#if panel.primary?.enabled}
            {#each picked as good (good)}
                <span class="taken" data-taken={good}>
                    <GoodToken {good} size={sizes.taken} />
                    {#if good === 'sulfur' && panel.sulfurTo === 'barrel'}
                        <span class="badge" data-barrel-badge>{@render barrel(14)}</span>
                    {/if}
                </span>
            {/each}
        {/if}
    </button>
{/snippet}

<!-- R-1.4.8 No supply counts: the haversack's stand where they limit a choice. -->
<div
    class="goods-card"
    class:phone={hold !== undefined}
    class:upright={hold === 'upright'}
    class:sideways
    class:asks
    role="group"
    aria-label="Starting goods"
    data-goods-card={hold ?? 'desk'}
    {@attach steadyPress.attach}
    {@attach leavingAnimator.goodsCard}
>
    <div class="top" data-goods-top>
        <div class="head">
            <h2 class="title">Starting goods</h2>
            <GoodsPips count={picked.length} of={StartingGoodsChosen} />
            {#if sideways}
                <div class="head-take">{@render take()}</div>
            {/if}
            <button
                type="button"
                class="fold"
                aria-label="Fold the starting goods"
                data-goods-fold
                onclick={() => gameSession.foldStartingGoods(true)}
            >
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                    <path d="M3 6 L8 11 L13 6" fill="none" stroke="currentColor" stroke-width="2"
                    ></path>
                </svg>
            </button>
        </div>
        <div class="goods">
            {#each shown as { good, picked: on, spent } (good)}
                <button
                    type="button"
                    class="good"
                    class:on
                    class:spent
                    aria-pressed={on}
                    aria-disabled={spent ? 'true' : undefined}
                    aria-label={titled(good)}
                    data-goods-choice={good}
                    data-picked={on ? '' : undefined}
                    data-spent={spent ? '' : undefined}
                    onclick={() => gameSession.pressStartingGood(good)}
                >
                    <GoodToken {good} size={sizes.good} />
                    <span class="name">{titled(good)}</span>
                    {#if on}
                        <span class="tick" aria-hidden="true" data-tick>
                            <svg viewBox="0 0 16 16" width={hold ? 12 : 14} height={hold ? 12 : 14}>
                                <path
                                    d="M3 8.5 L6.5 12 L13 4.5"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="2.4"
                                ></path>
                            </svg>
                        </span>
                    {/if}
                </button>
            {/each}
            {#if sideways}
                <span class="split" aria-hidden="true"></span>
                {@render places()}
            {/if}
        </div>
    </div>
    {#if !sideways}
        <div class="foot">
            <div class="room">
                {#if asks}
                    {@render places()}
                {/if}
            </div>
            <div class="send">{@render take()}</div>
        </div>
    {/if}
</div>

<style>
    .goods-card {
        position: absolute;
        top: 50%;
        left: 50%;
        z-index: 25;
        display: flex;
        width: 640px;
        max-width: calc(100% - 16px);
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 18px 28px 22px;
        border: 3px solid var(--feudum-parchment-edge);
        border-radius: 14px;
        background: var(--feudum-parchment);
        box-shadow:
            0 12px 40px color-mix(in srgb, var(--feudum-halo) 60%, transparent),
            inset 0 0 0 2px var(--feudum-parchment-shade);
        color: var(--feudum-ink);
        font-family: var(--feudum-font-text);
        transform: translate(-50%, -50%);
    }

    .goods-card.phone {
        top: auto;
        bottom: calc(6px + env(safe-area-inset-bottom));
        gap: 0;
        box-shadow: inset 0 0 0 2px var(--feudum-parchment-shade);
        transform: translateX(-50%);
    }

    .top,
    .foot {
        display: contents;
    }

    /* docs/phone-rendering.md: a transform alone, so the card itself is always as tall. */
    .goods-card.upright {
        width: calc(100% - 8px);
        max-width: none;
        padding: 0;
        border: 0;
        background: none;
        box-shadow: none;
        clip-path: inset(-20px);
    }

    .goods-card.upright:not(.asks) {
        clip-path: inset(47px -20px -20px);
        transition: clip-path 0s 0.18s;
    }

    .upright .top,
    .upright .foot {
        position: relative;
        display: flex;
        width: 100%;
        flex-direction: column;
        align-items: center;
    }

    .upright .foot,
    .upright .top::before {
        border: 3px solid var(--feudum-parchment-edge);
        border-radius: 14px;
        background: var(--feudum-parchment);
        box-shadow: inset 0 0 0 2px var(--feudum-parchment-shade);
    }

    .upright .top {
        z-index: 1;
        padding: 13px 11px 0;
        transform: translateY(47px);
        transition: transform 0.18s ease-out;
    }

    .upright .top::before {
        position: absolute;
        z-index: -1;
        inset: 0 0 -20px;
        clip-path: inset(0 0 20px);
        content: '';
    }

    .upright.asks .top {
        transform: none;
    }

    .upright .foot {
        margin-top: -20px;
        padding: 17px 8px 14px;
    }

    .goods-card.sideways {
        width: 452px;
        padding: 2px 8px 6px;
    }

    .head {
        position: relative;
        display: flex;
        width: 100%;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        gap: 12px;
    }

    .sideways .head {
        justify-content: flex-start;
        gap: 10px;
        padding-right: 48px;
    }

    .title {
        margin: 0;
        font-family: var(--feudum-font-title);
        font-size: 30px;
        font-weight: 400;
        line-height: 1.1;
        white-space: nowrap;
    }

    .phone .title {
        font-size: 21px;
    }

    .head-take {
        margin-left: auto;
    }

    .fold {
        position: absolute;
        top: -4px;
        right: -14px;
        display: flex;
        width: 44px;
        height: 44px;
        align-items: center;
        justify-content: center;
        border: 2px solid var(--feudum-parchment-edge);
        border-radius: 999px;
        background: var(--feudum-parchment);
    }

    .phone .fold {
        top: 0;
        right: -2px;
    }

    .fold:hover {
        background: var(--feudum-parchment-light);
    }

    .goods {
        display: flex;
        width: 100%;
        justify-content: center;
        gap: 18px;
        margin: 8px 0 4px;
    }

    .phone .goods {
        gap: 4px;
        margin: 0;
    }

    .sideways .goods {
        justify-content: space-between;
    }

    .good {
        position: relative;
        display: flex;
        width: 98px;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 6px 0;
        border-radius: 12px;
    }

    .phone .good {
        min-width: 44px;
        min-height: 44px;
        flex: 1 1 0;
        gap: 2px;
        padding: 4px 0 2px;
    }

    .sideways .good {
        flex: 0 1 54px;
    }

    .good.on {
        background: var(--feudum-parchment-picked);
        box-shadow: 0 0 0 3px var(--feudum-parchment-gold);
    }

    .tick {
        position: absolute;
        top: -8px;
        right: -7px;
        display: flex;
        width: 24px;
        height: 24px;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        background: var(--feudum-parchment-gold);
        color: var(--feudum-pick-core);
    }

    .phone .tick {
        top: -5px;
        right: -5px;
        width: 20px;
        height: 20px;
    }

    /* R-1.4.8 */
    .good.spent {
        opacity: 0.45;
        cursor: default;
    }

    .name {
        font-size: 19px;
        line-height: 1.2;
    }

    .phone .name {
        font-size: 13px;
        line-height: 15px;
    }

    .room {
        display: flex;
        height: 96px;
        align-items: center;
        justify-content: center;
    }

    .upright .room {
        height: 47px;
        align-items: flex-end;
    }

    @media (prefers-reduced-motion: reduce) {
        .goods-card.upright:not(.asks),
        .upright .top {
            transition: none;
        }
    }

    .send {
        display: flex;
        min-height: 48px;
        align-items: center;
        margin-top: 6px;
    }

    .phone .send {
        min-height: 0;
        margin-top: 3px;
    }

    .sulfur {
        display: flex;
        align-items: center;
        gap: 14px;
        line-height: 1.2;
    }

    .phone .sulfur {
        gap: 8px;
    }

    .sideways .sulfur {
        align-items: stretch;
        gap: 4px;
    }

    .waiting .place {
        opacity: 0.35;
    }

    .split {
        width: 2px;
        margin: 6px 2px;
        background: var(--feudum-parchment-shade);
    }

    .place {
        display: flex;
        width: 110px;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 6px 0 5px;
        border: 2px solid var(--feudum-parchment-shade);
        border-radius: 12px;
        background: var(--feudum-parchment-light);
    }

    .upright .place {
        width: auto;
        min-height: 44px;
        flex-direction: row;
        gap: 6px;
        padding: 0 16px 0 10px;
        border-radius: 999px;
    }

    .sideways .place {
        width: 60px;
        min-width: 44px;
        padding: 4px 0 2px;
    }

    .place.on {
        border-color: var(--feudum-parchment-gold);
        background: var(--feudum-parchment-picked);
        box-shadow: 0 0 0 2px var(--feudum-parchment-gold);
    }

    .word {
        font-size: 18px;
        line-height: 1.1;
    }

    .upright .word {
        font-size: 17px;
    }

    .sideways .word {
        font-size: 13px;
        line-height: 15px;
    }

    .barrel {
        display: flex;
    }

    .take {
        display: flex;
        min-height: 44px;
        align-items: center;
        gap: 10px;
        padding: 6px 22px;
        border: 2px solid var(--feudum-primary-border);
        border-radius: 10px;
        background: var(--feudum-primary);
        color: var(--feudum-primary-text);
        font:
            600 18px/1.5 system-ui,
            sans-serif;
    }

    .phone .take {
        gap: 8px;
        padding: 0 20px;
    }

    .take:hover {
        background: var(--feudum-primary-hover);
    }

    .take:disabled {
        border-color: transparent;
        background: var(--feudum-parchment-off);
        color: var(--feudum-parchment);
        cursor: default;
    }

    .taken {
        position: relative;
        display: flex;
        line-height: 0;
    }

    .badge {
        position: absolute;
        right: -6px;
        bottom: -4px;
    }
</style>
