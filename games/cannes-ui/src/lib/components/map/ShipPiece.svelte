<script lang="ts">
    import type { Point } from '@tabletop/common'

    let { at }: { at: Point } = $props()
</script>

<g transform="translate({at.x.toFixed(2)} {at.y.toFixed(2)})">
    <path
        class="hull"
        d="M-58 20H60C56 44 44 56 24 58H-26C-44 56-54 42-58 20Z"
        transform="translate(2 6)"
        style:fill="#2a160c"
    ></path>
    <path class="mast" d="M-20 22V-58M22 22V-46"></path>
    <path
        class="sail"
        d="M-46-46C-30-52-10-52 4-46C-2-28-2-14 4 4C-10-2-30-2-46 4C-40-14-40-28-46-46Z"
    ></path>
    <path class="sail" d="M8-36C20-41 34-41 46-36C41-22 41-10 46 4C34-1 20-1 8 4C13-10 13-22 8-36Z"
    ></path>
    <path class="hull" d="M-58 20H60C56 44 44 56 24 58H-26C-44 56-54 42-58 20Z"></path>
    <path class="plank" d="M-52 34H52M-42 46H40"></path>
    <path class="flag" d="M-20-80L10-72L-20-62Z"></path>
    <path class="mast" d="M-20-46V-82"></path>
    <g class="skull" transform="translate(-21 -23)">
        <circle r="10"></circle>
        <path d="M-5 7H5V14H-5Z"></path>
        <circle class="eye" cx="-4" cy="-1" r="2.6"></circle>
        <circle class="eye" cx="4" cy="-1" r="2.6"></circle>
    </g>
</g>

<style>
    path {
        stroke: #1c1712;
        stroke-width: 3;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .hull {
        fill: #8b4a26;
    }

    .plank {
        fill: none;
        stroke: #5a2c14;
    }

    .mast {
        fill: none;
        stroke-width: 6;
    }

    .sail {
        fill: #f2ead8;
    }

    .flag {
        fill: #b3301f;
    }

    .skull {
        fill: #1c1712;
    }

    .skull path {
        stroke: none;
    }

    .eye {
        fill: #f2ead8;
    }
</style>
