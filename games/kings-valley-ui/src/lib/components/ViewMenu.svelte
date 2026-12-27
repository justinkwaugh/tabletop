<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { CellShape } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BOARD_STYLE_NAMES } from '$lib/board/looks.js'

    // Open until a tap elsewhere or Escape, so several choices can be changed in one go. Under the
    // board it opens upward; beside it, at the top of the panel, downward.
    let { drop = 'up' }: { drop?: 'up' | 'down' } = $props()

    const session = getGameSession()

    const GAP = 6

    type Icon = 'coordinates' | 'turn' | 'upright' | 'flat'
    const switches: {
        label: string
        icon: Icon
        shown: () => boolean
        pressed: () => boolean
        onToggle: () => void
    }[] = [
        {
            label: 'Coordinates',
            icon: 'coordinates',
            shown: () => true,
            pressed: () => session.showCoordinates,
            onToggle: () => session.toggleCoordinates()
        },
        {
            label: 'Turn board',
            icon: 'turn',
            shown: () => true,
            pressed: () => session.preferences.values.turned,
            onToggle: () => session.turnBoard()
        },
        {
            label: 'Stand board up',
            icon: 'upright',
            shown: () => session.view.shape === CellShape.Hex,
            pressed: () => session.uprightBoard,
            onToggle: () => session.toggleUprightBoard()
        },
        {
            label: 'Top-down view',
            icon: 'flat',
            shown: () => true,
            pressed: () => session.topDownView,
            onToggle: () => session.toggleTopDownView()
        }
    ]

    let open = $state(false)
    let opener: HTMLButtonElement

    // The list stands in the top layer, beside its button: there the board, whose zoomed and
    // composited layers iOS Safari may paint over a sibling, cannot draw over it, nor a panel that
    // scrolls clip it.
    const pop: Attachment<HTMLElement> = (node) => {
        const at = opener.getBoundingClientRect()
        const page = document.documentElement
        node.style.right = `${page.clientWidth - at.right}px`
        if (drop === 'down') node.style.top = `${at.bottom + GAP}px`
        else node.style.bottom = `${page.clientHeight - at.top + GAP}px`
        node.showPopover()
        const close = () => (open = false)
        window.addEventListener('resize', close)
        window.addEventListener('scroll', close, true)
        return () => {
            window.removeEventListener('resize', close)
            window.removeEventListener('scroll', close, true)
        }
    }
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

{#snippet icon(name: Icon | 'trident' | 'throne')}
    <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        {#if name === 'coordinates'}
            <path d="M2 13 L4.5 4 L7 13 M3 10 H6"></path>
            <path d="M10 6 L12 4 V13 M10 13 H14"></path>
        {:else if name === 'turn'}
            <path d="M13 8 A5 5 0 1 1 8 3 L11 3"></path>
            <path d="M9.5 1 L11.6 3 L9.5 5"></path>
        {:else if name === 'upright'}
            <path d="M8 1 L13.5 8 L8 15 L2.5 8 Z"></path>
        {:else if name === 'flat'}
            <rect x="1.5" y="2.5" width="13" height="11" rx="1"></rect>
        {:else if name === 'trident'}
            <path d="M1 6 Q4.5 3.5 8 6 T15 6"></path>
            <path d="M1 11 Q4.5 8.5 8 11 T15 11"></path>
        {:else}
            <path d="M2 12.5 H14 M2.5 12.5 L2 5 L5.5 8 L8 3.5 L10.5 8 L14 5 L13.5 12.5"></path>
        {/if}
    </svg>
{/snippet}

<div class="view-menu" {@attach closeOnTapOff}>
    <button
        type="button"
        class="opener"
        bind:this={opener}
        aria-label="View options"
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={() => (open = !open)}
    >
        <svg
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            aria-hidden="true"
        >
            <path d="M2 4 H14 M2 8 H14 M2 12 H14"></path>
            <circle cx="5" cy="4" r="1.6" fill="currentColor"></circle>
            <circle cx="11" cy="8" r="1.6" fill="currentColor"></circle>
            <circle cx="7" cy="12" r="1.6" fill="currentColor"></circle>
        </svg>
    </button>
    {#if open}
        <div class="list" role="menu" popover="manual" {@attach pop}>
            {#each switches as choice (choice.label)}
                {#if choice.shown()}
                    <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={choice.pressed()}
                        onclick={choice.onToggle}
                    >
                        {@render icon(choice.icon)}
                        <span>{choice.label}</span>
                        <span class="dot"></span>
                    </button>
                {/if}
            {/each}
            <button
                type="button"
                role="menuitem"
                class="board"
                onclick={() => session.nextBoardStyle()}
            >
                {@render icon(session.otherBoardStyle)}
                <span>{BOARD_STYLE_NAMES[session.otherBoardStyle]}</span>
            </button>
        </div>
    {/if}
</div>

<style>
    .view-menu {
        position: relative;
        display: flex;
        pointer-events: auto;
    }

    .opener {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 30px;
        border-radius: 999px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 2px var(--kv-inlay),
            var(--kv-stone-lift);
        color: var(--kv-ink-quiet);
    }

    .opener[aria-expanded='true'] {
        color: var(--kv-accent);
    }

    .list {
        position: fixed;
        inset: auto;
        margin: 0;
        border: 0;
        overflow: visible;
        display: flex;
        flex-direction: column;
        padding: 6px;
        border-radius: 4px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 3px #24201c,
            inset 0 0 0 4px var(--kv-inlay),
            var(--kv-stone-lift);
        color: var(--kv-ink-quiet);
        font-family: var(--kv-serif);
        font-size: 14px;
        letter-spacing: 0.02em;
        white-space: nowrap;
    }

    .list button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        border-radius: 2px;
        text-align: left;
    }

    @media (hover: hover) {
        .list button:hover {
            background: rgb(255 240 210 / 0.07);
            color: var(--kv-ink);
        }
    }

    .dot {
        width: 8px;
        height: 8px;
        margin-left: auto;
        transform: rotate(45deg);
        box-shadow: inset 0 0 0 1.5px var(--kv-ink-quiet);
        opacity: 0.6;
    }

    .list button[aria-checked='true'] {
        color: var(--kv-ink);
    }

    .list button[aria-checked='true'] .dot {
        background: var(--kv-accent);
        box-shadow: 0 0 0 2px #151311;
        opacity: 1;
    }

    .board {
        margin-top: 3px;
        border-top: 1px solid rgb(196 154 60 / 0.35);
        color: var(--kv-ink);
    }
</style>
