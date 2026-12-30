<script lang="ts">
    import {
        CRAFTSMAN_TILES_PER_TYPE,
        CRAFTSMEN,
        GODS,
        RESOURCE_NAMES,
        SPECIALISTS,
        availableTechnologyCard,
        heldTechnology,
        technologyCard,
        technologyRequirementFor,
        tilesLeft
    } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanArt, godArt, resourceArt, specialistArt } from '$lib/utils/art.js'
    import { signed } from '$lib/utils/describe.js'
    import Cattle from '../Cattle.svelte'
    import Holder from '../players/Holder.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const choosing = $derived(session.culture)

    const gods = $derived(
        session.godChoices.toSorted((a, b) => GODS[a.godId].name.localeCompare(GODS[b.godId].name))
    )

    const SUPPLY_SQUARE_PX = 14

    const technologies = $derived(
        session.craftsmanTypes.map((type) => {
            const craftsman = CRAFTSMEN[type]
            const me = session.myPlayerId
            const next = availableTechnologyCard(gameState, type)
            const holding = me !== undefined && heldTechnology(gameState, me, type) !== undefined
            return {
                type,
                name: craftsman.name,
                good: craftsman.good,
                resources: craftsman.pair ?? [craftsman.resource],
                pair: craftsman.pair !== undefined,
                input: craftsman.input,
                cost: craftsman.cost,
                victoryPoints: craftsman.victoryPoints,
                tilesLeft: tilesLeft(gameState, type),
                width: craftsman.width * SUPPLY_SQUARE_PX,
                height: craftsman.height * SUPPLY_SQUARE_PX,
                adds:
                    next && !holding
                        ? me !== undefined
                            ? technologyRequirementFor(gameState, me, next)
                            : next.requirement
                        : undefined,
                sellers: gameState.technologies
                    .filter((technology) => technologyCard(technology.cardId).type === type)
                    .map((technology) => ({
                        cardId: technology.cardId,
                        playerId: technology.playerId,
                        price: technology.price
                    }))
            }
        })
    )
</script>

