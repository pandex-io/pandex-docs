---
title: "Stop scraping Légifrance, EUR-Lex and BOE: one API for official law in 25 countries"
description: "Every national legal publisher has its own format, ids and quirks. Here is one way to read them all through a single JSON API, with versions, dates and linked citations."
---

If you have built anything on legal text, you have probably written a scraper for an official legal publisher. Maybe Légifrance, maybe EUR-Lex, maybe the BOE. It worked, and then you needed a second country.

I have written a lot of these. The official publishers are good, and most now offer open data: DILA publishes the French LEGI and case law dumps, the EU Publications Office runs Cellar, the BOE has an open-data API, Germany has Gesetze im Internet, the Netherlands has wetten.overheid.nl. The problem is not that the data is missing. The problem is that every one of them is different:

- **Formats.** XML in one schema per publisher, sometimes several per publisher, plus HTML, PDF and zipped Formex. The same idea, "article 5, paragraph 2", is marked up in a dozen ways.
- **Identifiers.** CELEX numbers, ELI URIs, ECLIs, LEGITEXT ids, BOE-A ids, BWB ids. Citations in the text use none of them; they say "article 6:162 BW" or "§ 823 BGB".
- **Versions.** Some publishers give every consolidated version with its dates, some only the current text, some publish amendments and leave the consolidation to you.
- **Updates.** Each has its own feed, schedule and way of telling you what changed.

Then you need to keep all of it running. Every schema change or new rate limit turns into an evening of fixing.

That is the work Pandex does, so you do not have to. It serves official legislation and case law from 25 countries and the EU, taken from the official sources, with every past version and its dates, with citations linked to the passage they point at, and it is updated every night. This post shows what that looks like from the developer side.

## Why official sources

For legal work the source is not a detail. A secondary copy of a statute can be out of date, mis-consolidated, or missing a paragraph, and nothing tells you. The official publisher is the reference everyone else is checked against.

So every answer from Pandex carries a link to the official publisher's page for the text, and the text in its official wording and language. When your application quotes a law, the reader can click through and see the same words on Légifrance, the BOE or EUR-Lex. If you build anything that a lawyer, an auditor or a regulator will read, that link is what makes the answer checkable.

## One request shape for every country

