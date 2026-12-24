<script lang="ts">
    import { EMPIRES, GIFTS, Mode, influence, type Empire } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Seat } from '$lib/model/session.svelte.js'
    import { portraitArt, starArt } from '$lib/utils/art.js'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import { roomText } from '$lib/utils/room.js'
    import BadalToken from '../pieces/BadalToken.svelte'
    import Cube from '../pieces/Cube.svelte'
    import EmpireFlag from '../pieces/EmpireFlag.svelte'
    import Pictogram from '../pieces/Pictogram.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'
    import Capabilities from './Capabilities.svelte'
    import Tableau from './Tableau.svelte'
    import WovenBand from './WovenBand.svelte'

    let { seat }: { seat: Seat } = $props()

    const session = getGameSession()
    const player = $derived(session.gameState.getPlayerState(seat.playerId))
    const color = $derived(session.colors.getPlayerColor(seat.playerId))
    const influences = $derived(
        session.declared
            ? EMPIRES.map((empire) => ({
                  empire,
                  count: influence(session.gameState, player, empire)
              }))
            : []
    )
    const favors = $derived(
        EMPIRES.filter((empire) => session.favors.get(empire) === seat.playerId)
    )
    const cubes = $derived(session.gameState.cubesLeft(seat.playerId))
    const stars = $derived(player.stars(Mode.Military))

    const FAVORS: Record<Empire, string> = {
        british:
            'British Favor: gain a rupee whenever a Leveraged card in any tableau is discarded or taken back',
        russian: 'Russian Favor: pay a rupee to eliminate one more unit in a campaign',
        afghan: 'Afghan Favor: marching without a road costs one rupee instead of two'
    }
</script>

<article class="rug" class:active={seat.active} data-player={seat.playerId}>
    <WovenBand color={seat.tones.face} />
    <header>
        <img class="portrait" src={portraitArt(color)} alt="" />
        <div class="who">
            <h3 title={seat.name}>
                <span>{seat.name}</span>
            </h3>
            <p class="loyal">
                {#if player.loyalty}
                    Loyal to <EmpireFlag empire={player.loyalty} size={15} named />
                {:else}
                    Choosing a loyalty
                {/if}
            </p>
        </div>
        <span class="purse">
            <Rupees count={session.rupeesOf(player.playerId)} size={21} />
            <span class="supplies">
                {#if player.badal !== undefined}
                    <span class="badal" title="Badal tokens, each good for one more star">
                        <BadalToken count={session.badalOf(seat.playerId)} size={17} />
                    </span>
                {/if}
                <span class="cubes" title="Cubes left in the supply">
                    <Cube playerId={seat.playerId} size={18} label="Cubes left" />{cubes}
                </span>
            </span>
        </span>
    </header>

    {#if influences.length > 0}
        <dl class="facts">
            <div class="influence">
                <dt>Influence</dt>
                <dd>
                    {#each influences as { empire, count } (empire)}
                        <span
                            class="count"
                            class:loyal={empire === player.loyalty}
                            class:none={count === 0}
                            style:background={count > 0 ? EMPIRE_COLORS[empire] : undefined}
                            title="Influence in the {empire} empire"
                        >
                            <Pictogram name={empire} size={14} />{count}
                        </span>
                    {/each}
                </dd>
            </div>
            <div>
                <dt>Gifts</dt>
                <dd>
                    {#each GIFTS as gift (gift)}
                        <span
                            class="gift"
                            title={player.gifts.includes(gift)
                                ? `Bought the gift for ${gift}`
                                : `Has not bought the gift for ${gift}`}
                        >
                            {gift}
                            {#if player.gifts.includes(gift)}
                                <Cube playerId={seat.playerId} size={19} />
                            {/if}
                        </span>
                    {/each}
                </dd>
            </div>
            <div>
                <dt>Stars</dt>
                <dd title="Military stars, which break ties">
                    <img src={starArt(Mode.Military)} alt="" />{stars}
                </dd>
            </div>
            <div>
                <dt>Shelter</dt>
                <dd title="Rupees safe from taxes">
                    <Pictogram name="shelter" size={16} />{player.taxShelter()}
                </dd>
            </div>
            {#if session.rules.nationBuilding}
                <div>
                    <dt>Points</dt>
                    <dd class="points" title="Victory points">{player.points}</dd>
                </div>
            {/if}
        </dl>
    {/if}

    {#each favors as empire (empire)}
        <p class="favor"><EmpireFlag {empire} size={14} /> {FAVORS[empire]}</p>
    {/each}
    {#if player.prizes.length > 0}
        <p class="favor">
            Loyalty {player.prizes.length === 1 ? 'Prize' : 'Prizes'}:
            {#each player.prizes as cardId, index (cardId)}{index > 0 ? ', ' : ''}<CardName
                    {cardId}
                    live
                />{/each}
        </p>
    {/if}

    <Capabilities playerId={player.playerId} />

    <h4>
        Hand <span>{roomText(player.hand.length, player.handSize())}</span>
    </h4>
    <div class="tiles">
        <Tableau playerId={player.playerId} hand small empty="No cards" />
    </div>
</article>

<style>
    .rug {
        border: 1px solid var(--pp-edge);
        background: var(--pp-wool);
        padding-bottom: 9px;
    }
    .rug.active {
        border-color: var(--pp-ivory);
    }
    header {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 8px 10px 6px;
    }
    .portrait {
        width: 46px;
        height: 46px;
        border-radius: 3px;
        object-fit: cover;
    }
    .who {
        flex: 1;
        min-width: 0;
    }
    h3 {
        display: flex;
        align-items: center;
        gap: 5px;
        margin: 0;
        font-size: 17px;
        font-weight: 700;
        line-height: 1.2;
    }
    h3 span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .loyal {
        margin: 1px 0 0;
        font-size: 14px;
        color: var(--pp-dim);
    }
    .loyal :global(.name) {
        color: var(--pp-ivory);
    }
    .purse {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        flex-shrink: 0;
        gap: 2px;
        font-variant-numeric: lining-nums tabular-nums;
    }
    .supplies {
        display: flex;
        gap: 9px;
    }
    .cubes {
        display: flex;
        align-items: center;
        gap: 5px;
        padding-left: 2px;
        font-size: 15.5px;
        color: var(--pp-dim);
    }
    .facts {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 5px 8px;
        margin: 0;
        padding: 2px 10px 6px;
    }
    dt {
        font-size: 12px;
        line-height: 1.2;
        color: var(--pp-dim);
    }
    dd {
        display: flex;
        align-items: center;
        gap: 3px;
        min-height: 21px;
        margin: 0;
        font-size: 15.5px;
        font-weight: 700;
        font-variant-numeric: lining-nums tabular-nums;
    }
    dd img {
        width: 16px;
        height: 16px;
    }
    .count {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 1px 6px;
        border-radius: 2px;
        color: #fff;
    }
    .count.none {
        color: var(--pp-dim);
        font-weight: 400;
    }
    .gift {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 21px;
        height: 21px;
        border: 1px solid var(--pp-edge);
        border-radius: 50%;
        font-size: 13px;
        color: var(--pp-dim);
    }
    .gift :global(svg) {
        position: absolute;
    }
    .favor {
        margin: 0 10px 5px;
        font-size: 13px;
        line-height: 1.35;
    }
    h4 {
        margin: 3px 10px 5px;
        font-size: 13.5px;
        font-weight: 700;
    }
    h4 span {
        margin-left: 4px;
        font-weight: 400;
        color: var(--pp-dim);
    }
    .tiles {
        --tile: calc((100% - 14px) / 3);
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        padding: 0 10px 4px;
    }
</style>
