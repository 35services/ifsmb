---
layout: page
title: What my reviews at Wayfair say
lead: A summary of four years of performance reviews at Wayfair (2021–2025) – the praise and the growth areas.
permalink: /challenges/wie-kann-man-an-vielen-schulen-wirken/feedback/
linked: [/challenges/wie-kann-man-an-vielen-schulen-wirken/, /challenges/wie-kann-man-an-vielen-schulen-wirken/reference-letter/, /team/falko-richter/]
uuid: 6062162d-633d-43fa-a603-250c274de85e
---

I joined Wayfair in Berlin in 2021 as a mobile engineer in payments: building the frontend payments SDK for Android and iOS that brought PayPal, Klarna and Afterpay into the Wayfair apps. I learned a lot at Wayfair and grew a lot – these reviews are part of how. This page summarises what my managers and peers wrote, in my own words and with a few short quotes. Names, internal details and numbers stay out. Back to the [Dayjob section]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/' | relative_url }}). The full [📄 reference letter]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/reference-letter/' | relative_url }}) is online, too.

**Overall:** every cycle ended with "consistently met our high expectations" ("You consistently added value to your team and Wayfair as a whole") – in winter 2023 with "frequently above our high expectations" for both *We Win Together* and *We Are Always Improving*. The 2025 cycle: "Achieves".

## Strengths
{: #strengths}

**Knowledge sharing and bringing people together** – the theme in every single review.

- Picked up brown-bag talks and got others to present, co-organised and facilitated the payments round table and a lunch-and-learn series, hosted the app-extended meeting, helped reboot the Berlin engineering guild.
- Was asked to join the app architects group and became a regular in the App Technical Review – as a payments engineer outside the app team.
- Was made community captain when a new organisation was formed: "recognised by senior leadership".
- Team rituals: Thursday breakfast, fika time, retros that "became more dynamic and fun", icebreakers at the all-hands.
- Onboarded colleagues who joined temporarily: "he graciously owned the process and walked me through the codebase".

> "Falko, working together with others and encouraging knowledge sharing is a great strength that you continuously demonstrate."

**Ownership, incidents and operational excellence**

- Took ownership of incidents right after joining and volunteered as the incident contact for the busiest shopping week of the year.
- "Key to success for implementing company wide standards for handling incidents" – in my own team and in others; pushed for and contributed to post-mortems, documented the gaps in the process. Other teams reached out to learn from it.
- After my first on-call shift: grouped and prioritised the incidents and took them to the responsible teams with root causes and ideas for better runbooks.
- Chased problems that blocked many people, not just me: VPN issues for remote work, errors in the shared development environment.

**Data, monitoring and going end to end**

- Built anomaly detection monitors for the payments backend-for-frontend, moved system health data into Datadog so it became useful at team and company level, and put important dashboards into Terraform so changes are peer-reviewed.
- Dug into why logs were throttled on some platforms and documented it; shared how to get data from the monolith into Datadog.
- "Added observability and monitoring to your toolchain … an effective multiplier."

**Technical ownership and architecture**

- Technical owner of the first multi-month initiative: embedding the new payments SDK and delivering PayPal on Android, later Klarna and Afterpay.
- Built a sample app with a stubbed backend, so others could work on payment components without the full Wayfair app – "these kind of tools help us move forward quickly with less dependency on other teams".
- Pushed a shared UI components team to introduce semantic versioning and a changelog, and wrote "Android standards for internally maintained modules" – so the first decoupled library went live without production incidents.
- Reviewed frameworks before using them and found improvements that "benefited all platforms"; deprecated old APIs carefully with migration hints for stakeholders.

> "Falko models a growth mindset with great questions and ideas for positive, impacting change."

**Improving processes**

- A strong "boy scout mentality": fixing missing docs on the way and explaining how to use them.
- Introduced a sprint self-reflection meeting, moved sprint preparation to the platform representatives, ran bug bashes, documented a feature-toggle release process with a timeline of actions.

## Growth areas – and what I do with them today
{: #growth}

The reviews were honest about where I had to grow. I take them seriously; most of them shaped how I work now.

| Feedback | What I do today |
|---|---|
| Design solutions upfront and let the team give feedback before implementing; break big initiatives into independent end-to-end deliverables | Plans and user stories first, prototypes in a separate repository, one pull request per change ([how this website works]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/' | relative_url }}#dayjob)) |
| Pull requests did too many things at once; separate refactorings from features | Small, focused pull requests with a changelog entry each |
| Prioritise: I sometimes got into threads and bugs that weren't the most critical; look for the big picture | [Todos]({{ '/todos/' | relative_url }}) sorted by urgency and importance, open questions collected as [challenges]({{ '/challenges/' | relative_url }}) |
| Communicate risks and blockers early, over-communicate with non-technical peers | Written summaries after talks and a heads-up before anything becomes a surprise |
| Feedback sometimes came across too direct; my presence can be overwhelming ("there's just 'as much Falko' I can get in a day") | Coaching in non-aggressive communication, "I" statements, leaving room for others to come up with ideas first |
| Consider others' solutions as much as my own | Decisions sit with whoever knows the subject best (knowledge and competence hierarchies) |
| Own my development plan and use my manager for it | This page and the [self-assessment]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/' | relative_url }}#dayjob) |
| Define how to work together with remote colleagues in other time zones | Clear agreements first, check-ins with a date, re-evaluate with data |

One piece of advice I keep in mind:

> "Make sure to don't lose your customer focus and care for the products you build because you end up adjusting too much to the corporate world ;)"

[← Back to the challenge „Wie kann man an vielen Schulen wirken?“ (Dayjob)]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/' | relative_url }}#dayjob){: .back-link}