Setup is one package and a key. A free key takes a minute at [pandex.io/key](https://www.pandex.io/key).

```bash
pip install requests
export PANDEX_KEY=your_key
```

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

Here is the general rule of tort liability in France, Spain and Germany, plus the damages article of the GDPR, from four different official publishers, with the same call:

```python
# The same tort rule in three systems, from three official publishers,
# with one request shape.
for query, jur in [
    ("article 1240 code civil", "fr"),         # Legifrance (DILA LEGI)
    ("artículo 1902 Código Civil", "es"),      # BOE
    ("§ 823 BGB", "de"),                       # Gesetze im Internet
    ("32016R0679 art 82", "eu"),               # EUR-Lex / Cellar
]:
    h = call("search", query=query, jurisdiction=jur, limit=1)["hits"][0]
    print(f'{h["id"]}#{h["element"]}  wording from {h["valid_from"]}')
    print(f'  {h["title"][:80]}')
    print(f'  {h["url"]}')
    print(f'  {h["text"][:140].replace(chr(10), " ")} ...\n')
```

Output:

```text
fr.dila_legi:LEGITEXT000006070721#art_1240  wording from 2016-10-01
  Code civil
  https://www.legifrance.gouv.fr/loda/id/LEGITEXT000006070721
  Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer. ...

es.boe_consolidada:BOE-A-1889-4763#art_1902  wording from 1889-08-16
  Real Decreto de 24 de julio de 1889 por el que se publica el Código Civil.
  https://www.boe.es/buscar/act.php?id=BOE-A-1889-4763
  El que por acción u omisión causa daño a otro, interviniendo culpa o negligencia, está obligado a reparar el daño causado. ...

de.gii:BJNR001950896#art_823  wording from 2026-11-20
  BGB
  https://www.gesetze-im-internet.de/bgb/
  § 823 (1) Wer vorsätzlich oder fahrlässig das Leben, den Körper, die Gesundheit, die Freiheit, das Eigentum oder ein sonstiges Recht eines a ...

eu.legislation:32016R0679#art_82  wording from 2016-04-27
  Regulation (EU) 2016/679 of the European Parliament and of the Council of 27 Apr
  https://publications.europa.eu/resource/cellar/3e485e15-11bd-11e6-ba9a-01aa75ed71a1.0006.02/zip
  1. Any person who has suffered material or non-material damage as a result of an infringement of this Regulation shall have the right to rec ...
```

Four publishers, four id schemes, one response shape. A few things to notice:

- The query is the citation as a lawyer writes it. `search` recognises citations like `§ 823 BGB`, `artículo 1902 Código Civil`, ECLIs and CELEX numbers, and answers with that text first. Plain words work too; write them in the language of the documents and set `jurisdiction`.
- Every id is `source:native-id`, and the native id is the publisher's own (LEGITEXT, BOE-A, CELEX). You can map back to the publisher's systems without a lookup table.
- `valid_from` is the day the wording you got took effect. Where a publisher only offers the current consolidation, as Gesetze im Internet does, it is the day of that consolidation. Pass `at` to `get_document` to read any earlier wording, and `history: true` for the list of versions.
- `url` is the official page.

## Formats

The API answers JSON by default. Add `?format=text` and it answers the same content as plain text written for a model, which is what the MCP server sends:

```bash
curl -s "https://api.pandex.io/v1/outline?format=text" \
  -H "Authorization: Bearer $PANDEX_KEY" \
  -H "content-type: application/json" \
  -d '{"id": "32016R0679", "lang": "en", "under": "chp_iii", "max_tokens": 400}'
```

```text
... (General Data Protection Regulation) ... [eu.legislation:32016R0679] · en
chp_iii  III Rights of the data subject
  chp_iii.sec_1  1 Transparency and modalities
    art_12  12 Transparent information, communication and modalities for the exercise of the rights of the data subject
  chp_iii.sec_2  2 Information and access to personal data
    art_13  … art_15 (3 articles)
  chp_iii.sec_3  3 Rectification and erasure
    art_16  … art_20 (5 articles)
  ...
```

Texts that exist in several languages are held in each of them. EU law comes in the 24 official languages; pass `lang` to pick one. Swiss federal law, Belgian and Canadian texts work the same way.

Every operation is also an MCP tool with the same arguments, so the code you test against the REST API behaves the same when an agent calls it. The full spec is at [api.pandex.io/openapi.json](https://api.pandex.io/openapi.json).

## Citations, linked

Statutes and judgments cite each other constantly, and the citations are the most useful structure in legal text. They are also the hardest part to build yourself: you need to parse "Article 17(3)(a) of Regulation (EU) 2016/679" in every language and citation style, and resolve it to the right document and article.

Pandex does that across sources. `get_citations` answers what cites an article or a decision, the most-cited first, with the passage the citation stands in, or what a document cites:

```python
# Which judgments cite article 17 GDPR (right to erasure), the most-cited first,
# each with the passage that cites it.
res = call("citations", id="32016R0679", element="art_17", limit=5)
print(res["total"], "citations of", res["id"], "art. 17")
for c in res["held"]:
    print(f'{c["date"]}  {c["id"]}  {c["title"][:70]}')
    if c["quote"]:
        print("   ", c["quote"][:160].replace("\n", " "))

# And what the GDPR itself cites, outward.
out = call("citations", id="32016R0679", direction="out", limit=5)
for c in out["held"]:
    print(f'{c["relation"]:8} {c["id"]}  {c["title"][:70]}')
```

Output:

```text
73 citations of eu.legislation:32016R0679 art. 17
2022-02-24  eu.caselaw:62020CJ0175  Judgment of the Court (Fifth Chamber) of 24 February 2022. SIA 'SS' v 
    However, Article 23 of Regulation 2016/679 authorises the European Union and Member States to adopt a ‘legislative measure’ restricting the scope of the obligat
2019-09-24  eu.caselaw:62017CJ0136  Judgment of the Court (Grand Chamber) of 24 September 2019. GC and Oth
    Article 17 of Regulation 2016/679, headed ‘Right to erasure (“right to be forgotten”)’, reads as follows: ‘1. The data subject shall have the right to obtain fr
2022-12-08  eu.caselaw:62020CJ0460  Judgment of the Court (Grand Chamber) of 8 December 2022. TU and RE v 
    This request for a preliminary ruling concerns the interpretation of Article 17(3)(a) of Regulation (EU) 2016/679 of the European Parliament and of the Council 
2023-05-04  eu.caselaw:62021CJ0487  Judgment of the Court (First Chamber) of 4 May 2023. F.F. v Österreich
    In particular, that right of access is necessary to enable the data subject to exercise, depending on the circumstances, his or her right to rectification, righ
2023-12-07  eu.caselaw:62022CJ0026  Judgment of the Court (First Chamber) of 7 December 2023. UF and AB v 
    These requests for a preliminary ruling concern the interpretation of Articles 7 and 8 of the Charter of Fundamental Rights of the European Union (‘the Charter’
cites    eu.legislation:12012E/TXT  Consolidated version of the Treaty on the Functioning of the European 
cites    eu.legislation:12012P/TXT  Charter of Fundamental Rights of the European Union
cites    eu.legislation:32002L0058  Directive 2002/58/EC of the European Parliament and of the Council of 
cites    eu.legislation:32011R0182  Regulation (EU) No 182/2011 of the European Parliament and of the Coun
cites    eu.legislation:32000L0031  Directive 2000/31/EC of the European Parliament and of the Council of
```

The citations point at the article, not only the document, so "which judgments discuss the right to erasure" is one call rather than a full-text search for "Article 17" and a lot of filtering. Citations whose target is not held are still listed, as written, under `not_held`.

## What you still own

An API does not remove all the work. You still decide what to index, how to chunk it, how to rank for your users, and how to show the law to them. What it removes is the part that is the same for everyone: fetching, parsing, versioning and linking the official texts of every country you care about, and noticing every night what changed.

If you already have a scraper for one publisher that works, keep it. The case for one API is the second country, the tenth, and the night the schema changes.

## Links

- Free key: [https://www.pandex.io/key](https://www.pandex.io/key)
- Docs: [https://docs.pandex.io](https://docs.pandex.io)
- What is covered, per country and court: `GET /v1/sources`, or [pandex.io/coverage](https://www.pandex.io/coverage)

If a source you need is missing, write to me at vasco@pandex.io and say which one.
