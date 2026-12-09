import type { PlaywrightTestConfig } from '@playwright/test'

// Every spec runs at desktop width and on a 390 px phone with touch; the phone layout's own
// spec runs on the phone only.
const config: PlaywrightTestConfig = {
    webServer: {
        command: 'pnpm run dev --port 5212',
        port: 5212,
        reuseExistingServer: !process.env.CI
    },
    use: { baseURL: 'http://localhost:5212', browserName: 'chromium' },
    projects: [
        {
            name: 'desktop',
            testIgnore: /phone\.spec\.ts/,
            use: { viewport: { width: 1280, height: 900 } }
        },
        {
            name: 'phone',
            use: {
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 2,
                hasTouch: true,
                isMobile: true
            }
        }
    ],
    timeout: 60_000,
    testDir: 'tests',
    testMatch: /(.+\.)?(test|spec)\.[jt]s/
}

export default config
