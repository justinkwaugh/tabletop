<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The board's view options in one menu over its corner, so only its button covers the
    // board. It stays open while options are changed, closing on a tap anywhere else or Escape.
    // Turning the board takes a row of its own, a button each way round.
    let { opens = 'up' }: { opens?: 'up' | 'down' } = $props()

    const session = getGameSession()

    type Icon = 'coordinates' | 'territory' | 'room' | 'dust' | 'flat'
    const options: { label: string; icon: Icon; checked: () => boolean; onToggle: () => void }[] = [
        {
            label: 'Coordinates',
            icon: 'coordinates',
            checked: () => session.showCoordinates,
            onToggle: () => session.toggleCoordinates()
        },
        {
            label: 'Territory',
            icon: 'territory',
            checked: () => session.showTerritory,
            onToggle: () => session.toggleTerritory()
        },
        {
            label: 'Room badges',
            icon: 'room',
            checked: () => session.showRoom,
            onToggle: () => session.toggleRoom()
        },
        {
            label: 'Red dust',
            icon: 'dust',
            checked: () => session.redDust,
            onToggle: () => session.toggleRedDust()
        },
        {
            label: 'Top-down view',
            icon: 'flat',
            checked: () => session.flatBoard,
            onToggle: () => session.toggleFlatBoard()
        }
    ]

    let open = $state(false)
    const closeOnTapOff: Attachment<HTMLElement> = (node) => {
        const away = (event: PointerEvent) => {
            if (!(event.target instanceof Node) || !node.contains(event.target)) open = false
        }
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') open = false
        }
        window.addEventListener('pointerdown', away, true)
        window.addEventListener('keydown', escape)
        return () => {
            window.removeEventListener('pointerdown', away, true)
            window.removeEventListener('keydown', escape)
        }
    }
</script>

