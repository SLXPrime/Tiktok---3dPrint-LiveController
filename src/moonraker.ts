/**
 * Módulo de comunicação com Moonraker API
 * Controla a impressora Ender 3 V3 KE via HTTP
 */

import axios, { AxiosInstance } from 'axios';
import config from './config';

export interface PrinterStatus {
  state: string;
  stateMessage: string;
  isReady: boolean;
  isPrinting: boolean;
  isPaused: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
}

export interface MoonrakerResponse {
  result: any;
}

export class MoonrakerClient {
  private client: AxiosInstance;
  private baseUrl: string;

  constructor(host?: string, port?: number) {
    this.baseUrl = host && port 
      ? `http://${host}:${port}`
      : config.moonraker.baseUrl;
    
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 60000, // 60 segundos para comandos que demoram (home, etc)
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log(`🖨️  Moonraker client configurado para: ${this.baseUrl}`);
  }

  /**
   * Atualiza a URL base (para trocar de porta)
   */
  setBaseUrl(url: string): void {
    this.baseUrl = url;
    this.client.defaults.baseURL = url;
    console.log(`🔄 Moonraker URL atualizada para: ${url}`);
  }

  /**
   * Envia um comando G-code para a impressora
   * Tenta primeiro o formato padrão, depois alternativo
   */
  async sendGcode(gcode: string): Promise<boolean> {
    try {
      // Formato padrão do Moonraker
      const response = await this.client.post<MoonrakerResponse>(
        '/printer/gcode/script',
        { script: gcode }
      );
      return response.status === 200;
    } catch (error: any) {
      // Se falhar com 502, tenta formato alternativo (query string)
      if (error?.response?.status === 502 || error?.response?.status === 404) {
        console.log('⚠️ Tentando formato alternativo de G-code...');
        try {
          const encoded = encodeURIComponent(gcode);
          const response = await this.client.post<MoonrakerResponse>(
            `/printer/gcode/script?script=${encoded}`
          );
          return response.status === 200;
        } catch (altError) {
          console.error('❌ Formato alternativo também falhou');
        }
      }
      console.error('❌ Erro ao enviar G-code:', error?.message || error);
      throw error;
    }
  }

  /**
   * Envia múltiplos comandos G-code
   */
  async sendGcodeLines(lines: string[]): Promise<boolean> {
    const script = lines.join('\n');
    return this.sendGcode(script);
  }

  /**
   * Obtém o status atual da impressora
   */
  async getStatus(): Promise<PrinterStatus> {
    try {
      const response = await this.client.get<MoonrakerResponse>(
        '/printer/objects/query',
        {
          params: {
            print_stats: null,
            toolhead: null,
            gcode_move: null
          }
        }
      );

      const result = response.data.result;
      const printStats = result?.status?.print_stats || {};
      const toolhead = result?.status?.toolhead || {};
      const gcodeMove = result?.status?.gcode_move || {};

      const state = printStats.state || 'unknown';
      const position = gcodeMove.gcode_position || toolhead.position || [0, 0, 0, 0];

      return {
        state,
        stateMessage: printStats.message || '',
        isReady: state === 'standby' || state === 'ready',
        isPrinting: state === 'printing',
        isPaused: state === 'paused',
        position: {
          x: position[0] || 0,
          y: position[1] || 0,
          z: position[2] || 0
        }
      };
    } catch (error) {
      console.error('❌ Erro ao obter status:', error);
      throw error;
    }
  }

  /**
   * Verifica se a impressora está conectada e respondendo
   */
  async isConnected(): Promise<boolean> {
    try {
      const response = await this.client.get('/server/info');
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }

  /**
   * Home da impressora (todos os eixos)
   */
  async home(axes: ('X' | 'Y' | 'Z')[] = ['X', 'Y', 'Z']): Promise<boolean> {
    const axesStr = axes.join(' ');
    return this.sendGcode(`G28 ${axesStr}`);
  }

  /**
   * Move para posição absoluta
   */
  async moveTo(x?: number, y?: number, z?: number, speed?: number): Promise<boolean> {
    const parts = ['G1'];
    if (x !== undefined) parts.push(`X${x.toFixed(2)}`);
    if (y !== undefined) parts.push(`Y${y.toFixed(2)}`);
    if (z !== undefined) parts.push(`Z${z.toFixed(2)}`);
    if (speed !== undefined) parts.push(`F${speed}`);
    
    return this.sendGcode(parts.join(' '));
  }

  /**
   * Define modo de posicionamento absoluto
   */
  async setAbsolutePositioning(): Promise<boolean> {
    return this.sendGcode('G90');
  }

  /**
   * Define modo de posicionamento relativo
   */
  async setRelativePositioning(): Promise<boolean> {
    return this.sendGcode('G91');
  }

  /**
   * Para a impressora de emergência
   */
  async emergencyStop(): Promise<boolean> {
    try {
      await this.client.post('/printer/emergency_stop');
      return true;
    } catch (error) {
      console.error('❌ Erro no emergency stop:', error);
      return false;
    }
  }

  /**
   * Reinicia o firmware
   */
  async restart(): Promise<boolean> {
    try {
      await this.client.post('/printer/restart');
      return true;
    } catch (error) {
      console.error('❌ Erro ao reiniciar:', error);
      return false;
    }
  }

  /**
   * Pausa o trabalho atual
   */
  async pause(): Promise<boolean> {
    return this.sendGcode('PAUSE');
  }

  /**
   * Resume o trabalho pausado
   */
  async resume(): Promise<boolean> {
    return this.sendGcode('RESUME');
  }

  /**
   * Cancela o trabalho atual
   */
  async cancel(): Promise<boolean> {
    return this.sendGcode('CANCEL_PRINT');
  }

  /**
   * Obtém informações do servidor Moonraker
   */
  async getServerInfo(): Promise<any> {
    try {
      const response = await this.client.get<MoonrakerResponse>('/server/info');
      return response.data.result;
    } catch (error) {
      console.error('❌ Erro ao obter info do servidor:', error);
      throw error;
    }
  }
}

// Instância singleton
export const moonraker = new MoonrakerClient();

export default moonraker;

