import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { getDB, hydrateContent } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { contentId } = (await request.json()) as { contentId?: string };

    if (!contentId) {
      return NextResponse.json(
        { error: 'Content ID is required' },
        { status: 400 }
      );
    }

    const db = await getDB();
    const raw = await db
      .prepare(
        'SELECT headline, slug, sentiment, manipulation_tactics FROM generated_content WHERE id = ?'
      )
      .bind(contentId)
      .first<Record<string, unknown>>();
    const content = hydrateContent(raw);

    if (!content || !content.slug) {
      return NextResponse.json(
        { error: 'Content not found or invalid' },
        { status: 404 }
      );
    }

    const contentGen =
      container.resolve<VercelAIContentGenerator>('ContentGenerator');
    const imageGen =
      container.resolve<ReplicateImageGenerator>('ImageGenerator');
    const storageService = container.resolve<ImageStorageService>(
      'ImageStorageService'
    );

    const imagePrompt = await contentGen.generateImagePrompt(
      content.headline,
      content.sentiment,
      content.manipulation_tactics.length > 0
        ? content.manipulation_tactics
        : undefined
    );

    const replicateUrl = await imageGen.generateImage(imagePrompt);
    const permanentImageUrl = await storageService.downloadAndStore(
      replicateUrl,
      content.slug
    );

    await db
      .prepare('UPDATE generated_content SET image_url = ? WHERE id = ?')
      .bind(permanentImageUrl, contentId)
      .run();

    return NextResponse.json({
      success: true,
      imageUrl: permanentImageUrl,
      message: 'Image regenerated successfully',
    });
  } catch (error: unknown) {
    console.error('[Regenerate] Error:', error);
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
