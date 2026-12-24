<script lang="ts">
    import {
        REGION_NAMES,
        SPECIAL_ACTION_NAMES,
        SpecialAction,
        WAZIRS,
        cardName,
        rulerOf,
        wazirIn,
        wazirName
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lentText } from '$lib/utils/cardText.js'
    import { wazirArt } from '$lib/utils/art.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Sheet from '../Sheet.svelte'
    import LentDeeds from './LentDeeds.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState)
    const region = $derived(session.sheetWazir)
    const holderId = $derived(
        region && session.declared ? rulerOf(state, region)?.playerId : undefined
    )
    const mine = $derived(holderId !== undefined && holderId === session.myPlayerId)
    const hostId = $derived(region ? wazirIn(state, region)?.hostId : undefined)
</script>

{#if region}
    {#snippet deeds()}<LentDeeds {region} />{/snippet}
    <Sheet
        title={wazirName(region)}
        width={660}
        testid="pp-wazir"
        onclose={() => (session.sheetWazir = undefined)}
        foot={mine && session.acting ? deeds : undefined}
    >
        <div class="columns">
            <img class="art" src={wazirArt(region)} alt="" />
            <div class="side">
                <p class="where">
                    {#if mine}
                        You rule {REGION_NAMES[region]}, so its Wazir serves you.
                    {:else if holderId}
                        {session.nameOf(holderId)} rules {REGION_NAMES[region]}, so its Wazir serves
                        them.
                    {:else}
                        Nobody rules {REGION_NAMES[region]}, so its Wazir serves no one.
                    {/if}
                </p>
                <p class="note">
                    Once a turn, a card in the ruler’s tableau can take one of these actions instead
                    of its own, and its stars set how much the action can do.
                    {#if hostId !== undefined}It has acted with {cardName(hostId)} this turn.{/if}
                </p>
                <h3>Actions</h3>
                <dl>
                    {#each WAZIRS[region].actions as action (action)}
                        <div>
                            <dt>
                                <ActionPlate
                                    {action}
                                    regime={action === SpecialAction.RegimeChange
                                        ? WAZIRS[region].regime
                                        : undefined}
                                    height={20}
                                />{SPECIAL_ACTION_NAMES[action]}
                            </dt>
                            <dd>{lentText(action, region)}</dd>
                        </div>
                    {/each}
                </dl>
            </div>
        </div>
    </Sheet>
{/if}

<style>
    .columns {
        display: grid;
        grid-template-columns: 250px minmax(0, 1fr);
        align-items: start;
        gap: 18px;
    }
    .art {
        display: block;
        width: 100%;
        border-radius: 7px;
    }
    .side {
        display: flex;
        flex-direction: column;
        gap: 9px;
        font-size: 14.5px;
        line-height: 1.4;
    }
    p,
    dl,
    dd {
        margin: 0;
    }
    .where {
        font-size: 16px;
    }
    .note,
    dd {
        color: var(--pp-dim);
    }
    h3 {
        margin: 3px 0 0;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--pp-edge);
        font-size: 15px;
        font-weight: 700;
    }
    dl {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    dt {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-bottom: 1px;
        font-weight: 700;
    }
    @media (max-width: 639px) {
        .columns {
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
        }
        .art {
            width: min(62vw, 34dvh);
            margin: 0 auto;
        }
    }
</style>
