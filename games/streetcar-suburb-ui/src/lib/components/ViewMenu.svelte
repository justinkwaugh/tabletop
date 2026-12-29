<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Open until a tap elsewhere or Escape, so several choices can be changed in one go. Under the
    // board it opens upward; beside it, at the top of the panel, downward.
    let { drop = 'up' }: { drop?: 'up' | 'down' } = $props()

    const session = getGameSession()

    const GAP = 6

    type Icon = 'coordinates' | 'top' | 'through' | 'abstract' | 'pyramid'
    type Switch = {
        label: string
        icon: Icon
        pressed: () => boolean
        onToggle: () => void
    }
    const always: Switch[] = [
        {
            label: 'Coordinates',
            icon: 'coordinates',
            pressed: () => session.showCoordinates,
            onToggle: () => session.toggleCoordinates()
        },
        {
            label: 'Straight down',
            icon: 'top',
            pressed: () => session.topDownView,
            onToggle: () => session.toggleTopDownView()
        },
        {
            label: 'Lines through buildings',
            icon: 'through',
            pressed: () => session.linesThroughBuildings,
            onToggle: () => session.toggleLinesThroughBuildings()
        },
        {
            label: 'Discs and cubes',
            icon: 'abstract',
            pressed: () => session.boardStyle === 'abstract',
            onToggle: () =>
                session.setBoardStyle(session.boardStyle === 'abstract' ? 'town' : 'abstract')
        }
    ]
    const pyramids: Switch = {
        label: 'Cubes in pyramids',
        icon: 'pyramid',
        pressed: () => session.pyramids,
        onToggle: () => session.togglePyramids()
    }
    const switches = $derived(session.boardStyle === 'abstract' ? [...always, pyramids] : always)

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

{#snippet icon(name: Icon)}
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
        {:else if name === 'top'}
            <path d="M8 1.5 L13.6 4.75 V11.25 L8 14.5 L2.4 11.25 V4.75 Z"></path>
            <circle cx="8" cy="8" r="1.4" fill="currentColor"></circle>
        {:else if name === 'through'}
            <path d="M4 14 V2 H12 V14 Z"></path>
            <path d="M1 11 L15 5" stroke-dasharray="2.2 2.4"></path>
        {:else if name === 'pyramid'}
            <rect x="5.25" y="2.5" width="5.5" height="5.5"></rect>
            <rect x="2" y="8" width="5.75" height="5.5"></rect>
            <rect x="8.25" y="8" width="5.75" height="5.5"></rect>
        {:else}
            <circle cx="5" cy="10" r="3.2"></circle>
            <rect x="9" y="3" width="5" height="5"></rect>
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
            {/each}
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
        background: var(--sc-panel);
        box-shadow: var(--sc-control-shadow);
        color: var(--sc-ink-quiet);
    }

    .opener[aria-expanded='true'] {
        color: var(--sc-accent);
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
        border-radius: 6px;
        background: var(--sc-panel);
        box-shadow: var(--sc-panel-shadow);
        color: var(--sc-ink-quiet);
        font-size: 14px;
        letter-spacing: 0.02em;
        white-space: nowrap;
    }

    .list button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        border-radius: 4px;
        text-align: left;
    }

    @media (hover: hover) {
        .list button:hover {
            background: var(--sc-panel-hover);
            color: var(--sc-ink);
        }
    }

    .dot {
        width: 9px;
        height: 9px;
        margin-left: auto;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1.5px var(--sc-ink-quiet);
        opacity: 0.6;
    }

    .list button[aria-checked='true'] {
        color: var(--sc-ink);
    }

    .list button[aria-checked='true'] .dot {
        background: var(--sc-accent);
        box-shadow: none;
        opacity: 1;
    }
</style>
