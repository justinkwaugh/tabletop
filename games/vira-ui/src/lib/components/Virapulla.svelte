<script lang="ts">
    // The pool: a silver virapulla, the drum in which a Vira set is kept and whose bowl holds the
    // betar during play. It fills with the pool, one short chip a bet, until it looks full. The
    // chips take the players' colours in turn, for show: the game does not keep whose they were.
    // Flat shapes and gradients only (docs/phone-rendering.md).
    let { betar, colors }: { betar: number; colors: readonly string[] } = $props()

    // Where each bet falls in the bowl, and how it lies; later ones lie on the first.
    const Chips = [
        { x: 32.3, y: 20.1, turn: -16 },
        { x: 23.6, y: 18.3, turn: 34 },
        { x: 40.4, y: 18.4, turn: -46 },
        { x: 26.8, y: 23, turn: 74 },
        { x: 38.3, y: 22.8, turn: 16 },
        { x: 32, y: 15.8, turn: 8 },
        { x: 21.2, y: 21.3, turn: -68 },
        { x: 43.5, y: 21.2, turn: 82 },
        { x: 32.3, y: 23.5, turn: -6 },
        { x: 27.8, y: 18.5, turn: 52 },
        { x: 36.5, y: 18.2, turn: -60 },
        { x: 32, y: 17, turn: 22 },
        { x: 30.3, y: 20.2, turn: -24 },
        { x: 34.4, y: 19.9, turn: 38 }
    ]

    const id = $props.id()
    const chips = $derived(
        Chips.slice(0, betar).map((chip, index) => ({
            ...chip,
            color: colors[index % colors.length]
        }))
    )
</script>

<svg class="virapulla" viewBox="4.5 3 55 59.5" aria-hidden="true">
    <defs>
        <linearGradient id="{id}-body">
            <stop offset="0" stop-color="#6d767d"></stop>
            <stop offset="0.07" stop-color="#c3cacf"></stop>
            <stop offset="0.17" stop-color="#f7f9fa"></stop>
            <stop offset="0.27" stop-color="#d2d8dc"></stop>
            <stop offset="0.42" stop-color="#87919a"></stop>
            <stop offset="0.52" stop-color="#69737c"></stop>
            <stop offset="0.62" stop-color="#a9b2b9"></stop>
            <stop offset="0.76" stop-color="#eef1f3"></stop>
            <stop offset="0.88" stop-color="#b4bcc2"></stop>
            <stop offset="1" stop-color="#5d666d"></stop>
        </linearGradient>
        <linearGradient id="{id}-rim">
            <stop offset="0" stop-color="#aab2b8"></stop>
            <stop offset="0.2" stop-color="#ffffff"></stop>
            <stop offset="0.5" stop-color="#c4cbd0"></stop>
            <stop offset="0.8" stop-color="#ffffff"></stop>
            <stop offset="1" stop-color="#929ba2"></stop>
        </linearGradient>
        <linearGradient id="{id}-bowl" x2="0" y2="1">
            <stop offset="0" stop-color="#444d55"></stop>
            <stop offset="0.35" stop-color="#6d7780"></stop>
            <stop offset="0.7" stop-color="#929ca4"></stop>
            <stop offset="1" stop-color="#c3cad0"></stop>
        </linearGradient>
    </defs>

    <ellipse cx="32" cy="48.8" rx="26.4" ry="13.4" fill-opacity="0.28"></ellipse>
    <!-- The drum. -->
    <path d="M6.4 23 V47 A25.6 13 0 0 0 57.6 47 V23 Z" fill="url(#{id}-body)"></path>
    <path d="M6.4 47 A25.6 13 0 0 0 57.6 47" fill="none" stroke="#4b545b"></path>
    <!-- The bead the lid rests on, all the way round. -->
    <ellipse cx="32" cy="24.5" rx="26.6" ry="13.7" fill="#4f5860"></ellipse>
    <ellipse cx="32" cy="23.4" rx="26.8" ry="13.8" fill="url(#{id}-rim)"></ellipse>
    <ellipse cx="32" cy="22.2" rx="25.9" ry="13.2" fill="#6b757d"></ellipse>
    <!-- The collar, its rim and the bowl in it. -->
    <path d="M7 17 V21.4 A25 13.2 0 0 0 57 21.4 V17 Z" fill="url(#{id}-body)"></path>
    <ellipse cx="32" cy="17" rx="25" ry="13.2" fill="url(#{id}-rim)"></ellipse>
    <ellipse cx="32" cy="17.3" rx="23.6" ry="12.1" fill="url(#{id}-bowl)"></ellipse>
    <path
        d="M9.6 21 A22.6 11.4 0 0 1 54.4 21"
        fill="none"
        stroke="#ffffff"
        stroke-opacity="0.28"
        stroke-width="0.8"
    ></path>

    {#each chips as { x, y, turn, color }, index (index)}
        <!-- Its edge, in shade, under its face. -->
        <g transform="translate({x} {y + 1.3}) scale(1 0.6) rotate({turn})">
            <rect x="-5.5" y="-3.5" width="11" height="7" rx="1.1" fill={color}></rect>
            <rect x="-5.5" y="-3.5" width="11" height="7" rx="1.1" fill-opacity="0.45"></rect>
        </g>
        <g class="chip" transform="translate({x} {y}) scale(1 0.6) rotate({turn})">
            <rect
                x="-5.5"
                y="-3.5"
                width="11"
                height="7"
                rx="1.1"
                fill={color}
                stroke="#000000"
                stroke-opacity="0.3"
                stroke-width="0.5"
            ></rect>
        </g>
    {/each}
</svg>

<style>
    .virapulla {
        display: block;
        flex: none;
        width: 52px;
        height: 56px;
    }
</style>
