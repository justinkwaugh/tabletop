<script lang="ts">
    import { GOODS, countGoods } from '@tabletop/antiquity'
    import { getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_NAMES } from '$lib/words/goodWords.js'
    import GoodToken from './GoodToken.svelte'
    import Man from './Man.svelte'

    const session = getGameSession()
    const flights = getGoodsFlights()

    let width = $state(0)
    const tight = $derived(width < 690)

    const holder = $derived(
        session.place === 'cities' ? session.host : (session.me ?? session.host)
    )
    const mine = $derived(holder.playerId === session.me?.playerId)
    const men = $derived(session.gameState.men(holder))
    const goods = $derived(holder.cities.goods)
    const paying = $derived(
        countGoods(
            mine && session.acting
                ? [
                      ...(session.city.payment ?? session.land.payment ?? []),
                      ...session.market.dealing.give
                  ]
                : []
        )
    )
</script>

<div class="strip" class:tight bind:clientWidth={width}>
    <div class="men" title="{men.free} of {men.total} men free">
        <Man fill={session.colorOf(holder.playerId)} size={tight ? 24 : 27} /><b>{men.free}</b><span
            >of {men.total}{tight ? '' : ' men free'}</span
        >
    </div>
    <div class="goods">
        {#each GOODS as good (good)}
            {@const left = goods[good] - paying[good]}
            <div class="slot" aria-label="{left} {GOOD_NAMES[good]}" {@attach flights.slot(good)}>
                <GoodToken {good} size={tight ? 23 : 28} faint={goods[good] === 0} />
                <b class:paid={paying[good] > 0}>{goods[good] > 0 ? left : ''}</b>
            </div>
        {/each}
    </div>
</div>

<style>
    .strip {
        display: flex;
        flex: none;
        align-items: center;
        gap: 14px;
        min-height: 46px;
        padding: 6px 14px;
        border: 1px solid #17120d;
        font-size: 16px;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    b {
        font-size: 20px;
        line-height: 1;
        font-variant-numeric: tabular-nums lining-nums;
    }

    .men {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
        padding-right: 14px;
        border-right: 1px solid var(--aq-rule);
        white-space: nowrap;
    }

    .goods {
        display: grid;
        flex: 1;
        grid-template-columns: repeat(10, 1fr);
        min-width: 0;
    }

    .slot {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
    }

    .slot b {
        min-width: 0.6em;
    }

    .paid {
        color: var(--aq-rubric);
    }

    .tight {
        gap: 5px;
        min-height: 47px;
        padding: 3px 7px 4px;
    }

    .tight b {
        font-size: 16px;
    }

    .tight .men {
        display: grid;
        grid-template-columns: auto auto;
        justify-items: center;
        gap: 1px 3px;
        padding-right: 6px;
    }

    .tight .men span {
        grid-column: 1 / -1;
        font-size: 12.5px;
        line-height: 1.1;
    }

    .tight .slot {
        flex-direction: column;
        gap: 1px;
    }

    .tight .slot b {
        min-height: 16px;
    }

    @container game (width < 780px) {
        .strip {
            border-width: 1px 0;
        }
    }

    /* Beside the board, on a phone on its side. */
    @container dock (width < 300px) {
        .goods {
            grid-template-columns: repeat(5, auto);
            gap: 3px 0;
            justify-content: space-between;
        }

        .tight .slot {
            flex-direction: row;
            justify-content: start;
            gap: 1px;
        }

        .tight .slot b {
            font-size: 14.5px;
        }
    }

    @container dock (width < 190px) {
        .strip {
            flex-wrap: wrap;
        }

        .tight .men {
            display: flex;
            flex-basis: 100%;
            padding: 0;
            border: 0;
        }

        .goods {
            grid-template-columns: repeat(4, auto);
        }
    }
</style>
