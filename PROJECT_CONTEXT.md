# PROJECT_CONTEXT — Gestão de Retrabalho

## Baseline

- Fonte: pasta `facchini-gestao-de-retrabalho` do Google Drive.
- Repositório: `pedrodenadai29/gestao-de-retrabalho`.
- Interface HTML/CSS/JS com persistência local.

## Finalidade

Centralizar solicitações de retrabalho e organizar a comunicação operacional entre solicitante, PCP e produção.

## Arquitetura

- `index.html`: interface e componentes de modal.
- `script.js`: formulários, filtros, workflow, assistente de voz, implantação e atualização da interface.
- `local-storage.js`: API local `window.FacchiniLocalDB`, com criação, atualização e exclusão de solicitações.
- `local-units.js`: catálogo de unidades.
- `world-geo.js`, `globe-local.js`, `globe-worker.js`: dados e renderização geográfica.
- `style.css`: identidade visual e responsividade.

## Fluxo de negócio identificado

1. Registro da solicitação.
2. Análise pelo PCP.
3. Registro da Ordem de Retrabalho.
4. Retorno da informação à produção.

O estado do workflow é derivado da existência da Ordem de Retrabalho e do registro de visualização do retorno à produção.

## Persistência

O repositório local utiliza localStorage com chave própria e validação de esquema. A validação também confere unicidade de identificadores, números e consistência do contador antes de gravar; estados inválidos são rejeitados sem sobrescrita automática. A sessão demonstrativa utiliza sessionStorage. Os dados são locais ao navegador e não são compartilhados entre usuários.

## Limites e segurança

- Não existe sincronização centralizada nesta baseline.
- O acesso local demonstrativo não é um controle de acesso seguro.
- Não armazenar dados pessoais ou registros reais de produção no repositório.
- Para uso multiusuário, implementar backend e autorização por perfil no servidor, com banco centralizado e trilha de auditoria.
