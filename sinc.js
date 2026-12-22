/* Cruza as placas do app com as linhas da aba "Placas" (o número da linha é o número da placa). */
(function (alvo) {
  const numerosDe = p => p.numeros || (String(p.nome).match(/Placas?\s+([\d\s\/\-]+)/i)?.[1].match(/\d+/g) || []).map(Number);
  const codigos = c => String(c || '').toUpperCase().split('/').map(s => s.trim()).filter(Boolean);
  const mesmoCodigo = (a, b) => codigos(a).some(x => codigos(b).includes(x));

  // linhas: [{n, end, cod, preco}]. A mesma placa repetida (mesmo código e endereço) vira um ponto só.
  function conciliar(placas, linhas) {
    const grupos = new Map();
    for (const l of linhas) {
      const k = l.cod + '|' + l.end;
      if (!grupos.has(k)) grupos.set(k, { ...l, nums: [] });
      grupos.get(k).nums.push(l.n);
    }
    const achadas = new Set();
    for (const g of grupos.values()) {
      let donas = placas.filter(p => !p.apagada && mesmoCodigo(p.codigo, g.cod) && numerosDe(p).some(n => g.nums.includes(n)));
      if (!donas.length) {
        const nova = { id: 'pl' + g.nums[0], codigo: g.cod, tipo: 'Venda', obs: '', foto: '', lat: null, lng: null, conferencias: [], mod: 0 };
        const antiga = placas.find(p => p.id === nova.id);
        if (antiga) { if (antiga.apagada) continue; nova.id += '-' + g.cod.replace(/\W+/g, ''); }
        if (placas.some(p => p.id === nova.id)) continue;
        placas.push(nova);
        donas = [nova];
      }
      for (const p of donas) {
        achadas.add(p);
        Object.assign(p, { numeros: g.nums, codigo: g.cod, endereco: g.end, preco: g.preco, naLista: true, nome: `${g.cod} - Placa ${g.nums.join(' / ')}` });
      }
    }
    for (const p of placas) if (!achadas.has(p) && numerosDe(p).length) p.naLista = false;
    return placas;
  }

  const api = { conciliar, numerosDe, mesmoCodigo };
  if (typeof module !== 'undefined') module.exports = api; else alvo.Sinc = api;
})(this);
