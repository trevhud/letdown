import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://let-down.org';

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/images/', '/api/carousel/'],
        disallow: ['/dashboard/', '/api/', '/auth/', '/test-generate'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
