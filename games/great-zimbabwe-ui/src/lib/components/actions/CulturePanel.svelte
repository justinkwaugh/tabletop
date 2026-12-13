<script lang="ts">
    import {
        ANYANWU_LEVEL,
        CRAFTSMEN,
        CraftsmanBlock,
        GODS,
        MainAction,
        PRICES,
        RESOURCE_NAMES,
        SPECIALISTS,
        SpecialistId,
        technologyCard,
        type CraftsmanType
    } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import type { CraftsmanChoice } from '$lib/model/session.svelte.js'
    import { craftsmanArt, godArt, resourceArt, specialistArt, waterArt } from '$lib/utils/art.js'
    import { signed } from '$lib/utils/describe.js'
    import { pieceColors } from '$lib/utils/palette.js'
    import Cattle from '../Cattle.svelte'
    import PowerNote from '../cards/PowerNote.svelte'
    import PricesPanel from './PricesPanel.svelte'
    import RitualPanel from './RitualPanel.svelte'

    const session = getGameSession()
    const mine = $derived(pieceColors(session.colors.getPlayerColor(session.myPlayerId)))

    // The blocked tile the prompt explains, until the state shown or the tool changes.
    let explainedTile: CraftsmanType | 'monument' | undefined = $derived.by(() => {
        void session.gameState
        void session.tool
        return undefined
    })

    function withArticle(noun: string): string {
        return `${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`
    }

    function blockText(choice: CraftsmanChoice): string {
        const craftsman = CRAFTSMEN[choice.type]
        switch (choice.block) {
            case CraftsmanBlock.OtherAction:
                return 'You have done something else with this turn.'
            case CraftsmanBlock.NoTiles:
                return `All three ${craftsman.name.toLowerCase()} tiles are on the map.`
            case CraftsmanBlock.NoTechnology:
                return craftsman.grantedBy !== undefined
                    ? `Only ${GODS[craftsman.grantedBy].name}’s player places ${craftsman.name.toLowerCase()}s.`
                    : `Both ${craftsman.name.toLowerCase()} technologies are taken.`
            case CraftsmanBlock.Requirement:
                return 'Its technology would take your VR past 40.'
            case CraftsmanBlock.Cattle:
                return `A ${craftsman.name.toLowerCase()} costs ${craftsman.cost} cattle.`
            case CraftsmanBlock.NoPrimary:
                return craftsman.input
                    ? `Needs ${withArticle(CRAFTSMEN[craftsman.input].name.toLowerCase())} from before this turn.`
                    : ''
            case 'noSite':
                return craftsman.pair
                    ? 'No empty site has two kinds of unclaimed resource in reach.'
                    : `No empty site has unclaimed ${RESOURCE_NAMES[craftsman.resource].toLowerCase()} in reach.`
            default:
                return ''
        }
    }

    const prompt = $derived.by(() => {
        const type = session.craftsmanType
        switch (session.tool) {
            case Tool.Monument:
                return session.anotherMonument
                    ? 'Build a second monument, or end your turn.'
                    : 'Press a marked square to build there.'
            case Tool.Craftsman:
                if (session.placement) {
                    if (session.placement.newRequirement !== undefined) {
                        return `Set a price to place the ${CRAFTSMEN[session.placement.type].name.toLowerCase()}.`
                    }
                    return `Place the ${CRAFTSMEN[session.placement.type].name.toLowerCase()} here?`
                }
                return type
                    ? `Press a marked square for the ${CRAFTSMEN[type].name.toLowerCase()}.`
                    : ''
            case Tool.Shaman:
                return session.shamanCell === undefined
                    ? 'Press an empty square for the resource.'
                    : 'Choose the resource to lay here.'
            case Tool.Rain:
                return session.rainCell === undefined
                    ? 'Press the first of two squares for water.'
                    : 'Press a ringed square beside it to finish.'
            case Tool.God:
                return session.godInHand?.cardId !== undefined
                    ? 'Set a price to take the card.'
                    : `Press the monument to raise to level ${ANYANWU_LEVEL}.`
            default:
                break
        }
        if (explainedTile === 'monument' && session.monumentBlock !== undefined) {
            return session.monumentBlock
        }
        const choice = session.craftsmanChoices.find((each) => each.type === explainedTile)
        if (choice?.block !== undefined) return blockText(choice)
        if (session.mainAction === MainAction.Monument) {
            return session.canBuildMonument ? 'You may build another monument.' : 'End your turn.'
        }
        if (session.mainAction === MainAction.Craftsmen) {
            return 'You may place more craftsmen or raise prices.'
        }
        if (session.mainAction === MainAction.Raise) {
            if (session.canBuildMonument) {
                return session.raisable.size > 0
                    ? 'Raise another marked monument, or build the one Oya allows.'
                    : 'You may build the monument Oya allows.'
            }
            return session.raisable.size > 0
                ? 'Press another marked monument to raise it.'
                : 'End your turn.'
        }
        return session.raisable.size > 0
            ? 'Build, place craftsmen or raise a marked monument.'
            : 'Build a monument or place craftsmen.'
    })

    function pressMonument() {
        if (session.canBuildMonument) {
            explainedTile = undefined
            session.chooseMonumentTool()
        } else explainedTile = 'monument'
    }

    function pressCraftsman(choice: CraftsmanChoice) {
        if (choice.block === undefined) {
            explainedTile = undefined
            session.chooseCraftsman(choice.type)
        } else explainedTile = choice.type
    }

    const panel = $derived(
        session.tool === Tool.Raise ? 'ritual' : session.tool === Tool.Prices ? 'prices' : 'tray'
    )
    const inHand = $derived(
        session.placement !== undefined ||
            session.godInHand !== undefined ||
            session.shamanCell !== undefined ||
            session.rainCell !== undefined
    )
