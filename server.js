const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const QRCode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Multer para upload de CSV
const upload = multer({ dest: path.join(__dirname, 'public/uploads/') });

// Estado global do WhatsApp
let whatsappClient = null;
let clientStatus = 'disconnected'; // 'disconnected' | 'qr' | 'connected' | 'error'
let currentQR = null;

// ─── WebSocket Broadcast ─────────────────────────────────────────────────────
function broadcast(data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  });
}

// ─── Inicializar cliente WhatsApp ────────────────────────────────────────────
function initWhatsApp() {
  if (whatsappClient) {
    try { whatsappClient.destroy(); } catch (e) {}
  }

  clientStatus = 'loading';
  broadcast({ type: 'status', status: 'loading', message: 'Inicializando...' });

  whatsappClient = new Client({
    authStrategy: new LocalAuth({ dataPath: path.join(__dirname, '.wwebjs_auth') }),
    puppeteer: {
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    }
  });

  whatsappClient.on('qr', async (qr) => {
    clientStatus = 'qr';
    currentQR = qr;
    try {
      const qrDataURL = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
      broadcast({ type: 'qr', qr: qrDataURL });
    } catch (err) {
      console.error('Erro ao gerar QR:', err);
    }
  });

  whatsappClient.on('ready', () => {
    clientStatus = 'connected';
    currentQR = null;
    broadcast({ type: 'status', status: 'connected', message: 'WhatsApp conectado!' });
    console.log('✅ WhatsApp Client pronto!');
  });

  whatsappClient.on('authenticated', () => {
    broadcast({ type: 'status', status: 'authenticated', message: 'Autenticado! Aguardando conexão...' });
  });

  whatsappClient.on('auth_failure', (msg) => {
    clientStatus = 'error';
    broadcast({ type: 'status', status: 'error', message: 'Falha na autenticação: ' + msg });
  });

  whatsappClient.on('disconnected', (reason) => {
    clientStatus = 'disconnected';
    broadcast({ type: 'status', status: 'disconnected', message: 'Desconectado: ' + reason });
  });

  whatsappClient.initialize().catch(err => {
    clientStatus = 'error';
    broadcast({ type: 'status', status: 'error', message: 'Erro ao inicializar: ' + err.message });
    console.error('Erro ao inicializar WhatsApp:', err);
  });
}

// ─── Personalizar mensagem ────────────────────────────────────────────────────
function personalizarMensagem(template, aluno) {
  const genero = (aluno.genero || '').toUpperCase().trim();
  const masculino = genero === 'M' || genero === 'MASCULINO' || genero === 'MALE';

  const saudacao = masculino ? 'Prezado' : 'Prezada';
  const artigo = masculino ? 'o' : 'a';
  const alunoPalavra = masculino ? 'aluno' : 'aluna';
  const aprovadoPalavra = masculino ? 'aprovado' : 'aprovada';

  return template
    .replace(/\{nome\}/gi, aluno.nome || '')
    .replace(/\{saudacao\}/gi, saudacao)
    .replace(/\{artigo\}/gi, artigo)
    .replace(/\{aluno\}/gi, alunoPalavra)
    .replace(/\{aprovado\}/gi, aprovadoPalavra)
    .replace(/\{numero\}/gi, aluno.numero || '');
}

// ─── Normalizar número ────────────────────────────────────────────────────────
function normalizarNumero(numero) {
  // Remove tudo que não for dígito
  let n = String(numero).replace(/\D/g, '');
  // Se não começa com código de país, adiciona 55 (Brasil)
  if (n.length <= 11) {
    n = '55' + n;
  }
  return n + '@c.us';
}

// ─── Rotas API ────────────────────────────────────────────────────────────────

// Upload CSV
app.post('/api/upload', upload.single('csv'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  }

  const results = [];
  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on('data', (row) => {
      // Aceita colunas: nome, genero/gênero, numero/número/telefone/phone
      const nome = row.nome || row.name || row.Nome || row.Name || '';
      const genero = row.genero || row.gênero || row.genero || row.gender || row.Genero || '';
      const numero = row.numero || row.número || row.telefone || row.phone || row.fone || row.Numero || '';
      if (nome || numero) {
        results.push({ nome: nome.trim(), genero: genero.trim(), numero: numero.trim() });
      }
    })
    .on('end', () => {
      fs.unlinkSync(req.file.path); // Limpar arquivo temporário
      res.json({ contatos: results, total: results.length });
    })
    .on('error', (err) => {
      res.status(500).json({ error: 'Erro ao processar CSV: ' + err.message });
    });
});

// Status atual do WhatsApp
app.get('/api/status', (req, res) => {
  res.json({ status: clientStatus, hasQR: !!currentQR });
});

// Iniciar conexão / gerar QR
app.post('/api/conectar', (req, res) => {
  initWhatsApp();
  res.json({ message: 'Inicializando WhatsApp...' });
});

// Desconectar
app.post('/api/desconectar', async (req, res) => {
  if (whatsappClient) {
    try {
      await whatsappClient.logout();
      await whatsappClient.destroy();
    } catch (e) {}
    whatsappClient = null;
  }
  clientStatus = 'disconnected';
  broadcast({ type: 'status', status: 'disconnected', message: 'Desconectado.' });
  res.json({ message: 'Desconectado.' });
});

// Enviar mensagens
app.post('/api/enviar', async (req, res) => {
  const { contatos, template, delay = 3000 } = req.body;

  if (!whatsappClient || clientStatus !== 'connected') {
    return res.status(400).json({ error: 'WhatsApp não está conectado.' });
  }

  if (!contatos || contatos.length === 0) {
    return res.status(400).json({ error: 'Nenhum contato selecionado.' });
  }

  res.json({ message: 'Envio iniciado!', total: contatos.length });

  // Envio assíncrono com broadcast de progresso
  (async () => {
    let enviados = 0;
    let erros = 0;

    broadcast({
      type: 'envio_inicio',
      total: contatos.length,
      message: `Iniciando envio para ${contatos.length} contato(s)...`
    });

    for (let i = 0; i < contatos.length; i++) {
      const aluno = contatos[i];
      const mensagem = personalizarMensagem(template, aluno);
      const numero = normalizarNumero(aluno.numero);

      try {
        await whatsappClient.sendMessage(numero, mensagem);
        enviados++;
        broadcast({
          type: 'progresso',
          index: i + 1,
          total: contatos.length,
          enviados,
          erros,
          nome: aluno.nome,
          numero: aluno.numero,
          sucesso: true,
          mensagem: `✅ Mensagem enviada para ${aluno.nome}`
        });
      } catch (err) {
        erros++;
        broadcast({
          type: 'progresso',
          index: i + 1,
          total: contatos.length,
          enviados,
          erros,
          nome: aluno.nome,
          numero: aluno.numero,
          sucesso: false,
          mensagem: `❌ Erro ao enviar para ${aluno.nome}: ${err.message}`
        });
      }

      // Delay entre mensagens para evitar bloqueio
      if (i < contatos.length - 1) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    broadcast({
      type: 'envio_fim',
      total: contatos.length,
      enviados,
      erros,
      message: `Envio concluído! ${enviados} enviadas, ${erros} erro(s).`
    });
  })();
});

// ─── Iniciar servidor ─────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log('📱 Abra o navegador e conecte seu WhatsApp via QR Code.\n');
});
