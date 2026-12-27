<script lang="ts">
    import {
        BuildingType,
        addGoods,
        countGoods,
        noGoods,
        totalGoods,
        type BankDeal,
        type BuiltBuilding
    } from '@tabletop/antiquity'
    import { tally } from '$lib/history/historyEntries.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import { counted } from '$lib/words/goodWords.js'
    import GoodsRow from './GoodsRow.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import SaintName from './SaintName.svelte'

    let {
        built = [],
        withdrawn = [],
        manned = [],
        recalled = [],
        deals = [],
        gravesCleared = 0,
        rearranged = false
    }: {
        built?: readonly BuiltBuilding[]
        withdrawn?: readonly BuildingType[]
        manned?: readonly BuildingType[]
        recalled?: readonly BuildingType[]
        deals?: readonly BankDeal[]
        gravesCleared?: number
        rearranged?: boolean
    } = $props()

    const pieces = $derived(
        tally(built.map(({ type }) => type)).map(({ thing, count }) => {
            const alike = built.filter(({ type }) => type === thing)
            const houses = alike.flatMap(({ house }) => (house === undefined ? [] : [house]))
            return { type: thing, count, houses, first: alike[0] }
        })
    )
    const paid = $derived.by(() => {
        const sum = noGoods()
        for (const { payment } of built) addGoods(sum, countGoods(payment))
        return sum
    })

    function named(types: readonly BuildingType[]): string {
        return tally(types)
            .map(({ thing, count }) => {
                const { short } = BUILDING_WORDS[thing]
                return count > 1 ? `${short} ×${count}` : short
            })
            .join(', ')
    }
</script>

{#if pieces.length > 0}
    <div>
        Built
        {#each pieces as { type, count, houses, first } (type)}
            <span class="piece"
                ><PieceIcon
                    {type}
                    size={first?.size}
                    house={first?.house}
                    saint={first?.saint}
                    square={20}
                    tallest={28}
                    widest={46}
                />{#if first?.saint}Cathedral of <SaintName
                        saint={first.saint}
                    />{:else}{BUILDING_WORDS[type].short}{#if houses.length > 0}&nbsp;{houses.join(
                            ', '
                        )}{:else if count > 1}&nbsp;×{count}{/if}{/if}</span
            >
        {/each}
        {#if totalGoods(paid) > 0}<span class="price">for <GoodsRow goods={paid} size={19} /></span
            >{/if}
    </div>
{/if}
{#if withdrawn.length > 0}
    <div>Could not build {named(withdrawn)}: none were left</div>
{/if}
{#if manned.length > 0}<div>
        Sent {manned.length === 1 ? 'a man' : 'men'} to {named(manned)}
    </div>{/if}
{#if recalled.length > 0}<div>
        Took {recalled.length === 1 ? 'a man' : 'men'} back from {named(recalled)}
    </div>{/if}
{#each deals as { give, take }, index (index)}
    <div>
        Traded <GoodsRow goods={countGoods(give)} size={19} /> for
        <GoodsRow goods={countGoods([take])} size={19} />
    </div>
{/each}
{#if gravesCleared > 0}<div>Cleared {counted(gravesCleared, 'grave')}</div>{/if}
{#if rearranged}<div>Rearranged the cities</div>{/if}

<style>
    .piece {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-right: 6px;
        vertical-align: middle;
        white-space: nowrap;
    }

    .price {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }
</style>
