<script lang="ts">
    import { Popover } from 'flowbite-svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { changeView, prepareViewChange } from '$lib/board/viewChange.js'
    import OverlayToggle from './OverlayToggle.svelte'

    // The view options changed less often than the angle and turn of the board, under one button.
    // The list stays open while they are changed; a tap anywhere else or Escape closes it.
    const session = getGameSession()
    const uid = $props.id()
    const openerId = `view-menu-${uid}`

    let open = $state(false)

    type Option = {
        label: string
        icon: 'coordinates' | 'shaped' | 'points'
        checked: boolean
        onPrepare?: () => void
        onToggle: () => void
    }
    const options: Option[] = $derived([
        {
            label: 'Coordinates',
            icon: 'coordinates',
            checked: session.showCoordinates,
            onToggle: () => session.toggle('showCoordinates')
        },
        {
            label: 'Shaped pieces',
            icon: 'shaped',
            checked: !session.squarePieces,
            onPrepare: () => prepareViewChange(session, 'shapedPieces'),
            onToggle: () => changeView(session, 'shapedPieces')
        },
        {
            label: 'On the points',
            icon: 'points',
            checked: session.onPoints,
            onPrepare: () => prepareViewChange(session, 'onPoints'),
            onToggle: () => changeView(session, 'onPoints')
        }
    ])
</script>

{#snippet iconOf(icon: Option['icon'])}
    <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
        {#if icon === 'coordinates'}
            <text y="3.5" text-anchor="middle" class="glyph">A1</text>
        {:else if icon === 'shaped'}
            <!-- The maple stones' trapezoid. -->
            <path d="M -6.5 4.5 H 6.5 L 3.5 -4.5 H -3.5 Z" class="line"></path>
        {:else}
            <!-- Two lines crossing, the board's diamond inlaid where they meet. -->
            <path d="M -6.5 0 H 6.5 M 0 -6.5 V 6.5" class="line thin"></path>
            <path d="M 0 -3.2 L 3.2 0 L 0 3.2 L -3.2 0 Z" class="dot"></path>
        {/if}
    </svg>
{/snippet}

<OverlayToggle id={openerId} label="View options" title="View options" expanded={open}>
    <!-- Three sliders. -->
    <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true">
        <path d="M -6 -4 H 6 M -6 0 H 6 M -6 4 H 6" class="line thin"></path>
        <circle cx="-2.5" cy="-4" r="1.7" class="dot"></circle>
        <circle cx="2.5" cy="0" r="1.7" class="dot"></circle>
        <circle cx="-1" cy="4" r="1.7" class="dot"></circle>
    </svg>
</OverlayToggle>
<Popover
    triggeredBy={`#${openerId}`}
    trigger="click"
    placement="top-end"
    offset={6}
    triggerDelay={0}
    transitionParams={{ duration: 60 }}
    arrow={false}
    bind:isOpen={open}
    class="z-50 border-0 bg-transparent shadow-none dark:border-0 dark:bg-transparent"
    classes={{ content: 'p-0' }}
>
    <div class="list tak-frame" role="menu" aria-label="View options">
        <div class="items tak-parchment">
            {#each options as option (option.label)}
                <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={option.checked}
                    onpointerdown={option.onPrepare}
                    onclick={option.onToggle}
                >
                    <span class="icon">{@render iconOf(option.icon)}</span>
                    <span class="label">{option.label}</span>
                    <span class="switch"></span>
                </button>
            {/each}
        </div>
    </div>
</Popover>

<style>
    .items {
        display: flex;
        flex-direction: column;
        padding: 4px;
    }

    button {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 7px 8px;
        border-radius: 4px;
        color: var(--tak-ink-quiet);
        font-family: var(--tak-serif);
        font-size: 16px;
        font-weight: 700;
        white-space: nowrap;
    }

    button[aria-checked='true'] {
        color: var(--tak-ink);
    }

    @media (hover: hover) {
        button:hover {
            background: var(--tak-panel-hover);
        }
    }

    .icon {
        display: flex;
        justify-content: center;
        width: 18px;
    }

    .label {
        margin-inline-end: 16px;
    }

    /* Off, an empty socket; on, a brass stud in it. */
    .switch {
        width: 12px;
        height: 12px;
        margin-inline-start: auto;
        border-radius: 50%;
        background: var(--tak-panel-rule);
        box-shadow: inset 0 1px 2px rgb(60 25 8 / 0.45);
    }

    button[aria-checked='true'] .switch {
        background: radial-gradient(
            circle at 35% 30%,
            var(--tak-brass-lit),
            var(--tak-brass-dim) 70%
        );
        box-shadow: 0 0 0 1px var(--tak-brass-shade);
    }

    svg :global(.line) {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    svg :global(.line.thin) {
        stroke-width: 1.1;
    }

    svg :global(.dot),
    .glyph {
        fill: currentColor;
    }

    .glyph {
        font-family: system-ui, sans-serif;
        font-size: 8.5px;
        font-weight: 700;
    }
</style>
