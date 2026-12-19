import {fileURLToPath, URL} from 'node:url'

import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'

import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import {ElementPlusResolver, TDesignResolver} from 'unplugin-vue-components/resolvers'
import IconsResolver from 'unplugin-icons/resolver'

// https://vitejs.dev/config/
export default defineConfig({
    build: {
        target: ['es2022', 'chrome107', 'safari16']
    },
    server: {
        host: '127.0.0.1',
        hmr: {
            host: 'localhost',
            protocol: 'ws',
        }
    },
    preview: {
        host: '127.0.0.1',
        port: 3000,
    },
    publicDir: "public",
    plugins: [
        vue(),
        AutoImport({
            imports: ['vue'],
            resolvers: [
                ElementPlusResolver(),

                // Auto import icon components
                // 自动导入图标组件
                IconsResolver({
                    prefix: 'Icon',
                }),
                TDesignResolver({
                    library: 'vue-next'
                })
            ],
        }),
        Components({
            // Controls are registered with their UI prefix by Helper.js.
            dirs: ['src/components/designer', 'src/components/common'],
            resolvers: [
                // Auto register icon components
                // 自动注册图标组件
                IconsResolver({
                    enabledCollections: ['ep'],
                }),
                // Auto register Element Plus components
                // 自动导入 Element Plus 组件
                ElementPlusResolver(),
                TDesignResolver({
                    library: 'vue-next'
                })
            ],
        }),

    ],
    resolve: {
        dedupe: ["vue"],
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
})
