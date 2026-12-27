<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import {
        Good,
        Phase,
        mergeGoods,
        tileOf,
        type BuildingType,
        type PlaceId
    } from '@tabletop/roads-and-boats'
    import { gatherTrips } from '$lib/history/deeds.js'
    import type { Brick, HistoryEntry } from '$lib/history/historyEntries.js'
    import { buildingArt, phaseArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES, buildingName, irrigationWords } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Name from '../ui/Name.svelte'
    import DeedView from './DeedView.svelte'

    // A brief entry stands in the line over the map, where the reader steps through the game.
    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    const groundOf = (to: PlaceId) => session.land.terrain(tileOf(to))

    function byLayer(bricks: readonly Brick[]) {
        return [...new Set(bricks.map(({ playerId }) => playerId))].map((playerId) => {
            const own = bricks.filter((brick) => brick.playerId === playerId)
            return { playerId, own, paid: mergeGoods(...own.map(({ paid }) => paid)) }
        })
    }
</script>

{#snippet names(playerIds: readonly string[])}
    {#each playerIds as playerId (playerId)}<Name {playerId} />{/each}
{/snippet}

{#snippet building(type: BuildingType)}
    <img class="building" src={buildingArt({ type })} alt={buildingName(type)} />
{/snippet}

{#snippet phase(of: Phase)}
    {#if !brief}<img class="phase" src={phaseArt(of)} alt={PHASE_NAMES[of]} />{/if}
{/snippet}

<div class="entry" class:brief>
    {#if entry.kind === 'turn'}
        <span>Turn {entry.turn} began</span>
    {:else if entry.kind === 'land'}
        <div class="line">Produced{@render phase(Phase.Production)}</div>
        <div class="yields">
            {#each entry.yields as { type, goods } (type)}
                <span class="yield">{@render building(type)}<GoodsRow {goods} /></span>
            {/each}
            {#if entry.geese > 0}
                <span class="yield"
                    >hatched <GoodsRow goods={[{ good: Good.Goose, count: entry.geese }]} /></span
                >
            {/if}
        </div>
        {#if entry.wasted.length > 0}
            <div class="line">Used up on the ground <GoodsRow goods={entry.wasted} /></div>
        {/if}
    {:else if entry.kind === 'fires'}
        {#each entry.fires as { playerId, good }, index (index)}
            <div class="line">
                <Name {playerId} /> burned <GoodsRow goods={[{ good, count: 1 }]} /> in a power plant
            </div>
        {/each}
    {:else if entry.kind === 'work'}
        <div class="line"><Name playerId={entry.playerId} />{@render phase(entry.phase)}</div>
        <ul>
            {#each gatherTrips(entry.deeds, groundOf) as deed, index (index)}
                <li><DeedView {deed} fill={session.colorOf(entry.playerId)} /></li>
            {/each}
        </ul>
    {:else if entry.kind === 'order'}
        <div class="line">
            <Name playerId={entry.callerId} /> asked for a new order for
            {PHASE_NAMES[entry.phase].toLowerCase()}
        </div>
        {#if entry.gaveUp.length > 0}
            <div class="line">{@render names(entry.gaveUp)} left the temple</div>
        {/if}
        {#if entry.order}
            <ol>
                {#each entry.order as playerId, index (playerId)}
                    <li><i>{index + 1}</i> <Name {playerId} /></li>
                {/each}
            </ol>
        {/if}
    {:else if entry.kind === 'trade'}
        {@const { fromId, toId, give, take } = entry.offer}
        <div class="line"><Name playerId={fromId} /> gave <GoodsRow goods={give} /></div>
        <div class="line"><Name playerId={toId} /> gave <GoodsRow goods={take} /></div>
    {:else if entry.kind === 'exchange'}
        {#each entry.passed as { playerId, verb, goods }, index (index)}
            <div class="line"><Name {playerId} /> {verb} <GoodsRow {goods} /></div>
        {/each}
    {:else if entry.kind === 'wonder'}
        {#each byLayer(entry.bricks) as { playerId, own, paid }, index (playerId ?? 'nobody')}
            <div class="line">
                {#if playerId}<Name {playerId} />{/if}
                <span class="unit"
                    >{playerId ? 'laid' : 'Nobody’s'}
                    {#each own as brick, at (at)}
                        <span
                            class="brick"
                            style:background={brick.playerId
                                ? session.colorOf(brick.playerId)
                                : '#efe9dc'}
                        ></span>
                    {/each}</span
                >
                {#if paid.length > 0}<span class="unit">for <GoodsRow goods={paid} /></span>{/if}
                {#if index === 0}{@render phase(Phase.Wonder)}{/if}
            </div>
        {/each}
        {#if entry.irrigates}<div>
                {irrigationWords(session.gameState.scenario?.irrigation)}
            </div>{/if}
        {#if entry.floods !== undefined}
            <div>The polders {entry.floods ? 'flooded' : 'fell dry'}</div>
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
            {@render names(entry.playerIds)}
            chose {entry.playerIds.length === 1 ? 'a home' : 'their homes'}
        </div>
    {:else if entry.kind === 'lots'}
        <div class="line">{@render names(entry.filledBy)} filled the lots</div>
    {:else if entry.kind === 'auction'}
        {#each entry.bids as { lotId, goods, price, playerId } (lotId)}
            <div class="line"><Name {playerId} /> bid {price} for <GoodsRow {goods} /></div>
        {/each}
    {:else if entry.kind === 'end'}
        <b>The game ended</b>
        {@const wealth = entry.details?.wealth ?? []}
        {#each wealth.toSorted((a, b) => b.total - a.total) as { playerId, total } (playerId)}
            <div class="line"><Name {playerId} /> {total} points</div>
        {/each}
    {:else}
        <CalledGameDescription action={entry.action} />
    {/if}
</div>

<style>
    .entry {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 0;
    }

    .brief,
    .brief ul {
        flex-flow: row wrap;
        align-items: center;
    }

    .brief ul {
        gap: 5px 12px;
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

    .line:has(> .phase) {
        padding-right: 28px;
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
        object-fit: contain;
    }

    .phase {
        position: absolute;
        top: 2px;
        right: 0;
        height: 19px;
        filter: brightness(0);
        opacity: 0.55;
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
