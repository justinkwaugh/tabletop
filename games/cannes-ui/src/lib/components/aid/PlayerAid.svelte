<script lang="ts">
    import {
        CIGAR_COUNT,
        isParty,
        ITEMS,
        PEOPLE_PER_CIGAR,
        POPULARITY_MAX,
        POPULARITY_MIN,
        PRE_RELEASE_PROFIT,
        RODS_PER_PLAYER,
        RODS_PER_TURN,
        Role,
        SCHEDULE_DAYS,
        STORED_TILE_DAYS,
        type TileDefinition,
        tileDefinition,
        TILES_DRAWN,
        tilesInPlay
    } from '@tabletop/cannes'
    import { modal } from '@tabletop/frontend-components'
    import cigar from '$lib/images/cigar.webp'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Sticks from '../head/Sticks.svelte'
    import Icon from '../ui/Icon.svelte'
    import ItemArt from '../ui/ItemArt.svelte'
    import TileArt from '../ui/TileArt.svelte'

    const session = getGameSession()
    const { gameState } = $derived(session)

    interface Kind {
        tile: TileDefinition
        inPlay: number
        laid: number
    }

    const kindOf = ({ recipe, supply, role, face }: TileDefinition) =>
        role ?? recipe?.output ?? (supply ? `${supply.good} ${supply.amount}` : face)
    const kinds = $derived.by(() => {
        const laid = new Set(gameState.tiles.map(({ tileId }) => tileId))
        const kinds = new Map<string, Kind>()
        for (const tile of tilesInPlay(gameState.players.length)) {
            if (isParty(tile)) continue
            const known = kinds.get(kindOf(tile)) ?? { tile, inPlay: 0, laid: 0 }
            kinds.set(kindOf(tile), {
                ...known,
                inPlay: known.inPlay + 1,
                laid: known.laid + Number(laid.has(tile.id))
            })
        }
        return [...kinds.values()]
    })
    const suppliers = $derived(kinds.filter(({ tile }) => tile.supply))
    const industry = $derived(kinds.filter(({ tile }) => tile.recipe))
    const others = $derived(kinds.filter(({ tile }) => tile.role))
    const parties = $derived(
        tilesInPlay(gameState.players.length).filter(({ id }) => isParty(tileDefinition(id))).length
    )

    function close() {
        session.isAidOpen = false
    }
</script>

