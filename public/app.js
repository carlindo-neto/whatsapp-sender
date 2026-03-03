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

// ─── Personalização ─────────────────────────────────────────────────────────
function vars(genero) {
    const m = /^m/i.test((genero || '').trim());
    return {
        saudacao: m ? 'Prezado' : 'Prezada',
        aluno: m ? 'aluno' : 'aluna',
        aprovado: m ? 'aprovado' : 'aprovada',
        artigo: m ? 'o' : 'a',
    };
}

function personalizar(tpl, contato) {
    const v = vars(contato.genero);
    return tpl
        .replace(/\{nome\}/gi, contato.nome || '')
        .replace(/\{saudacao\}/gi, v.saudacao)
        .replace(/\{aluno\}/gi, v.aluno)
        .replace(/\{aprovado\}/gi, v.aprovado)
        .replace(/\{artigo\}/gi, v.artigo)
        .replace(/\{numero\}/gi, contato.numero || '');
}

// ─── Parse CSV puro ──────────────────────────────────────────────────────────
function parseCSV(texto) {
    const linhas = texto.trim().split(/\r?\n/);
    if (linhas.length < 2) return [];

    // Detectar separador (vírgula ou ponto-e-vírgula)
    const cabecalhoRaw = linhas[0];
    const sep = cabecalhoRaw.includes(';') ? ';' : ',';

    const cabecalho = cabecalhoRaw.split(sep).map(c => c.trim().toLowerCase()
        .replace('ê', 'e').replace('ú', 'u').replace('ó', 'o').replace('â', 'a'));

    const idxNome = cabecalho.findIndex(c => ['nome', 'name'].includes(c));
    const idxGenero = cabecalho.findIndex(c => ['genero', 'gender', 'sexo'].includes(c));
    const idxNumero = cabecalho.findIndex(c => ['numero', 'number', 'telefone', 'phone', 'fone', 'cel', 'celular'].includes(c));

    const res = [];
    for (let i = 1; i < linhas.length; i++) {
        const cols = linhas[i].split(sep).map(c => c.trim().replace(/^"|"$/g, ''));
        const nome = idxNome >= 0 ? cols[idxNome] || '' : '';
        const genero = idxGenero >= 0 ? cols[idxGenero] || '' : '';
        const numero = idxNumero >= 0 ? cols[idxNumero] || '' : '';
        if (nome || numero) res.push({ nome, genero, numero });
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

// ─── Preview do template ─────────────────────────────────────────────────────
function atualizarPreview() {
    const tpl = document.getElementById('msg-tpl').value;
    const f = { nome: 'Maria Santos', genero: 'F', numero: '' };
    const m = { nome: 'Carlos Oliveira', genero: 'M', numero: '' };
    document.getElementById('prev-f').textContent = personalizar(tpl, f);
    document.getElementById('prev-m').textContent = personalizar(tpl, m);
}

// ─── Renderizar tabela de contatos ───────────────────────────────────────────
function renderTabela() {
    const tbody = document.getElementById('tbody');
    tbody.innerHTML = '';

    todosContatos.forEach((c, i) => {
        const masculino = /^m/i.test((c.genero || '').trim());
        const tr = document.createElement('tr');
        tr.innerHTML = `
      <td><input type="checkbox" class="chk-c" data-i="${i}" checked /></td>
      <td style="color:var(--faint)">${i + 1}</td>
      <td><strong>${esc(c.nome)}</strong></td>
      <td class="${masculino ? 'gm' : 'gf'}">${masculino ? '♂ M' : '♀ F'}</td>
      <td style="font-family:monospace;color:var(--muted)">${esc(c.numero)}</td>
      <td style="color:var(--accent);font-weight:500">${vars(c.genero).saudacao}</td>
    `;
        tbody.appendChild(tr);
    });

    document.querySelectorAll('.chk-c').forEach(c => c.addEventListener('change', atualizarContador));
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
    document.getElementById('chk-all').addEventListener('change', function () {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = this.checked);
        atualizarContador();
    });
    document.getElementById('btn-all').addEventListener('click', () => {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = true);
        document.getElementById('chk-all').checked = true;
        atualizarContador();
    });
    document.getElementById('btn-none').addEventListener('click', () => {
        document.querySelectorAll('.chk-c').forEach(c => c.checked = false);
        document.getElementById('chk-all').checked = false;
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

// ─── Chips de variável ───────────────────────────────────────────────────────
function setupChips() {
    document.querySelectorAll('.chip').forEach(chip => {
        chip.addEventListener('click', () => {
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
