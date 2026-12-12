/* Integracao exclusivamente local. Dados e permissoes nao sao sincronizados entre navegadores. */
const localDB = window.FacchiniLocalDB;
if (!localDB) throw new Error('O arquivo local-storage.js nao foi carregado.');

/* ──────────────────────────────────────────────
   ESTADO GLOBAL
────────────────────────────────────────────── */
let unitsDatabase = {};
let allSolicitations = [];
let allImplantarSolicitations = [];
let selectedImplantarId = null;
let currentUser = null;
let currentProfile = null;
let speechRecognition = null;
let voiceListening = false;
let voiceSessionActive = false;
let activeVoiceSection = null;
let voiceSectionTargets = [];
let voiceTargetIndex = -1;
let voiceSilenceTimer = null;
let voiceRestartTimer = null;
let lastVoiceField = null;
const voiceResumeIndex = {};
const VOICE_SILENCE_MS = 22000;
let filterSpeechRecognition = null;
let filterVoiceListening = false;
let filterVoiceSessionActive = false;
let filterVoiceTargets = [];
let filterVoiceIndex = -1;
let filterVoiceSilenceTimer = null;
let filterVoiceRestartTimer = null;
let lastFilterVoiceField = null;
const FILTER_VOICE_SILENCE_MS = 22000;
let submissionInProgress = false;
/* ──────────────────────────────────────────────
   RESTAURA SESSÃO
────────────────────────────────────────────── */
async function restoreCurrentSession() {
  try {
    const raw=window.sessionStorage.getItem('facchini_pcp_session');
    if(!raw)return;
    const saved=JSON.parse(raw);
    if(saved?.id!=='local-admin'||saved?.login!=='admin')throw new Error('Sessao local invalida.');
    currentUser={id:'local-admin',login:'admin',email:'admin'};
    currentProfile={id:'local-admin',login:'admin',nome:'Administrador',
      email:'admin',ativo:true,cargo:'Administrador',unidades:[]};
    const badge=document.getElementById('implantarUserBadge');
    const name=document.getElementById('implantarUserName');
    if(badge&&name){name.textContent=currentProfile.nome;badge.style.display='flex';}
  }catch(error){
    window.sessionStorage.removeItem('facchini_pcp_session');
    currentUser=null;currentProfile=null;
  }
}

/* ──────────────────────────────────────────────
   INICIALIZAÇÃO
────────────────────────────────────────────── */
/* O background cartografico e carregado depois do primeiro paint para nao disputar
 * a thread principal com a abertura da interface. */
