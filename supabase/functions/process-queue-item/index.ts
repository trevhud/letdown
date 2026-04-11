import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@0.30.1';
import Replicate from 'npm:replicate@0.30.2';

// Import shared utilities (works in Deno via relative path)
import {
  buildContentPrompt,
  searchWithTavily,
  parseAIResponse,
  validateSources as validateSourceURLs,
  AI_CONFIG,
  type GeneratedContent,
  type Source,
} from '../../../src/lib/content-generation-shared.ts';
import { generateWithReplicateSDK } from '../../../src/lib/image-generation-shared.ts';
import { validateGeneratedContent } from '../../../src/lib/validation-shared.ts';
import {
  ErrorMessages,
  ProcessingStage,
  logError,
  formatProcessingError,
  isRetryableError,
} from '../../../src/lib/error-handling-shared.ts';

// Verify API secret
function verifyApiSecret(req: Request): boolean {
  const apiSecret = req.headers.get('x-api-secret');
  const expectedSecret = Deno.env.get('CRON_SECRET');

  if (!expectedSecret) {
    console.warn('[QueueProcessor] CRON_SECRET not configured');
    return false;
  }

  return apiSecret === expectedSecret;
}

serve(async req => {
  try {
    // Verify API secret
    if (!verifyApiSecret(req)) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Initialize Supabase client with service role
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get the next pending item with highest priority
    const { data: queueItem, error: fetchError } = await supabase
      .from('content_generation_queue')
      .select('*')
      .eq('status', 'pending')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .single();

    if (fetchError || !queueItem) {
      console.log('[QueueProcessor] No pending items in queue');
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No pending items to process',
          processed: false,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    console.log(
      `[QueueProcessor] Processing queue item ${queueItem.id}: ${queueItem.topic}`
    );

    // Mark as processing
    await supabase
      .from('content_generation_queue')
      .update({
        status: 'processing',
        started_at: new Date().toISOString(),
        attempts: (queueItem.attempts || 0) + 1,
      })
      .eq('id', queueItem.id);

    try {
      // Initialize Anthropic client
      const anthropic = new Anthropic({
        apiKey: Deno.env.get('ANTHROPIC_API_KEY'),
      });

      // Step 1: Search for credible sources using shared utility
      console.log(`[QueueProcessor] Searching for sources...`);
      let sources: Source[] = [];
      let searchContext = '';

      try {
        const tavilyApiKey = Deno.env.get('TAVILY_API_KEY');
        if (tavilyApiKey) {
          const searchResult = await searchWithTavily(
            queueItem.topic,
            tavilyApiKey
          );
          sources = searchResult.sources;
          searchContext = searchResult.searchContext;
          console.log(`[QueueProcessor] Found ${sources.length} sources`);
        } else {
          console.warn(
            '[QueueProcessor] TAVILY_API_KEY not configured, skipping source search'
          );
        }
      } catch (searchError) {
        console.error('[QueueProcessor] Source search failed:', searchError);
        // Continue without sources
      }

      // Step 2: Generate content with AI using shared prompt builder
      console.log(`[QueueProcessor] Generating content...`);

      const contentPrompt = buildContentPrompt({
        topic: queueItem.topic,
        sentiment: queueItem.sentiment as 'left' | 'right' | 'neutral',
        sources,
        searchContext,
      });

      const message = await anthropic.messages.create({
        model: AI_CONFIG.model,
        max_tokens: AI_CONFIG.maxTokens,
        temperature: AI_CONFIG.temperature,
        messages: [
          {
            role: 'user',
            content: contentPrompt,
          },
        ],
      });

      // Parse AI response using shared utility
      const contentText =
        message.content[0].type === 'text' ? message.content[0].text : '';
      const content = parseAIResponse<GeneratedContent>(contentText);

      // Validate sources to prevent hallucination
      if (sources.length > 0 && content.sources && content.sources.length > 0) {
        const validation = validateSourceURLs(content.sources, sources);
        if (!validation.valid) {
          const error = new Error(ErrorMessages.AI_HALLUCINATION);
          logError(ProcessingStage.VALIDATION, error, {
            queueItemId: queueItem.id,
            topic: queueItem.topic,
            invalidSources: validation.invalidSources,
          });
          throw error;
        }
        console.log('[QueueProcessor] Source validation passed');
      }

      // Validate full content structure
      const contentValidation = validateGeneratedContent(content);
      if (!contentValidation.valid) {
        const error = new Error(
          `${ErrorMessages.AI_VALIDATION_FAILED}: ${contentValidation.errors.join(', ')}`
        );
        logError(ProcessingStage.VALIDATION, error, {
          queueItemId: queueItem.id,
          topic: queueItem.topic,
          errors: contentValidation.errors,
        });
        throw error;
      }
      console.log('[QueueProcessor] Content validation passed');

      // Generate image with Replicate (using SDK like manual generation)
      console.log(`[QueueProcessor] Generating image...`);
      let permanentImageUrl: string | null = null;

      try {
        const replicateToken = Deno.env.get('REPLICATE_API_TOKEN');
        if (!replicateToken) {
          console.error(
            '[QueueProcessor] ✗ REPLICATE_API_TOKEN not found in environment'
          );
          throw new Error(
            ErrorMessages.CONFIG_MISSING_API_KEY + ': REPLICATE_API_TOKEN'
          );
        }

        console.log('[QueueProcessor] ✓ REPLICATE_API_TOKEN found');
        console.log(
          '[QueueProcessor] Image prompt:',
          content.image_prompt?.substring(0, 100) + '...'
        );

        // Use shared Replicate SDK wrapper (same logic as manual generation)
        console.log('[QueueProcessor] Initializing Replicate SDK...');
        const replicate = new Replicate({
          auth: replicateToken,
        });

        console.log(
          '[QueueProcessor] Calling shared generateWithReplicateSDK...'
        );
        const imageUrl = await generateWithReplicateSDK(
          replicate,
          content.image_prompt || '',
          {
            outputFormat: 'webp',
            aspectRatio: '16:9',
          }
        );

        // Download and store in Supabase Storage
        console.log('[QueueProcessor] Downloading image from Replicate...');
        const imageResponse = await fetch(imageUrl);
        console.log(
          '[QueueProcessor] Image response status:',
          imageResponse.status
        );

        const imageBlob = await imageResponse.blob();
        console.log(
          '[QueueProcessor] Image blob size:',
          imageBlob.size,
          'bytes'
        );

        const imageFileName = `${content.slug}-${Date.now()}.webp`;
        console.log('[QueueProcessor] Uploading to storage as:', imageFileName);

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('post-images')
          .upload(imageFileName, imageBlob, {
            contentType: 'image/webp',
            upsert: false,
          });

        if (uploadError) {
          console.error(
            '[QueueProcessor] ✗ Storage upload error:',
            uploadError
          );
          throw uploadError;
        }

        console.log(
          '[QueueProcessor] ✓ Upload successful, path:',
          uploadData.path
        );

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('post-images')
          .getPublicUrl(uploadData.path);

        permanentImageUrl = urlData.publicUrl;
        console.log(
          '[QueueProcessor] ✓ Image generated and stored successfully:',
          permanentImageUrl
        );
      } catch (imageError) {
        const error =
          imageError instanceof Error
            ? imageError
            : new Error(String(imageError));

        console.error('[QueueProcessor] ✗✗✗ IMAGE GENERATION FAILED ✗✗✗');
        console.error('[QueueProcessor] Error type:', error.constructor.name);
        console.error('[QueueProcessor] Error message:', error.message);
        console.error('[QueueProcessor] Error stack:', error.stack);

        logError(ProcessingStage.IMAGE_GENERATION, error, {
          queueItemId: queueItem.id,
          topic: queueItem.topic,
        });
        // Continue without image - not critical
        console.warn('[QueueProcessor] ⚠ Continuing without image');
      }

      // Store generated content with status='pending'
      console.log(`[QueueProcessor] Storing content...`);
      const { data: savedContent, error: contentError } = await supabase
        .from('generated_content')
        .insert({
          topic_id: queueItem.topic_id,
          headline: content.headline,
          slug: content.slug,
          image_url: permanentImageUrl,
          image_source: permanentImageUrl ? 'replicate' : null,
          image_license: permanentImageUrl ? 'AI-Generated' : null,
          image_attribution: null,
          image_license_url: null,
          person_mentioned: content.person_mentioned || null,
          sentiment: queueItem.sentiment,
          explainer_text: content.explainer_text,
          manipulation_tactics: content.manipulation_tactics,
          sources: content.sources || [],
          status: 'pending',
          ai_model: AI_CONFIG.model,
          ai_provider: 'anthropic',
          ai_temperature: AI_CONFIG.temperature,
        })
        .select()
        .single();

      if (contentError) {
        throw new Error(`Failed to store content: ${contentError.message}`);
      }

      // Mark queue item as completed
      await supabase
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

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Queue item processed successfully',
          processed: true,
          queueItemId: queueItem.id,
          contentId: savedContent.id,
          headline: content.headline,
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    } catch (processingError) {
      const error =
        processingError instanceof Error
          ? processingError
          : new Error(String(processingError));

      logError(ProcessingStage.QUEUE, error, {
        queueItemId: queueItem.id,
        topic: queueItem.topic,
        attempt: (queueItem.attempts || 0) + 1,
      });

      // Check if error is retryable and we haven't exceeded max attempts
      const shouldRetry =
        isRetryableError(error) &&
        (queueItem.attempts || 0) < (queueItem.max_attempts || 3);

      await supabase
        .from('content_generation_queue')
        .update({
          status: shouldRetry ? 'pending' : 'failed',
          error_message: error.message,
          completed_at: shouldRetry ? null : new Date().toISOString(),
        })
        .eq('id', queueItem.id);

      const attemptInfo = `${(queueItem.attempts || 0) + 1}/${queueItem.max_attempts || 3}`;
      const retryMessage = shouldRetry
        ? `Processing failed, will retry (attempt ${attemptInfo})`
        : isRetryableError(error)
          ? 'Processing failed, max attempts reached'
          : 'Processing failed with non-retryable error';

      return new Response(
        JSON.stringify({
          success: false,
          message: retryMessage,
          processed: false,
          queueItemId: queueItem.id,
          error: error.message,
          willRetry: shouldRetry,
          isRetryable: isRetryableError(error),
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
  } catch (error) {
    console.error('[QueueProcessor] Fatal error:', error);
    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : 'Failed to process queue item',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
});
