import { NextRequest, NextResponse } from 'next/server';
import { getDB, hydrateQueueItem, newId, nowIso } from '@/lib/db';
import { CONFIG } from '@/config/constants';
import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';

function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) {
    console.warn('[QueueProcessor] CRON_SECRET not configured');
    return false;
  }
  return apiSecret === expectedSecret;
}

export async function POST(request: NextRequest) {
  try {
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = await getDB();

    // Auto-recover items stuck in 'processing' for > 15 minutes (e.g., Worker timeout)
    const staleCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    await db
      .prepare(
        `UPDATE content_generation_queue
         SET status = CASE WHEN COALESCE(attempts, 0) < COALESCE(max_attempts, 3) THEN 'pending' ELSE 'failed' END,
             error_message = COALESCE(error_message, 'Recovered from stale processing state')
         WHERE status = 'processing' AND (started_at IS NULL OR started_at < ?)`
      )
      .bind(staleCutoff)
      .run();

    const rawItem = await db
      .prepare(
        `SELECT * FROM content_generation_queue
         WHERE status = 'pending'
         ORDER BY priority DESC, created_at ASC
         LIMIT 1`
      )
      .first<Record<string, unknown>>();

    const queueItem = hydrateQueueItem(rawItem);
    if (!queueItem) {
      return NextResponse.json({
        success: true,
        message: 'No pending items to process',
        processed: false,
      });
    }

    await db
      .prepare(
        "UPDATE content_generation_queue SET status = 'processing', started_at = ?, attempts = COALESCE(attempts, 0) + 1 WHERE id = ?"
      )
      .bind(nowIso(), queueItem.id)
      .run();

    try {
      const contentGen =
        container.resolve<VercelAIContentGenerator>('ContentGenerator');
      const imageGen =
        container.resolve<ReplicateImageGenerator>('ImageGenerator');
      const wikimediaService = container.resolve<WikimediaImageService>(
        'WikimediaImageService'
      );
      const storageService = container.resolve<ImageStorageService>(
        'ImageStorageService'
      );

      const content = await contentGen.generateContent(
        queueItem.topic,
        queueItem.sentiment
      );

      let permanentImageUrl: string | null = null;
      let imageSource: 'wikimedia' | 'replicate' | null = null;
      let imageLicense: string | null = null;
      let imageAttribution: string | null = null;
      let imageLicenseUrl: string | null = null;

      try {
        if (
          content.image_strategy === 'wikimedia' &&
          content.person_mentioned
        ) {
          const wikimediaImage = await wikimediaService.searchPersonImage(
            content.person_mentioned
          );
          if (wikimediaImage) {
            permanentImageUrl = await storageService.downloadAndStore(
              wikimediaImage.url,
              content.slug
            );
            imageSource = 'wikimedia';
            imageLicense = wikimediaImage.license;
            imageAttribution = wikimediaImage.attribution;
            imageLicenseUrl = wikimediaImage.licenseUrl;
          } else {
            const imagePrompt = await contentGen.generateImagePrompt(
              content.headline,
              queueItem.sentiment,
              content.manipulation_tactics
            );
            const replicateUrl = await imageGen.generateImage(imagePrompt);
            permanentImageUrl = await storageService.downloadAndStore(
              replicateUrl,
              content.slug
            );
            imageSource = 'replicate';
            imageLicense = 'AI-Generated';
          }
        } else {
          const imagePrompt = await contentGen.generateImagePrompt(
            content.headline,
            queueItem.sentiment,
            content.manipulation_tactics
          );
          const replicateUrl = await imageGen.generateImage(imagePrompt);
          permanentImageUrl = await storageService.downloadAndStore(
            replicateUrl,
            content.slug
          );
          imageSource = 'replicate';
          imageLicense = 'AI-Generated';
        }
      } catch (imageError) {
        console.error(
          '[QueueProcessor] Image generation failed:',
          imageError instanceof Error ? imageError.message : 'Unknown error'
        );
      }

      const autonomousConfig = await db
        .prepare("SELECT value FROM automation_config WHERE key = 'autonomous_mode'")
        .first<{ value: string }>();

      const isAutonomous = autonomousConfig?.value === 'true';
      const contentStatus = isAutonomous ? 'approved' : 'pending';
      const contentId = newId();
      const now = nowIso();

      await db
        .prepare(
          `INSERT INTO generated_content (
             id, topic_id, headline, slug, image_url, image_source,
             image_license, image_attribution, image_license_url, person_mentioned,
             sentiment, explainer_text, manipulation_tactics, sources, status,
             ai_model, ai_provider, ai_temperature, prompt_variant, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          contentId,
          queueItem.topic_id,
          content.headline,
          content.slug,
          permanentImageUrl,
          imageSource,
          imageLicense,
          imageAttribution,
          imageLicenseUrl,
          content.person_mentioned || null,
          queueItem.sentiment,
          content.explainer_text,
          JSON.stringify(content.manipulation_tactics || []),
          JSON.stringify(content.sources || []),
          contentStatus,
          CONFIG.AI.activeModel.model,
          CONFIG.AI.activeModel.provider,
          CONFIG.AI.temperature,
          content.prompt_variant,
          now
        )
        .run();

      await db
        .prepare(
          "UPDATE content_generation_queue SET status = 'completed', completed_at = ?, result = ? WHERE id = ?"
        )
        .bind(
          nowIso(),
          JSON.stringify({
            content_id: contentId,
            headline: content.headline,
            slug: content.slug,
          }),
          queueItem.id
        )
        .run();

      return NextResponse.json({
        success: true,
        message: 'Queue item processed successfully',
        processed: true,
        queueItemId: queueItem.id,
        contentId,
        headline: content.headline,
      });
    } catch (processingError) {
      const errorMessage =
        processingError instanceof Error
          ? processingError.message
          : 'Unknown error';
      const shouldRetry =
        (queueItem.attempts || 0) < (queueItem.max_attempts || 3);

      await db
        .prepare(
          'UPDATE content_generation_queue SET status = ?, error_message = ?, completed_at = ? WHERE id = ?'
        )
        .bind(
          shouldRetry ? 'pending' : 'failed',
          errorMessage,
          shouldRetry ? null : nowIso(),
          queueItem.id
        )
        .run();

      return NextResponse.json({
        success: false,
        message: shouldRetry
          ? `Processing failed, will retry (attempt ${(queueItem.attempts || 0) + 1}/${queueItem.max_attempts || 3})`
          : 'Processing failed, max attempts reached',
        processed: false,
        queueItemId: queueItem.id,
        error: errorMessage,
        willRetry: shouldRetry,
      });
    }
  } catch (error) {
    console.error('[QueueProcessor] Fatal error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process queue item',
      },
      { status: 500 }
    );
  }
}
