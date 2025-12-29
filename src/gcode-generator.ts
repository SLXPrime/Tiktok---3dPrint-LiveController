/**
 * Gerador de G-code para desenho de barras de progresso
 * Linhas verticais que crescem horizontalmente (como barras de progresso)
 */

import config, { countries, CountryConfig } from './config';
import { getTextSegments } from './letter-font';

export interface Point {
  x: number;
  y: number;
}

export interface CountryDrawState {
  countryId: string;
  linesDrawn: number;
  startY: number;      // Y inferior da faixa do país
  endY: number;        // Y superior da faixa do país
  barStartX: number;   // X onde começam as linhas de progresso
  codeDrawn: boolean;  // Se o código do país (BR, US, etc) já foi desenhado
}

/**
 * Classe para gerar G-code de barras de progresso com linhas verticais
 */
export class GcodeGenerator {
  private paperWidth: number;
  private paperHeight: number;
  private offsetX: number;
  private offsetY: number;
  private drawSpeed: number;
  private travelSpeed: number;
  private penUp: number;
  private penDown: number;
  private maxLinesPerCountry: number;
  private restX: number;
  private restY: number;
  private restEnabled: boolean;

  // Configurações do layout
  private rectWidth: number = 30;       // Largura da área do código do país (mm)
  private gapAfterRect: number = 5;     // Espaço após o código (mm)
  private lineSpacing: number = 2;      // Espaço entre linhas verticais (mm)
  private verticalPadding: number = 0;  // Margem vertical dentro da faixa (mm)
  private countrySpacing: number = 3;   // Espaço entre faixas de países (mm)
  private letterSpacing: number = 1;    // Espaço entre letras do código (mm)
  private minCharHeight: number = 8;    // Altura MÍNIMA das letras (mm)

  // Estado de desenho por país
  private countryStates: Map<string, CountryDrawState> = new Map();

  constructor() {
    const { paper, motion, lines } = config;
    
    this.paperWidth = paper.width - paper.marginLeft - paper.marginRight;
    this.paperHeight = paper.height - paper.marginTop - paper.marginBottom;
    this.offsetX = paper.offsetX + paper.marginLeft;
    this.offsetY = paper.offsetY + paper.marginBottom;
    this.drawSpeed = motion.drawSpeed;
    this.travelSpeed = motion.travelSpeed;
    this.penUp = motion.penUpHeight;
    this.penDown = motion.penDownHeight;
    this.maxLinesPerCountry = lines.maxPerCountry;
    
    // Posição de repouso
    this.restX = motion.restPosition?.x || 220;
    this.restY = motion.restPosition?.y || 220;
    this.restEnabled = motion.restPosition?.enabled ?? true;

    console.log('🔧 GcodeGenerator inicializado:');
    console.log(`   offsetX: ${this.offsetX}mm (config: offsetX=${paper.offsetX}, marginLeft=${paper.marginLeft})`);
    console.log(`   offsetY: ${this.offsetY}mm (config: offsetY=${paper.offsetY}, marginBottom=${paper.marginBottom})`);
    console.log(`   rectWidth: ${this.rectWidth}mm, gapAfterRect: ${this.gapAfterRect}mm`);
    console.log(`   Retângulo começa em X=${this.offsetX}mm`);
    console.log(`   Barras começam em X=${this.offsetX + this.rectWidth + this.gapAfterRect}mm`);

    this.initializeCountryStates();
  }

  /**
   * Inicializa os estados de desenho para cada país
   */
  private initializeCountryStates(): void {
    const numCountries = countries.length;
    const totalSpacing = this.countrySpacing * (numCountries - 1);
    const heightPerCountry = (this.paperHeight - totalSpacing) / numCountries;

    console.log(`📏 Layout: ${numCountries} países, ${heightPerCountry.toFixed(1)}mm por país`);

    countries.forEach((country, index) => {
      const startY = this.offsetY + (index * (heightPerCountry + this.countrySpacing));
      const endY = startY + heightPerCountry;
      const barStartX = this.offsetX + this.rectWidth + this.gapAfterRect;

      this.countryStates.set(country.id, {
        countryId: country.id,
        linesDrawn: 0,
        startY,
        endY,
        barStartX,
        codeDrawn: false
      });

      console.log(`  ${country.flag} ${country.code}: Y=${startY.toFixed(1)}-${endY.toFixed(1)}, barStartX=${barStartX.toFixed(1)}`);
    });
  }

