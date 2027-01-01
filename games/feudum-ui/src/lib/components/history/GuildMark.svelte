<script lang="ts">
    import type { GuildFn } from '$lib/model/rowParts.js'

    /** R-4.6.1 */
    let { fn, size }: { fn: GuildFn; size: number } = $props()

    const Paths: Readonly<Record<GuildFn, string>> = {
        trade: 'M3 8 H18 M13 3 L19 8 L13 13 M21 17 H6 M11 12 L5 17 L11 22',
        pull: 'M21 12 H6 M12 5 L5 12 L12 19 M2 3 V21',
        push: 'M3 12 H18 M12 5 L19 12 L12 19 M22 3 V21'
    }
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" data-guild-fn={fn}>
    <path
        d={Paths[fn]}
        fill="none"
        stroke="var(--feudum-accent-light)"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
    ></path>
</svg>
