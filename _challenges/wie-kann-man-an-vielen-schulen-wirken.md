---
title: Wie kann man an vielen Schulen wirken?
summary: Falko sucht einen Job, Quereinstieg? Honorarkraft? Was ist rechtlich und real möglich?
kind: aufgabe
status: offen
since: 2025-11-01
important: true
team: [falko-richter]
projects: [ifsmb-de]
linked: [/projects/3d-druck-ag-platanus-schule/, /projects/3d-druck-ag-rosalind-franklin-gymnasium/, /news/2026/10/19/jugend-hackt-congress-2026/, /projects/3d-druck-ag-ktg/, /projects/ktg-ag-jahr-1/, /projects/ktg-ag-jahr-2/, /news/2026/11/17/mitschreiben-leicht-gemacht/, /ornament-macher/, /projects/vorstand-beim-vow/, /team/gregor-dill/, /challenges/, /todos/, /wiedervorlage/, /projects/schild-sicherheitsbereich/, /impressum/, /challenges/wie-kann-man-an-vielen-schulen-wirken/feedback/, /challenges/wie-kann-man-an-vielen-schulen-wirken/reference-letter/, /challenges/wie-kann-man-an-vielen-schulen-wirken/certificates/, /team/alexander-riedel/, /projects/flash-radio/, /news/2026/12/16/augenrahmen-reel-pipeline/]
uuid: ea46fe73-45ee-4ad3-95b1-fdf740f627e8
---

Falko würde gerne das, was er hier bei ifsmb.de dokumentiert und ehrenamtlich macht, Vollzeit machen und damit seinen Lebensunterhalt verdienen.

