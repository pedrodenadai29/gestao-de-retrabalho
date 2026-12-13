# Gestão de Retrabalho

**Demonstração:** Aplicação web local com dados sintéticos.

**Validações:** [GitHub Actions](https://github.com/pedrodenadai29/gestao-de-retrabalho/actions)

## Visão geral

Aplicação web de portfólio para registrar, acompanhar e organizar solicitações de retrabalho, com fluxo de análise, implantação da ordem e retorno à produção.

## Demonstração visual

![Prévia real da aplicação](docs/demo-preview.jpg)

Tela inicial da demonstração local, sem registros operacionais.

## Funcionalidades

- Registro, consulta, filtros e acompanhamento de solicitações.
- Fluxo de análise, implantação da ordem e retorno à produção.
- Assistente de voz para preenchimento e filtragem, conforme suporte do navegador.
- Visualização geográfica e catálogo de unidades de demonstração.
- Persistência local no navegador para avaliação individual.

## Tecnologias e arquitetura

HTML5, CSS3 e JavaScript; localStorage/sessionStorage; Web Speech API; Web Workers e recursos geográficos locais. Não há backend ou sincronização multiusuário nesta versão pública.

## Execução

No Windows, execute `INICIAR-TESTE-LOCAL.bat`. O servidor é limitado a `127.0.0.1`.

## Dados e segurança

O catálogo de unidades e responsáveis publicado neste repositório é sintético. Não inclua nomes de colaboradores, códigos internos, solicitações reais, ordens de produção ou dados corporativos. A autenticação demonstrativa no navegador não equivale a controle de acesso seguro e não deve ser utilizada como sistema oficial.

## Estrutura principal

- `index.html`: interface e modais.
- `script.js`: formulários, filtros, workflow e interações.
- `local-storage.js`: persistência local.
- `local-units.js`: unidades fictícias para demonstração.
- `world-geo.js`, `globe-local.js`, `globe-worker.js`: visualização geográfica.
- `style.css`: identidade visual e responsividade.

Consulte `PROJECT_CONTEXT.md` e `CHANGELOG.md` para o histórico técnico.
