/**
 * Configurações da aplicação TikTok Plotter Live
 */

export interface Config {
  // Moonraker (Impressora 3D)
  moonraker: {
    host: string;
    port: number;
    baseUrl: string;
  };

  // TikTok
  tiktok: {
    username: string;
  };

  // Servidor
  server: {
    port: number;
  };

  // Área de desenho (papel em mm)
  paper: {
    width: number;
    height: number;
    offsetX: number;
    offsetY: number;
    marginTop: number;
    marginBottom: number;
    marginLeft: number;
    marginRight: number;
  };

  // Configurações de movimento
  motion: {
    drawSpeed: number;      // mm/min
    travelSpeed: number;    // mm/min
    penUpHeight: number;    // mm
    penDownHeight: number;  // mm
    restPosition?: {
      x: number;            // X da posição de repouso (cabeça à direita)
      y: number;            // Y da posição de repouso (mesa à frente)
      enabled: boolean;     // Se deve ir para repouso após cada linha
    };
  };

  // Configurações de linhas por país
  lines: {
    maxPerCountry: number;  // Quantidade máxima de linhas por país
    spacing: number;        // Espaçamento entre linhas de países diferentes (mm)
    thickness: number;      // "Espessura" visual da linha (múltiplas passadas)
  };
}

// Configuração padrão - EDITE AQUI
export const config: Config = {
  moonraker: {
    host: process.env.MOONRAKER_HOST || '192.168.0.149',
    port: parseInt(process.env.MOONRAKER_PORT || '4409'),
    get baseUrl() {
      return `http://${this.host}:${this.port}`;
    }
  },

  tiktok: {
    username: process.env.TIKTOK_USERNAME || 'hina_0u0'
  },

  server: {
    port: parseInt(process.env.SERVER_PORT || '3000')
  },

  paper: {
    width: 200,      // Largura útil do papel (mm)
    height: 200,     // Altura útil do papel (mm)
    offsetX: -10,    // Offset X negativo para começar mais à esquerda
    offsetY: 5,      // Offset Y da origem (mm)
    marginTop: 20,
    marginBottom: 40,
    marginLeft: 0,   // Margem mínima à esquerda
    marginRight: 50
  },

  motion: {
    drawSpeed: 5000,      // Velocidade de desenho (mm/min)
    travelSpeed: 8000,    // Velocidade de deslocamento (mm/min)
    penUpHeight: 5,       // Altura com caneta levantada (mm)
    penDownHeight: 0,     // Altura com caneta abaixada (mm)
    restPosition: {
      x: 220,             // X máximo - cabeça toda à direita
      y: 220,             // Y máximo - mesa toda para frente
      enabled: true       // Ativar movimento para posição de repouso
    }
  },

  lines: {
    maxPerCountry: 50,    // Máximo de linhas por país
    spacing: 8,           // Espaçamento entre seções de países (mm)
    thickness: 1          // Linhas simples
  }
};

/**
 * Lista de países com suas configurações
 * Cada país ocupa uma "faixa" horizontal do papel
 */
export interface CountryConfig {
  id: string;
  code: string;         // Código de 2 letras (BR, US, etc) - desenhado no papel
  name: string;
  nameEn: string;
  flag: string;
  color: string;        // Cor para exibição na interface
  giftNames: string[];  // Nomes de presentes do TikTok mapeados para este país
}

export const countries: CountryConfig[] = [
  {
    id: 'brazil',
    code: 'BR',
    name: 'Brasil',
    nameEn: 'Brazil',
    flag: '🇧🇷',
    color: '#009c3b',
    giftNames: ['Rose']
  },
  {
    id: 'argentina',
    code: 'AR',
    name: 'Argentina',
    nameEn: 'Argentina',
    flag: '🇦🇷',
    color: '#74acdf',
    giftNames: ['TikTok']
  },
  {
    id: 'mexico',
    code: 'MX',
    name: 'México',
    nameEn: 'Mexico',
    flag: '🇲🇽',
    color: '#006847',
    giftNames: ['GG']
  },
  {
    id: 'usa',
    code: 'US',
    name: 'Estados Unidos',
    nameEn: 'United States',
    flag: '🇺🇸',
    color: '#3c3b6e',
    giftNames: ['Ice Cream']
  },
  {
    id: 'portugal',
    code: 'PT',
    name: 'Portugal',
    nameEn: 'Portugal',
    flag: '🇵🇹',
    color: '#006600',
    giftNames: ["You're awesome"]
  },
  {
    id: 'spain',
    code: 'ES',
    name: 'Espanha',
    nameEn: 'Spain',
    flag: '🇪🇸',
    color: '#c60b1e',
    giftNames: ['Chilli']
  },
  {
    id: 'france',
    code: 'FR',
    name: 'França',
    nameEn: 'France',
    flag: '🇫🇷',
    color: '#0055a4',
    giftNames:['Love you so much']
  },
  {
    id: 'italy',
    code: 'IT',
    name: 'Itália',
    nameEn: 'Italy',
    flag: '🇮🇹',
    color: '#008c45',
    giftNames: ['glowstick']
  },
  {
    id: 'japan',
    code: 'JP',
    name: 'Japão',
    nameEn: 'Japan',
    flag: '🇯🇵',
    color: '#bc002d',
    giftNames: ['Cake Slice']
  },
  {
    id: 'southkorea',
    code: 'KR',
    name: 'Coreia do Sul',
    nameEn: 'South Korea',
    flag: '🇰🇷',
    color: '#003478',
    giftNames: ["I'm Ready!"]
  },
  {
    id: 'peru',
    code: 'PE',
    name: 'Peru',
    nameEn: 'Peru',
    flag: '🇵🇪',
    color: '#d91023',
    giftNames: ['Heart']
  },
  {
    id: 'chile',
    code: 'CL',
    name: 'Chile',
    nameEn: 'Chile',
    flag: '🇨🇱',
    color: '#0039a6',
    giftNames: ['White Rose']
  },
  {
    id: 'paraguay',
    code: 'PY',
    name: 'Paraguai',
    nameEn: 'Paraguay',
    flag: '🇵🇾',
    color: '#0038a8',
    giftNames: ['Go Popular']
  }
];

/**
 * Mapeamento de nomes de presentes do TikTok para países
 * Use os nomes EXATOS como aparecem no TikTok (case-insensitive)
 */
export const giftMapping: Record<string, string> = {
  // Formato: 'giftName': 'countryId'
  
  // Brasil
  'Rose': 'brazil',
  
  // Argentina
  'TikTok': 'argentina',
  
  // México
  'GG': 'mexico',
  
  // Estados Unidos
  'Ice Cream': 'usa',
  
  // Portugal
  "You're awesome": 'portugal',
  
  // Espanha
  'Chilli': 'spain',
  
  // França
  'Love you so much': 'france',
  
  // Itália
  'glowstick': 'italy',
  
  // Japão
  'Cake Slice': 'japan',
  
  // Coreia do Sul
  "I'm Ready!": 'southkorea',
  
  // Peru
  'GOAT': 'peru',
  
  // Chile
  'White Rose': 'chile',
  
  // Paraguai
  'Go Popular': 'paraguay'
};

export default config;

