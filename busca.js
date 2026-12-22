'use strict';
// Busca de endereços: placas salvas + Photon (OpenStreetMap) + link ou coordenada colados do Google Maps.
const PERTO = 'lat=-29.953&lon=-50.125&bbox=-50.45,-30.25,-49.9,-29.6'; // Imbé, Tramandaí e arredores

function lerPonto(t) {
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/[@=](-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/^\s*(-?\d+\.\d+)\s*[, ]\s*(-?\d+\.\d+)\s*$/);
  return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? { lat: +m[1], lng: +m[2] } : null;
}

// Liga uma caixa de texto a uma lista de sugestões. escolher(achado, textoDigitado) é chamado ao escolher uma.
function ligarBusca(input, ul, escolher, { comPlacas = true } = {}) {
  let achados = [], tBusca, nBusca = 0;
  function mostrar(aviso) {
    ul.innerHTML = achados.map((a, i) => `<li><button type="button" data-i="${i}">${esc(a.titulo)}<small>${esc(a.sub)}</small></button></li>`).join('') +
      (aviso ? `<li class="aviso">${esc(aviso)}</li>` : '');
    ul.hidden = !ul.innerHTML;
    emo();
  }
  async function procurar() {
    const t = input.value.trim(), n = ++nBusca, q = t.toLowerCase();
    clearTimeout(tBusca);
    const ponto = lerPonto(t);
    if (ponto) { achados = [{ titulo: '📍 Ir para este ponto', sub: ponto.lat + ', ' + ponto.lng, nome: '', ...ponto }]; return mostrar(); }
    achados = !comPlacas || t.length < 2 ? [] : vivas().filter(p => [p.nome, p.codigo, p.endereco].join(' ').toLowerCase().includes(q)).slice(0, 4)
      .map(p => ({ titulo: '🪧 ' + p.nome, sub: p.endereco || (comLocal(p) ? 'Placa no mapa' : 'Placa sem local'), id: p.id }));
    if (t.length < 3) return mostrar();
    mostrar('Procurando endereços…');
    // espera parar de digitar antes de consultar
    tBusca = setTimeout(async () => {
      let aviso = '';
      try {
        const consultar = async texto => {
          const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(texto)}&limit=6&${PERTO}`, { signal: AbortSignal.timeout(8000) });
          if (!r.ok) throw new Error(r.status);
          return r.json();
        };
        let j = await consultar(t);
        // o mapa aberto quase não tem número de casa: sem resultado, mostra a rua
        const semNumero = t.replace(/[\s,]+(n[º°o.]?\s*)?\d+\s*$/i, '');
        if (!j.features.length && semNumero !== t) {
          j = await consultar(semNumero);
          if (j.features.length) aviso = 'Não achei o número, só a rua. Para o ponto exato, cole o link do Google Maps.';
        }
        if (n !== nBusca) return;
        const vistos = new Set();
        for (const { properties: p, geometry: g } of j.features) {
          const rua = p.street || p.name || '';
          const titulo = rua + (p.housenumber ? ', ' + p.housenumber : '');
          const sub = [p.name !== rua && p.name, p.district || p.locality, p.city].filter(Boolean).join(' · ');
          if (!titulo || vistos.has(titulo + sub)) continue;
          vistos.add(titulo + sub);
          achados.push({ titulo, sub, nome: titulo, lat: g.coordinates[1], lng: g.coordinates[0] });
        }
        if (!vistos.size) aviso = 'Endereço não encontrado. Você pode colar aqui o link ou a coordenada do Google Maps.';
      } catch { aviso = 'Sem resposta da busca de endereços agora.'; }
      if (n === nBusca) mostrar(aviso);
    }, 350);
  }
  const escolhe = a => { ul.hidden = true; input.blur(); escolher(a, input.value.trim()); };
  input.oninput = procurar;
  input.onfocus = procurar;
  input.onkeydown = e => {
    if (e.key === 'Enter' && achados.length) escolhe(achados[0]);
    if (e.key === 'Escape') ul.hidden = true;
  };
  ul.onclick = e => { const b = e.target.closest('button'); if (b) escolhe(achados[b.dataset.i]); };
  document.addEventListener('click', e => { if (!input.parentElement.contains(e.target)) ul.hidden = true; });
}

/* ---- busca do mapa ---- */
let pinoBusca = null;
function irAte(a) {
  seguir(false);
  if (pinoBusca) pinoBusca.remove();
  if (a.id) {
    const p = placas.find(x => x.id === a.id);
    if (comLocal(p)) mapa.setView([p.lat, p.lng], 18);
    return abrirFicha(p.id);
  }
  mapa.setView([a.lat, a.lng], 18);
  const caixa = document.createElement('div');
  caixa.className = 'stack';
  caixa.innerHTML = `<b>${esc(a.titulo)}</b><button class="btn primary">＋ Cadastrar placa aqui</button><a class="btn" target="_blank" rel="noopener" href="${linkVer(a)}">Ver no Google Maps</a>`;
  caixa.querySelector('button').onclick = () => { pinoBusca.remove(); abrirFicha(null, { lat: a.lat, lng: a.lng, endereco: a.nome }); };
  pinoBusca = L.marker([a.lat, a.lng]).addTo(mapa).bindPopup(caixa).openPopup();
}
ligarBusca($('#achar'), $('#sugestoes'), irAte);

/* ---- adicionar placa digitando o endereço ---- */
function abrirNova() {
  rascunho = {}; // deixa o botão de fechar funcionar
  const f = $('#ficha');
  f.innerHTML = `<header><h2>Adicionar placa</h2><button class="btn" data-acao="fechar" aria-label="Fechar">✕</button></header>
    <div class="achar"><label class="f">Endereço da placa<input id="nEnd" type="search" autocomplete="off" placeholder="Digite a rua e o número"></label><ul id="nSug" hidden></ul></div>
    <div class="muted">Escolha uma sugestão para marcar o ponto no mapa. Você também pode colar o link do Google Maps.</div>
    <div class="acts"><button class="btn" id="nOnde">📍 Usar onde estou</button><button class="btn" id="nMapa">＋ Tocar no mapa</button></div>`;
  f.hidden = $('#veu').hidden = false;
  f.scrollTop = 0;
  ligarBusca($('#nEnd'), $('#nSug'), (a, digitado) => {
    if (a.id) { fechar(); irPara('mapa'); return irAte(a); }
    // o mapa quase não tem número de casa: vale o que foi digitado, se tiver número
    const endereco = /\d/.test(digitado) && !lerPonto(digitado) ? digitado : a.nome;
    abrirFicha(null, { lat: a.lat, lng: a.lng, endereco });
    toast('Ponto aproximado pelo endereço. Confira no mapa e ajuste na rua com “Mover para onde estou”.');
  }, { comPlacas: false });
  $('#nOnde').onclick = () => { fechar(); novaOndeEstou(); };
  $('#nMapa').onclick = () => { fechar(); irPara('mapa'); modoMarcar(true); };
  $('#nEnd').focus();
  emo();
}