scheduleHeavyTransportBackground();
document.addEventListener(
    'DOMContentLoaded',
    async () => {
        initStrictNumericInputs();
        initDeviceStatusBar();
        initSystemInfoPopover();
        initVoiceAssistant();
        initFilterVoiceAssistant();
        await restoreCurrentSession();
        /* Unidades e preview sao independentes e podem carregar em paralelo. */
        await Promise.all([
            loadUnitsDatabase(),
            loadFolderSolicitationPreview()
        ]);
    }
);
  /* ══════════════════════════════════════════════════
     SISTEMA DE MODAL
  ══════════════════════════════════════════════════ */
  function setHeavyTransportPerformancePaused(paused) {
    // Modal aberto ou aba oculta: interromper a renderizacao decorativa do globo.
    const shouldPause = Boolean(paused) || document.hidden;
    document.body.classList.toggle('heavy-transport-performance-paused', shouldPause);
    if (typeof window.__setHeavyTransportMotionPaused === 'function') {
        window.__setHeavyTransportMotionPaused(shouldPause);
    }
  }
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === 'formModal') {
        setCurrentDate();
        const loading = document.getElementById('loadingIndicator');
        const btnSubmit = document.querySelector('#formModal .btn-primary');
        if (loading) loading.style.display = 'none';
        if (btnSubmit) btnSubmit.disabled = false;
    }
    el.setAttribute('aria-hidden', 'false');
    el.classList.add('show');
    document.body.style.overflow = 'hidden';
    setHeavyTransportPerformancePaused(true);
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === 'formModal' && submissionInProgress) return;
    el.classList.remove('show');
    el.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal.show')) {
        document.body.style.overflow = '';
        setHeavyTransportPerformancePaused(false);
    }
    if (id === 'formModal') window.setTimeout(() => { if (!el.classList.contains('show')) resetForm(); }, 170);
    if (id === 'listModal') stopFilterVoiceSession('', true);
    if (id === 'formModal') stopSectionVoiceSession('', true);
  }
  function resetForm() {
    stopSectionVoiceSession('', true);
    lastVoiceField = null;
    Object.keys(voiceResumeIndex).forEach(key => delete voiceResumeIndex[key]);
    const form = document.getElementById('retrabalhForm');
    const unitAlert = document.getElementById('unitAlert');
    const outrosField = document.getElementById('outrosField');
    const alertContainer = document.getElementById('alertContainer');
    const loading = document.getElementById('loadingIndicator');
    const btnSubmit = document.querySelector('#formModal .btn-primary');
    if (form) { form.reset(); form.querySelectorAll('.voice-preselected').forEach(item => item.classList.remove('voice-preselected')); }
    if (unitAlert) unitAlert.classList.remove('show');
    if (outrosField) outrosField.style.display = 'none';
    if (alertContainer) alertContainer.innerHTML = '';
    if (loading) loading.style.display = 'none';
    if (btnSubmit) btnSubmit.disabled = false;
    if (!submissionInProgress) setSubmissionGuard(false);
    ['operacoesBody', 'materialsBody'].forEach(id => {
        const tbody = document.getElementById(id);
        if (!tbody || !tbody.rows.length) return;
        while (tbody.rows.length > 1) tbody.deleteRow(1);
        tbody.rows[0].querySelectorAll('input').forEach(input => {
            input.value = '';
            if (input.type === 'checkbox') input.checked = false;
        });
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (document.getElementById('managementConfirmModal')?.classList.contains('show')) { resolveManagementConfirmation(false); return; }
    if (document.getElementById('detailModal').classList.contains('show')) { closeModal('detailModal'); return; }
    if (document.getElementById('successModal').classList.contains('show')) { fecharModalSucesso(); return; }
    if (document.getElementById('implantarModal').classList.contains('show')) { closeModal('implantarModal'); return; }
    if (document.getElementById('listModal').classList.contains('show')) { closeModal('listModal'); return; }
    if (document.getElementById('formModal').classList.contains('show')) { closeModal('formModal'); return; }
    if (document.getElementById('loginModal').classList.contains('show')) { closeModal('loginModal'); return; }
    closeSystemInfoPanel();
  });
  document.addEventListener('click', e => {
    if (e.target.id === 'managementConfirmModal') { resolveManagementConfirmation(false); return; }
    if (e.target.id === 'detailModal') closeModal('detailModal');
    if (e.target.id === 'listModal') closeModal('listModal');
    if (e.target.id === 'loginModal') closeModal('loginModal');
    if (e.target.id === 'implantarModal') closeModal('implantarModal');
    if (e.target.id === 'successModal') fecharModalSucesso();
    if (e.target.id === 'formModal' && !submissionInProgress && !document.getElementById('successModal').classList.contains('show')) closeModal('formModal');
    const infoButton = document.getElementById('systemInfoFooterBtn');
    const infoPanel = document.getElementById('systemInfoPanel');
    if (infoPanel?.classList.contains('show') && !infoPanel.contains(e.target) && !infoButton?.contains(e.target)) closeSystemInfoPanel();
  });

window.addEventListener('beforeunload', event => {
    if (!submissionInProgress) return;
    event.preventDefault();
    event.returnValue = '';
});

/* ══════════════════════════════════════════════════
              MODAL VER SOLICITAÇÕES
══════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════
   MODAL VER SOLICITAÇÕES
══════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════
   PREVIEW REAL — PASTA VER SOLICITAÇÕES
══════════════════════════════════════════════════ */
async function loadFolderSolicitationPreview() {
  try {renderFolderSolicitationPreview(localDB.listRequests(5));}
  catch(error){console.error('[Armazenamento local] Nao foi possivel listar solicitacoes:',error);
    renderFolderSolicitationPreview([]);}
}

function renderFolderSolicitationPreview(
    solicitacoes
) {
    /*
     * file-1 é visualmente o primeiro documento
     * e recebe a solicitação mais recente.
     */
    const slots = [
        document.querySelector(
            '.folder-request-preview.file-1'
        ),
        document.querySelector(
            '.folder-request-preview.file-2'
        ),
        document.querySelector(
            '.folder-request-preview.file-3'
        ),
        document.querySelector(
            '.folder-request-preview.file-4'
        ),
        document.querySelector(
            '.folder-request-preview.file-5'
        )
    ];
    slots.forEach(
        slot => {
            if (!slot) {
                return;
            }
            slot.classList.remove(
                'is-empty-preview',
                'is-no-requests'
            );
            slot.removeAttribute(
                'data-request-id'
            );
        }
    );
    /*
     * Nenhum registro disponível.
     */
    if (
        !Array.isArray(solicitacoes) ||
        solicitacoes.length === 0
    ) {
        slots.forEach(
            (
                slot,
                index
            ) => {
                if (!slot) {
                    return;
                }
                if (index === 0) {
                    slot.classList.add(
                        'is-no-requests'
                    );
                    const text =
                        slot.querySelector(
                            '.file-text'
                        );
                    const tag =
                        slot.querySelector(
                            '.file-tag'
                        );
                    if (text) {
                        text.textContent =
                            'Nenhuma solicitação';
                    }
                    if (tag) {
                        tag.textContent =
                            'SEM REGISTROS';
                    }
                } else {
                    slot.classList.add(
                        'is-empty-preview'
                    );
                }
            }
        );
        return;
    }
    slots.forEach(
        (
            slot,
            index
        ) => {
            if (!slot) {
                return;
            }
            const solicitacao =
                solicitacoes[
                    index
                ];
            /*
             * Se existem menos de cinco solicitações,
             * não inventamos dados.
             */
            if (!solicitacao) {
                slot.classList.add(
                    'is-empty-preview'
                );
                return;
            }
            slot.dataset.requestId =
                String(
                    solicitacao.id
                );
            const numero =
                solicitacao.numero_retrabalho ??
                '—';
            const ordem =
                solicitacao.ordensproducao ||
                '—';
            const unidade =
                solicitacao.unidade ||
                '—';
            const status =
                solicitacao.ordemretrabalho
                    ? `OR ${solicitacao.ordemretrabalho}`
                    : 'PENDENTE';
            const text =
                slot.querySelector(
                    '.file-text'
                );
            const tag =
                slot.querySelector(
                    '.file-tag'
                );
            if (text) {
                text.textContent =
                    `Retrabalho Nº ${numero}`;
            }
            if (tag) {
                tag.textContent =
                    `Ordem de Produção ${ordem} • ${unidade} • ${status}`;
            }
        }
    );
}
async function openListModal() {
    lastFilterVoiceField = null;
    openModal(
        'listModal'
    );
    /*
     * Carrega a listagem completa normalmente.
     */
    await loadSolicitations();
    /*
     * Como loadSolicitations atualiza allSolicitations,
     * aproveitamos os mesmos dados para manter a pasta
     * sincronizada depois de entrar na listagem.
     */
    const ultimasSolicitacoes =
        allSolicitations
            .slice(
                0,
                5
            );
    renderFolderSolicitationPreview(
        ultimasSolicitacoes
    );
}
async function openListFromFolderIcon(button) {
    if (button?.dataset.opening === 'true') return;
    if (button) { button.dataset.opening = 'true'; button.classList.add('is-open'); }
    try { await openListModal(); }
    finally {
        if (button) { button.classList.remove('is-open'); button.dataset.opening = 'false'; }
    }
}
window.openListFromFolderIcon =
    openListFromFolderIcon;
async function loadSolicitations() {
  const body=document.getElementById('listBody');
  const summary=document.getElementById('resultsSummary');
  if(!body||!summary)return;
  body.classList.remove('request-folder-list','request-workflow-list','request-drill-list','request-row-list');
  body.setAttribute('aria-busy','true');
  body.innerHTML='<div class="list-loading" role="status"><div class="spinner"></div><p>Abrindo registros locais...</p></div>';
  summary.textContent='Carregando...';
  try {
    allSolicitations=localDB.listRequests();
    applyFilters();
  }catch(error){
    console.error('[Base local] Falha:',error);
    body.innerHTML='<div class="list-empty"><h3>Erro ao abrir dados locais</h3><p>'+escHTML(error.message)+'</p></div>';
    summary.textContent='Erro ao carregar dados locais.';
  } finally {body.setAttribute('aria-busy','false');}
}

const workflowAttentionShownIds=new Set();
let workflowReturnFeedbackId=null;
const PRODUCTION_RETURN_VIEW_STORAGE_KEY='facchini_retrabalho_retorno_producao';
function readProductionReturnViews(){
    try{
        const raw=window.localStorage.getItem(PRODUCTION_RETURN_VIEW_STORAGE_KEY);
        const parsed=raw?JSON.parse(raw):{};
        return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};
    }catch(error){
        console.warn('[Solicitações] Não foi possível ler o histórico de retorno à produção:',error);
        return {};
    }
}
function writeProductionReturnViews(map){
    try{window.localStorage.setItem(PRODUCTION_RETURN_VIEW_STORAGE_KEY,JSON.stringify(map));}
    catch(error){console.warn('[Solicitações] Não foi possível salvar o histórico de retorno à produção:',error);}
}
function isProductionReturnViewed(solicitation){
    if(!solicitation||!String(solicitation.ordemretrabalho||'').trim())return false;
    if(solicitation._productionReturnViewedAt)return true;
    const id=String(solicitation.id??'');
    if(!id)return false;
    const viewedAt=readProductionReturnViews()[id];
    if(!viewedAt)return false;
    solicitation._productionReturnViewedAt=viewedAt;
    return true;
}
function markProductionReturnViewed(solicitation){
    if(!solicitation||!String(solicitation.ordemretrabalho||'').trim())return false;
    const id=String(solicitation.id??'');
    if(!id)return false;
    const map=readProductionReturnViews();
    if(map[id]){
        solicitation._productionReturnViewedAt=map[id];
        return false;
    }
    const viewedAt=new Date().toISOString();
    map[id]=viewedAt;
    writeProductionReturnViews(map);
    solicitation._productionReturnViewedAt=viewedAt;
    return true;
}
function clearProductionReturnViewed(id){
    const key=String(id??'');
    if(!key)return;
    const map=readProductionReturnViews();
    if(Object.prototype.hasOwnProperty.call(map,key)){delete map[key];writeProductionReturnViews(map);}
    [allSolicitations,allImplantarSolicitations].forEach(items=>{
        const item=items.find(entry=>String(entry.id)===key);
        if(item)delete item._productionReturnViewedAt;
    });
}
function getWorkflowState(solicitation) {
    const hasOrder = Boolean(String(solicitation?.ordemretrabalho || '').trim());
    const returnViewed = hasOrder && isProductionReturnViewed(solicitation);
    if (!hasOrder) return { key: 'pcp', label: 'Aguardando análise do PCP', shortLabel: 'Aguardando PCP', filterLabel: 'Aguardando PCP', className: 'pcp' };
    if (!returnViewed) return { key: 'rework', label: 'Ordem de Retrabalho', shortLabel: 'Ordem de Retrabalho', filterLabel: 'Ordem de Retrabalho', className: 'production-ready' };
    return { key: 'production', label: 'Ordem de Retrabalho com a produção', shortLabel: 'Retorno produção', filterLabel: 'Retorno produção', className: 'production' };
}
function updateWorkflowStatusFilter() {
    const select = document.getElementById('filterStatus');
    if (!select) return;
    const previousValue = select.value;
    const availableStates = new Map();
    allSolicitations.forEach(solicitation => {
        const state = getWorkflowState(solicitation);
        if (!availableStates.has(state.key)) availableStates.set(state.key, state.filterLabel || state.shortLabel || state.label);
    });
    const preferredOrder = ['pcp', 'rework', 'production'];
    const orderedStates = [...availableStates.entries()].sort(([a], [b]) => {
        const aIndex = preferredOrder.indexOf(a);
        const bIndex = preferredOrder.indexOf(b);
        return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
    });
    select.replaceChildren(new Option('Todas as etapas', ''));
    orderedStates.forEach(([value, label]) => select.add(new Option(label, value)));
    select.value = availableStates.has(previousValue) ? previousValue : '';
}
function buildWorkflowSteps(solicitation) {
    const hasOrder = Boolean(String(solicitation?.ordemretrabalho || '').trim());
    const returnViewed = hasOrder && isProductionReturnViewed(solicitation);
    const steps = [
        ['Pedido', 'done'],
        ['Análise PCP', hasOrder ? 'done' : 'active'],
        ['Ordem de Retrabalho', hasOrder ? 'done' : 'pending'],
        ['Retorno produção', returnViewed ? 'returned' : (hasOrder ? 'active' : 'pending')]
    ];
    const progressLevel = returnViewed ? 4 : (hasOrder ? 3 : 2);
    return `<div class="workflow-progress workflow-progress-animated" data-progress-level="${progressLevel}" role="list" aria-label="Etapas do fluxo de retrabalho">${steps.map((step,index)=>`<div class="workflow-step ${step[1]}" style="--workflow-step-index:${index}" role="listitem"${step[1] === 'active' ? ' aria-current="step"' : ''}><i aria-hidden="true">${index+1}</i><span>${step[0]}</span></div>`).join('')}</div>`;
}
function flashControlFeedback(button) {
    if (!button) return;
    button.classList.remove('is-feedback');
    void button.offsetWidth;
    button.classList.add('is-feedback');
    window.setTimeout(() => button.classList.remove('is-feedback'), 520);
}
function applyFilters() {
    updateWorkflowStatusFilter();
    const fNumero = document.getElementById('filterNumeroRetrabalho').value.trim();
    const fResponsavel = normalizeVoiceText(document.getElementById('filterResponsavel').value.trim());
    const fNome = document.getElementById('filterSolicitante').value.trim().toLowerCase();
    const fData = document.getElementById('filterData').value;
    const fSetor = document.getElementById('filterSetor').value.trim().toLowerCase();
    const fOrdem = document.getElementById('filterOrdem').value.trim().toLowerCase();
    const fUnidade = document.getElementById('filterUnidade').value.trim().toLowerCase();
    const fStatus = document.getElementById('filterStatus')?.value || '';
    const filtered = allSolicitations.filter(s => {
        const solicitante = String(s.solicitante || '').toLowerCase();
        const data = String(s.data || '');
        const setor = String(s.setorexecutante || '').toLowerCase();
        const ordem = String(s.ordensproducao || '').toLowerCase();
        const unidade = String(s.unidade || '').toLowerCase();
        const sap = String(s.sapcode || '').toLowerCase();
        const status = getWorkflowState(s).key;
        const numero = String(s.numero_retrabalho ?? '');
        const responsavel = normalizeVoiceText([s.responsavel, s.implantado_por].filter(Boolean).join(' '));
        return (!fNumero || numero.includes(fNumero)) && (!fResponsavel || responsavel.includes(fResponsavel)) && (!fNome || solicitante.includes(fNome)) && (!fData || data === fData) && (!fSetor || setor.includes(fSetor)) && (!fOrdem || ordem.includes(fOrdem)) && (!fUnidade || unidade.includes(fUnidade) || sap.includes(fUnidade)) && (!fStatus || status === fStatus);
    });
    renderList(filtered);
}
function clearFilters(button) {
    flashControlFeedback(button || document.getElementById('clearFiltersBtn'));
    lastFilterVoiceField = null;
    document.querySelectorAll('#listModal .filter-voice-preselected').forEach(item => item.classList.remove('filter-voice-preselected'));
    ['filterNumeroRetrabalho','filterResponsavel','filterSolicitante','filterData','filterSetor','filterOrdem','filterUnidade','filterStatus'].forEach(id => {
        const field = document.getElementById(id);
        if (field) field.value = '';
    });
    applyFilters();
}
function fitRequestCardSingleLines(container) {
    if (!container) return;
    window.requestAnimationFrame(() => {
        container.querySelectorAll('.request-workflow-identifiers,.request-workflow-meta-line,.request-order-ready').forEach(element => {
            element.style.removeProperty('font-size');
            element.classList.remove('is-compact-line');
            const computedSize = Number.parseFloat(window.getComputedStyle(element).fontSize) || 13;
            const minimumSize = element.classList.contains('request-workflow-identifiers') ? 13 : 12.5;
            let size = computedSize;
            while (element.scrollWidth > element.clientWidth + 1 && size > minimumSize) {
                size -= 0.25;
                element.style.setProperty('font-size', `${size}px`, 'important');
            }
            if (element.scrollWidth > element.clientWidth + 1) element.classList.add('is-compact-line');
        });
    });
}
function hasPCPManagementAccess() {
    return Boolean(currentUser && currentProfile);
}
let managementConfirmationResolver = null;
function askManagementConfirmation({ title, message, confirmLabel = 'Confirmar' }) {
    const modal = document.getElementById('managementConfirmModal');
    const titleEl = document.getElementById('managementConfirmTitle');
    const messageEl = document.getElementById('managementConfirmMessage');
    const submit = document.getElementById('managementConfirmSubmit');
    if (!modal || !titleEl || !messageEl || !submit) return Promise.resolve(false);
    if (managementConfirmationResolver) {
        managementConfirmationResolver(false);
        managementConfirmationResolver = null;
    }
    titleEl.textContent = title;
    messageEl.textContent = message;
    submit.textContent = confirmLabel;
    return new Promise(resolve => {
        managementConfirmationResolver = resolve;
        openModal('managementConfirmModal');
        window.requestAnimationFrame(() => submit.focus());
    });
}
function resolveManagementConfirmation(confirmed) {
    const resolver = managementConfirmationResolver;
    managementConfirmationResolver = null;
    closeModal('managementConfirmModal');
    if (resolver) resolver(Boolean(confirmed));
}
window.resolveManagementConfirmation = resolveManagementConfirmation;
function renderList(items) {
    const body = document.getElementById('listBody');
    const summary = document.getElementById('resultsSummary');
    const total = allSolicitations.length;
    const shown = items.length;
    const awaiting = allSolicitations.filter(s => getWorkflowState(s).key === 'pcp').length;
    const released = total - awaiting;
    const countText = shown === total
        ? `<span>${total}</span> ${total === 1 ? 'solicitação encontrada' : 'solicitações encontradas'}`
        : `Exibindo <span>${shown}</span> de <span>${total}</span> solicitações`;
    summary.innerHTML = `<div class="results-count">${countText}</div><div class="workflow-summary-chips"><span class="summary-chip pcp">${awaiting} aguardando PCP</span><span class="summary-chip production">${released} com Ordem de Retrabalho</span></div>`;
    body.classList.remove('request-folder-list');
    body.classList.add('request-workflow-list', 'request-row-list');
    body.setAttribute('aria-busy', 'false');
    if (!items.length) {
        body.innerHTML = `<div class="list-empty"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg><h3>${total ? 'Nenhum resultado para os filtros' : 'Nenhuma solicitação cadastrada'}</h3><p>${total ? 'Tente ajustar ou limpar os filtros.' : 'Nenhum registro ficou visível para esta conexão.'}</p></div>`;
        return;
    }
    const canManage = hasPCPManagementAccess();
    body.innerHTML = items.map(s => {
        const state = getWorkflowState(s);
        const numero = s.numero_retrabalho ?? '—';
        const ordemProducao = s.ordensproducao || '—';
        const unidade = s.unidade || '—';
        const sap = s.sapcode || '—';
        const dataFmt = s.data ? formatDateBR(s.data) : '—';
        const requestId = String(s.id ?? '');
        const hasOrder = Boolean(String(s.ordemretrabalho || '').trim());
        const returnViewed = hasOrder && isProductionReturnViewed(s);
        let workflowFeedbackClass = '';
        if (workflowReturnFeedbackId === requestId) {
            workflowFeedbackClass = ' workflow-return-confirmed';
        } else if (hasOrder && !returnViewed && !workflowAttentionShownIds.has(requestId)) {
            workflowAttentionShownIds.add(requestId);
            workflowFeedbackClass = ' workflow-order-ready-attention';
        }
        let reworkOrderColumn = '';
        if (!hasOrder) {
            reworkOrderColumn = `<div class="request-row-rework-value is-pending"><small>Ordem de Retrabalho</small><strong>Aguardando PCP</strong><span>Ainda não criada</span></div>`;
        } else if (!returnViewed) {
            reworkOrderColumn = `<div class="request-row-rework-value is-ready"><small>Status</small><strong>Ordem de Retrabalho</strong><span>Abra os detalhes para conferir</span></div>`;
        } else {
            reworkOrderColumn = `<div class="request-row-rework-value is-return"><small>RETORNO PRODUÇÃO</small><strong>${escHTML(String(s.ordemretrabalho).trim())}</strong><span>Ordem de Retrabalho</span></div>`;
        }
        const managementActions = canManage
            ? `<div class="request-row-admin" aria-label="Ações administrativas">
                ${hasOrder ? `<button type="button" class="request-admin-btn request-admin-order" onclick="event.stopPropagation();removeReworkOrder('${escHTML(requestId)}')" title="Apagar Ordem de Retrabalho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m10 11 4 4m0-4-4 4"/><path d="M6 6l1 14h10l1-14"/></svg><span>Apagar Ordem de Retrabalho</span></button>` : `<span class="request-row-admin-empty">Sem ordem vinculada</span>`}
                <button type="button" class="request-admin-btn request-admin-delete" onclick="event.stopPropagation();deleteSolicitation('${escHTML(requestId)}')" title="Excluir solicitação de retrabalho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg><span>Excluir solicitação de retrabalho</span></button>
              </div>`
            : `<div class="request-row-admin-locked"><small>GESTÃO PCP</small><span>Controles disponíveis após autenticação</span></div>`;
        const ariaOrder = returnViewed ? `, Ordem de Retrabalho ${escHTML(String(s.ordemretrabalho))}` : '';
        return `<article class="request-workflow-card request-row-card${workflowFeedbackClass}" data-request-id="${escHTML(requestId)}" role="button" tabindex="0" aria-label="Abrir Retrabalho Nº ${escHTML(String(numero))}, Ordem de Produção ${escHTML(String(ordemProducao))}${ariaOrder}" onclick="openRequestFolder(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openRequestFolder(this)}">
            <div class="request-row-grid">
                <div class="request-row-column request-row-request">
                    <div class="request-row-request-line">
                        <span class="request-workflow-rework">Retrabalho Nº <strong>${escHTML(String(numero))}</strong></span>
                        <span class="request-workflow-divider">•</span>
                        <span class="request-workflow-op">Ordem de Produção <strong>${escHTML(String(ordemProducao))}</strong></span>
                    </div>
                    <div class="request-row-meta">
                        <span>${escHTML(unidade)}</span>
                        ${sap !== '—' ? `<b>•</b><span>SAP ${escHTML(sap)}</span>` : ''}
                        <b>•</b><span>${dataFmt}</span>
                    </div>
                </div>
                <div class="request-row-column request-row-rework${hasOrder ? ' has-order' : ''}${returnViewed ? ' is-return-viewed' : ''}">
                    ${reworkOrderColumn}
                </div>
                <div class="request-row-column request-row-management">
                    ${managementActions}
                </div>
                <div class="request-row-column request-row-status">
                    <span class="workflow-status-chip ${state.className}">${state.shortLabel}</span>
                    <span class="request-row-open">Abrir detalhes <b>→</b></span>
                </div>
            </div>
        </article>`;
    }).join('');
}

