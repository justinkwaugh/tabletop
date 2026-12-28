<script lang="ts">
    import { MachineState, Phase } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ORDINALS } from '$lib/words/actionWords.js'
    import { PHASE_WORDS } from '$lib/words/landWords.js'
    import Home from '../ui/Home.svelte'
    import PlaceDisc from '../ui/PlaceDisc.svelte'
    import Ground from './Ground.svelte'

    // Everybody sees who took which place, not only the player who chooses.
    let { slots, phase }: { slots: readonly (string | null)[]; phase: Phase } = $props()

    const session = getGameSession()
    const { order } = session
    const isSet = $derived(session.machineState === MachineState.SettingOrder)
    const praying = $derived((session.gameState.setting?.asked.length ?? 0) > 0)

    const PLAY: Record<Phase, string> = {
        [Phase.Production]: 'produce',
        [Phase.Movement]: 'move',
        [Phase.Building]: 'build',
        [Phase.Wonder]: 'lay bricks'
    }

    const taken = (playerId: string, slot: number) =>
        `${session.getPlayerName(playerId)} plays ${ORDINALS[slot]}`
</script>

<Ground label="Order of play">
    <div class="setting">
        {#if !isSet}
            <h2>Order of play for {PHASE_WORDS[phase]}</h2>
            <p>
                Players {PLAY[phase]} in this order. If you ask for a new one, each player chooses a place
                again.
            </p>
            <ol class="now">
                {#each session.gameState.inOrder() as { playerId }, place (playerId)}
                    <li>
                        <PlaceDisc place={place + 1} {playerId} size={28} />
                        <b>{session.getPlayerName(playerId)}</b>
                    </li>
                {/each}
            </ol>
        {/if}
        {#if order.praying}
            <p>
                If you leave the temple, you choose your place sooner. If you keep praying, you stay
                closer to the temple, which breaks ties at the end of the game.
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
        {#if praying}
            <p class="row-of">At the temple, the closest first:</p>
            <ol class="now">
                {#each session.gameState.temple as playerId (playerId)}
                    <li class:leaves={session.gameState.setting?.leaving.includes(playerId)}>
                        <Home {playerId} size={26} />
                        <b>{session.getPlayerName(playerId)}</b>
                        {#if session.gameState.setting?.leaving.includes(playerId)}leaves{/if}
                    </li>
                {/each}
            </ol>
        {:else if isSet}
            <ol class="places">
                {#each slots as playerId, slot (slot)}
                    <li>
                        {#if playerId}
                            <span role="img" aria-label={taken(playerId, slot)}
                                ><PlaceDisc place={slot + 1} {playerId} /></span
                            >
                        {:else if order.slots.includes(slot)}
                            <button
                                type="button"
                                aria-label="Play {ORDINALS[slot]}"
                                onclick={() => order.takeSlot(slot)}
                                ><PlaceDisc place={slot + 1} /></button
                            >
                        {:else}
                            <span class="closed"><PlaceDisc place={slot + 1} /></span>
                        {/if}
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
        margin: 0;
        font-size: 17px;
        font-weight: 800;
        line-height: 1;
    }

    p {
        margin: 0;
        font-size: 15.5px;
        line-height: 1.15;
    }

    .row-of {
        margin-top: 4px;
        font-weight: 700;
    }

    .answers {
        display: flex;
        gap: 8px;
    }

    .answers button {
        flex: 1;
    }

    ol {
        display: flex;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .places {
        gap: 8px;
        justify-content: center;
        padding: 3px 0 4px;
    }

    .places:not(:has(> :nth-child(5))) {
        gap: 18px;
    }

    .places li {
        flex: 0 1 52px;
        min-width: 0;
    }

    .places :is(button, span) {
        display: block;
        border-radius: 50%;
    }

    button:not(.rb-button) {
        width: 100%;
        padding: 0;
        border: 0;
        background: var(--rb-ink);
        box-shadow: 2.5px 3px 0 var(--rb-ink);
        touch-action: manipulation;
    }

    button:not(.rb-button):active {
        translate: 0 1px;
    }

    button:not(.rb-button):focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }

    .closed {
        opacity: 0.55;
    }

    .now {
        flex-wrap: wrap;
        gap: 7px 16px;
    }

    .now li {
        display: flex;
        gap: 6px;
        align-items: center;
        min-width: 0;
        font-size: 16px;
    }

    .now b {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
