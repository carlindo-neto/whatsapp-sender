/* ═══════════════════════════════════════════════════════════════════════════
   app.js — WhatsApp Sender (Modo Seguro: abre WhatsApp Web manualmente)
   Sem backend, 100% frontend. Sem risco de ban.
═══════════════════════════════════════════════════════════════════════════ */

// ─── Estado ────────────────────────────────────────────────────────────────
let todosContatos = [];   // todos os contatos do CSV
let fila = [];            // contatos selecionados para envio
let idxAtual = 0;         // posição na fila
let qtdOk = 0;
let qtdSkip = 0;

// ─── Colunas dinâmicas ──────────────────────────────────────────────────────
let colunas = [];         // [{ titulo: 'Nome Completo', chave: 'nome_completo' }]
const COLUNAS_PADRAO = [
    { titulo: 'nome', chave: 'nome' },
    { titulo: 'genero', chave: 'genero' },
    { titulo: 'numero', chave: 'numero' },
];

// "Nome Completo" → "nome_completo" (sem acento, minúsculo)
function slug(s) {
    return String(s || '').trim().toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// ─── Variáveis automáticas por gênero (usadas só se existir coluna genero) ──
function vars(genero) {
    const m = /^m/i.test((genero || '').trim());
    return {
        saudacao: m ? 'Prezado' : 'Prezada',
        aluno: m ? 'aluno' : 'aluna',
        aprovado: m ? 'aprovado' : 'aprovada',
        artigo: m ? 'o' : 'a',
    };
}
const TAGS_GENERO = ['saudacao', 'aluno', 'aprovado', 'artigo'];

function temGenero() { return colunas.some(c => c.chave === 'genero'); }

// Substitui {coluna} por qualquer coluna do CSV (ignora maiúsc./acentos).
// Tags desconhecidas são mantidas como estão.
function personalizar(tpl, contato) {
    const gen = vars(contato.genero);
    return tpl.replace(/\{([^{}]+)\}/g, (orig, tag) => {
        const k = slug(tag);
        if (Object.prototype.hasOwnProperty.call(contato, k) && k !== '_dados') return contato[k];
        if (TAGS_GENERO.includes(k)) return gen[k];
        return orig;
    });
}

// ─── Parse CSV (aspas, vírgula ou ponto-e-vírgula, colunas livres) ──────────
function dividirLinha(linha, sep) {
    const out = [];
    let cur = '', aspas = false;
    for (let i = 0; i < linha.length; i++) {
        const ch = linha[i];
        if (aspas) {
            if (ch === '"' && linha[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') aspas = false;
            else cur += ch;
        } else if (ch === '"') aspas = true;
        else if (ch === sep) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
    }
    out.push(cur.trim());
    return out;
}

const ALIAS_NUMERO = ['numero', 'number', 'telefone', 'phone', 'fone', 'cel', 'celular', 'whatsapp', 'tel'];
const ALIAS_NOME = ['nome', 'name'];
const ALIAS_GENERO = ['genero', 'gender', 'sexo'];

function parseCSV(texto) {
    const linhas = texto.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter(l => l.trim());
    if (linhas.length < 2) return [];

    const sep = linhas[0].includes(';') ? ';' : ',';
    const titulos = dividirLinha(linhas[0], sep);

    // Chaves únicas por coluna
    const usadas = {};
    colunas = titulos.map((t, i) => {
        let k = slug(t) || `col${i + 1}`;
        if (usadas[k]) k = `${k}_${++usadas[k]}`; else usadas[k] = 1;
        return { titulo: t, chave: k };
    });

    // Mapear colunas essenciais para nome / genero / numero
    const achar = (aliases) => colunas.find(c => aliases.includes(c.chave));
    let cNum = achar(ALIAS_NUMERO);
    if (!cNum) { // fallback: coluna cujos valores parecem telefone
        const amostra = linhas.slice(1, 6).map(l => dividirLinha(l, sep));
        const i = colunas.findIndex((_, j) => amostra.length && amostra.every(r => (r[j] || '').replace(/\D/g, '').length >= 10));
        if (i >= 0) cNum = colunas[i];
    }
    if (!cNum) { alert('Não encontrei a coluna de telefone. Nomeie-a como "numero", "telefone" ou "celular".'); return []; }
    const cNome = achar(ALIAS_NOME);
    const cGen = achar(ALIAS_GENERO);

    const res = [];
    for (let i = 1; i < linhas.length; i++) {
        const cols = dividirLinha(linhas[i], sep);
        const c = {};
        colunas.forEach((col, j) => { c[col.chave] = cols[j] || ''; });
        // Atalhos usados pelo resto do app
        c.numero = c[cNum.chave];
        c.nome = cNome ? c[cNome.chave] : '';
        c.genero = cGen ? c[cGen.chave] : '';
        if (c.numero) res.push(c);
    }
    return res;
}

// ─── Normalizar número para WhatsApp ────────────────────────────────────────
function normalizarNum(n) {
    let s = String(n).replace(/\D/g, '');
    // Se tiver menos de 12 dígitos, adiciona DDI 55 (Brasil)
    if (s.length <= 11) s = '55' + s;
    return s;
}

// ─── Gerar URL WhatsApp Web ──────────────────────────────────────────────────
function gerarUrlWA(numero, mensagem) {
    const num = normalizarNum(numero);
    const txt = encodeURIComponent(mensagem);
    return `https://web.whatsapp.com/send?phone=${num}&text=${txt}`;
}

// ─── Chips de tags (um por coluna do CSV) ────────────────────────────────────
function renderChips() {
    const cols = colunas.length ? colunas : COLUNAS_PADRAO;
    const tags = cols.map(c => c.chave);
    if (colunas.length ? temGenero() : true) tags.push(...TAGS_GENERO);
    const row = document.getElementById('chips-row');
    row.innerHTML = '<span class="chip-label">Tags:</span>' + tags.map(t =>
        `<button type="button" class="chip" data-var="{${t}}" title="${TAGS_GENERO.includes(t) ? 'Varia conforme o gênero' : 'Coluna do CSV'}">{${t}}</button>`
    ).join('');
}

// ─── Preview do template ─────────────────────────────────────────────────────
function atualizarPreview() {
    const tpl = document.getElementById('msg-tpl').value;
    let a, b;
    if (todosContatos.length) {
        a = todosContatos[0];
        b = todosContatos[1] || todosContatos[0];
    } else {
        a = { nome: 'Maria Santos', genero: 'F', numero: '5511999990000' };
        b = { nome: 'Carlos Oliveira', genero: 'M', numero: '5511988880000' };
    }
    document.getElementById('prev-lbl-1').textContent = `👁 ${a.nome || a.numero}`;
    document.getElementById('prev-lbl-2').textContent = `👁 ${b.nome || b.numero}`;
    document.getElementById('prev-f').textContent = personalizar(tpl, a);
    document.getElementById('prev-m').textContent = personalizar(tpl, b);
}

// ─── Renderizar tabela de contatos (colunas dinâmicas) ──────────────────────
function renderTabela() {
    document.getElementById('thead-row').innerHTML =
        '<th><input type="checkbox" id="chk-all" checked /></th><th>#</th>' +
        colunas.map(c => `<th>${esc(c.titulo)}</th>`).join('');
    document.getElementById('chk-all').addEventListener('change', function () {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = this.checked);
        atualizarContador();
    });

    const tbody = document.getElementById('tbody');
    tbody.innerHTML = '';
    todosContatos.forEach((c, i) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><input type="checkbox" class="chk-c" data-i="${i}" checked /></td>
      <td style="color:var(--faint)">${i + 1}</td>` +
            colunas.map(col => `<td>${esc(c[col.chave])}</td>`).join('');
        tbody.appendChild(tr);
    });

    document.querySelectorAll('.chk-c').forEach(c => c.addEventListener('change', atualizarContador));
    renderChips();
    atualizarPreview();
    atualizarContador();
}

function atualizarContador() {
    const n = document.querySelectorAll('.chk-c:checked').length;
    document.getElementById('sel-count').textContent = n;
    document.getElementById('btn-launch').disabled = (n === 0 || !document.getElementById('msg-tpl').value.trim());
}

// ─── Upload CSV ──────────────────────────────────────────────────────────────
function setupUpload() {
    const zone = document.getElementById('upload-zone');
    const input = document.getElementById('csv-input');

    const ler = (file) => {
        if (!file || !file.name.endsWith('.csv')) {
            alert('Selecione um arquivo .csv');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            todosContatos = parseCSV(e.target.result);
            if (todosContatos.length === 0) {
                alert('Nenhum contato encontrado. Verifique o arquivo CSV.');
                return;
            }
            document.getElementById('badge-count').textContent = `${todosContatos.length} contato(s) importado(s)`;
            document.getElementById('upload-info').classList.remove('hidden');
            document.getElementById('card-table').classList.remove('hidden');
            document.getElementById('card-start').classList.remove('hidden');
            document.getElementById('badge-total').textContent = todosContatos.length;
            renderTabela();
        };
        reader.readAsText(file, 'UTF-8');
    };

    document.getElementById('browse-btn').addEventListener('click', () => input.click());
    zone.addEventListener('click', () => input.click());
    input.addEventListener('change', () => ler(input.files[0]));
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('drag-over'); ler(e.dataTransfer.files[0]); });

    document.getElementById('btn-clear').addEventListener('click', () => {
        todosContatos = [];
        input.value = '';
        document.getElementById('upload-info').classList.add('hidden');
        document.getElementById('card-table').classList.add('hidden');
        document.getElementById('card-start').classList.add('hidden');
    });
}

// ─── Seleção em bloco ────────────────────────────────────────────────────────
function setupSelecao() {
    document.getElementById('btn-all').addEventListener('click', () => {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = true);
        const ca = document.getElementById('chk-all'); if (ca) ca.checked = true;
        atualizarContador();
    });
    document.getElementById('btn-none').addEventListener('click', () => {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = false);
        const cb = document.getElementById('chk-all'); if (cb) cb.checked = false;
        atualizarContador();
    });
}

// ─── TELA DE ENVIO ───────────────────────────────────────────────────────────
function iniciarEnvio() {
    const selecionados = [...document.querySelectorAll('.chk-c:checked')]
        .map(c => todosContatos[parseInt(c.dataset.i)]);

    if (!selecionados.length) return;

    fila = selecionados;
    idxAtual = 0;
    qtdOk = 0;
    qtdSkip = 0;

    document.getElementById('screen-setup').classList.add('hidden');
    document.getElementById('screen-send').classList.remove('hidden');
    document.getElementById('done-screen').classList.add('hidden');
    document.getElementById('send-actions-area').classList.remove('hidden');

    renderFila();
    mostrarContato(idxAtual);
}

function renderFila() {
    const ul = document.getElementById('queue-list');
    ul.innerHTML = '';
    fila.forEach((c, i) => {
        const li = document.createElement('li');
        li.className = 'qi pending';
        li.id = `qi-${i}`;
        const inicial = (c.nome || '?')[0].toUpperCase();
        li.innerHTML = `
      <div class="qi-avatar">${inicial}</div>
      <span class="qi-name">${esc(c.nome)}</span>
      <span class="qi-status" id="qis-${i}">⏳</span>
    `;
        ul.appendChild(li);
    });
}

function mostrarContato(idx) {
    if (idx >= fila.length) {
        mostrarConcluido();
        return;
    }

    const c = fila[idx];
    const masculino = /^m/i.test((c.genero || '').trim());
    const tpl = document.getElementById('msg-tpl').value;
    const msg = personalizar(tpl, c);

    // Preencher painel
    const inicial = (c.nome || '?')[0].toUpperCase();
    document.getElementById('avatar').textContent = inicial;
    document.getElementById('send-nome').textContent = c.nome || '—';
    document.getElementById('send-num').textContent = c.numero || '—';
    const genEl = document.getElementById('send-gen');
    genEl.textContent = masculino ? '♂ Masculino' : '♀ Feminino';
    genEl.className = 'send-gen ' + (masculino ? 'm' : 'f');
    document.getElementById('msg-bubble').textContent = msg;
    document.getElementById('contact-status').textContent = '';

    // Progresso
    const pct = Math.round((idx / fila.length) * 100);
    document.getElementById('prog-fill').style.width = pct + '%';

    // Fila visual — marcar atual
    document.querySelectorAll('.qi').forEach((li, i) => {
        li.className = 'qi ' + (i < idx ? (li.dataset.res || 'done-ok') : i === idx ? 'current' : 'pending');
    });
    document.getElementById(`qi-${idx}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    // Stats
    document.getElementById('qs-ok').textContent = qtdOk;
    document.getElementById('qs-skip').textContent = qtdSkip;
    document.getElementById('qs-rem').textContent = fila.length - idx;

    // Resetar após-envio
    document.getElementById('after-send').classList.add('hidden');
    document.getElementById('btn-open-wa').disabled = false;

    // Guardar URL para abrir
    document.getElementById('btn-open-wa').dataset.url = gerarUrlWA(c.numero, msg);
}

function avancar(resultado) {
    // resultado: 'ok' | 'skip'
    const li = document.getElementById(`qi-${idxAtual}`);
    if (li) {
        li.dataset.res = resultado === 'ok' ? 'done-ok' : 'done-skip';
        li.className = 'qi ' + li.dataset.res;
        document.getElementById(`qis-${idxAtual}`).textContent = resultado === 'ok' ? '✅' : '⏭';
    }

    if (resultado === 'ok') qtdOk++;
    if (resultado === 'skip') qtdSkip++;

    idxAtual++;
    mostrarContato(idxAtual);
}

function mostrarConcluido() {
    document.getElementById('send-actions-area').classList.add('hidden');
    document.getElementById('contact-card').classList.add('hidden');
    document.querySelector('.msg-preview-send').classList.add('hidden');

    document.getElementById('prog-fill').style.width = '100%';
    document.getElementById('done-ok').textContent = qtdOk;
    document.getElementById('done-skip').textContent = qtdSkip;
    document.getElementById('done-total').textContent = fila.length;
    document.getElementById('done-screen').classList.remove('hidden');

    document.getElementById('qs-ok').textContent = qtdOk;
    document.getElementById('qs-skip').textContent = qtdSkip;
    document.getElementById('qs-rem').textContent = '0';
}

// ─── Setup envio ─────────────────────────────────────────────────────────────
function setupEnvio() {
    // Botão "Abrir no WhatsApp Web"
    document.getElementById('btn-open-wa').addEventListener('click', function () {
        const url = this.dataset.url;
        if (!url) return;
        window.open(url, '_blank');
        // Mostrar botões de confirmação
        document.getElementById('after-send').classList.remove('hidden');
        this.disabled = true;
        document.getElementById('contact-status').textContent = '⏳ Aguardando confirmação...';
    });

    // Confirmação: enviado
    document.getElementById('btn-sent').addEventListener('click', () => avancar('ok'));

    // Pular
    document.getElementById('btn-skip').addEventListener('click', () => avancar('skip'));

    // Voltar
    document.getElementById('btn-voltar').addEventListener('click', () => {
        document.getElementById('screen-send').classList.add('hidden');
        document.getElementById('screen-setup').classList.remove('hidden');
        document.getElementById('contact-card').classList.remove('hidden');
        document.querySelector('.msg-preview-send').classList.remove('hidden');
    });

    // Nova sessão
    document.getElementById('btn-restart').addEventListener('click', () => {
        document.getElementById('screen-send').classList.add('hidden');
        document.getElementById('contact-card').classList.remove('hidden');
        document.querySelector('.msg-preview-send').classList.remove('hidden');
        document.getElementById('screen-setup').classList.remove('hidden');
        document.getElementById('done-screen').classList.add('hidden');
    });

    // Lançar
    document.getElementById('btn-launch').addEventListener('click', iniciarEnvio);
}

// ─── Chips de variável (delegação: chips são recriados a cada CSV) ──────────
function setupChips() {
    renderChips();
    document.getElementById('chips-row').addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        const ta = document.getElementById('msg-tpl');
        const v = chip.dataset.var;
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.slice(0, start) + v + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = start + v.length;
        ta.focus();
        atualizarPreview();
        atualizarContador();
    });
}

// ─── Utilitário ──────────────────────────────────────────────────────────────
function esc(s) {
    return String(s || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── Init ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    setupUpload();
    setupChips();
    setupSelecao();
    setupEnvio();

    // Mensagem padrão
    const tpl = document.getElementById('msg-tpl');
    tpl.value = `{saudacao} {nome}! 🎉

Temos o prazer de informar que você foi {aprovado} no processo seletivo!

Parabéns pelo seu desempenho! Em breve entraremos em contato com mais informações sobre os próximos passos.

Atenciosamente,
Equipe de Seleção 📚`;

    tpl.addEventListener('input', () => { atualizarPreview(); atualizarContador(); });
    atualizarPreview();
});
