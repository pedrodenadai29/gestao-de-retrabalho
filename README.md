# Gestão de Retrabalho

Aplicação web para registrar, acompanhar e organizar solicitações de retrabalho, com fluxo de análise do PCP, implantação da Ordem de Retrabalho e retorno à produção.

## Funcionalidades

- Registro de solicitações de retrabalho.
- Consulta de solicitações com filtros por número, responsável, solicitante, data, setor, ordem e unidade.
- Acompanhamento visual das etapas do fluxo: solicitação, análise do PCP, Ordem de Retrabalho e retorno à produção.
- Registro da Ordem de Retrabalho e identificação do retorno à produção.
- Implantação e atualização de informações operacionais.
- Prévia das solicitações recentes em uma interface de pasta.
- Assistente de voz para preenchimento de formulários e apoio à filtragem, conforme suporte do navegador.
- Visualização geográfica decorativa e recursos locais de apoio.
- Armazenamento local dos registros no navegador.

## Tecnologias

- HTML5, CSS3 e JavaScript.
- localStorage e sessionStorage.
- Web Speech API para reconhecimento de voz, quando suportado.
- Web Workers e recursos geográficos locais.
- Ícones corporativos e recursos visuais locais.

## Executar no Windows

1. Extraia o repositório.
2. Execute `INICIAR-TESTE-LOCAL.bat`.
3. Acesse o endereço local apresentado pelo inicializador.

## Persistência e limites importantes

A baseline utiliza `local-storage.js` como repositório local de validação. Os registros ficam no armazenamento do navegador e **não são sincronizados entre navegadores, usuários ou dispositivos**. O acesso local demonstrativo não representa autenticação ou autorização corporativa real.

Não utilize esta baseline como serviço multiusuário ou como fonte oficial de registros de produção sem implementar backend, autenticação, autorização no servidor, persistência compartilhada, auditoria e backup.

## Estrutura

- `index.html`: interface, modais e fluxos.
- `script.js`: regras de negócio, formulários, filtros e workflow.
- `local-storage.js`: persistência local e operações permitidas sobre solicitações.
- `style.css`: identidade visual e responsividade.
- `world-geo.js`, `globe-local.js`, `globe-worker.js`: recursos de visualização geográfica.
- `local-units.js`: catálogo local de unidades.
- `INICIAR-TESTE-LOCAL.bat`: inicialização de teste no Windows.

Consulte [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) e [CHANGELOG.md](CHANGELOG.md).