  /**
   * Reseta o estado de todos os países
   */
  resetAllStates(): void {
    console.log('🔄 Resetando estados de todos os países');
    this.initializeCountryStates();
  }

  /**
   * Reseta o estado de um país específico
   */
  resetCountryState(countryId: string): void {
    const existing = this.countryStates.get(countryId);
    if (existing) {
      existing.linesDrawn = 0;
      existing.codeDrawn = false;
      console.log(`🔄 Reset: ${countryId}`);
    }
  }

  /**
   * Obtém o estado atual de um país
   */
  getCountryState(countryId: string): CountryDrawState | undefined {
    return this.countryStates.get(countryId);
  }

  /**
   * Obtém estados de todos os países
   */
  getAllCountryStates(): CountryDrawState[] {
    return Array.from(this.countryStates.values());
  }

  /**
   * Gera G-code de inicialização
   */
  generateInitGcode(): string[] {
    return [
      '; === TikTok Plotter Live - Inicialização ===',
      'G28 ; Home todos os eixos primeiro',
      'G90 ; Posicionamento absoluto',
      'G21 ; Unidades em milímetros',
      `G1 Z${this.penUp} F${this.travelSpeed} ; Levanta caneta`,
      `G1 X${this.offsetX} Y${this.offsetY} F${this.travelSpeed} ; Move para origem`,
      '; === Pronto para desenhar ==='
    ];
  }

  /**
   * Gera G-code para levantar a caneta
   */
  private penUpGcode(): string {
    return `G1 Z${this.penUp} F${this.travelSpeed}`;
  }

  /**
   * Gera G-code para abaixar a caneta
   */
  private penDownGcode(): string {
    return `G1 Z${this.penDown} F${Math.round(this.travelSpeed / 2)}`;
  }

  /**
   * Gera G-code para ir à posição de repouso (mesa frente, cabeça direita)
   * Método PÚBLICO - chamado pelo controller quando a fila esvazia
   */
  generateRestPosition(): string[] {
    if (!this.restEnabled) return [];
    console.log(`🏠 Gerando G-code para posição de repouso: X=${this.restX}, Y=${this.restY}`);
    return [
      '; === Movendo para posição de repouso ===',
      this.penUpGcode(),
      `G1 X${this.restX} Y${this.restY} F${this.travelSpeed}`,
      '; === Em repouso, aguardando próximo presente ==='
    ];
  }

  /**
   * Verifica se a posição de repouso está habilitada
   */
  isRestEnabled(): boolean {
    return this.restEnabled;
  }

  /**
   * Gera G-code para desenhar um retângulo (apenas contorno)
   */
  private drawRectangle(x: number, y: number, width: number, height: number): string[] {
    return [
      this.penUpGcode(),
      `G1 X${x.toFixed(2)} Y${y.toFixed(2)} F${this.travelSpeed}`,
      this.penDownGcode(),
      `G1 X${(x + width).toFixed(2)} Y${y.toFixed(2)} F${this.drawSpeed}`,
      `G1 X${(x + width).toFixed(2)} Y${(y + height).toFixed(2)} F${this.drawSpeed}`,
      `G1 X${x.toFixed(2)} Y${(y + height).toFixed(2)} F${this.drawSpeed}`,
      `G1 X${x.toFixed(2)} Y${y.toFixed(2)} F${this.drawSpeed}`,
      this.penUpGcode()
    ];
  }

