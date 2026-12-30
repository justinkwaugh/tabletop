<script lang="ts">
    import { BRAND_SHAPES } from '$lib/images/shapes.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A company's car from the front, 88 wide and as high, standing on the origin.
    let { playerId }: { playerId: string } = $props()
    const session = getGameSession()
    const color = $derived(session.colorOf(playerId))
    const badge = $derived(BRAND_SHAPES[session.brandOf(playerId)])

    const SIDES = [1, -1]
</script>

<g class="car" style:--paint={color}>
    <path class="rod" d="M-30 -13H30M-24 -20Q0 -10 24 -20"></path>
    {#each SIDES as side (side)}
        <g transform="scale({side} 1)">
            <rect class="tire" x="30" y="-33" width="12" height="33" rx="4.5"></rect>
            <path class="tread" d="M33 -6H39M33 -11H39M33 -16H39M33 -21H39"></path>
        </g>
    {/each}
    <path class="glass" d="M-27 -50 -24.5 -79H24.5L27 -50Z"></path>
    <path class="shine" d="M-20 -55 -11 -75M-14 -55 -5 -75M8 -55 15 -70"></path>
    <path class="rod" d="M0 -80V-50M-26 -65H26"></path>
    <path class="paint" d="M-31 -78Q-30 -89 -16 -90 0 -91.500 16 -90 30 -89 31 -78Z"></path>
    <path class="paint" d="M-28 -50H28L25 -19H-25Z"></path>
    <path class="hatch" d="M20 -46V-30M23 -46V-33M-20 -46V-30M-23 -46V-33"></path>
    <path class="nickel" d="M-16 -15V-47Q-16 -60 0 -60 16 -60 16 -47V-15Z"></path>
    <rect class="brass" x="-3.500" y="-66" width="7" height="6" rx="1.500"></rect>
    <path class="grille" d="M-11.500 -19V-40H11.500V-19Z"></path>
    <path class="bars" d="M-7.700 -20V-39M-3.900 -20V-39M0 -20V-39M3.900 -20V-39M7.700 -20V-39"
    ></path>
    <path class="badge" d={badge} transform="translate(-6.500 -56) scale(0.13)"></path>
    <path class="rod" d="M0 -14V-7H7"></path>
    {#each SIDES as side (side)}
        <g transform="scale({side} 1)">
            <path
                class="paint"
                d="M45 -21Q46 -40 34 -41 24 -41 19 -17H25Q28 -31 34 -31 39 -30 39 -21Z"
            ></path>
            <circle class="lamp" cx="24" cy="-46" r="8"></circle>
            <circle class="lit" cx="24" cy="-46" r="8" data-lamp></circle>
        </g>
    {/each}
</g>

<style>
    .car {
        stroke: var(--hc-ink);
        stroke-width: 2.2;
        stroke-linejoin: round;
        stroke-linecap: round;
        fill: none;
    }

    .paint,
    .badge {
        fill: var(--paint);
    }

    .badge {
        stroke-width: 9;
    }

    .tire {
        fill: #3a3734;
    }

    .tread {
        stroke: #8a857b;
        stroke-width: 1.6;
    }

    .glass {
        fill: #cfdedd;
    }

    .shine {
        stroke: var(--hc-cream);
    }

    .nickel {
        fill: var(--hc-cream-low);
    }

    .brass,
    .lit {
        fill: var(--hc-gold);
    }

    .grille {
        fill: var(--hc-ink);
    }

    .bars {
        stroke: var(--hc-cream-low);
        stroke-width: 1.2;
    }

    .hatch {
        stroke-width: 1.2;
    }

    .lamp {
        fill: var(--hc-ink-off);
    }
</style>
