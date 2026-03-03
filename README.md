# 📱 WhatsApp Sender — Modo Seguro

Aplicação web para envio de mensagens personalizadas no WhatsApp a partir de uma planilha CSV com nome, gênero e número dos alunos aprovados.

> **🛡 Modo 100% Seguro:** Abre o WhatsApp Web com a mensagem já escrita. Você apenas clica em *Enviar*. Nenhuma automação, nenhum risco de ban.

## ✨ Funcionalidades

- 📂 **Upload de CSV** (drag & drop ou clique) com nome, gênero e número
- ✍️ **Template de mensagem** com variáveis dinâmicas personalizadas por gênero
- 👁 **Pré-visualização ao vivo** para feminino e masculino
- ✅ **Seleção individual** de contatos antes do envio
- 🚀 **Fila de envio guiada**: abre o WhatsApp Web pré-preenchido para cada contato
- 📊 Controle de enviados, pulados e restantes em tempo real

## 🎯 Como Funciona

1. Faça upload do CSV com as colunas `nome`, `genero`, `numero`
2. Edite o template com as variáveis desejadas
3. Selecione os contatos e clique **"Iniciar Envios"**
4. Para cada aluno: clique **"Abrir no WhatsApp Web"** → clique Enviar → clique **"Próximo"**

## 📋 Formato do CSV

```csv
nome,genero,numero
João Silva,M,5511999990001
Maria Souza,F,5511999990002
Carlos Lima,M,5511999990003
```

| Coluna | Descrição |
|---|---|
| `nome` | Nome completo do aluno |
| `genero` | `M` (masculino) ou `F` (feminino) |
| `numero` | Número com DDD (com ou sem DDI 55) |

## 📝 Variáveis do Template

| Variável | Masculino | Feminino |
|---|---|---|
| `{nome}` | Nome do aluno | Nome da aluna |
| `{saudacao}` | Prezado | Prezada |
| `{aluno}` | aluno | aluna |
| `{aprovado}` | aprovado | aprovada |
| `{artigo}` | o | a |

**Exemplo de template:**
```
{saudacao} {nome}! 🎉

Temos o prazer de informar que você foi {aprovado} no processo seletivo!

Parabéns pelo seu desempenho!

Atenciosamente,
Equipe de Seleção 📚
```

## 🚀 Como Usar

### Pré-requisitos
- [Node.js](https://nodejs.org/) v16 ou superior

### Instalação

```bash
git clone https://github.com/carlindo-neto/whatsapp-sender.git
cd whatsapp-sender
npm install
npm start
```

Abra o navegador em: **http://localhost:3000**

## 🛡 Por que é Seguro?

Esta aplicação usa a URL oficial do WhatsApp Web:

```
https://web.whatsapp.com/send?phone=5511999990001&text=Olá%20João...
```

É a mesma URL gerada pelos botões "Compartilhar no WhatsApp" de qualquer site. O usuário **sempre** clica manualmente em Enviar — não há automação ou bots envolvidos.

## 🗂 Estrutura do Projeto

```
whatsapp-sender/
├── public/
│   ├── index.html    # Interface principal
│   ├── style.css     # Design dark premium
│   └── app.js        # Lógica frontend (CSV, template, URLs)
├── server.js         # Servidor Express (serve os arquivos estáticos)
├── example.csv       # CSV de exemplo
└── package.json
```

## 📄 Licença

MIT
