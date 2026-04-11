import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { container } from '@/lib/di-container';
import { VercelAIContentGenerator } from '@/services/content/VercelAIContentGenerator';
import { ReplicateImageGenerator } from '@/services/images/ReplicateImageGenerator';
import { WikimediaImageService } from '@/services/images/WikimediaImageService';
import { ImageStorageService } from '@/services/storage/ImageStorageService';

// Verify API secret
function verifyApiSecret(request: NextRequest): boolean {
  const apiSecret = request.headers.get('x-api-secret');
  const expectedSecret = process.env.CRON_SECRET;

  if (!expectedSecret) {
    console.warn('[QueueProcessor] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

// POST /api/automation/jobs/process-queue-item
// Processes ONE pending queue item - designed to be called repeatedly by pg_cron
export async function POST(request: NextRequest) {
  try {
    // Verify API secret
    if (!verifyApiSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get the next pending item with highest priority
    const { data: queueItem, error: fetchError } = await supabaseAdmin
      .from('content_generation_queue')
      .select('*')
      .eq('status', 'pending')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .single();

    if (fetchError || !queueItem) {
      console.log('[QueueProcessor] No pending items in queue');
      return NextResponse.json({
        success: true,
        message: 'No pending items to process',
        processed: false,
      });
    }

    console.log(
      `[QueueProcessor] Processing queue item ${queueItem.id}: ${queueItem.topic}`
    );

    // Mark as processing
    await supabaseAdmin
      .from('content_generation_queue')
      .update({
        status: 'processing',
        started_at: new Date().toISOString(),
        attempts: (queueItem.attempts || 0) + 1,
      })
      .eq('id', queueItem.id);

    try {
      // Get services from DI container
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

      // Generate content with AI
      console.log(`[QueueProcessor] Generating content...`);
      const content = await contentGen.generateContent(
        queueItem.topic,
        queueItem.sentiment as 'left' | 'right' | 'neutral'
      );

      // Generate and store image
      let permanentImageUrl: string | null = null;
      let imageSource: 'wikimedia' | 'replicate' | null = null;
      let imageLicense: string | null = null;
      let imageAttribution: string | null = null;
      let imageLicenseUrl: string | null = null;

      try {
        console.log(`[QueueProcessor] Generating image...`);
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
            // Fallback to AI
            const imagePrompt = await contentGen.generateImagePrompt(
              content.headline,
              queueItem.sentiment as 'left' | 'right' | 'neutral',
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
          // AI-generated image
          const imagePrompt = await contentGen.generateImagePrompt(
            content.headline,
            queueItem.sentiment as 'left' | 'right' | 'neutral',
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
          `[QueueProcessor] Image generation failed:`,
          imageError instanceof Error ? imageError.message : 'Unknown error'
        );
        // Continue without image
      }

      // Check autonomous mode setting
      const { data: autonomousConfig } = await supabaseAdmin
        .from('automation_config')
        .select('value')
        .eq('key', 'autonomous_mode')
        .single();

      const isAutonomous = autonomousConfig?.value === 'true';
      const contentStatus = isAutonomous ? 'approved' : 'pending';

      console.log(
        `[QueueProcessor] Autonomous mode: ${isAutonomous ? 'ON' : 'OFF'}, Status: ${contentStatus}`
      );

      // Store generated content with status based on autonomous mode
      console.log(`[QueueProcessor] Storing content...`);
      const { data: savedContent, error: contentError } = await supabaseAdmin
        .from('generated_content')
        .insert({
          topic_id: queueItem.topic_id,
          headline: content.headline,
          slug: content.slug,
          image_url: permanentImageUrl,
          image_source: imageSource,
          image_license: imageLicense,
          image_attribution: imageAttribution,
          image_license_url: imageLicenseUrl,
          person_mentioned: content.person_mentioned,
          sentiment: queueItem.sentiment,
          explainer_text: content.explainer_text,
          manipulation_tactics: content.manipulation_tactics,
          sources: content.sources,
          status: contentStatus, // 'approved' if autonomous, 'pending' if review required
          ai_model: 'claude-sonnet-4-5-20250929',
          ai_provider: 'anthropic',
          ai_temperature: 0.8,
        })
        .select()
        .single();

      if (contentError) {
        throw new Error(`Failed to store content: ${contentError.message}`);
      }

      // Mark queue item as completed
      await supabaseAdmin
        .from('content_generation_queue')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          result: {
            content_id: savedContent.id,
            headline: content.headline,
            slug: content.slug,
          },
        })
        .eq('id', queueItem.id);

      console.log(
        `[QueueProcessor] ✓ Successfully processed: ${content.headline}`
      );

      return NextResponse.json({
        success: true,
        message: 'Queue item processed successfully',
        processed: true,
        queueItemId: queueItem.id,
        contentId: savedContent.id,
        headline: content.headline,
      });
    } catch (processingError) {
      const errorMessage =
        processingError instanceof Error
          ? processingError.message
          : 'Unknown error';

      console.error(
        `[QueueProcessor] Error processing ${queueItem.id}:`,
        errorMessage
      );

      // Check if we should retry or mark as failed
      const shouldRetry =
        (queueItem.attempts || 0) < (queueItem.max_attempts || 3);

      await supabaseAdmin
        .from('content_generation_queue')
        .update({
          status: shouldRetry ? 'pending' : 'failed',
          error_message: errorMessage,
          completed_at: shouldRetry ? null : new Date().toISOString(),
        })
        .eq('id', queueItem.id);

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
