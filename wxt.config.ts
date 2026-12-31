import path from 'node:path';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  extensionApi: 'chrome',
  outDir: '.output',
  alias: {
    '@openpath': path.resolve(process.cwd(), 'src'),
  },
  vite: () => ({
    resolve: {
      alias: {
        '@openpath': path.resolve(process.cwd(), 'src'),
      },
    },
  }),
  manifest: ({ browser }) => {
    const base = {
      name: 'OpenPath',
      short_name: 'OpenPath',
      description:
        'Local-first, accessible assistant for completing complex web forms independently. No servers, no tracking, no auto-submit.',
      version: '0.2.0',
      permissions:
        browser === 'firefox'
          ? (['activeTab', 'scripting', 'storage'] as const)
          : (['activeTab', 'scripting', 'storage', 'sidePanel'] as const),
      action: {
        default_title: 'Open OpenPath Assistant',
      },
      content_security_policy:
        browser === 'firefox'
          ? "script-src 'self'; object-src 'self';"
          : {
              extension_pages: "script-src 'self'; object-src 'self'; base-uri 'self';",
            },
      icons: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        128: 'icon/128.png',
      },
    };

    if (browser === 'firefox') {
      return {
        ...base,
        browser_specific_settings: {
          gecko: {
            id: 'openpath@local.invalid',
            strict_min_version: '115.0',
          },
        },
        sidebar_action: {
          default_title: 'OpenPath',
          default_panel: 'sidepanel.html',
          default_icon: {
            16: 'icon/16.png',
            32: 'icon/32.png',
          },
        },
      };
    }

    return {
      ...base,
      minimum_chrome_version: '116',
      side_panel: {
        default_path: 'sidepanel.html',
      },
    };
  },
});
