<script lang="ts">
    /** R-4.8.2 An attack that cannot win as things stand. */
    let { size = 24, x = 0, y = 0 }: { size?: number; x?: number; y?: number } = $props()
</script>

<svg
    {x}
    {y}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    role="img"
    aria-label="broken sword"
    data-broken-sword
>
    <title>broken sword</title>
    <path
        d="M 13.4 9.2 L 14.6 10.4 L 9.5 15.6 L 8.4 14.5 Z"
        fill="var(--feudum-good-iron)"
        stroke="var(--feudum-map-ink)"
        stroke-width="0.8"
        stroke-linejoin="round"
    ></path>
    <path
        d="M 21.6 0.8 L 22.8 2 L 17.4 7.6 L 16.6 5.4 Z"
        fill="var(--feudum-good-iron)"
        stroke="var(--feudum-map-ink)"
        stroke-width="0.8"
        stroke-linejoin="round"
    ></path>
    <path
        d="M 5.5 12.5 L 11.5 18.5"
        stroke="var(--feudum-gilt)"
        stroke-width="2.2"
        stroke-linecap="round"
    ></path>
    <path
        d="M 8 16 L 3.6 20.4"
        stroke="var(--feudum-wood-dark)"
        stroke-width="2.4"
        stroke-linecap="round"
    ></path>
    <circle cx="2.8" cy="21.2" r="1.5" fill="var(--feudum-gilt)"></circle>
</svg>