{#if session.cardNote}
    <p class="note">{session.cardNote}</p>
{/if}
<h3 class="gz-display" data-section="gods">Gods</h3>
{#if session.godNote && !session.cardNote}
    <p class="note under">{session.godNote}</p>
{/if}
<ul class="grid">
    {#each gods as choice (choice.godId)}
        {@const god = GODS[choice.godId]}
        {@const mine = choice.ownerId !== undefined && choice.ownerId === session.myPlayerId}
        <li class:dim={!mine && (choice.ownerId !== undefined || (choosing && !choice.canTake))}>
            <img src={godArt(choice.godId)} alt="" />
            <div class="text">
                <span class="heading">
                    <span class="name gz-display">{god.name}</span>
                    <span class="vr">VR {signed(god.requirement)}</span>
                </span>
                <p>{god.power}</p>
                {#if choice.ownerId}
                    <span class="owner"
                        >Adored by <Holder playerId={choice.ownerId} size={20} /></span
                    >
                {:else if choice.canTake}
                    <button
                        type="button"
                        class="gz-button"
                        disabled={!session.canAct}
                        onclick={() => session.takeGod(choice.godId)}
                        >Adore · VR {choice.requirement}</button
                    >
                {:else if choice.block}
                    <span class="block">{choice.block}</span>
                {/if}
            </div>
        </li>
    {/each}
</ul>
<h3 class="gz-display" data-section="specialists">Specialists</h3>
<ul class="grid">
    {#each session.specialistChoices as choice (choice.id)}
        {@const specialist = SPECIALISTS[choice.id]}
        {@const mine = choice.ownerId !== undefined && choice.ownerId === session.myPlayerId}
        <li class:dim={!mine && (choice.ownerId !== undefined || (choosing && !choice.canUse))}>
            <img src={specialistArt(choice.id)} alt="" />
            <div class="text">
                <span class="heading">
                    <span class="name gz-display">{specialist.name}</span>
                    <span class="vr">VR {signed(specialist.requirement)}</span>
                </span>
                <p>{specialist.power}</p>
                {#if choice.ownerId && !mine}
                    <span class="owner"
                        >Taken by <Holder playerId={choice.ownerId} size={20} /></span
                    >
                {:else if choice.canUse}
                    <button
                        type="button"
                        class="gz-button"
                        disabled={!session.canAct}
                        onclick={() => session.workSpecialist(choice.id)}
                    >
                        {mine ? 'Use' : 'Take and use'} · <Cattle
                            count={signed(-specialist.cost)}
                        />
                    </button>
                {:else if choice.block}
                    <span class="block">{choice.block}</span>
                {:else if mine}
                    <span class="owner">Yours</span>
                {/if}
            </div>
        </li>
    {/each}
</ul>
<h3 class="gz-display" data-section="technologies">Technologies</h3>
<ul class="grid">
    {#each technologies as technology (technology.type)}
        <li class="craft">
            <span class="tile"><img src={craftsmanArt(technology.type, false)} alt="" /></span>
            <div class="text">
                <span class="heading">
                    <span class="name gz-display">{technology.name}</span>
                    {#if technology.adds !== undefined}
                        <span class="vr">VR +{technology.adds}</span>
                    {/if}
                </span>
                <span class="recipe">
                    {#if technology.pair}<span class="sign">2 of</span>{/if}
                    {#each technology.resources as resource (resource)}
                        <img src={resourceArt(resource)} alt={RESOURCE_NAMES[resource]} />
                    {/each}
                    {#if technology.input}
                        <span class="sign">+</span>
                        <img
                            class="input"
                            src={craftsmanArt(technology.input, false)}
                            alt={CRAFTSMEN[technology.input].good}
                        />
                    {/if}
                    <span class="sign">→</span>
                    {technology.good}
                </span>
                <span class="stats">
                    <span class="cost"><Cattle count={signed(-technology.cost)} /></span>
                    <span class="points">+{technology.victoryPoints} VP</span>
                    <span
                        class="supply"
                        role="img"
                        aria-label="{technology.tilesLeft} of {CRAFTSMAN_TILES_PER_TYPE} tiles left"
                        data-testid="gz-supply-{technology.type}"
                    >
                        {#each { length: CRAFTSMAN_TILES_PER_TYPE }, index (index)}
                            <img
                                class:placed={index >= technology.tilesLeft}
                                src={craftsmanArt(technology.type, false)}
                                alt=""
                                style:width="{technology.width}px"
                                style:height="{technology.height}px"
                            />
                        {/each}
                    </span>
                </span>
            </div>
            {#if technology.sellers.length > 0}
                <span class="sellers">
                    {#each technology.sellers as seller (seller.cardId)}
                        <button
                            type="button"
                            class="seller"
                            class:mine={seller.playerId === session.myPlayerId}
                            aria-label={seller.price === undefined
                                ? `${session.nameOf(seller.playerId)} has set no price for a ${technology.good.toLowerCase()}`
                                : `${session.nameOf(seller.playerId)} sells ${technology.good.toLowerCase()} at ${seller.price} cattle`}
                            onclick={() =>
                                (session.shownCard = {
                                    kind: 'technology',
                                    cardId: seller.cardId
                                })}
                        >
                            <Holder playerId={seller.playerId} size={18} />
                            {#if seller.price !== undefined}
                                <span class="price"><Cattle count={seller.price} /></span>
                            {/if}
                        </button>
                    {/each}
                </span>
            {/if}
        </li>
    {/each}
</ul>

<style>
    h3 {
        margin: 12px 0 6px;
        font-size: 17px;
        color: var(--gz-ochre);
    }

    .note {
        margin: 8px 0 0;
        font-size: 13px;
        color: var(--gz-bone-dim);
    }

    .note.under {
        margin: -2px 0 6px;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        gap: 10px;
        padding: 6px;
        border: 2px solid var(--gz-edge);
        border-radius: 7px;
        background: var(--gz-earth-high);
    }

    li.dim {
        opacity: 0.62;
    }

    li img {
        width: 78px;
        height: auto;
        align-self: flex-start;
        border-radius: 4px;
        flex-shrink: 0;
    }

    .text {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        flex: 1;
        min-width: 0;
    }

    .name {
        font-size: 18px;
        line-height: 1.1;
    }

    .text p {
        margin: 2px 0 4px;
        font-size: 13px;
        line-height: 1.3;
    }

    .owner,
    .block {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--gz-bone-dim);
    }

    .text .gz-button {
        margin-top: auto;
        min-height: 34px;
        font-size: 13px;
    }

    li.craft {
        display: grid;
        grid-template-columns: auto 1fr;
        align-items: center;
        gap: 5px 10px;
    }
    .tile {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 52px;
        height: 52px;
        flex-shrink: 0;
    }
    li.craft .tile img {
        width: auto;
        height: auto;
        max-width: 52px;
        max-height: 52px;
        align-self: center;
        border-radius: 3px;
    }

    .heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
    }
    .vr {
        flex-shrink: 0;
        padding: 0 5px;
        border-radius: 4px;
        background: var(--gz-oxblood);
        color: var(--gz-bone);
        font-size: 11.5px;
        font-weight: 700;
        line-height: 17px;
        white-space: nowrap;
    }
    .recipe {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 13.5px;
        font-weight: 600;
    }
    li.craft .recipe img {
        width: 22px;
        height: 22px;
        align-self: center;
        border-radius: 3px;
    }
    li.craft .recipe img.input {
        width: auto;
        max-width: 22px;
    }
    .sign {
        color: var(--gz-bone-dim);
    }
    .stats {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 10px;
        width: 100%;
        font-size: 12.5px;
        color: var(--gz-bone-dim);
    }
    .supply {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
    }
    li.craft .supply img {
        align-self: center;
        border-radius: 2px;
    }
    li.craft .supply img.placed {
        opacity: 0.22;
    }
    .cost,
    .price {
        display: inline-flex;
        align-items: center;
        gap: 2px;
    }
    .cost {
        font-weight: 700;
        color: var(--gz-bone);
    }
    .points {
        font-weight: 700;
        color: var(--gz-ochre);
    }
    .sellers {
        grid-column: 1 / -1;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
    }
    .seller {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        min-height: 28px;
        padding: 2px 4px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        font-size: 12.5px;
        font-weight: 700;
        cursor: pointer;
    }
    .seller.mine {
        border-color: var(--gz-ochre);
    }
    /* The price tag of the technology cards in the empires' panels. */
    .price {
        height: 19px;
        padding: 0 4px 0 5px;
        border-radius: 5px;
        background: #17110e;
        color: var(--gz-bone);
        font-family: var(--gz-display);
        font-size: 14px;
        line-height: 1;
    }
</style>
