<script lang="ts">
    import type { Snippet } from 'svelte'
    import {
        Saint,
        addGoods,
        countGoods,
        isFood,
        noGoods,
        totalGoods,
        type BuildingType,
        type CityReveal,
        type FamineToll,
        type Good,
        type GoodCounts
    } from '@tabletop/antiquity'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import type { FieldStep, HistoryEntry, Work } from '$lib/history/historyEntries.js'
    import { darkSkullArt, skullArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { aProducer, counted } from '$lib/words/goodWords.js'
    import CityDeeds from './CityDeeds.svelte'
    import GoodToken from './GoodToken.svelte'
    import GoodsRow from './GoodsRow.svelte'
    import HistoryRow from './HistoryRow.svelte'
    import SaintName from './SaintName.svelte'
    import Who from './Who.svelte'

    let { entry, onTable = false }: { entry: HistoryEntry; onTable?: boolean } = $props()

    const session = getGameSession()

    const ORDINALS = ['first', 'second', 'third', 'fourth']

    function lostBy(losses: { playerId: string; goods: GoodCounts }[]) {
        const byPlayer = new Map<string, GoodCounts>()
        for (const { playerId, goods } of losses) {
            const sum = byPlayer.get(playerId) ?? noGoods()
            addGoods(sum, goods)
            byPlayer.set(playerId, sum)
        }
        return [...byPlayer]
    }

    function didNothing({ report, manned, withdrawn }: CityReveal): boolean {
        const { built, deals, gravesCleared, razed, rearranged } = report
        return (
            built.length + deals.length + gravesCleared + manned.length + withdrawn.length === 0 &&
            !razed &&
            !rearranged
        )
    }

    // Only a building phase still going on names buildings by where they stand.
    function workplaces(
        playerId: string,
        steps: readonly Work[],
        wanted: 'man' | 'recalled'
    ): BuildingType[] {
        const buildings =
            session.gameState.players.find((player) => player.playerId === playerId)?.cities
                .buildings ?? []
        return steps.flatMap((step) => {
            if (step.kind !== wanted) return []
            const place = buildings.find(({ id }) => id === step.buildingId)
            return place ? [place.type] : []
        })
    }

    function relief({ food, granary }: FamineToll): string {
        const had = [...(food > 0 ? [`${food} food`] : []), ...(granary ? ['a granary'] : [])]
        return `with ${had.length > 0 ? had.join(' and ') : 'no food'}`
    }
</script>

{#snippet head(title: string, note?: string | Snippet)}
    <div class="head">
        {title}
        {#if note}<small
                >{#if typeof note === 'string'}{note}{:else}{@render note()}{/if}</small
            >{/if}
    </div>
{/snippet}

{#snippet note(words: string)}
    <!-- An en space parts it from what it follows, and is gone where the line breaks. -->
    &ensp;<span class="note">{words}</span>
{/snippet}

{#snippet graves(count: number)}
    <span class="graves"><img src={darkSkullArt} alt="" />{counted(count, 'grave')}</span>
{/snippet}

{#snippet field(step: FieldStep)}
    {#if step.kind === 'producer'}
        built {aProducer(step.good)} with
        <span class="stock"><GoodToken good={step.good} size={20} /><b>{step.stock}</b></span>
    {:else if step.kind === 'inn'}
        built an inn {@render price(step.payment)}
    {:else if step.kind === 'city'}
        founded a {ORDINALS[step.cities - 1] ?? 'new'} city {@render price(step.payment)}
    {:else}
        cleaned {counted(step.hexes, 'hex', 'hexes')}
    {/if}
{/snippet}

{#snippet price(payment: Good[])}
    {#if payment.length > 0}for <GoodsRow goods={countGoods(payment)} size={20} />{/if}
{/snippet}

<div class="told">
    {#if entry.kind === 'founding'}
        {@render head('Founded their first cities')}
        <div class="names">
            {#each entry.playerIds as playerId (playerId)}<Who {playerId} />{/each}
        </div>
    {:else if entry.kind === 'round'}
        <div class="round">
            <b>Round {entry.round}</b>
            {#if !session.introductory}<span class="graves"
                    ><img src={onTable ? skullArt : darkSkullArt} alt="" />Famine {entry.famine}</span
                >{/if}
        </div>
    {:else if entry.kind === 'work'}
        {@const { playerId, steps } = entry}
        <HistoryRow {playerId}>
            {#if steps.some(({ kind }) => kind === 'razed')}<div>Razed the cathedral</div>{/if}
            <CityDeeds
                built={steps.flatMap((step) => (step.kind === 'building' ? [step.built] : []))}
                manned={workplaces(playerId, steps, 'man')}
                recalled={workplaces(playerId, steps, 'recalled')}
                deals={steps.flatMap((step) => (step.kind === 'deal' ? [step.deal] : []))}
                gravesCleared={steps.reduce(
                    (sum, step) => sum + (step.kind === 'cleared' ? step.graves : 0),
                    0
                )}
                rearranged={steps.some(({ kind }) => kind === 'rearranged')}
            />
        </HistoryRow>
    {:else if entry.kind === 'cities'}
        {@const { reveals, famineBefore, famineAfter } = entry}
        {@render head('Cities')}
        {#each reveals as reveal (reveal.playerId)}
            {@const { report, manned, withdrawn } = reveal}
            <HistoryRow playerId={reveal.playerId}>
                {#if report.razed}<div>
                        Razed the cathedral of <SaintName saint={report.razed} />
                    </div>{/if}
                <CityDeeds {...report} {manned} {withdrawn} />
                {#if didNothing(reveal)}<span class="quiet">built nothing and sent nobody</span
                    >{/if}
            </HistoryRow>
        {/each}
        {#if famineAfter < famineBefore}
            <div>New fountains lowered the famine from {famineBefore} to {famineAfter}</div>
        {/if}
    {:else if entry.kind === 'trade'}
        {@const { fromId, toId, give, take } = entry.offer}
        {@render head('Trade')}
        {#each [{ playerId: fromId, goods: give }, { playerId: toId, goods: take }] as { playerId, goods } (playerId)}
            <HistoryRow {playerId}
                >gave {#if totalGoods(goods) > 0}<GoodsRow
                        {goods}
                        size={20}
                    />{:else}nothing{/if}</HistoryRow
            >
        {/each}
    {:else if entry.kind === 'order'}
        {@render head('Order of play', 'fewest traveling first')}
        {#each entry.report.after as playerId (playerId)}
            <HistoryRow {playerId}
                ><span class="quiet">{entry.report.travellers[playerId] ?? 0} traveling</span
                ></HistoryRow
            >
        {/each}
    {:else if entry.kind === 'field'}
        {@render head('Countryside')}
        {#each entry.turns as { playerId, steps }, index (index)}
            <HistoryRow {playerId}>
                {#each steps as step, at (at)}{at > 0 ? ', ' : ''}{@render field(step)}{/each}
            </HistoryRow>
        {/each}
    {:else if entry.kind === 'lost'}
        {@render head('Goods lost', 'not stored')}
        {#each lostBy(entry.losses) as [playerId, goods] (playerId)}
            <HistoryRow {playerId}><GoodsRow {goods} size={20} /></HistoryRow>
        {/each}
    {:else if entry.kind === 'harvest'}
        {@render head('Harvest')}
        {#each entry.harvests as { playerId, goods, producers } (playerId)}
            {@const home = producers.filter(({ finished }) => finished).length}
            <HistoryRow {playerId}>
                <GoodsRow {goods} size={20} />
                {#if home > 0}{@render note(`${counted(home, 'man', 'men')} came home`)}{/if}
            </HistoryRow>
        {/each}
    {:else if entry.kind === 'explored'}
        {@render head('Exploring')}
        {#each entry.finds as { playerId, good, famine } (playerId)}
            <HistoryRow {playerId}
                >found <GoodToken {good} size={20} />
                {#if isFood(good) && !session.introductory}{@render note(
                        `famine rose to ${famine}`
                    )}{/if}</HistoryRow
            >
        {/each}
    {:else if entry.kind === 'famine'}
        {@const struck = entry.tolls.filter(({ graves, eliminated }) => graves > 0 || eliminated)}
        {@render head(
            `Famine ${entry.level}`,
            struck.length === 0 ? 'nobody dug a grave' : undefined
        )}
        {#each struck as toll (toll.playerId)}
            <HistoryRow playerId={toll.playerId}
                >{#if toll.eliminated}<b class="hurt"
                        >had no room for {counted(toll.graves, 'grave')} and left the game</b
                    >{:else}dug {@render graves(toll.graves)}{@render note(
                        relief(toll)
                    )}{/if}</HistoryRow
            >
        {/each}
    {:else if entry.kind === 'pollution'}
        {@render head('Pollution')}
        {#each entry.foulings as { playerId, hexes, graves: dug, eliminated } (playerId)}
            <HistoryRow {playerId}>
                {#if hexes > 0}polluted {counted(hexes, 'hex', 'hexes')}{/if}{#if dug > 0}{hexes > 0
                        ? ', '
                        : ''}{#if eliminated}<b class="hurt"
                            >had no land left, no room for {counted(dug, 'grave')}, and left the
                            game</b
                        >{:else}dug {@render graves(dug)}{@render note(
                            'for lack of land'
                        )}{/if}{/if}
            </HistoryRow>
        {/each}
    {:else if entry.kind === 'verdict'}
        {@const { fulfilled, winnerIds, allLost } = entry.verdict}
        {@render head(
            'End of the game',
            winnerIds.length < fulfilled.length ? 'most empty hexes won' : undefined
        )}
        {#each fulfilled as { playerId, saint, conditions, empty } (playerId)}
            <HistoryRow {playerId}>
                {winnerIds.includes(playerId) ? 'won with' : 'also fulfilled'}
                <SaintName {saint} />{#if saint === Saint.Maria}, through {#each conditions as condition, index (condition)}{index >
                        0
                            ? ' and '
                            : ''}<SaintName saint={condition} />{/each}{/if}
                {#if fulfilled.length > 1}{@render note(
                        counted(empty, 'empty hex', 'empty hexes')
                    )}{/if}
            </HistoryRow>
        {/each}
        {#if allLost}<div>Nobody was left in the game</div>{/if}
    {:else}
        <CalledGameDescription action={entry.action} />
    {/if}
</div>

<style>
    .told {
        display: flex;
        flex-direction: column;
        gap: 5px;
        width: 100%;
        min-width: 0;
    }

    .head {
        font-family: var(--aq-display);
        font-size: 17px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        line-height: 1.2;
    }

    small {
        margin-left: 4px;
        font-family: var(--aq-body);
        font-size: 14.5px;
        font-weight: 500;
        color: var(--aq-ink-quiet);
    }

    .round {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
    }

    .graves,
    .stock {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        vertical-align: bottom;
        white-space: nowrap;
    }

    .graves img {
        width: 19px;
        height: 19px;
    }

    .quiet,
    .note {
        color: var(--aq-ink-quiet);
    }

    .note {
        white-space: nowrap;
    }

    .names {
        display: flex;
        flex-wrap: wrap;
        gap: 3px 14px;
    }

    .hurt {
        color: var(--aq-rubric);
    }
</style>
