<script lang="ts">
    import type { NationId } from '@tabletop/ur-1830-bc'
    import { NATIONS } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import NationCard from './board/NationCard.svelte'

    // A nation a player holds, named on their seal. Pressing it shows the nation's card: beside the
    // chip on a wide screen, as a sheet over the table on a phone.
    let { nationId }: { nationId: NationId } = $props()

    const session = getGameSession()
    const id = $props.id()
    let chip: HTMLButtonElement | undefined = $state()
    let top = $state(0)
    let left = $state(0)

    const CARD_WIDTH = 220
    const GAP = 6

    function place(event: ToggleEvent) {
        if (event.newState === 'closed') {
            // Esc can hide the card under the pointer, which never reports leaving it.
            const shown = session.spotlight
            if (shown && 'nationId' in shown && shown.nationId === nationId) {
                session.spotlight = undefined
            }
            return
        }
        if (!chip) return
        const rect = chip.getBoundingClientRect()
        left = Math.max(8, Math.min(rect.left, window.innerWidth - CARD_WIDTH - 8))
        top = rect.bottom + GAP
    }
</script>

<button
    bind:this={chip}
    type="button"
    class="chip"
    popovertarget="{id}-card"
    title="{NATIONS[nationId].name} pays {NATIONS[nationId].yield} SPL tribute a round"
    aria-label="{NATIONS[nationId].name} card, tribute {NATIONS[nationId].yield} SPL"
    >{NATIONS[nationId].name} <span class="tribute">+{NATIONS[nationId].yield}</span></button
>
<div
    id="{id}-card"
    class="pop"
    popover="auto"
    style:--top="{top}px"
    style:--left="{left}px"
    style:--width="{CARD_WIDTH}px"
    ontoggle={place}
>
    <NationCard
        gameState={session.gameState}
        {nationId}
        colorOf={(playerId) => session.colors.getPlayerColor(playerId)}
        nameOf={(playerId) => session.nameOf(playerId)}
        onSpotlight={(shown) => (session.spotlight = shown && { nationId: shown })}
    />
</div>

<style>
    .chip {
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        border-radius: 4px;
        padding: 0 6px;
        font: inherit;
        cursor: pointer;
    }
    .tribute {
        font-weight: 600;
        opacity: 0.75;
    }
    .chip:hover {
        text-decoration: underline;
        text-underline-offset: 2px;
    }
    .pop {
        position: fixed;
        inset: auto;
        top: var(--top);
        left: var(--left);
        width: var(--width);
        margin: 0;
        padding: 0;
        border: none;
        border-radius: 4px;
        background: none;
        overflow: visible;
        font-size: 12px;
        font-weight: 400;
        letter-spacing: normal;
        text-align: left;
        box-shadow: 0 0 0 2px rgba(28, 18, 12, 0.7);
    }
    .pop::backdrop {
        background: transparent;
    }
    /* On a phone the card is a sheet in the middle of the screen over a dimmed table. */
    @media (max-width: 640px) {
        .pop {
            inset: 0;
            width: min(280px, calc(100vw - 48px));
            height: fit-content;
            margin: auto;
        }
        .pop :global(.power) {
            font-size: 14px;
        }
        .pop::backdrop {
            background: rgba(20, 12, 8, 0.55);
        }
    }
</style>
