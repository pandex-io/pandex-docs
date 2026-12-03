---
title: "Ask what the law said on a past date: point-in-time legislation for RAG"
description: "Most legal RAG pipelines index today's text and answer questions about the past with it. Here is how to retrieve the wording that was in force on a given day, in Python."
---

A tenant asks about a lease signed in 2015. An employee asks about a dismissal from 2019. An auditor asks which rule applied when a transaction happened. In each case the right answer depends on the law as it read on that day, not as it reads now.

Most legal RAG pipelines get this wrong in a quiet way. They scrape or download the current consolidated text, chunk it, embed it, and answer every question with it. The retrieval is fine. The text is just from the wrong year.

Here is a small example of how wrong that can be. Article 1382 of the French Civil Code held the general rule of tort liability from 1804 until 30 September 2016. On 1 October 2016 a reform renumbered the code: the tort rule moved to article 1240, and article 1382 now deals with presumptions of fact. Same article number, unrelated content. A pipeline built on today's text will tell you that a 2015 tort case turns on how judges weigh presumptions.

This post shows how to do it properly with the Pandex API: find an article, read it as it stood on a past day, list its versions, diff two of them, and keep an index current with the changes. Pandex serves official legislation and case law from 25 countries and the EU, every past version with its dates, straight from the official publishers, updated nightly. All code below runs against the live API.

## Setup

