# Split a name column, or join one

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

A CRM wants a first name and a last name in separate fields and the export has `Silva, Ana Maria` in one. Or the other way round: two columns that need to be one name on a letter.

https://mr-noor-aldeen.github.io/namesplit/

## What it does

- Splits one column into `first_name`, `middle_name`, `last_name` and `suffix`, placed right after the name column, and adds the middle and suffix columns only when some row actually has one.
- Works out the order per row: a cell with a comma is read last name first, one without is read first name first. Either can be forced.
- Keeps a particle with the last name: `Ana Maria van der Berg` gives `van der Berg`, not `Berg`.
- Takes `Jr.`, `Sr.`, `III`, `PhD` and the rest off the end, before or after a second comma, or leaves them inside the last name if you prefer.
- Turns a one-word cell into a last name, counts those rows separately, and says so instead of inventing a first name.
- Joins columns back into one name, in the order you tick them, skipping empty parts so a missing middle name does not leave a double space.
- Keeps the original column unless you turn that off, and collapses stray spaces and invisible direction marks.

## What it does not do

It does not know that `Ana Silva` is Portuguese, that some cultures put the family name first, or which of two middle words is a second surname. There is no list of names in here: every split comes from the shape of the cell. A cell with one word is reported, not guessed at.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Forty-two checks: two words, a middle name kept, last name first after a comma, last name first with a middle name, a particle kept with the last name, a suffix taken off, a suffix after a second comma, a suffix left in on request, one word reported, an empty cell, double spaces, invisible marks, capitals kept, Arabic script, the middle merged into the first name, the order forced, the new columns placed after the name column, the middle column added only when needed, the original column dropped, every row keeping its width, an unreadable row left empty, the counts, a column that is not there, the input not modified, joining two columns, a missing part not leaving a double space, the order of the joined parts, another separator, a named header, an empty row counted apart, joining with nothing chosen, a semicolon file, and a quoted comma round trip, a suffix after one comma read as a suffix rather than as a first name, and that comma not counted as a last name first, plus Arabic names built from two words: عبد الله and أبو بكر stay one first name instead of being cut into عبد, محمد عبد الله keeps the joiner with the family name, and أحمد بن علي keeps بن with the family name.
