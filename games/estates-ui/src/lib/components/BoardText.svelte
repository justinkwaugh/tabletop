<script lang="ts">
    import { Text } from '@threlte/extras'
    import type { ComponentProps } from 'svelte'
    import boardFont from '$lib/fonts/NotoSans-Bold.woff'

    let props: Omit<ComponentProps<typeof Text>, 'font' | 'fontWeight'> = $props()
</script>

<Text depthOffset={-1} anchorX="50%" anchorY="50%" {...props} font={boardFont} />
