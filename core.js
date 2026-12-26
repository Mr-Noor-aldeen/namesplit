/* Splitting one written name into parts, and joining parts back into one name. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NAMESPLIT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PARTICLES = /^(van|von|der|den|de|del|della|da|di|du|la|le|bin|ibn|al|el|abu|st|ste|mac|mc)$/i;
  var SUFFIXES = /^(jr|sr|ii|iii|iv|v|phd|md|msc|bsc|esq|ret)$/i;
  // The words an Arabic first name is built from, and the words that link a name to the
  // family name after it. Both are joined rather than split, because neither stands alone.
  var ARABIC_JOINER = /^(\u0639\u0628\u062F|\u0623\u0628\u0648|\u0627\u0628\u0648|\u0623\u0628\u064A|\u0627\u0628\u064A|\u0623\u0645|\u0627\u0645)$/;
  var ARABIC_LINK = /^(\u0628\u0646|\u0627\u0628\u0646|\u0628\u0646\u062A)$/;

  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text) || /^[+=@]/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  function tidy(value) {
    return String(value == null ? '' : value)
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // One written name into first, middle, last and suffix. It does not invent a part that is not there.
  function splitName(raw, options) {
    options = options || {};
    var original = String(raw == null ? '' : raw);
    var out = { input: original, first: '', middle: '', last: '', suffix: '', ok: false, reason: '', comma: false, commaSuffix: false };
    var text = tidy(original);
    if (!text) { out.reason = 'empty'; return out; }

    out.comma = text.indexOf(',') > -1;
    var order = options.order && options.order !== 'auto' ? options.order : (out.comma ? 'last-first' : 'first-last');

    var pieces = text.split(',');
    var tail = '';
    if (pieces.length > 1) {
      tail = pieces.slice(1).join(' ').trim();
      text = pieces[0].trim();
    }

    // "John Smith, Jr." is a first name and a last name with a suffix on the end, not a last name of
    // "John Smith" with a first name of "Jr.". One comma followed by nothing but a suffix reads that way.
    if (pieces.length === 2 && tail && options.suffix !== false && SUFFIXES.test(tail.replace(/\.$/, ''))) {
      out.suffix = tail;
      out.commaSuffix = true;
      tail = '';
      order = 'first-last';
    }

    var tokens = text.split(' ').filter(function (token) { return token !== ''; });

    var trailingSuffix = tokens.length > 1 && SUFFIXES.test(tokens[tokens.length - 1].replace(/\.$/, ''));
    if (options.suffix !== false && trailingSuffix) out.suffix = tokens.pop();

    var firstPart = '';
    var lastPart = '';

    if (order === 'last-first') {
      if (tail) {
        lastPart = tokens.join(' ');
        firstPart = tail;
      } else if (tokens.length > 1) {
        // Written last name first with no comma: the first word is the last name.
        lastPart = tokens[0];
        firstPart = tokens.slice(1).join(' ');
      } else {
        lastPart = tokens.join(' ');
        firstPart = '';
      }
    } else if (tokens.length === 1) {
      lastPart = tokens[0];
    } else {
      var cut = tokens.length - 1;
      // A suffix that was left in place belongs to the last name, not on its own.
      if (trailingSuffix && options.suffix === false) cut = tokens.length - 2;
      while (cut - 1 >= 0 && PARTICLES.test(tokens[cut - 1].replace(/\.$/, ''))) cut--;
      lastPart = tokens.slice(cut).join(' ');
      firstPart = tokens.slice(0, cut).join(' ');
    }

    // A suffix written after the comma: "Silva, Ana, Jr."
    if (!out.suffix && tail) {
      var tailTokens = tail.split(' ');
      var lastTail = tailTokens[tailTokens.length - 1].replace(/\.$/, '');
      if (options.suffix !== false && tailTokens.length > 1 && SUFFIXES.test(lastTail)) {
        out.suffix = tailTokens.pop();
        tail = tailTokens.join(' ');
        firstPart = tail;
      }
    }

    var firstTokens = firstPart ? firstPart.split(' ') : [];
    var lastText = lastPart;
    if (options.middle === 'merge') {
      out.first = firstPart;
      out.middle = '';
    } else if (firstTokens.length >= 2 && ARABIC_JOINER.test(firstTokens[0])) {
      // An Arabic first name is very often two words joined: عبد الله, أبو بكر, عبد الرحمن.
      // Split apart, the first name comes out as "عبد", which is not what anybody is called.
      out.first = firstTokens.slice(0, 2).join(' ');
      var rest = firstTokens.slice(2);
      if (rest.length && ARABIC_LINK.test(rest[rest.length - 1])) {
        lastText = rest[rest.length - 1] + ' ' + lastText;
        rest = rest.slice(0, -1);
      }
      out.middle = rest.join(' ');
    } else if (firstTokens.length === 1 && ARABIC_JOINER.test(firstTokens[0]) && lastText) {
      // Two words that only work together: "عبد الله" is a first name, not a first name of
      // "عبد" and a last name of "الله".
      out.first = firstTokens[0] + ' ' + lastText;
      out.middle = '';
      lastText = '';
    } else {
      out.first = firstTokens.length ? firstTokens[0] : '';
      var middleTokens = firstTokens.slice(1);
      if (middleTokens.length === 1 && ARABIC_LINK.test(middleTokens[0]) && lastText) {
        // "أحمد بن علي": the link word belongs to the family name.
        lastText = middleTokens[0] + ' ' + lastText;
        middleTokens = [];
      }
      if (middleTokens.length === 1 && ARABIC_JOINER.test(middleTokens[0]) && lastText) {
        // "محمد عبد الله": the joiner belongs to the family name, not on its own in the middle.
        lastText = middleTokens[0] + ' ' + lastText;
        middleTokens = [];
      }
      if (middleTokens.length >= 2 && ARABIC_JOINER.test(middleTokens[0])) {
        out.middle = middleTokens.slice(0, 2).join(' ') + (middleTokens.length > 2 ? ' ' + middleTokens.slice(2).join(' ') : '');
      } else {
        out.middle = middleTokens.join(' ');
      }
    }
    out.last = lastText;

    if (!out.first && !out.last) { out.reason = 'nothing that reads as a name'; return out; }
    out.ok = true;
    if (!out.first) out.reason = 'no first name: the cell holds one word';
    return out;
  }

  function splitColumn(rows, options) {
    options = options || {};
    var column = Number(options.column);
    var out = {
      rows: (rows || []).map(function (row) { return row.slice(); }),
      column: column, headers: [], total: 0, ok: 0, empty: 0, failed: [],
      oneWord: 0, commaOrder: 0, withMiddle: 0, withSuffix: 0, reason: ''
    };
    if (!rows || !rows.length) return out;
    if (isNaN(column) || column < 0 || column >= (rows[0] || []).length) {
      out.reason = 'that column is not in the file';
      return out;
    }

    var parts = [];
    for (var r = 1; r < rows.length; r++) {
      out.total++;
      var split = splitName(rows[r][column], options);
      if (split.reason === 'empty') { out.empty++; parts.push(null); continue; }
      if (!split.ok) { out.failed.push({ row: r + 1, value: split.input, reason: split.reason }); parts.push(null); continue; }
      out.ok++;
      if (!split.first) out.oneWord++;
      // A comma that only carried a suffix is not a last-name-first name, so it is not counted as one.
      if (split.comma && !split.commaSuffix) out.commaOrder++;
      if (split.middle) out.withMiddle++;
      if (split.suffix) out.withSuffix++;
      parts.push(split);
    }

    var names = ['first', 'last'];
    if (out.withMiddle) names.splice(1, 0, 'middle');
    if (out.withSuffix) names.push('suffix');
    var headerFor = { first: 'first_name', middle: 'middle_name', last: 'last_name', suffix: 'suffix' };
    out.headers = names.map(function (name) { return headerFor[name]; });

    var keepOriginal = options.keepOriginal !== false;
    var insertAt = keepOriginal ? column + 1 : column;

    out.rows = out.rows.map(function (row, index) {
      if (index === 0) {
        var head = row.slice();
        if (!keepOriginal) head.splice(column, 1);
        return head.slice(0, insertAt).concat(out.headers, head.slice(insertAt));
      }
      var split = parts[index - 1];
      var values = names.map(function (name) { return split ? split[name] : ''; });
      var base = row.slice();
      if (!keepOriginal) base.splice(column, 1);
      return base.slice(0, insertAt).concat(values, base.slice(insertAt));
    });

    return out;
  }

  function joinColumns(rows, options) {
    options = options || {};
    var columns = (options.columns || []).map(Number).filter(function (n) { return !isNaN(n); });
    var separator = options.separator === undefined ? ' ' : String(options.separator);
    var out = {
      rows: (rows || []).map(function (row) { return row.slice(); }),
      columns: columns, header: options.header || 'full_name', total: 0, filled: 0, empty: 0, reason: ''
    };
    if (!rows || !rows.length) return out;
    if (!columns.length) { out.reason = 'no columns chosen to join'; return out; }
    var width = (rows[0] || []).length;
    if (columns.some(function (c) { return c < 0 || c >= width; })) {
      out.reason = 'one of those columns is not in the file';
      return out;
    }

    var insertAt = Math.max.apply(null, columns) + 1;
    out.rows = out.rows.map(function (row, index) {
      if (index === 0) {
        return row.slice(0, insertAt).concat([out.header], row.slice(insertAt));
      }
      out.total++;
      var parts = columns.map(function (c) { return tidy(row[c]); })
        .filter(function (value) { return value !== ''; });
      if (!parts.length) out.empty++; else out.filled++;
      return row.slice(0, insertAt).concat([parts.join(separator)], row.slice(insertAt));
    });
    return out;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    headerNames: headerNames,
    tidy: tidy,
    splitName: splitName,
    splitColumn: splitColumn,
    joinColumns: joinColumns,
    decodeBytes: decodeBytes
  };
});
