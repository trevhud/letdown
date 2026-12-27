import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';
import { getDB, hydrateContent, newId, nowIso } from '@/lib/db';
import { CONFIG } from '@/config/constants';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { topic, sentiment = 'neutral' } = (await request.json()) as {
      topic?: string;
      sentiment?: 'left' | 'right' | 'neutral';
    };

    if (!topic) {
      return NextResponse.json({ error: 'Topic is required' }, { status: 400 });
    }

    const db = await getDB();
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

    const existingTopic = await db
      .prepare('SELECT id, source_url FROM trending_topics WHERE topic = ? LIMIT 1')
      .bind(topic)
      .first<{ id: string; source_url: string | null }>();

    let topicId = existingTopic?.id ?? null;
    const sourceUrl = existingTopic?.source_url || null;

    if (!topicId) {
      topicId = newId();
      const now = nowIso();
      await db
        .prepare(
          `INSERT INTO trending_topics (id, topic, source, sentiment_bias, fetched_at, created_at)
           VALUES (?, ?, 'manual', ?, ?, ?)`
        )
        .bind(topicId, topic, sentiment, now, now)
        .run();
    }

    console.log(`Generating content for topic: ${topic} (${sentiment})...`);
    const content = await contentGen.generateContent(topic, sentiment);
    console.log('Content generated:', content.headline);

    let permanentImageUrl: string | null = null;
    let imageSource: 'wikimedia' | 'replicate' | null = null;
    let imageLicense: string | null = null;
    let imageAttribution: string | null = null;
    let imageLicenseUrl: string | null = null;

    try {
      if (content.image_strategy === 'wikimedia' && content.person_mentioned) {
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
            sentiment,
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
          sentiment,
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
    } catch (imageError: unknown) {
      const errorMessage =
        imageError instanceof Error ? imageError.message : 'Unknown error';
      console.error('✗ Image generation/storage failed:', errorMessage);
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
           id, topic_id, headline, slug, source_url, image_url, image_source,
           image_license, image_attribution, image_license_url, person_mentioned,
           sentiment, explainer_text, manipulation_tactics, sources, status,
           ai_model, ai_provider, ai_temperature, prompt_variant, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        contentId,
        topicId,
        content.headline,
        content.slug,
        sourceUrl,
        permanentImageUrl,
        imageSource,
        imageLicense,
        imageAttribution,
        imageLicenseUrl,
        content.person_mentioned || null,
        sentiment,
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

    const savedRow = await db
      .prepare('SELECT * FROM generated_content WHERE id = ?')
      .bind(contentId)
      .first<Record<string, unknown>>();

    return NextResponse.json({
      success: true,
      content: hydrateContent(savedRow),
      message: 'Content generated and queued for review',
    });
  } catch (error) {
    const err = error as Error;
    console.error('Content generation error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
