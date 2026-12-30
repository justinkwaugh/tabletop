<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { Good, mergeGoods, totalIn, type BuildingType } from '@tabletop/roads-and-boats'
    import { gathered } from '$lib/history/deeds.js'
    import { deedKey } from '$lib/history/lines.js'
    import type { Brick, HistoryEntry } from '$lib/history/historyEntries.js'
    import { buildingArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        PHASE_NAMES,
        PHASE_WORDS,
        buildingName,
        irrigationWords
    } from '$lib/words/landWords.js'
    import Clock from '../ui/Clock.svelte'
    import Fleet from '../ui/Fleet.svelte'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Name from '../ui/Name.svelte'
    import Names from '../ui/Names.svelte'
    import DeedView from './DeedView.svelte'
    import OnMap from './OnMap.svelte'

    // A brief entry stands in the line over the map, where the reader steps through the game.
    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function byLayer(bricks: readonly Brick[]) {
        return [...new Set(bricks.map(({ playerId }) => playerId))].map((playerId) => {
            const own = bricks.filter((brick) => brick.playerId === playerId)
            return { playerId, own, paid: mergeGoods(...own.map(({ paid }) => paid)) }
        })
    }
</script>

{#snippet building(type: BuildingType)}
    <img class="building" src={buildingArt({ type })} alt={buildingName(type)} />
{/snippet}

<div class="entry" class:brief class:opens={entry.kind === 'work' && !brief}>
    {#if entry.kind === 'turn'}
        <span>Turn {entry.turn} began</span>
    {:else if entry.kind === 'land'}
        {#if entry.yields.length > 0}
            <div class="line">Produced</div>
            <div class="yields">
                {#each entry.yields as { type, goods } (type)}
                    <span class="yield">{@render building(type)}<GoodsRow {goods} /></span>
                {/each}
            </div>
        {/if}
        {#if entry.geese > 0}
            <div class="line">
                Hatched <GoodsRow goods={[{ good: Good.Goose, count: entry.geese }]} />
            </div>
        {/if}
        {#if entry.burned.length > 0}
            <div class="line">Burned in power plants <GoodsRow goods={entry.burned} /></div>
        {/if}
        {#if entry.wasted.length > 0}
            <div class="line">Went to waste <GoodsRow goods={entry.wasted} /></div>
        {/if}
    {:else if entry.kind === 'fires'}
        {#each entry.fires as { playerId, good }, index (index)}
            <div class="line">
                <Name {playerId} /> burned <GoodsRow goods={[{ good, count: 1 }]} /> in a power plant
            </div>
        {/each}
    {:else if entry.kind === 'work'}
        {@const deeds = gathered(entry.deeds)}
        {#snippet heading()}
            <span class="line">
                <Name playerId={entry.playerId} />
                {#if !brief}<span class="phase">{PHASE_NAMES[entry.phase]}</span>{/if}
            </span>
        {/snippet}
        {#if brief}{@render heading()}
        {:else if deeds.length > 1}<OnMap line={entry.id}>{@render heading()}</OnMap>
        {:else}<div class="alone">{@render heading()}</div>{/if}
        <ul>
            {#each deeds as deed, index (index)}
                {#snippet told()}
                    {@const fill = session.colorOf(entry.playerId)}
                    {#if session.planning.isPlanned(deed)}
                        <span class="planned"
                            ><Clock size={21} label="Waits for others" /><DeedView
                                {deed}
                                {fill}
                            /></span
                        >
                    {:else}<DeedView {deed} {fill} />{/if}
                {/snippet}
                <li>
                    {#if brief}{@render told()}
                    {:else}<OnMap line={deedKey(deed)}>{@render told()}</OnMap>{/if}
                </li>
            {/each}
        </ul>
    {:else if entry.kind === 'order'}
        <div class="line">
            <Name playerId={entry.callerId} /> asked for a new order of play for
            {PHASE_WORDS[entry.phase]}
        </div>
        {#if entry.gaveUp.length > 0}
            <div class="line"><Names playerIds={entry.gaveUp} /> left the temple</div>
        {/if}
        {#if entry.order}
            <ol>
                {#each entry.order as playerId, index (playerId)}
                    <li><i>{index + 1}</i> <Name {playerId} /></li>
                {/each}
            </ol>
        {/if}
    {:else if entry.kind === 'deal'}
        {@const { fromId, toId, give, take } = entry.bargain}
        {#if give.length > 0 && take.length > 0}
            <div class="line">
                <Name playerId={fromId} /> traded <GoodsRow goods={give} /> for
                <GoodsRow goods={take} /> with <Name playerId={toId} />
            </div>
        {:else if give.length > 0}
            <div class="line">
                <Name playerId={fromId} /> gave <GoodsRow goods={give} /> to <Name
                    playerId={toId}
                />
            </div>
        {:else if take.length > 0}
            <div class="line">
                <Name playerId={toId} /> gave <GoodsRow goods={take} /> to <Name
                    playerId={fromId}
                />
            </div>
        {/if}
        {#each entry.passed as { playerId, verb, goods }, index (index)}
            <div class="line">
                <Name {playerId} />
                {verb}
                <GoodsRow {goods} />
                {#if verb === 'ferried'}for <Name playerId={fromId} />{:else}from the ground{/if}
            </div>
        {/each}
    {:else if entry.kind === 'wonder'}
        {#each byLayer(entry.bricks) as { playerId, own, paid } (playerId ?? 'nobody')}
            {@const planned = session.planning.isPlanned({ actionIds: own.map(({ id }) => id) })}
            <div class="line">
                {#if planned}<Clock size={21} label="Waits for your turn" />{/if}
                {#if playerId}<Name {playerId} />{/if}
                <span class="unit"
                    >{playerId
                        ? 'laid'
                        : own.length === 1
                          ? 'A neutral brick was laid'
                          : 'Neutral bricks were laid'}
                    {#each own as brick, at (at)}
                        <span
                            class="brick"
                            style:background={brick.playerId
                                ? session.colorOf(brick.playerId)
                                : '#efe9dc'}
                        ></span>
                    {/each}
                </span>
                {#if paid.length > 0}<span class="unit">for <GoodsRow goods={paid} /></span>{/if}
            </div>
        {/each}
        {#if entry.irrigates}
            {#each irrigationWords(session.land, session.gameState.scenario?.irrigation) as words (words)}
                <div>{words}</div>
            {/each}
        {/if}
        {#if entry.floods !== undefined}
            <div>The polders became {entry.floods ? 'sea' : 'land'}</div>
        {/if}
    {:else if entry.kind === 'flood'}
        {@const { transporters, goods, buildings } = entry.report}
        <div class="line">
            {transporters.length + goods.length + buildings.length > 0
                ? 'The sea took'
                : 'The old pastures sank, and nothing was lost'}
            {#each transporters as { playerId, kind }, index (index)}
                <Fleet {kind} fill={session.colorOf(playerId)} width={30} />
            {/each}
            {#if goods.length > 0}<GoodsRow {goods} />{/if}
            {#each buildings as type, index (index)}{@render building(type)}{/each}
        </div>
    {:else if entry.kind === 'homes'}
        <div class="line">
            <Names playerIds={entry.playerIds} />
            chose {entry.playerIds.length === 1 ? 'a home' : 'their homes'}
        </div>
    {:else if entry.kind === 'lots'}
        <div class="line">
            <Names playerIds={entry.filledBy} />
            {#if brief}added <GoodsRow goods={entry.goods} /> to
                {totalIn(entry.goods) === 1 ? 'a lot' : 'the lots'}{:else}filled the lots{/if}
        </div>
    {:else if entry.kind === 'auction'}
        {#each entry.bids as { lotId, goods, price, playerId } (lotId)}
            <div class="line"><Name {playerId} /> bid {price} for <GoodsRow {goods} /></div>
        {/each}
    {:else if entry.kind === 'end'}
        <b>The game ended</b>
        {@const wealth = entry.details?.wealth ?? []}
        {#each wealth.toSorted((a, b) => b.total - a.total) as { playerId, total } (playerId)}
            <div class="line">
                <Name {playerId} /> scored {total}
                {total === 1 ? 'point' : 'points'}
            </div>
        {/each}
    {:else}
        <CalledGameDescription action={entry.action} />
    {/if}
</div>

<style>
    .entry {
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 0;
    }

    .brief {
        flex-flow: row wrap;
        align-items: center;
    }

    .brief ul {
        display: contents;
    }

    .brief li {
        margin-right: 5px;
    }

    .brief :is(.line, .yields, .yield) {
        row-gap: 0;
    }

    .line,
    .yields,
    .yield {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px 7px;
        min-width: 0;
    }

    .planned {
        display: flex;
        gap: 7px;
        align-items: flex-start;
    }

    .unit {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .yields {
        gap: 7px 16px;
    }

    .yield {
        flex-wrap: nowrap;
    }

    .building {
        width: 26px;
        height: 26px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
    }

    .phase {
        margin-left: auto;
        color: var(--rb-quiet);
    }

    .alone {
        padding: 6px 28px 6px 12px;
    }

    /* Its lines are buttons, with room of their own. */
    .opens,
    .opens ul {
        gap: 0;
    }

    ul,
    ol {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    ol {
        flex-flow: row wrap;
        gap: 6px 12px;
    }

    i {
        font: 900 17px/1 var(--rb-cut);
    }

    .brick {
        width: 34px;
        height: 15px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
    }
</style>
