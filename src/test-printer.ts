/**
 * Script de teste para a impressora
 * Execute: npx ts-node src/test-printer.ts
 */

import { moonraker } from './moonraker';
import { gcodeGenerator } from './gcode-generator';
import config from './config';

async function testConnection() {
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║         🧪 Teste de Conexão - Moonraker                    ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');

  console.log(`📡 Tentando conectar em: ${config.moonraker.host}:${config.moonraker.port}`);
  console.log('');

  const connected = await moonraker.isConnected();
  
  if (!connected) {
    console.log('❌ Não foi possível conectar à impressora!');
    console.log('');
    console.log('Verifique:');
    console.log('  1. A impressora está ligada?');
    console.log('  2. O IP está correto? (Edite src/config.ts)');
    console.log('  3. Moonraker está rodando?');
    console.log('  4. Você está na mesma rede?');
    console.log('');
    return false;
  }

  console.log('✅ Conectado com sucesso!');
  console.log('');

  try {
    const serverInfo = await moonraker.getServerInfo();
    console.log('📋 Informações do Servidor:');
    console.log(`   Versão: ${serverInfo.klippy_state}`);
    console.log('');

    const status = await moonraker.getStatus();
    console.log('🖨️ Status da Impressora:');
    console.log(`   Estado: ${status.state}`);
    console.log(`   Pronta: ${status.isReady ? 'Sim' : 'Não'}`);
    console.log(`   Imprimindo: ${status.isPrinting ? 'Sim' : 'Não'}`);
    console.log(`   Posição: X=${status.position.x.toFixed(1)} Y=${status.position.y.toFixed(1)} Z=${status.position.z.toFixed(1)}`);
    console.log('');

    return true;
  } catch (error) {
    console.error('❌ Erro ao obter informações:', error);
    return false;
  }
}

async function testPenMovement() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║         🖊️ Teste de Movimento da Caneta                   ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');

  console.log('⚠️  ATENÇÃO: A impressora vai se mover!');
  console.log('   Certifique-se de que:');
  console.log('   - A área está livre de obstáculos');
  console.log('   - O papel está posicionado corretamente');
  console.log('   - A caneta está instalada');
  console.log('');

  // Aguarda confirmação
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise<boolean>((resolve) => {
    rl.question('Pressione ENTER para continuar ou CTRL+C para cancelar... ', async () => {
      rl.close();

      try {
        console.log('');
        console.log('🏠 Executando Home...');
        await moonraker.home();
        await delay(2000);

        console.log('📐 Gerando G-code de teste...');
        const testGcode = gcodeGenerator.generatePenTest();
        
        console.log('🖊️ Enviando comandos...');
        console.log('');
        testGcode.forEach(line => {
          if (!line.startsWith(';')) {
            console.log(`   ${line}`);
          }
        });
        console.log('');

        await moonraker.sendGcodeLines(testGcode);

        console.log('✅ Teste de caneta concluído!');
        console.log('   Verifique se um quadrado foi desenhado no papel.');
        console.log('');
        resolve(true);

      } catch (error) {
        console.error('❌ Erro no teste:', error);
        resolve(false);
      }
    });
  });
}

async function testCountryLine() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║         🌍 Teste de Linha por País                         ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');

  try {
    console.log('🇧🇷 Gerando linha para o Brasil...');
    const lineGcode = gcodeGenerator.generateCountryLine('brazil');
    
    if (!lineGcode) {
      console.log('❌ Não foi possível gerar a linha');
      return false;
    }

    console.log('📝 G-code gerado:');
    lineGcode.forEach(line => {
      console.log(`   ${line}`);
    });
    console.log('');

    console.log('📤 Enviando para a impressora...');
    await moonraker.sendGcodeLines(lineGcode);

    console.log('✅ Linha desenhada!');
    console.log('');

    return true;
  } catch (error) {
    console.error('❌ Erro:', error);
    return false;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ==================== Main ====================

async function main() {
  console.clear();
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║                                                            ║');
  console.log('║   🎨 TikTok Plotter Live - Teste da Impressora             ║');
  console.log('║                                                            ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');

  // Teste de conexão
  const connected = await testConnection();
  if (!connected) {
    process.exit(1);
  }

  // Menu de testes
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const showMenu = () => {
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('');
    console.log('Escolha um teste:');
    console.log('');
    console.log('  1. Testar movimento da caneta (quadrado)');
    console.log('  2. Desenhar linha de teste (Brasil)');
    console.log('  3. Home da impressora');
    console.log('  4. Verificar status');
    console.log('  5. Enviar G-code manual');
    console.log('  0. Sair');
    console.log('');
  };

  const askQuestion = () => {
    showMenu();
    rl.question('Opção: ', async (answer: string) => {
      console.log('');

      switch (answer.trim()) {
        case '1':
          await testPenMovement();
          break;

        case '2':
          await testCountryLine();
          break;

        case '3':
          console.log('🏠 Executando Home...');
          await moonraker.home();
          console.log('✅ Home concluído!');
          break;

        case '4':
          await testConnection();
          break;

        case '5':
          rl.question('Digite o G-code: ', async (gcode: string) => {
            if (gcode.trim()) {
              console.log('📤 Enviando...');
              await moonraker.sendGcode(gcode);
              console.log('✅ Enviado!');
            }
            askQuestion();
          });
          return;

        case '0':
          console.log('👋 Até mais!');
          rl.close();
          process.exit(0);

        default:
          console.log('❌ Opção inválida');
      }

      askQuestion();
    });
  };

  askQuestion();
}

main().catch(console.error);

