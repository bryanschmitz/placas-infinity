/* Contas puras: distância, ordem da ronda e ciclo de conferência. Sem tela, para poder testar no Node. */
(function (alvo) {
  // metros em linha reta entre dois pontos {lat,lng}
  function dist(a, b) {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(h));
  }

  // Ordem de visita a partir de onde você está: sempre a mais próxima e depois desfaz os cruzamentos (2-opt).
  function ordenar(origem, pontos) {
    const resto = pontos.slice(), ordem = [];
    let atual = origem || resto[0];
    while (resto.length) {
      let melhor = 0;
      for (let i = 1; i < resto.length; i++) if (dist(atual, resto[i]) < dist(atual, resto[melhor])) melhor = i;
      atual = resto.splice(melhor, 1)[0];
      ordem.push(atual);
    }
    // a primeira parada continua sendo a mais próxima: só o restante é rearranjado
    let mudou = true, voltas = 0;
    while (mudou && voltas++ < 20) {
      mudou = false;
      for (let i = 1; i < ordem.length - 1; i++) {
        for (let j = i + 1; j < ordem.length; j++) {
          const a = ordem[i - 1], b = ordem[i], c = ordem[j], d = ordem[j + 1];
          const antes = dist(a, b) + (d ? dist(c, d) : 0);
          const depois = dist(a, c) + (d ? dist(b, d) : 0);
          if (depois + 1 < antes) {
            ordem.splice(i, j - i + 1, ...ordem.slice(i, j + 1).reverse());
            mudou = true;
          }
        }
      }
    }
    return ordem;
  }

  // Duas rondas por mês: dia 1 ao 15 e dia 16 ao fim.
  function inicioCiclo(hoje) {
    return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() <= 15 ? 1 : 16);
  }

  // situação: 'ok' conferida neste ciclo, 'pendente', 'arrancada', 'danificada'
  function situacao(placa, hoje) {
    const l = placa.conferencias || [], ult = l[l.length - 1];
    if (!ult) return 'pendente';
    if (ult.estado === 'arrancada') return 'arrancada'; // segue arrancada até ser reposta
    if (new Date(ult.data) < inicioCiclo(hoje)) return 'pendente';
    return ult.estado;
  }

  const api = { dist, ordenar, inicioCiclo, situacao };
  if (typeof module !== 'undefined') module.exports = api; else alvo.Rota = api;
})(this);
