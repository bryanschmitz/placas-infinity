'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const emo = () => window.emoFix && window.emoFix(document.body);

const SIT = {
  ok: { n: 'Conferida', cor: '#16a34a', s: '✓' },
  pendente: { n: 'Falta conferir', cor: '#e2580b', s: '!' },
  arrancada: { n: 'Arrancada', cor: '#e30008', s: '✕' },
  danificada: { n: 'Danificada', cor: '#7c3aed', s: '✎' }
};

/* ---------- dados: ficam no aparelho (IndexedDB) ---------- */
let placas = [];
const banco = new Promise((ok, erro) => {
  const r = indexedDB.open('infinity-placas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => erro(r.error);
});
async function carregar() {
  const db = await banco;
  return new Promise((ok, erro) => {
    const r = db.transaction('kv').objectStore('kv').get('placas');
    r.onsuccess = () => ok(r.result || []);
    r.onerror = () => erro(r.error);
  });
}
async function salvar() {
  const db = await banco;
  await new Promise((ok, erro) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(placas, 'placas');
    t.oncomplete = ok;
    t.onerror = t.onabort = () => erro(t.error);
  }).catch(e => { toast('Não consegui salvar neste aparelho: ' + e.message); throw e; });
}
const parseValor = t => {
  t = String(t || '').replace(/R\$|\s/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};
const dinheiro = n => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const linhasLista = () => { try { return JSON.parse(localStorage.getItem('linhasLista') || '[]'); } catch { return []; } };
const comLocal = p => Number.isFinite(p.lat) && Number.isFinite(p.lng);
const vivas = () => placas.filter(p => !p.apagada);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sit = p => Rota.situacao(p, new Date());
const metros = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
const dataBR = d => new Date(d).toLocaleDateString('pt-BR');

let tToast;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(tToast); tToast = setTimeout(() => t.hidden = true, 4000);
}

