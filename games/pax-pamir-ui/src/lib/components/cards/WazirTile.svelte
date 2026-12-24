<script lang="ts">
    import {
        REGION_NAMES,
        SPECIAL_ACTION_NAMES,
        SpecialAction,
        WAZIRS,
        cardName,
        wazirName,
        type Region
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { wazirPortraitArt } from '$lib/utils/art.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Pictogram from '../pieces/Pictogram.svelte'
    import RegionMark from '../pieces/RegionMark.svelte'

    // A Wazir beside the tableau of the ruler it belongs to. It is no card of the tableau, so it is
    // narrower and stands apart from those spies travel along.
    let {
        region,
        small = false,
        usable = false
    }: { region: Region; small?: boolean; usable?: boolean } = $props()

    const session = getGameSession()
    const { actions, regime } = $derived(WAZIRS[region])
    const hostId = $derived(
        session.gameState.wazirs?.find((wazir) => wazir.region === region)?.hostId
    )
    const choices = $derived(usable ? session.lentBy(region) : [])
    const inHand = $derived(session.lent?.wazir === region || session.special?.wazir === region)
    const plate = $derived(small ? 17 : 22)
    const regimeOf = (action: SpecialAction) =>
        action === SpecialAction.RegimeChange ? regime : undefined

    function liveChoice(action: SpecialAction) {
        const choice = choices.find((each) => each.action === action)
        return choice && !choice.problem ? choice : undefined
    }
</script>

<div
    class="tile"
    class:small
    class:chosen={inHand}
    class:receding={session.choosingCards && !inHand}
    data-wazir={region}
>
    <button
        type="button"
        class="cover"
        aria-label={wazirName(region)}
        onclick={() => (session.sheetWazir = region)}
    ></button>
    <span class="head">
        <Pictogram name="crown" size={small ? 12 : 15} />Wazir
    </span>
    <span class="picture" style:background-image="url({wazirPortraitArt(region)})"></span>
    <span class="name"><RegionMark {region} size={small ? 11 : 13} />{REGION_NAMES[region]}</span>
    <span class="foot">
        {#each actions as action (action)}
            {@const live = liveChoice(action)}
            {#if live && !session.choosingCards}
                <button
                    type="button"
                    class="use"
                    class:free={live.free}
                    title="{SPECIAL_ACTION_NAMES[action]}{live.free ? ', for free' : ''}"
                    aria-label="{SPECIAL_ACTION_NAMES[action]} with the {wazirName(region)}"
                    onclick={() => session.startLent({ action, wazir: region })}
                >
                    <ActionPlate {action} regime={regimeOf(action)} height={plate} />
                </button>
            {:else}
                <span
                    class:spent={hostId !== undefined}
                    title={hostId === undefined ? undefined : `Acted with ${cardName(hostId)}`}
                    ><ActionPlate {action} regime={regimeOf(action)} height={plate} /></span
                >
            {/if}
        {/each}
    </span>
</div>

<style>
    .tile {
        position: relative;
        display: grid;
        grid-template-rows: 18px 57px 25px 27px;
        width: 88px;
        flex-shrink: 0;
        border-radius: 3px;
        background: #efe9ee;
        color: var(--pp-ink);
        box-shadow: 0 0 0 1px #120c0e;
    }
    .tile.small {
        grid-template-rows: 15px 41px 25px 21px;
        width: 72px;
    }
    .cover {
        position: absolute;
        inset: 0;
        z-index: 1;
        border-radius: 3px;
        cursor: pointer;
    }
    .cover:hover {
        background: rgb(255 255 255 / 0.18);
    }
    .head {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        border-radius: 3px 3px 0 0;
        background: #67429a;
        color: #fff;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1;
    }
    .small .head {
        font-size: 11px;
    }
    .picture {
        background-position: center 18%;
        background-repeat: no-repeat;
        background-size: cover;
    }
    .name {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        font-size: 12.5px;
        font-weight: 700;
        letter-spacing: -0.05em;
        white-space: nowrap;
    }
    .small .name {
        gap: 2px;
        font-size: 10.5px;
        letter-spacing: -0.045em;
    }
    .foot {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        padding-bottom: 2px;
    }
    .use {
        position: relative;
        z-index: 2;
        display: inline-flex;
        margin: -3px;
        padding: 3px;
        border-radius: 5px;
        cursor: pointer;
    }
    .use::after {
        content: '';
        position: absolute;
        inset: -6px -2px;
    }
    .use:hover,
    .use.free {
        background: var(--pp-ink);
    }
    .spent {
        opacity: 0.3;
    }
    .chosen {
        box-shadow:
            0 0 0 1px #120c0e,
            0 0 0 4px var(--pp-ivory);
    }
    .receding::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 3px;
        background: rgb(29 22 25 / 0.5);
        pointer-events: none;
    }
</style>
