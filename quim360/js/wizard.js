/* Assistente de homologação: contexto + 15 etapas, uma confirmação por etapa. */
(function (O) {
  const U = O.UI, h = U.h, E = O.Engine, T = O.TRANSPORT, G = O.GHS, S = O.Store, D = O.Docs;
  const SIMNAO = [{ v: true, label: 'Sim' }, { v: false, label: 'Não' }];
  const nomeG = (k) => (T.RG.find((r) => r[0] === k) || [k, k])[1];

  // ---------------------------------------------------------- FDS: aplicação dos dados extraídos
  function aplicarFds(p, text, res) {
    const c = res.campos;
    p.fds.texto = text; p.fds.secoes = res.secoes;
    p.fds.secoesOk = {}; for (let i = 1; i <= 16; i++) p.fds.secoesOk[i] = res.secoesEncontradas.includes(i);
    if (!p.nome && c.nome) p.nome = c.nome;
    if (!p.fornecedor && c.fornecedor) p.fornecedor = c.fornecedor;
    if (!p.codigoFornecedor && c.codigoFornecedor) p.codigoFornecedor = c.codigoFornecedor;
    p.fds.dataRevisao = c.dataRevisao || p.fds.dataRevisao; p.fds.versao = c.versao || p.fds.versao;
    p.fds.portugues = c.idiomaPortugues; p.fds.cas = c.cas; p.fds.ph = c.ph; p.fds.parseAvisos = res.avisos;
    p.fds.composicao = (res.secoes[3] || '').replace(/\s+/g, ' ').slice(0, 220);
    p.emerg.telefoneFornecedor = c.telEmergenciaFornecedor || p.emerg.telefoneFornecedor;
    p.ghs.h = c.h; p.ghs.p = c.p; p.ghs.pComb = c.pComb;
    const dv = G.derive(c.h);
    p.ghs.palavra = c.palavra || dv.palavra;
    p.ghs.pictos = c.pictosDeclarados.length ? c.pictosDeclarados : dv.pictos;
    Object.assign(p.imdg, {
      onu: c.onu || '', nome: c.nomeEmbarque || '', classe: c.classeRisco || '', subrisco: c.subrisco || '', pg: c.grupoEmbalagem || '',
      numeroRisco: c.numeroRisco || '', ems: c.ems || '', poluente: !!c.poluenteMarinho, pontoFulgor: c.pontoFulgor == null ? '' : c.pontoFulgor,
    });
    p.imdg.naoRegulado = !c.onu && !c.classeRisco;
    p.comp.incompativeis = c.incompativeis || [];
    const est = ((res.secoes[9] || '').match(/estado f[ií]sico\s*[:\-]?\s*([^\n.;]{0,40})/i) || [])[1] || '';
    p.comp.estado = /s[oó]lid|p[oó]\b|granul|pastilha|pasta|flocos/i.test(est) ? 'solido' : /l[ií]quid|solu[cç][aã]o|emuls/i.test(est) ? 'liquido' : (p.comp.estado || '');
    p.comp.grupos = E.gruposSugeridos(p);
    if (c.limitesExposicao) p.hig.tlvAgentes = p.hig.tlvAgentes || c.limitesExposicao;
    if (c.tempMax && !p.comp.tempMax) p.comp.tempMax = c.tempMax;
    p.fds.analisada = true;
    p.fds.sug = { cmrCas: c.cmrCas, pfas: c.pfasIndicios, hDesc: c.hDesconhecidas, faltantes: res.secoesFaltantes };
    reaplicarCorrecoes(p); // correções feitas à mão prevalecem sobre a leitura
  }


  // ---------------------------------------------------------- FDS: correção manual dos dados lidos
  // A leitura de PDF (principalmente em tabela) pode errar. O analista corrige o campo no próprio app; a correção é registrada
  // (valor lido, valor corrigido e data), não se perde ao reanalisar o texto e aparece no relatório.
  const OPC_SN = [['sim', 'Sim'], ['nao', 'Não']];
  const lista = (v, pre) => G.splitCodes(v, pre);
  const CAMPOS_FDS = [
    ['Identificação', [
      ['nome', 'Nome do produto', (p) => p.nome, (p, v) => { p.nome = v; }],
      ['fornecedor', 'Fornecedor', (p) => p.fornecedor, (p, v) => { p.fornecedor = v; }],
      ['codigoFornecedor', 'Código do produto no fornecedor', (p) => p.codigoFornecedor, (p, v) => { p.codigoFornecedor = v; }],
      ['telefone', 'Telefone de emergência do fornecedor', (p) => p.emerg.telefoneFornecedor, (p, v) => { p.emerg.telefoneFornecedor = v; }],
    ]],
    ['Revisão e idioma', [
      ['dataRevisao', 'Data da revisão', (p) => p.fds.dataRevisao, (p, v) => { p.fds.dataRevisao = v; }, { type: 'date' }],
      ['versao', 'Versão', (p) => p.fds.versao, (p, v) => { p.fds.versao = v; }],
      ['portugues', 'A FDS está em português?', (p) => (p.fds.portugues === true ? 'sim' : p.fds.portugues === false ? 'nao' : ''), (p, v) => { p.fds.portugues = v === 'sim' ? true : v === 'nao' ? false : null; }, { opts: OPC_SN }],
    ]],
    ['Classificação GHS', [
      ['h', 'Frases H (separadas por espaço)', (p) => (p.ghs.h || []).join(' '), (p, v) => { p.ghs.h = lista(v, 'H'); }],
      ['p', 'Frases P (separadas por espaço)', (p) => (p.ghs.p || []).join(' '), (p, v) => { p.ghs.p = lista(v, 'P'); p.ghs.pComb = p.ghs.p.slice(); }],
      ['palavra', 'Palavra de advertência', (p) => p.ghs.palavra, (p, v) => { p.ghs.palavra = v; }, { opts: [['Perigo', 'Perigo'], ['Atenção', 'Atenção']] }],
    ]],
    ['Composição', [
      ['cas', 'Componentes (números CAS, separados por espaço ou vírgula)', (p) => (p.fds.cas || []).join(', '), (p, v) => { p.fds.cas = String(v).split(/[\s,;]+/).filter((x) => /^\d{2,7}-\d{2}-\d$/.test(x)); }],
      ['composicao', 'Resumo da composição', (p) => p.fds.composicao, (p, v) => { p.fds.composicao = v; }],
    ]],
    ['Transporte', [
      ['onu', 'Número ONU (4 dígitos)', (p) => p.imdg.onu, (p, v) => { p.imdg.onu = String(v).replace(/\D/g, '').slice(0, 4); p.imdg.naoRegulado = !p.imdg.onu && !p.imdg.classe; }],
      ['nomeEmbarque', 'Nome apropriado para embarque', (p) => p.imdg.nome, (p, v) => { p.imdg.nome = v; }],
      ['classe', 'Classe de risco (ex.: 3, 6.1, 8)', (p) => p.imdg.classe, (p, v) => { p.imdg.classe = v; p.imdg.naoRegulado = !p.imdg.onu && !p.imdg.classe; }],
      ['subrisco', 'Risco subsidiário', (p) => p.imdg.subrisco, (p, v) => { p.imdg.subrisco = v; }],
      ['pg', 'Grupo de embalagem', (p) => p.imdg.pg, (p, v) => { p.imdg.pg = v; }, { opts: [['I', 'I'], ['II', 'II'], ['III', 'III']] }],
      ['numeroRisco', 'Número de risco', (p) => p.imdg.numeroRisco, (p, v) => { p.imdg.numeroRisco = v; }],
      ['ems', 'EmS', (p) => p.imdg.ems, (p, v) => { p.imdg.ems = v; }],
      ['poluente', 'Poluente marinho', (p) => (p.imdg.poluente ? 'sim' : 'nao'), (p, v) => { p.imdg.poluente = v === 'sim'; }, { opts: OPC_SN, semVazio: true }],
      ['pontoFulgor', 'Ponto de fulgor (°C)', (p) => p.imdg.pontoFulgor, (p, v) => { const n = parseFloat(String(v).replace(',', '.')); p.imdg.pontoFulgor = v === '' || isNaN(n) ? '' : n; }],
    ]],
    ['Físico-químico', [
      ['ph', 'pH', (p) => p.fds.ph, (p, v) => { p.fds.ph = v; }],
      ['estado', 'Estado físico', (p) => p.comp.estado, (p, v) => { p.comp.estado = v; }, { opts: [['liquido', 'Líquido'], ['solido', 'Sólido']] }],
      ['tempMax', 'Temperatura máxima de armazenamento (Seção 7)', (p) => p.comp.tempMax, (p, v) => { p.comp.tempMax = v; }],
    ]],
  ];
  const CAMPO_POR_CHAVE = {}; CAMPOS_FDS.forEach((g) => g[1].forEach((f) => { CAMPO_POR_CHAVE[f[0]] = f; }));
  const str = (v) => (v == null ? '' : String(v));
  function rederivaGhs(p) { const dv = G.derive(p.ghs.h || []); p.ghs.pictos = dv.pictos; if (!p.ghs.palavra || (p.fds.corrigidos || {}).palavra == null) p.ghs.palavra = dv.palavra || p.ghs.palavra; }
  // reaplica as correções depois de uma nova leitura do texto
  function reaplicarCorrecoes(p) {
    const cor = p.fds && p.fds.corrigidos; if (!cor) return;
    Object.keys(cor).forEach((k) => { const f = CAMPO_POR_CHAVE[k]; if (f) f[3](p, cor[k].atual); });
    if (cor.h != null) rederivaGhs(p);
    if (cor.palavra != null) CAMPO_POR_CHAVE.palavra[3](p, cor.palavra.atual);
  }
  function editorFds(p, rerender) {
    p.fds.corrigidos = p.fds.corrigidos || {};
    const campos = []; // [chave, elemento]
    const grupos = CAMPOS_FDS.map(([titulo, fs]) => h('div', {}, h('h4', { style: 'margin:10px 0 4px' }, titulo), h('div', { class: 'grid g2' }, fs.map((f) => {
      const [chave, rot, get, , o] = f; o && o.opts; const cur = str(get(p));
      let el;
      if (o && o.opts) el = h('select', {}, o.semVazio ? null : h('option', { value: '' }, 'Não informado'), o.opts.map((x) => h('option', { value: x[0], ...(cur === x[0] ? { selected: true } : {}) }, x[1])));
      else el = h('input', { type: (o && o.type) || 'text', value: cur });
      campos.push([chave, el]);
      const cor = p.fds.corrigidos[chave];
      return h('label', { class: 'f' }, h('span', {}, rot + (cor ? ' (corrigido à mão)' : '')), el, cor ? h('small', {}, 'Valor lido: ' + (cor.lido === '' ? 'vazio' : cor.lido)) : null);
    }))));
    const salvar = () => {
      let n = 0; let hMudou = false;
      campos.forEach(([chave, el]) => {
        const f = CAMPO_POR_CHAVE[chave]; const antes = str(f[2](p)); const novo = el.value.trim();
        if (novo === antes.trim()) return;
        const ant = p.fds.corrigidos[chave];
        f[3](p, novo); n++; if (chave === 'h') hMudou = true;
        const depois = str(f[2](p));
        if (ant && depois === ant.lido) delete p.fds.corrigidos[chave]; // voltou ao valor lido
        else p.fds.corrigidos[chave] = { rotulo: f[1], lido: ant ? ant.lido : antes, atual: depois, em: new Date().toISOString() };
      });
      if (hMudou) { rederivaGhs(p); p.comp.grupos = E.gruposSugeridos(p); }
      if (!n) { U.toast('Nenhum campo foi alterado.'); return; }
      if (!p.fds.analisada) { p.fds.analisada = true; p.fds.manual = true; p.fds.secoesOk = p.fds.secoesOk || {}; }
      U.salvarJa(p); U.toast(n + ' campo(s) corrigido(s). Revise os campos derivados nas etapas seguintes.'); rerender && rerender();
    };
    const feitos = Object.keys(p.fds.corrigidos);
    const desfaz = feitos.length ? h('div', { style: 'margin-top:10px' }, h('h4', {}, 'Campos corrigidos à mão (' + feitos.length + ')'),
      h('ul', { style: 'margin:0 0 0 18px' }, feitos.map((k) => { const c = p.fds.corrigidos[k]; return h('li', { class: 'small' }, c.rotulo + ': lido "' + (c.lido || 'vazio') + '", corrigido para "' + (c.atual || 'vazio') + '" ', h('button', { class: 'btn sm ghost', onclick: () => { CAMPO_POR_CHAVE[k][3](p, c.lido); if (k === 'h') rederivaGhs(p); delete p.fds.corrigidos[k]; U.salvarJa(p); rerender && rerender(); } }, 'Desfazer')); }))) : null;
    return h('details', { class: 'card', open: !p.fds.analisada || feitos.length > 0 }, h('summary', { style: 'cursor:pointer;font-weight:600' }, 'Corrigir dados lidos da FDS (leitura errada ou incompleta)'),
      h('p', { class: 'small' }, 'Se o app leu algum dado errado ou não leu, corrija aqui. As correções ficam registradas no relatório, não se perdem se você analisar o texto de novo, e podem ser desfeitas. Sem o texto da FDS, você pode preencher tudo à mão: o produto fica marcado como "dados informados manualmente".'),
      grupos, h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: salvar }, 'Salvar correções')), desfaz);
  }
  // seção que o leitor não achou: cola o texto dela e o app analisa de novo (as correções feitas à mão são mantidas)
  function colarSecao(p, n, texto, rerender) {
    const t = String(texto || '').trim(); if (t.length < 10) { U.toast('Cole o texto da seção.'); return; }
    const novo = (p.fds.texto || '') + '\n\nSeção ' + n + '. ' + O.FDS.SEC_TITLES[n - 1] + '\n' + t + '\n';
    const res = O.FDS.parse(novo); aplicarFds(p, novo, res);
    p.fds.secoesOk[n] = true; p.fds.secoesColadas = (p.fds.secoesColadas || []).filter((x) => x !== n).concat([n]);
    U.salvarJa(p); U.toast('Seção ' + n + ' incluída e FDS analisada de novo.'); rerender && rerender();
  }

  // densidade sugerida pela Seção 9 da FDS, em kg/L (g/cm³ e g/mL valem o mesmo; kg/m³ divide por 1000)
  function densidadeFds(p) {
    const t = (p.fds && p.fds.secoes && p.fds.secoes[9]) || '';
    const m = String(t).match(/densidade(?:\s+relativa)?[^\d\n]{0,40}(\d+(?:[.,]\d+)?)\s*(kg\/m[³3]|kg\/l|kg\/dm[³3]|g\/cm[³3]|g\/ml|g\/l)?/i);
    if (!m) return null;
    let v = parseFloat(m[1].replace(',', '.')); const un = (m[2] || '').toLowerCase();
    if (/kg\/m/.test(un) || /g\/l$/.test(un)) v = v / 1000;
    return v > 0.1 && v < 5 ? Math.round(v * 1000) / 1000 : null;
  }

  // etapa em que um ponto levantado pela avaliação se resolve (pelo número citado no texto ou pelo assunto)
  function etapaDoTexto(p, t) {
    const vis = visiveis(p); const T = String(t || '');
    const m = T.match(/etapa\s+(\d+)/i);
    if (m) { const sid = ORDER.find((x) => TITLES[x] && TITLES[x][0].startsWith(m[1] + ' ')); if (sid && vis.includes(sid)) return sid; }
    if (/cobertura do PGR|Parecer formal de Higiene|PGR \/ Inventário|dosimetria|Avaliação quantitativa/i.test(T)) return 'pgr';
    if (/FDS fora da ABNT|FDS desatualizada/i.test(T)) return 'fds';
    if (/Quantidade a armazenar|quantidade-limite|Quantidade máxima/i.test(T)) return 'compat';
    return null;
  }

  function fdsPanel(p, rerender) {
    const ta = h('textarea', { rows: 8, placeholder: 'Cole aqui o texto completo da FDS (seções 1 a 16) ou carregue um arquivo .txt ou .pdf.' });
    ta.value = p.fds.texto || '';
    const out = h('div');
    const mostrar = (res) => {
      out.innerHTML = '';
      const c = res.campos;
      out.appendChild(U.alert(res.secoesFaltantes.length ? 'warn' : 'ok', res.secoesEncontradas.length + ' de 16 seções localizadas', res.secoesFaltantes.length ? 'Ausentes: ' + res.secoesFaltantes.map((n) => n + ' ' + O.FDS.SEC_TITLES[n - 1]).join('; ') : 'Todas as seções foram identificadas pelos títulos.'));
      const rows = [
        ['Produto', c.nome], ['Fornecedor', c.fornecedor], ['Revisão', c.dataRevisao ? D.fmtData(c.dataRevisao) : ''], ['Idioma', c.idiomaPortugues ? 'Português' : 'Não identificado como português'],
        ['Frases H', c.h.join(' ')], ['ONU / classe / grupo', [c.onu, c.classeRisco, c.grupoEmbalagem].filter(Boolean).join(' / ')], ['Ponto de fulgor', c.pontoFulgor == null ? '' : c.pontoFulgor + ' °C'], ['Componentes (CAS)', c.cas.join(', ')],
      ];
      out.appendChild(h('div', { class: 'scroll' }, h('table', { class: 't' }, h('tbody', {}, rows.map((r) => h('tr', {}, h('th', {}, r[0]), h('td', {}, r[1] || '—')))))));
      (res.avisos || []).forEach((a) => out.appendChild(U.alert('warn', null, a)));
      const evid = c.cmrCas.map((x) => x.nome + ' (CAS ' + x.cas + ', ' + x.tipo + ')').concat(c.pfasIndicios);
      if (evid.length) out.appendChild(U.alert('crit', 'Evidências para a triagem CMR e PFC', evid));
    };
    if (p.fds.analisada) mostrar({ campos: { nome: p.nome, fornecedor: p.fornecedor, dataRevisao: p.fds.dataRevisao, idiomaPortugues: p.fds.portugues, h: p.ghs.h, onu: p.imdg.onu, classeRisco: p.imdg.classe, grupoEmbalagem: p.imdg.pg, pontoFulgor: p.imdg.pontoFulgor === '' ? null : p.imdg.pontoFulgor, cas: p.fds.cas, cmrCas: (p.fds.sug || {}).cmrCas || [], pfasIndicios: (p.fds.sug || {}).pfas || [] }, secoesEncontradas: Object.keys(p.fds.secoesOk).filter((k) => p.fds.secoesOk[k]).map(Number), secoesFaltantes: Object.keys(p.fds.secoesOk).filter((k) => !p.fds.secoesOk[k]).map(Number), avisos: p.fds.parseAvisos });
    const analisar = () => {
      const t = ta.value.trim();
      if (t.length < 80) { U.toast('Cole o texto da FDS antes de analisar.'); return; }
      const res = O.FDS.parse(t); aplicarFds(p, t, res); U.salvarJa(p); mostrar(res); U.toast('FDS analisada. Revise os valores sugeridos em cada etapa.'); rerender && rerender();
    };
    const file = h('input', { type: 'file', accept: '.txt,.pdf,text/plain,application/pdf', style: 'display:none' });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      try { ta.value = await O.FDS.lerArquivo(file.files[0]); analisar(); } catch (e) { U.toast(e.message); }
    });
    const ex = h('select', { 'aria-label': 'FDS de exemplo' }, h('option', { value: '' }, 'FDS de exemplo (demonstração)'), h('option', { value: 'gasolina' }, 'Gasolina (produto armazenado pelo terminal)'), h('option', { value: 'solvente' }, 'Solvente inflamável'), h('option', { value: 'alcalino' }, 'Limpador alcalino'), h('option', { value: 'benzeno' }, 'Desengraxante com benzeno (reprova)'));
    ex.addEventListener('change', () => { if (ex.value) { ta.value = O.SAMPLES[ex.value]; analisar(); } });
    return h('div', { class: 'card' }, h('h3', {}, 'Análise da FDS'), h('p', { class: 'small' }, 'A análise lê o texto, localiza as 16 seções e sugere frases H e P, componentes (CAS), classificação de transporte, incompatibilidades e indícios de CMR e PFC. Os valores são sugestões: você confirma cada etapa.'),
      ta, h('div', { class: 'row', style: 'margin:8px 0' }, h('button', { class: 'btn', onclick: analisar }, 'Analisar texto'), h('button', { class: 'btn ghost', onclick: () => file.click() }, 'Carregar arquivo'), file, h('div', { style: 'min-width:240px' }, ex)), out, editorFds(p, rerender));
  }

  const listaInput = (p, path, label, prefix, hint) => {
    const el = h('input', { type: 'text', value: (U.get(p, path) || []).join(' ') });
    el.addEventListener('change', () => { U.set(p, path, G.splitCodes(el.value, prefix)); U.salvar(p); el.value = U.get(p, path).join(' '); });
    return h('label', { class: 'f' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
  };

  // Atalho para produtos criados antes da natureza existir (ou marcados como insumo por engano)
  function btnCarga(p, api) {
    const set = (arm) => { p.natureza = 'carga'; p.ctx.area = 'Armazenamento (carga)'; p.finalidade = 'Armazenamento de carga'; p.armazenamento = arm; p.rejeicaoAuto = false; p.etapa = 'ghs'; delete p.confirmadas.decisao; U.salvarJa(p); api.rerender(); };
    return h('div', { class: 'sug' }, h('b', {}, 'Este produto é a carga do terminal (por exemplo, gasolina, nafta ou reformado)?'),
      h('p', { class: 'small' }, 'O gatilho de reprovação automática (CMR e PFC) só sinaliza; a decisão é sua. Para a carga do terminal, a substituição não se aplica. Em qualquer caso, registre a justificativa, os controles de exposição e o parecer de Higiene Ocupacional.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => set('granel') }, 'Tratar como carga a granel (tanque)'), h('button', { class: 'btn ghost', onclick: () => set('embalado') }, 'Tratar como carga embalada')));
  }

  // Produto armazenado pelo terminal com agente CMR ou PFC: justificativa e controles de exposição
  function cmrCard(p, api) {
    const tri = E.triagem(p);
    const c = h('div', { class: 'card' }, h('h3', {}, 'Controles de exposição a agentes CMR e PFC ', U.disc('SST')),
      h('p', { class: 'small' }, (E.ehCarga(p) ? 'O produto é a carga do terminal, então a substituição não se aplica. ' : 'Registre por que o produto é necessário ao processo e por que não há substituto viável. ') + 'Você decide: a homologação pode ser condicionada a justificativa, aos controles abaixo (PGR, PCMSO, plano de emergência) e ao parecer de Higiene Ocupacional (etapa 9). Nada disso trava o avanço.'),
      U.input(p, 'cmr.justificativa', { rows: 3, label: 'Justificativa de não substituição', ph: 'Ex.: thinner é necessário à manutenção e à integridade dos equipamentos; sem substituto viável; exposição controlada pelo PGR e pelo PCMSO.' }),
      h('p', { class: 'q' }, 'Controles de exposição existentes'),
      U.checks(p, 'cmr.controles', (O.CMR_CONTROLES || []).map((x) => ({ v: x[0], label: x[1] })), {}),
      h('div', { class: 'opts' }, U.flag(p, 'cmr.controlesOk', 'Confirmo que os controles selecionados estão implantados e verificados', 'Sem esta confirmação, o produto é homologado com condicionantes.')));
    if (tri.criticos.some((x) => /71-43-2/.test(x.fonte)) || (p.fds.cas || []).includes('71-43-2')) c.appendChild(U.alert('', 'Benzeno', 'Verifique a aplicabilidade da NR-15 Anexo 13-A (benzeno) e do PCMSO para os expostos. A conferência cabe ao responsável técnico.'));
    return c;
  }

  // ---------------------------------------------------------- definição das etapas
  const ORDER = ['fds0', 'ctx', 'ident', 'finalidade', 'lista', 'sim', 'fds', 'fds2', 'ghs', 'impactos', 'pgr', 'imdg', 'compat', 'pareceres', 'decisao', 'plano', 'saida'];
  const TITLES = {
    fds0: ['Envio da FDS', null], ctx: ['Onde será usado e armazenado', null], ident: ['1 Identificação do produto', null], finalidade: ['2 Finalidade do uso', null], lista: ['3 Lista de homologados', null],
    sim: ['4 Similaridade (read-across)', null], fds: ['5 Validação da FDS', null], fds2: ['6 Data e idioma da FDS', null], ghs: ['7 Classificação GHS', null],
    impactos: ['8 Impactos ocupacionais e ambientais', null], pgr: ['9 Interface com o PGR', null], imdg: ['10 Classificação IMDG', null], compat: ['11 Compatibilidade e segregação', null],
    pareceres: ['12 Pareceres e gatilho do PGR', null], decisao: ['13 Decisão', null], plano: ['14 Plano de ação', null], saida: ['15 Saída em Word e PDF', null],
  };

  function visiveis(p) {
    const fim = p.lista.naLista === true;
    const rej = false; // gatilhos apenas sinalizam; nenhuma etapa é dispensada
    const triRej = !!(p.fds.analisada && E.rejeitaAuto(p));
    return ORDER.filter((id) => {
      if (triRej && ['fds', 'fds2'].includes(id) && !p.confirmadas[id] && !fim) return false;
      if (fim) return ['fds0', 'ctx', 'ident', 'finalidade', 'lista', 'saida'].includes(id);
      if (rej && ['impactos', 'pgr', 'compat', 'pareceres', 'plano'].includes(id)) return false;
      if (rej && id === 'imdg' && !p.confirmadas.imdg && p.confirmadas.ghs) return false;
      if (id === 'plano') return ['homologado', 'condicionado'].includes(p.status);
      return true;
    });
  }

  function reavaliarRejeicao(p) {
    p.rejeicaoAuto = false; // gatilhos apenas sinalizam; nenhuma etapa é dispensada
  }

  function checarSimplificada(p) {
    if (!E.simplificadaVigente(p)) return null;
    const ref = S.produto(p.sim.refId);
    const dv = E.divergencias(p, ref).filter((x) => x.tipo === 'relevante');
    if (dv.length) { p.sim.encerrada = true; p.sim.divergencia = p.sim.divergencia || dv[0].texto; U.salvarJa(p); return dv.map((x) => x.texto); }
    return null;
  }

  // cada etapa: { render(p, api) -> Node, validar(p) -> [erros], depois(p) -> opcional }
  const STEPS = {
    // ------------------------------------------------ envio da FDS e análise automática
    fds0: {
      render(p, api) {
        const w = h('div');
        if (p.filaRef) w.appendChild(h('div', { class: 'card' }, h('h3', {}, 'Dados da lista de origem (apenas referência)'), h('p', { class: 'small' }, 'A lista é de um levantamento antigo e não traz FDS: anexe a FDS atual abaixo. A análise usa a FDS; os dados da lista ficam só como apoio.'),
          h('table', { class: 't' }, h('tbody', {}, [['Composição na lista', p.filaRef.composicao], ['Classe de risco na lista', p.filaRef.classe], ['Quantidade na lista', p.filaRef.quantidade], ['Área usuária', p.filaRef.area]].filter((x) => x[1]).map((x) => h('tr', {}, h('th', { style: 'width:34%' }, x[0]), h('td', {}, x[1])))))));
        w.appendChild(U.q('', 'Envie a FDS. O app lê o documento e preenche tudo que consta nela.'));
        w.appendChild(fdsPanel(p, api.rerender));
        if (p.fds.analisada) {
          const L = O.Auto.lido(p), F = O.Auto.faltam(p);
          w.appendChild(h('div', { class: 'grid g2' },
            h('div', { class: 'card' }, h('h3', {}, 'Lido da FDS'), h('ul', { style: 'margin:0 0 0 18px;padding:0' }, L.map((x) => h('li', {}, x)))),
            h('div', { class: 'card' }, h('h3', {}, 'Falta informar'), h('ul', { style: 'margin:0 0 0 18px;padding:0' }, F.map((x) => h('li', {}, x))))));
          const dAn = O.Views.catalogo(p).find((x) => x.id === 'analise');
          if (dAn) w.appendChild(h('div', { class: 'card' }, h('h3', {}, 'Relatório da análise da FDS'), h('p', { class: 'small' }, 'Leitura completa da FDS, sem decisão: validade, GHS, composição, triagem, transporte, classe de armazenamento e controles sugeridos.'), O.Views.docBotoes(p, dAn)));
          const tri = E.triagem(p);
          if (tri.criticos.length) w.appendChild(U.alert('warn', 'Perigo CMR ou PFC identificado na FDS', tri.criticos.map((c) => c.detalhe + ' [' + c.fonte + ']').concat(['Gatilho de reprovação automática: o app apenas sinaliza. A decisão é do responsável técnico, com justificativa e controles de exposição.'])));
          w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'modoAuto', 'Confirmar automaticamente as etapas que a FDS responde por completo', 'Você revisa tudo na decisão. Etapas com conflito ou dado faltante sempre param para você.', api.rerender)));
        } else w.appendChild(h('p', { class: 'small' }, 'Sem FDS, todas as respostas serão manuais. Você pode enviar a FDS depois, em qualquer etapa.'));
        return w;
      },
      validar: () => [],
    },
    // ------------------------------------------------ contexto
    ctx: {
      render(p, api) {
        const wrap = h('div');
        wrap.appendChild(U.q('', 'Qual é a natureza do produto?'));
        wrap.appendChild(U.radio(p, 'natureza', [
          { v: 'insumo', label: 'Insumo de operação, manutenção, limpeza ou conservação', hint: 'Se houver CMR ou PFC, o app sinaliza o gatilho de reprovação e pede justificativa e controles' },
          { v: 'carga', label: 'Produto armazenado ou movimentado pelo terminal (carga)', hint: 'Substituição não se aplica; homologação com controles de exposição' },
        ], { uid: 'nat', onChange: () => {
          if (p.natureza === 'carga') { p.ctx.area = 'Armazenamento (carga)'; if (!p.finalidade || ['Operação', 'Manutenção', 'Limpeza', 'Conservação'].includes(p.finalidade)) p.finalidade = 'Armazenamento de carga'; if (!p.armazenamento) p.armazenamento = ''; }
          else { if (p.ctx.area === 'Armazenamento (carga)') p.ctx.area = ''; if (p.finalidade === 'Armazenamento de carga') p.finalidade = ''; p.armazenamento = 'embalado'; }
          U.salvarJa(p); api.rerender();
        } }));
        if (p.natureza === 'insumo') {
          wrap.appendChild(U.q('', 'Onde o produto será utilizado?'));
          wrap.appendChild(U.radio(p, 'ctx.area', ['Operação', 'Manutenção', 'Limpeza', 'Obra'].map((x) => ({ v: x, label: x })), { onChange: () => { if (!p.finalidade && ['Operação', 'Manutenção', 'Limpeza'].includes(p.ctx.area)) p.finalidade = p.ctx.area; } }));
          wrap.appendChild(U.input(p, 'ctx.atividade', { label: 'Atividade ou área (opcional)', ph: 'Ex.: limpeza de peças na oficina mecânica' }));
        }
        if (p.natureza === 'carga') {
          wrap.appendChild(U.q('', 'Como o produto é armazenado?'));
          wrap.appendChild(U.radio(p, 'armazenamento', [
            { v: 'granel', label: 'A granel, em tanque', hint: 'Fora do escopo da NBR 17160: aplicam-se a NBR 17505 e a NR-20' },
            { v: 'embalado', label: 'Embalado ou fracionado', hint: 'Segregação pela NBR 17160' },
          ], { uid: 'arm', onChange: api.rerender }));
          wrap.appendChild(U.input(p, 'ctx.atividade', { label: 'Operação (opcional)', ph: 'Ex.: recebimento, armazenamento e expedição de gasolina' }));
        }
        wrap.appendChild(U.q('', 'Onde o produto será armazenado?'));
        const locs = S.locais();
        const sel = U.select(p, 'ctx.localId', locs.map((l) => [l.id, l.nome + ' (' + l.tipo + ')']), { empty: locs.length ? 'Selecione o local' : 'Nenhum local cadastrado: crie abaixo' });
        wrap.appendChild(sel);
        const nome = h('input', { type: 'text', placeholder: 'Nome do novo local (ex.: Contêiner de PQ 01)' });
        const tipo = h('select', {}, T.LOCAIS_TIPO.map((t) => h('option', {}, t)));
        const esp = h('input', { type: 'number', min: 0, step: 0.5, placeholder: 'Distância livre p/ segregação (m)', style: 'max-width:240px' });
        wrap.appendChild(h('div', { class: 'sug' }, h('h4', {}, 'Cadastrar novo local'), h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:200px' }, nome), h('div', {}, tipo), esp,
          h('button', { class: 'btn ghost', onclick: () => { if (!nome.value.trim()) { U.toast('Informe o nome do local.'); return; } const l = S.novoLocal(nome.value.trim(), tipo.value); l.espacoM = Number(esp.value) || 0; S.salvarLocal(l); p.ctx.localId = l.id; U.salvarJa(p); api.rerender(); } }, 'Criar e selecionar')),
          h('small', {}, 'A distância livre limita a segregação possível: 6 m para "separado de", 24 m para o nível 4. Contêiner pequeno ou armário: use 0.')));
        return wrap;
      },
      validar: (p) => [!p.natureza && 'Informe a natureza do produto.', p.natureza === 'insumo' && !p.ctx.area && 'Informe onde o produto será utilizado.', p.natureza === 'carga' && !p.armazenamento && 'Informe se o armazenamento é a granel ou embalado.', !p.ctx.localId && 'Selecione ou cadastre o local de armazenamento.'].filter(Boolean),
    },
    // ------------------------------------------------ 1
    ident: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(1, 'Qual é o nome do produto químico?'));
        w.appendChild(U.input(p, 'nome', { label: 'Nome comercial', ph: 'Digite o nome como consta na FDS' }));
        w.appendChild(h('div', { class: 'grid g2' }, U.input(p, 'fornecedor', { label: 'Fornecedor ou fabricante' }), U.input(p, 'codigoFornecedor', { label: 'Código do fornecedor (opcional)' })));
        w.appendChild(h('p', { class: 'small' }, 'Se tiver a FDS em mãos, carregue agora: o nome e demais dados são preenchidos pela análise.'));
        w.appendChild(fdsPanel(p, api.rerender));
        return w;
      },
      validar: (p) => [!p.nome.trim() && 'Informe o nome do produto.'].filter(Boolean),
    },
    // ------------------------------------------------ 2
    finalidade: {
      render(p) {
        const w = h('div');
        w.appendChild(U.q(2, 'Qual será a finalidade do produto?'));
        w.appendChild(U.radio(p, 'finalidade', (p.natureza === 'carga' ? ['Armazenamento de carga'] : ['Operação', 'Manutenção', 'Limpeza', 'Conservação']).map((x) => ({ v: x, label: x }))));
        w.appendChild(U.input(p, 'aplicacao', { label: 'Forma de aplicação / uso', ph: 'Ex.: aplicação manual com pano; imersão de peças; pulverização', hint: 'Usada na comparação de similaridade (etapa 4).' }));
        return w;
      },
      validar: (p) => [!p.finalidade && 'Selecione a finalidade.'].filter(Boolean),
    },
    // ------------------------------------------------ 3
    lista: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(3, 'O produto já está na lista de produtos homologados?'));
        const hom = S.produtos().filter((x) => x.id !== p.id && ['homologado', 'condicionado'].includes(x.status));
        if (p.auto && p.auto.listaSug) { const sg = S.produto(p.auto.listaSug); if (sg) w.appendChild(U.alert('warn', 'Produto com o mesmo nome já homologado', sg.nome + ' | ' + sg.dec.numero + '. Confirme se é o mesmo produto e fornecedor.')); }
        const par = hom.filter((x) => p.nome && x.nome.toLowerCase().includes(p.nome.toLowerCase().slice(0, 12)));
        if (par.length) w.appendChild(h('div', { class: 'sug' }, h('h4', {}, 'Registros parecidos na lista'), par.map((x) => h('div', { class: 'row' }, h('span', {}, x.nome + ' | ' + x.dec.numero), h('button', { class: 'btn sm sec', onclick: () => { p.lista.naLista = true; p.lista.numero = x.dec.numero; U.salvarJa(p); api.rerender(); } }, 'É este produto')))));
        w.appendChild(U.radio(p, 'lista.naLista', [{ v: true, label: 'Sim', hint: 'Encaminhar para aprovação de compra' }, { v: false, label: 'Não', hint: 'Prosseguir para a análise da FDS' }], { onChange: api.rerender }));
        if (p.lista.naLista === true) { w.appendChild(U.input(p, 'lista.numero', { label: 'Número do registro na lista' })); w.appendChild(U.alert('ok', 'Encaminhar para aprovação de compra', 'O fluxo termina aqui. Nenhuma nova análise é necessária se a FDS e o uso forem os mesmos do registro.')); }
        return w;
      },
      validar: (p) => [p.lista.naLista === null && 'Responda se o produto já está na lista.'].filter(Boolean),
      depois(p) { if (p.lista.naLista === true) { p.status = 'na_lista'; } else if (p.status === 'na_lista') p.status = 'em_analise'; },
    },
    // ------------------------------------------------ 4
    sim: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(4, 'Existe produto já homologado de composição equivalente?'));
        w.appendChild(U.radio(p, 'sim.ativa', [{ v: true, label: 'Sim', hint: 'Aplicar a via simplificada' }, { v: false, label: 'Não', hint: 'Análise completa' }], { onChange: api.rerender }));
        if (p.auto && p.auto.simSug) { const sg = S.produto(p.auto.simSug); if (sg) w.appendChild(U.alert('info', 'Sugestão automática de referência', sg.nome + ' | ' + sg.dec.numero + ': mesma classe e componentes em comum. Os critérios abaixo foram pré-marcados pela comparação das FDS. Decida se vale a via simplificada.')); }
        if (p.sim.ativa) {
          const hom = S.produtos().filter((x) => x.id !== p.id && ['homologado', 'condicionado'].includes(x.status));
          if (!hom.length) w.appendChild(U.alert('warn', 'Nenhum produto homologado cadastrado', 'Sem produto de referência, a via simplificada não está disponível. Responda "Não".'));
          w.appendChild(U.select(p, 'sim.refId', hom.map((x) => [x.id, x.nome + ' | ' + x.dec.numero]), { label: 'Produto de referência', empty: 'Selecione', onChange: api.rerender }));
          w.appendChild(h('p', { class: 'q' }, 'Critérios obrigatórios de equivalência (todos devem ser atendidos)'));
          w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'sim.familia', 'Mesma família química'), U.flag(p, 'sim.forma', 'Mesma forma de aplicação ou uso'), U.flag(p, 'sim.componentes', 'Mesmos componentes perigosos declarados na Seção 3 da FDS')));
          if (!E.criteriosSimOk(p)) w.appendChild(U.alert('warn', null, 'Enquanto os três critérios e a referência não estiverem atendidos, a análise completa será aplicada.'));
        }
        w.appendChild(h('details', { class: 'card' }, h('summary', {}, 'O que a via simplificada permite e o que nunca dispensa'),
          h('h4', { style: 'margin-top:10px' }, 'Permite'), h('ul', {}, h('li', {}, 'Aproveitar, por referência cruzada, a avaliação ocupacional e ambiental (etapas 8, 8a e 8b) se finalidade e local de armazenamento forem os mesmos.'), h('li', {}, 'Aproveitar o parecer de Higiene Ocupacional e a cobertura do PGR (etapa 9) se o parecer mencionar a família química.'), h('li', {}, 'Reduzir o detalhamento do relatório, citando a referência e o número e a data de sua homologação.')),
          h('h4', {}, 'Nunca dispensa'), h('ul', {}, h('li', {}, 'Etapas 5 e 6: FDS do próprio produto.'), h('li', {}, 'Etapa 7: triagem GHS com a FDS do próprio produto.'), h('li', {}, 'Etapa 10: classificação IMDG do próprio produto.'), h('li', {}, 'Etapa 11: segregação para o local real de armazenamento.'), h('li', {}, 'Etapa 12: pareceres e indicador do PGR.'), h('li', {}, 'Etapas 13 a 15: decisão, relatório, registro próprio com QR Code e treinamento.'), h('li', {}, 'Divergência relevante em qualquer etapa encerra a via simplificada.'))));
        return w;
      },
      validar: (p) => {
        const e = [];
        if (p.sim.ativa === null) e.push('Responda se existe produto equivalente.');
        return e;
      },
      depois(p) { if (p.sim.ativa && !E.criteriosSimOk(p)) { p.sim.ativa = false; } p.sim.encerrada = false; },
    },
    // ------------------------------------------------ 5
    fds: {
      render(p, api) {
        const w = h('div');
        w.appendChild(fdsPanel(p, api.rerender));
        w.appendChild(U.q(5, 'A FDS está conforme a ABNT NBR 14725:2023 (16 seções completas)?'));
        const chk = h('div', { class: 'opts' });
        O.FDS.SEC_TITLES.forEach((t, i) => {
          const n = i + 1;
          const on = !!(p.fds.secoesOk || {})[n];
          const inp = h('input', { type: 'checkbox', ...(on ? { checked: true } : {}) });
          const lab = h('label', { class: 'opt' + (on ? ' sel' : ''), style: 'flex:1 1 260px;min-width:240px' }, inp, h('span', {}, h('b', {}, n + ' ' + t)));
          inp.addEventListener('change', () => { p.fds.secoesOk[n] = inp.checked; lab.classList.toggle('sel', inp.checked); U.salvar(p); });
          chk.appendChild(lab);
        });
        w.appendChild(h('details', { open: !p.fds.analisada }, h('summary', {}, 'Conferência das 16 seções'), chk));
        // seção que o leitor não achou: pode ser erro de leitura do PDF
        const faltam = Object.keys(p.fds.secoesOk || {}).filter((k) => !p.fds.secoesOk[k]);
        if (faltam.length) {
          w.appendChild(U.alert('warn', 'O leitor não encontrou: ' + faltam.map((k) => 'Seção ' + k).join(', '), 'Se a seção existe no PDF, foi erro de leitura (comum em PDF em tabela). Marque-a como presente ou cole o texto dela abaixo; não é preciso pedir nova FDS ao fornecedor.'));
          faltam.forEach((k) => {
            const ta = h('textarea', { rows: 4, placeholder: 'Cole aqui o texto da Seção ' + k + ' copiado do PDF' });
            w.appendChild(h('details', { class: 'card' }, h('summary', { style: 'cursor:pointer;font-weight:600' }, 'Seção ' + k + ' ' + O.FDS.SEC_TITLES[k - 1] + ': existe no PDF'), ta,
              h('div', { class: 'row', style: 'margin-top:6px' }, h('button', { class: 'btn sm', onclick: () => colarSecao(p, +k, ta.value, api.rerender) }, 'Incluir o texto e analisar de novo'),
                h('button', { class: 'btn sm ghost', onclick: () => { p.fds.secoesOk[k] = true; U.salvarJa(p); api.rerender(); } }, 'Só marcar como presente'))));
          });
        }
        w.appendChild(U.radio(p, 'fds.completa', [{ v: true, label: 'Sim' }, { v: false, label: 'Não', hint: 'Solicitar correção ao fornecedor' }], { onChange: api.rerender }));
        if (p.fds.completa === false) w.appendChild(h('div', { class: 'card' }, U.flag(p, 'fds.seguirIncompleta', 'Seguir a análise mesmo com a FDS incompleta (decisão do responsável técnico)', 'A pendência com o fornecedor continua e o produto só sai condicionado, com a sua justificativa.', api.rerender),
          p.fds.seguirIncompleta ? U.input(p, 'fds.justIncompleta', { rows: 2, label: 'Justificativa para seguir sem a FDS completa' }) : null));
        if (p.fds.completa === false) w.appendChild(pendenciaBox(p, api, 'fds', ['FDS sem as 16 seções da ABNT NBR 14725:2023: ' + Object.keys(p.fds.secoesOk || {}).filter((k) => !p.fds.secoesOk[k]).map((k) => k + ' ' + O.FDS.SEC_TITLES[k - 1]).join('; ')]));
        return w;
      },
      validar: (p) => {
        const e = [];
        if (p.fds.completa === null) e.push('Responda se a FDS está completa.');
        if (p.fds.completa === false && !(p.fds.seguirIncompleta && String(p.fds.justIncompleta || '').trim())) e.push('FDS incompleta: registre a pendência com o fornecedor, ou escolha "Seguir a análise mesmo com a FDS incompleta" e escreva a justificativa. Se a seção existe no PDF, cole o texto dela ou marque como presente.');
        if (p.fds.completa === true && Object.values(p.fds.secoesOk || {}).some((v) => v === false)) e.push('Há seções marcadas como ausentes. Marque-as como presentes ou responda "Não".');
        if (p.fds.completa === true && !Object.keys(p.fds.secoesOk || {}).length) e.push('Confira as 16 seções antes de confirmar.');
        return e;
      },
    },
    // ------------------------------------------------ 6
    fds2: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(6, 'A FDS está atualizada e em português?'));
        const idade = E.idadeFds(p);
        const lim = S.config().anosValidadeFDS;
        if (idade != null) w.appendChild(U.alert(idade > lim ? 'warn' : 'ok', 'Revisão em ' + D.fmtData(p.fds.dataRevisao), 'Idade da FDS: ' + idade.toFixed(1).replace('.', ',') + ' anos (limite configurado: ' + lim + ').'));
        if (p.fds.portugues === false) w.appendChild(U.alert('warn', null, 'A análise do texto não identificou o idioma português.'));
        w.appendChild(h('div', { class: 'grid g2' }, U.input(p, 'fds.dataRevisao', { type: 'date', label: 'Data da revisão da FDS' }), U.input(p, 'fds.versao', { label: 'Versão' })));
        w.appendChild(U.radio(p, 'fds.atualizada', [{ v: true, label: 'Sim' }, { v: false, label: 'Não', hint: 'Solicitar versão atualizada' }], { onChange: api.rerender }));
        if (p.fds.atualizada === false) w.appendChild(pendenciaBox(p, api, 'fds2', ['FDS desatualizada ou fora do português. Revisão atual: ' + D.fmtData(p.fds.dataRevisao)]));
        return w;
      },
      validar: (p) => [p.fds.atualizada === null && 'Responda se a FDS está atualizada e em português.', p.fds.atualizada === false && 'FDS não atende: registre a pendência e solicite a versão atualizada.'].filter(Boolean),
    },
    // ------------------------------------------------ 7
    ghs: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(7, 'O produto apresenta algum dos seguintes riscos?'));
        w.appendChild(h('div', { class: 'grid g2' }, listaInput(p, 'ghs.h', 'Frases H (Seção 2 da FDS)', 'H', 'Separe por espaço. Ex.: H225 H319 H336'), listaInput(p, 'ghs.p', 'Frases P (Seção 2 da FDS)', 'P', 'Usadas na rotulagem.')));
        w.appendChild(h('label', { class: 'f' }, h('span', {}, 'Componentes (CAS) da Seção 3'), (() => { const el = h('input', { type: 'text', value: (p.fds.cas || []).join(', ') }); el.addEventListener('change', () => { p.fds.cas = el.value.split(/[\s,;]+/).filter((x) => /^\d{2,7}-\d{2}-\d$/.test(x)); U.salvar(p); }); return el; })()));
        const tri = E.triagem(p);
        if (tri.criticos.length) { w.appendChild(U.alert('crit', 'Gatilho de reprovação automática: ' + tri.criticos.length + ' evidência(s) CMR ou PFC', tri.criticos.map((c) => c.detalhe + ' [' + c.fonte + ']').concat(['O app apenas sinaliza. Você, como responsável técnico, decide: homologar com condicionantes (PGR, PCMSO, plano de emergência e demais controles abaixo) ou reprovar.']))); w.appendChild(cmrCard(p, api)); { const alt = O.Views.alternativasCard(p, true); if (alt) w.appendChild(alt); } }
        tri.suspeitos.forEach((c) => w.appendChild(U.alert('warn', 'Alerta', c.detalhe)));
        tri.informativos.forEach((c) => w.appendChild(U.alert('', null, c)));
        w.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => { const c = tri.criticos; p.ghs.cancerigeno = c.some((x) => x.tipo === 'cancerigeno'); p.ghs.mutagenico = c.some((x) => x.tipo === 'mutagenico'); p.ghs.teratogenico = c.some((x) => x.tipo === 'teratogenico' || x.tipo === 'reprodutivo'); p.ghs.pfc = c.some((x) => x.tipo === 'pfc'); p.ghs.nenhum = !c.length; U.salvarJa(p); api.rerender(); } }, 'Marcar conforme a análise')));
        w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'ghs.cancerigeno', 'Cancerígeno', 'Categoria 1A, 1B ou 2 (H350, H351)', (v) => { if (v) p.ghs.nenhum = false; api.rerender(); }), U.flag(p, 'ghs.teratogenico', 'Teratogênico', 'Toxicidade para o desenvolvimento (H360D, H361d)', (v) => { if (v) p.ghs.nenhum = false; api.rerender(); }), U.flag(p, 'ghs.mutagenico', 'Mutagênico', 'H340, H341', (v) => { if (v) p.ghs.nenhum = false; api.rerender(); }), U.flag(p, 'ghs.pfc', 'Contém PFCs', 'Per e polifluorados (PFAS, PFOA, PFOS, fluoropolímeros)', (v) => { if (v) p.ghs.nenhum = false; api.rerender(); }), U.flag(p, 'ghs.nenhum', 'Nenhum dos acima', 'Só vale se a Seção 2 e a Seção 3 não trouxerem os indícios acima', (v) => { if (v) { p.ghs.cancerigeno = p.ghs.teratogenico = p.ghs.mutagenico = p.ghs.pfc = false; } api.rerender(); })));
        const dv = G.derive(p.ghs.h);
        if (dv.pictos.length) w.appendChild(h('div', { class: 'pictos' }, dv.pictos.map((c) => h('span', { html: O.Pic.ghs(c, 56), title: G.PICTO[c] })), h('span', { class: 'muted' }, 'Palavra de advertência: ' + (dv.palavra || '—'))));
        w.appendChild(U.alert('', 'Critério interno', 'Cancerígenos, mutagênicos, teratogênicos e PFCs acionam o gatilho de reprovação automática: o app sinaliza e registra, mas não bloqueia. A decisão é do responsável técnico, com justificativa e controles de exposição. O motor também lê as frases H e os CAS: marcar "Nenhum" não anula uma evidência encontrada.'));
        return w;
      },
      validar: (p) => {
        const e = [];
        const any = p.ghs.cancerigeno || p.ghs.teratogenico || p.ghs.mutagenico || p.ghs.pfc || p.ghs.nenhum;
        if (!any && !E.triagem(p).criticos.length) e.push('Marque uma opção (ou "Nenhum dos acima").');
        if (!(p.ghs.h || []).length && !p.ghs.nenhum && !any) e.push('Informe as frases H da Seção 2 ou confirme "Nenhum dos acima".');
        return e;
      },
      depois(p) {
        const tri = E.triagem(p);
        tri.criticos.forEach((c) => { if (c.tipo === 'cancerigeno') p.ghs.cancerigeno = true; if (c.tipo === 'mutagenico') p.ghs.mutagenico = true; if (c.tipo === 'teratogenico' || c.tipo === 'reprodutivo') p.ghs.teratogenico = true; if (c.tipo === 'pfc') p.ghs.pfc = true; });
        if (tri.criticos.length) p.ghs.nenhum = false;
        p.ghs.confirmado = true;
        const dv = G.derive(p.ghs.h); if (!(p.ghs.pictos || []).length) p.ghs.pictos = dv.pictos; if (!p.ghs.palavra) p.ghs.palavra = dv.palavra;
      },
    },
    // ------------------------------------------------ 8
    impactos: {
      render(p, api) {
        const w = h('div');
        const sg = E.sugestoes(p);
        const ref = E.simplificadaVigente(p) ? S.produto(p.sim.refId) : null;
        if (ref) {
          const igual = ref.finalidade === p.finalidade && ref.ctx.localId === p.ctx.localId;
          w.appendChild(U.alert(igual ? 'ok' : 'warn', 'Via simplificada: ' + ref.nome + ' | ' + ref.dec.numero, igual ? 'Finalidade e local coincidem com a referência. Você pode aproveitar a avaliação por referência cruzada.' : 'Finalidade ou local diferem da referência. A avaliação precisa ser feita neste produto.'));
          if (igual) w.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => { p.ocup = JSON.parse(JSON.stringify(ref.ocup)); p.amb = JSON.parse(JSON.stringify(ref.amb)); p.sim.herda8 = true; U.salvarJa(p); api.rerender(); } }, 'Aproveitar etapas 8, 8a e 8b da referência'), p.sim.herda8 ? U.badge('ok', 'Aproveitado por referência cruzada') : null));
        }
        w.appendChild(U.q(8, 'Há riscos significativos para saúde, segurança ou meio ambiente?'));
        w.appendChild(h('p', { class: 'small' }, 'As dimensões ocupacional e ambiental são avaliadas separadamente, com decisões independentes. Um produto pode ser aprovado ocupacionalmente e ainda exigir restrições ambientais.'));
        const oc = h('div', { class: 'card' }, h('h3', {}, '8a Dimensão ocupacional ', U.disc('SST')), h('p', { class: 'q' }, 'Há riscos ocupacionais significativos (inalação, contato cutâneo, ocular, ingestão)?'),
          U.radio(p, 'ocup.risco', SIMNAO, { uid: 'o', onChange: api.rerender }));
        if (sg.risco.ocup && p.ocup.risco === false) oc.appendChild(U.alert('warn', 'Atenção', 'As frases H indicam risco por inalação, contato ou ingestão. Responder "Não" exige justificativa na decisão.'));
        if (p.ocup.risco) {
          oc.appendChild(h('div', { class: 'sug' }, h('h4', {}, 'Sugestões prontas pela hierarquia de controle'), ...['subst', 'eng', 'adm', 'epi'].map((k) => sg.ocup[k].length ? h('div', {}, h('b', {}, { subst: 'Substituição', eng: 'Engenharia', adm: 'Administrativos', epi: 'EPI' }[k]), h('ul', {}, sg.ocup[k].map((x) => h('li', {}, x)))) : null),
            h('button', { class: 'btn sm sec', onclick: () => { ['subst', 'eng', 'adm', 'epi'].forEach((k) => { if (!p.ocup[k]) p.ocup[k] = sg.ocup[k].join('\n'); }); U.salvarJa(p); api.rerender(); } }, 'Aplicar sugestões aos campos vazios')));
          oc.appendChild(U.input(p, 'ocup.subst', { rows: 2, label: '1 Substituição' })); oc.appendChild(U.input(p, 'ocup.eng', { rows: 2, label: '2 Controles de engenharia' })); oc.appendChild(U.input(p, 'ocup.adm', { rows: 2, label: '3 Controles administrativos' })); oc.appendChild(U.input(p, 'ocup.epi', { rows: 2, label: '4 EPI' }));
        }
        w.appendChild(oc);
        const am = h('div', { class: 'card' }, h('h3', {}, '8b Dimensão ambiental ', U.disc('GA')), h('p', { class: 'q' }, 'O produto apresenta perigo ao meio ambiente (toxicidade aquática, bioacumulação, persistência)?'),
          U.radio(p, 'amb.risco', SIMNAO, { uid: 'a', onChange: api.rerender }));
        if (sg.risco.amb && p.amb.risco === false) am.appendChild(U.alert('warn', 'Atenção', 'As frases H (H400 a H420) ou a condição de poluente marinho indicam perigo ambiental.'));
        if (p.amb.risco) {
          am.appendChild(h('div', { class: 'sug' }, h('h4', {}, 'Sugestões prontas'), h('ul', {}, sg.amb.contencao.concat(sg.amb.derramamento, sg.amb.residuos).map((x) => h('li', {}, x))), h('button', { class: 'btn sm sec', onclick: () => { if (!p.amb.contencao) p.amb.contencao = sg.amb.contencao.join('\n'); if (!p.amb.derramamento) p.amb.derramamento = sg.amb.derramamento.join('\n'); if (!p.amb.residuos) p.amb.residuos = sg.amb.residuos.join('\n'); U.salvarJa(p); api.rerender(); } }, 'Aplicar sugestões aos campos vazios')));
          am.appendChild(U.input(p, 'amb.contencao', { rows: 2, label: 'Contenção' })); am.appendChild(U.input(p, 'amb.residuos', { rows: 2, label: 'Destinação de resíduos' })); am.appendChild(U.input(p, 'amb.derramamento', { rows: 2, label: 'Resposta a derramamento' }));
        }
        w.appendChild(am);
        return w;
      },
      validar: (p) => {
        const e = [];
        if (p.ocup.risco === null) e.push('Responda a dimensão ocupacional (8a).');
        if (p.amb.risco === null) e.push('Responda a dimensão ambiental (8b).');
        if (p.ocup.risco && !(p.ocup.eng || p.ocup.adm || p.ocup.epi || p.ocup.subst).trim()) e.push('Detalhe as medidas de controle ocupacionais.');
        if (p.amb.risco && !(p.amb.contencao || p.amb.residuos || p.amb.derramamento).trim()) e.push('Detalhe os controles ambientais, independentemente do resultado ocupacional.');
        return e;
      },
    },
    // ------------------------------------------------ 9
    pgr: {
      render(p, api) {
        const w = h('div');
        const ref = E.simplificadaVigente(p) ? S.produto(p.sim.refId) : null;
        if (ref) {
          w.appendChild(U.alert('info', 'Via simplificada', 'O parecer de Higiene Ocupacional e a cobertura do PGR da referência só valem se o parecer existente mencionar a família química de forma aplicável.'));
          w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'sim.parecerCitaFamilia', 'O parecer da referência menciona a família química deste produto')));
          if (p.sim.parecerCitaFamilia) w.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => { p.hig = JSON.parse(JSON.stringify(ref.hig)); p.sim.herda9 = true; U.salvarJa(p); api.rerender(); } }, 'Aproveitar etapa 9 da referência'), p.sim.herda9 ? U.badge('ok', 'Aproveitado por referência cruzada') : null));
        }
        const s8 = (p.fds.secoes || {})[8] || '';
        const temLim = /tlv|acgih|nr-?15|limite de toler|twa|stel|ppm|mg\/m/i.test(s8);
        w.appendChild(U.q('9.1', 'O produto contém agentes químicos com limite de tolerância da NR-15 ou valor de referência da ACGIH (TLV)?'));
        if (p.fds.analisada) w.appendChild(U.alert(temLim ? 'warn' : '', 'Leitura da Seção 8', temLim ? 'A Seção 8 cita limites de exposição (TLV, NR-15, ppm ou mg/m³). Sugestão: responder "Sim".' : 'A Seção 8 não cita limites de exposição. Sugestão: "Não". Confirme na FDS.'));
        w.appendChild(U.radio(p, 'hig.tlv', [{ v: true, label: 'Sim', hint: 'Exigir parecer de Higiene Ocupacional antes da decisão' }, { v: false, label: 'Não', hint: 'Registrar a ausência no relatório' }], { uid: '91', onChange: api.rerender }));
        if (p.hig.tlv) { w.appendChild(U.input(p, 'hig.tlvAgentes', { label: 'Agentes e limites (ex.: acetato de etila, TLV-TWA 400 ppm)' })); w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'hig.parecerExigidoOk', 'Parecer formal de Higiene Ocupacional recebido (consultoria de SSO)', 'Sem o parecer, a decisão fica pendente.'))); }
        w.appendChild(U.q('9.2', 'O produto exige atualização do PGR ou do Inventário de Riscos, ou já está coberto por avaliações existentes?'));
        w.appendChild(U.radio(p, 'hig.pgr', [{ v: 'requer', label: 'Exige atualização do PGR', hint: 'Acionar o elaborador do PGR e aguardar antes da liberação de uso' }, { v: 'coberto', label: 'Coberto por avaliações existentes', hint: 'Anexar parecer ou evidência' }, { v: 'indefinido', label: 'Indefinido', hint: 'Encaminhar a FDS ao elaborador do PGR' }], { uid: '92' }));
        w.appendChild(U.q('9.3', 'É necessária avaliação quantitativa (dosimetria ou varredura) antes da liberação de uso?'));
        w.appendChild(U.radio(p, 'hig.dosimetria', [{ v: true, label: 'Sim', hint: 'Condicionar a liberação à conclusão da avaliação' }, { v: false, label: 'Não', hint: 'Registrar a justificativa' }], { uid: '93' }));
        w.appendChild(U.input(p, 'hig.justificativa', { rows: 2, label: 'Justificativa / observações' }));
        return w;
      },
      validar: (p) => [p.hig.tlv === null && 'Responda 9.1.', !p.hig.pgr && 'Responda 9.2.', p.hig.dosimetria === null && 'Responda 9.3.', p.hig.dosimetria === false && !p.hig.justificativa.trim() && 'Registre a justificativa de não exigir avaliação quantitativa (9.3).'].filter(Boolean),
    },
    // ------------------------------------------------ 10
    imdg: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q(10, 'Qual é a classificação IMDG do produto?'));
        if (p.fds.analisada) w.appendChild(U.alert('', 'Sugestão da FDS (Seção 14)', [p.imdg.onu && 'ONU ' + p.imdg.onu, p.imdg.classe && 'Classe ' + p.imdg.classe, p.imdg.pg && 'Grupo de embalagem ' + p.imdg.pg].filter(Boolean).join(' | ') || 'A FDS não trouxe dados de transporte legíveis.'));
        w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'imdg.naoRegulado', 'Produto não regulado para transporte', 'Seção 14 declara "não classificado como perigoso para transporte"', (v) => { if (v) { p.imdg.classe = ''; p.imdg.onu = ''; p.imdg.pg = ''; p.imdg.numeroRisco = ''; p.imdg.subrisco = ''; } api.rerender(); })));
        if (!p.imdg.naoRegulado) {
          w.appendChild(h('div', { class: 'grid g3' }, U.input(p, 'imdg.onu', { label: 'Número ONU', ph: '1993' }),
            U.select(p, 'imdg.classe', T.CLASSES.concat(T.CLASS_EXTRA).map((c) => [c[0], c[0] + ' ' + c[1]]), { label: 'Classe de risco', onChange: api.rerender }),
            U.select(p, 'imdg.pg', ['I', 'II', 'III'], { label: 'Grupo de embalagem', empty: 'Não se aplica' })));
          w.appendChild(U.input(p, 'imdg.nome', { label: 'Nome apropriado para embarque' }));
          w.appendChild(h('div', { class: 'grid g3' }, U.input(p, 'imdg.subrisco', { label: 'Risco subsidiário', ph: 'Ex.: 8' }), U.input(p, 'imdg.numeroRisco', { label: 'Número de risco (ANTT 5.998/2022)' }), U.input(p, 'imdg.ems', { label: 'EmS (IMDG)' })));
          const sug = T.riscoSugerido(p.imdg.classe, p.imdg.pg, p.imdg.pontoFulgor === '' ? null : parseFloat(p.imdg.pontoFulgor));
          if (sug && !p.imdg.numeroRisco) w.appendChild(h('div', { class: 'sug' }, 'Número de risco usual para a classe ' + p.imdg.classe + ': ', h('b', {}, sug), '. ', h('button', { class: 'btn sm sec', onclick: () => { p.imdg.numeroRisco = sug; U.salvarJa(p); api.rerender(); } }, 'Usar'), h('small', { style: 'display:block' }, 'Confirme na relação de produtos perigosos da Resolução ANTT 5.998/2022.')));
          w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'imdg.poluente', 'Poluente marinho (IMDG)', 'Atenção à operação portuária e ao derramamento')));
        }
        w.appendChild(U.input(p, 'imdg.pontoFulgor', { type: 'number', label: 'Ponto de fulgor (°C), Seção 9', hint: 'Define a aplicação da NR-20.' }));
        const n20 = E.nr20(p);
        if (n20.aplica) w.appendChild(h('div', { class: 'alert warn' }, h('b', {}, 'NR-20 aplicável: ' + n20.categoria, ' ', U.disc('PSM')), n20.texto));
        if (['1', '6.2', '7'].includes(p.imdg.classe)) w.appendChild(U.alert('crit', 'Classe fora do escopo geral', 'Explosivos (1), substâncias infectantes (6.2) e radioativos (7) têm armazenamento proibido ou restrito em área comum e exigem análise especial. Avalie a incompatibilidade com a operação.'));
        w.appendChild(h('div', { class: 'opts' }, U.flag(p, 'imdg.incompativelOperacao', 'Classificação incompatível com as operações do local', 'Marcar reprova o produto')));
        w.appendChild(U.alert('', 'Referência', 'Resolução ANTT 5.998/2022 (transporte terrestre) e Código IMDG (marítimo). Número ONU, classe e grupo vêm da Seção 14: confirme contra a relação oficial.'));
        return w;
      },
      validar: (p) => {
        const e = [];
        if (!p.imdg.naoRegulado) {
          if (!/^\d{4}$/.test(String(p.imdg.onu))) e.push('Informe o número ONU com 4 dígitos ou marque "não regulado".');
          if (!p.imdg.classe) e.push('Selecione a classe de risco.');
          if (p.imdg.classe && !['2.1', '2.2', '2.3', '7', '1', '6.2', '4.1'].includes(p.imdg.classe) && !p.imdg.pg && ['3', '8', '6.1', '4.2', '4.3', '5.1', '5.2'].includes(p.imdg.classe)) e.push('Informe o grupo de embalagem.');
        }
        return e;
      },
    },
    // ------------------------------------------------ 11
    compat: {
      render(p, api) {
        const w = h('div');
        const loc = S.local(p.ctx.localId);
        w.appendChild(U.alert('', 'Só o que está em estoque agora', 'A verificação de segregação e de quantidades considera apenas os produtos que estão armazenados ou em uso hoje neste local, mais este produto com a quantidade informada. Os produtos da lista ou homologados que não estão em estoque não entram.'));
        w.appendChild(U.q('11.1', 'Conforme as Seções 7 e 10 da FDS, o produto apresenta incompatibilidades químicas declaradas?'));
        w.appendChild(U.radio(p, 'comp.incompDeclaradas', [{ v: true, label: 'Sim', hint: 'Listar e verificar conflito com o que já está no local' }, { v: false, label: 'Não', hint: 'Registrar a ausência' }], { uid: '111', onChange: api.rerender }));
        if (p.fds.analisada) w.appendChild(U.alert('', 'Leitura da FDS', (p.comp.incompativeis || []).length ? 'Incompatibilidades identificadas: ' + p.comp.incompativeis.map(nomeG).join('; ') + '.' : 'Nenhuma incompatibilidade identificada no texto das Seções 7 e 10.'));
        if (p.comp.incompDeclaradas) { w.appendChild(h('p', { class: 'q' }, 'Incompatível com:')); w.appendChild(U.checks(p, 'comp.incompativeis', T.RG.map((r) => ({ v: r[0], label: r[1] })))); w.appendChild(U.input(p, 'comp.incompTexto', { rows: 2, label: 'Texto da FDS (opcional)' })); }
        w.appendChild(h('p', { class: 'q' }, 'Este produto é, ele mesmo, do grupo:'));
        w.appendChild(U.checks(p, 'comp.grupos', T.RG.filter((r) => r[0] !== 'ignicao').map((r) => ({ v: r[0], label: r[1] }))));
        if (p.armazenamento === 'granel') {
          if (!p.comp.localOk) { p.comp.localOk = 'sim'; U.salvar(p); }
          w.appendChild(U.alert('info', 'Armazenamento a granel em tanque', 'Fora do escopo da NBR 17160 (item d). Aplicam-se a NBR 17505 (líquidos inflamáveis e combustíveis), a NR-20 e o projeto do parque de tanques. A matriz de incompatibilidade da NBR 17160 não é aplicada.'));
          w.appendChild(U.q('11.2', 'Quais requisitos do armazenamento em tanque estão atendidos?'));
          w.appendChild(U.checks(p, 'comp.granel', [
            { v: 'dique', label: 'Bacia ou dique de contenção conforme a NBR 17505' },
            { v: 'nr20', label: 'Classificação da instalação, áreas classificadas e prontuário conforme a NR-20' },
            { v: 'aterramento', label: 'Aterramento e proteção contra descargas eletrostáticas e atmosféricas' },
            { v: 'incendio', label: 'Proteção e combate a incêndio do parque de tanques' },
            { v: 'vapores', label: 'Controle de emissões e vapores' },
            { v: 'drenagem', label: 'Drenagem, separação água e óleo e contenção de águas de combate' },
          ]));
          // exigências do produto para qualquer tanque (os tanques são multiuso: sem vínculo com tanque específico)
          p.tanque = E.tanqueDe(p);
          const c17 = E.classe17505(p);
          w.appendChild(h('div', { class: 'card' }, h('h4', {}, 'Exigências do produto para o tanque que o receber ', U.disc('PSM')),
            h('p', { class: 'small' }, 'Os tanques do terminal são multiuso e o app não vincula produto a tanque. Cada item abaixo é uma pergunta à engenharia e à operação: a frota atual atende sem modificação? Se não atende ou depende do tanque, é necessário avaliar MOC de engenharia (etapa 12.3).'),
            U.alert(c17.id ? 'info' : 'warn', 'Classe do líquido pela NBR 17505-1' + (c17.id ? ': ' + c17.id : ''), c17.texto),
            p.imdg.pontoFulgor !== '' && parseFloat(String(p.imdg.pontoFulgor).replace(',', '.')) < 22.8 ? U.input(p, 'tanque.pontoEbulicao', { label: 'Ponto de ebulição inicial (°C), para separar IA de IB', onInput: api.rerender }) : null,
            E.exigenciasTanque(p).map((it) => h('div', { style: 'padding:8px 0;border-top:1px solid #26324d' }, h('b', {}, it.rot), h('p', { class: 'small', style: 'margin:2px 0' }, it.dica),
              U.select(p, 'tanque.itens.' + it.k + '.atende', E.ATENDE, { label: 'A frota atual atende?', empty: 'Selecione', onChange: api.rerender }))),
            U.input(p, 'tanque.obs', { rows: 2, label: 'Observações (quem foi consultado, tanques de referência, condições)' })));
          // compatibilidade com os produtos do terminal e das bacias (vazamento simultâneo)
          {
            const at = E.analiseTanque(p, S.bacias(), S.produtos()); const RKx = O.RISCO; const cam = T.FONTES_CONSULTA[0]; const hoje = new Date().toISOString().slice(0, 10);
            const tomN = { incompativel: 'crit', restricao: 'warn', sem_dados: 'warn', nada: 'ok' };
            const cc = h('div', { class: 'card' }, h('h4', {}, 'Compatibilidade com os produtos do terminal e das bacias ', U.disc('PSM')),
              h('p', { class: 'small' }, 'Se mais de um tanque vazar, produtos diferentes se encontram na bacia e na drenagem. A análise usa as incompatibilidades declaradas nas FDS e a consulta externa que você registrar, nunca a matriz da NBR 17160 (armazenamento embalado). "Nenhuma incompatibilidade declarada" não prova compatibilidade.'),
              h('p', { class: 'small' }, 'Consulta externa: ', h('a', { href: cam.url, target: '_blank', rel: 'noopener noreferrer' }, cam.titulo), '. Consulte cada par, transcreva o resultado abaixo e registre a data.'));
            if (at.semBacias) cc.appendChild(h('div', {}, U.alert('warn', 'Nenhuma bacia cadastrada', 'Cadastre as bacias e os produtos que estão em cada uma para analisar a compatibilidade.'), h('a', { class: 'btn sm', href: '#/bacias' }, 'Cadastrar bacias de contenção')));
            at.desatualizadas.forEach((d) => cc.appendChild(U.alert('warn', 'Lista desatualizada', 'A lista de produtos da bacia "' + d.bacia.nome + '" não é atualizada' + (d.dias != null ? ' há ' + d.dias + ' dias' : '') + '. Confirme em Bacias de contenção.')));
            at.bacias.forEach((x) => cc.appendChild(h('div', { style: 'padding:8px 0;border-top:1px solid #26324d' }, h('div', { class: 'row' }, h('b', {}, 'Bacia ' + x.bacia.nome), U.badge(x.pares.length ? tomN[x.pior] : 'info', x.pares.length ? E.NIVEL_GRANEL[x.pior] : 'Sem outros produtos')),
              x.pares.length ? h('ul', { style: 'margin:4px 0 0 18px' }, x.pares.map((q) => h('li', { class: 'small' }, q.outro.nome + ': ' + E.NIVEL_GRANEL[q.res.nivel]))) : null)));
            if (at.terminal.length) {
              cc.appendChild(h('h4', { style: 'margin-top:10px' }, 'Consulta por produto do terminal'));
              at.terminal.forEach((v) => {
                const f = Object.assign({ resultado: '', fonte: cam.sigla, data: hoje, obs: '' }, v.res.consulta || {});
                cc.appendChild(h('details', {}, h('summary', { style: 'cursor:pointer;padding:6px 0' }, h('b', {}, v.outro.nome), ' (bacia ' + v.bacias.join(', ') + ') ', U.badge(tomN[v.res.nivel], E.NIVEL_GRANEL[v.res.nivel])),
                  v.res.decl.length ? h('ul', { style: 'margin:0 0 6px 18px' }, v.res.decl.map((x) => h('li', { class: 'small' }, x))) : h('p', { class: 'small' }, v.res.fds === 'sem_dados' ? 'As FDS não trazem dados suficientes para concluir.' : 'As FDS não declaram incompatibilidade entre os dois.'),
                  v.res.diverge ? U.alert('warn', 'Divergência', 'A consulta registrada não encontrou incompatibilidade, mas a FDS declara. O app mantém o resultado mais conservador.') : null,
                  h('div', { class: 'grid g2' }, U.select({ f }, 'f.resultado', E.RES_CONSULTA, { label: 'Resultado da consulta', empty: 'Selecione' }), U.input({ f }, 'f.fonte', { label: 'Fonte consultada' })),
                  h('div', { class: 'grid g2' }, U.input({ f }, 'f.data', { type: 'date', label: 'Data da consulta' }), U.input({ f }, 'f.obs', { rows: 2, label: 'Transcrição do resultado (reação esperada, restrições)' })),
                  h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => { if (!f.resultado) { U.toast('Selecione o resultado da consulta.'); return; } S.salvarConsulta(p.id, v.outro.id, { resultado: f.resultado, fonte: f.fonte, data: f.data, obs: f.obs }); api.rerender(); } }, 'Registrar consulta'),
                    v.res.consulta ? h('button', { class: 'btn sm ghost', onclick: () => { S.removerConsulta(p.id, v.outro.id); api.rerender(); } }, 'Remover consulta') : null)));
              });
            }
            w.appendChild(cc);
            const ce = RKx.CENARIO_TANQUE; const cenP = p.tanque.cenario;
            const badge = h('span'); const mostra = () => { const n = RKx.nivelCenario(cenP); badge.replaceChildren(n.v ? U.badge(n.tom || 'info', n.nome + ' (' + n.v + ', ' + n.det + ')') : U.badge('info', 'Não avaliado')); };
            const optS = (dim) => RKx.SEV.map((x) => [x[0], x[0] + ' ' + RKx.sevNome(x[0], dim)]);
            const sel = (campo, dim, rot) => U.select(p, 'tanque.cenario.' + campo, optS(dim), { label: rot, empty: 'Não se aplica', onChange: () => { cenP[campo] = Number(cenP[campo]) || ''; U.salvar(p); mostra(); } });
            w.appendChild(h('div', { class: 'card' }, h('div', { class: 'row' }, h('h4', {}, 'Cenário: ' + ce.titulo + ' '), U.disc('PSM'), h('span', { class: 'spacer' }), badge),
              h('p', { class: 'small', style: 'margin:4px 0' }, 'Causas: ' + ce.causas), h('p', { class: 'small', style: 'margin:4px 0' }, 'Consequências: ' + ce.consequencias),
              h('ul', { style: 'margin:4px 0 4px 18px' }, ce.medidas.map((m) => h('li', { class: 'small' }, m))),
              h('div', { class: 'grid g2' }, sel('sev', 'pessoas', 'Severidade: pessoas (com PSIF)'), sel('sevAmb', 'amb', 'Severidade: meio ambiente')),
              h('div', { class: 'grid g2' }, sel('sevPsm', 'psm', 'Severidade: processo e patrimônio (PSM)'), U.select(p, 'tanque.cenario.prob', RKx.PROB.map((x) => [x[0], x[0] + ' ' + x[1]]), { label: 'Probabilidade', empty: 'Selecione', onChange: () => { cenP.prob = Number(cenP.prob) || ''; U.salvar(p); mostra(); } })),
              U.input(p, 'tanque.cenario.obs', { rows: 2, label: 'Observações e medidas adicionais' })));
            mostra();
          }
        } else {
        const ca = E.classeArm(p), cmb = E.combustivel(p);
        w.appendChild(h('div', { class: 'card' }, h('h4', {}, 'Classe de armazenamento (NBR 17160, Anexo D) ', U.disc('PSM')),
          h('p', {}, h('b', {}, ca.id + ' | ' + O.NBR17160.nome(ca.id)), ' | critério: ' + ca.motivo + '.'),
          U.alert(cmb.incerto ? 'warn' : '', 'Combustível: ' + (cmb.valor ? 'sim' : 'não'), cmb.origem + (cmb.incerto ? '. Confirme abaixo.' : '.')),
          h('p', { class: 'small' }, 'A classe segue o primeiro perigo aplicável no fluxograma da norma. Combustível define as classes 6.1A a 6.1D, 8A, 8B e 10 a 13.'),
          U.radio(p, 'comp.combustivel', [{ v: true, label: 'Combustível' }, { v: false, label: 'Não combustível' }], { uid: 'cb', onChange: api.rerender }),
          U.select(p, 'comp.classeArm', O.NBR17160.CLASSES.map((c) => [c[0], c[0] + ' | ' + c[1]]), { label: 'Substituir a classe sugerida (opcional)', empty: 'Usar a classe sugerida', onChange: api.rerender })));
        w.appendChild(U.q('11.2', 'O local informado é compatível com o produto, considerando o que já está armazenado e a matriz de incompatibilidade da ABNT NBR 17160?'));
        if (!loc) w.appendChild(U.alert('crit', null, 'Nenhum local de armazenamento foi selecionado no contexto.'));
        else {
          const cp = E.compatibilidade(p, loc, S.produtos());
          const tone = cp.status === 'conflito' ? 'crit' : cp.status === 'com_medidas' ? 'warn' : 'ok';
          const box = h('div', { class: 'alert ' + tone }, h('b', {}, 'Local: ' + loc.nome + ' (' + loc.tipo + ') | ' + cp.itens + ' item(ns) armazenado(s) | distância livre ' + (loc.espacoM || 0) + ' m ', U.disc('PSM')),
            cp.itens === 0 ? 'Local sem itens cadastrados: não há conflito a verificar. Cadastre os itens existentes em "Locais" para uma verificação real.' : cp.mensagens.join(' ') || 'Sem conflito pelas regras da matriz e dos grupos de reatividade.');
          if (cp.pares.length) box.appendChild(h('div', { class: 'scroll' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Item no local', 'Classes', 'Resultado', 'Regra'].map((x) => h('th', {}, x)))), h('tbody', {}, cp.pares.map((x) => h('tr', {}, h('td', {}, x.com), h('td', {}, x.par.join(' x ')), h('td', {}, x.codigo === 'R' ? 'Proibido' : x.codigo === 'G' ? 'Permitido' : x.codigo ? 'Restrição ' + x.codigo : '—'), h('td', {}, x.texto + (x.aprox ? ' (classe do item aproximada: confirme)' : ''))))))));
          if (cp.grupos.length) box.appendChild(h('ul', {}, cp.grupos.map((g) => h('li', {}, g.com + ': ' + g.a + ' x ' + g.b + '. ' + g.efeito))));
          w.appendChild(box);
          w.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => { p.comp.localOk = cp.status === 'conflito' ? 'conflito' : 'sim'; U.salvarJa(p); api.rerender(); } }, 'Usar resultado da análise')));
          p.comp._motor = cp.status;
        }
        w.appendChild(U.radio(p, 'comp.localOk', [{ v: 'sim', label: 'Sim, compatível', hint: 'Registrar local aprovado e condições da FDS' }, { v: 'conflito', label: 'Não, há conflito de segregação', hint: 'Definir local alternativo ou medidas' }, { v: 'insuficiente', label: 'Informação insuficiente na FDS', hint: 'Solicitar complementação' }], { uid: '112', onChange: api.rerender }));
        if (p.comp.localOk === 'sim' && p.comp._motor === 'conflito') { w.appendChild(U.alert('crit', 'Divergência do motor', 'O motor encontrou conflito neste local e você marcou "compatível". Justifique abaixo.')); w.appendChild(U.input(p, 'comp.observacoes', { rows: 2, label: 'Justificativa da divergência (obrigatória)' })); }
        if (p.comp.localOk === 'conflito') {
          w.appendChild(U.radio(p, 'comp.solucao', [{ v: 'alternativo', label: 'Local alternativo ou segregação física', hint: 'Bacias separadas, armários distintos, distanciamento mínimo' }, { v: 'condicionar', label: 'Condicionar a homologação', hint: 'Liberar após a medida de segregação' }, { v: 'reprovar', label: 'Sem solução viável', hint: 'Reprovar' }], { uid: '112b' }));
          w.appendChild(U.input(p, 'comp.observacoes', { rows: 2, label: 'Medida de segregação ou local alternativo' }));
        }
        if (p.comp.localOk === 'insuficiente') w.appendChild(pendenciaBox(p, api, 'compat', ['Informação insuficiente nas Seções 7 e 10 para avaliar armazenamento e incompatibilidades.']));
        }
        w.appendChild(U.q('11.3', 'O armazenamento exige controles adicionais específicos?'));
        const sg = E.sugestoes(p);
        if (sg.controlesArm.length) w.appendChild(h('div', { class: 'sug' }, h('b', {}, 'Sugeridos pela FDS e pela classe: '), sg.controlesArm.map((k) => (T.CONTROLES_ARM.find((c) => c[0] === k) || [0, k])[1]).join('; '), ' ', h('button', { class: 'btn sm sec', onclick: () => { p.comp.controles = sg.controlesArm.slice(); U.salvarJa(p); api.rerender(); } }, 'Aplicar')));
        w.appendChild(U.checks(p, 'comp.controles', T.CONTROLES_ARM.map((c) => ({ v: c[0], label: c[1] })), { exclusive: 'nenhum' }));
        const lims = O.NBR17160.LIMITES.filter((l) => (p.ghs.h || []).some((c) => l.re.test(c)));
        if (lims.length) {
          const tab = h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Perigo', 'Limite fora de armazém', 'Acima do limite'].map((x) => h('th', {}, x)))), h('tbody', {}, lims.map((l) => h('tr', {}, h('td', {}, l.rotulo), h('td', {}, l.limite), h('td', {}, l.acima)))));
          w.appendChild(h('div', { class: 'sug' }, h('h4', {}, 'Quantidades-limite da NBR 17160 (Tabela 1)'), h('p', { class: 'small' }, 'Quantidade agregada permitida fora de armazéns e seções da norma que passam a valer acima do limite.'), tab, h('p', { class: 'small' }, 'Também vale: ' + O.NBR17160.LIMITE_GERAL.rotulo + ', ' + O.NBR17160.LIMITE_GERAL.limite + '.')));
        }
        // estoque: só insumos. A carga do terminal (granel ou embalada) tem controle em outro sistema e fica fora do app.
        if (E.controlaEstoque(p)) {
          p.unidade = p.unidade === 'L' ? 'L' : 'kg';
          if (p.comp.qtd == null && p.comp.qtdKg !== '' && p.comp.qtdKg != null) p.comp.qtd = p.comp.qtdKg; // registro antigo, em kg
          w.appendChild(U.q('', 'Este produto já está no terminal agora?'));
          w.appendChild(U.radio(p, 'estoqueAgora', [{ v: true, label: 'Sim, já está no terminal', hint: 'Informe abaixo a quantidade que está lá. Ao homologar, o app registra a entrada no estoque do local e passa a considerá-lo nos cálculos.' }, { v: false, label: 'Não, ainda não', hint: 'Informe a quantidade prevista. O produto só entra nos cálculos do local quando você registrar a entrada (página do produto).' }], { onChange: api.rerender }));
          const boxQ = h('div'); const eq = h('p', { class: 'small', style: 'margin:2px 0 8px' });
          const drawQ = () => { boxQ.innerHTML = ''; if (loc && p.comp.qtdKg !== '' && p.comp.qtdKg != null) boxQ.appendChild(O.Views.gatilhos(E.gatilhosLocal(loc, S.produtos(), p), 'Quantidades-limite em ' + loc.nome)); };
          const sincQtd = () => { const kg = E.paraKg(p, p.comp.qtd); p.comp.qtdKg = kg == null ? '' : Math.round(kg * 100) / 100; U.salvar(p); };
          const drawEq = () => {
            const kg = E.paraKg(p, p.comp.qtd); const l = E.paraLitros(p, p.comp.qtd);
            eq.textContent = p.comp.qtd === '' || p.comp.qtd == null ? '' : E.unidadeDe(p) === 'kg' ? (l == null ? 'Sem densidade, o volume não é calculado.' : 'Equivale a ' + (Math.round(l * 100) / 100).toLocaleString('pt-BR') + ' L.') : (kg == null ? 'Informe a densidade para converter em massa (necessária aos limites da NBR 17160).' : 'Equivale a ' + (Math.round(kg * 100) / 100).toLocaleString('pt-BR') + ' kg.');
          };
          const dFds = densidadeFds(p);
          w.appendChild(h('div', { class: 'grid g3' },
            U.select(p, 'unidade', [['kg', 'Quilograma (kg)'], ['L', 'Litro (L)']], { label: 'Unidade de controle do estoque', empty: false, onChange: () => { sincQtd(); api.rerender(); } }),
            U.input(p, 'densidade', { type: 'number', label: 'Densidade (kg/L)' + (p.unidade === 'L' ? ': obrigatória' : ': opcional'), hint: dFds ? 'A FDS indica ' + String(dFds).replace('.', ',') + ' (confira na Seção 9). Converte kg em L e L em kg.' : 'Seção 9 da FDS. Converte kg em L e L em kg.', onInput: () => { sincQtd(); drawEq(); drawQ(); } }),
            U.input(p, 'comp.qtd', { type: 'number', label: (p.estoqueAgora === true ? 'Quantidade que está no terminal' : 'Quantidade a armazenar no local') + ' (' + E.unidadeDe(p) + ')', hint: 'Com ela, o app soma o que já está no local e aponta as seções da NBR 17160 que passam a valer (a norma conta massa líquida; inflamáveis, o volume nominal da embalagem, 6.2.8).', onInput: () => { sincQtd(); drawEq(); drawQ(); } })));
          if (dFds && !E.densidadeDe(p)) w.appendChild(h('div', { class: 'row', style: 'margin-bottom:6px' }, h('button', { class: 'btn sm ghost', onclick: () => { p.densidade = dFds; sincQtd(); U.salvarJa(p); api.rerender(); } }, 'Usar a densidade da FDS (' + String(dFds).replace('.', ',') + ' kg/L)')));
          drawEq(); w.appendChild(eq);
          drawQ(); w.appendChild(boxQ);
        } else w.appendChild(h('p', { class: 'small' }, 'Carga do terminal: o controle de estoque deste produto é feito em outro sistema, fora do app. Ele não entra no estoque nem nos cálculos de quantidade de um local.'));
        const boxC = h('div'); const drawC = () => { boxC.innerHTML = ''; if (loc) boxC.appendChild(O.Views.contencao(loc, p)); };
        if (loc) {
          const hl = { l: loc };
          w.appendChild(h('h4', {}, 'Dados do local para a contenção da água de extinção (Anexo F)'));
          w.appendChild(h('p', { class: 'small' }, 'Estes dados ficam no cadastro de ' + loc.nome + ' e valem para todos os produtos do local (também em Locais de armazenamento).'));
          w.appendChild(h('div', { class: 'grid g2' }, U.input(hl, 'l.areaM2', { type: 'number', label: 'Área do setor de armazenamento (m²)', onInput: () => { S.salvarLocal(loc); drawC(); } }),
            U.select(hl, 'l.catK', O.NBR17160.CATK, { label: 'Categoria de segurança contra incêndio (F.2.1)', empty: 'Não informada (usa K1/K2)', onChange: () => { S.salvarLocal(loc); drawC(); } })));
          w.appendChild(U.input(hl, 'l.volMaterialM3', { type: 'number', label: 'Volume de material que pode vazar (m³), opcional', onInput: () => { S.salvarLocal(loc); drawC(); } }));
        } else w.appendChild(U.alert('', 'Local não selecionado', 'Escolha o local de armazenamento na etapa "Onde será usado e armazenado" para informar a área do setor.'));
        w.appendChild(h('h4', {}, 'Dados para a classe de perigo à água (Anexo F)'));
        w.appendChild(h('details', { class: 'sug' }, h('summary', { style: 'cursor:pointer;font-weight:600' }, 'Como responder estes campos'),
          h('ul', { style: 'margin:6px 0 0 18px' },
            h('li', { class: 'small' }, h('b', {}, 'Toxicidade aguda oral e dérmica: '), 'abra a Seção 11 da FDS. Se houver valores (DL50 ou ATE) para ingestão e para pele, deixe desmarcado. Marque só se a FDS disser "não disponível" ou não trouxer esses dados.'),
            h('li', { class: 'small' }, h('b', {}, 'Informações ecológicas: '), 'abra a Seção 12. Se houver dados de toxicidade ao ambiente (CL50, CE50, peixe, daphnia, algas), deixe desmarcado. Marque só se a seção estiver vazia ou "não disponível".'),
            h('li', { class: 'small' }, h('b', {}, 'Ensaio ecotoxicológico: '), 'só serve para produto sem frase H ambiental (H400 a H412). Se o produto tem H410, por exemplo, deixe "Sem ensaio informado".'),
            h('li', { class: 'small' }, h('b', {}, 'Facilmente biodegradável e sem bioacumulação: '), 'marque só se a Seção 12 afirmar as duas coisas para o produto (degradação rápida e potencial de bioacumulação baixo ou BCF baixo). Na dúvida, deixe desmarcado.'),
            h('li', { class: 'small' }, h('b', {}, 'Na dúvida, o mais seguro é '), h('b', {}, 'marcar "não traz dados"'), ' (soma pontos de precaução e estima mais água de extinção) e ', h('b', {}, 'não marcar'), ' a biodegradabilidade (que reduz pontos). Os pontos viram a classe de perigo à água (CPA) e o volume de água a reter.'))));
        w.appendChild(h('div', { class: 'opts' },
          U.flag(p, 'cpa.semToxAguda', 'A FDS não traz dados de toxicidade aguda oral e dérmica', 'Soma 4 pontos de precaução (F.2.3.1).', drawC),
          U.flag(p, 'cpa.semAmbiental', 'A FDS não traz informações ecológicas (Seção 12)', 'Soma 8 pontos de precaução (F.2.3.2).', drawC),
          U.select(p, 'cpa.ensaio', O.NBR17160.F2_ENSAIO.map((x) => [x[0], x[1]]), { label: 'Sem frase H ambiental, mas com ensaio ecotoxicológico (peixe CL50 96 h, pulga d\'água CE50 48 h ou algas CEr50 72 h)', empty: 'Sem ensaio informado', onChange: drawC }),
          U.flag(p, 'cpa.biodegradavel', 'Facilmente biodegradável e sem potencial de bioacumulação (comprovado)', 'Reduz 2 pontos da precaução ambiental.', drawC)));
        drawC(); w.appendChild(boxC);
        w.appendChild(h('div', { class: 'grid g2' }, U.input(p, 'comp.limite', { label: 'Quantidade máxima armazenada', ph: 'Ex.: 200 L', hint: 'Decisão sua: o máximo deste produto que o local pode ter ao mesmo tempo (considere o limite da NBR 17160 do local, o espaço e a bacia). Vira ação no plano para fixar e controlar o estoque. Pode ficar em branco.' }), U.input(p, 'comp.tempMax', { label: 'Temperatura máxima de armazenamento (Seção 7)', ph: 'Ex.: 35 °C', hint: 'Só se a Seção 7 da FDS indicar uma temperatura máxima (por exemplo, "armazenar abaixo de 40 °C"). Se a FDS diz apenas "local fresco", deixe em branco.' })));
        w.appendChild(U.alert('', 'Base', 'ABNT NBR 17160:2024: classe de armazenamento (Anexo D) e matriz de incompatibilidade (Figura 1), mais os grupos de reatividade da Seção 10 da FDS. A norma lembra que a classificação não é a única base: avalie combustão, gases, corrosivos e instáveis formados.'));
        return w;
      },
      validar: (p) => {
        const e = [];
        if (p.comp.incompDeclaradas === null) e.push('Responda 11.1.');
        if (p.comp.incompDeclaradas && !(p.comp.incompativeis || []).length && !p.comp.incompTexto.trim()) e.push('Liste as incompatibilidades declaradas.');
        if (!p.comp.localOk) e.push('Responda 11.2.');
        if (p.armazenamento === 'granel' && E.exigenciasTanque(p).some((x) => !x.atende)) e.push('Responda todas as exigências do produto para o tanque (11.2).');
        if (p.comp.localOk === 'conflito' && !p.comp.solucao) e.push('Defina a solução para o conflito de segregação.');
        if (p.comp.localOk === 'sim' && p.comp._motor === 'conflito' && !p.comp.observacoes.trim()) e.push('Justifique a divergência em relação ao motor de segregação.');
        if (p.comp.localOk === 'insuficiente') e.push('Informação insuficiente: registre a pendência e solicite complemento ao fornecedor.');
        if (!(p.comp.controles || []).length) e.push('Responda 11.3 (marque "Nenhum controle adicional" se for o caso).');
        if (E.controlaEstoque(p)) {
          if (p.estoqueAgora !== true && p.estoqueAgora !== false) e.push('Responda se o produto já está no terminal.');
          if (!(Number(p.comp.qtd) > 0)) e.push('Informe a quantidade (' + E.unidadeDe(p) + ') que está ou será armazenada no local.');
          if (E.unidadeDe(p) === 'L' && !E.densidadeDe(p)) e.push('Informe a densidade (kg/L): ela converte o volume em massa para os limites da NBR 17160.');
          if (!p.ctx.localId) e.push('Escolha o local de armazenamento (etapa "Onde será usado e armazenado").');
          const sal = E.saldoEstoque(p);
          if (sal.qtd > 0 && sal.localId && p.ctx.localId && sal.localId !== p.ctx.localId) e.push('O produto já tem estoque em "' + ((S.local(sal.localId) || {}).nome || 'outro local') + '". Cada produto fica em um único local: dê saída total lá antes de mudar o local, ou mantenha o local.');
        }
        return e;
      },
    },
    // ------------------------------------------------ 12
    pareceres: {
      render(p, api) {
        const w = h('div');
        w.appendChild(U.q('12.1', 'Há parecer de Higiene Ocupacional ou do elaborador do PGR arquivado para este produto (e-mail, laudo ou relatório)?'));
        w.appendChild(U.radio(p, 'par.tem', [{ v: true, label: 'Sim', hint: 'Anexar ao relatório e ao registro (rastreabilidade)' }, { v: false, label: 'Não', hint: 'Avaliar se é exigível pela etapa 9' }], { uid: '121', onChange: api.rerender }));
        if (p.par.tem) w.appendChild(U.input(p, 'par.descricao', { rows: 2, label: 'Identificação do parecer (data, autor, referência)' }));
        if (p.par.tem === false && p.hig.tlv) w.appendChild(U.alert('crit', 'Parecer exigível', 'A etapa 9.1 exige parecer de Higiene Ocupacional. Solicite antes de concluir.'));
        w.appendChild(U.q('12.2', 'Indicador de saída obrigatório: situação do PGR'));
        if (!p.par.pgrIndicador) p.par.pgrIndicador = p.hig.pgr === 'requer' ? 'requer' : (p.hig.pgr === 'coberto' ? 'nao_requer' : '');
        w.appendChild(U.radio(p, 'par.pgrIndicador', [{ v: 'requer', label: 'PGR: requer atualização', hint: 'Informar prazo e responsável' }, { v: 'nao_requer', label: 'PGR: não requer atualização', hint: 'Com parecer anexo, ou com justificativa do responsável técnico se não houver parecer' }], { uid: '122', onChange: api.rerender }));
        if (p.par.pgrIndicador === 'nao_requer' && !p.par.tem) w.appendChild(h('div', {}, U.alert('warn', 'Sem parecer arquivado', 'O PGR será dado como não alterado sem parecer de Higiene Ocupacional ou do elaborador do PGR. Registre a justificativa: ela entra no relatório e a decisão é do responsável técnico.'), U.input(p, 'par.pgrJustificativa', { rows: 3, label: 'Justificativa de que o PGR não muda (por exemplo, perigos já cobertos por outro produto do mesmo grupo)' })));
        if (p.par.pgrIndicador === 'requer') w.appendChild(h('div', { class: 'grid g2' }, U.input(p, 'par.pgrPrazo', { type: 'date', label: 'Prazo' }), U.input(p, 'par.pgrResponsavel', { label: 'Responsável' })));
        // 12.3 gestão de mudança: o app só levanta se é necessário e registra se foi feito
        p.mudanca = E.mudancaDe(p);
        w.appendChild(U.q('12.3', 'Gestão de mudança (MOC): este produto troca outro ou exige alguma mudança no terminal?'));
        w.appendChild(h('p', { class: 'small' }, 'O app não faz o MOC: levanta se é necessário e registra se foi feito. O MOC em si é conduzido no seu sistema de gestão de mudança. Produto trocado por outro é mudança, mesmo que seja do mesmo tipo.'));
        const outros = S.produtos().filter((x) => x.id !== p.id && ['homologado', 'condicionado'].includes(x.status));
        w.appendChild(U.select(p, 'mudanca.substituiId', outros.map((x) => [x.id, x.nome]), { label: 'Este produto substitui qual produto já homologado?', empty: 'Nenhum (produto novo, sem troca)', onChange: api.rerender }));
        if (p.mudanca.substituiId) w.appendChild(U.input(p, 'mudanca.motivo', { rows: 2, label: 'Motivo da troca (fornecedor, reformulação, custo, restrição regulatória, gatilho CMR ou PFC etc.)' }));
        const sg = E.mudancaSugestao(p, S.produtos());
        if (sg.sugere) w.appendChild(U.alert('warn', 'O app sugere avaliar MOC', sg.motivos.join(' ')));
        if (sg.divergencias.length) w.appendChild(h('div', { class: 'card' }, h('h4', {}, 'Diferenças em relação ao produto substituído'), h('ul', { style: 'margin:0 0 0 18px' }, sg.divergencias.map((x) => h('li', { class: 'small' }, x.texto)))));
        w.appendChild(U.radio(p, 'mudanca.exige', [{ v: true, label: 'Sim, exige MOC', hint: 'Registrar a situação e a referência do MOC no seu sistema' }, { v: false, label: 'Não exige MOC', hint: 'Registrar a justificativa' }], { uid: '123', onChange: api.rerender }));
        if (p.mudanca.exige === true) {
          w.appendChild(h('div', { class: 'grid g2' }, U.select(p, 'mudanca.situacao', E.MOC_SIT, { label: 'Situação do MOC', empty: 'Selecione', onChange: api.rerender }), U.input(p, 'mudanca.ref', { label: 'Número ou referência do MOC (sistema externo)' })));
          w.appendChild(h('div', { class: 'grid g2' }, U.input(p, 'mudanca.resp', { label: 'Responsável' }), U.input(p, 'mudanca.data', { type: 'date', label: 'Data de conclusão (se concluído)' })));
          if (p.mudanca.situacao === 'dispensado') w.appendChild(U.input(p, 'mudanca.just', { rows: 2, label: 'Justificativa da dispensa' }));
          else if (p.mudanca.situacao && p.mudanca.situacao !== 'concluido') w.appendChild(U.alert('info', 'MOC pendente', 'O produto sairá como condicionado enquanto o MOC não for concluído. Nada é bloqueado: a decisão é do responsável técnico.'));
        } else if (p.mudanca.exige === false) w.appendChild(U.input(p, 'mudanca.just', { rows: 2, label: 'Justificativa de que não há mudança a gerenciar' }));
        // fichas para as consultorias do PGR e do PCMSO
        { const cc = O.Views.consultoriasCard(p); if (cc) w.appendChild(cc); }
        return w;
      },
      validar: (p) => [p.par.tem === null && 'Responda 12.1.', !p.par.pgrIndicador && 'Registre o indicador do PGR (12.2).', p.par.pgrIndicador === 'requer' && (!p.par.pgrPrazo || !p.par.pgrResponsavel) && 'Informe prazo e responsável pela atualização do PGR.', p.par.pgrIndicador === 'nao_requer' && !p.par.tem && !String(p.par.pgrJustificativa || '').trim() && 'Sem parecer arquivado: registre a justificativa de que o PGR não muda (12.2).', E.mudancaDe(p).exige == null && E.mudancaSugestao(p, S.produtos()).sugere && 'Responda 12.3 (gestão de mudança).', E.mudancaDe(p).exige === true && !E.mudancaDe(p).situacao && 'Informe a situação do MOC (12.3).'].filter(Boolean),
    },
    // ------------------------------------------------ 13
    decisao: {
      render(p, api) {
        const w = h('div');
        reavaliarRejeicao(p);
        const av = E.avaliar(p, S.produtos());
        w.appendChild(U.q(13, 'O produto será homologado?'));
        const st = D.STATUS[av.sugestao] || D.STATUS.em_analise;
        w.appendChild(U.alert(st[1], 'Resultado da análise: ' + st[0], av.reprovacoes.concat(av.pendencias, av.condicionantes).length ? av.reprovacoes.concat(av.pendencias, av.condicionantes) : 'Nenhum impedimento registrado.'));
        av.alertas.forEach((a) => w.appendChild(U.alert('warn', 'Alerta', a)));
        // atalhos para as etapas onde cada ponto se resolve
        { const alvos = []; av.reprovacoes.concat(av.pendencias, av.condicionantes, av.alertas).forEach((t) => { const sid = etapaDoTexto(p, t); if (sid && !alvos.includes(sid)) alvos.push(sid); });
          if (alvos.length) w.appendChild(h('div', { class: 'row', style: 'margin:6px 0 10px' }, h('span', { class: 'small' }, 'Resolver na etapa:'), alvos.map((sid) => h('button', { class: 'btn sm ghost', onclick: () => api.ir(sid) }, TITLES[sid][0])))); }
        if (p.sim.encerrada) w.appendChild(U.alert('warn', 'Via simplificada encerrada', p.sim.divergencia));
        const autoIds = visiveis(p).filter((x) => p.autoConf[x] && p.confirmadas[x]);
        if (autoIds.length) w.appendChild(h('div', { class: 'card' }, h('h3', {}, 'Revise o que a análise da FDS preencheu'), h('p', { class: 'small' }, 'A decisão confirma estas respostas. Abra qualquer etapa para corrigir.'),
          h('table', { class: 't' }, h('tbody', {}, autoIds.map((x) => h('tr', {}, h('td', {}, TITLES[x][0].replace(/^\d+ /, '')), h('td', {}, O.Auto.resumo(p, x)), h('td', {}, h('button', { class: 'btn sm ghost', onclick: () => api.ir(x) }, 'Revisar'))))))));
        const opts = [{ v: 'sim', label: av.sugestao === 'condicionado' ? 'Sim, com condicionantes' : 'Sim, homologar', hint: 'Gera relatório, cadastro e QR Code' }, { v: 'nao', label: 'Não homologar', hint: 'Informar justificativa técnica ou legal' }, { v: 'pendente', label: 'Manter pendente', hint: 'Aguardar fornecedor ou parecer' }];
        w.appendChild(U.radio(p, 'dec.valor', opts, { onChange: api.rerender }));
        if (E.controlaEstoque(p)) w.appendChild(h('p', { class: 'small' }, p.estoqueAgora === true ? 'Estoque: ao homologar, o app registra a entrada de ' + String(p.comp.qtd === '' || p.comp.qtd == null ? '(quantidade não informada)' : p.comp.qtd) + ' ' + E.unidadeDe(p) + ' em ' + ((S.local(p.ctx.localId) || {}).nome || 'local não definido') + ' e passa a considerá-lo nos cálculos do local.' : 'Estoque: o produto não entra nos cálculos do local até você registrar a entrada (página do produto).'));
        { const alt = O.Views.alternativasCard(p, false); if (alt) w.appendChild(alt); }
        if (p.dec.valor === 'sim' && (av.reprovacoes.length || av.pendencias.length || (av.gatilhos || []).length)) w.appendChild(U.alert('warn', 'Decisão do responsável técnico', 'O app sinaliza ' + (av.gatilhos || []).concat(av.reprovacoes, av.pendencias).length + ' ponto(s) que normalmente impediriam a homologação, mas não bloqueia. Registre abaixo a justificativa técnica e as condições. Os pontos em aberto viram condicionantes e ações do plano.'));
        if (p.dec.valor === 'nao' && !p.dec.justificativa) { p.dec.justificativa = av.reprovacoes.join(' '); }
        w.appendChild(U.input(p, 'dec.justificativa', { rows: 3, label: p.dec.valor === 'sim' ? ((av.reprovacoes.length || av.pendencias.length || (av.gatilhos || []).length) ? 'Justificativa técnica para homologar apesar dos gatilhos e pendências' : 'Observações da decisão') : 'Justificativa técnica ou legal' }));
        if (p.dec.valor === 'sim') w.appendChild(U.input(p, 'dec.sharepoint', { label: 'Link do cadastro no SharePoint (opcional)', hint: 'O QR Code aponta para este link. Sem link, aponta para o registro neste aplicativo.' }));
        return w;
      },
      validar: (p) => {
        const e = []; const av = E.avaliar(p, S.produtos());
        if (!p.dec.valor) e.push('Escolha a decisão.');
        if (p.dec.valor === 'sim' && (av.reprovacoes.length || av.pendencias.length || (av.gatilhos || []).length) && !String(p.dec.justificativa || '').trim()) e.push('Registre a justificativa técnica para homologar com os gatilhos e pendências sinalizados.');
        if (p.dec.valor === 'nao' && !p.dec.justificativa.trim()) e.push('Informe a justificativa técnica ou legal.');
        return e;
      },
      depois(p) {
        const av = E.avaliar(p, S.produtos());
        if (p.dec.valor === 'nao') p.status = 'reprovado';
        else if (p.dec.valor === 'pendente') p.status = 'pendente';
        else {
          const abertos = (av.gatilhos || []).concat(av.reprovacoes, av.pendencias);
          p.dec.sobrepoe = abertos;
          p.status = (av.sugestao === 'condicionado' || av.pendencias.length || av.reprovacoes.length || (av.gatilhos || []).length) ? 'condicionado' : 'homologado';
        }
        // estoque informado na etapa 11: o app adota a quantidade que está no terminal
        if (['homologado', 'condicionado'].includes(p.status) && p.estoqueAgora === true && E.controlaEstoque(p) && p.ctx.localId && Number(p.comp.qtd) > 0) {
          const sal = E.saldoEstoque(p);
          try {
            if (!(sal.qtd > 0)) E.registrarEntrada(p, { localId: p.ctx.localId, qtd: p.comp.qtd, resp: D.signer(p).nome, obs: 'Registrado na homologação' });
            else if (Number(sal.qtd) !== Number(p.comp.qtd)) E.registrarAjuste(p, { qtd: p.comp.qtd, resp: D.signer(p).nome, obs: 'Ajustado na homologação' });
          } catch (err) { U.toast(err.message); }
        }
        p.dec.data = new Date().toISOString();
        if (['homologado', 'condicionado'].includes(p.status) && !p.dec.numero) p.dec.numero = S.proximoNumero();
      },
    },
    // ------------------------------------------------ 14
    plano: {
      render(p) {
        const w = h('div');
        w.appendChild(O.Views.acoesCard(p));
        w.appendChild(U.alert('ok', 'O plano de ação será gerado', 'Ele lista as ações para colocar o produto em uso: controles, armazenamento, rotulagem, treinamento, PGR e revisão da FDS, com origem, responsável e prazo.'));
        w.appendChild(U.q(14, 'Deseja gerar também o checklist de treinamento para manuseio, armazenamento e descarte?'));
        w.appendChild(U.radio(p, 'trein.gerar', SIMNAO));
        w.appendChild(U.alert('', null, 'O checklist usa os controles de manuseio (8a), de armazenamento (11.3), de descarte (8b) e de emergência (Seções 4 a 6 da FDS).'));
        return w;
      },
      validar: (p) => [p.trein.gerar === null && 'Responda se deseja gerar o checklist.'].filter(Boolean),
    },
    // ------------------------------------------------ 15
    saida: {
      render(p, api) { return O.Views.saida(p, api); },
      validar: () => [],
    },
  };

  function pendenciaBox(p, api, etapa, motivos) {
    const txt = D.solicitacaoFornecedor(p, motivos);
    return h('div', { class: 'alert warn' }, h('b', {}, 'Pendência com o fornecedor'), h('div', { class: 'pre', style: 'margin:8px 0' }, txt),
      h('div', { class: 'row' }, h('button', { class: 'btn sm ghost', onclick: () => U.copiar(txt) }, 'Copiar solicitação'),
        h('button', { class: 'btn sm', onclick: () => { p.status = 'pendente'; p.pendencia = { etapa, motivos, em: new Date().toISOString() }; U.salvarJa(p); U.toast('Pendência registrada. A análise pode ser retomada depois.'); location.hash = '#/produto/' + p.id; } }, 'Registrar pendência e pausar')));
  }

  // ---------------------------------------------------------- tela do assistente
  // confirma uma etapa e calcula a próxima; auto = confirmação feita pela análise automática
  function confirmar(p, cur, auto) {
    const def = STEPS[cur];
    def.depois && def.depois(p);
    p.confirmadas[cur] = new Date().toISOString();
    if (auto) p.autoConf[cur] = true; else delete p.autoConf[cur];
    reavaliarRejeicao(p);
    let aviso = null;
    if (['ghs', 'imdg', 'compat'].includes(cur)) aviso = checarSimplificada(p);
    const v2 = visiveis(p);
    const prox = v2[v2.indexOf(cur) + 1] || 'saida';
    p.etapa = (cur === 'decisao' && !v2.includes('plano')) ? 'saida' : prox;
    const rej = false;
    if (rej) p.etapa = 'decisao';
    return { aviso, rej };
  }

  // avança sozinho pelas etapas que a FDS responde por completo; para na primeira que exige o analista
  function autoAvancar(p) {
    const avisos = [];
    let guard = 0;
    while (p.modoAuto && p.fds.analisada && guard++ < 20) {
      let cur = p.etapa;
      if (!visiveis(p).includes(cur)) { const v = visiveis(p); const nx = ORDER.slice(ORDER.indexOf(cur)).find((x) => v.includes(x) && !p.confirmadas[x]); if (!nx) break; p.etapa = cur = nx; }
      if (p.confirmadas[cur]) break;
      const pre = O.Auto.PREP[cur]; if (pre) pre(p);
      const okf = O.Auto.OK[cur];
      if (!okf || !okf(p) || STEPS[cur].validar(p).length) break;
      const r = confirmar(p, cur, true);
      if (r.aviso) avisos.push({ tipo: 'sim', aviso: r.aviso });
      if (r.rej) { avisos.push({ tipo: 'rej' }); break; }
    }
    return avisos;
  }

  function mostrarAvisos(avisos) {
    let seq = Promise.resolve();
    avisos.forEach((a) => {
      if (a.tipo === 'sim') seq = seq.then(() => U.modal('Via simplificada encerrada', h('div', {}, h('p', {}, 'Foi identificada divergência relevante em relação ao produto de referência. A análise completa passa a ser obrigatória.'), h('ul', {}, a.aviso.map((x) => h('li', {}, x)))), [['Entendi', true, '']]));
      else seq = seq.then(() => U.modal('Gatilho de reprovação automática', h('p', {}, 'O produto aciona um critério de reprovação. O app não bloqueia nem dispensa etapas: complete a análise e decida como responsável técnico.'), [['Seguir para a decisão', true, '']]));
    });
    return seq;
  }

  function render(root, id) {
    const p = S.produto(id);
    if (!p) { root.appendChild(h('div', { class: 'empty' }, 'Produto não encontrado.')); return; }
    if (p.status === 'pendente' && p.pendencia) { p.status = 'em_analise'; }
    p.autoConf = p.autoConf || {}; p.auto = p.auto || {};
    if (p.modoAuto === undefined) p.modoAuto = true;
    const draw = () => {
      root.innerHTML = '';
      reavaliarRejeicao(p);
      let vis = visiveis(p);
      if (!vis.includes(p.etapa)) p.etapa = vis.find((x) => !p.confirmadas[x]) || vis[vis.length - 1];
      // etapas que a FDS responde são confirmadas aqui, antes de desenhar
      const avisos = autoAvancar(p);
      if (avisos.length) U.salvarJa(p);
      // sugestões de preenchimento nas etapas que ainda exigem o analista
      if (p.modoAuto && p.fds.analisada && !p.confirmadas[p.etapa] && O.Auto.PREP[p.etapa]) { O.Auto.PREP[p.etapa](p); U.salvar(p); }
      vis = visiveis(p);
      const cur = p.etapa;
      const done = vis.filter((x) => p.confirmadas[x]).length;
      const numero = (sid) => { const m = TITLES[sid][0].match(/^(\d+) /); return m ? m[1] : '•'; };
      const side = h('nav', { class: 'steps', 'aria-label': 'Etapas' }, h('div', { class: 'bar', title: done + ' de ' + vis.length }, h('div', { style: 'width:' + Math.round(done / vis.length * 100) + '%' })),
        ORDER.map((sid) => {
          const v = vis.includes(sid);
          const cls = !v ? 'skip' : sid === cur ? 'cur' : p.confirmadas[sid] ? 'done' : '';
          return h('button', { class: 'step ' + cls, disabled: !v || (!p.confirmadas[sid] && sid !== cur), 'aria-current': sid === cur ? 'step' : null, onclick: () => { if (v && (p.confirmadas[sid] || sid === cur)) { p.etapa = sid; draw(); } } },
            h('i', {}, p.confirmadas[sid] && v ? '✓' : numero(sid)), h('span', {}, TITLES[sid][0].replace(/^\d+ /, ''), !v ? h('small', {}, p.rejeicaoAuto && sid !== 'plano' ? 'Dispensada: reprovação automática' : 'Não se aplica') : (p.autoConf[sid] && p.confirmadas[sid] ? h('small', {}, 'Preenchida pela FDS') : null)));
        }));
      const def = STEPS[cur];
      const api = { rerender: () => { const sy = window.scrollY; draw(); window.scrollTo(0, sy); }, ir: (sid) => { p.etapa = sid; draw(); window.scrollTo(0, 0); } };
      const erros = h('div', { id: 'erros' });
      const autoIds = vis.filter((x) => p.autoConf[x] && p.confirmadas[x] && x !== cur);
      const banner = autoIds.length && cur !== 'decisao' ? U.alert('ok', autoIds.length + ' etapa(s) preenchida(s) pela análise da FDS', autoIds.map((x) => TITLES[x][0].replace(/^\d+ /, '') + ': ' + O.Auto.resumo(p, x)).filter(Boolean)) : null;
      const volta = p._volta && p._volta.sid === cur ? U.alert('crit', 'Voltamos a esta etapa: falta responder antes de decidir', p._volta.faltas) : null;
      if (p._volta && p._volta.sid === cur) delete p._volta;
      const body = h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', {}, TITLES[cur][0]), h('span', { class: 'spacer' }), U.statusBadge(p.status)), volta, banner, h('div', {}, def.render(p, api)), erros);
      const idx = vis.indexOf(cur);
      const nav = h('div', { class: 'row', style: 'margin-top:12px' },
        idx > 0 ? h('button', { class: 'btn ghost', onclick: () => { p.etapa = vis[idx - 1]; draw(); window.scrollTo(0, 0); } }, 'Voltar') : null, h('span', { class: 'spacer' }),
        cur === 'saida' ? h('a', { class: 'btn', href: '#/produto/' + p.id }, 'Concluir e abrir o registro') : h('button', { class: 'btn', onclick: () => {
          // na decisão, qualquer etapa anterior que tenha ficado sem resposta obrigatória é reaberta automaticamente
          if (cur === 'decisao') {
            for (const sid of vis.slice(0, vis.indexOf('decisao'))) {
              if (sid === 'fds0' || !STEPS[sid] || !STEPS[sid].validar) continue;
              const faltas = STEPS[sid].validar(p);
              if (faltas.length) { delete p.confirmadas[sid]; delete p.autoConf[sid]; p.etapa = sid; p._volta = { sid, faltas }; U.salvarJa(p); draw(); window.scrollTo(0, 0); return; }
            }
          }
          const errs = def.validar(p);
          if (errs.length) { erros.innerHTML = ''; erros.appendChild(U.alert('crit', 'Antes de avançar', errs)); erros.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
          const r = confirmar(p, cur, false);
          const todos = [];
          if (r.aviso) todos.push({ tipo: 'sim', aviso: r.aviso });
          if (r.rej) todos.push({ tipo: 'rej' });
          if (!r.rej) autoAvancar(p).forEach((a) => todos.push(a));
          U.salvarJa(p);
          mostrarAvisos(todos).then(() => { draw(); window.scrollTo(0, 0); });
        } }, cur === 'decisao' ? 'Confirmar decisão' : cur === 'fds0' && !p.fds.analisada ? 'Continuar sem FDS' : 'Confirmar e avançar'));
      root.appendChild(h('div', { class: 'top' }, h('div', {}, h('h1', {}, p.nome || 'Nova homologação'), h('p', {}, 'Assistente de homologação | a FDS responde o que consta nela, você informa o resto')), (S.persistido(p.id) ? h('a', { class: 'btn ghost', href: '#/produto/' + p.id }, 'Sair e salvar') : h('a', { class: 'btn ghost', href: '#/produtos', title: 'Nada foi preenchido: o produto não entra na lista' }, 'Sair sem salvar'))));
      root.appendChild(h('div', { class: 'wiz' }, side, h('div', {}, body, nav)));
      if (avisos.length) mostrarAvisos(avisos);
    };
    draw();
  }

  O.Wizard = { render, aplicarFds, fdsPanel, STEPS, visiveis };
})(window.O360 = window.O360 || {});