async function removeReworkOrder(id) {
    const requestId = String(id ?? '');
    if (!requestId) return;
    if (!hasPCPManagementAccess()) {
        requireLogin(() => removeReworkOrder(requestId));
        return;
    }
    const solicitation = allSolicitations.find(item => String(item.id) === requestId)
        || allImplantarSolicitations.find(item => String(item.id) === requestId);
    if (!solicitation || !String(solicitation.ordemretrabalho || '').trim()) return;
    const confirmed = await askManagementConfirmation({
        title: 'Apagar Ordem de Retrabalho?',
        message: `A Ordem de Retrabalho ${solicitation.ordemretrabalho} será removida do Retrabalho Nº ${solicitation.numero_retrabalho || '—'}. A solicitação será mantida.`,
        confirmLabel: 'Apagar Ordem'
    });
    if (!confirmed) return;
    try {
        localDB.updateRequest(requestId,{ordemretrabalho:null,implantado_em:null,implantado_por:null});
        [allSolicitations, allImplantarSolicitations].forEach(list => {
            const item = list.find(entry => String(entry.id) === requestId);
            if (!item) return;
            item.ordemretrabalho = null;
            item.implantado_em = null;
            item.implantado_por = null;
        });
        clearProductionReturnViewed(requestId);
        workflowAttentionShownIds.delete(requestId);
        if (String(selectedImplantarId ?? '') === requestId) {
            selectedImplantarId = null;
            const form = document.getElementById('implantarForm');
            if (form) form.style.display = 'none';
        }
        applyFilters();
        renderFolderSolicitationPreview(allSolicitations.slice(0, 5));
        if (document.getElementById('implantarModal')?.classList.contains('show')) filterImplantarList();
    } catch (error) {
        window.alert(`Não foi possível apagar a Ordem de Retrabalho: ${error.message || error}`);
    }
}
async function deleteSolicitation(id) {
    const requestId = String(id ?? '');
    if (!requestId) return;
    if (!hasPCPManagementAccess()) {
        requireLogin(() => deleteSolicitation(requestId));
        return;
    }
    const solicitation = allSolicitations.find(item => String(item.id) === requestId)
        || allImplantarSolicitations.find(item => String(item.id) === requestId);
    if (!solicitation) return;
    const confirmed = await askManagementConfirmation({
        title: 'Excluir solicitação de retrabalho?',
        message: `O Retrabalho Nº ${solicitation.numero_retrabalho || '—'} será excluído definitivamente, incluindo a Ordem de Retrabalho vinculada, se existir. Esta ação não pode ser desfeita.`,
        confirmLabel: 'Excluir solicitação'
    });
    if (!confirmed) return;
    try {
        if(!localDB.deleteRequest(requestId))throw new Error('Solicitacao nao encontrada na base local.');
        allSolicitations = allSolicitations.filter(item => String(item.id) !== requestId);
        allImplantarSolicitations = allImplantarSolicitations.filter(item => String(item.id) !== requestId);
        clearProductionReturnViewed(requestId);
        workflowAttentionShownIds.delete(requestId);
        if (String(selectedImplantarId ?? '') === requestId) {
            selectedImplantarId = null;
            const form = document.getElementById('implantarForm');
            if (form) form.style.display = 'none';
        }
        applyFilters();
        renderFolderSolicitationPreview(allSolicitations.slice(0, 5));
        if (document.getElementById('implantarModal')?.classList.contains('show')) filterImplantarList();
        if (document.getElementById('detailModal')?.classList.contains('show')) closeModal('detailModal');
    } catch (error) {
        window.alert(`Não foi possível excluir a solicitação: ${error.message || error}`);
    }
}
window.removeReworkOrder = removeReworkOrder;
window.deleteSolicitation = deleteSolicitation;
function openRequestFolder(card) {
    if (!card) return;
    const requestId = card.dataset.requestId;
    const solicitation = allSolicitations.find(item => String(item.id) === String(requestId));
    if (!solicitation) { console.warn('[Solicitações] Registro não encontrado:', requestId); return; }
    if (markProductionReturnViewed(solicitation)) {
        workflowReturnFeedbackId = String(solicitation.id);
        applyFilters();
        window.setTimeout(() => {
            if (workflowReturnFeedbackId === String(solicitation.id)) workflowReturnFeedbackId = null;
        }, 1100);
    }
    openDetail(solicitation.id);
}
/*
 * O HTML usa handlers inline.
 * Deixamos explicitamente as funções disponíveis
 * no objeto window.
 */
window.openListModal =
    openListModal;
window.applyFilters =
    applyFilters;
window.clearFilters =
    clearFilters;
window.openRequestFolder =
    openRequestFolder;
