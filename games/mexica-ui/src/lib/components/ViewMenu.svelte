<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Fret from './Fret.svelte'
    import type { Corner } from '$lib/board/corners.js'

    // At a free corner of the board, its list opening towards the middle and staying open while
    // options are changed; a tap anywhere else or Escape closes it. `onfullscreen` adds full
    // screen to the list, where there is no room for the board's own zoom controls.
    let { corner, onfullscreen }: { corner: Corner; onfullscreen?: () => void } = $props()

    const session = getGameSession()

    type Icon = 'flat' | 'costs'
    const options: { label: string; icon: Icon; checked: () => boolean; onToggle: () => void }[] = [
        {
            label: 'Top-down view',
            icon: 'flat',
            checked: () => session.flatBoard,
            onToggle: () => session.toggleFlatBoard()
        },
        {
            label: 'Move costs',
            icon: 'costs',
            checked: () => session.moveCosts,
            onToggle: () => session.toggleMoveCosts()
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
    // Added once, on the menu: adding a touch or wheel listener restyles the page in WebKit
    // (docs/phone-rendering.md). Without it the board's pan takes a swipe on the list.
    const keepMenuTouches: Attachment<HTMLElement> = (menu) => {
        const keep = (event: Event) => {
            if (event.target instanceof Element && event.target.closest('.list')) {
                event.stopPropagation()
            }
        }
        const kinds = ['touchstart', 'touchmove', 'touchend', 'wheel'] as const
        for (const kind of kinds) menu.addEventListener(kind, keep, { passive: true })
        return () => {
            for (const kind of kinds) menu.removeEventListener(kind, keep)
        }
    }
    // On a short board (a phone held sideways) the list scrolls rather than run off it.
    const fitToBoard: Attachment<HTMLElement> = (list) => {
        const fit = () => {
            const menu = list.parentElement
            const board = menu?.offsetParent
            if (!menu || !board) return
            const [button, edges] = [menu.getBoundingClientRect(), board.getBoundingClientRect()]
            const room = Math.max(button.top - edges.top, edges.bottom - button.bottom)
            list.style.maxHeight = `${Math.max(room - 10, 0)}px`
        }
        fit()
        window.addEventListener('resize', fit)
        return () => window.removeEventListener('resize', fit)
    }
</script>

<!-- The board's square, an arrow running round its corner one way or the other. -->
{#snippet turnButton(way: 1 | -1)}
    <button
        type="button"
        role="menuitem"
        class="way"
        aria-label={way === 1 ? 'Turn board clockwise' : 'Turn board anticlockwise'}
        onclick={() => session.turnBoard(way)}
    >
        <svg viewBox="-8 -8 16 16" width="16" height="16" aria-hidden="true">
            <path
                d="M 5.33 -2 V -3.33 A 1.33 1.33 0 0 0 4 -4.67 H 0 M 2 -6.67 L 0 -4.67 L 2 -2.67 M 5.33 0.67 V 4 A 1.33 1.33 0 0 1 4 5.33 H -4 A 1.33 1.33 0 0 1 -5.33 4 V -3.33 A 1.33 1.33 0 0 1 -4 -4.67 H -2.67"
                class="line"
                transform={way === 1 ? 'scale(-1 1)' : undefined}
            ></path>
        </svg>
    </button>
{/snippet}

{#snippet iconOf(icon: Icon)}
    <svg viewBox="-8 -8 16 16" width="16" height="16" aria-hidden="true">
        {#if icon === 'flat'}
            <rect x="-6" y="-6" width="12" height="12" class="line"></rect>
            <path d="M -6 0 H 6 M 0 -6 V 6" class="line"></path>
        {:else if icon === 'costs'}
            <text y="3" text-anchor="middle" class="glyph">AP</text>
        {/if}
    </svg>
{/snippet}

<div class="view-menu {corner}" {@attach closeOnTapOff} {@attach keepMenuTouches}>
    <button
        type="button"
        class="opener"
        aria-label="View options"
        aria-haspopup="menu"
        aria-expanded={open}
        onclick={() => (open = !open)}
    >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M2 4 H14 M2 8 H14 M2 12 H14" class="line"></path>
            <circle cx="5" cy="4" r="1.7" fill="currentColor"></circle>
            <circle cx="11" cy="8" r="1.7" fill="currentColor"></circle>
            <circle cx="7" cy="12" r="1.7" fill="currentColor"></circle>
        </svg>
    </button>
    {#if open}
        <div class="list" role="menu" aria-label="View options" {@attach fitToBoard}>
            <div class="frieze"><Fret height={8} /></div>
            {#each options as option (option.label)}
                <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={option.checked()}
                    onclick={option.onToggle}
                >
                    <span class="icon">{@render iconOf(option.icon)}</span>
                    <span class="label">{option.label}</span>
                    <span class="bead"></span>
                </button>
            {/each}
            {#if onfullscreen}
                <button
                    type="button"
                    role="menuitem"
                    onclick={() => {
                        open = false
                        onfullscreen()
                    }}
                >
                    <span class="icon"
                        ><svg viewBox="-8 -8 16 16" width="16" height="16" aria-hidden="true"
                            ><path
                                d="M-6 -2.5V-6H-2.5M2.5 -6H6V-2.5M6 2.5V6H2.5M-2.5 6H-6V2.5"
                                class="line"
                            ></path></svg
                        ></span
                    >
                    <span class="label">Full screen</span>
                </button>
            {/if}
            <div class="turn">
                {@render turnButton(-1)}
                <span>Turn board</span>
                {@render turnButton(1)}
            </div>
        </div>
    {/if}
</div>

<style>
    /* GameTable.svelte places it, at the corner it is given. */
    .view-menu {
        position: absolute;
        z-index: 10;
        display: flex;
        pointer-events: auto;
    }

    .opener {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 38px;
        height: 36px;
        border-radius: 7px;
        color: var(--mx-on-water);
        background: var(--mx-water-deep);
    }

    .opener svg {
        width: 20px;
        height: 20px;
    }

    .opener[aria-expanded='true'] {
        box-shadow: inset 0 0 0 2px var(--mx-on-water);
    }

    .list {
        position: absolute;
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        padding: 0 4px 4px;
        border: 3px solid var(--mx-brick);
        border-radius: 7px;
        background: var(--mx-plaster) var(--mx-plaster-image) 0 0 / 320px;
        color: var(--mx-ink-quiet);
        font-size: 16px;
        font-weight: 700;
        white-space: nowrap;
        /* iOS WebKit painted a list hanging outside its button under the board's own layer
           (the wrapper's translate3d); a layer of its own keeps it above the board. */
        will-change: transform;
    }

    .top-left .list,
    .top-right .list {
        top: calc(100% + 6px);
    }

    .bottom-left .list,
    .bottom-right .list {
        bottom: calc(100% + 6px);
    }

    .top-left .list,
    .bottom-left .list {
        left: 0;
    }

    .top-right .list,
    .bottom-right .list {
        right: 0;
    }

    .frieze {
        flex-shrink: 0;
        margin: 0 -4px 4px;
        padding: 3px 0;
        background: var(--mx-brick);
        color: rgb(255 240 225 / 0.6);
    }

    .list button {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 9px;
        padding: 6px 8px;
        border-radius: 6px;
    }

    .list button[aria-checked='true'] {
        color: var(--mx-ink);
    }

    @media (hover: hover) {
        .list button:hover {
            background: var(--mx-panel-hover);
        }
    }

    .turn {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 4px;
        margin-top: 2px;
        padding-top: 4px;
        border-top: 1px solid var(--mx-panel-rule);
        color: var(--mx-ink);
    }

    .turn span {
        flex: 1;
        text-align: center;
    }

    .list button.way {
        padding: 6px 10px;
    }

    .icon {
        display: flex;
        width: 18px;
        justify-content: center;
    }

    /* Off, an empty socket; on, a turquoise bead. */
    .bead {
        width: 11px;
        height: 11px;
        margin-left: auto;
        border-radius: 50%;
        background: var(--mx-panel-rule);
        box-shadow: inset 0 1px 2px rgb(48 36 22 / 0.45);
    }

    .list button[aria-checked='true'] .bead {
        background: var(--mx-toggle-on);
        box-shadow: 0 0 0 1px #075a70;
    }

    .label {
        margin-right: 14px;
    }

    svg :global(.line) {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .glyph {
        fill: currentColor;
        font-size: 8px;
        font-weight: 800;
    }
</style>
