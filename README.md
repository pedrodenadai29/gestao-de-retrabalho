# Gestão de Retrabalho

**Classificação:** aplicação interna de apoio operacional · **Visibilidade recomendada:** privada · **Branch principal:** `main`

## Visão geral

Aplicação web para registrar, acompanhar e organizar solicitações de retrabalho, com fluxo de análise do PCP, implantação da Ordem de Retrabalho e retorno à produção.

## Funcionalidades

- Registro e consulta de solicitações com filtros por número, responsável, solicitante, data, setor, ordem e unidade.
- Acompanhamento das etapas: solicitação, análise do PCP, Ordem de Retrabalho e retorno à produção.
- Registro da Ordem de Retrabalho e identificação do retorno à produção.
- Prévia de solicitações recentes em interface de pasta.
- Assistente de voz para preenchimento e filtragem, conforme suporte do navegador.
- Recursos locais de visualização geográfica.

## Tecnologias e arquitetura

HTML5, CSS3 e JavaScript; localStorage/sessionStorage; Web Speech API; Web Workers e recursos geográficos locais. A persistência é local ao navegador e não sincroniza entre usuários ou dispositivos.

## Requisitos e execução

Requer navegador moderno. No Windows, execute `INICIAR-TESTE-LOCAL.bat` e acesse o endereço local apresentado.

## Dados, segurança e limitações

Esta baseline utiliza `local-storage.js` como repositório local de validação. O acesso demonstrativo não representa autenticação ou autorização corporativa. Não utilize como serviço multiusuário ou fonte oficial de produção sem backend, autenticação/autorização no servidor, persistência compartilhada, auditoria e backup.

## Estrutura principal

- `index.html`: interface e modais.
- `script.js`: formulários, filtros, workflow e interações.
- `local-storage.js`: persistência local.
- `local-units.js`: catálogo local de unidades.
- `world-geo.js`, `globe-local.js`, `globe-worker.js`: visualização geográfica.
- `style.css`: identidade visual e responsividade.

Consulte `PROJECT_CONTEXT.md` e `CHANGELOG.md`.
