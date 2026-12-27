<script lang="ts">
    import CanalTile from './CanalTile.svelte'

    let { double, height }: { double: boolean; height: number } = $props()

    const TALL = 16
    const wide = $derived(double ? 41 : 21)
</script>

<svg
    viewBox="{-wide / 2} {-TALL / 2} {wide} {TALL}"
    width={(wide / TALL) * height}
    {height}
    class="block"
    aria-hidden="true"
>
    <CanalTile width={wide - 1} height={TALL - 1} bank={2.5} />
</svg>
