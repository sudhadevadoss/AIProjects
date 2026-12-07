# Take-Home Memo

**Time:** 2 hours. We mean it. If you find yourself at hour three, stop and write up what you have.

**Format:** 4–6 pages. Markdown, Google Doc, whatever. Submit as a link or attachment.

**Tools:** Use any AI tools you use day-to-day. If you do, please include the transcript — we want to discuss how you worked, not grade your prompts.

**Frame:** Optimize for "turn it on Monday and Karen uses it" over long-term elegance. We'd rather see a thoughtful v1 than a complete v3.

---

## Section 1 — Production architecture (1–2 pages)

How would you actually build this system? Components, data flow, where state lives, where LLMs are used, where humans are in the loop. Diagrams welcome but not required.

Pretend you have one engineer for six weeks. What's the architecture at the end of week six?

## Section 2 — Reading the prototype (1 page)

Give us three things the prototype gets right — instincts worth preserving in production. And three things that won't survive production — with specific reasoning.

Be specific. "Uses TypeScript" is not an instinct. "Passes the parsed fax text to the LLM rather than the PDF bytes, which trades off some fidelity for latency and cost" is.

## Section 3 — The hard parts (1–2 pages)

Pick the **two** hardest design decisions in this system. For each:

- What is the decision?
- What are the options?
- What would you choose, and why?

The choice of which two to discuss is itself signal. Pick the ones you think most shape the system's success or failure.

## Section 4 — Build plan (0.5–1 page)

Six weeks, one engineer.

- What ships in **week one** that provides value to Karen? (Not plumbing. User value.)
- What's deferred to **v2 or v3**?
- What's deliberately **never built**?

## Optional — Open questions

Up to five questions you'd want answered before starting, prioritized. Ask us what would change the shape of your design if you knew it.

---

## How we'll use this

The memo is the spine of our onsite conversation. You will walk Shane (and Chris, our senior engineer) through it in a technical deep-dive. Expect us to push back on specific choices and ask "what would you do if the threshold were lower" and "what breaks at 10x scale" questions. The memo does not need to be airtight — it needs to be yours.

## What we're not looking for

- Polish. It's a memo, not a whitepaper.
- Completeness. Pick what matters; skip what doesn't.
- Defensive writing. If you're uncertain, say so. "I would need to look at a week of production data before committing to X" is a good answer.

## One last thing

Healthcare has real clinical consequences. When you design this, imagine the fax that misroutes on Monday morning and what happens to the patient. That framing should show up in your memo somewhere.
