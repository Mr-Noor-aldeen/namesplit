(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'id,name,city',
    '1,Ana Silva,Lisbon',
    '2,"Silva, Ben",Berlin',
    '3,Cara Maria Diaz,Milan',
    '4,Dan,Rome',
    '5,Ana Maria van der Berg,Amsterdam',
    '6,Ana Silva Jr.,Porto',
    '7,,Oslo'
  ].join('\n');

  var state = { rows: null, output: null, fileName: 'data.csv', mode: 'split' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) || /^[+=@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildControls() {
    var head = NAMESPLIT.headerNames(state.rows);
    var select = $('column');
    select.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      select.appendChild(option);
    });
    var guess = 0;
    head.forEach(function (name, index) { if (/name/i.test(name)) guess = index; });
    select.value = String(guess);

    var picker = $('join-columns');
    picker.innerHTML = '';
    head.forEach(function (name, index) {
      var label = document.createElement('label');
      label.className = 'inline';
      label.innerHTML = '<input type="checkbox" value="' + index + '"> ' + escapeHtml(name);
      picker.appendChild(label);
    });
  }

  function setMode(mode) {
    state.mode = mode;
    $('mode-split').classList.toggle('on', mode === 'split');
    $('mode-join').classList.toggle('on', mode === 'join');
    $('split-options').classList.toggle('hidden', mode !== 'split');
    $('join-options').classList.toggle('hidden', mode !== 'join');
    if (state.rows) render();
  }

  function load(text, name) {
    var rows = NAMESPLIT.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    if (!state.rows) return;
    var out;
    if (state.mode === 'split') {
      out = NAMESPLIT.splitColumn(state.rows, {
        column: $('column').value,
        order: $('order').value,
        middle: $('middle').value,
        suffix: $('suffix').checked,
        keepOriginal: $('keep').checked
      });
    } else {
      var chosen = Array.prototype.slice.call($('join-columns').querySelectorAll('input:checked'))
        .map(function (input) { return Number(input.value); });
      out = NAMESPLIT.joinColumns(state.rows, {
        columns: chosen,
        separator: $('separator').value,
        header: $('join-header').value || 'full_name'
      });
    }

    if (out.reason) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(out.reason) + '</span>';
      $('preview').innerHTML = '';
      $('failed').innerHTML = '';
      $('download').disabled = true;
      state.output = null;
      return;
    }

    var summary;
    if (state.mode === 'split') {
      summary = '<span class="count">' + out.ok + '</span> of <span class="count">' + out.total +
        '</span> ' + (out.total === 1 ? 'name' : 'names') + ' split into ' + out.headers.join(', ') + '.';
      if (out.empty) summary += ' <span class="count">' + out.empty + '</span> ' + (out.empty === 1 ? 'cell was' : 'cells were') + ' empty.';
      if (out.commaOrder) summary += ' ' + out.commaOrder + (out.commaOrder === 1 ? ' was' : ' were') + ' written last name first, after a comma.';
      if (out.oneWord) summary += ' <span class="warn">' + out.oneWord + (out.oneWord === 1 ? ' held one word only, so it has' : ' held one word only, so they have') + ' a last name and no first name.</span>';
      if (out.failed.length) summary += ' <span class="warn">' + out.failed.length + ' could not be read.</span>';
    } else {
      summary = '<span class="count">' + out.filled + '</span> of <span class="count">' + out.total +
        '</span> ' + (out.total === 1 ? 'row' : 'rows') + ' joined into ' + escapeHtml(out.header) + '.';
      if (out.empty) summary += ' <span class="count">' + out.empty + '</span> had nothing to join and were left empty.';
    }
    $('summary').innerHTML = summary;

    var rows = out.rows;
    var html = '<tr>' + (rows[0] || []).map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(rows.length, 11);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit ? 'Showing the first ' + (limit - 1) + ' rows. The download has all of them.' : '';

    $('failed').innerHTML = (state.mode === 'split' && out.failed.length)
      ? '<h3>Left as they were</h3><ul class="list">' + out.failed.slice(0, 20).map(function (item) {
          return '<li>Row ' + item.row + ': <span class="mono">' + escapeHtml(item.value) +
            '</span> <span class="muted">(' + escapeHtml(item.reason) + ')</span></li>';
        }).join('') + '</ul>'
      : '';

    state.output = toCSV(rows);
    $('download').disabled = false;
  }

  $('mode-split').addEventListener('click', function () { setMode('split'); });
  $('mode-join').addEventListener('click', function () { setMode('join'); });
  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = NAMESPLIT.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-names.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  ['column', 'order', 'middle', 'suffix', 'keep', 'separator', 'join-header'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });
  $('join-columns').addEventListener('change', function () { if (state.rows) render(); });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + (state.mode === 'split' ? '-split.csv' : '-joined.csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
