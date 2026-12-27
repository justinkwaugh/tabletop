<script lang="ts">
    import {
        BuildingType,
        Good,
        SUBJECT_NAMES,
        tileOf,
        type ShowReport
    } from '@tabletop/roads-and-boats'
    import type { Deed, Line, Trip, Way } from '$lib/history/deeds.js'
    import { buildingArt, goodArt, researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { TERRAIN_NAMES, aBuilding, buildingName } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import GoodsRow from '../ui/GoodsRow.svelte'

    let { deed, fill }: { deed: Deed; fill: string } = $props()

    const LINES: Record<Line, readonly [one: string, many: string]> = {
        road: ['a road', 'roads'],
        bridge: ['a bridge', 'bridges'],
        powerLine: ['a power line', 'power lines'],
        wall: ['a wall', 'walls'],
        gap: ['a wall', 'walls']
    }

    const session = getGameSession()

    const HOW: Record<Way, string> = {
        way: 'to',
        air: 'flew to',
        rail: 'by train to',
        refuge: 'fled to'
    }

    function tripWords({ by, to }: Trip): string {
        return `${HOW[by]} the ${TERRAIN_NAMES[session.land.terrain(tileOf(to))].toLowerCase()}`
    }

    function linesWords(line: Line, count: number): string {
        const [one, many] = LINES[line]
        return `${line === 'gap' ? 'broke down' : 'built'} ${count === 1 ? one : `${count} ${many}`}`
    }
</script>

{#snippet building(type: BuildingType)}
    <img
        class="building"
        class:mine={type === BuildingType.Mine}
        src={buildingArt({ type })}
        alt={buildingName(type)}
    />
{/snippet}

{#snippet opened({ counts, works }: ShowReport)}
    <span>
        {counts ? 'and showed' : 'but nobody came to see'}
        {works === 1 ? 'a work' : `${works} works`} of art
    </span>
{/snippet}

<span class="deed">
    {#if deed.kind === 'made'}
        made <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'unattended'}
        left goods that made <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'wasted'}
        left goods that were used up <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'transporter'}
        made <Fleet kind={deed.made} {fill} width={30} />
        {#if deed.retired}in place of <Fleet kind={deed.retired} {fill} width={30} />{/if}
    {:else if deed.kind === 'research'}
        researched <img class="tablet" src={researchArt(deed.subject)} alt="" />
        {SUBJECT_NAMES[deed.subject].toLowerCase()}
    {:else if deed.kind === 'upgrade'}
        {#if deed.from}turned {@render building(deed.from)} into{:else}made{/if}
        {@render building(deed.to)}
    {:else if deed.kind === 'manager'}
        {deed.works ? 'put' : 'kept'} a
        <img class="building" src={goodArt(Good.Manager)} alt="manager" />
        {deed.works ? 'to work' : 'idle'}
    {:else if deed.kind === 'cargo'}
        {#if deed.loaded.length > 0}loaded <GoodsRow goods={deed.loaded} />{/if}
        {#if deed.unloaded.length > 0}{deed.loaded.length > 0 ? 'and ' : ''}unloaded
            <GoodsRow goods={deed.unloaded} />{/if}
    {:else if deed.kind === 'handed'}
        reloaded <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'trip'}
        <span class="trip">
            <Fleet kind={deed.mover} {fill} width={27} />
            {#if deed.count > 1}<b class="count">{deed.count}</b>{/if}
            {#if deed.load.length > 0}<GoodsRow goods={deed.load} size={21} />{/if}
            {#if deed.passenger}<Fleet kind={deed.passenger} {fill} width={24} />{/if}
        </span>
        {tripWords(deed)}
        {#if deed.show}{@render opened(deed.show)}{/if}
    {:else if deed.kind === 'aboard'}
        put <Fleet kind={deed.rider} {fill} width={26} /> on
        <Fleet kind={deed.carrier} {fill} width={32} />
    {:else if deed.kind === 'ashore'}
        unloaded <Fleet kind={deed.rider} {fill} width={26} />
        {#if deed.show}{@render opened(deed.show)}{/if}
    {:else if deed.kind === 'home'}
        moved home, away from the sea
    {:else if deed.kind === 'gaveUp'}
        gave up {#each deed.boats as kind, index (index)}<Fleet {kind} {fill} width={30} />{/each}
        on dry land
    {:else if deed.kind === 'built'}
        built <img
            class="building"
            class:mine={deed.building === BuildingType.Mine}
            src={buildingArt({ type: deed.building, school: deed.school })}
            alt=""
        />
        {aBuilding(deed.building)}
    {:else if deed.kind === 'shaft'}
        dug a new shaft in {@render building(BuildingType.Mine)}
    {:else if deed.kind === 'line'}
        {linesWords(deed.line, deed.count)}
    {:else if deed.kind === 'strengthened'}
        strengthened {@render building(deed.building)}
    {:else if deed.kind === 'bombed'}
        bombed {#each deed.destroyed as type, index (index)}{@render building(type)}{/each}
    {:else if deed.kind === 'brick'}
        gave <GoodsRow goods={deed.goods} /> for a brick
    {/if}
</span>

<style>
    .deed {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
    }

    .trip {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
    }

    .building {
        width: 26px;
        height: 26px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 2px;
        object-fit: contain;
    }

    .mine {
        width: 17px;
        border: 0;
    }

    .tablet {
        height: 28px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 2px;
    }

    .count {
        font: 900 19px/1 var(--rb-cut);
    }
</style>