{#snippet line({ tile, inPlay, laid }: Kind)}
    <li>
        <TileArt tileId={tile.id} size={54} />
        <div>
            <b>{tile.name}</b>
            <small>{laid} of {inPlay} on the map</small>
        </div>
        <span class="deal">
            {#if tile.supply}
                {#each { length: tile.supply.amount } as _, index (index)}<ItemArt
                        item={tile.supply.good}
                        size={34}
                    />{/each}
            {:else if tile.recipe}
                {#each ITEMS as item (item)}{#each { length: tile.recipe.inputs[item] ?? 0 } as _, index (index)}<ItemArt
                            {item}
                            size={34}
                        />{/each}{/each}<Icon name="right" size={17} weight={3} /><ItemArt
                    item={tile.recipe.output}
                    size={40}
                />
            {:else if tile.role === Role.Golf}
                <ItemArt item={ITEMS[0]} size={34} count={PEOPLE_PER_CIGAR} /><Icon
                    name="right"
                    size={17}
                    weight={3}
                /><img src={cigar} width="64" height="12" alt="cigar" />
            {:else if tile.role === Role.Reviewer}
                <ItemArt item={ITEMS[1]} size={34} /><Icon name="right" size={17} weight={3} /><b
                    >+1</b
                >
            {:else}<b>+1 tile</b>{/if}
        </span>
    </li>
{/snippet}

{#if session.isAidOpen}
    <dialog
        aria-label="Player aid"
        {@attach modal}
        onclose={close}
        onclick={({ target, currentTarget }) => target === currentTarget && close()}
    >
        <div class="sheet">
            <Sticks />
            <header>
                <h2>Player aid</h2>
                <button type="button" aria-label="Close" onclick={close}
                    ><Icon name="close" size={22} /></button
                >
            </header>
            <div class="body">
                <section>
                    <h3>Your turn</h3>
                    <p>
                        Draw {TILES_DRAWN} tiles. Then lay two of them, or lay one, see to your network
                        and produce. Tiles you do not lay are discarded.
                    </p>
                    <h4>Network</h4>
                    <p>
                        Place up to {RODS_PER_TURN} rods a turn. Your first goes anywhere, the others
                        must join your network. When all {RODS_PER_PLAYER} are out, move them instead:
                        the network may not fall apart, not even for a moment.
                    </p>
                    <p>
                        Rods and cigars enter a party at an invitation only, and then reach all of
                        it. No party tile with an invitation on the side it shares may be laid
                        beside another. Cigars serve everybody and never touch a tile with a phone.
                    </p>
                    <p>
                        A phone line runs between all tiles with a phone: your rods at any of them
                        are one network. To use such a tile you need a rod on it.
                    </p>
                    <h4>Producing</h4>
                    <p>
                        Each supplier you reach delivers once a turn. Everything else works as often
                        as you have the goods. You keep {SCHEDULE_DAYS} things for your next turn.
                    </p>
                    <h4>Box office</h4>
                    <p>
                        Reach Cannes to release movies. All that you release together earn the same,
                        then each lowers its kind by 1, down to {POPULARITY_MIN}. The reviewer
                        raises a kind by 1 for a beer, up to {POPULARITY_MAX}.
                    </p>
                    {#if gameState.options.pirateShip}
                        <h4>Pirate ship</h4>
                        <p>
                            It lies at a party as long as there are two or more. Reach that party to
                            show a script, a star or a special effect for €{PRE_RELEASE_PROFIT} million.
                            Then the player to your left sends the ship to another party.
                        </p>
                    {/if}
                    {#if gameState.options.storedTiles}
                        <h4>Stored tiles</h4>
                        <p>
                            With a rod on the map you may store a tile instead of laying it. It
                            takes {STORED_TILE_DAYS} free days of your week until you lay it. You can
                            store one at a time.
                        </p>
                    {/if}
                    <h4>End of the game</h4>
                    <p>
                        The turn in which the last tile is laid or the {CIGAR_COUNT}th cigar is
                        placed is the final one. The most money wins. A tie goes to the tied player
                        who would have been next.
                    </p>
                </section>
                <section>
                    <h3>Film industry</h3>
                    <ul>
                        {#each industry as kind (kind.tile.id)}{@render line(kind)}{/each}
                    </ul>
                </section>
                <section>
                    <h3>Suppliers</h3>
                    <ul>
                        {#each suppliers as kind (kind.tile.id)}{@render line(kind)}{/each}
                    </ul>
                    <h3>Connections</h3>
                    <ul>
                        {#each others as kind (kind.tile.id)}{@render line(kind)}{/each}
                    </ul>
                    <p class="parties">The other {parties} tiles are parties.</p>
                </section>
            </div>
        </div>
    </dialog>
{/if}

<style>
    dialog {
        width: min(1080px, 100vw - 12px);
        max-width: none;
        height: min(790px, 100dvh - 24px);
        max-height: none;
        margin: auto;
        padding: 0;
        overflow: hidden;
        border: 3px solid var(--cn-film);
        border-radius: 6px;
        color: var(--cn-ink);
        background: var(--cn-table);
    }

    dialog::backdrop {
        background: rgb(16 14 15 / 72%);
    }

    .sheet {
        display: flex;
        flex-direction: column;
        height: 100%;
    }

    header {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        padding: 6px 6px 6px 18px;
        border-top: 2px solid var(--cn-light);
        color: var(--cn-light);
        background: var(--cn-slate);
    }

    header button {
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
    }

    header button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: -4px;
    }

    h2,
    h3 {
        margin: 0;
        font-family: var(--cn-title);
        font-weight: 400;
        line-height: 1.1;
    }

    h2 {
        font-size: 25px;
        color: var(--cn-gold);
    }

    h3 {
        margin-bottom: 7px;
        font-size: 21px;
    }

    ul + h3 {
        margin-top: 18px;
    }

    h4 {
        margin: 11px 0 1px;
        font-size: 17px;
        font-weight: 700;
    }

    p {
        margin: 0;
        font-size: 16px;
        line-height: 1.28;
    }

    p + p {
        margin-top: 5px;
    }

    .body {
        display: grid;
        flex: 1;
        grid-template-columns: repeat(auto-fit, minmax(min(310px, 100%), 1fr));
        gap: 20px 28px;
        align-content: start;
        min-height: 0;
        padding: 16px 18px 20px;
        overflow: auto;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: 10px;
        align-items: center;
        padding: 5px 0;
    }

    li + li {
        border-top: 1.5px solid var(--cn-paper-low);
    }

    li div {
        display: grid;
        line-height: 1.15;
    }

    b {
        font-size: 16px;
    }

    small {
        font-size: 14px;
        color: var(--cn-quiet);
    }

    .deal {
        display: flex;
        gap: 4px;
        align-items: center;
    }

    .parties {
        margin-top: 9px;
        color: var(--cn-quiet);
    }
</style>
