import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Đường dẫn tương đối: bản build đặt được ở bất kỳ thư mục con nào.
  base: './',
  // Chỉ các biến có tiền tố này được đưa vào web; DATABASE_PASSWORD thì không.
  envPrefix: 'NEXT_PUBLIC_SUPABASE_',
  plugins: [
    react(),
    // Lưu app vào máy để mở được khi mất mạng. Bản mới tải ngầm, dùng từ lần mở kế tiếp.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      // Kèm font để giao diện không đổi khi mất mạng.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'] },
      manifest: {
        name: 'GymOS',
        short_name: 'GymOS',
        description: 'Theo dõi tập luyện, dinh dưỡng và phục hồi',
        lang: 'vi',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#17181a',
        theme_color: '#17181a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
