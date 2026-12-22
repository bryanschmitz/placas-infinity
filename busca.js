'use strict';
// Busca do mapa: placas salvas + endereços (Photon, sobre o OpenStreetMap) + link ou coordenada colados.
const PERTO = 'lat=-29.953&lon=-50.125&bbox=-50.45,-30.25,-49.9,-29.6'; // Imbé, Tramandaí e arredores
let achados = [], tBusca, nBusca = 0, pinoBusca = null;

function lerPonto(t) {
  const m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/[@=](-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/^\s*(-?\d+\.\d+)\s*[, ]\s*(-?\d+\.\d+)\s*$/);
  return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? { lat: +m[1], lng: +m[2] } : null;
}

function mostrar(aviso) {
  const ul = $('#sugestoes');
  ul.innerHTML = achados.map((a, i) => `<li><button type="button" data-i="${i}">${esc(a.titulo)}<small>${esc(a.sub)}</small></button></li>`).join('') +
    (aviso ? `<li class="aviso">${esc(aviso)}</li>` : '');
  ul.hidden = !ul.innerHTML;
  emo();
}

async function procurar() {
  const t = $('#achar').value.trim(), n = ++nBusca, q = t.toLowerCase();
  clearTimeout(tBusca);
  const ponto = lerPonto(t);
  if (ponto) { achados = [{ titulo: '📍 Ir para este ponto', sub: ponto.lat + ', ' + ponto.lng, nome: '', ...ponto }]; return mostrar(); }
  achados = t.length < 2 ? [] : vivas().filter(p => [p.nome, p.codigo, p.endereco].join(' ').toLowerCase().includes(q)).slice(0, 4)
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

function irAte(a) {
  $('#sugestoes').hidden = true;
  $('#achar').blur();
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
  caixa.innerHTML = `<b>${esc(a.titulo)}</b><button class="btn primary">＋ Colocar placa aqui</button><a class="btn" target="_blank" rel="noopener" href="${linkVer(a)}">Ver no Google Maps</a>`;
  caixa.querySelector('button').onclick = () => { pinoBusca.remove(); abrirFicha(null, { lat: a.lat, lng: a.lng, nome: a.nome }); };
  pinoBusca = L.marker([a.lat, a.lng]).addTo(mapa).bindPopup(caixa).openPopup();
}

$('#achar').oninput = procurar;
$('#achar').onfocus = procurar;
$('#achar').onkeydown = e => {
  if (e.key === 'Enter' && achados.length) irAte(achados[0]);
  if (e.key === 'Escape') $('#sugestoes').hidden = true;
};
$('#sugestoes').onclick = e => { const b = e.target.closest('button'); if (b) irAte(achados[b.dataset.i]); };
document.addEventListener('click', e => { if (!e.target.closest('.achar')) $('#sugestoes').hidden = true; });
