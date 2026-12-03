---
title: "Give your AI agent the real law: an MCP server for official legislation and case law"
description: "Connect Claude Code, Claude Desktop or Cursor to official legislation and case law from 25 countries and the EU, with every past version and its dates."
---

Ask a general model what article 1382 of the French Civil Code says and you will usually get the famous tort rule: whoever causes damage to another by their fault must repair it. That was true for over two hundred years. Since 1 October 2016 article 1382 is about presumptions of fact; the tort rule moved to article 1240.

The model is not lying. It learned the law from text written before the reform, and nothing tells it the article number now points to something else. That is the whole problem with legal answers from memory: law has dates, and a model has no way to know which version it is quoting.

I build Pandex to fix that for agents. It serves official legislation and case law from 25 countries and the EU, taken from the official publishers, with every past version of an article and the dates each one was in force, and with the citations between documents linked. It updates nightly. This post shows how to plug it into Claude Code, Claude Desktop and Cursor over MCP, what to ask, and how the versions work.

## What the server gives the model

The MCP server lives at `https://api.pandex.io/mcp` and speaks streamable HTTP. It has six read-only tools:

| Tool | What it does |
|---|---|
| `search` | Find passages of laws and decisions. A citation like `§ 823 BGB` or `32016R0679 art 17` is answered with that text first. |
| `get_document` | Read a law, one article or a decision, also as it stood on a past day. |
| `get_outline` | The structure of a long law: parts, chapters, articles. |
| `get_citations` | What cites an article or a decision, most-cited first, and what it cites. |
| `get_changes` | What changed in a law, a source or a country, newest first. |
| `list_sources` | What is held, per country, and as of which day. |

Every answer is text written for a model: the passage in its official wording, the dates it was in force, a link to the official publisher, and an id in square brackets the model can pass to the next tool.

## Get a key

The server needs a key. A free one takes a minute at [pandex.io/key](https://www.pandex.io/key). Below, replace `YOUR_KEY` with it.

Before wiring it into a client, check it works with one JSON-RPC call:

```bash
curl -s https://api.pandex.io/mcp \
  -H "Authorization: Bearer YOUR_KEY" \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_document","arguments":{"id":"Code civil","element":"1382","at":"2015-06-01","history":true,"cases":false}}}'
```

The text in the result starts like this:

```text
Code civil
code · 1804-03-21 · in force 1804-03-21– · fr · cited by 219346
id fr.dila_legi:LEGITEXT000006070721 · legifrance=LEGITEXT000006070721
https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006070721

Versions of art_1382: 1804-03-21–2016-10-01, 2016-10-01–

Livre III : ... › Chapitre II : Des délits et des quasi-délits.
[art_1382] article 1382 (wording in force 1804-03-21–2016-10-01)
Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer.
```

That is the tort rule, as it read on 1 June 2015, with the period it was in force and the list of all versions. Drop `at` and you get today's wording, which is the rule on presumptions.

## Claude Code

One command:

```bash
claude mcp add --transport http pandex https://api.pandex.io/mcp \
  --header "Authorization: Bearer YOUR_KEY"
```

Run `/mcp` inside Claude Code to see it connected with its six tools.

## Claude Desktop (and claude.ai)

Go to **Settings → Connectors → Add custom connector**, name it Pandex, and paste the address with your key in it:

```text
https://api.pandex.io/mcp/YOUR_KEY
```

That form exists for clients that take an address and nothing else. Treat the URL like a password.

## Cursor

In `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{
  "mcpServers": {
    "pandex": {
      "url": "https://api.pandex.io/mcp",
      "headers": { "Authorization": "Bearer YOUR_KEY" }
    }
  }
}
```

The same shape works in most other clients that take a URL and headers. VS Code, Windsurf and Zed have their own file names; the [connect page](https://docs.pandex.io/mcp/connect) lists them.

## Three questions to try

These are the kind of questions where a model without sources tends to answer confidently and wrong. With the server connected, it looks things up instead.

**1. "What did article 1382 of the French Civil Code say in 2015, and what does it say now?"**

The model calls `get_document` twice: once with `at: "2015-06-01"`, once without. It gets the two wordings, the dates of each version, and can tell you that the tort rule now sits in article 1240. Each answer carries the Légifrance link, so you can check it.

**2. "Which judgments of the Court of Justice cite article 17 of the GDPR, and what do they say about it?"**

The model calls `get_citations` with `id: "32016R0679"` and `element: "art_17"`. It gets the judgments that cite the right to erasure, the most-cited first, each with the passage where the citation stands; among them *GC and Others v Commission* (2019) and *TU and RE v Google* (2022). Then it can read any of them with `get_document`.

**3. "Compare the general tort rule in Germany, Spain and France. Quote the articles."**

The model calls `search` three times, with `§ 823 BGB`, `artículo 1902 Código Civil` and `article 1240 code civil`, each with the right jurisdiction. It gets the three articles in their official languages, from Gesetze im Internet, the BOE and Légifrance, and can compare them while quoting the actual words rather than a paraphrase it half remembers.

A good habit is to tell the model in your system prompt or project instructions to quote the passage and give the link for every legal claim. The answers carry both, so it costs nothing.

## How versions with dates work

This is the part that matters most for legal work, so it is worth a closer look.

Every article of a law is held as a series of wordings. Each wording has a `valid_from` and a `valid_to` day. The current one has no end date. When you ask for a text with `at`, you get the wording that was in force on that day:

- No `at`: the wording in force today.
- `at: "2015-06-01"`: the wording in force on that day.
- `history: true` with one article: the periods of every version, oldest first, and for each whether its words changed or only its punctuation or spacing did (`changed` or `typography`).

Wordings that are published but not yet in force are held too. `get_changes` lists them with `coming: true`, so an agent can warn that a rule is about to change, not only that it did.

Search follows the same idea. Each passage says whether it is in force, not yet in force, or no longer in force, and the ones not in force come after the ones that are. Set `at` on a search to rank by what was in force on a past day.

How far back versions go depends on the source. The `held_from` field in an answer and the [coverage page](https://www.pandex.io/coverage) tell you where each source starts. If a version is older than what is held, the answer says so instead of guessing.

## What I would not do

Do not let the model answer legal questions from memory and then "verify" with a search at the end. Have it look up first and answer from what it read. The tools are cheap and an answer is usually two or three calls: `search` to find the article, `get_document` to read it on the day that matters, `get_citations` for the case law on it.

And keep a human in the loop for anything that decides a real case. The server gives the model the right text; it does not make the model a lawyer.

## Try it

- Free key: [https://www.pandex.io/key](https://www.pandex.io/key)
- Docs: [https://docs.pandex.io](https://docs.pandex.io)

If a source you need is missing, or an answer looks wrong, write to me at vasco@pandex.io. I read everything.