{#snippet toggle(option: (typeof options)[number])}
    <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={option.checked()}
        onclick={option.onToggle}
    >
        {@render iconOf(option.icon)}
        <span>{option.label}</span>
        <span class="dot"></span>
    </button>
{/snippet}

<!-- A quarter turn round, anticlockwise or clockwise. -->
{#snippet turnButton(way: 1 | -1)}
    <button
        type="button"
        role="menuitem"
        class="way"
        aria-label={way === 1 ? 'Turn board 90° clockwise' : 'Turn board 90° anticlockwise'}
        onclick={() => session.turnBoard(way)}
    >
        <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
            <g transform={way === 1 ? undefined : 'translate(18 0) scale(-1 1)'}>
                <path d="M14 8 A5 5 0 1 1 9 3 L12 3" class="line"></path>
                <path d="M10.5 1 L12.6 3 L10.5 5" class="line"></path>
            </g>
        </svg>
    </button>
{/snippet}

{#snippet iconOf(icon: Icon)}
    <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
        {#if icon === 'coordinates'}
            <text x="9" y="12" text-anchor="middle" class="glyph">A1</text>
        {:else if icon === 'territory'}
            <!-- Two regions of squares, one tinted. -->
            <rect x="1.5" y="2" width="6.5" height="12" rx="1.2" fill="currentColor" opacity="0.45"
            ></rect>
            <rect x="10" y="2" width="6.5" height="12" rx="1.2" class="line"></rect>
        {:else if icon === 'room'}
            <!-- A badge with its count. -->
            <circle cx="9" cy="8" r="6.5" class="line"></circle>
            <text x="9" y="11.5" text-anchor="middle" class="glyph">9</text>
        {:else if icon === 'dust'}
            <!-- A struck square: a crater cracked across, dusted at its point. -->
            <circle cx="9" cy="8" r="6" class="line"></circle>
            <path d="M9 2 L9 5 M14.2 5 L11.6 6.5 M14.2 11 L11.6 9.5 M3.8 11 L6.4 9.5" class="line"
            ></path>
            <circle cx="9" cy="8" r="2.6" fill="currentColor"></circle>
        {:else}
            <!-- The board seen from straight above, its diagonals crossing. -->
            <path d="M3 2 H15 V14 H3 Z M3 2 L15 14 M15 2 L3 14" class="line"></path>
        {/if}
    </svg>
{/snippet}

<div class="view-menu" {@attach closeOnTapOff}>
    <button
        type="button"
        class="opener"
        aria-label="View options"
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={() => (open = !open)}
    >
        <!-- Three sliders. -->
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M2 4 H14 M2 8 H14 M2 12 H14" class="line"></path>
            <circle cx="5" cy="4" r="1.6" fill="currentColor"></circle>
            <circle cx="11" cy="8" r="1.6" fill="currentColor"></circle>
            <circle cx="7" cy="12" r="1.6" fill="currentColor"></circle>
        </svg>
    </button>
    {#if open}
        <div class="list" class:down={opens === 'down'} role="menu">
            {#each options as option (option.label)}
                {@render toggle(option)}
            {/each}
            <div class="turn">
                {@render turnButton(-1)}
                <span>Turn board 90°</span>
                {@render turnButton(1)}
            </div>
        </div>
    {/if}
</div>

<style>
    /* The board's pale stone on a ledge, as the prompt's lintel. */
    .view-menu {
        --stone-edge:
            inset 0 0 0 1px rgb(60 50 30 / 0.35), inset 0 1px 0 rgb(255 250 230 / 0.45),
            0 2px 0 #6d6350, 0 3px 6px rgb(10 15 5 / 0.35);
        position: relative;
        display: flex;
    }

    .opener {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 32px;
        border-radius: 4px;
        background: var(--amazons-slab);
        box-shadow: var(--stone-edge);
        color: var(--amazons-ink-quiet);
    }

    .opener[aria-expanded='true'] {
        color: var(--amazons-ink);
        box-shadow:
            inset 0 0 0 1.5px var(--amazons-toggle-on),
            0 2px 0 #6d6350,
            0 3px 6px rgb(10 15 5 / 0.35);
    }

    .list {
        font-family: var(--amazons-inscription);
        letter-spacing: 0.03em;
        position: absolute;
        right: 0;
        bottom: calc(100% + 4px);
        display: flex;
        flex-direction: column;
        padding: 4px;
        border-radius: 4px;
        background: var(--amazons-slab);
        box-shadow: var(--stone-edge);
        color: var(--amazons-ink-quiet);
        font-size: 14px;
        white-space: nowrap;
        /* The board moves on a layer of its own (the wrapper's translate3d). iOS WebKit painted
           this list, which hangs outside its button's box, into the page beneath that layer, so
           the board covered it; a layer of its own keeps it in paint order above the board. It
           is only menu-sized. */
        will-change: transform;
    }

    .list.down {
        top: calc(100% + 4px);
        bottom: auto;
    }

    .list button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        border-radius: 5px;
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .opener:hover {
            background:
                linear-gradient(rgb(60 45 20 / 0.1), rgb(60 45 20 / 0.1)), var(--amazons-slab);
        }

        .list button:hover {
            background: rgb(60 45 20 / 0.1);
        }
    }

    .turn {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 2px 0;
    }

    /* An action, not a setting: in full ink. */
    .turn {
        color: var(--amazons-ink);
    }

    .turn span {
        flex: 1;
        text-align: center;
    }

    .list button.way {
        padding: 4px 6px;
    }

    /* Off, the coin's empty socket cut in the stone. */
    .dot {
        width: 10px;
        height: 10px;
        margin-left: auto;
        margin-right: -1px;
        border-radius: 999px;
        background: rgb(60 45 20 / 0.18);
        box-shadow:
            inset 0 1px 1.5px rgb(40 25 5 / 0.55),
            0 1px 0 rgb(255 250 230 / 0.5);
    }

    .list button[aria-checked='true'] {
        color: var(--amazons-ink);
    }

    /* On, a gold coin. */
    .list button[aria-checked='true'] .dot {
        width: 10px;
        height: 10px;
        margin-right: -1px;
        background: radial-gradient(circle at 35% 35%, #fff1bd 0 18%, var(--amazons-gold) 45%);
        box-shadow: 0 0 0 1px var(--amazons-gold-shade);
    }

    svg :global(.line) {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    /* A book face's figures: the inscription's 1 reads as I. */
    .glyph {
        font-family: Georgia, 'Times New Roman', serif;
        fill: currentColor;
        font-size: 8.5px;
        font-weight: 700;
    }
</style>
