# Open Questions & Unknowns

Collected uncertainties that need clarification before Letdown can ship a
reliable Phase 1 MVP or progress toward automation.

## Product & Experience

- What is the primary success metric for the educational landing page beyond
  scroll depth (e.g., quiz completion, time-on-page, donation intent)?
  - Time on page, clicking a helpful/unhelpful button, donations
- Which user personas are we targeting first, and how does that shape tone,
  imagery, and CTA choices?
  - Right now, right wingers are the most at risk. A good persona is a
    conservative in their 40s-70s
- What content structure is required on the educational page (sections, sourcing
  standards, citation format)?
  - Hero should be attention grabbing that they've been tricked but that there
    are millions like them. We can be compassionate and empathetic, guiding them
    to a path of understanding much like a sales page guides someone to
    purchase.
- How do we handle repeat visitors—do they see new explanations, or can they
  bypass the “letdown” to reach deeper content?
  - Using AI generated content will help it feel fresh even if they're been
    duped twice/
- What happens after the educational reveal (newsletter signup, donation prompt,
  share flow), and how are those prioritized?
  - Donation is at the very bottom, probably in the footer. It has to be classy
    and not too forward. The focus on the page is 100% education, in a humble,
    non-snarky way. We have to love these people and show them that it's not
    their fault, it's the companies with billions of dollars trying to steal
    their attention that are at fault.

## Content Operations

- Who owns topic selection and headline approval during Phase 1, and what SLAs
  exist for review/turnaround?
  - I do. Make the review process easy, with one click publishing
- Which sources define “trending,” and what qualifies a topic for inclusion
  (volume, recency, geographic bounds)?
  - This will require testing. Recency is probably the most important but we
    should include all factors so we can ab test over time.
- What guardrails keep left/right coverage balanced (ratio per week, per
  campaign)?
  - This is a common misconception and fallacy... that the truth must lie
    somewhere in the middle. That will not always be the case. Truth > balance.
    Its ok if we are not completely neutral, what's important is we only promote
    the truth on our site and that we don't go out of our way to be partisan.
- Are there words, themes, or topics that must never be used even if trending
  (e.g., mass shootings, personal tragedies)?
  - No, we are in a time where anything goes, whether we like it or not.
- How are supporting images curated or generated in Phase 1—do we allow manual
  uploads, or must everything come from the AI generator?
  - Everything must be automated through AI. If we have too many manual steps we
    will die.
- Is there a standardized template for the educational breakdown, or does each
  campaign require custom copy?
  - Its a mix. We will have a lot of standard copy but we should also include a
    breakdown of the duping headline and why its wrong and what the truth really
    is.

## Ethics & Legal

- Where is the explicit disclosure explaining Letdown’s tactic surfaced to the
  user, and is it legally sufficient?
  - We can have a legal page that plainly explains the purpose of the site and
    anything we need to protect ourselves. I'll have my lawyer review it.
- What is the threshold for “harmful content” that triggers immediate takedown
  or requires manual escalation?
  - I will be reviewing everything so we don't have that risk.
- Do we have a privacy policy, terms of service, and data processing agreement
  ready for Facebook’s app review and user trust?
  - Lets include pages for those things. You have everything you need to write
    them.
- How do we handle GDPR/CCPA data subject requests given we log detailed
  analytics events?
  - Lets follow all the rules. Industry standard.
- Who serves as the ethics reviewer, and what authority do they have to block a
  campaign or feature launch?
  - I do. I will make those calls.
- Under what conditions do we intentionally violate Facebook TOS, and who signs
  off before that happens?
  - I will make the call. Zuck does not have the moral high ground here.

## Engineering & Architecture

- What is the concrete Supabase schema for Phase 1 posts, events, templates, and
  audit logs (tables, required fields, relationships)?
  - Claude knows what to do.
- How are manual headlines and educational content authored—rich text editor,
  Markdown, or structured form inputs?
  - Markdown (maybe with frontmatter)