* [x] Arbeit als Honorarkraft
* [x] Ehrenamtspauschalen
* [ ] [lifeteachus.org](https://www.lifeteachus.org/) gibt es für solche Programme Budget in den Schulen? Kann man das mit Honorarverträgen verbinden?
* [ ] junge-tueftler.de?

## Dayjob

> **Vorsicht: viel Text 🙂** Enthält Spuren von Selbstbeweihräucherung.

*Stichworte: Servant Leadership, Teambuilding, Sicherheit und Gefährdungsbeurteilung, IT-Sicherheit und Datenschutz, Wissen teilen, Monitoring as Code, Wissenshierarchien, Kompetenzhierarchien, rollenbasiertes Arbeiten*

Besides the work at schools, I'm looking for a full-time job as an engineering manager. This is how I see myself in that role.

**A servant leader.** I see my job as a manager as working for my team, not the other way round: clearing the way, getting people what they need, and making sure their work is seen. The people doing the work know best what is in their way, so I listen first and then help to remove it.

**In-person person** I like to to to offices and value the real interactions with my colleagues. At the same time I am a great person to have online meetings with because I have a great audio setup, multi monitor... because a great setup mostly benefits the others. I can attend meetings and take notes at the same time. I've learned that bad audio from peers destroys a remote atmosphere. I worked amazingly with my UK based iOS colleage while going to the office at Wayfair for 4 days a week.

**Close to the details.** I like to go into detail, and I don't think that contradicts trust. Knowing how things work – down to how a 3MF file is built inside or why a slicer crashes – lets me ask the right questions, judge risks honestly and help when someone is stuck. I use that knowledge to support people, not to take their work out of their hands. I love data, and I might be a bit of an overthinker – the upside is that I notice early when something is off, in a system or in a team, and can raise it while it is still small and easy to fix together.

**Trust in the people around me.** Good things happen when people are trusted with real responsibility. In the [3D printing club at the KTG]({{ '/projects/3d-druck-ag-ktg/' | relative_url }}) I share the lead with [Gregor]({{ '/team/gregor-dill/' | relative_url }}), and the children themselves looked for sponsors, kept the cash book and worked out what a vehicle costs ([first year]({{ '/projects/ktg-ag-jahr-1/' | relative_url }})). The same goes for this website: friends like [Alexander]({{ '/team/alexander-riedel/' | relative_url }}) have write access to its repository and publish their own projects and posts through their own pull requests – on the day I wrote this, [Flash Radio]({{ '/projects/flash-radio/' | relative_url }}), a radio station that makes its own music, and [how an Instagram reel for augenrahmen is made in six steps]({{ '/news/2026/12/16/augenrahmen-reel-pipeline/' | relative_url }}). He also visited the 3D printing clubs and showed the children how a file becomes something you can wear. I don't need to be the gatekeeper: the automated checks protect everyone the same way, and a review is a conversation, not a permission. Trust comes first; checking in and helping come with it.

**Trust needs safety.** Real responsibility only works when people are safe. At 35services e.V. I led the first real safety initiative, [Sicherheit an der Drehmaschine](https://35services.de/2026/sicherheit-an-der-drehmachine/) (safety at the lathe). For our new lathe we wrote a risk assessment (Gefährdungsbeurteilung). It builds on the accident prevention register of the Verbund Offener Werkstätten (Unglücks-Verhinderungs-Verzeichnis), on what I learned visiting the metalworkers' guild, and on ideas from many members. One long list generates two documents: the checklist next to the machine, to look at every time, and the induction checklist that every member goes through before they may use the machine at all. Everything is kept with its history, so members who haven't used the machine for a while can see what changed. The induction is built from LaTeX on GitHub (adapted from the FabLab of FAU Erlangen-Nürnberg), and a printed [safety area sign]({{ '/projects/schild-sicherheitsbereich/' | relative_url }}) keeps the area clear during busy opening hours. We share all of it openly, so other makespaces can copy it. The same idea runs through [3D printing for our open workshop](https://35services.de/2026/3d-druck-fuer-unsere-offene-werkstatt/): every member gets access to the printers – shared remote access, live streams, a filament tool and one dashboard, reachable from outside the workshop too – with redundant access paths, and smart sockets that show the power consumption (to motivate donations) and let us cut the power remotely if something goes wrong. I set it up to be modular, so other workshops can use it as well.

**Security and privacy by habit.** I like to think I'm quite security-aware, and I treat security as part of the craft, not as someone else's job.

- **Learned it in practice:** at [Sensorberg](https://www.sensorberg.com/), a company building smart door-access hardware and apps, a large German savings bank had a security review done before integrating our solution into its banking app. That is how I learned to work with the [OWASP Top 10](https://owasp.org/www-project-top-ten/) and the [OWASP Mobile Top 10](https://owasp.org/www-project-mobile-top-10/), and I've been through real security incidents there, too.
- **Passed it on:** in an internal lunch-and-learn talk on security at Wayfair I explained, with real examples:
  - broken access control: never trust an ID from the URL, derive it from the authenticated session;
  - insecure data storage on mobile devices;
  - logs as a risk of their own: privacy problems quickly become security problems, so log as little as possible.
- **Security expert for my organisation at Wayfair:** I handled several security incidents personally, from detection and mitigation to elimination and the post-mortem.
- **My advice to every engineer:** know the common risks, put them into the definition of done, and think about them while designing an API.
- **AI-assisted security analyses, already in early 2025:** I used Claude to write small "white papers" that follow the sensitive personal data of one endpoint through every service:
  - Is it stored in a database?
  - Is the encryption really end-to-end, or decrypted on the way?
  - What ends up in the logs?
  - Which single feature flag or configuration change would expose it?
  
  Every claim is backed by code, the prompts are kept alongside, and the recommendations at the end are prioritised. One of them became a cross-domain security analysis for Wayfair's global privacy and data protection team – thanks to the agentic tooling fast enough that the findings could be acted on right away.
- **The same thinking on this website:** [no location data in photos, no faces of children, masked email addresses]({{ '/impressum/' | relative_url }}), no external trackers, and editing only through pull requests with fine-grained tokens.

**Monitoring as code – and acting before it becomes an incident.** Ops-wise I'm a big fan of monitoring: only what we measure can we improve, and the best incident is the one that never happens. At Wayfair I led the monitoring-as-code initiative in payments and kept pushing the mindset.

- **Monitors are code:** monitors and dashboards live in Terraform and change through pull requests – peer-reviewed, versioned, reproducible. By 2025 the payments monitoring repository had grown to more than 40 projects with well over 300 monitors, most of them built from shared modules (error rate, latency, anomaly detection, restarts, CPU and memory), so every service gets the same standard.
- **Watch what customers feel:** system health as blackbox monitoring – an alert when the line goes flat, and anomaly detection against the daily and weekly pattern, combined so it only fires when both agree. Plus failure-rate monitors, an impact dashboard and SLOs for error rate and page speed.
- **On-call that works around the globe:** I set up a follow-the-sun on-call schedule with fast acknowledgement, fast mitigation and efficient post-mortems, and trained the whole Fintech & Loyalty organisation repeatedly on operational excellence and on-call standards.
- **Every alert is actionable:** each alert carries its runbook, and a noisy alert is treated as a bug.
- **Easy to contribute:** I documented how to try out a monitor change in a personal sandbox before it reaches production – including the workarounds that make old Terraform versions run on new laptops.
- **Act on warnings, let on-call sleep:** in 2023 I wrote the RFC "Avoid and act on potential future incidents" (approved). It started with a low-urgency alert that fired 58 times in one week. Looking at its real customer and business impact taught us a lot – and started a conversation with business intelligence, because the same data fed important business KPIs. The result: warnings no longer page anyone at night. They go to the team's representative during working hours, are acknowledged by a human the next business day and resolved within three business days – as stories on the team's board. At most one notification per SLO per day.

**Sharing knowledge, beyond my own team.** I share what I learn – also where nobody expects it from me. At Wayfair I was working remotely from Berlin, busy building payments, and not even really part of the extended app team. Still I became one of the regular speakers at the app team's bi-weekly technical review: 23 sessions between 2022 and 2025. I learned a lot at Wayfair and grew a lot – [📋 what my reviews there say]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/feedback/' | relative_url }}): the praise and the growth areas, and what I do with them today – the full [📄 reference letter]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/reference-letter/' | relative_url }}) and my [🎓 certificates]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/certificates/' | relative_url }}).

