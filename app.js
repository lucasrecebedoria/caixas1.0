import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, signOut,
  createUserWithEmailAndPassword, onAuthStateChanged, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import {
  getFirestore, doc, setDoc, getDoc, collection, addDoc, query, where,
  orderBy, limit, getDocs, updateDoc, deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-storage.js";

// ========== Firebase Config (for the user) ==========
const firebaseConfig = {
  apiKey: "AIzaSyBdmIYK4Zy6MbEsT3pc5W_YkbdKtOUOzto",
  authDomain: "caixas-b09fb.firebaseapp.com",
  projectId: "caixas-b09fb",
  storageBucket: "caixas-b09fb.firebasestorage.app",
  messagingSenderId: "93898531144",
  appId: "1:93898531144:web:d62e34c97865133644137d",
  measurementId: "G-SSWHWFZ7FT"
};

// Init
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// DOM helpers
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const brl = (n) => (n ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const todayISO = () => new Date().toISOString().slice(0,10);

// Views
const authView = $("#authView");
const userView = $("#userView");
const adminView = $("#adminView");
const logoutBtn = $("#logoutBtn");

// Auth UI elements
$("#showRegisterBtn").onclick = () => $("#registerModal").classList.remove("hidden");
$("#registerCloseBtn").onclick = () => $("#registerModal").classList.add("hidden");

$("#loginBtn").onclick = async () => {
  const matricula = $("#loginMatricula").value.trim();
  const senha = $("#loginSenha").value;
  if(!matricula || !senha){ alert("Informe matrícula e senha."); return; }
  const email = `${matricula}@movebuss.local`; // email sintético por matrícula
  try{
    await signInWithEmailAndPassword(auth, email, senha);
  }catch(e){
    alert("Falha no login: " + e.message);
  }
};

$("#registerSaveBtn").onclick = async () => {
  const m = $("#regMatricula").value.trim();
  const n = $("#regNome").value.trim();
  const s = $("#regSenha").value;
  if(!m || !n || !s){ alert("Preencha matrícula, nome e senha."); return; }
  const email = `${m}@movebuss.local`;
  try{
    const cred = await createUserWithEmailAndPassword(auth, email, s);
    if(n) await updateProfile(cred.user, { displayName: n });
    // cria doc na coleção "usuarios"
    const adminMatriculas = ["6266", "4144", "70029"];
    const isAdmin = adminMatriculas.includes(m);
    await setDoc(doc(db, "usuarios", cred.user.uid), {
      uid: cred.user.uid,
      matricula: m,
      nome: n,
      role: isAdmin ? "admin" : "user",
      createdAt: new Date().toISOString()
    });
    alert("Usuário cadastrado!");
    $("#registerModal").classList.add("hidden");
  }catch(e){
    alert("Erro ao cadastrar: " + e.message);
  }
};

logoutBtn.onclick = async () => { await signOut(auth); };

// Pós conferência modal logic (shared state)
let currentPosReportId = null;
let currentUserRole = "user";
let currentUserMatricula = null;

const posModal = $("#posModal");
$("#posCloseBtn").onclick = () => posModal.classList.add("hidden");
$("#posAttachBtn").onclick = () => $("#posImage").click();
$("#posViewImageBtn").onclick = async () => {
  if(!currentPosReportId){ return; }
  const rdoc = await getDoc(doc(db, "relatorios", currentPosReportId));
  const d = rdoc.data();
  if(d && d.posImageUrl){
    const img = $("#posPreview");
    img.src = d.posImageUrl;
    img.classList.remove("hidden");
  }else{
    alert("Nenhuma imagem anexada.");
  }
};
$("#posDeleteImageBtn").onclick = async () => {
  if(currentUserRole !== "admin"){ return; }
  if(!currentPosReportId) return;
  const rref = doc(db, "relatorios", currentPosReportId);
  const rdoc = await getDoc(rref);
  const d = rdoc.data();
  if(d && d.posImagePath){
    try{
      await deleteObject(ref(storage, d.posImagePath));
    }catch(e){ console.warn(e); }
  }
  await updateDoc(rref, { posImagePath: null, posImageUrl: null });
  $("#posPreview").classList.add("hidden");
  alert("Imagem excluída.");
};

$("#posSaveBtn").onclick = async () => {
  if(currentUserRole !== "admin"){ return; }
  const txt = $("#posText").value.trim();
  const file = $("#posImage").files[0];
  if(!currentPosReportId) return;
  const rref = doc(db, "relatorios", currentPosReportId);
  const updates = {
    posTexto: txt || "",
    posEditado: true,
    posEditadoEm: new Date().toISOString()
  };
  if(file){
    const path = `pos_conferencia/${currentPosReportId}/${file.name}`;
    const sref = ref(storage, path);
    await uploadBytes(sref, file);
    const url = await getDownloadURL(sref);
    updates.posImagePath = path;
    updates.posImageUrl = url;
  }
  await updateDoc(rref, updates);
  alert("Pós conferência salvo.");
  posModal.classList.add("hidden");
};

function openPosModal(reportId, isAdmin){
  currentPosReportId = reportId;
  $("#posText").value = "";
  $("#posPreview").classList.add("hidden");
  posModal.classList.remove("hidden");
  for(const el of $$(".admin-only")){
    el.style.display = isAdmin ? "" : "none";
  }
}

// Report helpers
function calcDiff(vFolha, vDin) {
  const f = Number(vFolha || 0);
  const d = Number(vDin || 0);
  return (d - f);
}

function reportCard(r, isAdmin){
  const container = document.createElement("div");
  container.className = "card report";
  const diff = Number(r.diferenca || 0);
  const warn = r.posEditado ? '<span class="badge-warning">verificar pós conferência</span>' : '';
  const head = document.createElement("div");
  head.className = "report-header";
  head.innerHTML = \`
    <div class="report-title">\${new Date(r.dataCaixa).toLocaleDateString('pt-BR')} - Matrícula \${r.matricula}</div>
    <div class="report-actions">
      \${warn}
      <button class="btn btn-outline toggle">esconder/exibir</button>
      \${isAdmin ? '<button class="btn btn-outline edit">editar relatório</button>' : ''}
      \${isAdmin ? '<button class="btn btn-danger delete">excluir relatório</button>' : ''}
      <button class="btn btn-metal pos">pós conferência</button>
    </div>
  \`;
  const body = document.createElement("div");
  body.innerHTML = \`
    <div class="grid-2">
      <div class="form-row"><label>Data do Caixa</label>
        <input value="\${r.dataCaixa}" type="date" disabled></div>
      <div class="form-row"><label>Matrícula</label>
        <input value="\${r.matricula}" disabled></div>
      <div class="form-row"><label>Valor Folha</label>
        <input value="\${brl(Number(r.valorFolha||0))}" disabled></div>
      <div class="form-row"><label>Valor em Dinheiro</label>
        <input value="\${brl(Number(r.valorDinheiro||0))}" disabled></div>
      <div class="form-row"><label>Sobra/Falta</label>
        <input value="\${brl(diff)}" disabled></div>
    </div>
    <div class="form-row"><label>Observação</label>
      <textarea rows="2" disabled>\${r.observacao||''}</textarea>
    </div>
  \`;
  body.style.display = "none";
  container.append(head, body);

  head.querySelector(".toggle").onclick = () => {
    body.style.display = body.style.display === "none" ? "" : "none";
  };
  head.querySelector(".pos").onclick = () => openPosModal(r.id, isAdmin);

  if(isAdmin){
    head.querySelector(".edit").onclick = async () => {
      // load into form
      $("#dataCaixa").value = r.dataCaixa;
      $("#reportMatricula").value = r.matricula;
      $("#valorFolha").value = r.valorFolha;
      $("#valorDinheiro").value = r.valorDinheiro;
      $("#diferenca").value = brl(Number(r.diferenca||0));
      $("#observacao").value = r.observacao || "";
      $("#saveReportBtn").dataset.editId = r.id;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    head.querySelector(".delete").onclick = async () => {
      if(confirm("Excluir este relatório?")){
        await deleteDoc(doc(db,"relatorios", r.id));
        container.remove();
      }
    };
  }

  return container;
}

// Admin panel
$("#valorFolha").addEventListener("input", () => {
  const dif = calcDiff($("#valorFolha").value, $("#valorDinheiro").value);
  $("#diferenca").value = brl(dif);
});
$("#valorDinheiro").addEventListener("input", () => {
  const dif = calcDiff($("#valorFolha").value, $("#valorDinheiro").value);
  $("#diferenca").value = brl(dif);
});
$("#clearFormBtn").onclick = () => {
  $("#dataCaixa").value = todayISO();
  $("#reportMatricula").value = currentUserMatricula || "";
  $("#valorFolha").value = "";
  $("#valorDinheiro").value = "";
  $("#diferenca").value = "";
  $("#observacao").value = "";
  delete $("#saveReportBtn").dataset.editId;
};

$("#saveReportBtn").onclick = async () => {
  const data = {
    dataCaixa: $("#dataCaixa").value || todayISO(),
    matricula: $("#reportMatricula").value.trim(),
    valorFolha: Number($("#valorFolha").value || 0),
    valorDinheiro: Number($("#valorDinheiro").value || 0),
    diferenca: calcDiff($("#valorFolha").value, $("#valorDinheiro").value),
    observacao: $("#observacao").value.trim(),
    posTexto: "",
    posEditado: false,
    createdAt: new Date().toISOString(),
    ownerMatricula: $("#reportMatricula").value.trim()
  };
  const editId = $("#saveReportBtn").dataset.editId;
  try{
    if(editId){
      await updateDoc(doc(db,"relatorios", editId), data);
      alert("Relatório atualizado.");
      delete $("#saveReportBtn").dataset.editId;
    }else{
      await addDoc(collection(db,"relatorios"), data);
      alert("Relatório salvo.");
    }
    $("#clearFormBtn").click();
    if(currentUserRole === "admin"){
      $("#adminLoadBtn").click();
    }
  }catch(e){
    alert("Erro ao salvar: " + e.message);
  }
};

// Admin: carregar lista de usuários no select
async function loadUsuariosSelect(){
  const snap = await getDocs(collection(db,"usuarios"));
  const sel = $("#adminMatriculaSelect");
  sel.innerHTML = "";
  const opt0 = document.createElement("option");
  opt0.value = ""; opt0.textContent = "Selecione uma matrícula";
  sel.append(opt0);
  snap.forEach(docu => {
    const u = docu.data();
    const op = document.createElement("option");
    op.value = u.matricula;
    op.textContent = `${u.matricula} - ${u.nome}`;
    sel.append(op);
  });
}

$("#adminLoadBtn").onclick = async () => {
  const m = $("#adminMatriculaSelect").value;
  if(!m){ alert("Selecione uma matrícula."); return; }
  await loadAdminReports(m);
};

async function loadAdminReports(matricula){
  const cont = $("#adminReportsContainer");
  cont.innerHTML = "";
  // últimos 20 sem filtro adicional
  const q1 = query(collection(db,"relatorios"),
                   where("matricula","==", matricula),
                   orderBy("dataCaixa","desc"),
                   limit(20));
  const snap1 = await getDocs(q1);
  const list = [];
  snap1.forEach(d=> list.push({id:d.id, ...d.data()}));
  list.sort((a,b)=> (a.dataCaixa < b.dataCaixa ? 1 : -1));
  list.forEach(r => cont.append(reportCard(r, true)));
}

// Resumo do recebedor (admin)
$("#openSummaryBtn").onclick = async () => {
  const m = $("#adminMatriculaSelect").value;
  if(!m){ alert("Selecione uma matrícula."); return; }
  const qAll = query(collection(db,"relatorios"), where("matricula","==", m));
  const snap = await getDocs(qAll);
  const byMonth = {}; // { '2025-08': { somaFolha, diffPos, diffNeg, diasPos:[], diasNeg:[] } }
  snap.forEach(d => {
    const r = d.data();
    const ym = (r.dataCaixa||'').slice(0,7);
    if(!byMonth[ym]) byMonth[ym] = { somaFolha:0, diffPos:0, diffNeg:0, diasPos:[], diasNeg:[] };
    byMonth[ym].somaFolha += Number(r.valorFolha||0);
    const dif = Number(r.diferenca||0);
    if(dif >= 0){ byMonth[ym].diffPos += dif; byMonth[ym].diasPos.push({data:r.dataCaixa, dif}); }
    else { byMonth[ym].diffNeg += dif; byMonth[ym].diasNeg.push({data:r.dataCaixa, dif}); }
  });
  const el = $("#adminSummaryContent");
  el.innerHTML = "";
  Object.keys(byMonth).sort().reverse().forEach(ym => {
    const s = byMonth[ym];
    const div = document.createElement("div");
    div.className = "card";
    div.innerHTML = \`
      <h4>Mês: \${ym}</h4>
      <p><b>Total de Folha:</b> \${brl(s.somaFolha)}</p>
      <p><b>Diferenças Positivas:</b> \${brl(s.diffPos)} | <b>Diferenças Negativas:</b> \${brl(s.diffNeg)}</p>
      <details>
        <summary>Dias que sobraram</summary>
        <ul>\${s.diasPos.map(d=>'<li>'+new Date(d.data).toLocaleDateString('pt-BR')+' — '+brl(d.dif)+'</li>').join('')}</ul>
      </details>
      <details>
        <summary>Dias que faltaram</summary>
        <ul>\${s.diasNeg.map(d=>'<li>'+new Date(d.data).toLocaleDateString('pt-BR')+' — '+brl(d.dif)+'</li>').join('')}</ul>
      </details>
    \`;
    el.append(div);
  });
  $("#adminSummaryWrapper").classList.remove("hidden");
};
$("#closeSummaryBtn").onclick = () => $("#adminSummaryWrapper").classList.add("hidden");

// User reports (últimos 15, demais minimizados)
async function loadUserReports(matricula){
  const cont = $("#userReportsContainer");
  cont.innerHTML = "";
  // pega todos, mas separa últimos 15
  const qAll = query(collection(db,"relatorios"),
                     where("matricula","==", matricula),
                     orderBy("dataCaixa","desc"));
  const snap = await getDocs(qAll);
  const list = [];
  snap.forEach(d=> list.push({id:d.id, ...d.data()}));
  list.sort((a,b)=> (a.dataCaixa < b.dataCaixa ? 1 : -1));
  list.forEach((r, idx) => {
    const card = reportCard(r, false);
    const body = card.children[1];
    // últimos 15 expandidos, demais minimizados (escondidos)
    body.style.display = (idx < 15) ? "" : "none";
    cont.append(card);
  });
}

// Auth state
onAuthStateChanged(auth, async (user) => {
  if(user){
    // obtem dados do usuário
    const udoc = await getDoc(doc(db, "usuarios", user.uid));
    let role = "user", matricula = null;
    if(udoc.exists()){
      const d = udoc.data();
      role = d.role || "user";
      matricula = d.matricula;
    }
    currentUserRole = role;
    currentUserMatricula = matricula;

    $("#dataCaixa").value = todayISO();
    $("#reportMatricula").value = matricula || "";
    authView.classList.remove("active");
    userView.classList.remove("active");
    adminView.classList.remove("active");
    if(role === "admin"){
      adminView.classList.add("active");
      await loadUsuariosSelect();
      await loadAdminReports(matricula || "");
    }else{
      userView.classList.add("active");
      await loadUserReports(matricula);
    }
  }else{
    authView.classList.add("active");
    userView.classList.remove("active");
    adminView.classList.remove("active");
  }
});
