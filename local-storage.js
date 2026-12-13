/* Repositorio local de validacao. Sem rede, sem dados iniciais de solicitacoes.
   Acesso/cadastro sao demonstrativos: localStorage nao fornece controle de acesso real.
   O historico pertence somente ao perfil de navegador e origem usados no teste. */
(() => {
  'use strict';
  const KEY = 'facchini_retrabalho_registros_local_v1';
  const initial = () => ({schema:1, nextNumber:1, solicitacoes:[]});
  const clone = value => JSON.parse(JSON.stringify(value));
  const getState = () => {
    const raw = window.localStorage.getItem(KEY);
    if(!raw) return initial();
    let state;
    try{state=JSON.parse(raw);}catch{throw new Error('Base local inválida. Preserve uma cópia dos dados antes de continuar.');}
    if(!state || state.schema!==1 || !Array.isArray(state.solicitacoes) ||
       !Number.isSafeInteger(state.nextNumber) || state.nextNumber<1){
      throw new Error('Formato da base local incompatível. Nenhum registro foi alterado.');
    }
    // A numeração e a identidade precisam continuar únicas mesmo após
    // importação manual ou recuperação de um armazenamento local.
    const ids = new Set(), numbers = new Set();
    for (const row of state.solicitacoes) {
      if (!row || typeof row.id !== 'string' || !row.id.trim() ||
          !Number.isSafeInteger(row.numero_retrabalho) || row.numero_retrabalho < 1 ||
          row.numero_retrabalho >= state.nextNumber ||
          ids.has(row.id) || numbers.has(row.numero_retrabalho)) {
        throw new Error('Base local inconsistente. Preserve uma cópia dos dados antes de continuar.');
      }
      ids.add(row.id);
      numbers.add(row.numero_retrabalho);
    }
    return state;
  };
  const putState = state => {
    try{window.localStorage.setItem(KEY,JSON.stringify(state));}
    catch(error){throw new Error('Falha ao salvar no navegador. Verifique o espaço disponível ou as permissões do armazenamento local.');}
  };
  const sortRequests = rows => rows.sort((a,b)=>
    String(b.created_at||'').localeCompare(String(a.created_at||'')) ||
    Number(b.numero_retrabalho)-Number(a.numero_retrabalho));
  const findIndex = (state,id) => state.solicitacoes.findIndex(r=>String(r.id)===String(id));
  const getId = () => (window.crypto?.randomUUID?.() ||
    `local-${Date.now()}-${Math.random().toString(36).slice(2,12)}`);
  const notify = () => window.dispatchEvent(new CustomEvent('facchini:local-data-updated'));
  window.FacchiniLocalDB={
    listRequests(limit){
      const result=sortRequests(clone(getState().solicitacoes));
      return limit==null?result:result.slice(0,Math.max(0,Math.floor(limit)));
    },
    createRequest(data){
      const state=getState();
      if (state.nextNumber >= Number.MAX_SAFE_INTEGER) {
        throw new Error('Limite de numeração local atingido. Nenhum registro foi alterado.');
      }
      const id = getId();
      if (findIndex(state,id) >= 0) {
        throw new Error('Não foi possível gerar um identificador único. Tente novamente.');
      }
      const number=state.nextNumber++;
      const record={...clone(data),id,numero_retrabalho:number,
        ordemretrabalho:null,implantado_em:null,implantado_por:null,
        created_at:new Date().toISOString()};
      state.solicitacoes.push(record);putState(state);notify();
      return clone(record);
    },
    updateRequest(id,changes){
      const state=getState(),index=findIndex(state,id);
      if(index<0)throw new Error('Registro não encontrado na base local.');
      const allowed=['ordemretrabalho','implantado_em','implantado_por'];
      for(const [key,value] of Object.entries(changes)){
        if(!allowed.includes(key))throw new Error('Alteração não permitida para o campo: '+key);
        state.solicitacoes[index][key]=value;
      }
      putState(state);notify();return clone(state.solicitacoes[index]);
    },
    deleteRequest(id,{onlyPending=false}={}){
      const state=getState(),index=findIndex(state,id);
      if(index<0)return false;
      if(onlyPending && String(state.solicitacoes[index].ordemretrabalho||'').trim()){
        return false;
      }
      state.solicitacoes.splice(index,1);putState(state);notify();return true;
    },
    listUnits(){return clone(window.FACCHINI_LOCAL_UNITS||[]);},
    checkStorage(){getState();return true;},
    key:KEY
  };
})();
