# Documentation

[`README.md`](../README.md) is what the project is and how to run it; [`AGENTS.md`](../AGENTS.md) is the working
agreement for whoever edits here. Everything else is here.

| | |
|---|---|
| [`DEVELOPMENT.md`](DEVELOPMENT.md) | the harnesses and what each probe cannot see |
| [`ENGINEERING.md`](ENGINEERING.md) | traps already paid for, one line each, with the issue that measured it |
| [`VERTICALITY.md`](VERTICALITY.md) | the height-grid design, its kinds, what is open |
| [`ROADMAP.md`](ROADMAP.md) | north star and priority rubric — not status, which is [issues](https://github.com/lioreshai/breach-protocol-flash-next/issues) |
| [`RELEASE.md`](RELEASE.md) | when this ships a version, and the steps |
| [`screens/`](screens/) | the README's screenshots and [`provenance.json`](screens/provenance.json), one row per shot: its bytes, the route DEV was installed by, the deal it dealt. `recap.js check` gates each row against the bytes it embeds |

`node tools/docs.js` budgets every markdown file in the repository — size, and two checks that stop the set
growing back: no `path:line` citation (a line number rots; name the symbol), and no markdown status list,
because that is the tracker restated and wrong within a day.

Three habits keep prose short, and they are why this set is now a tenth of what it was: **cite the tool that
prints the number**, never transcribe it; **give every rule one home**, since a rule copied into three files is
correct only by luck; and **when an instrument is superseded, keep the lesson and drop the archaeology** — git
remembers the rest, and these files are for whoever is working now. PR evidence belongs in the PR.
