<script lang="ts">
    import { MachineState, type Phase } from '@tabletop/roads-and-boats'
    import { phaseArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ORDINALS } from '$lib/words/actionWords.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import Name from '../ui/Name.svelte'
    import Ground from './Ground.svelte'

    // Everybody sees who took which place, not only the player who chooses.
    let { slots, phase }: { slots: readonly (string | null)[]; phase: Phase } = $props()

    const session = getGameSession()
    const { order } = session
    const isSet = $derived(session.machineState === MachineState.SettingOrder)
</script>

<Ground label="Order of play">
    <div class="setting">
        <h2>
            <img src={phaseArt(phase)} alt="" />Order of play for {PHASE_NAMES[phase].toLowerCase()}
        </h2>
        {#if !isSet}
            <p>
                Everybody plays at the same time. A new order stops them while each player takes a
                place, for when it matters who lays bricks first.
            </p>
            <ol class="now">
                {#each session.gameState.inOrder() as { playerId }, place (playerId)}
                    <li><b>{place + 1}</b> <Name {playerId} /></li>
                {/each}
            </ol>
        {/if}
        {#if order.praying}
            <p>
                Leave the temple to choose your place in the order sooner. Keep praying to stay
                closer to it, which wins a tie at the end of the game.
            </p>
            <div class="answers">
                <button type="button" class="rb-button" onclick={() => order.pray(true)}
                    >Keep praying</button
                >
                <button type="button" class="rb-button" onclick={() => order.pray(false)}
                    >Leave the temple</button
                >
            </div>
        {/if}
        {#if isSet && !(order.praying && slots.every((taken) => taken === null))}
            <ol>
                {#each slots as playerId, slot (slot)}
                    <li>
                        <b>{slot + 1}</b>
                        {#if playerId}<Name {playerId} />
                        {:else if order.slots.includes(slot)}
                            <button
                                type="button"
                                class="rb-button"
                                onclick={() => order.takeSlot(slot)}>Play {ORDINALS[slot]}</button
                            >
                        {:else}<span class="free">Free</span>{/if}
                    </li>
                {/each}
            </ol>
        {/if}
    </div>
</Ground>

<style>
    .setting {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 12px 12px;
    }

    h2 {
        display: flex;
        align-items: center;
        gap: 7px;
        margin: 0;
        font-size: 17px;
        font-weight: 800;
        line-height: 1;
    }

    h2 img {
        height: 20px;
        filter: brightness(0);
    }

    p {
        margin: 0;
        font-size: 15.5px;
        line-height: 1.15;
    }

    .answers {
        display: flex;
        gap: 8px;
    }

    .answers button {
        flex: 1;
    }

    ol {
        display: grid;
        grid-template-rows: repeat(var(--rows, 3), auto);
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 6px 10px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 44px;
        font-size: 16px;
    }

    li b {
        flex: none;
        width: 16px;
        font: 900 21px/1 var(--rb-cut);
        text-align: center;
    }

    li button {
        flex: 1;
    }

    .now {
        display: flex;
        flex-wrap: wrap;
        gap: 7px 14px;
    }

    .now li {
        gap: 4px;
        min-height: 0;
    }

    .free {
        color: var(--rb-quiet);
    }
</style>
