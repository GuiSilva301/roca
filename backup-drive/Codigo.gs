/* Backup diário do sistema da roça (Firebase fazenda-buritis) no Google Drive.
   Gera um arquivo .json no mesmo formato que a tela de resgate do site aceita
   (abrir o site com ?resgate no fim do endereço → "Restaurar de um arquivo").
   Fotos e documentos (fotos, anexos, anexos_partes) e as cópias (backups) ficam de fora. */
const PROJETO = 'fazenda-buritis';
const PASTA = 'Backups - Sistema da Roça';
const COLECOES = ['dados', 'animais', 'eventos', 'tratamentos', 'pesagens'];
const DIAS_GUARDAR = 90;

function backupDiario() {
  const token = ScriptApp.getOAuthToken();
  const lido = {};
  COLECOES.forEach(function (c) { lido[c] = listar_(c, token); });
  const geral = lido.dados.filter(function (d) { return d.id === 'geral'; })[0];
  if (!geral) throw new Error('O documento dados/geral não existe no Firebase. Nenhum backup foi gravado.');
  // formato do site: { cad, animais:[{id,...}], eventos, tratamentos, pesagens }
  const out = { formato: 'roca', versao: 1, gerado: new Date().toISOString(), origem: 'Google Drive', projeto: PROJETO, cad: geral.dados };
  COLECOES.forEach(function (c) {
    if (c === 'dados') return;
    out[c] = lido[c].map(function (d) { const o = { id: d.id }; for (const k in d.dados) o[k] = d.dados[k]; return o; });
  });
  const pasta = pasta_();
  const nome = 'backup_' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd_HH-mm') + '.json';
  pasta.createFile(nome, JSON.stringify(out), 'application/json');
  limpar_(pasta);
  return nome;
}
function listar_(col, token) {
  const docs = []; let pt = '';
  do {
    const url = 'https://firestore.googleapis.com/v1/projects/' + PROJETO + '/databases/(default)/documents/' + col + '?pageSize=300' + (pt ? '&pageToken=' + encodeURIComponent(pt) : '');
    const r = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + token, 'x-goog-user-project': PROJETO }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error(col + ': ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 300));
    const j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(function (d) { docs.push({ id: d.name.split('/').pop(), dados: campos_(d.fields || {}) }); });
    pt = j.nextPageToken || '';
  } while (pt);
  return docs;
}
function valor_(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return campos_(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(valor_);
  return null;
}
function campos_(f) { const o = {}; for (const k in f) o[k] = valor_(f[k]); return o; }
function pasta_() { const it = DriveApp.getFoldersByName(PASTA); return it.hasNext() ? it.next() : DriveApp.createFolder(PASTA); }
function limpar_(p) {
  const limite = Date.now() - DIAS_GUARDAR * 864e5, fs = p.getFiles();
  while (fs.hasNext()) { const f = fs.next(); if (f.getName().indexOf('backup_') === 0 && f.getDateCreated().getTime() < limite) f.setTrashed(true); }
}
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('backupDiario').timeBased().everyDays(1).atHour(23).inTimezone('America/Sao_Paulo').create();
  Logger.log('Agendado. Primeiro backup: ' + backupDiario());
}