You need Python 3, `requests`, and a key. A free one takes a minute at [pandex.io/key](https://www.pandex.io/key).

```bash
pip install requests
export PANDEX_KEY=your_key
```

Every operation is a POST with a JSON body. One helper covers them all:

```python
import difflib
import os
from datetime import date, timedelta

import requests

API = "https://api.pandex.io/v1"
KEY = os.environ["PANDEX_KEY"]


def call(op, **args):
    r = requests.post(
        f"{API}/{op}",
        json=args,
        headers={"Authorization": f"Bearer {KEY}"},
        timeout=60,
    )
    r.raise_for_status()
    return r.json()
```

## 1. Find the article, then read it on a day

`search` takes words or a citation. A citation such as `article 1382 code civil`, `§ 823 BGB` or `32016R0679 art 17` is answered with that text first. Then `get_document` (`/v1/document`) reads one article; `at` picks the day, `history` adds the periods of all its versions.

```python
# 1. Find the article. A citation is answered with that text first.
hit = call("search", query="article 1382 code civil", jurisdiction="fr", limit=1)["hits"][0]
print(hit["title"], hit["element"], hit["valid_from"], hit["status"])
print(hit["url"])

# 2. Read it as it stood on a past day, with the periods of every version.
LAW, ART = hit["id"], "1382"
old = call("document", id=LAW, element=ART, at="2015-06-01", history=True, cases=False)
new = call("document", id=LAW, element=ART, cases=False)

for d in (old, new):
    el = d["elements"][0]
    print(f'\n{el["label"]}, in force {el["valid_from"]} to {el["valid_to"] or "today"}:')
    print(el["text"])

print("\nversions:", old["history"])
print("wording:", old["history_wording"])

# 3. Diff the two wordings.
a = old["elements"][0]["text"].splitlines()
b = new["elements"][0]["text"].splitlines()
print()
for line in difflib.unified_diff(a, b, "2015-06-01", "today", lineterm=""):
    print(line)
```

Output:

```text
Code civil art_1382 2016-10-01 in_force
https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006070721

article 1382, in force 1804-03-21 to 2016-10-01:
Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer.

article 1382, in force 2016-10-01 to today:
Les présomptions qui ne sont pas établies par la loi, sont laissées à l'appréciation du juge, qui ne doit les admettre que si elles sont graves, précises et concordantes, et dans les cas seulement où la loi admet la preuve par tout moyen.

versions: [['1804-03-21', '2016-10-01'], ['2016-10-01', None]]
wording: [None, 'changed']

--- 2015-06-01
+++ today
@@ -1 +1 @@
-Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer.
+Les présomptions qui ne sont pas établies par la loi, sont laissées à l'appréciation du juge, qui ne doit les admettre que si elles sont graves, précises et concordantes, et dans les cas seulement où la loi admet la preuve par tout moyen.
```

What to notice:

- Each element comes with `valid_from` and `valid_to`. `valid_to` is null for the wording in force today.
- `history` lists every period of that article, oldest first. `history_wording` says for each version whether its words changed (`changed`) or only punctuation, quotes or spacing did (`typography`). That lets you skip re-embedding a version that only fixed an apostrophe.
- The `url` points to the official publisher, here Légifrance. Put it in your citations so a reader can check the source.
- Long articles come in pieces of at most `max_tokens` (default 1,500, up to 8,000). The answer has a `next` value; pass it back as `from` to read on.

## 2. Retrieval that respects the date

For RAG, the date belongs in the retrieval step, not in the prompt. If the question is about 2015, the context the model sees should be the 2015 wording, labelled with its period, so the model cannot mix it up with today's.

Search takes `at` too: it ranks by what was in force on that day and marks each passage `in_force`, `not_yet_in_force` or repealed relative to it. To be sure the text itself is the one of that day, read each hit with `get_document` and the same `at`:

```python
def legal_context(question, on_date, jurisdiction, k=4):
    """The articles that match, each in the wording it had on `on_date`."""
    hits = call(
        "search", query=question, jurisdiction=jurisdiction,
        kind="legislation", at=on_date, limit=k,
    )["hits"]
    blocks = []
    for h in hits:
        # Read the article as it stood on that day: its wording and its period.
        d = call("document", id=h["id"], element=h["element"], at=on_date, cases=False)
        if not d["elements"]:
            continue  # the article did not exist yet on that day
        el = d["elements"][0]
        period = f'{el["valid_from"]} to {el["valid_to"] or "today"}'
        blocks.append(
            f'[{d["id"]}#{el["element"]}] {d["title"][:80]}, {el["label"]}\n'
            f'Wording in force {period}. Source: {d["url"]}\n{el["text"]}'
        )
    return "\n\n".join(blocks)


print(legal_context("article 1382 code civil", "2015-06-01", "fr", k=1))
print()
print(legal_context("article 1382 code civil", "2025-06-01", "fr", k=1))
```

Output:

```text
[fr.dila_legi:LEGITEXT000006070721#art_1382] Code civil, article 1382
Wording in force 1804-03-21 to 2016-10-01. Source: https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006070721
Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer.

[fr.dila_legi:LEGITEXT000006070721#art_1382] Code civil, article 1382
Wording in force 2016-10-01 to today. Source: https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006070721
Les présomptions qui ne sont pas établies par la loi, sont laissées à l'appréciation du juge, qui ne doit les admettre que si elles sont graves, précises et concordantes, et dans les cas seulement où la loi admet la preuve par tout moyen.
```

Same question, two dates, two different texts, each with its period and source. That block goes straight into the prompt. I also tell the model to quote from the block and give the period it quotes from; with the dates in the context it does that reliably.

A few practical notes:

- Take the date from the facts of the question (the date of the contract, the event, the decision), not from today. If the user does not give one, ask, or default to today and say so.
- Keep the `id#element` pair as your chunk key. It is stable across versions, so the same article on different days is the same key with a different validity period.
- If you also embed locally, store `valid_from` and `valid_to` as metadata on every chunk and filter on them at query time. Never let two versions of one article compete in the same similarity search without that filter.

## 3. Keep the index current: what changed

Laws change all the time, and many changes are published before they take effect. `get_changes` (`/v1/changes`) lists, newest first, every article whose wording was amended, inserted or repealed, for one law, one source or a whole country. With `typography: false` it leaves out amendments that only touched punctuation or spacing.

This script lists the changes to Spanish consolidated law in the last 30 days, then diffs one amended article against the wording before it:

```python
def text(law, element, at):
    """The whole wording of one article on a day. Long ones come in pieces."""
    parts, start = [], None
    while True:
        args = dict(id=law, element=element, at=at, cases=False, max_tokens=8000)
        if start:
            args["from"] = start
        d = call("document", **args)
        parts += [e["text"] for e in d["elements"] if e["element"] == element]
        start = d.get("next")
        if not start or not start.startswith(element + "+"):
            return "".join(parts)


# Articles of Spanish consolidated law whose words changed in the last 30 days,
# leaving out amendments that only touch punctuation or spacing.
today = date.today()
res = call(
    "changes",
    jurisdiction="es",
    since=str(today - timedelta(days=30)),
    until=str(today),
    typography=False,
    limit=5,
)
print(res["total"], "changes, source read on", res["as_of"])
for c in res["changes"]:
    print(f'{c["from"]}  {c["change"]:9} {c["label"][:38]:38}  {c["title"][:55]}')

# For one amended article: the wording before and after, as a diff.
c = next(c for c in res["changes"] if c["change"] == "amended")
before = text(c["id"], c["element"], c["previous_from"])
after = text(c["id"], c["element"], c["from"])
print(f'\n{c["title"][:70]}, {c["label"]}')
for line in difflib.unified_diff(
    before.splitlines(), after.splitlines(), c["previous_from"], c["from"], lineterm=""
):
    print(line)
```

When I ran it on 3 December 2026, the top of the output looked like this:

```text
1156 changes, source read on 2026-12-03
2026-12-01  amended   Artículo 20. Exenciones en operaciones  Ley 37/1992, de 28 de diciembre, del Impuesto sobre el 
2026-12-01  amended   Artículo 91. Tipos impositivos reducid  Ley 37/1992, de 28 de diciembre, del Impuesto sobre el 
2026-12-01  amended   Artículo 18. Situación de incapacidad   Real Decreto Legislativo 1/2000, de 9 de junio, por el 
2026-12-01  amended   Artículo 19. Régimen de la incapacidad  Real Decreto Legislativo 3/2000, de 23 de junio, por el
2026-12-01  amended   Artículo 19. Situación de incapacidad   Real Decreto Legislativo 4/2000, de 23 de junio, por el

Ley 37/1992, de 28 de diciembre, del Impuesto sobre el Valor Añadido., Artículo 20. Exenciones en operaciones interiores.
--- 2026-10-08
+++ 2026-12-01
@@ -146,6 +146,9 @@
 e') Los arrendamientos de apartamentos o viviendas amueblados cuando concurran cualquiera de las siguientes circunstancias:
 – El arrendador se obligue a la prestación de alguno de los servicios complementarios propios de la industria hotelera, tales como los de restaurante, limpieza, lavado de ropa u otros análogos.
 – Su duración a favor de un mismo arrendatario no supere las 30 noches, excepto si se produce en el apartamento o vivienda arrendada en la que el arrendador tenga su residencia habitual, en cuyo caso estarán exentos.
+Téngase en cuenta que la actualización de esta letra produce efectos el 1 de diciembre de 2026, según establece el art. 7.1 del Real Decreto-ley 26/2026, de 29 de septiembre. Ref. BOE-A-2026-20266#a7
+Redacción anterior:
...
```

That diff is a change to the Spanish VAT act that took effect on 1 December 2026, about short-term rentals of furnished flats, and the BOE's own consolidation notes that come with it. The output will differ the day you run it, which is the point.

Some details that matter when you build on this:

- `from` is the day the new wording takes effect; `previous_from` is the day the wording before it did. Read both with `at` and you have the two sides of the diff.
- Wordings not yet in force are listed too, with `coming: true`. Index them with their future `valid_from` rather than dropping them, so a question about next year gets next year's rule.
- One law by its id gives every change held. A source or a whole country goes five years back. Page with `offset`.
- To keep an index fresh, run it daily with `since` set to the day you last ran it, re-read only the articles listed, and re-embed only those with `wording: "changed"`. The data is refreshed from the official sources every night.

## The short version

- Legal questions have a date. Retrieve on that date, not on today.
- Put the validity period and the official link next to every passage you give the model.
- Watch changes per article instead of re-downloading whole codes.

## Links

- Free key: [https://www.pandex.io/key](https://www.pandex.io/key)
- Docs: [https://docs.pandex.io](https://docs.pandex.io), including the guides on [reading the law on a past day](https://docs.pandex.io/guides/point-in-time/) and [following changes](https://docs.pandex.io/guides/changes/).

Questions or a country you need: vasco@pandex.io.
