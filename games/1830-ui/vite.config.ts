import { sveltekit } from '@sveltejs/kit/vite'
import { configDefaults, defineProject, mergeConfig } from 'vitest/config'
import { VitestConfig } from '@tabletop/vitest-config'

export default defineProject(
    mergeConfig(VitestConfig, {
        plugins: [sveltekit()],
        server: { host: '0.0.0.0', port: 4191, strictPort: true },
        test: { exclude: [...configDefaults.exclude, '**/*.svelte.spec.ts'] }
    })
)