- **A series for newcomers:** "Starting a New Android Screen", in several episodes, with honest feedback on the new architecture from someone who had just learned it – one episode together with a colleague.
- **Ways of working:** code review etiquette (always leave with a real review, write good PR descriptions, propose solutions, be pleasant), release toggles, how many snapshots a snapshot test should have, dependency declarations, handling GraphQL schema changes.
- **Infrastructure explained:** how the corporate artifact repository is set up and why it matters, and how to debug corporate infrastructure without admin access; logging infrastructure; metric monitoring for payments; translations and their CI integration.
- **Across team borders:** payments on mobile, integrating a loyalty programme into the apps, and a discussion on AI: an AI work group, standardised documentation and transparency about AI-generated code.
- **Onboarding and handover:** I onboarded new colleagues around the world so they were productive in the payments SDK from day one, and played a key role in handing our work over to the team in India – including an AI-based knowledge hub so the knowledge stays after the transition.
- **AI for the whole team:** I led the team's agentic AI coding initiative – trying out the tools piloted in the company, using them every day and sharing what works.
- **Why:** knowledge that stays in one head or one team is a risk. Explaining something is also the best test of whether I really understood it.

**Difficult conversations.** I've had many of them, and I've grown through them. As a member of the executive board (Vorstand) of two NGOs – formerly [35services e.V.](https://35services.de/), now the [Verbund Offener Werkstätten]({{ '/projects/vorstand-beim-vow/' | relative_url }}), the German network of open workshops, both run by volunteers – I moderate between fellow board members when a disagreement turns into a power struggle, for example when resigning is used as a threat instead of arguing about the matter, and bring the conversation back to the issue itself. As a parent representative at school and district level, I talk with schools and parents about their children: helping parents see that their child needs special support – not being able to read yet is okay, but not accepting it puts the child under stress. In the 3D printing club I work with neurodivergent children, each with their own needs. I took coaching in non-aggressive communication, and "I" statements shape how I give feedback and handle conflict: say what I observe and how it affects me, ask instead of accuse.

**Knowledge and competence hierarchies, role-based work.** I know and use knowledge hierarchies, competence hierarchies and role-based working (Wissenshierarchien, Kompetenzhierarchien, rollenbasiertes Arbeiten): decisions sit with whoever knows the subject best, not with whoever has the title, and responsibilities are tied to roles rather than to persons, so they can be handed over. On the [board of the Verbund Offener Werkstätten]({{ '/projects/vorstand-beim-vow/' | relative_url }}) that means clarifying who is in charge of IT, defining an admin role and writing runbooks for handovers.

**Empowerment and growth.** What I care about most is that people grow: children who design their first part in Tinkercad ([second year]({{ '/projects/ktg-ag-jahr-2/' | relative_url }})), teachers who discover what a printer can do for their own lessons, schools that build their own makespace ([Rosalind-Franklin-Gymnasium]({{ '/projects/3d-druck-ag-rosalind-franklin-gymnasium/' | relative_url }})). I build tools so that others can do things without me – [writing on this website without knowing GitHub]({{ '/news/2026/11/17/mitschreiben-leicht-gemacht/' | relative_url }}), turning any drawing into a multicolour print with the [Ornament-Macher]({{ '/ornament-macher/' | relative_url }}). Success for me is when a team or a school runs on its own.

**A process person.** I like good processes – the kind that make the right thing the easy thing. This website is my own self-optimisation tool: [challenges]({{ '/challenges/' | relative_url }}) collect what is open, [todos]({{ '/todos/' | relative_url }}) sort what I actually tackle by urgency and importance, the [network]({{ '/network/' | relative_url }}) shows how everything connects and what happened when. Every change goes through a pull request; automated checks catch dead links, photos with location data and broken galleries before anything goes live; a changelog records what changed and why, and written rules capture what we learned so nobody has to learn it twice. I don't see process as control, but as a way to take load off people: when the routine is clear and automated, there is more room for the interesting work – and for others to join in safely.

**Team building.** I'm a strong believer in team building, and I like to organise it myself. Some of it is simply fun: a barbecue in the park, or a do-it-yourself Thanksgiving dinner at a local restaurant. Some of it builds the bond while practising the craft: at Wayfair I organised coding katas, where small teams solved a realistic problem against the clock – a bank account under the rules of Object Calisthenics (one level of indentation, no `else`, small classes) in 90 minutes, or a point-of-sale machine for a store opening in Berlin, with vouchers like "buy 3 for 2", in 60 minutes – and pushed their solutions as branches. People get to know each other through how they think and work, not only over dinner.

**How that shows in practice:**

- Listen first, then decide – and explain why.
- Make work and decisions visible: everything here is documented openly, including open questions and what didn't work.
- Hand over responsibility early and stay available as a sparring partner.
- Address conflicts early and keep them about the matter, with "I" statements instead of accusations.
- Look at the data before judging, and raise concerns early, in a supportive way.
- Treat security and privacy as part of "done": know the common risks, log as little as possible, and follow sensitive data all the way through.
- Measure before judging: monitor what customers feel, make every alert actionable, and act on warnings before they become incidents.
- Stick to facts, talk in person where possible, follow up with a written summary – and give a heads-up before anything becomes a surprise.
- Lower the barrier for others to contribute, instead of being the bottleneck myself.
- Invest in the team as a team: regular fun events, and katas where we learn together.
- Improve the process itself continuously: write down what we learned, automate the checks, and make the next time easier.
- Take on the unglamorous work that keeps a group running, as on the [board of the Verbund Offener Werkstätten]({{ '/projects/vorstand-beim-vow/' | relative_url }}): onboarding, handovers, runbooks.

### Self-assessment: first-line engineering manager

How I see myself against the competencies typically expected of a first-line software engineering manager (paraphrased, grouped in three pillars). "Growing" marks where I don't have strong examples yet and want to develop.

**Driving results**

| Competency | Evidence | Where I stand |
|---|---|---|
| Fix root causes, not symptoms | A slicer crash traced to an incomplete settings file and turned into a written rule; tiny overlaps between parts fixed at their source; a page freeze fixed with an own path parser | strong |
| Architecture and design | Several websites from one code base (federation), editing through pull requests with three-way merge, one 3MF format shared by a Python generator and the browser editor | strong |
| Ship in small increments, balance risk | New features are tried in a separate repository first, risky ones stay opt-in until tested, prototypes before polish | strong |
| Make it easy for others to contribute | Code free of site names so other instances reuse it; forms and templates so people without GitHub can write | strong |
| Quality through automation | Checks for dead links, location data in photos, galleries, end-to-end tests, watertight meshes | good |
| Safety and risk management | Led the first real safety initiative at 35services e.V.: risk assessment for the lathe with ideas from many members, generated machine and induction checklists, mandatory induction, everything versioned and shared openly; shared printers with redundant remote access, power data and remote power cut-off | strong |
| Operations and monitoring | Led monitoring as code in Wayfair payments (Terraform, shared modules, runbooks in every alert, blackbox system-health monitoring with anomaly detection); RFC on acting on warnings without waking on-call (approved, 2023) | very strong |
| Security and privacy | OWASP (web and mobile) since a bank's security review of our door-access app; internal talk on security; AI-assisted security analyses of sensitive-data flows (storage, encryption, logging) in early 2025; privacy checks built into this website | strong |
| Prioritise and adapt | [Todos]({{ '/todos/' | relative_url }}) sorted by urgency and importance, [challenges]({{ '/challenges/' | relative_url }}) collected separately | good |
| Plan and track delivery (estimates, backlog) | Follow-up dates ([Wiedervorlage]({{ '/wiedervorlage/' | relative_url }})) on every page of this site, todos and challenges; client work planned and tracked meticulously – a website move for a small business with a snapshot before every change, timestamped checks with proof and a clear next step, and a WordPress consulting project planned the same way. No sprints or estimates with a team yet | good |

**Winning together**

| Competency | Evidence | Where I stand |
|---|---|---|
| Document systems and decisions | Rules, data structures, changelog and user stories in the repositories; 200+ posts on this site | very strong |
| Align with stakeholders | Schools, parents' association, funding programmes, partners, volunteer boards | strong |
| Inclusive communication | "Makespace" instead of "Makerspace", interface in three languages, children's privacy protected | strong |
| Trust and transparency | Everything documented in the open, including what didn't work | strong |
| Psychological safety | Open calls for ideas, children design their own projects, neurodivergent children in the club | strong |
| Difficult conversations | Moderating between board members, talks with schools and parents, coaching in "I" statements | strong |
| Team building | Organised fun events (barbecue in the park, a DIY Thanksgiving dinner at a local restaurant) and coding katas at Wayfair (bank account with Object Calisthenics, point of sale with vouchers) that build bonds while practising real skills | strong |
| Coach and develop people | Clubs, co-leading with Gregor, onboarding in a volunteer board; no formal development plans yet | good / growing |
| Spot and address performance issues | Love of data helps to see issues early; no formal performance plans yet | good / growing |

**Always improving**

| Competency | Evidence | Where I stand |
|---|---|---|
| Improve processes and culture continuously | This website as a self-optimisation tool: pull requests, automated checks, written rules | very strong |
| Share progress and wins | Blog, feeds, press, talks at events | very strong |
| Mentor others | School clubs, programming workshop, youth hackathons | strong |
| Share knowledge across teams | 23 talks at Wayfair's app technical review (2022–2025) as a remote payments engineer outside that team: a multi-part series for newcomers, code review etiquette, release toggles, infrastructure, AI | very strong |
| Set goals and roadmaps | Club goals (every child builds an RC vehicle), the goal of 3D printing at many schools | good |
| Own my development | This page, the board role, coaching; trainings in coaching, leading through change and post-mortems ([🎓 certificates]({{ '/challenges/wie-kann-man-an-vielen-schulen-wirken/certificates/' | relative_url }})) | good |
| Propose improvements with success metrics | I love data; few documented examples with a success metric defined up front yet | growing |
| Give and seek feedback upward and sideways | A long history of giving feedback to the board of directors as a member: sticking to facts, in personal conversations wherever possible, followed by a written summary, and a heads-up before anything comes as a surprise. Asking for feedback on my own work is less documented yet | good |