// ✅ CORRETO — adicione esta função auxiliar e use abaixo
function formatDateTimeBR(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}
  function openDetail(id) {
    const s = allSolicitations.find(x => x.id === id);
    if (!s) return;
    const titleEl    = document.getElementById('detailTitle');
    const subtitleEl = document.getElementById('detailSubtitle');
    const contentEl  = document.getElementById('detailContent');
    // Define os títulos apenas se os elementos existirem — não bloqueia a execução
    if (titleEl)    titleEl.textContent    = `Retrabalho Nº ${s.numero_retrabalho || '—'} — Ordem de Produção: ${s.ordensproducao || '—'}`;
    if (subtitleEl) subtitleEl.textContent = `${s.unidade || ''} • ${formatDateBR(s.data)}`;
    const ops  = Array.isArray(s.operacoes) ? s.operacoes : [];
    const mats = Array.isArray(s.materiais)  ? s.materiais : [];
    const opsTable = ops.length ? `
        <div class="table-wrapper" style="margin-top:.5rem">
            <table class="detail-table">
                <thead>
                    <tr><th>#</th><th>Operação</th><th>Centro de Trabalho</th><th>Tempo Previsto</th></tr>
                </thead>
                <tbody>
                    ${ops.map((o, i) => `
                        <tr>
                            <td>${i + 1}</td>
                            <td>${escHTML(o.operacao       || '—')}</td>
                            <td>${escHTML(o.centroTrabalho || '—')}</td>
                            <td>${escHTML(o.tempoPrevisto  || '—')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>`
    : '<p style="font-size:.85rem;color:var(--text-light)">Nenhuma operação informada.</p>';
    const matsTable = mats.length ? `
        <div class="table-wrapper" style="margin-top:.5rem">
            <table class="detail-table">
                <thead>
                    <tr><th>#</th><th>Mat. Adicionado</th><th>Qtd</th><th>Mat. Retirado</th><th>Qtd</th><th>Condição</th></tr>
                </thead>
                <tbody>
                    ${mats.map((m, i) => `
                        <tr>
                            <td>${i + 1}</td>
                            <td>${escHTML(m.materialAdicionado   || '—')}</td>
                            <td>${escHTML(m.quantidadeAdicionada || '—')}</td>
                            <td>${escHTML(m.materialRetirado     || '—')}</td>
                            <td>${escHTML(m.quantidadeRetirada   || '—')}</td>
                            <td>${escHTML(m.condicaoMaterial     || '—')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>`
    : '<p style="font-size:.85rem;color:var(--text-light)">Nenhum material informado.</p>';
    const workflowState = getWorkflowState(s);
    const ordemBanner = `<div class="workflow-detail-panel ${workflowState.className}">
        <div class="workflow-detail-heading"><div><small>STATUS DO FLUXO</small><strong>${workflowState.label}</strong></div>${s.ordemretrabalho ? `<div class="workflow-detail-order"><small>Ordem de Retrabalho</small><b>${escHTML(String(s.ordemretrabalho))}</b></div>` : ''}</div>
        ${buildWorkflowSteps(s)}
        <p>${s.ordemretrabalho ? `A Ordem de Retrabalho foi criada pelo PCP no SAP e está disponível para conferência da produção antes da execução do retrabalho.${s.implantado_por ? ` Responsável: ${escHTML(s.implantado_por)}.` : ''}${s.implantado_em ? ` Atualizado em ${formatDateTimeBR(s.implantado_em)}.` : ''}` : 'A solicitação foi registrada pela produção e aguarda análise do PCP e criação da Ordem de Retrabalho no SAP.'}</p>
    </div>`;
    const detailHTML = `
    ${ordemBanner}
    <div class="detail-section">
        <div class="detail-section-title">Identificação</div>
        <div class="detail-grid">
            <div class="detail-item"><label>Retrabalho Nº</label><p>#${escHTML(String(s.numero_retrabalho || '—'))}</p></div>
            <div class="detail-item"><label>Data</label><p>${formatDateBR(s.data)}</p></div>
            <div class="detail-item"><label>Unidade</label><p>${escHTML(s.unidade   || '—')}</p></div>
            <div class="detail-item"><label>Código SAP</label><p>${escHTML(s.sapcode || '—')}</p></div>
            <div class="detail-item"><label>Responsável</label><p>${escHTML(s.responsavel || '—')}</p></div>
            <div class="detail-item"><label>Email do Responsável</label><p>
                ${s.responsavelemail
                    ? `<a href="mailto:${escHTML(s.responsavelemail)}" style="color:var(--primary);text-decoration:none;font-weight:500;">
                           ${escHTML(s.responsavelemail)}
                       </a>`
                    : '—'}
            </p></div>
        </div>
    </div>
    <div class="detail-section">
        <div class="detail-section-title">Solicitante</div>
        <div class="detail-grid">
            <div class="detail-item"><label>Nome</label><p>${escHTML(s.solicitante       || '—')}</p></div>
            <div class="detail-item"><label>Setor Executante</label><p>${escHTML(s.setorexecutante || '—')}</p></div>
        </div>
    </div>
    <div class="detail-section">
        <div class="detail-section-title">Retrabalho</div>
        <div class="detail-grid">
            <div class="detail-item"><label>Ordem(ns) de Produção</label><p>${escHTML(s.ordensproducao        || '—')}</p></div>
            <div class="detail-item"><label>Quantidade</label><p>${escHTML(String(s.quantidaderetrabalho || '—'))}</p></div>
            <div class="detail-item full"><label>Motivo</label><p>${escHTML(s.motivo               || '—')}</p></div>
            <div class="detail-item full"><label>Descrição</label><p>${escHTML(s.descricaoretrabalho || '—')}</p></div>
        </div>
    </div>
    <div class="detail-section">
        <div class="detail-section-title">Operações e Centros de Trabalho</div>
        ${opsTable}
    </div>
    <div class="detail-section">
        <div class="detail-section-title">Materiais Adicionados e Retirados</div>
        ${matsTable}
    </div>
    <div class="detail-section">
        <div class="detail-section-title">Dados do Sistema</div>
        <div class="detail-grid">
            <div class="detail-item"><label>Registrado em</label><p>${formatDateTimeBR(s.created_at)}</p></div>
            <div class="detail-item"><label>ID do documento</label><p>${escHTML(String(s.id))}</p></div>
        </div>
    </div>`;
// Abre o modal ANTES de injetar o conteúdo — garante que os elementos estão visíveis no DOM
openModal('detailModal');
// Usa requestAnimationFrame para garantir que o modal já foi renderizado antes de escrever
requestAnimationFrame(() => {
    if (contentEl) contentEl.innerHTML = detailHTML;
    if (titleEl)    titleEl.textContent    = `Retrabalho Nº ${s.numero_retrabalho || '—'} — Ordem de Produção: ${s.ordensproducao || '—'}`;
    if (subtitleEl) subtitleEl.textContent = `${s.unidade || ''} • ${formatDateBR(s.data)}`;
});
}
  /* ══════════════════════════════════════════════════
     AUXILIARES
  ══════════════════════════════════════════════════ */
  function escHTML(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function formatDateBR(iso) {
    if (!iso) return '—';
    const raw = String(iso).trim();
    const exact = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (exact) {
      const [, y, m, d] = exact;
      const candidate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
      if (candidate.getUTCFullYear() === Number(y) && candidate.getUTCMonth() + 1 === Number(m) && candidate.getUTCDate() === Number(d)) return `${d}/${m}/${y}`;
      return 'Data inválida';
    }
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? 'Data inválida' : date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  }
  function exibirSucesso() {
    const formModal = document.getElementById('formModal');
    if (formModal) {
      formModal.classList.remove('show','submission-locked');
      formModal.setAttribute('aria-hidden','true');
      formModal.setAttribute('aria-busy','false');
    }
    stopSectionVoiceSession('', true);
    openModal('successModal');
  }
  function fecharModalSucesso() { closeModal('successModal'); closeModal('formModal'); }
  async function acompanharSolicitacaoCriada() { closeModal('successModal'); closeModal('formModal'); await openListModal(); }
  window.acompanharSolicitacaoCriada = acompanharSolicitacaoCriada;
  function novaSolicitacaoMesmosDados() {
    closeModal('successModal');
    openModal('formModal');
    window.requestAnimationFrame(() => {
      const campo = document.getElementById('ordensProducao');
      if (!campo) return;
      campo.value = '';
      campo.focus();
      campo.style.borderColor = '#2E7D32';
      setTimeout(() => { campo.style.borderColor = ''; }, 1000);
    });
  }
  function toggleOutrosField() {
    const checked = document.getElementById('mr9').checked;
    document.getElementById('outrosField').style.display = checked ? 'block' : 'none';
    if (!checked) document.getElementById('outrosMotivo').value = '';
  }
  function updateResponsibleEmail() {
    const sel = document.getElementById('unidade').value;
    const alertEl = document.getElementById('unitAlert');
    if (sel && unitsDatabase[sel]) {
        const u = unitsDatabase[sel];
        // Se tiver múltiplos responsáveis, exibe separados por " / "
        const nomes = u.responsaveis.length > 0
            ? u.responsaveis.map(r => r.nome).join(' / ')
            : '—';
        document.getElementById('responsibleName').textContent = nomes;
        document.getElementById('sapCode').textContent = u.sapCode;
        alertEl.classList.add('show');
    } else {
        alertEl.classList.remove('show');
    }
}
  function currentSaoPauloDateISO() {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const get = name => parts.find(part => part.type === name)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  }
  function setCurrentDate() {
    const input = document.getElementById('data');
    if (input && !input.value) input.value = currentSaoPauloDateISO();
  }
  function showAlert(message, type) {
    const container = document.getElementById('alertContainer');
    const el = document.createElement('div');
    el.className = `alert alert-${type} show`;
    el.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ${message}`;
    container.innerHTML = '';
    container.appendChild(el);
    container.scrollIntoView({ behavior:'smooth', block:'nearest' });
    setTimeout(() => el.remove(), 5000);
  }
/* ══════════════════════════════════════════════════
   ENTRADAS NUMÉRICAS — OPERAÇÕES / ORDENS DE PRODUÇÃO
══════════════════════════════════════════════════ */
function sanitizeOperationCode(value) {
    return String(value || '').replace(/\D/g, '');
}
function sanitizeProductionOrders(value) {
    return String(value || '').replace(/[^0-9,]/g, '').split(',').map(part => part.slice(0, 12)).join(',');
}
function parseProductionOrdersVoice(value) {
    let spoken = String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    spoken = spoken.replace(/^(ordem de producao|ordens de producao|ordem|op)\s+/, '').replace(/\bvirgula\b/g, ',');
    const digitWords = { zero:'0', um:'1', uma:'1', dois:'2', duas:'2', tres:'3', quatro:'4', cinco:'5', seis:'6', meia:'6', sete:'7', oito:'8', nove:'9' };
    spoken = spoken.split(/(,|\s+)/).map(token => digitWords[token] ?? token).join('');
    return sanitizeProductionOrders(spoken);
}
function initStrictNumericInputs() {
    const form = document.getElementById('retrabalhForm');
    if (!form) return;
    form.addEventListener('beforeinput', event => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || event.inputType.startsWith('delete') || event.data == null) return;
        if (target.classList.contains('operation-code-input') && !/^\d+$/.test(event.data)) event.preventDefault();
        if (target.id === 'ordensProducao' && !/^[0-9,]+$/.test(event.data)) event.preventDefault();
    });
    form.addEventListener('input', event => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return;
        if (target.classList.contains('operation-code-input')) {
            const sanitized = sanitizeOperationCode(target.value);
            if (target.value !== sanitized) target.value = sanitized;
        }
        if (target.id === 'ordensProducao') {
            const sanitized = sanitizeProductionOrders(target.value);
            if (target.value !== sanitized) target.value = sanitized;
        }
    });
}
/* ══════════════════════════════════════════════════
   ASSISTENTE DE VOZ — FLUXO SEQUENCIAL POR SEÇÃO
══════════════════════════════════════════════════ */
function normalizeVoiceText(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function dispatchVoiceFieldEvents(element) {
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
}
function spokenNumberToNumber(value) {
    const normalized = normalizeVoiceText(value);
    const digits = normalized.match(/\d+/);
    if (digits) return Number(digits[0]);
    const units = { zero:0, um:1, uma:1, dois:2, duas:2, tres:3, quatro:4, cinco:5, seis:6, sete:7, oito:8, nove:9, dez:10, onze:11, doze:12, treze:13, quatorze:14, catorze:14, quinze:15, dezesseis:16, dezessete:17, dezoito:18, dezenove:19 };
    const tens = { vinte:20, trinta:30, quarenta:40, cinquenta:50, sessenta:60, setenta:70, oitenta:80, noventa:90 };
    const hundreds = { cem:100, cento:100, duzentos:200, trezentos:300, quatrocentos:400, quinhentos:500, seiscentos:600, setecentos:700, oitocentos:800, novecentos:900 };
    const tokens = normalized.split(' ').filter(token => token && token !== 'e');
    if (!tokens.length) return null;
    let total = 0, current = 0, recognized = false;
    for (const token of tokens) {
        if (Object.prototype.hasOwnProperty.call(units, token)) { current += units[token]; recognized = true; continue; }
        if (Object.prototype.hasOwnProperty.call(tens, token)) { current += tens[token]; recognized = true; continue; }
        if (Object.prototype.hasOwnProperty.call(hundreds, token)) { current += hundreds[token]; recognized = true; continue; }
        if (token === 'mil') { total += (current || 1) * 1000; current = 0; recognized = true; continue; }
        return null;
    }
    return recognized ? total + current : null;
}
function normalizeUnitSpeech(value) {
    return normalizeVoiceText(value).replace(/\bum\b|\b1\b/g, 'i').replace(/\bdois\b|\b2\b/g, 'ii').replace(/\btres\b|\b3\b/g, 'iii').replace(/\bquatro\b|\b4\b/g, 'iv');
}
function selectUnitByVoice(spokenValue) {
    const select = document.getElementById('unidade');
    if (!select) return false;
    const target = normalizeUnitSpeech(spokenValue).replace(/^unidade\s+|^fabrica\s+/, '');
    const candidates = Object.entries(unitsDatabase).map(([key, unit]) => ({ key, label: normalizeUnitSpeech(unit.nome), sap: normalizeVoiceText(unit.sapCode) }));
    let match = candidates.find(item => item.label === target || item.sap === target);
    if (!match) match = candidates.find(item => item.label.includes(target) || target.includes(item.label));
    if (!match) {
        const words = target.split(' ').filter(word => word.length > 1);
        match = candidates.map(item => ({ ...item, score: words.filter(word => item.label.includes(word) || item.sap.includes(word)).length })).sort((a, b) => b.score - a.score)[0];
        if (!match || match.score === 0) return false;
    }
    select.value = match.key;
    dispatchVoiceFieldEvents(select);
    return true;
}
function voiceMotiveNumber(normalized) {
    const direct = normalized.match(/\bmr\s*([1-9])\b/);
    if (direct) return direct[1];
    const words = { um:'1', uma:'1', dois:'2', duas:'2', tres:'3', quatro:'4', cinco:'5', seis:'6', sete:'7', oito:'8', nove:'9' };
    const spoken = normalized.match(/\bmr\s+(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)\b/);
    return spoken ? words[spoken[1]] : null;
}
function selectMotiveByVoice(spokenValue) {
    const normalized = normalizeVoiceText(spokenValue).replace(/^motivo\s+/, '');
    const radios = [...document.querySelectorAll('input[name="motivo"]')];
    const mr = voiceMotiveNumber(normalized);
    let radio = mr ? document.getElementById(`mr${mr}`) : null;
    if (!radio) {
        const words = normalized.split(' ').filter(word => word.length > 3);
        radio = radios.map(item => {
            const value = normalizeVoiceText(item.value);
            return { item, score: words.filter(word => value.includes(word)).length };
        }).sort((a, b) => b.score - a.score).find(result => result.score >= Math.min(2, Math.max(1, words.length)))?.item || null;
    }
    if (!radio) return false;
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    toggleOutrosField();
    return true;
}
function parseVoiceDate(value) {
    const normalized = normalizeVoiceText(value).replace(/^data\s+/, '');
    if (normalized === 'hoje') return currentSaoPauloDateISO();
    const numeric = normalized.match(/^(\d{1,2})[\s\/-](\d{1,2})[\s\/-](\d{2,4})$/);
    if (numeric) {
        let [, day, month, year] = numeric;
        if (year.length === 2) year = `20${year}`;
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    const months = { janeiro:1, fevereiro:2, marco:3, abril:4, maio:5, junho:6, julho:7, agosto:8, setembro:9, outubro:10, novembro:11, dezembro:12 };
    const natural = normalized.match(/^(\d{1,2})(?:\s+de)?\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de)?\s+(\d{4})$/);
    if (!natural) return null;
    const [, day, monthName, year] = natural;
    return `${year}-${String(months[monthName]).padStart(2, '0')}-${day.padStart(2, '0')}`;
}
function materialConditionVoiceChoice(spokenValue) {
    const normalized = normalizeVoiceText(spokenValue)
        .replace(/^(?:marcar|marque|selecionar|selecione|assinalar|assinale|definir|defina)\s+(?:como\s+)?/, '')
        .replace(/^(?:(?:condicao(?: do material)?|flag|opcao)\s+(?:como\s+)?)?/, '')
        .trim();
    if (/^(?:bom para uso|bom pra uso|material bom para uso|reutilizar|reutilizacao|aproveitar)$/.test(normalized)) return 0;
    if (/^(?:sucatear|sucata|descartar|descarte|material para sucata)$/.test(normalized)) return 1;
    return -1;
}
function setMaterialConditionByVoice(target, spokenValue) {
    const index = materialConditionVoiceChoice(spokenValue);
    if (index < 0) return false;
    const row = target?.element?.closest('tr');
    if (!row) return false;
    const checks = [...row.querySelectorAll('.material-condition')];
    if (checks.length < 2) return false;
    checks.forEach((check, i) => {
      check.checked = i === index;
      dispatchVoiceFieldEvents(check);
    });
    return true;
}
function stripVoicePrefix(value, prefixes = []) {
    const original = String(value || '').trim();
    const normalized = normalizeVoiceText(original);
    for (const prefix of prefixes) {
        const p = normalizeVoiceText(prefix);
        if (normalized === p) return '';
        if (normalized.startsWith(`${p} `)) {
            const words = original.split(/\s+/);
            return words.slice(p.split(' ').length).join(' ').trim();
        }
    }
    return original;
}
function buildVoiceTargets(sectionNumber) {
    const byId = (id, label, type = 'field', prefixes = []) => {
        const element = document.getElementById(id);
        return element ? { element, label, type, prefixes } : null;
    };
    if (sectionNumber === 1) return [byId('unidade', 'Unidade', 'unit', ['unidade', 'fabrica'])].filter(Boolean);
    if (sectionNumber === 2) return [
        byId('solicitante', 'Solicitante', 'field', ['solicitante', 'nome']),
        byId('data', 'Data', 'date', ['data']),
        byId('setorExecutante', 'Setor Executante', 'field', ['setor executante', 'setor'])
    ].filter(Boolean);
    if (sectionNumber === 3) return [
        byId('ordensProducao', 'Ordem de Produção', 'productionOrders', ['ordem de producao', 'ordem', 'op']),
        byId('quantidadeRetrabalho', 'Quantidade a Retrabalhar', 'number', ['quantidade', 'qtd']),
        byId('descricaoRetrabalho', 'Descrição do Retrabalho', 'field', ['descricao', 'descrever'])
    ].filter(Boolean);
    if (sectionNumber === 4) {
        const grid = document.querySelector('#retrabalhForm .radio-grid');
        return grid ? [{ element: grid, label: 'Motivo do Retrabalho', type: 'motive', prefixes: ['motivo'] }] : [];
    }
    if (sectionNumber === 5) {
        return [...document.querySelectorAll('#operacoesBody tr')].flatMap((row, rowIndex) => {
            const fields = [...row.querySelectorAll('input[type="text"]')];
            const labels = ['Operação a Realizar', 'Centro de Trabalho', 'Tempo Previsto'];
            return fields.map((element, index) => ({ element, label: `${labels[index]} — linha ${rowIndex + 1}`, type: index === 0 ? 'digits' : 'field', prefixes: [] }));
        });
    }
    if (sectionNumber === 6) {
        return [...document.querySelectorAll('#materialsBody tr')].flatMap((row, rowIndex) => {
            const fields = [...row.querySelectorAll('input[type="text"], input[type="number"]')];
            const labels = ['Material Adicionado', 'Quantidade Adicionada', 'Material Retirado', 'Quantidade Retirada'];
            const targets = fields.map((element, index) => ({ element, label: `${labels[index]} — linha ${rowIndex + 1}`, type: element.type === 'number' ? 'number' : 'field', prefixes: [] }));
            const condition = row.querySelector('.cond-wrap');
            if (condition) targets.push({ element: condition, label: `Condição do Material — linha ${rowIndex + 1}`, type: 'condition', prefixes: [] });
            return targets;
        });
    }
    return [];
}
function buildAllFormVoiceTargets() {
    const targets = [];
    for (let section = 1; section <= 6; section += 1) {
        buildVoiceTargets(section).forEach(target => targets.push({ ...target, section }));
    }
    return targets;
}
function clearVoiceTargetVisuals() {
    document.querySelectorAll('.voice-input-active,.voice-field-active,.voice-cell-active,.voice-choice-active,.voice-section-active').forEach(element => element.classList.remove('voice-input-active','voice-field-active','voice-cell-active','voice-choice-active','voice-section-active'));
}
function setVoicePrompt(sectionNumber, message = '') {
    const prompt = document.getElementById('formVoicePrompt');
    if (prompt) prompt.textContent = message;
}
function setActiveVoiceTarget(target) {
    clearVoiceTargetVisuals();
    document.querySelectorAll('#retrabalhForm .voice-preselected').forEach(item => item.classList.remove('voice-preselected'));
    if (!target?.element) return;
    activeVoiceSection = target.section || activeVoiceSection || 1;
    lastVoiceField = target.element;
    const section = target.element.closest('.form-section');
    if (section) section.classList.add('voice-section-active');
    if (target.type === 'motive') target.element.classList.add('voice-choice-active');
    else if (target.type === 'condition') {
        const cell = target.element.closest('td');
        (cell || target.element).classList.add('voice-cell-active');
    } else {
        target.element.classList.add('voice-input-active');
        const group = target.element.closest('.form-group');
        const cell = target.element.closest('td');
        if (group) group.classList.add('voice-field-active');
        else if (cell) cell.classList.add('voice-cell-active');
    }
    setVoicePrompt(null, `Ouvindo • ${target.label}`);
    const scrollTarget = target.element.closest('.form-group, td, .radio-grid') || target.element;
    scrollTarget.scrollIntoView({ behavior:'smooth', block:'center' });
}
function resetVoiceSilenceTimer() {
    clearTimeout(voiceSilenceTimer);
    if (!voiceSessionActive) return;
    voiceSilenceTimer = window.setTimeout(() => stopSectionVoiceSession('Tempo de escuta encerrado. Toque no microfone para continuar.'), VOICE_SILENCE_MS);
}
function currentVoiceButton() { return document.getElementById('formVoiceBtn'); }
function scheduleVoiceRestart() {
    clearTimeout(voiceRestartTimer);
    if (!voiceSessionActive || !speechRecognition) return;
    voiceRestartTimer = window.setTimeout(() => {
        if (!voiceSessionActive || voiceListening) return;
        try { speechRecognition.start(); } catch (error) { console.warn('[Voz] Reinício aguardando disponibilidade:', error); }
    }, 350);
}
function finishVoiceSection() {
    lastVoiceField = null;
    stopSectionVoiceSession('', true);
    setVoicePrompt(null, 'Formulário preenchido por voz ✓');
    window.setTimeout(() => { if (!voiceSessionActive) setVoicePrompt(null, ''); }, 2600);
}
function advanceVoiceTarget() {
    const current = voiceSectionTargets[voiceTargetIndex];
    if (current?.type === 'motive' && document.getElementById('mr9')?.checked && !voiceSectionTargets.some(target => target.element?.id === 'outrosMotivo')) {
        const other = document.getElementById('outrosMotivo');
        if (other) voiceSectionTargets.splice(voiceTargetIndex + 1, 0, { element:other, label:'Especifique o Motivo', type:'field', prefixes:['outro motivo','motivo outros'], section:4 });
    }
    voiceTargetIndex += 1;
    if (voiceTargetIndex >= voiceSectionTargets.length) { finishVoiceSection(); return; }
    setActiveVoiceTarget(voiceSectionTargets[voiceTargetIndex]);
    resetVoiceSilenceTimer();
}
function applyTranscriptToVoiceTarget(transcript) {
    const target = voiceSectionTargets[voiceTargetIndex];
    if (!target?.element) return false;
    const normalized = normalizeVoiceText(transcript);
    if (/^(parar|cancelar|encerrar)$/.test(normalized)) { stopSectionVoiceSession('Escuta encerrada.'); return true; }
    if (/^(pular|proximo|proxima|avancar|avanca)$/.test(normalized)) { advanceVoiceTarget(); return true; }
    // Comando direto de condicao deve marcar a flag da linha em foco,
    // mesmo quando a escuta estiver em outra celula da mesma linha.
    if (materialConditionVoiceChoice(transcript) >= 0 && target.section === 6) {
        const rowCondition = target.element.closest('tr')?.querySelector('.cond-wrap');
        const conditionTarget = voiceSectionTargets.find(item => item.type === 'condition' && item.element === rowCondition);
        if (conditionTarget && setMaterialConditionByVoice(conditionTarget, transcript)) {
            if (target.type === 'condition') advanceVoiceTarget();
            else { setVoicePrompt(null, 'Condição do material registrada. Continue no campo atual.'); resetVoiceSilenceTimer(); }
            return true;
        }
    }
    let applied = false;
    if (target.type === 'unit') applied = selectUnitByVoice(transcript);
    else if (target.type === 'motive') applied = selectMotiveByVoice(transcript);
    else if (target.type === 'condition') applied = setMaterialConditionByVoice(target, transcript);
    else if (target.type === 'date') {
        const date = parseVoiceDate(transcript);
        if (date) { target.element.value = date; dispatchVoiceFieldEvents(target.element); applied = true; }
    } else if (target.type === 'productionOrders') {
        const value = parseProductionOrdersVoice(stripVoicePrefix(transcript, target.prefixes));
        if (value) { target.element.value = value; dispatchVoiceFieldEvents(target.element); applied = true; }
    } else if (target.type === 'digits') {
        const raw = stripVoicePrefix(transcript, target.prefixes);
        let value = sanitizeOperationCode(raw);
        if (!value) {
            const number = spokenNumberToNumber(raw);
            if (number !== null) value = String(number);
        }
        if (value) { target.element.value = value; dispatchVoiceFieldEvents(target.element); applied = true; }
    } else if (target.type === 'number') {
        const number = spokenNumberToNumber(stripVoicePrefix(transcript, target.prefixes));
        if (number !== null) { target.element.value = number; dispatchVoiceFieldEvents(target.element); applied = true; }
    } else {
        const value = stripVoicePrefix(transcript, target.prefixes);
        if (value) { target.element.value = value; dispatchVoiceFieldEvents(target.element); applied = true; }
    }
    if (applied) advanceVoiceTarget();
    else {
        setVoicePrompt(null, `Não reconheci • ${target.label}. Tente novamente.`);
        resetVoiceSilenceTimer();
    }
    return applied;
}
function stopSectionVoiceSession(message = '', silent = false) {
    voiceSessionActive = false;
    clearTimeout(voiceSilenceTimer);
    clearTimeout(voiceRestartTimer);
    voiceSilenceTimer = null;
    voiceRestartTimer = null;
    if (speechRecognition && voiceListening) {
        try { speechRecognition.stop(); } catch (error) { console.warn('[Voz] Não foi possível interromper a escuta:', error); }
    }
    const button = currentVoiceButton();
    if (button) { button.classList.remove('is-listening'); button.setAttribute('aria-pressed','false'); }
    clearVoiceTargetVisuals();
    setVoicePrompt(null, silent ? '' : message);
    if (!silent && message) window.setTimeout(() => { if (!voiceSessionActive) setVoicePrompt(null, ''); }, 2400);
    activeVoiceSection = null;
    voiceSectionTargets = [];
    voiceTargetIndex = -1;
}
function findVoiceTargetIndexForElement(targets, element) {
    if (!element) return -1;
    return targets.findIndex(target => target.element === element || target.element?.contains?.(element));
}
function setVoiceTargetFromElement(element) {
    if (!voiceSessionActive || !element) return false;
    const index = findVoiceTargetIndexForElement(voiceSectionTargets, element);
    if (index < 0) return false;
    voiceTargetIndex = index;
    setActiveVoiceTarget(voiceSectionTargets[index]);
    resetVoiceSilenceTimer();
    return true;
}
function startFormVoiceSession() {
    if (!speechRecognition) {
        showAlert('O reconhecimento de voz não está disponível neste navegador. Utilize o preenchimento manual.','error');
        return;
    }
    const targets = buildAllFormVoiceTargets();
    if (!targets.length) { showAlert('Não há campos disponíveis para preenchimento por voz.','error'); return; }
    stopFilterVoiceSession('', true);
    stopSectionVoiceSession('', true);
    voiceSectionTargets = targets;
    const selectedIndex = findVoiceTargetIndexForElement(targets, lastVoiceField);
    voiceTargetIndex = selectedIndex >= 0 ? selectedIndex : 0;
    voiceSessionActive = true;
    const button = currentVoiceButton();
    if (button) { button.classList.add('is-listening'); button.setAttribute('aria-pressed','true'); }
    setActiveVoiceTarget(voiceSectionTargets[voiceTargetIndex]);
    resetVoiceSilenceTimer();
    scheduleVoiceRestart();
}
function toggleFormVoice() {
    if (voiceSessionActive) { stopSectionVoiceSession('Escuta encerrada.'); return; }
    startFormVoiceSession();
}
function toggleSectionVoice() { toggleFormVoice(); }
function initVoiceAssistant() {
    const button = document.getElementById('formVoiceBtn');
    if (!button) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { button.disabled = true; button.title = 'Reconhecimento de voz não disponível neste navegador.'; return; }
    const form = document.getElementById('retrabalhForm');
    if (form && !form.dataset.voiceFocusBound) {
        form.dataset.voiceFocusBound = 'true';
        const rememberField = event => {
            const field = event.target.closest?.('input,select,textarea');
            if (!field || !form.contains(field)) return;
            lastVoiceField = field;
            form.querySelectorAll('.voice-preselected').forEach(item => item.classList.remove('voice-preselected'));
            field.classList.add('voice-preselected');
            if (voiceSessionActive) setVoiceTargetFromElement(field);
        };
        form.addEventListener('focusin', rememberField);
        form.addEventListener('pointerdown', rememberField);
    }
    speechRecognition = new Recognition();
    speechRecognition.lang = 'pt-BR';
    speechRecognition.continuous = true;
    speechRecognition.interimResults = false;
    speechRecognition.maxAlternatives = 1;
    speechRecognition.onstart = () => { voiceListening = true; };
    speechRecognition.onresult = event => {
        resetVoiceSilenceTimer();
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (!result.isFinal || !voiceSessionActive) continue;
            const transcript = result[0]?.transcript?.trim() || '';
            if (transcript) applyTranscriptToVoiceTarget(transcript);
        }
    };
    speechRecognition.onerror = event => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { stopSectionVoiceSession('Permissão do microfone negada.'); return; }
        if (event.error === 'audio-capture') { stopSectionVoiceSession('Nenhum microfone disponível.'); return; }
        if (event.error === 'no-speech' && voiceSessionActive) { setVoicePrompt(null, `Ainda ouvindo • ${voiceSectionTargets[voiceTargetIndex]?.label || 'campo atual'}`); return; }
        if (voiceSessionActive) setVoicePrompt(null, 'Falha momentânea no reconhecimento. Continuando a escuta…');
    };
    speechRecognition.onend = () => { voiceListening = false; if (voiceSessionActive) scheduleVoiceRestart(); };
}
window.toggleFormVoice = toggleFormVoice;
window.toggleSectionVoice = toggleSectionVoice;

/* ══════════════════════════════════════════════════
   VOZ — FILTROS DE SOLICITAÇÕES
══════════════════════════════════════════════════ */
function buildFilterVoiceTargets() {
    const defs = [
        ['filterNumeroRetrabalho','Nº do Retrabalho','text'],['filterResponsavel','Responsável','text'],
        ['filterSolicitante','Solicitante','text'],['filterData','Data','date'],['filterSetor','Setor Executante','text'],
        ['filterOrdem','Ordem de Produção','text'],['filterUnidade','Unidade ou código SAP','text'],['filterStatus','Etapa do fluxo','status']
    ];
    return defs.map(([id,label,type]) => {
        const element = document.getElementById(id);
        return element ? { element, label, type } : null;
    }).filter(Boolean);
}
function clearFilterVoiceVisuals() {
    document.querySelectorAll('.filter-group.filter-voice-active').forEach(group => group.classList.remove('filter-voice-active'));
}
function setFilterVoicePrompt(message = '') {
    const prompt = document.getElementById('filterVoicePrompt');
    if (prompt) prompt.textContent = message;
}
function setActiveFilterVoiceTarget(target) {
    clearFilterVoiceVisuals();
    document.querySelectorAll('#listModal .filter-voice-preselected').forEach(item => item.classList.remove('filter-voice-preselected'));
    if (!target?.element) return;
    lastFilterVoiceField = target.element;
    const group = target.element.closest('.filter-group');
    if (group) group.classList.add('filter-voice-active');
    setFilterVoicePrompt(`Ouvindo • ${target.label}`);
    target.element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function resetFilterVoiceSilenceTimer() {
    clearTimeout(filterVoiceSilenceTimer);
    if (!filterVoiceSessionActive) return;
    filterVoiceSilenceTimer = window.setTimeout(() => stopFilterVoiceSession('Tempo de escuta encerrado. Toque no microfone para continuar.'), FILTER_VOICE_SILENCE_MS);
}
function scheduleFilterVoiceRestart() {
    clearTimeout(filterVoiceRestartTimer);
    if (!filterVoiceSessionActive || !filterSpeechRecognition) return;
    filterVoiceRestartTimer = window.setTimeout(() => {
        if (!filterVoiceSessionActive || filterVoiceListening) return;
        try { filterSpeechRecognition.start(); } catch (error) { console.warn('[Filtros/Voz] Reinício aguardando disponibilidade:', error); }
    }, 350);
}
function stopFilterVoiceSession(message = '', silent = false) {
    filterVoiceSessionActive = false;
    clearTimeout(filterVoiceSilenceTimer);
    clearTimeout(filterVoiceRestartTimer);
    filterVoiceSilenceTimer = null;
    filterVoiceRestartTimer = null;
    if (filterSpeechRecognition && filterVoiceListening) {
        try { filterSpeechRecognition.stop(); } catch (error) { console.warn('[Filtros/Voz] Não foi possível interromper a escuta:', error); }
    }
    const button = document.getElementById('filterVoiceBtn');
    if (button) { button.classList.remove('is-listening'); button.setAttribute('aria-pressed', 'false'); }
    clearFilterVoiceVisuals();
    setFilterVoicePrompt(silent ? '' : message);
    if (!silent && message) window.setTimeout(() => { if (!filterVoiceSessionActive) setFilterVoicePrompt(''); }, 2600);
    filterVoiceTargets = [];
    filterVoiceIndex = -1;
}
function advanceFilterVoiceTarget() {
    filterVoiceIndex += 1;
    if (filterVoiceIndex >= filterVoiceTargets.length) {
        stopFilterVoiceSession('', true);
        setFilterVoicePrompt('Filtros preenchidos por voz ✓');
        window.setTimeout(() => setFilterVoicePrompt(''), 2600);
        return;
    }
    setActiveFilterVoiceTarget(filterVoiceTargets[filterVoiceIndex]);
    resetFilterVoiceSilenceTimer();
}
function applyTranscriptToFilterTarget(transcript) {
    const target = filterVoiceTargets[filterVoiceIndex];
    if (!target?.element) return false;
    const normalized = normalizeVoiceText(transcript);
    if (/^(parar|cancelar|encerrar)$/.test(normalized)) { stopFilterVoiceSession('Escuta encerrada.'); return true; }
    if (/^(pular|proximo|proxima|avancar|avanca)$/.test(normalized)) { advanceFilterVoiceTarget(); return true; }
    let value = String(transcript || '').trim();
    if (target.type === 'date') {
        const date = parseVoiceDate(value);
        if (!date) { setFilterVoicePrompt(`Não reconheci a data. Repita: ${target.label}`); resetFilterVoiceSilenceTimer(); return false; }
        value = date;
    } else if (target.type === 'status') {
        updateWorkflowStatusFilter();
        const options = [...target.element.options].filter(option => option.value);
        const directOption = options.find(option => {
            const label = normalizeVoiceText(option.textContent || '');
            return label === normalized || label.includes(normalized) || normalized.includes(label);
        });
        if (directOption) value = directOption.value;
        else if (normalized.includes('pcp') || normalized.includes('aguardando') || normalized.includes('analise')) value = 'pcp';
        else if (normalized.includes('retorno') || normalized.includes('producao')) value = 'production';
        else if (normalized.includes('retrabalho') || normalized.includes('ordem')) value = 'rework';
        else { setFilterVoicePrompt('Diga uma das etapas disponíveis no filtro.'); resetFilterVoiceSilenceTimer(); return false; }
        if (!options.some(option => option.value === value)) {
            setFilterVoicePrompt('Essa etapa não está disponível nas solicitações atuais.');
            resetFilterVoiceSilenceTimer();
            return false;
        }
    }
    if (!value) return false;
    target.element.value = value;
    target.element.dispatchEvent(new Event('input', { bubbles: true }));
    target.element.dispatchEvent(new Event('change', { bubbles: true }));
    applyFilters();
    advanceFilterVoiceTarget();
    return true;
}
function startFilterVoiceSession() {
    if (!filterSpeechRecognition) return;
    stopSectionVoiceSession('', true);
    stopFilterVoiceSession('', true);
    filterVoiceTargets = buildFilterVoiceTargets();
    if (!filterVoiceTargets.length) return;
    const selectedIndex = findVoiceTargetIndexForElement(filterVoiceTargets, lastFilterVoiceField);
    filterVoiceIndex = selectedIndex >= 0 ? selectedIndex : 0;
    filterVoiceSessionActive = true;
    const button = document.getElementById('filterVoiceBtn');
    if (button) { button.classList.add('is-listening'); button.setAttribute('aria-pressed', 'true'); }
    setActiveFilterVoiceTarget(filterVoiceTargets[filterVoiceIndex]);
    resetFilterVoiceSilenceTimer();
    scheduleFilterVoiceRestart();
}
function toggleFilterVoice() {
    if (!filterSpeechRecognition) return;
    if (filterVoiceSessionActive) { stopFilterVoiceSession('Escuta encerrada.'); return; }
    startFilterVoiceSession();
}
function initFilterVoiceAssistant() {
    const button = document.getElementById('filterVoiceBtn');
    if (!button) return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { button.disabled = true; button.title = 'Reconhecimento de voz não disponível neste navegador.'; return; }
    const filterBar = document.querySelector('#listModal .filter-bar');
    if (filterBar && !filterBar.dataset.voiceFocusBound) {
        filterBar.dataset.voiceFocusBound = 'true';
        const rememberFilterField = event => {
            const field = event.target.closest?.('.filter-input');
            if (!field || !filterBar.contains(field)) return;
            lastFilterVoiceField = field;
            filterBar.querySelectorAll('.filter-voice-preselected').forEach(item => item.classList.remove('filter-voice-preselected'));
            field.closest('.filter-group')?.classList.add('filter-voice-preselected');
            if (!filterVoiceSessionActive) return;
            const index = findVoiceTargetIndexForElement(filterVoiceTargets, field);
            if (index < 0) return;
            filterVoiceIndex = index;
            setActiveFilterVoiceTarget(filterVoiceTargets[index]);
            resetFilterVoiceSilenceTimer();
        };
        filterBar.addEventListener('focusin', rememberFilterField);
        filterBar.addEventListener('pointerdown', rememberFilterField);
    }
    filterSpeechRecognition = new Recognition();
    filterSpeechRecognition.lang = 'pt-BR';
    filterSpeechRecognition.continuous = true;
    filterSpeechRecognition.interimResults = false;
    filterSpeechRecognition.maxAlternatives = 1;
    filterSpeechRecognition.onstart = () => { filterVoiceListening = true; };
    filterSpeechRecognition.onresult = event => {
        resetFilterVoiceSilenceTimer();
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (!result.isFinal || !filterVoiceSessionActive) continue;
            const transcript = result[0]?.transcript?.trim() || '';
            if (transcript) applyTranscriptToFilterTarget(transcript);
        }
    };
    filterSpeechRecognition.onerror = event => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { stopFilterVoiceSession('Permissão do microfone negada.'); return; }
        if (event.error === 'audio-capture') { stopFilterVoiceSession('Nenhum microfone disponível.'); return; }
        if (event.error === 'no-speech' && filterVoiceSessionActive) { setFilterVoicePrompt(`Ainda ouvindo • ${filterVoiceTargets[filterVoiceIndex]?.label || 'filtro atual'}`); return; }
        if (filterVoiceSessionActive) setFilterVoicePrompt('Falha momentânea no reconhecimento. Continuando a escuta…');
    };
    filterSpeechRecognition.onend = () => { filterVoiceListening = false; if (filterVoiceSessionActive) scheduleFilterVoiceRestart(); };
}
window.toggleFilterVoice = toggleFilterVoice;

/* ══════════════════════════════════════════════════
     VALIDAÇÃO
  ══════════════════════════════════════════════════ */
  function validateForm() {
    const checks = [
      [!document.getElementById('unidade').value, 'Por favor, selecione uma unidade de fabrica\u00e7\u00e3o.'],
      [!document.getElementById('solicitante').value.trim(), 'Por favor, preencha o nome do solicitante.'],
      [!document.getElementById('data').value, 'Por favor, preencha a data da solicita\u00e7\u00e3o.'],
      [!document.getElementById('setorExecutante').value.trim(), 'Por favor, preencha o setor executante.'],
      [!document.getElementById('ordensProducao').value.trim(), 'Por favor, preencha a ordem de produ\u00e7\u00e3o.'],
      [!(document.getElementById('quantidadeRetrabalho').value > 0), 'Por favor, insira uma quantidade v\u00e1lida.'],
      [!document.getElementById('descricaoRetrabalho').value.trim(), 'Por favor, descreva o retrabalho.'],
      [!document.querySelector('input[name="motivo"]:checked'), 'Por favor, selecione um motivo para o retrabalho.']
    ];
    for (const [cond, msg] of checks) {
      if (cond) { showAlert(msg, 'error'); return false; }
    }
    const productionOrders = document.getElementById('ordensProducao').value.trim();
    if (productionOrders && !/^\d{1,12}(,\d{1,12})*$/.test(productionOrders)) {
      showAlert('Informe apenas ordens num\u00e9ricas separadas por v\u00edrgula, com no m\u00e1ximo 12 d\u00edgitos por ordem.', 'error');
      document.getElementById('ordensProducao').focus();
      return false;
    }
    const invalidOperation = [...document.querySelectorAll('#operacoesBody .operation-code-input')].find(input => input.value && !/^\d+$/.test(input.value));
    if (invalidOperation) {
      showAlert('O campo Opera\u00e7\u00e3o a Realizar aceita somente n\u00fameros.', 'error');
      invalidOperation.focus();
      return false;
    }
    const motivo = document.querySelector('input[name="motivo"]:checked');
    if (motivo.id === 'mr9' && !document.getElementById('outrosMotivo').value.trim()) {
      showAlert('Por favor, especifique o outro motivo.', 'error');
      return false;
    }
    return true;
  }
  function collectFormData() {
    const sel  = document.getElementById('unidade').value;
    const unit = unitsDatabase[sel];
    const tables = document.querySelectorAll('.materials-table');
    // Operações
    const operacoesList = [];
    if (tables[0]) {
        tables[0].querySelectorAll('tbody tr').forEach((row, i) => {
            const ins = row.querySelectorAll('input');
            if (ins.length === 3) {
                const [op, ct, tp] = [ins[0].value.trim(), ins[1].value.trim(), ins[2].value.trim()];
                if (op || ct || tp) operacoesList.push({
                    numero: i + 1,
                    operacao: op,
                    centroTrabalho: ct,
                    tempoPrevisto: tp
                });
            }
        });
    }
    // Materiais
    const materiaisList = [];
    if (tables[1]) {
        tables[1].querySelectorAll('tbody tr').forEach((row, i) => {
            const ins = row.querySelectorAll('input[type=text], input[type=number]');
            const chk = row.querySelectorAll('input[type=checkbox]');
            if (ins.length >= 4) {
                const [mA, qA, mR, qR] = [ins[0].value.trim(), ins[1].value.trim(), ins[2].value.trim(), ins[3].value.trim()];
                let cond = 'Não informada';
                if (chk[0]?.checked) cond = 'Bom para uso';
                else if (chk[1]?.checked) cond = 'Sucatear';
                if (mA || mR || qA || qR) materiaisList.push({
                    numero: i + 1,
                    materialAdicionado: mA,
                    quantidadeAdicionada: qA,
                    materialRetirado: mR,
                    quantidadeRetirada: qR,
                    condicaoMaterial: cond
                });
            }
        });
    }
    const motivoEl = document.querySelector('input[name="motivo"]:checked');
    let motivoVal  = motivoEl?.value || '';
    if (motivoEl?.id === 'mr9') motivoVal = `MR9 - Outros: ${document.getElementById('outrosMotivo').value.trim()}`;
    return {
        // Campos preservados no esquema de solicitacao local
        unidade:              unit.nome,
        sapcode:              unit.sapCode,
        responsavel:          unit.responsavel,
        responsavelemail:     unit.email,
        solicitante:          document.getElementById('solicitante').value.trim(),
        data:                 document.getElementById('data').value,
        setorexecutante:      document.getElementById('setorExecutante').value.trim(),
        ordensproducao:       document.getElementById('ordensProducao').value.trim(),
        quantidaderetrabalho: Number (document.getElementById('quantidadeRetrabalho').value),
        descricaoretrabalho:  document.getElementById('descricaoRetrabalho').value.trim(),
        motivo:               motivoVal,
        operacoes:            operacoesList,    // ← array nativo (sem JSON.stringify)
        materiais:            materiaisList,    // ← array nativo (sem JSON.stringify)
        timestamp:            new Date().toLocaleString('pt-BR'),
    };
}
// ─────────────────────────────────────────
// SALVAR NO ARMAZENAMENTO LOCAL
// ─────────────────────────────────────────
async function saveToLocal(d) {
  // So confirma sucesso depois que o navegador armazenou efetivamente o registro.
  const record=localDB.createRequest(d);
  return record.numero_retrabalho;
}

// ─────────────────────────────────────────
// SUBMETER FORMULÁRIO
// ─────────────────────────────────────────
function setSubmissionGuard(active) {
    submissionInProgress = Boolean(active);
    const screen = document.getElementById('submissionSafetyScreen');
    const formModal = document.getElementById('formModal');
    const formContent = document.querySelector('#formModal .modal-content');
    const loading = document.getElementById('loadingIndicator');
    const btnSubmit = document.querySelector('#formModal .btn-primary');
    const btnCancel = document.querySelector('#formModal .btn-secondary');
    const closeButton = document.querySelector('#formModal .close-btn');
    if (screen) {
        screen.classList.toggle('show', submissionInProgress);
        screen.setAttribute('aria-hidden', submissionInProgress ? 'false' : 'true');
    }
    if (formModal) {
        formModal.classList.toggle('submission-locked', submissionInProgress);
        formModal.setAttribute('aria-busy', submissionInProgress ? 'true' : 'false');
    }
    if (formContent) formContent.inert = submissionInProgress;
    if (loading) loading.style.display = 'none';
    if (btnSubmit) btnSubmit.disabled = submissionInProgress;
    if (btnCancel) btnCancel.disabled = submissionInProgress;
    if (closeButton) closeButton.disabled = submissionInProgress;
}
async function submitForm() {
    if (submissionInProgress || !validateForm()) return;
    setSubmissionGuard(true);
    try {
        const data = collectFormData();
        const numeroRetrabalho = await saveToLocal(data);
        setSubmissionGuard(false);
        exibirSucesso();
        const savedNotice=document.getElementById('successLocalStatus');
        if(savedNotice){savedNotice.style.display='block';savedNotice.textContent=`Retrabalho Nº ${numeroRetrabalho} salvo neste navegador. Sem sincronização entre dispositivos.`;}

    } catch (err) {
        setSubmissionGuard(false);
        const message = String(err?.message || 'Não foi possível registrar a solicitação.');
        showAlert(message, 'error');
    }
}
// ─────────────────────────────────────────
// IMPLANTAR ORDEM
// ─────────────────────────────────────────
async function openImplantarModal() {
    selectedImplantarId = null;
    document.getElementById('implantarForm').style.display   = 'none';
    document.getElementById('btnExcluirPendenciaPCP').style.display = 'none';
    document.getElementById('implantarFilterNumero').value   = '';
    document.getElementById('implantarFilterOP').value       = '';
    document.getElementById('implantarFilterUnidade').value  = '';
    document.getElementById('implantarFilterStatus').value   = 'pending';
    const successNotice = document.getElementById('implantarSuccessNotice');
    if (successNotice) successNotice.classList.remove('show');
    openModal('implantarModal');
    await loadImplantarList();
}
async function loadImplantarList() {
  const body=document.getElementById('implantarListBody');
  body.setAttribute('aria-busy','true');
  try {
    allImplantarSolicitations=localDB.listRequests();
    filterImplantarList();
  }catch(error){
    body.innerHTML=`<div class="list-empty"><h3>Erro ao abrir registros</h3><p>${escHTML(error.message)}</p></div>`;
  }finally {body.setAttribute('aria-busy','false');}
}

function filterImplantarList() {
    const fNumero = document.getElementById('implantarFilterNumero').value.trim();
    const fOP = document.getElementById('implantarFilterOP').value.trim().toLowerCase();
    const fUnidade = document.getElementById('implantarFilterUnidade').value.trim().toLowerCase();
    const statusMode = document.getElementById('implantarFilterStatus')?.value || 'pending';
    const filtered = allImplantarSolicitations.filter(s => {
        const matchOP = !fOP || (s.ordensproducao || '').toLowerCase().includes(fOP);
        const matchUnidade = !fUnidade || (s.unidade || '').toLowerCase().includes(fUnidade)
            || (s.sapcode || '').toLowerCase().includes(fUnidade);
        const hasOrder = Boolean(String(s.ordemretrabalho || '').trim());
        const matchStatus = statusMode === 'all'
            ? true
            : statusMode === 'released'
                ? hasOrder
                : !hasOrder;
        const matchNumero = !fNumero || String(s.numero_retrabalho ?? '').includes(fNumero);
        return matchNumero && matchOP && matchUnidade && matchStatus;
    });
    renderImplantarList(filtered);
}
function clearImplantarFilters(button) {
    flashControlFeedback(button);
    document.getElementById('implantarFilterNumero').value = '';
    document.getElementById('implantarFilterOP').value = '';
    document.getElementById('implantarFilterUnidade').value = '';
    const status = document.getElementById('implantarFilterStatus');
    if (status) status.value = 'pending';
    filterImplantarList();
}
function renderImplantarList(items) {
    const body = document.getElementById('implantarListBody');
    if (items.length === 0) {
        body.innerHTML = `
            <div class="list-empty">
                <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <h3>Nenhum retrabalho encontrado</h3>
                <p>Não há registros para a situação e os filtros selecionados.</p>
            </div>`;
        return;
    }
    body.innerHTML = items.map(s => {
        const isSelected = s.id === selectedImplantarId;
        const hasOrdem   = !!s.ordemretrabalho;
        return `
            <div class="implantar-card ${isSelected ? 'selected' : ''} ${hasOrdem ? 'implanted' : ''}"
                 onclick="selectParaImplantar('${s.id}')">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:1rem;">
                    <div>
                        <div style="font-size:.78rem; font-weight:700; color:var(--text-light); text-transform:uppercase;">
                            Retrabalho Nº ${s.numero_retrabalho || '—'} &nbsp;·&nbsp;
                            Ordem de Produção: <strong style="color:var(--primary)">${escHTML(s.ordensproducao || '—')}</strong>
                        </div>
                        <div style="font-size:.95rem; font-weight:700; color:var(--text-body); margin-top:2px;">
                            ${escHTML(s.unidade || '—')} — ${escHTML(s.sapcode || '')}
                        </div>
                        <div style="font-size:.82rem; color:var(--text-light); margin-top:2px;">
                            ${escHTML(s.solicitante || '—')} · ${formatDateBR(s.data)}
                        </div>
                    </div>
                    <div style="flex-shrink:0;">
                        ${hasOrdem
                            ? `<span class="meta-chip chip-ot" style="padding:4px 12px;">✅ Ordem de Retrabalho: ${escHTML(s.ordemretrabalho)}</span>`
                            : `<span class="meta-chip chip-pendente" style="padding:4px 12px;">⏳ Pendente de Ordem de Retrabalho</span>`}
                    </div>
                </div>
            </div>`;
    }).join('');
}
function selectParaImplantar(id) {
    selectedImplantarId = id;
    const s = allImplantarSolicitations.find(x => x.id === id);
    if (!s) return;
    filterImplantarList(); // re-renderiza para marcar o selected
    const info = document.getElementById('implantarSelectedInfo');
    info.innerHTML = `
        <strong>Retrabalho Nº ${s.numero_retrabalho || '—'}</strong> &nbsp;·&nbsp;
        Ordem de Produção: <strong style="color:var(--primary)">${escHTML(s.ordensproducao || '—')}</strong> &nbsp;·&nbsp;
        ${escHTML(s.unidade || '—')} (${escHTML(s.sapcode || '')})
        ${s.ordemretrabalho
            ? `<br><span style="color:#1B5E20; font-weight:600; margin-top:4px; display:inline-block;">
               ⚠️ Já possui Ordem de Retrabalho: ${escHTML(s.ordemretrabalho)} — você pode substituir.</span>`
            : ''}`;
    document.getElementById('ordemRetrabalhoInput').value  = s.ordemretrabalho || '';
    document.getElementById('implantadoPorInput').value    = s.implantado_por  || '';
    const deleteBtn = document.getElementById('btnExcluirPendenciaPCP');
    if (deleteBtn) deleteBtn.style.display = String(s.ordemretrabalho || '').trim() ? 'none' : 'flex';
    const form = document.getElementById('implantarForm');
    form.style.display = 'block';
    form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function confirmarImplantacao() {
    if (!selectedImplantarId) return;
    const ordemInput = document.getElementById('ordemRetrabalhoInput').value.trim();
    const inputEl = document.getElementById('ordemRetrabalhoInput');
    if (!ordemInput) {
        inputEl.style.borderColor = 'var(--danger)';
        inputEl.focus();
        return;
    }
    inputEl.style.borderColor = '';
    const implantadoPor = document.getElementById('implantadoPorInput').value.trim();
    const btn = document.getElementById('btnConfirmarImplantacao');
    const errEl = document.getElementById('implantarFormError');
    const successNotice = document.getElementById('implantarSuccessNotice');
    const successText = document.getElementById('implantarSuccessText');
    const selected = allImplantarSolicitations.find(item => String(item.id) === String(selectedImplantarId));
    const ordemProducao = selected?.ordensproducao || '—';
    if (successNotice) successNotice.classList.remove('show');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.innerHTML = '<span class="button-progress-dot" aria-hidden="true"></span> Salvando...';
    try {
        const implantadoEm = new Date().toISOString();
        localDB.updateRequest(selectedImplantarId,{ordemretrabalho:ordemInput,implantado_em:implantadoEm,implantado_por:implantadoPor||null});
        [allImplantarSolicitations, allSolicitations].forEach(arr => {
            const idx = arr.findIndex(x => String(x.id) === String(selectedImplantarId));
            if (idx !== -1) {
                arr[idx].ordemretrabalho = ordemInput;
                arr[idx].implantado_em = implantadoEm;
                arr[idx].implantado_por = implantadoPor || null;
            }
        });
        clearProductionReturnViewed(selectedImplantarId);
        workflowAttentionShownIds.delete(String(selectedImplantarId));
        if (successText) successText.textContent = `Ordem de Retrabalho ${ordemInput} vinculada com sucesso à Ordem de Produção ${ordemProducao}.`;
        if (successNotice) {
            successNotice.classList.add('show');
            successNotice.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        selectedImplantarId = null;
        document.getElementById('implantarForm').style.display = 'none';
        filterImplantarList();
        renderFolderSolicitationPreview(allSolicitations.slice(0, 5));
        if (document.getElementById('listModal')?.classList.contains('show')) applyFilters();
        btn.disabled = false;
        btn.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Confirmar Implantação';
    } catch (err) {
        btn.disabled = false;
        btn.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Confirmar Implantação';
        errEl.textContent = `Erro ao salvar: ${err.message}`;
        errEl.style.display = 'block';
        errEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        setTimeout(() => { errEl.style.display = 'none'; }, 5000);
    }
}

// Exclui exclusivamente solicitacoes ainda sem ordem, depois de confirmacao PCP.
async function excluirPendenciaPCP() {
    const id = String(selectedImplantarId ?? '');
    const item = allImplantarSolicitations.find(row => String(row.id) === id);
    if (!id || !item || !hasPCPManagementAccess()) return;
    if (String(item.ordemretrabalho || '').trim()) return;
    const confirmada = await askManagementConfirmation({
        title: 'Excluir pendência de retrabalho?',
        message: `O Retrabalho Nº ${item.numero_retrabalho ?? '—'}, aberto sem Ordem de Retrabalho, será excluído definitivamente. Esta ação não pode ser desfeita.`,
        confirmLabel: 'Excluir pendência'
    });
    if (!confirmada) return;
    const btn = document.getElementById('btnExcluirPendenciaPCP');
    const erro = document.getElementById('implantarFormError');
    if (erro) erro.style.display = 'none';
    if (btn) btn.disabled = true;
    try {
        // Verifica novamente no armazenamento antes de permitir uma exclusao condicional.
        if(!localDB.deleteRequest(id,{onlyPending:true})){
          throw new Error('A pendencia nao foi excluida: ela nao existe mais ou ja possui ordem vinculada.');
        }
        allImplantarSolicitations = allImplantarSolicitations.filter(row => String(row.id) !== id);
        allSolicitations = allSolicitations.filter(row => String(row.id) !== id);
        clearProductionReturnViewed(id);
        workflowAttentionShownIds.delete(id);
        selectedImplantarId = null;
        document.getElementById('implantarForm').style.display = 'none';
        if (btn) btn.style.display = 'none';
        filterImplantarList();
        renderFolderSolicitationPreview(allSolicitations.slice(0,5));
        if (document.getElementById('listModal')?.classList.contains('show')) applyFilters();
        const notice = document.getElementById('implantarSuccessNotice');
        const text = document.getElementById('implantarSuccessText');
        if (text) text.textContent = `Pendência de Retrabalho Nº ${item.numero_retrabalho ?? '—'} excluída.`;
        if (notice) notice.classList.add('show');
    } catch (error) {
        if (erro) {
            erro.textContent = error?.message || 'Não foi possível excluir a pendência.';
            erro.style.display = 'block';
        }
        // A lista local permanece intacta diante de erro ou retorno vazio.
    } finally {
        if (btn) btn.disabled = false;
    }
}
window.excluirPendenciaPCP = excluirPendenciaPCP;

// ─────────────────────────────────────────
// IMPRIMIR DETALHE
// ─────────────────────────────────────────
function printDetail() {
    window.print();
}
/* Fundo cartografico em Canvas local; nenhum script de mapa externo. */
function scheduleHeavyTransportBackground(){
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',()=>window.FacchiniGlobe?.init(),{once:true});
  } else window.FacchiniGlobe?.init();
}

/* ══════════════════════════════════════════════════
   INFORMATIVO DO SISTEMA
══════════════════════════════════════════════════ */
function closeSystemInfoPanel() {
    const panel = document.getElementById('systemInfoPanel');
    const button = document.getElementById('systemInfoFooterBtn');
    if (!panel || !button) return;
    panel.classList.remove('show');
    panel.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('system-info-panel-open');
}
function toggleSystemInfoPanel() {
    const panel = document.getElementById('systemInfoPanel');
    const button = document.getElementById('systemInfoFooterBtn');
    if (!panel || !button) return;
    const willOpen = !panel.classList.contains('show');
    panel.classList.toggle('show', willOpen);
    panel.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    document.body.classList.toggle('system-info-panel-open', willOpen);
}
function initSystemInfoPopover() {
    const panel = document.getElementById('systemInfoPanel');
    const button = document.getElementById('systemInfoFooterBtn');
    const closeButton = document.getElementById('systemInfoCloseBtn');
    if (!panel || !button || button.dataset.systemInfoBound === 'true') return;
    button.dataset.systemInfoBound = 'true';
    panel.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', event => {
        event.stopPropagation();
        toggleSystemInfoPanel();
    });
    closeButton?.addEventListener('click', event => {
        event.stopPropagation();
        closeSystemInfoPanel();
        button.focus({ preventScroll: true });
    });
    panel.addEventListener('click', event => event.stopPropagation());
}

function initDeviceStatusBar() {
    const root = document.documentElement;
    const themeSwitch = document.getElementById('themeSwitch');
    const timeEl = document.getElementById('deviceTime');
    let storedTheme = null;
    try {
        storedTheme = window.localStorage.getItem('facchini_theme');
    } catch (error) {
        console.warn('[Tema] Preferência salva indisponível:', error);
    }
    // Tema inicial fixado em light quando nao existe preferencia; sem alternancia automatica do sistema operacional.
    const applyTheme = theme => {
        const dark = theme === 'dark';
        const resolvedTheme = dark ? 'dark' : 'light';
        root.dataset.theme = resolvedTheme;
        root.style.colorScheme = resolvedTheme;
        if (themeSwitch) {
            themeSwitch.checked = dark;
            themeSwitch.setAttribute('aria-checked', dark ? 'true' : 'false');
        }
        try {
            window.localStorage.setItem('facchini_theme', resolvedTheme);
        } catch (error) {
            console.warn('[Tema] Não foi possível salvar a preferência:', error);
        }
    };
    applyTheme(storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : 'light');
    themeSwitch?.addEventListener('change', event => {
        applyTheme(event.currentTarget.checked ? 'dark' : 'light');
    });
    const timeFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const updateClock = () => {
        if (!timeEl) return;
        const now = new Date();
        const time = timeFormatter.format(now);
        const date = dateFormatter.format(now);
        timeEl.textContent = `${time} • ${date}`;
        timeEl.setAttribute('aria-label', `Data e horário atuais: ${date}, ${time}`);
    };
    updateClock();
    window.setInterval(updateClock, 1000);
}

// ─────────────────────────────────────────────────
// LOGIN / LOGOUT — protege apenas IMPLANTAR ORDEM
// Credenciais demonstrativas: admin / admin; nao utilizar em producao
// ─────────────────────────────────────────────────
function requireLogin(callback) {
    if (
        currentUser &&
        currentProfile
    ) {
        callback();
        return;
    }
    window._pendingAction =
        callback;
    const errEl =
        document.getElementById(
            'loginError'
        );
    const emailEl =
        document.getElementById(
            'loginEmail'
        );
    const senhaEl =
        document.getElementById(
            'loginSenha'
        );
    if (errEl) {
        errEl.style.display =
            'none';
        errEl.textContent =
            '';
    }
    if (emailEl) {
        emailEl.value =
            '';
    }
    if (senhaEl) {
        senhaEl.value =
            '';
    }
    openModal(
        'loginModal'
    );
    window.setTimeout(
        () => {
            if (emailEl) {
                emailEl.focus();
            }
        },
        100
    );
}
async function loginSubmit() {
  const user=document.getElementById('loginEmail');
  const password=document.getElementById('loginSenha');
  const error=document.getElementById('loginError');
  const login=String(user?.value||'').trim();
  const secret=String(password?.value||'');
  if(error){error.textContent='';error.style.display='none';}
  if(login!=='admin'||secret!=='admin'){
    if(error){error.textContent='Usuario ou senha incorretos.';error.style.display='block';}
    if(password){password.value='';password.focus();}
    return;
  }
  await onLoginSuccess({id:'local-admin',login:'admin',email:'admin',
    nome:'Administrador',cargo:'Administrador',ativo:true,unidades:[]});
}

async function onLoginSuccess(profile) {
    if (
        !profile ||
        !profile.ativo
    ) {
        const errEl =
            document.getElementById(
                'loginError'
            );
        if (errEl) {
            errEl.textContent =
                'Usuário não autorizado ou inativo.';
            errEl.style.display =
                'block';
        }
        return;
    }
    currentUser = {
        id:
            profile.id,
        email:
            profile.email
    };
    currentProfile =
        profile;
    const sessionData = {
        id:
            profile.id,
        login: 'admin',
        email:
            profile.email,
        nome:
            profile.nome ||
            '',
        cargo:
            profile.cargo ||
            '',
        unidades:
            Array.isArray(
                profile.unidades
            )
                ? profile.unidades
                : []
    };
    window.sessionStorage.setItem(
        'facchini_pcp_session',
        JSON.stringify(
            sessionData
        )
    );
    // Login demonstrativo local. Nao transmite ou consulta credenciais.

    /*
     * Atualiza badge do usuário.
     */
    const badge =
        document.getElementById(
            'implantarUserBadge'
        );
    const name =
        document.getElementById(
            'implantarUserName'
        );
    if (
        badge &&
        name
    ) {
        name.textContent =
            profile.nome ||
            profile.email;
        badge.style.display =
            'flex';
    }
    /*
     * Limpa e fecha login.
     */
    const emailEl =
        document.getElementById(
            'loginEmail'
        );
    const senhaEl =
        document.getElementById(
            'loginSenha'
        );
    const errEl =
        document.getElementById(
            'loginError'
        );
    if (emailEl) {
        emailEl.value =
            '';
    }
    if (senhaEl) {
        senhaEl.value =
            '';
    }
    if (errEl) {
        errEl.textContent =
            '';
        errEl.style.display =
            'none';
    }
    closeModal(
        'loginModal'
    );
    /*
     * Executa a ação protegida que originou o login.
     */
    if (
        window._pendingAction
    ) {
        const pendingAction =
            window._pendingAction;
        window._pendingAction =
            null;
        await pendingAction();
    }
}
async function logoutUser() {
    window.sessionStorage.removeItem(
        'facchini_pcp_session'
    );
    currentUser =
        null;
    currentProfile =
        null;
    const badge =
        document.getElementById(
            'implantarUserBadge'
        );
    const name =
        document.getElementById(
            'implantarUserName'
        );
    if (badge) {
        badge.style.display =
            'none';
    }
    if (name) {
        name.textContent =
            '';
    }
    closeModal(
        'implantarModal'
    );
}
// ─────────────────────────────────────────────────
// LINHAS DINÂMICAS — Operações e Materiais
// ─────────────────────────────────────────────────
function addRowOperacoes() {
    const tbody = document.getElementById('operacoesBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td><input type="text" class="material-row-input operation-code-input" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Ex: 10"></td>
        <td><input type="text" class="material-row-input" placeholder="Ex: Corte"></td>
        <td><input type="text" class="material-row-input" placeholder="Ex: 2h 30min"></td>
        <td>
            <button type="button" class="btn-remove-row" onclick="removeRow(this)">
                <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
        </td>`;
    tbody.appendChild(tr);
}
function addRowMateriais() {
    const tbody = document.getElementById('materialsBody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td><input type="text"   class="material-row-input" placeholder="Material"></td>
        <td><input type="number" class="material-row-input" placeholder="Qtd"></td>
        <td><input type="text"   class="material-row-input" placeholder="Material"></td>
        <td><input type="number" class="material-row-input" placeholder="Qtd"></td>
        <td>
            <div class="cond-wrap">
                <label class="cond-label"><input type="checkbox" class="material-condition"> Bom para uso</label>
                <label class="cond-label"><input type="checkbox" class="material-condition"> Sucatear</label>
            </div>
        </td>
        <td>
            <button type="button" class="btn-remove-row" onclick="removeRow(this)">
                <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
        </td>`;
    tbody.appendChild(tr);
}
function removeRow(btn) {
    const tr = btn.closest('tr');
    tr.remove();
}
function normalizeUnitLookup(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}
function formatUnitName(value) {
    const roman = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);
    const lowercaseWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
    return String(value || '')
        .trim()
        .toLocaleLowerCase('pt-BR')
        .split(/\s+/)
        .map((word, index) => {
            const upper = word.toUpperCase();
            if (roman.has(upper)) return upper;
            if (index > 0 && lowercaseWords.has(word)) return word;
            return word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1);
        })
        .join(' ');
}
async function loadUnitsDatabase() {
  const select=document.getElementById('unidade');
  if(select){select.disabled=true;select.replaceChildren(new Option('Abrindo unidades locais...',''));}
  try{
    const entries=localDB.listUnits().filter(row=>row.ativo!==false);
    unitsDatabase={};
    for(const row of entries){
      const pessoas=(Array.isArray(row.responsaveis)?row.responsaveis:[]).map(nome=>({nome,email:''}));
      unitsDatabase[row.chave]={nome:formatUnitName(row.nome),nomeOriginal:row.nome,
        sapCode:row.sap_code||'',responsaveis:pessoas,
        responsavel:pessoas.map(p=>p.nome).join(', ')||'—',email:''};
    }
    if(select){
      select.replaceChildren(new Option('Selecione a unidade...',''));
      Object.entries(unitsDatabase).sort((a,b)=>a[1].nome.localeCompare(b[1].nome,'pt-BR'))
        .forEach(([key,val])=>select.add(new Option(val.sapCode?`${val.nome} — ${val.sapCode}`:val.nome,key)));
      select.disabled=false;
    }
    return entries.length;
  }catch(error){
    console.error('[Unidades locais]',error);
    if(select){select.replaceChildren(new Option('Unidades indisponiveis',''));select.disabled=false;}
    return 0;
  }
}

async function openCreateSolicitacaoModal() {
    openModal('formModal');
    const selectUnidade =
        document.getElementById('unidade');
    /*
     * Se já possuímos unidades carregadas,
     * não é necessário consultar novamente.
     */
    if (
        Object.keys(
            unitsDatabase
        ).length > 0
    ) {
        return;
    }
    if (selectUnidade) {
        selectUnidade.disabled =
            true;
        selectUnidade.innerHTML = `
            <option value="">
                Carregando unidades...
            </option>
        `;
    }
    const total =
        await loadUnitsDatabase();
    if (total === 0) {
        console.warn(
            '[Unidades] Nenhuma unidade pôde ser disponibilizada para o formulário.'
        );
    }
}
window.openCreateSolicitacaoModal =
    openCreateSolicitacaoModal;
async function handleCreateRequestFolderToggle(toggle) {
    if (!toggle || !toggle.checked || toggle.dataset.opening === 'true') return;
    toggle.dataset.opening = 'true';
    try { await openCreateSolicitacaoModal(); }
    finally { toggle.checked = false; toggle.dataset.opening = 'false'; }
}
function handleCreateRequestFolderKeydown(event, label) {
    if (!label || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    const toggle = label.querySelector('.create-request-folder__toggle');
    if (!toggle || toggle.dataset.opening === 'true') return;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
}
window.handleCreateRequestFolderToggle = handleCreateRequestFolderToggle;
window.handleCreateRequestFolderKeydown = handleCreateRequestFolderKeydown;
async function openCreateFromFolder(button) {
    if (!button || button.dataset.opening === 'true') return;
    button.dataset.opening = 'true';
    button.classList.add('is-opening');
    try { await openCreateSolicitacaoModal(); }
    finally { button.classList.remove('is-opening'); button.dataset.opening = 'false'; }
}
window.openCreateFromFolder = openCreateFromFolder;
async function loadUserProfile(userId) {
  return String(userId)==='local-admin'?{...currentProfile}:null;
}

async function handleFolderViewToggle(toggle) {
    if (!toggle || !toggle.checked || toggle.dataset.opening === 'true') return;
    toggle.dataset.opening = 'true';
    try { await openListModal(); }
    finally { toggle.checked = false; toggle.dataset.opening = 'false'; }
}