/* ---------- mapa ---------- */
const mapa = L.map('mapa', { zoomControl: false, maxZoom: 20 }).setView([-29.953, -50.125], 14); // Imbé/RS
L.control.zoom({ position: 'topleft' }).addTo(mapa);
const ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
const esri = (s, o) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${s}/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 20, maxNativeZoom: 18, ...o });
// satélite com o nome das ruas por cima
const satelite = L.layerGroup();
function verSatelite(v) {
  mapa.removeLayer(v ? ruas : satelite);
  (v ? satelite : ruas).addTo(mapa);
  $('#satelite').setAttribute('aria-pressed', v);
  localStorage.setItem('satelite', v ? '1' : '');
  if (v) creditarGoogle();
}
// Com a chave do Google Maps, o satélite passa a ser o do Google (Map Tiles API, a via oficial).
let google = null, creditoGoogle = '';
async function creditarGoogle() {
  const chave = localStorage.getItem('googleChave');
  if (!google || !mapa.hasLayer(satelite)) return;
  const b = mapa.getBounds();
  try {
    const q = new URLSearchParams({ session: google.sessao, key: chave, zoom: mapa.getZoom(), north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
    const texto = 'Google · ' + (await (await fetch('https://tile.googleapis.com/tile/v1/viewport?' + q)).json()).copyright;
    mapa.attributionControl.removeAttribution(creditoGoogle);
    mapa.attributionControl.addAttribution(creditoGoogle = esc(texto));
  } catch { /* fica o "Google" da camada */ }
}
mapa.on('moveend', creditarGoogle);
async function ligarGoogle() {
  const chave = localStorage.getItem('googleChave');
  let camadas = [esri('World_Imagery', { attribution: 'Imagens © Esri, Maxar' }), esri('Reference/World_Transportation'), esri('Reference/World_Boundaries_and_Places')];
  google = null;
  mapa.attributionControl.removeAttribution(creditoGoogle);
  if (chave) {
    try {
      const r = await fetch('https://tile.googleapis.com/v1/createSession?key=' + encodeURIComponent(chave), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapType: 'satellite', language: 'pt-BR', region: 'BR', layerTypes: ['layerRoadmap'] }) });
      const j = await r.json();
      if (!j.session) throw new Error(j.error?.message || r.status);
      google = { sessao: j.session };
      camadas = [L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(j.session)}&key=${encodeURIComponent(chave)}`, { maxZoom: 20, attribution: 'Google' })];
    } catch (e) { toast('O Google recusou a chave: ' + e.message + '. Usando o outro satélite.'); }
  }
  satelite.clearLayers();
  camadas.forEach(c => satelite.addLayer(c));
  creditarGoogle();
}
$('#satelite').onclick = () => verSatelite($('#satelite').getAttribute('aria-pressed') !== 'true');
verSatelite(!!localStorage.getItem('satelite'));
const camadaPinos = L.layerGroup().addTo(mapa);
const camadaRota = L.layerGroup().addTo(mapa);

function desenharPinos() {
  camadaPinos.clearLayers();
  const ordem = ronda.ativa ? ronda.fila.map(p => p.id) : [];
  for (const p of vivas().filter(comLocal)) {
    const s = SIT[sit(p)], i = ordem.indexOf(p.id);
    L.marker([p.lat, p.lng], {
      title: p.nome,
      icon: L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 32], html: `<div class="pin" style="background:${s.cor}"><b>${i >= 0 ? i + 1 : s.s}</b></div>` })
    }).on('click', () => abrirFicha(p.id)).addTo(camadaPinos);
  }
}

/* ---------- posição em tempo real ---------- */
let eu = null, marcaEu = null, circuloEu = null, vigia = null, seguindo = false;
function ligarGPS() {
  if (vigia !== null) return;
  if (!navigator.geolocation) return toast('Este aparelho não informa a localização.');
  vigia = navigator.geolocation.watchPosition(pos => {
    const primeira = !eu;
    eu = { lat: pos.coords.latitude, lng: pos.coords.longitude, prec: pos.coords.accuracy };
    if (!marcaEu) {
      marcaEu = L.marker([eu.lat, eu.lng], { icon: L.divIcon({ className: '', iconSize: [18, 18], html: '<div class="eu"></div>' }), zIndexOffset: 1000 }).addTo(mapa);
      circuloEu = L.circle([eu.lat, eu.lng], { radius: eu.prec, weight: 0, fillColor: '#2463eb', fillOpacity: .1 }).addTo(mapa);
    }
    marcaEu.setLatLng([eu.lat, eu.lng]);
    circuloEu.setLatLng([eu.lat, eu.lng]).setRadius(eu.prec);
    if (seguindo) mapa.setView([eu.lat, eu.lng], Math.max(mapa.getZoom(), 16));
    if (primeira && ronda.ativa) recalcular();
    else atualizarAlvo();
  }, err => {
    toast(err.code === 1 ? 'Libere a localização para este site nas configurações do navegador.' : 'Sem sinal de GPS no momento.');
    if (err.code === 1) { navigator.geolocation.clearWatch(vigia); vigia = null; seguir(false); }
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}
function seguir(v) {
  seguindo = v;
  $('#seguir').setAttribute('aria-pressed', v);
  if (v) { ligarGPS(); if (eu) mapa.setView([eu.lat, eu.lng], 17); }
}
$('#seguir').onclick = () => seguir(!seguindo);
mapa.on('dragstart', () => seguir(false));

/* ---------- ronda ---------- */
const ronda = { ativa: false, fila: [], puladas: new Set(), pedido: 0, inicio: '' }; // inicio: id da placa por onde começar (vazio = a mais próxima de você)
let trava = null;
async function manterTelaLigada(v) {
  try {
    if (v && navigator.wakeLock) trava = await navigator.wakeLock.request('screen');
    else if (trava) { await trava.release(); trava = null; }
  } catch { /* bateria fraca ou navegador sem suporte: a ronda segue normal */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ronda.ativa) manterTelaLigada(true); });

// Com placa inicial escolhida, ela vem primeiro e o resto é ordenado a partir dela; senão, a partir de onde você está.
function ordemRonda(lista) {
  const ini = lista.find(p => p.id === ronda.inicio);
  if (!ini) { ronda.inicio = ''; return Rota.ordenar(eu, lista); }
  return [ini, ...Rota.ordenar(ini, lista.filter(p => p !== ini))];
}
const paraVisitar = () => vivas().filter(p => comLocal(p) && sit(p) === 'pendente' && !ronda.puladas.has(p.id));

function recalcular() {
  if (ronda.ativa) {
    ronda.fila = ordemRonda(paraVisitar());
    if (!ronda.fila.length) { const n = ronda.puladas.size; encerrar(); toast(n ? `Fim da ronda. ${n} ${n === 1 ? 'placa pulada continua pendente' : 'placas puladas continuam pendentes'}.` : 'Ronda concluída! 🎉'); return; }
  }
  tudo();
  desenharRota();
}

// Trajeto pelas ruas (serviço gratuito OSRM). Sem internet, desenha a linha reta.
async function desenharRota() {
  const n = ++ronda.pedido;
  camadaRota.clearLayers();
  if (!ronda.ativa) return;
  const pts = (eu ? [eu] : []).concat(ronda.fila.slice(0, 25));
  if (pts.length < 2) return;
  let linha = pts.map(p => [p.lat, p.lng]), tracejada = '8 8';
  try {
    const url = 'https://router.project-osrm.org/route/v1/driving/' + pts.map(p => p.lng + ',' + p.lat).join(';') + '?overview=full&geometries=geojson';
    const j = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).json();
    if (j.code === 'Ok') { linha = j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]); tracejada = null; }
  } catch { /* fica a linha reta */ }
  if (n !== ronda.pedido) return;
  L.polyline(linha, { color: '#e30008', weight: 5, opacity: .75, dashArray: tracejada }).addTo(camadaRota);
}

function iniciar() {
  ronda.puladas.clear();
  if (!paraVisitar().length) return toast('Nenhuma placa pendente nesta quinzena.');
  ronda.ativa = true;
  ligarGPS(); manterTelaLigada(true);
  irPara('mapa');
  recalcular();
  const f = ronda.fila[0];
  mapa.fitBounds(L.latLngBounds((eu ? [[eu.lat, eu.lng]] : []).concat([[f.lat, f.lng]])), { padding: [70, 70], maxZoom: 17 });
}
function encerrar() {
  ronda.ativa = false; ronda.fila = [];
  manterTelaLigada(false);
  tudo(); desenharRota();
}

const linkVer = p => `https://www.google.com/maps/@?api=1&map_action=map&center=${p.lat},${p.lng}&zoom=19&basemap=satellite`;
const linkNavegar = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;

function atualizarAlvo() {
  const box = $('#alvo');
  const p = ronda.ativa && ronda.fila[0];
  box.hidden = !p;
  if (!p) return;
  const d = eu ? Rota.dist(eu, p) : null;
  const chegou = d !== null && d <= Math.max(40, Math.min(eu.prec, 80));
  if (chegou && !box.classList.contains('chegou') && navigator.vibrate) navigator.vibrate(200);
  box.classList.toggle('chegou', chegou);
  const chave = p.id + chegou;
  // não recria os botões a cada leitura do GPS, para o toque não se perder
  if (box.dataset.chave !== chave) {
    box.dataset.chave = chave;
    box.innerHTML = `<div><b>${chegou ? '✅ Você chegou: ' : 'Próxima: '}${esc(p.nome)}</b><br><span class="muted" id="alvoInfo"></span></div>
      <div class="acts"><button class="btn ok" data-estado="ok">Está lá</button><button class="btn danger" data-estado="arrancada">Arrancada</button><button class="btn" data-estado="danificada">Danificada</button></div>
      <div class="acts"><a class="btn primary" target="_blank" rel="noopener" href="${linkNavegar(p)}">🧭 Navegar</a><button class="btn" data-acao="pular">Pular</button><button class="btn" data-acao="fim">Encerrar</button></div>`;
    emo();
  }
  $('#alvoInfo').textContent = (d === null ? 'Aguardando o GPS…' : metros(d) + ' de você') + ' · faltam ' + ronda.fila.length;
}
$('#alvo').onclick = e => {
  const b = e.target.closest('button'), p = ronda.fila[0];
  if (!b || !p) return;
  if (b.dataset.estado) conferir(p.id, b.dataset.estado);
  else if (b.dataset.acao === 'pular') { ronda.puladas.add(p.id); recalcular(); }
  else encerrar();
};

async function conferir(id, estado) {
  const p = placas.find(x => x.id === id);
  if (!p) return;
  p.conferencias.push({ data: new Date().toISOString(), estado });
  await salvar(); agendarSinc();
  toast(p.nome + ': ' + (estado === 'ok' ? 'conferida' : SIT[estado].n.toLowerCase()));
  recalcular();
}

/* ---------- ficha ---------- */
let rascunho = null;
function fechar() { $('#ficha').hidden = $('#veu').hidden = true; rascunho = null; }
$('#veu').onclick = fechar;

function abrirFicha(id, ponto) {
  const p = id ? placas.find(x => x.id === id) : { nome: '', endereco: ponto.endereco || '', codigo: '', tipo: 'Venda', obs: '', foto: '', lat: ponto.lat, lng: ponto.lng, conferencias: [] };
  if (!p) return;
  rascunho = { id, lat: p.lat, lng: p.lng, foto: p.foto };
  const nums = Sinc.numerosDe(p).join(', ');
  const pedeLista = !id || p.naLista === false; // placa nova, ou que está só no app: pode ir para a lista
  const f = $('#ficha');
  f.innerHTML = `<header><h2>${id ? esc(p.nome) : 'Nova placa'}</h2><button class="btn" data-acao="fechar" aria-label="Fechar">✕</button></header>
    ${id ? `<div class="muted">${SIT[sit(p)].n}</div><div class="acts"><button class="btn ok" data-estado="ok">Está lá</button><button class="btn danger" data-estado="arrancada">Arrancada</button><button class="btn" data-estado="danificada">Danificada</button></div>
    ${comLocal(p) ? `<a class="btn" target="_blank" rel="noopener" href="${linkNavegar(p)}">🧭 Navegar até ela</a><a class="btn" target="_blank" rel="noopener" href="${linkVer(p)}">🛰️ Ver no Google Maps</a>` : '<div class="muted">Sem localização. Vá até a placa e toque em “Mover para onde estou”.</div>'}` : ''}
    ${p.endereco ? `<div><b>${esc(p.endereco)}</b><br><span class="muted">${esc(p.preco)}${p.naLista === false ? ' · fora da lista' : ''}</span></div>` : ''}
    <label class="f">Número da placa${!id ? ' *' : ''}<input id="fNum" inputmode="numeric" value="${esc(nums)}" placeholder="Ex.: 38"></label>
    ${id ? `<label class="f">Nome<input id="fNome" value="${esc(p.nome)}"></label>` : ''}
    <label class="f">Código do imóvel${!id ? ' *' : ''}<input id="fCod" value="${esc(p.codigo)}" placeholder="Ex.: C224"></label>
    ${pedeLista ? `<label class="f">Endereço${!id ? ' *' : ''}<input id="fEnd" value="${esc(p.endereco || '')}" placeholder="Ex.: Rua Sant'Ana n° 47"></label>
    <label class="f">Valor${!id ? ' *' : ''}<input id="fVal" inputmode="decimal" value="${esc(p.preco || '')}" placeholder="Ex.: 480000"></label>
    <div class="muted">${!id ? 'Ao salvar, a placa entra na aba “Placas” da lista Infinity.' : 'Preencha número, código, endereço e valor para mandar esta placa para a lista.'}</div>` : ''}
    <label class="f">Tipo<select id="fTipo">${['Venda', 'Aluguel', 'Temporada', 'Institucional'].map(t => `<option${t === p.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="f">Observação<textarea id="fObs" rows="2">${esc(p.obs)}</textarea></label>
    <label class="f">Foto da placa<input id="fFoto" type="file" accept="image/*"></label>
    <img class="foto" id="fImg" alt="Foto da placa" ${p.foto ? `src="${esc(p.foto)}"` : 'hidden'}>
    <div class="acts"><button class="btn primary" data-acao="salvar">Salvar</button>${id ? '<button class="btn" data-acao="mover">Mover para onde estou</button><button class="btn danger" data-acao="excluir">Excluir</button>' : ''}</div>
    ${p.conferencias.length ? `<h3>Histórico</h3><ul>${p.conferencias.slice(-10).reverse().map(c => `<li>${dataBR(c.data)}: ${c.estado === 'ok' ? 'estava lá' : SIT[c.estado].n.toLowerCase()}</li>`).join('')}</ul>` : ''}`;
  f.hidden = $('#veu').hidden = false;
  f.scrollTop = 0;
  $('#fFoto').onchange = async e => {
    const arq = e.target.files[0];
    if (!arq) return;
    const atual = rascunho;
    try {
      const img = await createImageBitmap(arq, { imageOrientation: 'from-image' });
      const k = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      atual.foto = c.toDataURL('image/jpeg', .7);
      $('#fImg').src = atual.foto; $('#fImg').hidden = false;
    } catch { toast('Não consegui ler essa foto. Tente tirar em JPG.'); }
  };
  emo();
}
let excluirArmado = 0;
$('#ficha').onclick = async e => {
  const b = e.target.closest('button');
  if (!b || !rascunho) return;
  const { id } = rascunho;
  let enviaLista = '';
  if (b.dataset.estado) { fechar(); return conferir(id, b.dataset.estado); }
  const acao = b.dataset.acao;
  if (acao === 'fechar') return fechar();
  if (acao === 'excluir') {
    if (Date.now() - excluirArmado > 4000) { excluirArmado = Date.now(); b.textContent = 'Toque de novo para excluir'; return; }
    Object.assign(placas.find(x => x.id === id), { apagada: true, foto: '', mod: Date.now() });
  } else if (acao === 'mover') {
    if (!eu) { ligarGPS(); return toast('Aguardando o GPS. Tente de novo em instantes.'); }
    Object.assign(placas.find(x => x.id === id), { lat: eu.lat, lng: eu.lng, mod: Date.now() });
  } else if (acao === 'salvar') {
    const codigo = $('#fCod').value.trim().toUpperCase();
    const numeros = ($('#fNum').value.match(/\d+/g) || []).map(Number).filter(n => n > 0 && n < 2000);
    const endereco = $('#fEnd')?.value.trim() || '', valor = parseValor($('#fVal')?.value);
    const completa = numeros.length && codigo && endereco && Number.isFinite(valor) && valor > 0;
    if (!id) {
      const falta = !numeros.length ? 'o número da placa' : !codigo ? 'o código do imóvel' : !endereco ? 'o endereço' : !completa ? 'o valor (ex.: 480000)' : '';
      if (falta) return toast('Falta informar ' + falta + '.');
    }
    if (completa) {
      const dona = numeros.map(n => linhasLista().find(l => l.n === n && !Sinc.mesmoCodigo(l.cod, codigo))).find(Boolean);
      if (dona) return toast(`A linha ${dona.n} da lista já é do imóvel ${dona.cod}. Use outro número.`);
    }
    const dados = {
      nome: $('#fNome')?.value.trim() || (completa ? `${codigo} - Placa ${numeros.join(' / ')}` : codigo || 'Placa ' + (placas.length + 1)),
      codigo, tipo: $('#fTipo').value, obs: $('#fObs').value.trim(),
      foto: rascunho.foto, lat: rascunho.lat, lng: rascunho.lng, mod: Date.now()
    };
    if (numeros.length) dados.numeros = numeros;
    if (completa) { Object.assign(dados, { endereco, valor, preco: dinheiro(valor), incluirNaLista: true }); enviaLista = numeros.join(' / '); }
    if (id) Object.assign(placas.find(x => x.id === id), dados);
    // placa recém-colocada já conta como conferida nesta quinzena
    else placas.push({ id: novoId(), ...dados, conferencias: [{ data: new Date().toISOString(), estado: 'ok' }] });
  } else return;
  await salvar();
  fechar();
  recalcular();
  if (enviaLista) avisarLista(enviaLista, await sincronizarJa());
  else agendarSinc();
};
async function avisarLista(n, r) {
  if (r === 'sem-ligacao') return toast('Placa salva no app. Falta ligar a planilha (aba Importar e backup).');
  if (r === 'erro') return toast('Placa salva no app. Ela entra na lista assim que a internet voltar.');
  const c = conflitos.find(x => x.n === Number(String(n).split(' ')[0]));
  toast(c ? `A linha ${c.n} da lista já é do imóvel ${c.cod}. Mude o número da placa.` : `Placa ${n} cadastrada na lista ✓`);
}

/* ---------- marcar ---------- */
let marcando = false;
function modoMarcar(v) {
  marcando = v;
  $('#marcarNoMapa').setAttribute('aria-pressed', v);
  $('#mapa').classList.toggle('marcando', v);
  if (v) toast('Toque no mapa onde está a placa.');
}
$('#marcarNoMapa').onclick = () => modoMarcar(!marcando);
mapa.on('click', e => { if (marcando) { modoMarcar(false); abrirFicha(null, e.latlng); } });
$('#novaPlaca').onclick = () => abrirNova();
function novaOndeEstou() {
  if (!navigator.geolocation) return toast('Este aparelho não informa a localização.');
  toast('Pegando sua localização…');
  navigator.geolocation.getCurrentPosition(
    pos => { $('#toast').hidden = true; abrirFicha(null, { lat: pos.coords.latitude, lng: pos.coords.longitude }); },
    () => { irPara('mapa'); modoMarcar(true); toast('Sem localização. Toque no mapa onde está a placa.'); },
    { enableHighAccuracy: true, timeout: 15000 });
}

/* ---------- telas ---------- */
let aba = 'mapa', busca = '', filtro = '';
function irPara(v) {
  aba = v;
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === v));
  for (const [k, id] of [['mapa', '#vMapa'], ['ronda', '#vRonda'], ['placas', '#vPlacas'], ['dados', '#vDados']]) $(id).hidden = k !== v;
  if (v === 'mapa') mapa.invalidateSize();
  tudo();
}
document.querySelectorAll('.tab').forEach(t => t.onclick = () => irPara(t.dataset.tab));

const linhaPlaca = (p, num) => {
  const s = SIT[sit(p)], ult = p.conferencias[p.conferencias.length - 1];
  return `<div class="item" style="--c:${s.cor}" data-id="${p.id}"><span class="num">${num ?? s.s}</span><span class="nm">${esc(p.nome)}</span>
    <span class="why">${[p.endereco, p.naLista === false && 'fora da lista', s.n, ult ? 'vista em ' + dataBR(ult.data) : 'nunca conferida'].filter(Boolean).map(esc).join(' · ')}</span>
    <span class="dist">${!comLocal(p) ? 'sem local' : eu ? metros(Rota.dist(eu, p)) : ''}</span></div>`;
};

function renderRonda() {
  const fila = ronda.ativa ? ronda.fila : ordemRonda(paraVisitar());
  const opcoes = paraVisitar().sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
  const prox = Rota.inicioCiclo(new Date());
  const fim = prox.getDate() === 1 ? new Date(prox.getFullYear(), prox.getMonth(), 15) : new Date(prox.getFullYear(), prox.getMonth() + 1, 0);
  $('#vRonda').innerHTML = `<div class="panel"><h2>${fila.length ? `${fila.length} ${fila.length === 1 ? 'placa falta' : 'placas faltam'} nesta quinzena` : 'Quinzena em dia'}</h2>
    <p class="muted">Ronda de ${dataBR(prox)} a ${dataBR(fim)}. ${ronda.inicio ? 'A rota começa pela placa escolhida e segue sempre pela mais próxima dali.' : 'A ordem começa pela mais próxima de você e muda conforme você anda.'}</p>
    <label class="f">Começar por<select id="rInicio"><option value="">A mais próxima de mim</option>${opcoes.map(p => `<option value="${esc(p.id)}"${p.id === ronda.inicio ? ' selected' : ''}>${esc(p.nome)}${p.endereco ? ' · ' + esc(p.endereco) : ''}</option>`).join('')}</select></label>
    <div class="acts"><button class="btn primary" data-acao="iniciar">🚗 ${ronda.ativa ? 'Recomeçar' : 'Iniciar'} ronda</button>${ronda.ativa ? '<button class="btn" data-acao="fim">Encerrar</button>' : ''}</div></div>
    ${fila.map((p, i) => linhaPlaca(p, i + 1)).join('')}`;
}

function renderPlacas() {
  const el = $('#vPlacas');
  if (!el.firstChild) {
    el.innerHTML = `<input id="busca" type="search" placeholder="Buscar por nome, código ou observação">
      <select id="filtro" aria-label="Situação"><option value="">Todas as situações</option>${Object.entries(SIT).map(([k, s]) => `<option value="${k}">${s.n}</option>`).join('')}</select>
      <div class="stack" id="lista"></div>`;
    $('#busca').oninput = e => { busca = e.target.value.toLowerCase(); renderPlacas(); };
    $('#filtro').onchange = e => { filtro = e.target.value; renderPlacas(); };
  }
  const l = vivas().filter(p => (!filtro || sit(p) === filtro) && [p.nome, p.codigo, p.endereco, p.obs].join(' ').toLowerCase().includes(busca));
  if (eu) l.sort((a, b) => (comLocal(a) ? Rota.dist(eu, a) : 1e9) - (comLocal(b) ? Rota.dist(eu, b) : 1e9));
  $('#lista').innerHTML = l.map(p => linhaPlaca(p)).join('') || '<div class="panel muted">Nenhuma placa aqui. Use “＋ Placa aqui” ou importe o seu My Maps.</div>';
}

function tudo() {
  const c = { pendente: 0, ok: 0, arrancada: 0, danificada: 0 };
  const total = vivas().length;
  vivas().forEach(p => c[sit(p)]++);
  $('#nPend').textContent = c.pendente;
  $('#nTotal').textContent = total;
  $('#kpis').innerHTML = [['k-total', total, 'Placas'], ['k-pend', c.pendente, 'Faltam'], ['k-ok', c.ok, 'Conferidas'], ['k-ruim', c.arrancada + c.danificada, 'Problemas']]
    .map(([k, n, t]) => `<div class="kpi ${k}"><b>${n}</b><span>${t}</span></div>`).join('');
  desenharPinos();
  atualizarAlvo();
  if (aba === 'ronda') renderRonda();
  if (aba === 'placas') renderPlacas();
  emo();
}
$('#vRonda').onchange = e => {
  if (e.target.id !== 'rInicio') return;
  ronda.inicio = e.target.value;
  if (ronda.ativa) recalcular(); else tudo();
};
$('#vRonda').onclick = e => {
  const a = e.target.closest('[data-acao]');
  if (a) return a.dataset.acao === 'iniciar' ? iniciar() : encerrar();
  const i = e.target.closest('[data-id]');
  if (i) abrirFicha(i.dataset.id);
};
$('#vPlacas').onclick = e => { const i = e.target.closest('[data-id]'); if (i) abrirFicha(i.dataset.id); };

/* ---------- importar e backup ---------- */
function lerKML(texto) {
  const x = new DOMParser().parseFromString(texto, 'application/xml');
  if (x.querySelector('parsererror')) throw new Error('arquivo KML inválido');
  const achadas = [];
  for (const m of x.getElementsByTagName('Placemark')) {
    const c = m.getElementsByTagName('Point')[0]?.getElementsByTagName('coordinates')[0]?.textContent.trim();
    if (!c) continue; // linhas e áreas não são placas
    const [lng, lat] = c.split(',').map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const txt = tag => m.getElementsByTagName(tag)[0]?.textContent || '';
    const obs = new DOMParser().parseFromString(txt('description').replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent.trim();
    achadas.push({ id: novoId(), nome: txt('name').trim() || 'Sem nome', codigo: '', tipo: 'Venda', obs, foto: '', lat, lng, conferencias: [] });
  }
  return achadas;
}

async function importar(arq) {
  let novas;
  if (/\.kmz$/i.test(arq.name)) {
    const zip = await JSZip.loadAsync(arq);
    const kml = Object.values(zip.files).find(f => /\.kml$/i.test(f.name));
    if (!kml) throw new Error('o KMZ não tem mapa dentro');
    novas = lerKML(await kml.async('string'));
  } else if (/\.json$/i.test(arq.name)) {
    const j = JSON.parse(await arq.text());
    if (!Array.isArray(j.placas)) throw new Error('não é um backup deste app');
    novas = j.placas.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map(p => ({
      id: /^[\w-]+$/.test(p.id) ? p.id : novoId(), numeros: Sinc.numerosDe(p), nome: String(p.nome || 'Sem nome'), codigo: String(p.codigo || ''), tipo: String(p.tipo || 'Venda'), obs: String(p.obs || ''), endereco: String(p.endereco || ''), preco: String(p.preco || ''), mod: Number(p.mod) || 0,
      foto: /^data:image\//.test(p.foto) ? p.foto : '', lat: p.lat, lng: p.lng,
      conferencias: (p.conferencias || []).filter(c => ['ok', 'arrancada', 'danificada'].includes(c.estado))
    }));
  } else novas = lerKML(await arq.text());
  // não duplica: mesmo id, ou mesmo nome a menos de 10 m
  const repetida = n => placas.some(p => p.id === n.id || (p.nome === n.nome && comLocal(p) && Rota.dist(p, n) < 10));
  const entram = novas.filter(n => !repetida(n));
  placas.push(...entram);
  await salvar(); agendarSinc();
  tudo();
  toast(`${entram.length} placas importadas` + (novas.length - entram.length ? `, ${novas.length - entram.length} já existiam` : ''));
  if (entram.length) { irPara('mapa'); mapa.fitBounds(L.latLngBounds(entram.map(p => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 }); }
}

$('#vDados').innerHTML = `<div class="panel"><h2>Trazer do Google My Maps</h2>
    <p class="muted">No My Maps, abra o mapa, toque nos três pontinhos e escolha “Exportar para KML/KMZ”. Depois escolha o arquivo aqui. Um backup deste app (.json) também entra por aqui.</p>
    <label class="f">Arquivo<input type="file" id="arq" accept=".kml,.kmz,.json"></label></div>
  <div class="panel"><h2>Planilha Listas Infinity</h2><p class="muted" id="sincEstado"></p>
    <label class="f">Endereço da ligação<input id="sUrl" type="url" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <label class="f">Chave<input id="sChave" type="password" autocomplete="off"></label>
    <div class="acts"><button class="btn primary" id="sincAgora">Sincronizar agora</button></div></div>
  <div class="panel"><h2>Satélite do Google</h2><p class="muted">Cole a chave do Google Maps (Map Tiles API). Sem ela, o satélite usa as imagens da Esri.</p>
    <label class="f">Chave do Google Maps<input id="gChave" type="password" autocomplete="off"></label></div>
  <div class="panel"><h2>Backup</h2><p class="muted">As fotos ficam só neste aparelho. Baixe um backup de vez em quando, ou use-o para levar as placas para outro aparelho.</p>
    <div class="acts"><button class="btn primary" id="backup">Baixar backup</button></div></div>`;
$('#arq').onchange = async e => {
  const a = e.target.files[0];
  if (!a) return;
  try { await importar(a); } catch (err) { toast('Não consegui importar: ' + err.message); }
  e.target.value = '';
};
$('#backup').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'infinity-placas', placas: vivas() })], { type: 'application/json' }));
  a.download = 'placas-infinity-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

/* ---------- planilha Listas Infinity ---------- */
const lig = () => ({ url: localStorage.getItem('sincUrl') || '', chave: localStorage.getItem('sincChave') || '' });
const enquadrar = () => { const l = vivas().filter(comLocal); if (l.length) mapa.fitBounds(L.latLngBounds(l.map(p => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 }); };
const estadoSinc = t => { $('#sincEstado').textContent = t; };
let sincronizando = false, deNovo = false, tSinc, conflitos = [];
async function sincronizarJa() {
  for (let i = 0; sincronizando && i < 100; i++) await new Promise(r => setTimeout(r, 300));
  return sincronizar();
}
function agendarSinc() { clearTimeout(tSinc); tSinc = setTimeout(sincronizar, 1500); }
async function sincronizar() {
  const { url, chave } = lig();
  if (!url || !chave) { estadoSinc('Ainda não ligada. Cole o endereço e a chave abaixo.'); return 'sem-ligacao'; }
  if (sincronizando) { deNovo = true; return 'ocupado'; }
  sincronizando = true;
  estadoSinc('Sincronizando…');
  const enviadas = new Set(placas.filter(p => p.incluirNaLista).map(p => p.id));
  let resultado = 'ok';
  try {
    // as fotos não vão para a planilha: não cabem numa célula
    const envio = placas.map(({ foto, naLista, ...p }) => p);
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ chave, placas: envio }), signal: AbortSignal.timeout(45000) });
    const j = await r.json();
    if (j.erro) throw new Error(j.erro);
    const antes = vivas().filter(comLocal).length;
    conflitos = j.conflitos || [];
    localStorage.setItem('linhasLista', JSON.stringify(j.linhas));
    placas.forEach(p => { if (enviadas.has(p.id)) delete p.incluirNaLista; }); // o script já tratou: gravou ou avisou
    // junta com o que mudou no aparelho enquanto a resposta vinha
    const mapaLocal = new Map(placas.map(p => [p.id, p]));
    for (const p of j.placas) {
      const meu = mapaLocal.get(p.id);
      if (!meu) { mapaLocal.set(p.id, { foto: '', ...p }); continue; }
      const conf = new Map([...(p.conferencias || []), ...meu.conferencias].map(c => [c.data, c]));
      if ((p.mod || 0) > (meu.mod || 0)) Object.assign(meu, p, { foto: meu.foto });
      meu.conferencias = [...conf.values()].sort((a, b) => a.data.localeCompare(b.data));
    }
    placas = Sinc.conciliar([...mapaLocal.values()], j.linhas);
    await salvar();
    recalcular();
    if (!antes) enquadrar();
    estadoSinc('Sincronizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    estadoSinc('Não sincronizou (' + e.message + '). As mudanças ficam no aparelho e vão na próxima vez.');
    resultado = 'erro';
  } finally {
    sincronizando = false;
    if (deNovo) { deNovo = false; agendarSinc(); }
  }
  return resultado;
}
for (const [campo, nome] of [['#sUrl', 'sincUrl'], ['#sChave', 'sincChave']]) {
  $(campo).value = localStorage.getItem(nome) || '';
  $(campo).onchange = e => { localStorage.setItem(nome, e.target.value.trim()); };
}
$('#sincAgora').onclick = sincronizar;
$('#gChave').value = localStorage.getItem('googleChave') || '';
$('#gChave').onchange = e => { localStorage.setItem('googleChave', e.target.value.trim()); ligarGoogle(); };
ligarGoogle();
window.addEventListener('online', sincronizar);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') agendarSinc(); });

carregar().then(l => {
  placas = l;
  tudo();
  enquadrar();
  sincronizar();
  if (navigator.storage?.persist) navigator.storage.persist();
}).catch(e => toast('Não consegui abrir as placas salvas: ' + e.message));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