  /**
   * Gera G-code para desenhar texto (código do país)
   */
  private drawText(text: string, x: number, y: number, charWidth: number, charHeight: number): string[] {
    // Usa letterSpacing para espaçar mais as letras
    const segments = getTextSegments(text, x, y, charWidth, charHeight, this.letterSpacing);
    const lines: string[] = [];

    for (const seg of segments) {
      lines.push(
        this.penUpGcode(),
        `G1 X${seg.x1.toFixed(2)} Y${seg.y1.toFixed(2)} F${this.travelSpeed}`,
        this.penDownGcode(),
        `G1 X${seg.x2.toFixed(2)} Y${seg.y2.toFixed(2)} F${this.drawSpeed}`
      );
    }
    
    lines.push(this.penUpGcode());
    return lines;
  }

  /**
   * Gera G-code para desenhar uma linha vertical
   */
  private drawVerticalLine(x: number, y1: number, y2: number): string[] {
    return [
      this.penUpGcode(),
      `G1 X${x.toFixed(2)} Y${y1.toFixed(2)} F${this.travelSpeed}`,
      this.penDownGcode(),
      `G1 X${x.toFixed(2)} Y${y2.toFixed(2)} F${this.drawSpeed}`,
      this.penUpGcode()
    ];
  }

  /**
   * Gera G-code para desenhar uma linha vertical de progresso para um país
   * Retorna null se o país já atingiu o máximo de linhas
   */
  generateCountryLine(countryId: string): string[] | null {
    const state = this.countryStates.get(countryId);
    if (!state) {
      console.error(`❌ País não encontrado: ${countryId}`);
      return null;
    }

    if (state.linesDrawn >= this.maxLinesPerCountry) {
      console.log(`⚠️ ${countryId} já atingiu o máximo de ${this.maxLinesPerCountry} linhas`);
      return null;
    }

    const country = countries.find(c => c.id === countryId);
    const countryName = country?.name || countryId;
    const flag = country?.flag || '';

    // Calcula posição da linha vertical ANTES de incrementar
    const lineX = state.barStartX + (state.linesDrawn * this.lineSpacing);
    const lineStartY = state.startY + this.verticalPadding;
    const lineEndY = state.endY - this.verticalPadding;

    // Verifica se ainda cabe no papel
    const maxX = this.offsetX + this.paperWidth;
    if (lineX > maxX) {
      console.log(`⚠️ ${countryId} atingiu o limite do papel em X=${lineX.toFixed(1)}`);
      return null;
    }

    const lines: string[] = [];

    // Se é a primeira linha E o código ainda não foi desenhado
    if (state.linesDrawn === 0 && !state.codeDrawn) {
      const countryCode = country?.code || countryId.substring(0, 2).toUpperCase();
      
      const textX = this.offsetX;
      const textY = state.startY + this.verticalPadding;
      // Altura das letras = altura disponível na faixa (nunca ultrapassa)
      const textHeight = (state.endY - state.startY) - (2 * this.verticalPadding);
      const charWidth = textHeight * 0.6;  // Proporção 60% largura/altura

      console.log(`🏳️ Desenhando código "${countryCode}" para ${flag} ${countryName}`);
      console.log(`   Dimensões: charWidth=${charWidth.toFixed(1)}mm, charHeight=${textHeight.toFixed(1)}mm, spacing=${this.letterSpacing}mm`);

      lines.push(`; === ${flag} ${countryName} - Código "${countryCode}" ===`);
      lines.push(...this.drawText(countryCode, textX, textY, charWidth, textHeight));
      
      state.codeDrawn = true;
    }

    // Incrementa contador DEPOIS de calcular posição
    state.linesDrawn++;

    console.log(`📊 ${flag} ${countryName}: Linha ${state.linesDrawn}/${this.maxLinesPerCountry} em X=${lineX.toFixed(1)}`);

    // Desenha a linha vertical
    lines.push(`; === ${flag} ${countryName} - Barra ${state.linesDrawn}/${this.maxLinesPerCountry} ===`);
    lines.push(...this.drawVerticalLine(lineX, lineStartY, lineEndY));

    // NÃO vai para repouso aqui - o controller decide quando ir

    return lines;
  }

