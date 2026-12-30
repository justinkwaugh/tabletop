<script lang="ts">
    import { ICONS, type IconName } from '$lib/images/icons.js'

    let { name, size = 17 }: { name: IconName; size?: number } = $props()
</script>

<svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true"
    ><path d={ICONS[name]}></path></svg
>

<style>
    svg {
        flex: none;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
        overflow: visible;
    }
</style>
