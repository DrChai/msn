import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tailwindcss(),
    viteStaticCopy({
      targets: [
        {
          src: 'public/manifest.json',
          dest: '.',
        },
        {
          src: 'public/icons/*',
          dest: '.',
        },
      ],
    }),
  ],
  build: {
    outDir: 'dist', // Where built files go
    rolldownOptions: {
      input: {
        popup: './src/popup/index.html',
        options: './src/options/index.html',
      },
    },
  },
});
