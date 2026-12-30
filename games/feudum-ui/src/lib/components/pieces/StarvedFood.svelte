<script lang="ts">
    import GoodToken from './GoodToken.svelte'

    /** R-3.13.2 */
    let { size = 24, x = 0, y = 0 }: { size?: number; x?: number; y?: number } = $props()
</script>

<g role="img" aria-label="food struck out" data-starved-food>
    <GoodToken good="food" {size} {x} {y} />
    <path
        d="M {x + size * 0.12} {y + size * 0.88} L {x + size * 0.88} {y + size * 0.12}"
        stroke="var(--feudum-halo)"
        stroke-width={size * 0.22}
        stroke-linecap="round"
    ></path>
    <path
        d="M {x + size * 0.12} {y + size * 0.88} L {x + size * 0.88} {y + size * 0.12}"
        stroke="var(--feudum-danger)"
        stroke-width={size * 0.12}
        stroke-linecap="round"
    ></path>
</g>
