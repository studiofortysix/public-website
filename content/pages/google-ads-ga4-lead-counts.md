---
title: "Why do Google Ads and GA4 show different lead counts?"
seo_title: "Why Google Ads and GA4 Lead Counts Differ"
meta_description: "Check which actions, dates and traffic sources Google Ads and GA4 are counting. A practical example for marketing teams comparing leads with their CRM."
url: "/resources/google-ads-ga4-lead-counts/"
og_image: "/images/og-image-v2.png"
lastmod: "2027-01-01"
draft: false
---

By [Warrick Hunter](/about/), Studio 46

Google Ads can credit a lead to the day someone clicked an ad. A GA4 event report can show that same enquiry on the day the person sent the form. If those dates fall in different months, both reports can be working correctly and still give you different totals.

Here’s how I’d work through that question with a marketing team.

## Follow one enquiry across the month

Imagine someone clicks your search ad on 31 March and sends a form on 2 April. The website accepts the enquiry, the GA4 lead event fires and Google Ads credits the conversion to that click.

- **March** gets the conversion in the usual Google Ads Conversions column.
- **April** gets the event in GA4. It also gets the new enquiry in your CRM if you create the record on receipt.

In Google Ads, add **Conversions (by conv. time)** alongside **Conversions** for the same conversion action. The April enquiry should move into April in the new column. The first column helps evaluate the advertising you ran in March. The second is more helpful when checking what arrived in April.

## Compare the same actions

Choose one form and one conversion action. Does your Google Ads figure include calls or bookings as well? Does GA4 count a click on the button even if the visitor gets a validation error?

Ask a colleague to talk you through what happens between pressing Send and seeing a new lead in the CRM. Write down the step each system measures. A useful definition for a website enquiry might be “the website accepted the form and recorded it once”.

## Check which channel gets the credit

A person might return through an email link after first clicking a paid ad. GA4’s session report can show an email visit while Google Ads credits an earlier ad interaction. Comparing a paid-search row from that session report with Ads conversions mixes two different questions.

Check the date range, time zone, attribution settings, conversion window and how each tool counts repeat actions. Allow for reporting delays. Leave unexplained differences visible until you can account for them.

## What would you tell your manager?

Suppose April’s Ads report shows 42 conversions by click date and 48 by conversion date. Your CRM has 45 accepted website enquiries attributed to paid search. These are illustrative figures.

You can explain why changing the Ads date basis changes the total by six. You can’t yet conclude that three leads went missing. First establish whether the 48 and the 45 describe the same group of people, on the same dates, using the same attribution rule.

For a staffing decision, start with the enquiries your team actually received. For a budget decision, follow each campaign’s enquiries through to paying customers.

[Try the campaign worksheet](/resources/ga4-campaign-worksheet/) or [bring your own reporting question to an in-house GA4 workshop](/google-analytics-training/).

Google explains [conversion timing in Ads](https://support.google.com/google-ads/answer/6270625?hl=en-GB) and [the difference between conversions and GA4 key events](https://support.google.com/analytics/answer/13965727?hl=en).
