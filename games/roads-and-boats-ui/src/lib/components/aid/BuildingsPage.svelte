<script lang="ts">
    import type { Snippet } from 'svelte'
    import {
        BRIDGE_COST,
        Good,
        MIXTURES,
        Mixture,
        Module,
        POWER_LINE_COST,
        RESEARCH_COST,
        ROAD_COST,
        SHAFT_COST,
        STRENGTHEN_COST,
        SUBJECTS,
        Subject,
        EXTRA_FROM_SEA,
        demolitionCost,
        goodsOf,
        researchCost,
        wallCost,
        wallToBreak,
        wallUpTo,
        type Goods
    } from '@tabletop/roads-and-boats'
    import { buildingGroups, type BuildingGroup } from '$lib/aid/buildingGroups.js'
    import { goodArt, researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Price from '../ui/Price.svelte'
    import BuildingRow from './BuildingRow.svelte'
    import ResearchMark from './ResearchMark.svelte'
    import WorkMark from './WorkMark.svelte'

    const session = getGameSession()
    const { gameState, me } = $derived(session)

    const [producers, factories, launches] = $derived(buildingGroups(gameState.modules))
    const subjects = $derived(
        SUBJECTS.filter(
            (subject) =>
                subject !== Subject.Fundamental || gameState.plays(Module.FundamentalResearch)
        )
    )

    function oreIn(mixture: Mixture): Goods {
        const { gold, iron } = MIXTURES[mixture].ore
        return goodsOf({ [Good.Gold]: gold, [Good.Iron]: iron })
    }
</script>

{#snippet title(name: string, note: string)}
    <header>
        <h3>{name}</h3>
        <span>Cost</span>
        <p>{note}</p>
    </header>
{/snippet}

{#snippet group({ title: name, note, types }: BuildingGroup)}
    <section>
        {@render title(name, note)}
        <ul>
            {#each types as type (type)}<BuildingRow {type} />{/each}
        </ul>
    </section>
{/snippet}

{#snippet work(name: string, cost: Goods, words: string, mark: Snippet)}
    <li class="work">
        {@render mark()}
        <b>{name}</b>
        <Price {cost} size={20} />
        <p>{words}</p>
    </li>
{/snippet}

<div class="lists">
    <div>
        {@render group(producers)}
        {@render group(factories)}
    </div>
    <div>
        {@render group(launches)}
        <section>
            {@render title('Roads, walls and more', 'From a tile where you have a transporter.')}
            <ul>
                {#snippet road()}<WorkMark work="road" />{/snippet}
                {@render work('Road', ROAD_COST, 'To the next tile. Everybody can use it.', road)}
                {#snippet bridge()}<WorkMark work="bridge" />{/snippet}
                {@render work('Bridge', BRIDGE_COST, 'Over the river on that tile.', bridge)}
                {#snippet wall()}<WorkMark work="wall" />{/snippet}
                {@render work(
                    'Wall',
                    wallCost(wallUpTo(1, false)),
                    `Stops the other players. Making it stronger costs 1 more each time. From the sea it costs ${EXTRA_FROM_SEA} more.`,
                    wall
                )}
                {#snippet broken()}<WorkMark work="broken" />{/snippet}
                {@render work(
                    'Break a wall',
                    demolitionCost(wallToBreak(1, false)),
                    `Costs 1 more for each time it was made stronger, and ${EXTRA_FROM_SEA} more from the sea.`,
                    broken
                )}
                {#snippet shafts()}<img src={researchArt(Subject.NewShafts)} alt="" />{/snippet}
                {@render work(
                    'New shafts',
                    SHAFT_COST,
                    'New ore for a mine, after research. The mixtures are below.',
                    shafts
                )}
                {#if gameState.plays(Module.Electricity)}
                    {#snippet power()}<WorkMark work="power" />{/snippet}
                    {@render work('Power line', POWER_LINE_COST, 'To the next tile.', power)}
                {/if}
                {#if gameState.plays(Module.Bombs)}
                    {#snippet bomb()}<img src={goodArt(Good.Bomb)} alt="" />{/snippet}
                    {@render work(
                        'Strengthen a building',
                        STRENGTHEN_COST,
                        'No bomb can destroy it anymore.',
                        bomb
                    )}
                {/if}
            </ul>
        </section>

        <section>
            <header>
                <h3>Ore in a new mine</h3>
                <p>
                    The mine gives 1 of it a turn, {gameState.solo
                        ? 'always what it has more of.'
                        : 'drawn at random.'}
                </p>
            </header>
            <ul class="ore">
                <li>
                    <span>Without research</span><Price cost={oreIn(Mixture.Normal)} size={20} />
                </li>
                <li>
                    <ResearchMark subject={Subject.SpecializedMines} />
                    <span class="either"
                        ><Price cost={oreIn(Mixture.AllGold)} size={20} /> or
                        <Price cost={oreIn(Mixture.AllIron)} size={20} /></span
                    >
                </li>
                <li>
                    <ResearchMark subject={Subject.BigMines} />
                    <Price cost={oreIn(Mixture.Big)} size={20} />
                </li>
            </ul>
        </section>

        <section>
            <header>
                <h3>Research</h3>
                <Price cost={me ? researchCost(gameState, me.playerId) : RESEARCH_COST} size={20} />
                <p>
                    In the production phase, on a tile with your transporter. It needs no building.
                </p>
            </header>
            <ul class="subjects">
                {#each subjects as subject (subject)}<li>
                        <ResearchMark {subject} size={30} />
                    </li>{/each}
            </ul>
            <p class="upgrade">
                When you research trucks, rowboats, or steamers, you can improve factories for free
                that same turn, on tiles with your transporters: a wagon factory into a truck
                factory, or any boat factory into the new kind.
            </p>
        </section>
    </div>
</div>

<style>
    .lists {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
        gap: 0 34px;
    }

    section {
        padding-bottom: 20px;
    }

    header {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 2px 10px;
        align-items: end;
        padding-bottom: 7px;
    }

    h3 {
        margin: 0;
        font: 900 21px/1 var(--rb-cut);
    }

    header span {
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-quiet);
    }

    p {
        margin: 0;
        font-size: 15px;
        line-height: 1.15;
        color: var(--rb-quiet);
    }

    header p {
        grid-column: 1 / -1;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .work {
        display: grid;
        grid-template-columns: 42px minmax(0, 1fr) auto;
        gap: 2px 10px;
        align-items: center;
        padding: 7px 0;
        border-top: 1.5px solid var(--rb-board-low);
    }

    .work > :global(:first-child) {
        grid-row: span 2;
        align-self: start;
        justify-self: center;
        max-width: 42px;
        height: 42px;
    }

    .work > img {
        border: 1.5px solid var(--rb-ink);
        border-radius: 3px;
    }

    .work p {
        grid-column: 2 / -1;
    }

    b {
        font-size: 16.5px;
        font-weight: 800;
        line-height: 1.1;
    }

    .ore li {
        display: flex;
        gap: 10px;
        align-items: center;
        justify-content: space-between;
        min-height: 36px;
        border-top: 1.5px solid var(--rb-board-low);
        font-size: 15.5px;
        color: var(--rb-quiet);
    }

    .ore :global(.price) {
        color: var(--rb-ink);
    }

    .either {
        display: flex;
        gap: 7px;
        align-items: center;
    }

    .upgrade {
        padding-top: 10px;
    }

    .subjects {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
        gap: 8px 12px;
        padding-top: 9px;
        border-top: 1.5px solid var(--rb-board-low);
        font-size: 15.5px;
        color: var(--rb-quiet);
    }
</style>
