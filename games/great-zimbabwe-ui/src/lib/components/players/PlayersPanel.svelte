<script lang="ts">
    import { flip } from 'svelte/animate'
    import {
        CRAFTSMEN,
        GODS,
        GodId,
        SPECIALISTS,
        cattleOnCards,
        engaiIncome,
        incomeOf,
        technologyCard
    } from '@tabletop/great-zimbabwe'
    import { seatSettle } from '$lib/animators/seatSettle.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { empireName, godArt, specialistArt, technologyArt } from '$lib/utils/art.js'
    import { signed } from '$lib/utils/describe.js'
    import { pieceColors } from '$lib/utils/palette.js'
    import { cardKey } from '$lib/utils/powers.js'
    import Cattle from '../Cattle.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const settle = $derived(seatSettle(session.restoredSilently))

    const players = $derived.by(() => {
        const guestId = gameState.adoredGod(GodId.Yemoja)?.playerId
        return session.seats.map((seat) => {
            const { playerId } = seat
            const godId = gameState.godOf(playerId)
            return {
                ...seat,
                empire: empireName(session.colors.getPlayerColor(playerId)),
                onCards: cattleOnCards(gameState, playerId),
                income: incomeOf(gameState, playerId),
                fromEngai: engaiIncome(gameState, playerId),
                monuments: gameState.monuments
                    .filter((monument) => monument.playerId === playerId)
                    .map((monument) => ({
                        level: monument.level,
                        // Yemoja's player added the top level: their colour, inside the owner's.
                        guest:
                            guestId !== undefined && monument.guestLevels?.includes(monument.level)
                                ? pieceColors(session.colors.getPlayerColor(guestId))
                                : undefined
                    }))
                    .toSorted((a, b) => b.level - a.level),
                god: godId
                    ? {
                          id: godId,
                          name: GODS[godId].name,
                          art: godArt(godId),
                          power: GODS[godId].power,
                          cattle: gameState.adoredGod(godId)?.cattle ?? 0,
                          plaque: godId === GodId.Ekwensu ? (gameState.ekwensuPlaque ?? 0) : 0
                      }
                    : undefined,
                specialists: gameState.specialists
                    .filter((specialist) => specialist.playerId === playerId)
                    .map((specialist) => ({
                        id: specialist.id,
                        name: SPECIALISTS[specialist.id].name,
                        art: specialistArt(specialist.id),
                        cattle: specialist.cattle
                    })),
                technologies: gameState.technologiesOf(playerId).map((technology) => ({
                    cardId: technology.cardId,
                    craft: CRAFTSMEN[technologyCard(technology.cardId).type].name,
                    art: technologyArt(technology.cardId),
                    price: technology.price,
                    cattle: technology.cattle
                }))
            }
        })
    })
</script>

