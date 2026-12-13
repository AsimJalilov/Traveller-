import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TravelApp',
    short_name: 'TravelApp',
    start_url: '/',
    display: 'standalone',
    background_color: '#f5f7fb',
    theme_color: '#0866d4',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