  /**
   * Gera G-code para múltiplas linhas de um país
   */
  generateCountryLines(countryId: string, count: number): string[] {
    const lines: string[] = [];
    
    for (let i = 0; i < count; i++) {
      const lineGcode = this.generateCountryLine(countryId);
      if (lineGcode) {
        lines.push(...lineGcode);
      } else {
        break;
      }
    }

    return lines;
  }

  /**
   * Gera G-code para finalização
   */
  generateFinishGcode(): string[] {
    return [
      '; === Finalizando ===',
      this.penUpGcode(),
      `G1 X0 Y0 F${this.travelSpeed}`,
      '; === Concluído ==='
    ];
  }

  /**
   * Gera G-code para teste de caneta
   */
  generatePenTest(): string[] {
    const testX = this.offsetX + 30;
    const testY = this.offsetY + 30;
    
    return [
      '; === Teste de Caneta ===',
      'G28',
      'G90',
      'G21',
      this.penUpGcode(),
      // Desenha 3 linhas verticais de teste
      `G1 X${testX} Y${testY} F${this.travelSpeed}`,
      this.penDownGcode(),
      `G1 X${testX} Y${testY + 30} F${this.drawSpeed}`,
      this.penUpGcode(),
      `G1 X${testX + 5} Y${testY} F${this.travelSpeed}`,
      this.penDownGcode(),
      `G1 X${testX + 5} Y${testY + 30} F${this.drawSpeed}`,
      this.penUpGcode(),
      `G1 X${testX + 10} Y${testY} F${this.travelSpeed}`,
      this.penDownGcode(),
      `G1 X${testX + 10} Y${testY + 30} F${this.drawSpeed}`,
      this.penUpGcode(),
      // Desenha um retângulo de teste
      ...this.drawRectangle(testX + 20, testY, 15, 30),
      `G1 X0 Y0 F${this.travelSpeed}`,
      '; === Teste Concluído ==='
    ];
  }

  /**
   * Gera G-code para desenhar todos os códigos dos países (grid inicial)
   */
  generateAllCodes(): string[] {
    const lines: string[] = ['; === Desenhando todos os códigos dos países ==='];

    countries.forEach((country) => {
      const state = this.countryStates.get(country.id);
      if (!state || state.codeDrawn) return;

      const textX = this.offsetX;
      const textY = state.startY + this.verticalPadding;
      // Altura das letras = altura disponível na faixa (nunca ultrapassa)
      const textHeight = (state.endY - state.startY) - (2 * this.verticalPadding);
      const charWidth = textHeight * 0.6;  // Proporção 60% largura/altura

      console.log(`🏳️ ${country.flag} ${country.code}: ${charWidth.toFixed(1)}x${textHeight.toFixed(1)}mm`);
      lines.push(`; ${country.flag} ${country.name} - "${country.code}"`);
      lines.push(...this.drawText(country.code, textX, textY, charWidth, textHeight));
      
      state.codeDrawn = true;
    });

    return lines;
  }

  /**
   * Exporta o estado atual para JSON
   */
  exportState(): Record<string, CountryDrawState> {
    const state: Record<string, CountryDrawState> = {};
    this.countryStates.forEach((value, key) => {
      state[key] = { ...value };
    });
    return state;
  }

  /**
   * Importa estado de JSON
   */
  importState(state: Record<string, CountryDrawState>): void {
    Object.entries(state).forEach(([key, value]) => {
      if (this.countryStates.has(key)) {
        this.countryStates.set(key, { ...value });
      }
    });
  }

  /**
   * Obtém configurações do layout para a interface
   */
  getLayoutConfig() {
    return {
      paperWidth: this.paperWidth,
      paperHeight: this.paperHeight,
      offsetX: this.offsetX,
      offsetY: this.offsetY,
      rectWidth: this.rectWidth,
      gapAfterRect: this.gapAfterRect,
      lineSpacing: this.lineSpacing,
      verticalPadding: this.verticalPadding,
      countrySpacing: this.countrySpacing,
      maxLinesPerCountry: this.maxLinesPerCountry
    };
  }
}

// Instância singleton
export const gcodeGenerator = new GcodeGenerator();

export default gcodeGenerator;
