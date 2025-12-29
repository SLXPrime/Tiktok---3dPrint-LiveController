/**
 * Controlador principal do Plotter
 * Integra TikTok Listener, G-code Generator e Moonraker
 */

import { EventEmitter } from 'events';
import { MoonrakerClient, moonraker } from './moonraker';
import { GcodeGenerator, gcodeGenerator } from './gcode-generator';
import { TikTokListener, tiktokListener, GiftEvent } from './tiktok-listener';
import config, { countries, CountryConfig } from './config';

export interface DrawCommand {
  id: string;
  countryId: string;
  giftEvent: GiftEvent;
  status: 'pending' | 'drawing' | 'completed' | 'failed';
  timestamp: Date;
  gcode?: string[];
}

export interface PlotterState {
  isRunning: boolean;
  isPaused: boolean;
  isDrawing: boolean;
  currentCommand: DrawCommand | null;
  commandQueue: DrawCommand[];
  countryStats: Record<string, { linesDrawn: number; maxLines: number }>;
  totalLinesDrawn: number;
  printerConnected: boolean;
  tiktokConnected: boolean;
}

export class PlotterController extends EventEmitter {
  private moonraker: MoonrakerClient;
  private gcodeGen: GcodeGenerator;
  private tiktok: TikTokListener;
  
  private isRunning: boolean = false;
  private isPaused: boolean = false;
  private isDrawing: boolean = false;
  private commandQueue: DrawCommand[] = [];
  private currentCommand: DrawCommand | null = null;
  private commandCounter: number = 0;
  private processingPromise: Promise<void> | null = null;

  constructor() {
    super();
    this.moonraker = moonraker;
    this.gcodeGen = gcodeGenerator;
    this.tiktok = tiktokListener;

    this.setupTikTokHandlers();
  }

  /**
   * Configura handlers de eventos do TikTok
   */
  private setupTikTokHandlers(): void {
    // Evento de presente mapeado para país
    this.tiktok.on('gift', (event: GiftEvent) => {
      if (this.isRunning && !this.isPaused && event.countryId) {
        // Adiciona comandos baseado no repeatCount
        for (let i = 0; i < event.repeatCount; i++) {
          this.addDrawCommand(event.countryId, event);
        }
      }
    });

    // Eventos de conexão
    this.tiktok.on('connected', (state) => {
      console.log('🎬 TikTok conectado');
      this.emit('tiktokConnected', state);
    });

    this.tiktok.on('disconnected', () => {
      console.log('📴 TikTok desconectado');
      this.emit('tiktokDisconnected');
    });

    this.tiktok.on('error', (error) => {
      console.error('❌ Erro TikTok:', error);
      this.emit('tiktokError', error);
    });
  }

  /**
   * Inicia o controlador
   */
  async start(tiktokUsername?: string): Promise<boolean> {
    console.log('🚀 Iniciando TikTok Plotter Live...');

    // Verifica conexão com a impressora
    const printerConnected = await this.moonraker.isConnected();
    if (!printerConnected) {
      console.error('❌ Impressora não conectada!');
      this.emit('error', { type: 'printer', message: 'Impressora não conectada' });
      return false;
    }
    console.log('✅ Impressora conectada');

    // Inicializa a impressora (comandos separados para melhor controle)
    try {
      console.log('🏠 Fazendo home da impressora...');
      await this.moonraker.sendGcode('G28'); // Home primeiro (demora ~20-30s)
      console.log('✅ Home concluído');
      
      console.log('⚙️ Configurando impressora...');
      await this.moonraker.sendGcode('G90'); // Posicionamento absoluto
      await this.moonraker.sendGcode('G21'); // Unidades em mm
      
      const { paper, motion } = config;
      const startX = paper.offsetX + paper.marginLeft;
      const startY = paper.offsetY + paper.marginBottom;
      
      console.log('🖊️ Movendo para posição inicial...');
      await this.moonraker.sendGcode(`G1 Z${motion.penUpHeight} F${motion.travelSpeed}`); // Levanta caneta
      await this.moonraker.sendGcode(`G1 X${startX} Y${startY} F${motion.travelSpeed}`); // Move para início
      
      console.log('✅ Impressora inicializada e pronta!');
    } catch (error) {
      console.error('❌ Erro ao inicializar impressora:', error);
      this.emit('error', { type: 'printer', message: 'Erro ao inicializar impressora' });
      return false;
    }

    // Conecta ao TikTok
    if (tiktokUsername) {
      await this.tiktok.setUsername(tiktokUsername);
    } else {
      await this.tiktok.connect();
    }

    this.isRunning = true;
    this.isPaused = false;
    this.startProcessingQueue();

    console.log('✅ Plotter iniciado e aguardando presentes!');
    this.emit('started');
    return true;
  }

