# Facebook Page Creation Automation

Documentation of the manual page creation process via Facebook Business Manager, captured from Playwright MCP automation.

## Successful Test: "Concerned Citizens of America"

**Page Details:**

- Name: Concerned Citizens of America
- Category: News & media website
- Bio: Promoting media literacy and critical thinking.
- Page ID: [REDACTED]
- Business: [REDACTED]

## Complete Workflow

### 1. Navigate to Pages Section

- Start URL: `https://business.facebook.com/latest/settings/pages?business_id={BUSINESS_ID}`
- Click: `button[name="Add"]` → Opens dropdown menu

### 2. Initiate Page Creation

- Click: "Create a new Facebook Page" option
- Opens: Modal dialog with 3-step wizard (Details → Confirm → Done)

### 3. Fill Page Details (Step 1)

#### Page Name Field

- Selector: `role=textbox[name="Page name"]`
- Action: Fill with page name
- Example: "Concerned Citizens of America"

#### Category Selection

- Selector: `role=combobox[name="Category"]`
- **Important:** Category dropdown uses autocomplete with partial matching
- **Challenge:** Typing and pressing Enter may select wrong option (first in list)
- **Solution:**
  1. Type category name slowly to trigger autocomplete
  2. Wait for dropdown to show options
  3. Click exact match from dropdown list
  4. DO NOT press Enter immediately after typing

**Category Workaround:**

```typescript
// BAD - May select wrong option
await page
  .getByRole('combobox', { name: 'Category' })
  .fill('Community Organization');
await page.keyboard.press('Enter'); // ❌ Selected "Restaurant" instead

// GOOD - Type slowly and click match
await page
  .getByRole('combobox', { name: 'Category' })
  .pressSequentially('News & Media Website', { delay: 50 });
await page.getByText('News & media website').click(); // ✅ Exact match
```

**Available Categories from YAML:**

- Community Organization (12 pages)
- News & Media Website (5 pages)
- Nonprofit Organization (3 pages)
- Educational Organization (2 pages)

#### Bio Field (Optional)

- Selector: `role=textbox[name="Bio∙Optional"]`
- Action: Fill with description
- Example: "Promoting media literacy and critical thinking."

#### Navigation to Confirmation

- Click: `button[name="Next"]`
- Opens: Confirmation screen with summary

### 4. Confirm Page Creation (Step 2)

#### Review Page Details

Display shows:

- Facebook Page badge
- Page name
- Category
- Bio

#### Accept Terms

- Selector: Checkbox for "Meta Commercial Terms and Pages, Groups and Events Policies"
- Action: Click checkbox to agree
- **Required:** Must be checked before creating

#### Create Page

- Click: `button[name="Create Page"]`
- Shows: Loading state with progressbar
- Wait: For success message

### 5. Success Confirmation (Step 3)

#### Success Dialog

- Heading: "Page created successfully"
- Message: "The {Page Name} Page has been created and added to the {Business Name} business portfolio."
- Action: Click `button[name="Done"]`

#### Result

Returns to Pages list showing:

- New page in grid
- Page ID visible in details panel
- Full control assigned to creator

## Key Selectors Reference

```typescript
const selectors = {
  // Navigation
  addButton: 'button[name="Add"]',
  createNewPage: 'Create a new Facebook Page',

  // Step 1: Details
  pageNameInput: 'role=textbox[name="Page name"]',
  categoryCombobox: 'role=combobox[name="Category"]',
  bioInput: 'role=textbox[name="Bio∙Optional"]',
  nextButton: 'button[name="Next"]',

  // Step 2: Confirm
  termsCheckbox: '#js_gf', // May vary, use page snapshot
  createButton: 'button[name="Create Page"]',

  // Step 3: Done
  doneButton: 'button[name="Done"]',
  successHeading: 'Page created successfully',
};
```

## Common Issues

### 1. Category Autocomplete

**Problem:** Pressing Enter after typing selects first dropdown option, not typed value
**Solution:** Use `.click()` on exact match from dropdown instead of Enter

### 2. Category Not Found

**Problem:** Exact category name from YAML not in Facebook's list
**Solution:** Use alternative category from YAML that matches Facebook's options

- "Community Organization" → Try "News & Media Website"
- Both are valid categories from the YAML file

### 3. Terms Checkbox Selector

**Problem:** Checkbox ID may be dynamically generated
**Solution:** Take snapshot and find checkbox in context of terms text

## Automation Strategy

### Batch Creation Approach

1. Read all pages from `docs/facebook-page-names.yaml`
2. For each page:
   - Navigate to Pages section
   - Click Add → Create new Facebook Page
   - Fill form fields with YAML data
   - Handle category matching carefully
   - Accept terms and create
   - Wait for success confirmation
   - Extract Page ID from success/list view
   - Save Page ID to database
3. Rate limiting: Add delays between creations to avoid triggering spam detection

### Data Extraction

After successful creation, extract:

- Page ID: From details panel or URL
- Page URL: `https://facebook.com/{PAGE_ID}` or from "View on Facebook" button
- Creation timestamp: Current time

### Error Handling

- Category mismatch: Fall back to alternative category from YAML
- Rate limiting: Detect error messages and pause automation
- Session timeout: Re-authenticate if needed
- Network errors: Retry with exponential backoff

## Next Steps

1. Create TypeScript automation script at `scripts/create-facebook-page.ts`
2. Integrate with YAML file reading
3. Add database insertion for Page ID storage
4. Implement error handling and logging
5. Add rate limiting (e.g., 1 page per minute)
6. Test on remaining 19 pages from YAML file
