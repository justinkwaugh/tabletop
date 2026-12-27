<script lang="ts" module>
    export type PlaceActions = {
        turn?: () => void
        accept?: { label: string; onclick: () => void }
        raze?: () => void
    }
</script>

<script lang="ts">
    let { turn, accept, raze }: PlaceActions = $props()

    const APART = 48
    const start = $derived(turn && accept ? -APART / 2 : 0)

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        act()
    }

    // The board under the keys answers presses of its own.
    function keep(event: PointerEvent) {
        event.stopPropagation()
    }
</script>

{#if turn}
    <g
        class="key"
        transform="translate({start} 0)"
        role="button"
        tabindex="0"
        aria-label="Turn it"
        onpointerdown={keep}
        onclick={turn}
        onkeydown={(event) => onKey(event, turn)}
    >
        <circle r="20"></circle>
        <path d="M8.5 -4.5A9.6 9.6 0 1 0 9.4 3"></path>
        <path class="head" d="M10.6 -11.5V-2.6H1.7Z"></path>
    </g>
{/if}
{#if accept}
    <g
        class="key accept"
        transform="translate({start + (turn ? APART : 0)} 0)"
        role="button"
        tabindex="0"
        aria-label={accept.label}
        onpointerdown={keep}
        onclick={accept.onclick}
        onkeydown={(event) => onKey(event, accept.onclick)}
    >
        <title>{accept.label}</title>
        <circle r="20"></circle>
        <path d="M-9 .5-2.8 7 9.5 -6.5"></path>
    </g>
{/if}
{#if raze}
    <g
        class="key raze"
        role="button"
        tabindex="0"
        aria-label="Raze the cathedral"
        onpointerdown={keep}
        onclick={raze}
        onkeydown={(event) => onKey(event, raze)}
    >
        <rect x="-43" y="-20" width="86" height="40" rx="4"></rect>
        <text y="6.5">Raze it</text>
    </g>
{/if}

<style>
    .key {
        cursor: pointer;
        outline: none;
        touch-action: manipulation;
    }

    circle {
        fill: var(--aq-paper-bright);
        stroke: var(--aq-ink);
        stroke-width: 2;
    }

    path {
        fill: none;
        stroke: var(--aq-ink);
        stroke-width: 3.4;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .head {
        fill: var(--aq-ink);
        stroke-width: 1.4;
    }

    .accept circle {
        fill: var(--aq-go);
        stroke: var(--aq-paper-bright);
    }

    .accept path {
        stroke: var(--aq-paper-bright);
        stroke-width: 4;
    }

    .raze rect {
        fill: var(--aq-rubric);
        stroke: var(--aq-paper-bright);
        stroke-width: 2;
    }

    .raze text {
        font-size: 18.5px;
        font-weight: 700;
        text-anchor: middle;
        fill: var(--aq-paper-bright);
        pointer-events: none;
    }

    .key:focus-visible :is(circle, rect) {
        stroke-width: 4.5;
    }

    @media (hover: hover) {
        .key:hover circle {
            fill: var(--aq-paper-hover);
        }

        .accept:hover circle {
            fill: var(--aq-go-dark);
        }

        .raze:hover rect {
            fill: var(--aq-rubric-dark);
        }
    }
</style>