  /**
   * Para o controlador
   */
  async stop(): Promise<void> {
    console.log('🛑 Parando plotter...');
    
    this.isRunning = false;
    this.isPaused = false;

    // Desconecta do TikTok
    await this.tiktok.disconnect();

    // Finaliza a impressora
    try {
      const finishGcode = this.gcodeGen.generateFinishGcode();
      await this.moonraker.sendGcodeLines(finishGcode);
    } catch (error) {
      console.error('Erro ao finalizar impressora:', error);
    }

    // Limpa a fila
    this.commandQueue = [];
    this.currentCommand = null;

    console.log('✅ Plotter parado');
    this.emit('stopped');
  }

  /**
   * Pausa o processamento
   */
  pause(): void {
    if (!this.isRunning || this.isPaused) return;
    
    this.isPaused = true;
    console.log('⏸️ Plotter pausado');
    this.emit('paused');
  }

  /**
   * Resume o processamento
   */
  resume(): void {
    if (!this.isRunning || !this.isPaused) return;
    
    this.isPaused = false;
    console.log('▶️ Plotter resumido');
    this.emit('resumed');
    this.processNextCommand();
  }

  /**
   * Adiciona comando de desenho à fila
   */
  addDrawCommand(countryId: string, giftEvent: GiftEvent): void {
    const command: DrawCommand = {
      id: `cmd-${++this.commandCounter}`,
      countryId,
      giftEvent,
      status: 'pending',
      timestamp: new Date()
    };

    this.commandQueue.push(command);
    console.log(`📝 Comando adicionado: ${command.id} para ${countryId} (fila: ${this.commandQueue.length})`);
    
    this.emit('commandAdded', command);
    this.emit('queueUpdate', this.commandQueue);

    // Processa se não estiver desenhando
    if (!this.isDrawing && !this.isPaused) {
      this.processNextCommand();
    }
  }

  /**
   * Inicia o processamento da fila
   */
  private startProcessingQueue(): void {
    if (!this.processingPromise) {
      this.processNextCommand();
    }
  }

  /**
   * Processa o próximo comando da fila
   */
  private async processNextCommand(): Promise<void> {
    if (!this.isRunning || this.isPaused || this.isDrawing) return;
    if (this.commandQueue.length === 0) return;

    const command = this.commandQueue.shift()!;
    this.currentCommand = command;
    this.isDrawing = true;

    command.status = 'drawing';
    this.emit('drawingStarted', command);

    try {
      // Gera G-code para a linha
      const gcode = this.gcodeGen.generateCountryLine(command.countryId);
      
      if (gcode) {
        command.gcode = gcode;
        
        // Envia para a impressora
        await this.moonraker.sendGcodeLines(gcode);
        
        // Aguarda um pouco para a impressora processar
        await this.delay(100);
        
        command.status = 'completed';
        console.log(`✅ Linha desenhada para ${command.countryId}`);
      } else {
        command.status = 'failed';
        console.log(`⚠️ Não foi possível desenhar linha para ${command.countryId} (limite atingido)`);
      }

      this.emit('drawingCompleted', command);
      this.emit('stateUpdate', this.getState());

    } catch (error) {
      console.error(`❌ Erro ao desenhar: ${error}`);
      command.status = 'failed';
      this.emit('drawingFailed', { command, error });
    }

    this.currentCommand = null;
    this.isDrawing = false;

    // Processa próximo comando ou vai para repouso
    if (this.commandQueue.length > 0 && !this.isPaused) {
      // Ainda tem comandos na fila - processa o próximo
      setImmediate(() => this.processNextCommand());
    } else if (this.commandQueue.length === 0 && this.isRunning) {
      // Fila vazia - vai para posição de repouso
      this.goToRestPosition();
    }
  }