- What is the exact landing page routing structure (`/reveal/[slug]`,
  `/campaign/[id]`, etc.) and how are slugs generated?
  - Literally just `/the-name-of-the-headline`
- How do we version content so we can update an educational page without
  breaking existing campaign links?
  - The standard educational content will be separate from teh tailored AI
    content. Each should be able to be updated without breaking the page.
- What is the fallback plan if the chosen Phase 1 LLM or image provider is
  unavailable—do we block publication or allow manual edits?
  - Surface an error and include a button on the dashboard to retry
- Which environments are required day one (local, staging, production), and how
  is data synced between them?
  - Just production. The app will be local during development and the db will be
    in cloud supabase

## Automation & Scheduling

- Even in Phase 1, do we need dry-run modes or preview queues in the dashboard
  before manual posting happens?
  - Yes. We need transparent review with one-click posting.
- How will we store and surface manual share links for Facebook posts, and what
  metadata accompanies them?
  - I guess in the db?
- What triggers the weekly analytics review—calendar reminders, automated report
  emails, or dashboard views?
  - Dashboard views and macos notifications
- When Phase 2 automation begins, what acceptance criteria must the scheduler,
  queueing, and retry logic meet before going live?
  - Fully robust

## Analytics & Data

- What constitutes a “campaign” for reporting purposes, and how do we aggregate
  per-topic vs. per-headline analytics?
  - We can categorize by trending topic
- How long do we retain raw analytics events, and do we need aggregation jobs to
  keep tables manageable?
  - Forever. We should use free and cheap tools like GA, posthog, or clickhouse
- Which metrics must be exposed in Phase 1 (CTR, scroll %, exit rates, donation
  clicks), and where are they viewed?
  - All the above
- Do we require consent banners or cookie notices before tracking events,
  especially for EU visitors?
  - Yeah, probably bottom banner

## Security & Operations

- How are API keys, Facebook tokens, and Supabase secrets stored in development
  and production (e.g., 1Password, Netlify secrets)?
  - .env file and env variables in netlify or sup
- Who has access to production credentials, and what is the rotation policy for
  compromised keys?
  - Only me and you do
- What is the incident response playbook if a headline goes viral for the wrong
  reason or a platform bans our pages?
  - I will deal with it
- Which channel receives the alert notifications promised in the backlog (Slack
  workspace, email distro), and who is on-call?
  - Mac notifications are fine
- How do we audit access to the admin dashboard and ensure least privilege for
  contributors?
  - There is no org, just me

## Compliance & External Dependencies

- What is the timeline for Facebook Business verification and app review, and
  who owns each step?
  - I do. We need to do it as fast as possible
- Are there rate-limit or quota constraints for Google Trends, NewsAPI, or other
  data sources we plan to use later?
  - Do some research and find out
- Do we need legal counsel before purchasing aged pages or working with VAs
  overseas to manage accounts?
  - Yes, we wont do that on day 1
- Are there insurance or liability considerations if users claim the
  bait-and-switch caused reputational harm?
  - Yes, we are formulating a plan

## Testing & QA

- What level of automated test coverage is required before Phase 1 launch (unit,
  integration, end-to-end)?
  - Consider test coverage part of phase 2
- Who signs off on nightly integration test failures, and what is the expected
  time-to-fix SLA?
  - Me
- Do we need a beta group or private staging audience to validate the
  educational experience before public release?
  - I will do the validation

## Governance & Roadmap

- What decision-making forum determines when Phase 1 exit criteria are met and
  Phase 2 can begin?
  - I will decide
- How do we capture and resolve disagreements between growth goals and ethical
  guardrails?
  - You're responsible for growth. I will handle ethics because I am human.
- What is the cadence for updating the ethics and architecture documents as the
  system evolves?
  - Anytime there is new or clarifying information

Clarifying these items early will prevent costly rework and reduce the risk of
shipping a brittle or misaligned MVP.
