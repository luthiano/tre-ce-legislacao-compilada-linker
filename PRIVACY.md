# Política de Privacidade · Legislação Compilada do TRE-CE

**Última atualização:** 18 de dezembro de 2026

A extensão **Legislação Compilada do TRE-CE** é um projeto independente de código aberto (licença MIT), sem vínculo oficial com o Tribunal Regional Eleitoral do Ceará (TRE-CE).

## 1. Coleta de dados
Esta extensão **não coleta, não armazena em servidores externos, não vende e não compartilha** dados pessoais, histórico de navegação, textos de documentos, credenciais ou métricas de uso (zero telemetria e zero analytics).

## 2. Processamento local (*client-side*)
- **Consultas de normas:** a extensão realiza requisições HTTP diretamente do navegador do usuário para a API pública de dados abertos do TRE-CE (`https://apps.tre-ce.jus.br/tre/api/get-docs/`).
- **Cache local e normas favoritas:** a lista pública de portarias, resoluções e provimentos é armazenada localmente no navegador (`chrome.storage.local`) por até 24 horas. As normas marcadas como favoritas pelo usuário são salvas exclusivamente no armazenamento do próprio navegador (`chrome.storage.sync`, com fallback automático para `chrome.storage.local`).
- **Leitura no painel lateral:** o painel lateral (`sidePanel`) carrega diretamente as páginas públicas oficiais de `https://www.tre-ce.jus.br/legislacao/compilada/`, utilizando regras declarativas locais (`declarativeNetRequestWithHostAccess`) restritas ao quadro da própria extensão.
- **Leitura de texto selecionado e inserção de links:** ocorrem estritamente sob ação explícita do usuário (ao clicar no ícone da extensão, no botão da barra do editor do SEI ou pressionar `Alt + Shift + L`), exclusivamente em memória local para filtrar a norma buscada ou inserir o hiperlink oficial no editor ativo (incluindo SEI, Microsoft 365 Copilot, Google Docs e Word Online). A inserção direta é automaticamente desativada em `https://adm.justicaeleitoral.jus.br/*`. Nenhum texto do documento é enviado a qualquer servidor externo.

## 3. Permissões utilizadas
As permissões declaradas no `manifest.json` (`storage`, `activeTab`, `scripting`, `clipboardWrite`, `sidePanel`, `declarativeNetRequestWithHostAccess`, `contextMenus` e hosts estritamente listados para a API/portal do TRE-CE, editor do SEI, Google Docs, Microsoft Word Online e Microsoft 365 Copilot) têm como única finalidade viabilizar a busca, favoritos, leitura lateral de normas públicas e a inserção/cópia de links clicáveis.

## 4. Código-fonte e contato
Todo o código-fonte é público e auditável em [https://github.com/luthiano/tre-ce-legislacao-compilada-linker](https://github.com/luthiano/tre-ce-legislacao-compilada-linker). Dúvidas ou relatos podem ser abertos na aba *Issues* do repositório.
