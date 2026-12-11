---
title: "When does a GA4 registration count as a new customer?"
seo_title: "GA4 Audit Case Study: Registrations and New Customers"
meta_description: "How an Auckland GA4 consultant traced a registration event to the underlying records and defined which enquiries, customers and payments a business could count."
og_image: "/images/og-image-v2.png"
url: "/work/ga4-registration-audit/"
case_study: true
draft: false
---

By Warrick Hunter, independent analytics consultant at Studio 46.

A specialist service business wanted to know which campaigns brought in new customers. Its GA4 reports included a registration completion event. To count a customer, the business required completed registration paperwork and a recorded initial payment. Reaching a page answered only part of the question.

## What I checked

I traced the enquiry, registration and payment journeys, reviewed the events in Google Analytics and Google Tag Manager, and tested selected steps on a controlled copy of the website. I then worked through the registration and payment records with the client to establish what each record could confirm.

One distinction changed the reporting plan. An existing customer could make a later payment. That payment belonged in the payments report, but counting it as a customer acquisition would give the campaign credit for winning the same business again.

## How the reporting definitions changed

- **Accepted enquiry.** Count an enquiry once the website has successfully received it. A person pressing Send can still encounter a validation error.
- **Completed registration.** Count the completed registration from the website record. Keep it as a separate measure while the initial payment is outstanding.
- **New customer.** Count a qualifying registration once, when the required paperwork is complete and the initial payment is recorded. Later instalments belong to the same registration.
- **Online payments.** Report payment transactions separately, so the team can see payment activity without inflating acquisition figures.

## What the client received

I delivered an independent audit, a measurement model specifying the trigger and evidence for each measure, developer notes and dashboard examples with illustrative figures. The team could use the plan to brief a developer and agree what its campaign reports should count. The implementation and dashboard build were scoped separately.

If your dashboard says how many people completed a form but you need to know which campaigns won customers, [discuss your tracking with me](/contact/). You can also [see what a GA4 and GTM audit covers](/ga4-gtm-audit/) or [look at a worked measurement plan](/measurement-strategy/#service-sample).
