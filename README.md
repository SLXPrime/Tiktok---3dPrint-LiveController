# 🎨 TikTok Plotter Live

Transforme sua **Ender 3 V3 KE** (Klipper + Moonraker) em um plotter interativo durante suas lives do TikTok!

Quando seus viewers enviam presentes, a impressora desenha linhas em uma folha física - cada presente corresponde a um país, criando uma "corrida visual" entre países em tempo real!

![Demo](https://via.placeholder.com/800x400/1a1a24/ff2d55?text=TikTok+Plotter+Live)

## ✨ Funcionalidades

- 🎁 **Escuta presentes do TikTok Live** em tempo real
- 🌍 **Mapeamento de presentes para países** (personalizável)
- 🖊️ **Desenho progressivo de linhas** no papel físico
- 📡 **Comunicação via Moonraker API** (HTTP)
- 🌐 **Interface web moderna** para visualização e controle
- 🔄 **WebSocket** para atualizações em tempo real
- 🚨 **Parada de emergência** disponível
- 📊 **Estatísticas por país** em tempo real

## 📋 Requisitos

### Hardware
- **Impressora 3D**: Ender 3 V3 KE (ou compatível com Klipper)
- **Firmware**: Klipper com Moonraker
- **Adaptação**: Suporte para caneta/marcador
- **Papel**: Folha A4 ou similar fixada na mesa

### Software
- **Node.js** 18+ 
- **npm** ou **yarn**
- **Rede**: Impressora e computador na mesma rede Wi-Fi

## 🚀 Instalação

### 1. Clone ou baixe o projeto

```bash
cd "F:\Nova pasta"
```

### 2. Instale as dependências

```bash
npm install
```

### 3. Configure a aplicação

Edite o arquivo `src/config.ts`:

```typescript
export const config: Config = {
  moonraker: {
    host: '192.168.1.100',  // IP da sua impressora
    port: 7125              // Porta do Moonraker
  },
  tiktok: {
    username: 'seu_usuario' // Seu @ do TikTok (sem @)
  },
  // ... outras configurações
};
```

### 4. Teste a conexão com a impressora

```bash
npm run test:printer
```

### 5. Inicie a aplicação

```bash
# Modo desenvolvimento
npm run dev

# Ou compile e execute
npm run build
npm start
```

### 6. Acesse a interface

Abra no navegador: **http://localhost:3000**

## ⚙️ Configuração

### Moonraker (Impressora)

| Parâmetro | Descrição | Padrão |
|-----------|-----------|--------|
| `host` | IP da impressora | `192.168.1.100` |
| `port` | Porta do Moonraker | `7125` |

### Área de Desenho (Papel)

| Parâmetro | Descrição | Padrão |
|-----------|-----------|--------|
| `width` | Largura útil (mm) | `200` |
| `height` | Altura útil (mm) | `280` |
| `offsetX` | Offset X da origem | `10` |
| `offsetY` | Offset Y da origem | `10` |

### Movimento

| Parâmetro | Descrição | Padrão |
|-----------|-----------|--------|
| `drawSpeed` | Velocidade de desenho (mm/min) | `1500` |
| `travelSpeed` | Velocidade de deslocamento | `3000` |
| `penUpHeight` | Altura caneta levantada (mm) | `5` |
| `penDownHeight` | Altura caneta abaixada (mm) | `0` |

## 🎁 Mapeamento de Presentes

Edite o mapeamento em `src/config.ts`:

```typescript
export const giftMapping: Record<string, string> = {
  '5655': 'brazil',      // Rose → Brasil
  '5752': 'argentina',   // Ice Cream → Argentina
  '5879': 'mexico',      // GG → México
  // Adicione mais...
};
```

### Descobrindo IDs de Presentes

1. Execute a aplicação
2. Envie presentes de teste na sua live
3. Os IDs aparecerão no console como "presente não mapeado"
4. Adicione o ID ao mapeamento

## 🖼️ Interface Web

A interface mostra:

- **Status de conexão** (impressora e TikTok)
- **Controles** (iniciar, pausar, parar, reset)
- **Progresso por país** (barras visuais)
- **Preview do papel** (linhas desenhadas)
- **Log de atividades** (presentes recebidos)

## 📡 API REST

### Endpoints principais

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/api/status` | Status geral do sistema |
| POST | `/api/plotter/start` | Inicia o plotter |
| POST | `/api/plotter/stop` | Para o plotter |
| POST | `/api/plotter/pause` | Pausa o plotter |
| POST | `/api/plotter/resume` | Retoma o plotter |
| POST | `/api/plotter/add-line` | Adiciona linha manual |
| POST | `/api/plotter/reset` | Reseta estatísticas |
| POST | `/api/plotter/emergency-stop` | Parada de emergência |
| GET | `/api/countries` | Lista países |

### Exemplo de uso

```bash
# Iniciar plotter
curl -X POST http://localhost:3000/api/plotter/start \
  -H "Content-Type: application/json" \
  -d '{"username": "seu_usuario_tiktok"}'

# Adicionar linha manual
curl -X POST http://localhost:3000/api/plotter/add-line \
  -H "Content-Type: application/json" \
  -d '{"countryId": "brazil"}'
```

## 🔌 WebSocket Events

Conecte via Socket.IO para atualizações em tempo real:

```javascript
const socket = io('http://localhost:3000');

socket.on('state', (state) => {
  console.log('Estado atualizado:', state);
});

socket.on('gift', (event) => {
  console.log('Presente recebido:', event);
});

socket.on('drawingCompleted', (command) => {
  console.log('Linha desenhada:', command);
});
```

## 🖊️ Preparação da Impressora

### 1. Suporte para caneta

Você precisará de um adaptador para fixar uma caneta/marcador no lugar do hotend. Opções:

- Imprimir um suporte específico
- Usar fita/elástico (temporário)
- Adaptar um suporte existente

### 2. Posicionamento do papel

1. Fixe o papel na mesa de impressão
2. Alinhe com a origem (canto inferior esquerdo)
3. Execute o teste de caneta para verificar

### 3. Calibração

1. Ajuste `penUpHeight` e `penDownHeight` no config
2. A caneta deve tocar o papel quando "abaixada"
3. E não tocar quando "levantada"

## 🐛 Troubleshooting

### Impressora não conecta

```
❌ Não foi possível conectar à impressora!
```

- Verifique se o IP está correto
- Confirme que Moonraker está rodando
- Teste: `curl http://IP:7125/server/info`

### TikTok não conecta

```
❌ Erro ao conectar ao TikTok
```

- A live precisa estar **ativa**
- Verifique o username (sem @)
- Pode haver rate limit do TikTok

### Linhas não desenhadas

- Verifique a altura da caneta
- Confirme que o papel está fixo
- Teste manualmente via interface

## 📁 Estrutura do Projeto

```
├── src/
│   ├── config.ts          # Configurações
│   ├── moonraker.ts       # Cliente Moonraker API
│   ├── gcode-generator.ts # Gerador de G-code
│   ├── tiktok-listener.ts # Listener TikTok Live
│   ├── plotter-controller.ts # Controlador principal
│   ├── index.ts           # Servidor Express
│   └── test-printer.ts    # Script de teste
├── public/
│   └── index.html         # Interface web
├── package.json
├── tsconfig.json
└── README.md
```

## 🤝 Contribuindo

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/nova-funcionalidade`)
3. Commit suas mudanças (`git commit -m 'Adiciona nova funcionalidade'`)
4. Push para a branch (`git push origin feature/nova-funcionalidade`)
5. Abra um Pull Request

## 📜 Licença

MIT License - veja [LICENSE](LICENSE) para detalhes.

## 🙏 Créditos

- [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector) - Biblioteca para TikTok Live
- [Moonraker](https://github.com/Arksine/moonraker) - API para Klipper
- [Klipper](https://www.klipper3d.org/) - Firmware de impressora 3D

---

Feito com ❤️ para lives criativas!

**Dúvidas?** Abra uma issue no GitHub.