  /**
   * Move para posição de repouso (fila vazia)
   */
  private async goToRestPosition(): Promise<void> {
    try {
      const restGcode = this.gcodeGen.generateRestPosition();
      if (restGcode.length > 0) {
        console.log('🏠 Fila vazia - movendo para posição de repouso...');
        await this.moonraker.sendGcodeLines(restGcode);
        console.log('✅ Em posição de repouso');
        this.emit('atRestPosition');
      }
    } catch (error) {
      console.error('⚠️ Erro ao mover para repouso:', error);
    }
  }

  /**
   * Utilitário de delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Obtém estado atual do controlador
   */
  getState(): PlotterState {
    const countryStats: Record<string, { linesDrawn: number; maxLines: number }> = {};
    let totalLinesDrawn = 0;

    countries.forEach(country => {
      const state = this.gcodeGen.getCountryState(country.id);
      if (state) {
        countryStats[country.id] = {
          linesDrawn: state.linesDrawn,
          maxLines: 50 // config.lines.maxPerCountry
        };
        totalLinesDrawn += state.linesDrawn;
      }
    });

    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      isDrawing: this.isDrawing,
      currentCommand: this.currentCommand,
      commandQueue: [...this.commandQueue],
      countryStats,
      totalLinesDrawn,
      printerConnected: true, // Assumindo que está conectada se chegou aqui
      tiktokConnected: this.tiktok.isConnected()
    };
  }

  /**
   * Obtém estatísticas dos países
   */
  getCountryStats(): { country: CountryConfig; linesDrawn: number; maxLines: number }[] {
    return countries.map(country => {
      const state = this.gcodeGen.getCountryState(country.id);
      return {
        country,
        linesDrawn: state?.linesDrawn || 0,
        maxLines: 50
      };
    });
  }

  /**
   * Reseta as estatísticas (novo papel)
   */
  resetStats(): void {
    this.gcodeGen.resetAllStates();
    this.emit('statsReset');
    this.emit('stateUpdate', this.getState());
  }

  /**
   * Adiciona linha manualmente para um país
   */
  async addManualLine(countryId: string): Promise<boolean> {
    const mockEvent: GiftEvent = {
      uniqueId: 'manual',
      nickname: 'Manual',
      giftId: '0',
      giftName: 'Manual',
      repeatCount: 1,
      diamondCount: 0,
      timestamp: new Date(),
      countryId,
      countryName: countries.find(c => c.id === countryId)?.name || null,
      countryFlag: countries.find(c => c.id === countryId)?.flag || null
    };

    this.addDrawCommand(countryId, mockEvent);
    return true;
  }

  /**
   * Testa a conexão com a impressora
   */
  async testPrinter(): Promise<boolean> {
    try {
      const connected = await this.moonraker.isConnected();
      if (!connected) return false;

      const testGcode = this.gcodeGen.generatePenTest();
      await this.moonraker.sendGcodeLines(testGcode);
      return true;
    } catch (error) {
      console.error('Erro no teste:', error);
      return false;
    }
  }

  /**
   * Home da impressora
   */
  async homePrinter(): Promise<boolean> {
    try {
      await this.moonraker.home();
      return true;
    } catch (error) {
      console.error('Erro no home:', error);
      return false;
    }
  }

  /**
   * Emergency stop
   */
  async emergencyStop(): Promise<void> {
    this.isRunning = false;
    this.isPaused = false;
    this.isDrawing = false;
    this.commandQueue = [];
    this.currentCommand = null;

    await this.tiktok.disconnect();
    await this.moonraker.emergencyStop();

    this.emit('emergencyStop');
  }
}

// Instância singleton
export const plotterController = new PlotterController();

export default plotterController;

