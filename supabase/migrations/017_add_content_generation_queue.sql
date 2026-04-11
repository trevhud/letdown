-- Content generation queue for async processing
-- This table stores work items that need to be processed by the content generation worker

CREATE TABLE content_generation_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID REFERENCES trending_topics(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  sentiment TEXT NOT NULL CHECK (sentiment IN ('left', 'right', 'neutral')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  priority INTEGER DEFAULT 0, -- Higher priority processed first
  attempts INTEGER DEFAULT 0, -- Number of processing attempts
  max_attempts INTEGER DEFAULT 3, -- Max retries before marking as failed
  error_message TEXT, -- Last error if failed
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ, -- When processing started
  completed_at TIMESTAMPTZ, -- When completed
  result JSONB -- Final result (content_id, headline, etc.)
);

-- Indexes for efficient queue processing
CREATE INDEX idx_queue_status_priority ON content_generation_queue(status, priority DESC, created_at);
CREATE INDEX idx_queue_created_at ON content_generation_queue(created_at DESC);
CREATE INDEX idx_queue_topic_id ON content_generation_queue(topic_id);

-- RLS policies
ALTER TABLE content_generation_queue ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read queue items
CREATE POLICY "Allow authenticated to read queue"
  ON content_generation_queue
  FOR SELECT
  TO authenticated
  USING (true);

-- Allow service role to manage queue
CREATE POLICY "Allow service role to manage queue"
  ON content_generation_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Function to clean up old completed/failed items (older than 7 days)
CREATE OR REPLACE FUNCTION cleanup_old_queue_items()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM content_generation_queue
  WHERE status IN ('completed', 'failed')
    AND completed_at < NOW() - INTERVAL '7 days';
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION cleanup_old_queue_items() TO postgres;

COMMENT ON TABLE content_generation_queue IS
'Queue for async content generation. Items are created by the main endpoint and processed by a worker that polls this table.';

COMMENT ON FUNCTION cleanup_old_queue_items IS
'Removes completed and failed queue items older than 7 days to prevent table bloat.';
