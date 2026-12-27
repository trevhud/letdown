import { NextRequest, NextResponse } from 'next/server';
import { getImagesBucket } from '@/lib/cloudflare';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params;
  if (!key || key.includes('..') || key.includes('/')) {
    return NextResponse.json({ error: 'Invalid key' }, { status: 400 });
  }

  const bucket = await getImagesBucket();
  const object = await bucket.get(key);

  if (!object) {
    return NextResponse.json({ error: 'Image not found' }, { status: 404 });
  }

  const headers = new Headers();
  if (object.httpMetadata?.contentType) {
    headers.set('content-type', object.httpMetadata.contentType);
  } else if (key.endsWith('.webp')) {
    headers.set('content-type', 'image/webp');
  } else if (key.endsWith('.png')) {
    headers.set('content-type', 'image/png');
  } else if (key.endsWith('.jpg') || key.endsWith('.jpeg')) {
    headers.set('content-type', 'image/jpeg');
  } else {
    headers.set('content-type', 'application/octet-stream');
  }
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=31536000, immutable');

  return new NextResponse(object.body as unknown as BodyInit, {
    status: 200,
    headers,
  });
}