</script>

<div class="culture" data-testid="gz-culture">
    {#if panel === 'ritual'}
        <RitualPanel />
    {:else if panel === 'prices'}
        <PricesPanel />
    {:else}
        <div class="say">
            <p class="prompt" aria-live="polite">{prompt}</p>
            {#each session.turnNotes as note (note.key)}
                <PowerNote {note} />
            {/each}
        </div>
        <div class="stack">
            <div class="idle" class:away={inHand} inert={inHand}>
                <div class="tray" style:--gz-tiles={session.craftsmanChoices.length + 1}>
                    <button
                        type="button"
                        class="tile monument"
                        class:on={session.tool === Tool.Monument}
                        class:blocked={!session.canBuildMonument}
                        aria-pressed={session.tool === Tool.Monument}
                        onclick={pressMonument}
                    >
                        <span class="art">
                            <svg viewBox="0 0 40 40" aria-hidden="true">
                                <circle cx="20" cy="24" r="13" fill={mine.side}></circle>
                                <circle
                                    cx="20"
                                    cy="20"
                                    r="13"
                                    fill={mine.fill}
                                    stroke={mine.outline}
                                    stroke-width="1.5"
                                ></circle>
                            </svg>
                        </span>
                        <span class="label">Monument</span>
                        <span class="cost">free</span>
                    </button>
                    {#each session.craftsmanChoices as choice (choice.type)}
                        {@const craftsman = CRAFTSMEN[choice.type]}
                        <button
                            type="button"
                            class="tile"
                            class:on={session.craftsmanType === choice.type}
                            class:blocked={choice.block !== undefined}
                            aria-pressed={session.craftsmanType === choice.type}
                            aria-label="{craftsman.name}, {craftsman.cost} cattle, {choice.tilesLeft} left"
                            onclick={() => pressCraftsman(choice)}
                        >
                            {#if choice.newRequirement !== undefined}
                                <span class="vr">VR +{choice.newRequirement}</span>
                            {/if}
                            <span class="art">
                                <img src={craftsmanArt(choice.type, false)} alt="" />
                            </span>
                            <span class="label">{craftsman.name}</span>
                            <span class="cost"><Cattle count={signed(-craftsman.cost)} /></span>
                        </button>
                    {/each}
                </div>
                <div class="row">
                    {#each session.ownSpecialists as choice (choice.id)}
                        {@const specialist = SPECIALISTS[choice.id]}
                        <button
                            type="button"
                            class="gz-button quiet specialist"
                            class:on={choice.used > 0 || session.placingWith(choice.id)}
                            disabled={!choice.canUse || !session.canAct}
                            title={choice.block ?? specialist.power}
                            aria-label="{specialist.name}, {choice.used < choice.uses
                                ? `${specialist.cost} cattle`
                                : 'paid this turn'}"
                            onclick={() => session.workSpecialist(choice.id)}
                        >
                            <img src={specialistArt(choice.id)} alt="" />
                            {specialist.name}
                            {#if choice.used < choice.uses}
                                <span class="pay" class:short={!choice.canUse}
                                    ><Cattle count={signed(-specialist.cost)} /></span
                                >
                            {/if}
                            {#if choice.uses > 1 && choice.used > 0}
                                <span class="times">{choice.used} of {choice.uses}</span>
                            {/if}
                        </button>
                    {/each}
                    {#if session.canTakeCard}
                        <button
                            type="button"
                            class="gz-button quiet"
                            disabled={!session.canTakeAnyCard}
                            onclick={() => session.showCards()}>Take a card</button
                        >
                    {/if}
                    {#if session.pricing !== undefined}
                        <button
                            type="button"
                            class="gz-button quiet"
                            class:priced={session.priceNotes.length > 0}
                            class:on={session.tool === Tool.Prices}
                            aria-pressed={session.tool === Tool.Prices}
                            onclick={() => session.choosePricesTool()}
                        >
                            {#each session.priceNotes as note (note.key)}
                                <img src={note.art} alt={note.name} />
                            {/each}
                            Set prices</button
                        >
                    {/if}
                    <span class="spacer"></span>
                    <button
                        type="button"
                        class="gz-button warm"
                        disabled={!session.canAct}
                        onclick={() => session.endTurn()}>End turn</button
                    >
                </div>
            </div>
            {#if session.placement}
                {@const placement = session.placement}
                {@const craftsman = CRAFTSMEN[placement.type]}
                <div class="hand" data-testid="gz-placement-picker">
                    <div class="held">
                        <span class="art">
                            <img src={craftsmanArt(placement.type, false)} alt="" />
                        </span>
                        <span class="what">
                            <span class="name gz-display">{craftsman.name}</span>
                            <span class="costs">
                                <span class="cost"><Cattle count={signed(-craftsman.cost)} /></span>
                                {#if placement.newRequirement !== undefined}
                                    <span class="vr">VR +{placement.newRequirement}</span>
                                {/if}
                            </span>
                        </span>
                        {#if placement.newRequirement !== undefined}
                            <span class="ask" role="group" aria-labelledby="gz-ask-price">
                                <span id="gz-ask-price" class="asked"
                                    >Set the price of its goods</span
                                >
                                <span class="prices">
                                    {#each PRICES as price (price)}
                                        <button
                                            type="button"
                                            class="gz-button"
                                            disabled={!session.canAct}
                                            aria-label="{price} cattle"
                                            onclick={() => session.placeCraftsman(price)}
                                            ><Cattle count={price} /></button
                                        >
                                    {/each}
                                </span>
                            </span>
                        {:else}
                            <button
                                type="button"
                                class="gz-button"
                                disabled={!session.canAct}
                                onclick={() => session.placeCraftsman()}>Place here</button
                            >
                        {/if}
                    </div>
                    <p class="hint">
                        {placement.turnsInPlace
                            ? 'Press the tile again to turn it.'
                            : 'Press another marked square to move it.'}
                    </p>
                </div>
            {:else if session.godInHand}
                {@const god = session.godInHand}
                <div class="hand" data-testid="gz-god-in-hand">
                    <div class="held">
                        <span class="art card"><img src={godArt(god.godId)} alt="" /></span>
                        <span class="what">
                            <span class="name gz-display">{GODS[god.godId].name}</span>
                            <span class="costs">
                                <span class="vr">VR +{GODS[god.godId].requirement}</span>
                            </span>
                        </span>
                        {#if god.cardId !== undefined}
                            {@const craftsman = CRAFTSMEN[technologyCard(god.cardId).type]}
                            <span class="ask" role="group" aria-labelledby="gz-ask-god-price">
                                <span id="gz-ask-god-price" class="asked"
                                    >Set the price of a {craftsman.good.toLowerCase()}</span
                                >
                                <span class="prices">
                                    {#each PRICES as price (price)}
                                        <button
                                            type="button"
                                            class="gz-button"
                                            disabled={!session.canAct}
                                            aria-label="{price} cattle"
                                            onclick={() => session.takeGodAtPrice(price)}
                                            ><Cattle count={price} /></button
                                        >
                                    {/each}
                                </span>
                            </span>
                        {/if}
                    </div>
                </div>
            {:else if session.shamanCell !== undefined}
                <div class="hand" data-testid="gz-resource-picker">
                    <div class="held">
                        {#each session.shamanResources as choice (choice.resource)}
                            <button
                                type="button"
                                class="gz-button quiet resource"
                                disabled={choice.left === 0 || !session.canAct}
                                aria-label="{RESOURCE_NAMES[choice.resource]}, {choice.left} left"
                                onclick={() => session.layResource(choice.resource)}
                            >
                                <img src={resourceArt(choice.resource)} alt="" />
                                <span class="left">{choice.left} left</span>
                            </button>
                        {/each}
                    </div>
                    <p class="hint">Press another empty square to move it.</p>
                </div>
            {:else if session.rainCell !== undefined}
                <div class="hand" data-testid="gz-water-in-hand">
                    <div class="held">
                        <span class="art water"><img src={waterArt(true)} alt="" /></span>
                        <span class="what">
                            <span class="name gz-display">Water</span>
                            <span class="cost"
                                ><Cattle
                                    count={signed(-SPECIALISTS[SpecialistId.RainCeremony].cost)}
                                /></span
                            >
                        </span>
                    </div>
                </div>
            {/if}
        </div>
    {/if}
</div>

<style>
    .culture {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 7px 12px 9px;
    }
    .say {
        display: flex;
        flex-wrap: wrap;
        gap: 3px 16px;
        align-items: center;
        min-height: 26px;
    }
    .prompt {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.3;
    }
    .tray {
        display: grid;
        grid-template-columns: repeat(var(--gz-tiles, 8), minmax(0, 84px));
        gap: 5px;
        padding-top: 11px;
    }
    .tile {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        min-width: 0;
        padding: 4px 2px 3px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
        color: var(--gz-bone);
        cursor: pointer;
    }
    .tile.on {
        border-color: var(--gz-ochre);
        background: #4d3723;
    }
    .tile.blocked {
        opacity: 0.42;
    }
    .art {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 40px;
    }
    .art img,
    .art svg {
        height: 40px;
        width: auto;
        border-radius: 2px;
    }
    .vr {
        position: absolute;
        left: 50%;
        top: -14px;
        z-index: 1;
        transform: translateX(-50%);
        padding: 0 4px;
        border-radius: 4px;
        background: var(--gz-oxblood);
        color: var(--gz-bone);
        font-size: 11px;
        font-weight: 700;
        line-height: 15px;
        white-space: nowrap;
    }
    /* What is in hand takes the place of the tray and the turn's other buttons, at their exact
       height: the map never moves, nothing lies over it, and no other button can be hit by
       mistake. */
    .stack {
        display: grid;
    }
    .stack > * {
        grid-area: 1 / 1;
    }
    .away {
        visibility: hidden;
    }
    .idle {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }
    .hand {
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 9px;
    }
    .held {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .hand .art,
    .hand .art img {
        height: 56px;
    }
    .hand .water,
    .hand .water img {
        height: 36px;
    }
    .hint {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.2;
        color: var(--gz-bone-dim);
    }
    .what {
        display: flex;
        flex-direction: column;
        gap: 1px;
    }
    .name {
        font-size: 17px;
        line-height: 1.1;
        color: var(--gz-ochre);
    }
    .costs {
        display: flex;
        align-items: center;
        gap: 7px;
    }
    .hand .vr {
        position: static;
        transform: none;
    }
    /* The question and its answers are one block, so the label cannot drift from the buttons. */
    .ask {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-left: 14px;
    }
    .asked {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.15;
    }
    .prices {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
    }
    .prices .gz-button {
        min-width: 62px;
        min-height: 38px;
        padding: 4px 10px;
    }
    .resource {
        gap: 7px;
        padding: 4px 10px 4px 5px;
    }
    .resource img {
        width: 38px;
        height: 38px;
        border-radius: 3px;
    }
    .left {
        font-size: 13px;
        white-space: nowrap;
    }
    .label {
        max-width: 100%;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.15;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .cost {
        display: flex;
        align-items: center;
        gap: 2px;
        font-size: 11.5px;
        font-weight: 700;
        color: var(--gz-ochre);
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
    }
    .row .gz-button {
        min-height: 34px;
        padding: 4px 11px;
        font-size: 13px;
    }
    .specialist,
    .priced {
        padding-left: 4px;
    }
    .specialist img,
    .priced img {
        height: 26px;
        width: 26px;
        object-fit: cover;
        object-position: 50% 60%;
        border-radius: 3px;
    }
    .pay {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        color: var(--gz-ochre);
    }
    .specialist.on .pay {
        color: inherit;
    }
    /* A specialist paid this turn stays lit until the turn ends, pressable or not. */
    .specialist.on:disabled {
        opacity: 1;
        cursor: default;
    }
    .specialist.on .short {
        opacity: 0.45;
    }
    .times {
        font-weight: 600;
    }
    .spacer {
        flex: 1;
    }
    @media (max-width: 639px) {
        .culture {
            padding: 5px 6px 7px;
            gap: 5px;
        }
        .tray {
            grid-template-columns: repeat(var(--gz-tiles, 8), minmax(0, 1fr));
            gap: 3px;
        }
        .tile {
            padding: 3px 0 2px;
            border-width: 1.5px;
        }
        .art,
        .art img,
        .art svg {
            height: 32px;
        }
        .label {
            display: none;
        }
        .idle {
            gap: 5px;
        }
        .hand {
            gap: 8px;
        }
        .held {
            gap: 8px;
        }
        .hand .art,
        .hand .art img {
            height: 46px;
        }
        .hand .water,
        .hand .water img {
            height: 30px;
        }
        .hint {
            font-size: 12px;
        }
        .name {
            font-size: 14px;
        }
        .ask {
            gap: 2px;
            margin-left: auto;
        }
        .asked {
            font-size: 12px;
        }
        .prices {
            gap: 4px;
        }
        .prices .gz-button {
            min-width: 54px;
            min-height: 36px;
            padding: 3px 6px;
        }
        .resource {
            flex: 1;
            min-width: 0;
            gap: 6px;
            padding: 3px 4px;
        }
        .resource img {
            width: 34px;
            height: 34px;
        }
        .left {
            font-size: 12.5px;
        }
        .vr {
            top: -13px;
            padding: 0 3px;
            font-size: 10px;
            line-height: 14px;
        }
        .prompt {
            font-size: 12.5px;
        }
    }
</style>
