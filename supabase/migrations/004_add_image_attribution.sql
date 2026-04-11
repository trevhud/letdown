-- Add image attribution and sourcing metadata to generated_content table

ALTER TABLE generated_content
ADD COLUMN image_source TEXT CHECK (image_source IN ('wikimedia', 'replicate', 'stock', 'manual'));

ALTER TABLE generated_content
ADD COLUMN image_license TEXT;

ALTER TABLE generated_content
ADD COLUMN image_attribution TEXT;

ALTER TABLE generated_content
ADD COLUMN image_license_url TEXT;

ALTER TABLE generated_content
ADD COLUMN person_mentioned TEXT;

-- Add comments for documentation
COMMENT ON COLUMN generated_content.image_source IS 'Source of the image: wikimedia (Wikimedia Commons), replicate (AI-generated), stock (stock photo), manual (user uploaded)';
COMMENT ON COLUMN generated_content.image_license IS 'License type (e.g., CC-BY-SA-4.0, Public Domain, AI-Generated)';
COMMENT ON COLUMN generated_content.image_attribution IS 'Attribution text to display (e.g., "Photo by Jane Doe via Wikimedia Commons")';
COMMENT ON COLUMN generated_content.image_license_url IS 'URL to license terms for legal compliance';
COMMENT ON COLUMN generated_content.person_mentioned IS 'Name of public figure mentioned in headline (for Wikimedia image search)';
