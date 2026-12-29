import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'
import { saveDodgeZones } from './scripts/save-dodge-zones.js'
import { saveSquareFocus } from './scripts/save-square-focus.js'

// The library's own pages (src/routes), for setting by eye what its files hold.
export default defineConfig({
    plugins: [sveltekit(), saveSquareFocus(), saveDodgeZones()],
    server: { port: 5175 }
})
