<script lang="ts">
    import {
        BuildingType,
        Good,
        Subject,
        SUBJECT_NAMES,
        TransporterKind,
        type ShowReport
    } from '@tabletop/roads-and-boats'
    import type { Deed, Line, Way } from '$lib/history/deeds.js'
    import { buildingArt, goodArt, researchArt } from '$lib/images/art.js'
    import { aBuilding, buildingName, terrainWords } from '$lib/words/landWords.js'
    import { joined } from '$lib/words/goodWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Home from '../ui/Home.svelte'

    let { deed, fill, ahead = false }: { deed: Deed; fill: string; ahead?: boolean } = $props()

    const TO_DO = {
        bombed: 'bomb',
        broke: 'break',
        built: 'build',
        dropped: 'drop',
        dug: 'dig',
        'fled with': 'flee with',
        flew: 'fly',
        held: 'hold',
        loaded: 'load',
        lost: 'lose',
        moved: 'move',
        paid: 'pay',
        passed: 'pass',
        strengthened: 'strengthen',
        took: 'take',
        unloaded: 'unload'
    } as const
    type Verb = keyof typeof TO_DO
    const verb = $derived((past: Verb): string => (ahead ? TO_DO[past] : past))

    const LINES: Record<Line, readonly [one: string, many: string]> = {
        road: ['a road', 'roads'],
        bridge: ['a bridge', 'bridges'],
        powerLine: ['a power line', 'power lines'],
        wall: ['a wall', 'walls'],
        gap: ['a wall', 'walls']
    }

    const GOING: Record<Way, readonly [verb: Verb, to: string]> = {
        way: ['moved', 'to'],
        above: ['flew', 'over'],
        air: ['flew', 'to'],
        rail: ['took', 'by train to'],
        refuge: ['fled with', 'to']
    }

    function linesWords(line: Line, count: number): string {
        const [one, many] = LINES[line]
        return `${verb(line === 'gap' ? 'broke' : 'built')} ${count === 1 ? one : `${count} ${many}`}`
    }
</script>

{#snippet building(type: BuildingType)}
    <img class="building" src={buildingArt({ type })} alt={buildingName(type)} />
{/snippet}

{#snippet opened({ hostId, counts, works }: ShowReport)}
    <span
        >and {verb('held')} an exhibition of {works}
        {works === 1 ? 'work' : 'works'} of art at</span
    >
    <Home playerId={hostId} size={22} />
    {#if !counts}<span>(it did not count)</span>{/if}
{/snippet}

<span class="deed">
    {#if deed.kind === 'made'}
        made <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'unattended'}
        left goods that were made into <GoodsRow goods={deed.goods} />
    {:else if deed.kind === 'wasted'}
        left <GoodsRow goods={deed.goods} /> to go to waste
    {:else if deed.kind === 'transporter'}
        {deed.made === TransporterKind.Donkey ? 'bred' : 'made'} a <Fleet
            kind={deed.made}
            {fill}
            width={30}
        />
        {#if deed.retired}and gave up a <Fleet kind={deed.retired} {fill} width={30} />{/if}
    {:else if deed.kind === 'research'}
        {deed.subject === Subject.Fundamental ? 'did' : 'researched'}
        {SUBJECT_NAMES[deed.subject].toLowerCase()}
        <img class="tablet" src={researchArt(deed.subject)} alt="" />
    {:else if deed.kind === 'upgrade'}
        {#if deed.from}turned a {@render building(deed.from)} into{:else}built{/if}
        {aBuilding(deed.to)}
        {@render building(deed.to)}
    {:else if deed.kind === 'manager'}
        {deed.works ? 'put' : 'left'} a
        <img class="building" src={goodArt(Good.Manager)} alt="manager" />
        {deed.works ? 'to work' : 'idle'}
    {:else if deed.kind === 'cargo'}
        {#if deed.loaded.length > 0}{verb('loaded')} <GoodsRow goods={deed.loaded} />{/if}
        {#if deed.unloaded.length > 0}{deed.loaded.length > 0 ? 'and ' : ''}{verb('unloaded')}
            <GoodsRow goods={deed.unloaded} />{/if}
    {:else if deed.kind === 'handed'}
        {verb('passed')} <GoodsRow goods={deed.goods} /> to another transporter
    {:else if deed.kind === 'dropped'}
        {verb('dropped')} <GoodsRow goods={deed.goods} /> from a plane
    {:else if deed.kind === 'trip'}
        {@const [went, to] = GOING[deed.by]}
        {deed.count > 1 ? verb(went) : `${verb(went)} a`}
        <span class="trip">
            {#if deed.count > 1}<b class="count">{deed.count}</b>{/if}
            <Fleet kind={deed.mover} {fill} width={27} />
            {#if deed.load.length > 0}
                {deed.count > 1 ? 'each with' : 'with'}
                <GoodsRow goods={deed.load} size={21} />
            {/if}
            {#if deed.passenger}carrying a <Fleet kind={deed.passenger} {fill} width={24} />{/if}
        </span>
        {to}
        {terrainWords(deed.ground)}
        {#if deed.dropped.length > 0}and {verb('dropped')}
            <GoodsRow goods={deed.dropped} /> on the way{/if}
        {#if deed.show}{@render opened(deed.show)}{/if}
    {:else if deed.kind === 'aboard'}
        put a <Fleet kind={deed.rider} {fill} width={26} /> on a
        <Fleet kind={deed.carrier} {fill} width={32} />
    {:else if deed.kind === 'ashore'}
        {verb('unloaded')} a <Fleet kind={deed.rider} {fill} width={26} />
        {#if deed.show}{@render opened(deed.show)}{/if}
    {:else if deed.kind === 'home'}
        moved their home to safety
    {:else if deed.kind === 'crashed'}
        {verb('lost')} a <Fleet kind={TransporterKind.Plane} {fill} width={30} /> and its load, as there
        {ahead ? 'is' : 'was'} nowhere to land
    {:else if deed.kind === 'gaveUp'}
        gave up {#each deed.boats as kind, index (index)}<Fleet {kind} {fill} width={30} />{/each}
        that lay on dry land
    {:else if deed.kind === 'built'}
        {verb('built')}
        {aBuilding(deed.building)}
        <img
            class="building"
            src={buildingArt({ type: deed.building, school: deed.school })}
            alt=""
        />
    {:else if deed.kind === 'shaft'}
        {verb('dug')} a new mine shaft {@render building(BuildingType.Mine)}
    {:else if deed.kind === 'line'}
        {linesWords(deed.line, deed.count)}
    {:else if deed.kind === 'strengthened'}
        {verb('strengthened')} {aBuilding(deed.building)} {@render building(deed.building)}
    {:else if deed.kind === 'bombed'}
        {verb('bombed')}
        {joined(deed.destroyed.map(aBuilding))}
        {#each deed.destroyed as type, index (index)}{@render building(type)}{/each}
    {:else if deed.kind === 'brick'}
        {verb('paid')}
        <GoodsRow goods={deed.goods} /> for {deed.count === 1 ? 'a brick' : `${deed.count} bricks`}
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
