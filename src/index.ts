/**
 * TikTok Plotter Live - Servidor Principal
 * Controla impressora 3D Ender 3 V3 KE como plotter durante lives do TikTok
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import path from 'path';

import config, { countries } from './config';
import { plotterController } from './plotter-controller';
import { moonraker } from './moonraker';
import { gcodeGenerator } from './gcode-generator';
import { tiktokListener } from './tiktok-listener';

const app = express();
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ==================== API Routes ====================

/**
 * Status geral do sistema
 */
app.get('/api/status', async (req: Request, res: Response) => {
  try {
    const printerConnected = await moonraker.isConnected();
    const tiktokState = tiktokListener.getState();
    const plotterState = plotterController.getState();

    res.json({
      success: true,
      data: {
        printer: {
          connected: printerConnected,
          status: printerConnected ? await moonraker.getStatus() : null
        },
        tiktok: tiktokState,
        plotter: plotterState,
        countries: plotterController.getCountryStats()
      }
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Configuração
 */
app.get('/api/config', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      moonraker: {
        host: config.moonraker.host,
        port: config.moonraker.port
      },
      tiktok: {
        username: config.tiktok.username
      },
      paper: config.paper,
      motion: config.motion,
      lines: config.lines,
      countries
    }
  });
});

/**
 * Atualiza configuração
 */
app.post('/api/config', (req: Request, res: Response) => {
  const { moonrakerHost, moonrakerPort, tiktokUsername } = req.body;

  if (moonrakerHost) config.moonraker.host = moonrakerHost;
  if (moonrakerPort) config.moonraker.port = moonrakerPort;
  if (tiktokUsername) config.tiktok.username = tiktokUsername;

  res.json({
    success: true,
    message: 'Configuração atualizada'
  });
});

// ==================== Printer Routes ====================

/**
 * Status da impressora
 */
app.get('/api/printer/status', async (req: Request, res: Response) => {
  try {
    const connected = await moonraker.isConnected();
    if (!connected) {
      return res.json({ success: true, data: { connected: false } });
    }

    const status = await moonraker.getStatus();
    res.json({ success: true, data: { connected: true, ...status } });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Teste completo - retorna todos os parâmetros da impressora
 */
app.get('/api/printer/test', async (req: Request, res: Response) => {
  const axios = require('axios');
  const host = config.moonraker.host;
  const results: any = {
    timestamp: new Date().toISOString(),
    configuredConnection: {
      host: config.moonraker.host,
      port: config.moonraker.port,
      url: config.moonraker.baseUrl
    },
    portScans: {},
    serverInfo: null,
    printerInfo: null,
    printerStatus: null,
    availableObjects: [],
    printerObjects: {},
    errors: []
  };

  // Testa múltiplas portas comuns do Moonraker
  const portsToTest = [7125, 4409, 80, 7126];
  
  for (const port of portsToTest) {
    const testUrl = `http://${host}:${port}`;
    try {
      const response = await axios.get(`${testUrl}/server/info`, { timeout: 3000 });
      results.portScans[port] = {
        status: 'ok',
        serverInfo: response.data?.result || response.data,
        url: testUrl
      };
    } catch (error: any) {
      results.portScans[port] = {
        status: 'error',
        error: error.code || error.message,
        httpStatus: error.response?.status
      };
    }
  }

  // Usa a porta configurada para testes detalhados
  const baseUrl = config.moonraker.baseUrl;

  try {
    // Server info
    const serverInfo = await axios.get(`${baseUrl}/server/info`, { timeout: 5000 });
    results.serverInfo = serverInfo.data?.result || serverInfo.data;
  } catch (error: any) {
    results.errors.push({ endpoint: '/server/info', error: error.message });
  }

  try {
    // Printer info
    const printerInfo = await axios.get(`${baseUrl}/printer/info`, { timeout: 5000 });
    results.printerInfo = printerInfo.data?.result || printerInfo.data;
  } catch (error: any) {
    results.errors.push({ endpoint: '/printer/info', error: error.message });
  }

  try {
    // Lista de objetos disponíveis
    const objectsRes = await axios.get(`${baseUrl}/printer/objects/list`, { timeout: 5000 });
    results.availableObjects = objectsRes.data?.result?.objects || [];
  } catch (error: any) {
    results.errors.push({ endpoint: '/printer/objects/list', error: error.message });
  }

  // Query de objetos da impressora
  if (results.availableObjects.length > 0) {
    const queryParams = [
      'heater_bed',
      'extruder', 
      'toolhead',
      'gcode_move',
      'print_stats',
      'fan',
      'motion_report',
      'mcu',
      'system_stats'
    ].filter(obj => results.availableObjects.includes(obj));
    
    if (queryParams.length > 0) {
      try {
        const queryString = queryParams.map(p => `${p}=`).join('&');
        const objectsQuery = await axios.get(`${baseUrl}/printer/objects/query?${queryString}`, { timeout: 5000 });
        results.printerObjects = objectsQuery.data?.result?.status || {};
      } catch (error: any) {
        results.errors.push({ endpoint: '/printer/objects/query', error: error.message });
      }
    }
  }

  // Tenta obter status via nosso cliente
  try {
    results.printerStatus = await moonraker.getStatus();
  } catch (error: any) {
    results.errors.push({ endpoint: 'moonraker.getStatus()', error: error.message });
  }

  // Machine info
  try {
    const machineInfo = await axios.get(`${baseUrl}/machine/system_info`, { timeout: 5000 });
    results.machineInfo = machineInfo.data?.result || machineInfo.data;
  } catch (error: any) {
    results.errors.push({ endpoint: '/machine/system_info', error: error.message });
  }

  // Determina a melhor porta
  const workingPort = Object.entries(results.portScans)
    .find(([_, value]: [string, any]) => value.status === 'ok');
  
  if (workingPort) {
    results.recommendation = {
      message: `Porta ${workingPort[0]} está funcionando!`,
      suggestedPort: parseInt(workingPort[0]),
      suggestedUrl: `http://${host}:${workingPort[0]}`
    };
  }

  results.success = results.errors.length === 0;
  res.json(results);
});

/**
 * Conecta à impressora
 */
app.post('/api/printer/connect', async (req: Request, res: Response) => {
  try {
    const { host, port } = req.body;
    if (host) config.moonraker.host = host;
    if (port) config.moonraker.port = port;

    const connected = await moonraker.isConnected();
    res.json({ success: true, data: { connected } });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Home da impressora
 */
app.post('/api/printer/home', async (req: Request, res: Response) => {
  try {
    await moonraker.home();
    res.json({ success: true, message: 'Home executado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Envia G-code direto
 */
app.post('/api/printer/gcode', async (req: Request, res: Response) => {
  try {
    const { gcode } = req.body;
    if (!gcode) {
      return res.status(400).json({ success: false, error: 'G-code não fornecido' });
    }

    await moonraker.sendGcode(gcode);
    res.json({ success: true, message: 'G-code enviado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Teste de caneta (movimento físico)
 */
app.post('/api/printer/pen-test', async (req: Request, res: Response) => {
  try {
    const testGcode = gcodeGenerator.generatePenTest();
    await moonraker.sendGcodeLines(testGcode);
    res.json({ success: true, message: 'Teste de caneta iniciado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Emergency stop
 */
app.post('/api/printer/emergency-stop', async (req: Request, res: Response) => {
  try {
    await moonraker.emergencyStop();
    res.json({ success: true, message: 'Emergency stop acionado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Firmware restart - necessário quando Klipper está em shutdown
 */
app.post('/api/printer/firmware-restart', async (req: Request, res: Response) => {
  try {
    const axios = require('axios');
    const baseUrl = config.moonraker.baseUrl;
    await axios.post(`${baseUrl}/printer/firmware_restart`);
    res.json({ success: true, message: 'Firmware restart enviado. Aguarde alguns segundos...' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Restart do host software (Klipper)
 */
app.post('/api/printer/restart', async (req: Request, res: Response) => {
  try {
    const axios = require('axios');
    const baseUrl = config.moonraker.baseUrl;
    await axios.post(`${baseUrl}/printer/restart`);
    res.json({ success: true, message: 'Host restart enviado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Restart do serviço Klipper via machine services
 */
app.post('/api/printer/service-restart', async (req: Request, res: Response) => {
  try {
    const axios = require('axios');
    const baseUrl = config.moonraker.baseUrl;
    await axios.post(`${baseUrl}/machine/services/restart?service=klipper`);
    res.json({ success: true, message: 'Serviço Klipper reiniciado. Aguarde ~10 segundos...' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Reboot completo da máquina (cuidado!)
 */
app.post('/api/printer/reboot', async (req: Request, res: Response) => {
  try {
    const axios = require('axios');
    const baseUrl = config.moonraker.baseUrl;
    await axios.post(`${baseUrl}/machine/reboot`);
    res.json({ success: true, message: 'Reboot da máquina iniciado...' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Diagnóstico completo - tenta diferentes restarts
 */
app.get('/api/printer/diagnose', async (req: Request, res: Response) => {
  const axios = require('axios');
  const baseUrl = config.moonraker.baseUrl;
  const results: any = {
    timestamp: new Date().toISOString(),
    baseUrl,
    tests: {}
  };

  // Teste 1: Server info
  try {
    const r = await axios.get(`${baseUrl}/server/info`, { timeout: 5000 });
    results.tests.serverInfo = { 
      ok: true, 
      klippy_state: r.data?.result?.klippy_state,
      klippy_connected: r.data?.result?.klippy_connected
    };
  } catch (e: any) {
    results.tests.serverInfo = { ok: false, error: e.message };
  }

  // Teste 2: Printer info
  try {
    const r = await axios.get(`${baseUrl}/printer/info`, { timeout: 5000 });
    results.tests.printerInfo = { 
      ok: true, 
      state: r.data?.result?.state,
      state_message: r.data?.result?.state_message
    };
  } catch (e: any) {
    results.tests.printerInfo = { ok: false, error: e.message };
  }

  // Teste 3: Klippy log (últimas linhas)
  try {
    const r = await axios.get(`${baseUrl}/server/files/klippy.log`, { timeout: 5000 });
    const lines = r.data?.split('\n') || [];
    const lastLines = lines.slice(-30).join('\n');
    results.tests.klippyLog = { 
      ok: true, 
      lastLines: lastLines.substring(0, 2000) // Limita tamanho
    };
  } catch (e: any) {
    results.tests.klippyLog = { ok: false, error: e.message };
  }

  // Análise
  const state = results.tests.printerInfo?.state;
  if (state === 'shutdown') {
    results.diagnosis = {
      problem: 'Klipper está em estado SHUTDOWN',
      possibleCauses: [
        'Erro de configuração no printer.cfg',
        'Problema de comunicação com MCU',
        'Shutdown manual anterior',
        'Erro de sensor/endstop'
      ],
      solutions: [
        'POST /api/printer/service-restart - Reinicia o serviço Klipper',
        'POST /api/printer/firmware-restart - Reinicia o firmware',
        'Verificar klippy.log para erros',
        'Verificar conexões físicas',
        'Reiniciar a impressora fisicamente'
      ]
    };
  } else if (state === 'ready') {
    results.diagnosis = {
      problem: null,
      message: 'Impressora está pronta para uso!'
    };
  }

  res.json(results);
});

// ==================== TikTok Routes ====================

/**
 * Status do TikTok
 */
app.get('/api/tiktok/status', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: tiktokListener.getState()
  });
});

/**
 * Conecta ao TikTok
 */
app.post('/api/tiktok/connect', async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    if (username) {
      await tiktokListener.setUsername(username);
    } else {
      await tiktokListener.connect();
    }
    res.json({ success: true, data: tiktokListener.getState() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Desconecta do TikTok
 */
app.post('/api/tiktok/disconnect', async (req: Request, res: Response) => {
  try {
    await tiktokListener.disconnect();
    res.json({ success: true, message: 'Desconectado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Lista presentes mapeados
 */
app.get('/api/tiktok/gifts', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: tiktokListener.getMappedGifts()
  });
});

// ==================== Plotter Routes ====================

/**
 * Status do plotter
 */
app.get('/api/plotter/status', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: plotterController.getState()
  });
});

/**
 * Inicia o plotter
 */
app.post('/api/plotter/start', async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    const success = await plotterController.start(username);
    res.json({ success, data: plotterController.getState() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Para o plotter
 */
app.post('/api/plotter/stop', async (req: Request, res: Response) => {
  try {
    await plotterController.stop();
    res.json({ success: true, message: 'Plotter parado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Pausa o plotter
 */
app.post('/api/plotter/pause', (req: Request, res: Response) => {
  plotterController.pause();
  res.json({ success: true, message: 'Plotter pausado' });
});

/**
 * Resume o plotter
 */
app.post('/api/plotter/resume', (req: Request, res: Response) => {
  plotterController.resume();
  res.json({ success: true, message: 'Plotter resumido' });
});

/**
 * Adiciona linha manual
 */
app.post('/api/plotter/add-line', async (req: Request, res: Response) => {
  try {
    const { countryId } = req.body;
    if (!countryId) {
      return res.status(400).json({ success: false, error: 'countryId não fornecido' });
    }

    await plotterController.addManualLine(countryId);
    res.json({ success: true, message: 'Linha adicionada' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Reset das estatísticas
 */
app.post('/api/plotter/reset', (req: Request, res: Response) => {
  plotterController.resetStats();
  res.json({ success: true, message: 'Estatísticas resetadas' });
});

/**
 * Estatísticas dos países
 */
app.get('/api/plotter/countries', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: plotterController.getCountryStats()
  });
});

/**
 * Emergency stop global
 */
app.post('/api/plotter/emergency-stop', async (req: Request, res: Response) => {
  try {
    await plotterController.emergencyStop();
    res.json({ success: true, message: 'Emergency stop acionado' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== Countries Routes ====================

/**
 * Lista países
 */
app.get('/api/countries', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: countries
  });
});

// ==================== Socket.IO Events ====================

io.on('connection', (socket) => {
  console.log(`🔌 Cliente conectado: ${socket.id}`);

  // Envia estado inicial
  socket.emit('state', plotterController.getState());

  // Comandos via socket
  socket.on('start', async (data) => {
    const success = await plotterController.start(data?.username);
    socket.emit('startResult', { success });
  });

  socket.on('stop', async () => {
    await plotterController.stop();
  });

  socket.on('pause', () => {
    plotterController.pause();
  });

  socket.on('resume', () => {
    plotterController.resume();
  });

  socket.on('addLine', async (data) => {
    if (data?.countryId) {
      await plotterController.addManualLine(data.countryId);
    }
  });

  socket.on('reset', () => {
    plotterController.resetStats();
  });

  socket.on('emergencyStop', async () => {
    await plotterController.emergencyStop();
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Cliente desconectado: ${socket.id}`);
  });
});

// ==================== Plotter Events -> Socket.IO ====================

plotterController.on('started', () => {
  io.emit('started');
  io.emit('state', plotterController.getState());
});

plotterController.on('stopped', () => {
  io.emit('stopped');
  io.emit('state', plotterController.getState());
});

plotterController.on('paused', () => {
  io.emit('paused');
  io.emit('state', plotterController.getState());
});

plotterController.on('resumed', () => {
  io.emit('resumed');
  io.emit('state', plotterController.getState());
});

plotterController.on('commandAdded', (command) => {
  io.emit('commandAdded', command);
});

plotterController.on('drawingStarted', (command) => {
  io.emit('drawingStarted', command);
  io.emit('state', plotterController.getState());
});

plotterController.on('drawingCompleted', (command) => {
  io.emit('drawingCompleted', command);
  io.emit('state', plotterController.getState());
});

plotterController.on('stateUpdate', (state) => {
  io.emit('state', state);
});

plotterController.on('statsReset', () => {
  io.emit('statsReset');
  io.emit('state', plotterController.getState());
});

plotterController.on('emergencyStop', () => {
  io.emit('emergencyStop');
  io.emit('state', plotterController.getState());
});

// TikTok events
tiktokListener.on('gift', (event) => {
  io.emit('gift', event);
});

tiktokListener.on('chat', (event) => {
  io.emit('chat', event);
});

tiktokListener.on('connected', (state) => {
  io.emit('tiktokConnected', state);
});

tiktokListener.on('disconnected', () => {
  io.emit('tiktokDisconnected');
});

// ==================== Start Server ====================

const PORT = config.server.port;

httpServer.listen(PORT, () => {
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║                                                            ║');
  console.log('║   🎨 TikTok Plotter Live                                   ║');
  console.log('║                                                            ║');
  console.log('║   Controle sua Ender 3 V3 KE como plotter                  ║');
  console.log('║   durante suas lives do TikTok!                            ║');
  console.log('║                                                            ║');
  console.log('╠════════════════════════════════════════════════════════════╣');
  console.log(`║   🌐 Interface: http://localhost:${PORT}                      ║`);
  console.log(`║   📡 API: http://localhost:${PORT}/api                        ║`);
  console.log(`║   🖨️  Moonraker: ${config.moonraker.host}:${config.moonraker.port}                   ║`);
  console.log('╠════════════════════════════════════════════════════════════╣');
  console.log('║   Comandos disponíveis:                                    ║');
  console.log('║   • POST /api/plotter/start - Iniciar plotter              ║');
  console.log('║   • POST /api/plotter/stop - Parar plotter                 ║');
  console.log('║   • POST /api/plotter/add-line - Adicionar linha manual    ║');
  console.log('║   • GET /api/status - Status geral                         ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
});

export { app, httpServer, io };

