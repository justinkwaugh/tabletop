import type { PlaywrightTestConfig } from '@playwright/test'

const config: PlaywrightTestConfig = {
    webServer: {
        command: 'pnpm run dev --port 5260',
        port: 5260,
        reuseExistingServer: !process.env.CI
    },
    use: { baseURL: 'http://localhost:5260', viewport: { width: 1280, height: 900 } },
    timeout: 60_000,
    fullyParallel: true,
    testDir: 'tests',
    testMatch: /(.+\.)?(test|spec)\.[jt]s/
}

export default config