<div class="players">
    {#each players as player (player.playerId)}
        <section
            class="empire"
            class:active={player.active}
            data-testid="gz-player-{player.playerId}"
            animate:flip={settle}
        >
            <header>
                {#if player.plaque}<img class="plaque" src={player.plaque} alt="" />{/if}
                <div class="who">
                    <span class="name gz-display">{player.name}</span>
                    {#if player.empire}<span class="sub">{player.empire} Empire</span>{/if}
                    {#if player.god}<span class="sub adores">Adores <b>{player.god.name}</b></span
                        >{/if}
                </div>
                <div class="figure">
                    <span class="lead gz-display">
                        <span
                            class="points"
                            title="Victory points still needed to reach the VR, or held past it"
                            >{signed(player.margin)}<span class="unit">VP</span></span
                        >
                        <span class="cattle" title="Cattle in hand"
                            >{player.cattle}<span class="unit"><Cattle count="" /></span></span
                        >
                    </span>
                    <span class="under">{player.points} VP · VR {player.requirement}</span>
                </div>
            </header>
            <div class="gz-frieze"></div>
            <div class="facts">
                <span class="fact"
                    >Income <b>{player.income}</b>
                    {#if player.fromEngai > 0}<span class="plus">({player.fromEngai} Engai)</span
                        >{/if}</span
                >
                {#if player.onCards > 0}<span class="fact"
                        ><b><Cattle count={player.onCards} /></b> on cards</span
                    >{/if}
                <span class="fact monuments" title="Monument levels">
                    {#each player.monuments as monument, index (index)}
                        <span
                            class="disc"
                            class:guest={monument.guest !== undefined}
                            style:background={(monument.guest ?? player.colors).fill}
                            style:color={(monument.guest ?? player.colors).ink}
                            style:border-color={monument.guest
                                ? player.colors.fill
                                : player.colors.outline}>{monument.level}</span
                        >
                    {/each}
                </span>
            </div>
            {#if player.god || player.specialists.length > 0 || player.technologies.length > 0}
                <div class="cards">
                    {#if player.god}
                        {@const god = player.god}
                        <button
                            type="button"
                            class="card tall"
                            class:working={session.cardsAtWork.has(
                                cardKey({ kind: 'god', godId: god.id })
                            )}
                            aria-label="{god.name}, the god {player.name} adores"
                            onclick={() => (session.shownCard = { kind: 'god', godId: god.id })}
                        >
                            <img src={god.art} alt="" />
                            {#if god.cattle > 0}<span class="held"
                                    ><Cattle count={god.cattle} /></span
                                >{/if}
                            {#if god.plaque > 0}<span
                                    class="held plaque"
                                    title="On Ekwensu’s plaque, to pay for rituals"
                                    ><Cattle count={god.plaque} /></span
                                >{/if}
                        </button>
                    {/if}
                    {#each player.specialists as specialist (specialist.id)}
                        <button
                            type="button"
                            class="card tall"
                            class:working={session.cardsAtWork.has(
                                cardKey({ kind: 'specialist', id: specialist.id })
                            )}
                            aria-label="{specialist.name}, a specialist of {player.name}"
                            onclick={() =>
                                (session.shownCard = { kind: 'specialist', id: specialist.id })}
                        >
                            <img src={specialist.art} alt="" />
                            {#if specialist.cattle > 0}<span class="held"
                                    ><Cattle count={specialist.cattle} /></span
                                >{/if}
                        </button>
                    {/each}
                    {#each player.technologies as technology (technology.cardId)}
                        <button
                            type="button"
                            class="card wide"
                            aria-label="{technology.craft} technology of {player.name}"
                            onclick={() =>
                                (session.shownCard = {
                                    kind: 'technology',
                                    cardId: technology.cardId
                                })}
                        >
                            <img src={technology.art} alt="" />
                            {#if technology.price !== undefined}<span
                                    class="price"
                                    title="Price of the good"
                                    ><Cattle count={technology.price} /></span
                                >{/if}
                            {#if technology.cattle > 0}<span class="held"
                                    ><Cattle count={technology.cattle} /></span
                                >{/if}
                        </button>
                    {/each}
                </div>
            {/if}
        </section>
    {/each}
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 2px;
    }
    .empire {
        border: 2px solid var(--gz-edge);
        border-radius: 8px;
        background: var(--gz-earth);
        overflow: hidden;
    }
    .empire.active {
        border-color: var(--gz-ochre);
    }
    header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px 6px 6px;
    }
    .plaque {
        width: 44px;
        height: 44px;
        border-radius: 4px;
        object-fit: cover;
        flex-shrink: 0;
    }
    .who {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        line-height: 1.15;
    }
    .name {
        font-size: 19px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .sub {
        font-size: 12px;
        color: var(--gz-bone-dim);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .adores b {
        color: var(--gz-bone);
    }
    .figure {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        flex-shrink: 0;
        line-height: 1.1;
    }
    .lead {
        display: flex;
        align-items: baseline;
        gap: 10px;
        font-size: 30px;
        font-weight: 700;
        line-height: 1;
    }
    .points {
        color: var(--gz-ochre);
    }
    .cattle {
        color: var(--gz-bone);
    }
    /* What the figure counts, small beside it. */
    .unit {
        margin-left: 3px;
        font-size: 14px;
    }
    .cattle .unit :global(svg) {
        margin-left: 0;
    }
    .under {
        font-size: 12px;
        color: var(--gz-bone-dim);
    }
    .plus {
        font-size: 12px;
    }
    .facts {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 14px;
        align-items: center;
        padding: 6px 10px;
        font-size: 13px;
    }
    .fact {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: var(--gz-bone-dim);
    }
    .fact b {
        font-size: 15px;
        color: var(--gz-bone);
    }
    .monuments {
        gap: 3px;
        margin-left: auto;
    }
    .disc {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        border: 1.5px solid;
        border-radius: 50%;
        font-family: var(--gz-display);
        font-size: 13px;
        font-weight: 700;
    }
    .disc.guest {
        border-width: 3.5px;
        font-size: 12px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        padding: 0 10px 8px;
    }
    .card {
        position: relative;
        display: block;
        padding: 0;
        border-radius: 3px;
        overflow: hidden;
    }
    .card img {
        display: block;
        height: 58px;
        width: auto;
    }
    .card.wide img {
        height: 44px;
    }
    .card {
        cursor: pointer;
    }
    .working {
        outline: 3px solid var(--gz-ochre);
        outline-offset: 1px;
    }
    .price,
    .held {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: var(--gz-display);
        font-weight: 700;
        line-height: 1;
    }
    /* A tag in the card's corner, square so it is not taken for a monument's disc. */
    .price {
        right: 0;
        bottom: 0;
        gap: 2px;
        height: 19px;
        padding: 0 4px 0 5px;
        border-top-left-radius: 5px;
        background: #17110e;
        color: var(--gz-bone);
        font-size: 14px;
    }
    /* Cattle paid onto the card, to be collected with the revenues: in the card's middle, where
       no corner tag is. */
    .held {
        left: 50%;
        top: 50%;
        gap: 2px;
        height: 21px;
        padding: 0 4px;
        border-radius: 4px;
        background: var(--gz-ochre);
        color: var(--gz-ochre-ink);
        font-size: 14px;
        transform: translate(-50%, -50%);
    }
    /* Ekwensu's plaque pays for rituals and is never collected, so its cattle are not ochre. */
    .held.plaque {
        top: auto;
        bottom: 2px;
        background: var(--gz-bone);
        transform: translate(-50%, 0);
    }
    /* A technology keeps its price in one corner, so its cattle take the corner across. */
    .wide .held {
        left: 2px;
        top: 2px;
        transform: none;
    }
</style>
