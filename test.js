/* Run with: node test.js */
const assert = require('assert');
const N = require('./core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (err) { console.error('FAIL ' + name); console.error('     ' + err.message); process.exitCode = 1; }
}

test('two words are a first name and a last name', () => {
  const out = N.splitName('Ana Silva');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.last, 'Silva');
});

test('a middle name is kept apart', () => {
  const out = N.splitName('Ana Maria Silva');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.middle, 'Maria');
  assert.strictEqual(out.last, 'Silva');
});

test('last name first, after a comma', () => {
  const out = N.splitName('Silva, Ana');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.last, 'Silva');
  assert.strictEqual(out.comma, true);
});

test('last name first with a middle name after the comma', () => {
  const out = N.splitName('Silva, Ana Maria');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.middle, 'Maria');
  assert.strictEqual(out.last, 'Silva');
});

test('a particle stays with the last name', () => {
  const out = N.splitName('Ana Maria van der Berg');
  assert.strictEqual(out.last, 'van der Berg');
  assert.strictEqual(out.first, 'Ana');
});

test('a suffix is taken off the end', () => {
  const out = N.splitName('Ana Silva Jr.');
  assert.strictEqual(out.suffix, 'Jr.');
  assert.strictEqual(out.last, 'Silva');
});

test('a suffix after a second comma is taken off too', () => {
  const out = N.splitName('Silva, Ana, Jr.');
  assert.strictEqual(out.suffix, 'Jr.');
  assert.strictEqual(out.last, 'Silva');
});

test('a suffix can be left inside the name if asked', () => {
  const out = N.splitName('Ana Silva Jr.', { suffix: false });
  assert.strictEqual(out.suffix, '');
  assert.strictEqual(out.last, 'Silva Jr.');
});

test('one word is a last name and is reported as having no first name', () => {
  const out = N.splitName('Ana');
  assert.strictEqual(out.last, 'Ana');
  assert.strictEqual(out.first, '');
  assert.match(out.reason, /no first name/);
});

test('an empty cell is not a failure', () => {
  assert.strictEqual(N.splitName('').reason, 'empty');
});

test('double spaces and stray tabs are collapsed', () => {
  const out = N.splitName('  Ana   Silva  ');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.last, 'Silva');
});

test('invisible direction marks are removed', () => {
  const out = N.splitName('\u200fAna Silva\u200e');
  assert.strictEqual(out.first, 'Ana');
});

test('capitals are left as they were', () => {
  assert.strictEqual(N.splitName('SILVA, ANA').first, 'ANA');
});

test('a name in Arabic script is split the same way', () => {
  const out = N.splitName('محمد علي');
  assert.strictEqual(out.first, 'محمد');
  assert.strictEqual(out.last, 'علي');
});

test('the middle can be merged into the first name instead', () => {
  const out = N.splitName('Ana Maria Silva', { middle: 'merge' });
  assert.strictEqual(out.first, 'Ana Maria');
  assert.strictEqual(out.middle, '');
});

test('the order can be forced to last-first', () => {
  const out = N.splitName('Ana Silva', { order: 'last-first' });
  assert.strictEqual(out.last, 'Ana');
  assert.strictEqual(out.first, 'Silva');
});

const ROWS = [
  ['id', 'name', 'city'],
  ['1', 'Ana Silva', 'Lisbon'],
  ['2', 'Silva, Ben', 'Berlin'],
  ['3', 'Cara Maria Diaz', 'Milan'],
  ['4', 'Dan', 'Rome'],
  ['5', '', 'Oslo']
];

test('the split columns go in after the name column', () => {
  const out = N.splitColumn(ROWS, { column: 1 });
  assert.deepStrictEqual(out.rows[0], ['id', 'name', 'first_name', 'middle_name', 'last_name', 'city']);
  assert.deepStrictEqual(out.rows[1], ['1', 'Ana Silva', 'Ana', '', 'Silva', 'Lisbon']);
});

test('a middle-name column is added only when someone has one', () => {
  const out = N.splitColumn(ROWS, { column: 1 });
  assert.ok(out.rows[0].indexOf('middle_name') > -1);
  const plain = N.splitColumn([['name'], ['Ana Silva']], { column: 0 });
  assert.strictEqual(plain.rows[0].indexOf('middle_name'), -1);
});

test('the original column can be dropped', () => {
  const out = N.splitColumn(ROWS, { column: 1, keepOriginal: false });
  assert.deepStrictEqual(out.rows[0], ['id', 'first_name', 'middle_name', 'last_name', 'city']);
  assert.deepStrictEqual(out.rows[1], ['1', 'Ana', '', 'Silva', 'Lisbon']);
});

test('every row keeps its width', () => {
  const out = N.splitColumn(ROWS, { column: 1 });
  const width = out.rows[0].length;
  assert.ok(out.rows.every(function (row) { return row.length === width; }));
});

test('a row it cannot read is left empty and reported', () => {
  const rows = [['name'], ['   '], ['Ana Silva']];
  const out = N.splitColumn(rows, { column: 0 });
  assert.strictEqual(out.empty, 1);
  assert.strictEqual(out.rows[1][1], '');
});

test('the counts say how many rows went each way', () => {
  const out = N.splitColumn(ROWS, { column: 1 });
  assert.strictEqual(out.total, 5);
  assert.strictEqual(out.ok, 4);
  assert.strictEqual(out.empty, 1);
  assert.strictEqual(out.oneWord, 1);
  assert.strictEqual(out.commaOrder, 1);
  assert.strictEqual(out.withMiddle, 1);
});

test('a column that is not there is refused with a reason', () => {
  assert.match(N.splitColumn(ROWS, { column: 9 }).reason, /not in the file/);
});

