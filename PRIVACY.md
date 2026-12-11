# Política de Privacidade · Legislação Compilada do TRE-CE

**Última atualização:** 11 de dezembro de 2026

A extensão **Legislação Compilada do TRE-CE** é um projeto independente de código aberto (licença MIT), sem vínculo oficial com o Tribunal Regional Eleitoral do Ceará (TRE-CE).

## 1. Coleta de dados
Esta extensão **não coleta, não armazena em servidores externos, não vende e não compartilha** dados pessoais, histórico de navegação, textos de documentos, credenciais ou métricas de uso (zero telemetria e zero analytics).

## 2. Processamento local (*client-side*)
- **Consultas de normas:** a extensão realiza requisições HTTP diretamente do navegador do usuário para a API pública de dados abertos do TRE-CE (`https://apps.tre-ce.jus.br/tre/api/get-docs/`).
- **Cache local:** a lista pública de portarias, resoluções e provimentos é armazenada localmente no próprio navegador (`chrome.storage.local`) por até 24 horas para acelerar pesquisas e permitir uso offline.
- **Leitura de texto selecionado e inserção de links:** ocorrem estritamente sob ação explícita do usuário (ao clicar no ícone da extensão, no botão da barra do editor do SEI ou pressionar `Alt + Shift + L`), exclusivamente em memória local para filtrar a norma buscada ou inserir o hiperlink oficial no editor ativo. Nenhum texto do documento é enviado a qualquer servidor externo.

## 3. Permissões utilizadas
As permissões declaradas no `manifest.json` (`storage`, `activeTab`, `scripting`, `clipboardWrite` e hosts estritamente listados para a API do TRE-CE, editor do SEI, Google Docs e Microsoft Word Online) têm como única finalidade viabilizar a busca de normas públicas e a inserção/cópia de links clicáveis.

## 4. Código-fonte e contato
Todo o código-fonte é público e auditável em [https://github.com/luthiano/tre-ce-legislacao-compilada-linker](https://github.com/luthiano/tre-ce-legislacao-compilada-linker). Dúvidas ou relatos podem ser abertos na aba *Issues* do repositório.
