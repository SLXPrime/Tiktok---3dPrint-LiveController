/**
 * Listener de eventos do TikTok Live
 * Conecta à live e escuta presentes
 */

import { WebcastPushConnection } from 'tiktok-live-connector';
import { EventEmitter } from 'events';
import config, { giftMapping, countries } from './config';

export interface GiftEvent {
  uniqueId: string;
  nickname: string;
  giftId: string;
  giftName: string;
  repeatCount: number;
  diamondCount: number;
  timestamp: Date;
  countryId: string | null;
  countryName: string | null;
  countryFlag: string | null;
}

export interface ConnectionState {
  isConnected: boolean;
  username: string;
  roomId: string | null;
  viewerCount: number;
  error: string | null;
}

export class TikTokListener extends EventEmitter {
  private connection: WebcastPushConnection | null = null;
  private username: string;
  private state: ConnectionState;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private reconnectDelay: number = 5000;

  constructor(username?: string) {
    super();
    this.username = username || config.tiktok.username;
    this.state = {
      isConnected: false,
      username: this.username,
      roomId: null,
      viewerCount: 0,
      error: null
    };
  }

  /**
   * Conecta à live do TikTok
   */
  async connect(): Promise<boolean> {
    if (this.connection) {
      await this.disconnect();
    }

    console.log(`🎬 Conectando à live de @${this.username}...`);

    try {
      this.connection = new WebcastPushConnection(this.username, {
        processInitialData: true,
        enableExtendedGiftInfo: true,
        enableWebsocketUpgrade: true,
        requestPollingIntervalMs: 2000,
        sessionId: undefined
      });

      this.setupEventHandlers();

      const roomState = await this.connection.connect();
      
      this.state = {
        isConnected: true,
        username: this.username,
        roomId: roomState.roomId,
        viewerCount: roomState.viewerCount || 0,
        error: null
      };

      this.reconnectAttempts = 0;
      console.log(`✅ Conectado! Room ID: ${roomState.roomId}, Viewers: ${roomState.viewerCount}`);
      
      this.emit('connected', this.state);
      return true;

    } catch (error: any) {
      const errorMsg = error.message || 'Erro desconhecido';
      console.error(`❌ Erro ao conectar: ${errorMsg}`);
      
      this.state = {
        ...this.state,
        isConnected: false,
        error: errorMsg
      };

      this.emit('error', error);

      // Tenta reconectar se não excedeu o limite
      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      }

      return false;
    }
  }

  /**
   * Desconecta da live
   */
  async disconnect(): Promise<void> {
    if (this.connection) {
      this.connection.disconnect();
      this.connection = null;
    }

    this.state = {
      ...this.state,
      isConnected: false,
      roomId: null
    };

    console.log('🔌 Desconectado da live');
    this.emit('disconnected');
  }

  /**
   * Agenda reconexão automática
   */
  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * this.reconnectAttempts;
    
    console.log(`🔄 Tentando reconectar em ${delay / 1000}s (tentativa ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
    
    setTimeout(() => {
      this.connect();
    }, delay);
  }

  /**
   * Configura handlers de eventos
   */
  private setupEventHandlers(): void {
    if (!this.connection) return;

    // Evento de presente
    this.connection.on('gift', (data: any) => {
      this.handleGift(data);
    });

    // Evento de chat (para debug)
    this.connection.on('chat', (data: any) => {
      this.emit('chat', {
        uniqueId: data.uniqueId,
        nickname: data.nickname,
        comment: data.comment,
        timestamp: new Date()
      });
    });

    // Evento de like
    this.connection.on('like', (data: any) => {
      this.emit('like', {
        uniqueId: data.uniqueId,
        nickname: data.nickname,
        likeCount: data.likeCount,
        totalLikeCount: data.totalLikeCount,
        timestamp: new Date()
      });
    });

    // Atualização de viewers
    this.connection.on('roomUser', (data: any) => {
      this.state.viewerCount = data.viewerCount || 0;
      this.emit('viewerUpdate', this.state.viewerCount);
    });

    // Desconexão
    this.connection.on('disconnected', () => {
      console.log('⚠️ Conexão perdida');
      this.state.isConnected = false;
      this.emit('disconnected');

      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    });

    // Erro de stream
    this.connection.on('streamEnd', (actionId: number) => {
      console.log(`📴 Stream encerrada (action: ${actionId})`);
      this.state.isConnected = false;
      this.emit('streamEnd', actionId);
    });

    // Erro genérico
    this.connection.on('error', (error: any) => {
      console.error('❌ Erro na conexão:', error);
      this.emit('error', error);
    });
  }

  /**
   * Processa evento de presente
   */
  private handleGift(data: any): void {
    const giftId = String(data.giftId);
    const giftName = data.giftName || 'Presente';
    
    // Busca pelo nome do presente (case-insensitive)
    const countryId = this.findCountryByGiftName(giftName);
    
    let countryName: string | null = null;
    let countryFlag: string | null = null;

    if (countryId) {
      const country = countries.find(c => c.id === countryId);
      if (country) {
        countryName = country.name;
        countryFlag = country.flag;
      }
    }

    const giftEvent: GiftEvent = {
      uniqueId: data.uniqueId,
      nickname: data.nickname,
      giftId,
      giftName,
      repeatCount: data.repeatCount || 1,
      diamondCount: data.diamondCount || 0,
      timestamp: new Date(),
      countryId,
      countryName,
      countryFlag
    };

    console.log(`🎁 ${giftEvent.nickname} enviou ${giftEvent.giftName} x${giftEvent.repeatCount}${countryId ? ` → ${countryFlag} ${countryName}` : ' (não mapeado)'}`);

    // Emite evento apenas se o presente estiver mapeado para um país
    if (countryId) {
      this.emit('gift', giftEvent);
      this.emit(`gift:${countryId}`, giftEvent);
    } else {
      this.emit('unmappedGift', giftEvent);
    }
  }

  /**
   * Busca país pelo nome do presente (case-insensitive)
   */
  private findCountryByGiftName(giftName: string): string | null {
    // Busca exata primeiro
    if (giftMapping[giftName]) {
      return giftMapping[giftName];
    }
    
    // Busca case-insensitive
    const giftNameLower = giftName.toLowerCase();
    for (const [mappedName, countryId] of Object.entries(giftMapping)) {
      if (mappedName.toLowerCase() === giftNameLower) {
        return countryId;
      }
    }
    
    return null;
  }

  /**
   * Obtém estado atual da conexão
   */
  getState(): ConnectionState {
    return { ...this.state };
  }

  /**
   * Verifica se está conectado
   */
  isConnected(): boolean {
    return this.state.isConnected;
  }

  /**
   * Atualiza o username e reconecta
   */
  async setUsername(username: string): Promise<boolean> {
    this.username = username;
    this.state.username = username;
    return this.connect();
  }

  /**
   * Lista os presentes mapeados
   */
  getMappedGifts(): { giftName: string; countryId: string; country: any }[] {
    return Object.entries(giftMapping).map(([giftName, countryId]) => ({
      giftName,
      countryId,
      country: countries.find(c => c.id === countryId)
    }));
  }
}

// Instância singleton
export const tiktokListener = new TikTokListener();

export default tiktokListener;