test('the file that was loaded is not modified', () => {
  N.splitColumn(ROWS, { column: 1 });
  assert.strictEqual(ROWS[1][1], 'Ana Silva');
});

test('joining two columns gives one full name', () => {
  const rows = [['first', 'last'], ['Ana', 'Silva']];
  const out = N.joinColumns(rows, { columns: [0, 1] });
  assert.deepStrictEqual(out.rows[0], ['first', 'last', 'full_name']);
  assert.deepStrictEqual(out.rows[1], ['Ana', 'Silva', 'Ana Silva']);
});

test('a missing part is not left as a double space', () => {
  const rows = [['first', 'middle', 'last'], ['Ana', '', 'Silva']];
  const out = N.joinColumns(rows, { columns: [0, 1, 2] });
  assert.strictEqual(out.rows[1][3], 'Ana Silva');
});

test('the order of the parts follows the order of the columns chosen', () => {
  const rows = [['first', 'last'], ['Ana', 'Silva']];
  const out = N.joinColumns(rows, { columns: [1, 0] });
  assert.strictEqual(out.rows[1][2], 'Silva Ana');
});

test('another separator can be used', () => {
  const rows = [['first', 'last'], ['Ana', 'Silva']];
  const out = N.joinColumns(rows, { columns: [0, 1], separator: ', ' });
  assert.strictEqual(out.rows[1][2], 'Ana, Silva');
});

test('the joined header can be named', () => {
  const rows = [['first', 'last'], ['Ana', 'Silva']];
  const out = N.joinColumns(rows, { columns: [0, 1], header: 'name' });
  assert.strictEqual(out.rows[0][2], 'name');
});

test('a row with nothing to join is counted apart', () => {
  const rows = [['first', 'last'], ['', '']];
  const out = N.joinColumns(rows, { columns: [0, 1] });
  assert.strictEqual(out.empty, 1);
  assert.strictEqual(out.filled, 0);
});

test('joining with no columns chosen is refused with a reason', () => {
  assert.match(N.joinColumns([['a'], ['b']], { columns: [] }).reason, /no columns/);
});

test('a semicolon file is read as columns', () => {
  assert.deepStrictEqual(N.parseCsv('a;b\n1;2')[1], ['1', '2']);
});

test('a quoted comma survives a round trip', () => {
  assert.strictEqual(N.parseCsv(N.toCsv([['Silva, Ana']]))[0][0], 'Silva, Ana');
});

test('a suffix after one comma belongs to the name, not to the first name', () => {
  const out = N.splitName('John Smith, Jr.');
  assert.strictEqual(out.first, 'John');
  assert.strictEqual(out.last, 'Smith');
  assert.strictEqual(out.suffix, 'Jr.');
  const phd = N.splitName('Ana Silva, PhD');
  assert.strictEqual(phd.first, 'Ana');
  assert.strictEqual(phd.last, 'Silva');
  assert.strictEqual(phd.suffix, 'PhD');
});

test('a plain last name first with one comma still reads that way', () => {
  const out = N.splitName('Silva, Ana');
  assert.strictEqual(out.first, 'Ana');
  assert.strictEqual(out.last, 'Silva');
  assert.strictEqual(out.suffix, '');
});

test('a suffix after one comma is not counted as a last name first', () => {
  const rows = [['name'], ['John Smith, Jr.'], ['Ana Silva, PhD'], ['Silva, Ana']];
  const out = N.splitColumn(rows, { column: 0 });
  assert.strictEqual(out.commaOrder, 1);
  assert.strictEqual(out.withSuffix, 2);
  assert.deepStrictEqual(out.headers, ['first_name', 'last_name', 'suffix']);
});

test('keeps an Arabic first name that is two words together', () => {
  const a = N.splitName('\u0639\u0628\u062F \u0627\u0644\u0644\u0647 \u0645\u062D\u0645\u062F', {});
  assert.strictEqual(a.first, '\u0639\u0628\u062F \u0627\u0644\u0644\u0647');
  assert.strictEqual(a.last, '\u0645\u062D\u0645\u062F');
  const b = N.splitName('\u0623\u0628\u0648 \u0628\u0643\u0631 \u0627\u0644\u0635\u062F\u064A\u0642', {});
  assert.strictEqual(b.first, '\u0623\u0628\u0648 \u0628\u0643\u0631');
  assert.strictEqual(b.last, '\u0627\u0644\u0635\u062F\u064A\u0642');
});

test('does not leave a two-word Arabic first name alone in the middle', () => {
  const out = N.splitName('\u0645\u062D\u0645\u062F \u0639\u0628\u062F \u0627\u0644\u0644\u0647', {});
  assert.strictEqual(out.first, '\u0645\u062D\u0645\u062F');
  assert.strictEqual(out.last, '\u0639\u0628\u062F \u0627\u0644\u0644\u0647');
});

test('reads a two-word Arabic name with no family name as one first name', () => {
  const out = N.splitName('\u0639\u0628\u062F \u0627\u0644\u0644\u0647', {});
  assert.strictEqual(out.first, '\u0639\u0628\u062F \u0627\u0644\u0644\u0647');
  assert.strictEqual(out.last, '');
});

test('keeps the link word with the family name', () => {
  const out = N.splitName('\u0623\u062D\u0645\u062F \u0628\u0646 \u0639\u0644\u064A', {});
  assert.strictEqual(out.first, '\u0623\u062D\u0645\u062F');
  assert.strictEqual(out.last, '\u0628\u0646 \u0639\u0644\u064A');
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = N.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = N.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
if (passed !== 42) { console.error('expected 42 checks, ran ' + passed); process.exitCode = 1; }
