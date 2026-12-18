const API_URL = '/api';
let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user'));
let currentProject = null;
let currentProjectMembers = [];
let currentTicket = null;
let resetTokenTemp = '';

window.onload = () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('resetToken')) {
    switchAuthTab('forgot');
    resetTokenTemp = params.get('resetToken');
    document.getElementById('display-reset-token').innerText = resetTokenTemp;
    document.getElementById('reset-box').classList.remove('d-none');
  } else if (token && currentUser) {
    showApp();
  }
};

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
}

function hideAllSections() {
  ['dashboard-section', 'board-section', 'mes-tickets-section', 'recherche-section', 'stats-section'].forEach(id => {
    document.getElementById(id).classList.add('d-none');
  });
}

// --- AUTHENTIFICATION ---
function switchAuthTab(tab) {
  document.getElementById('login-form').classList.toggle('d-none', tab !== 'login');
  document.getElementById('register-form').classList.toggle('d-none', tab !== 'register');
  document.getElementById('forgot-form').classList.toggle('d-none', tab !== 'forgot');
}

async function handleRegister(e) {
  e.preventDefault();
  const body = {
    nom: document.getElementById('reg-nom').value,
    prenom: document.getElementById('reg-prenom').value,
    telephone: document.getElementById('reg-tel').value,
    email: document.getElementById('reg-email').value,
    motDePasse: document.getElementById('reg-password').value
  };
  const res = await fetch(`${API_URL}/auth/inscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    alert('Inscription réussie ! Vous pouvez maintenant vous connecter.');
    switchAuthTab('login');
  } else {
    alert(data.erreur || 'Erreur lors de l’inscription');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const body = {
    email: document.getElementById('login-email').value,
    motDePasse: document.getElementById('login-password').value
  };
  const res = await fetch(`${API_URL}/auth/connexion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    token = data.token;
    currentUser = data.utilisateur;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));
    showApp();
  } else {
    alert(data.erreur || 'Identifiants incorrects');
  }
}

async function handleForgotPassword(e) {
  e.preventDefault();
  const email = document.getElementById('forgot-email').value;
  const res = await fetch(`${API_URL}/auth/mot-de-passe-oublie`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  const data = await res.json();
  if (res.ok) {
    resetTokenTemp = data.jeton;
    document.getElementById('display-reset-token').innerText = resetTokenTemp;
    const linkEl = document.getElementById('display-reset-link');
    linkEl.href = data.lienReinitialisation;
    linkEl.innerText = data.lienReinitialisation;
    document.getElementById('reset-box').classList.remove('d-none');
  } else {
    alert(data.erreur);
  }
}

async function handleResetPassword() {
  const nouveauMotDePasse = document.getElementById('new-password').value;
  const res = await fetch(`${API_URL}/auth/reinitialiser-mot-de-passe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jeton: resetTokenTemp, nouveauMotDePasse })
  });
  const data = await res.json();
  alert(data.message || data.erreur);
  if (res.ok) location.href = '/';
}

function logout() {
  localStorage.clear();
  location.reload();
}

function showApp() {
  document.getElementById('auth-section').classList.add('d-none');
  document.getElementById('nav-user-actions').classList.replace('d-none', 'd-flex');
  document.getElementById('user-display').innerText = `👤 ${currentUser.prenom} ${currentUser.nom}`;
  document.getElementById('prof-nom').value = currentUser.nom;
  document.getElementById('prof-prenom').value = currentUser.prenom;
  document.getElementById('prof-tel').value = currentUser.telephone;
  document.getElementById('prof-email').value = currentUser.email;
  loadProjects();
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  const body = {
    nom: document.getElementById('prof-nom').value,
    prenom: document.getElementById('prof-prenom').value,
    telephone: document.getElementById('prof-tel').value,
    email: document.getElementById('prof-email').value
  };
  const res = await fetch(`${API_URL}/profil`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    currentUser = data;
    localStorage.setItem('user', JSON.stringify(currentUser));
    document.getElementById('user-display').innerText = `👤 ${currentUser.prenom} ${currentUser.nom}`;
    alert('Profil mis à jour !');
    bootstrap.Modal.getInstance(document.getElementById('profileModal')).hide();
  } else {
    alert(data.erreur);
  }
}

// --- PROJETS ---
async function loadProjects() {
  hideAllSections();
  document.getElementById('dashboard-section').classList.remove('d-none');

  const res = await fetch(`${API_URL}/projets`, { headers: authHeaders() });
  const projects = await res.json();
  const container = document.getElementById('projects-list');
  container.innerHTML = '';

  projects.forEach(p => {
    const monRole = p.membres.find(m => m.userId === currentUser._id)?.role || 'Membre';
    container.innerHTML += `
      <div class="col-md-4">
        <div class="card project-card h-100 p-2" onclick="openProject('${p._id}')">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h5 class="card-title fw-bold mb-0">${p.nom}</h5>
              <span class="badge rounded-pill" style="background:#7c3aed;">${p.statut}</span>
            </div>
            <p class="card-text text-secondary small">${p.description || ''}</p>
            <small class="text-info">🛡️ Rôle : ${monRole}</small>
          </div>
        </div>
      </div>`;
  });
}

async function handleCreateProject(e) {
  e.preventDefault();
  const body = {
    nom: document.getElementById('proj-nom').value,
    description: document.getElementById('proj-desc').value
  };
  const res = await fetch(`${API_URL}/projets`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body)
  });
  if (res.ok) {
    bootstrap.Modal.getInstance(document.getElementById('newProjectModal')).hide();
    e.target.reset();
    loadProjects();
  } else {
    const d = await res.json();
    alert(d.erreur);
  }
}

async function openProject(projetObj) {
  currentProject = typeof projetObj === 'string'
    ? (await (await fetch(`${API_URL}/projets`, { headers: authHeaders() })).json()).find(x => x._id === projetObj)
    : projetObj;

  if (!currentProject) return;

  hideAllSections();
  document.getElementById('board-section').classList.remove('d-none');

  const monRole = currentProject.membres.find(m => m.userId === currentUser._id)?.role || 'Membre';
  const estActif = currentProject.statut === 'Actif';

  document.getElementById('board-title').innerText = currentProject.nom;
  document.getElementById('board-desc').innerText = currentProject.description || '';
  document.getElementById('board-status').innerText = currentProject.statut;
  document.getElementById('board-my-role').innerText = monRole;

  // Masquage des boutons selon la matrice des droits et le statut Actif
  document.getElementById('btn-delete-project').classList.toggle('d-none', monRole !== 'Propriétaire');
  document.getElementById('btn-edit-project').classList.toggle('d-none', monRole === 'Membre');
  document.getElementById('btn-new-ticket').classList.toggle('d-none', !estActif);

  document.getElementById('edit-proj-nom').value = currentProject.nom;
  document.getElementById('edit-proj-desc').value = currentProject.description || '';
  document.getElementById('edit-proj-statut').value = currentProject.statut;

  await loadMembersInfo();
  await loadTickets();
}

function backToDashboard() {
  currentProject = null;
  loadProjects();
}

async function handleEditProject(e) {
  e.preventDefault();
  const body = {
    nom: document.getElementById('edit-proj-nom').value,
    description: document.getElementById('edit-proj-desc').value,
    statut: document.getElementById('edit-proj-statut').value
  };
  const res = await fetch(`${API_URL}/projets/${currentProject._id}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    bootstrap.Modal.getInstance(document.getElementById('editProjectModal')).hide();
    openProject(data);
  } else {
    alert(data.erreur);
  }
}

async function loadMembersInfo() {
  const res = await fetch(`${API_URL}/projets/${currentProject._id}/membres`, { headers: authHeaders() });
  currentProjectMembers = await res.json();

  const select = document.getElementById('tick-assignes');
  select.innerHTML = '';
  currentProjectMembers.forEach(m => {
    select.innerHTML += `<option value="${m.userId}">${m.prenom} ${m.nom} (${m.role})</option>`;
  });

  document.getElementById('members-list-display').innerHTML = currentProjectMembers.map(m => `
    <div class="d-flex justify-content-between align-items-center mb-2 p-2 rounded" style="background:#222030;">
      <span><strong>${m.prenom} ${m.nom}</strong> (${m.email}) — <span class="badge bg-info text-dark">${m.role}</span></span>
      ${m.role !== 'Propriétaire' ? `<button class="btn btn-outline-danger btn-sm py-0" onclick="removeMember('${m.userId}')">Retirer</button>` : ''}
    </div>
  `).join('');
}

async function addMember(role) {
  const emailInput = role === 'Administrateur' ? 'add-admin-email' : 'add-team-email';
  const email = document.getElementById(emailInput).value;
  const res = await fetch(`${API_URL}/projets/${currentProject._id}/membres`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ email, role })
  });
  const data = await res.json();
  alert(data.message || data.erreur);
  if (res.ok) {
    document.getElementById(emailInput).value = '';
    loadMembersInfo();
  }
}

async function removeMember(userId) {
  const res = await fetch(`${API_URL}/projets/${currentProject._id}/membres/${userId}`, {
    method: 'DELETE',
    headers: authHeaders()
  });
  const data = await res.json();
  if (!res.ok) alert(data.erreur);
  loadMembersInfo();
}

async function deleteCurrentProject() {
  if (!confirm('Voulez-vous vraiment supprimer ce projet et tous ses tickets/commentaires ?')) return;
  const res = await fetch(`${API_URL}/projets/${currentProject._id}`, {
    method: 'DELETE',
    headers: authHeaders()
  });
  const data = await res.json();
  alert(data.message || data.erreur);
  if (res.ok) backToDashboard();
}

// --- TICKETS & D6 ($facet) ---
async function loadTickets() {
  const res = await fetch(`${API_URL}/projets/${currentProject._id}/tickets`, { headers: authHeaders() });
  const { tickets, facet } = await res.json();
  window._loadedTickets = tickets;

  // Affichage indicateur D6 ($facet)
  const repTxt = facet.repartitionParStatut.map(r => `${r.statut}: <strong>${r.count}</strong>`).join(' | ') || 'Aucun ticket';
  document.getElementById('facet-summary').innerHTML = `
    <div>📊 <strong>D6 ($facet) :</strong> ${repTxt}</div>
    <div>⏰ En retard : <strong class="text-danger">${facet.nbTicketsEnRetard}</strong></div>
    <div>👤 Sans personne assignée : <strong class="text-warning">${facet.nbTicketsSansAssigne}</strong></div>
  `;

  ['À faire', 'En cours', 'En validation', 'Terminé'].forEach(st => {
    document.getElementById(`col-${st}`).innerHTML = '';
  });

  tickets.forEach(t => {
    const names = (t.assignes || []).map(id => {
      const m = currentProjectMembers.find(x => x.userId === id);
      return m ? m.prenom : 'Membre';
    }).join(', ') || 'Non assigné';
    const dateStr = new Date(t.dateEstimation).toLocaleDateString('fr-FR');
    const card = `
      <div class="card ticket-card mb-2" onclick="openTicketDetail('${t._id}')">
        <div class="card-body p-3">
          <h6 class="fw-bold mb-1">${t.titre}</h6>
          <p class="small text-secondary mb-2 text-truncate">${t.description || ''}</p>
          <div class="d-flex justify-content-between small text-info">
            <span>📅 ${dateStr}</span>
            <span>👤 ${names}</span>
          </div>
        </div>
      </div>`;
    if (document.getElementById(`col-${t.statut}`)) {
      document.getElementById(`col-${t.statut}`).innerHTML += card;
    }
  });
}

async function handleCreateTicket(e) {
  e.preventDefault();
  const select = document.getElementById('tick-assignes');
  const assignes = Array.from(select.selectedOptions).map(opt => opt.value);

  const body = {
    titre: document.getElementById('tick-titre').value,
    description: document.getElementById('tick-desc').value,
    dateEstimation: document.getElementById('tick-date').value,
    projetId: currentProject._id,
    assignes
  };
  const res = await fetch(`${API_URL}/tickets`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (res.ok) {
    bootstrap.Modal.getInstance(document.getElementById('newTicketModal')).hide();
    e.target.reset();
    loadTickets();
  } else {
    alert(data.erreur);
  }
}

function openTicketDetail(ticketOrId) {
  const ticket = typeof ticketOrId === 'string'
    ? (window._loadedTickets || []).find(x => x._id === ticketOrId)
    : ticketOrId;
  if (!ticket) return;

  currentTicket = ticket;
  const estActif = currentProject.statut === 'Actif';
  document.getElementById('detail-ticket-title').innerText = ticket.titre;
  document.getElementById('detail-ticket-desc').innerText = ticket.description || '';
  document.getElementById('detail-ticket-date').innerText = new Date(ticket.dateEstimation).toLocaleDateString('fr-FR');

  const statusSel = document.getElementById('detail-ticket-status');
  statusSel.value = ticket.statut;
  statusSel.disabled = !estActif;

  const names = (ticket.assignes || []).map(id => {
    const m = currentProjectMembers.find(x => x.userId === id);
    return m ? `${m.prenom} ${m.nom}` : id;
  }).join(', ') || 'Aucun';
  document.getElementById('detail-ticket-assignees').innerText = names;

  document.getElementById('btn-delete-ticket').classList.toggle('d-none', !estActif || ticket.creePar !== currentUser._id);
  document.getElementById('form-add-comment').classList.toggle('d-none', !estActif);

  loadComments();
  new bootstrap.Modal(document.getElementById('ticketDetailModal')).show();
}

async function changeTicketStatus() {
  const statut = document.getElementById('detail-ticket-status').value;
  const res = await fetch(`${API_URL}/tickets/${currentTicket._id}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ statut })
  });
  if (!res.ok) {
    const d = await res.json();
    alert(d.erreur);
  }
  loadTickets();
}

async function deleteCurrentTicket() {
  if (!confirm('Supprimer ce ticket ?')) return;
  const res = await fetch(`${API_URL}/tickets/${currentTicket._id}`, {
    method: 'DELETE',
    headers: authHeaders()
  });
  const data = await res.json();
  alert(data.message || data.erreur);
  if (res.ok) {
    bootstrap.Modal.getInstance(document.getElementById('ticketDetailModal')).hide();
    loadTickets();
  }
}

// --- COMMENTAIRES ---
async function loadComments() {
  const res = await fetch(`${API_URL}/tickets/${currentTicket._id}/commentaires`, { headers: authHeaders() });
  const comments = await res.json();
  window._loadedComments = comments;
  const list = document.getElementById('comments-list');
  list.innerHTML = comments.length ? '' : '<p class="small text-secondary">Aucun commentaire.</p>';

  comments.forEach(c => {
    const isAuthor = c.auteurId === currentUser._id;
    list.innerHTML += `
      <div class="comment-box p-2 mb-2">
        <div class="d-flex justify-content-between small">
          <strong class="text-info">${c.auteurNom} <span class="text-secondary fw-normal">(${new Date(c.creeLe).toLocaleString('fr-FR')})</span></strong>
          ${isAuthor ? `
            <div>
              <button class="btn btn-link btn-sm p-0 me-2 text-warning" onclick="editComment('${c._id}')">Modifier</button>
              <button class="btn btn-link btn-sm text-danger p-0" onclick="deleteComment('${c._id}')">Supprimer</button>
            </div>` : ''}
        </div>
        <p class="mb-0 mt-1 small text-light">${c.contenu}</p>
      </div>`;
  });
}

async function handleAddComment(e) {
  e.preventDefault();
  const contenu = document.getElementById('new-comment-text').value;
  const res = await fetch(`${API_URL}/tickets/${currentTicket._id}/commentaires`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ contenu })
  });
  if (res.ok) {
    document.getElementById('new-comment-text').value = '';
    loadComments();
  } else {
    const d = await res.json();
    alert(d.erreur);
  }
}

async function editComment(commentId) {
  const found = (window._loadedComments || []).find(x => x._id === commentId);
  const oldContent = found ? found.contenu : '';
  const contenu = prompt('Modifier votre commentaire :', oldContent);
  if (!contenu || contenu === oldContent) return;
  const res = await fetch(`${API_URL}/commentaires/${commentId}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ contenu })
  });
  if (res.ok) loadComments();
}

async function deleteComment(commentId) {
  if (!confirm('Supprimer ce commentaire ?')) return;
  const res = await fetch(`${API_URL}/commentaires/${commentId}`, {
    method: 'DELETE',
    headers: authHeaders()
  });
  if (res.ok) loadComments();
}

// --- MES TICKETS (INDEX ESR) ---
async function openMesTickets() {
  hideAllSections();
  document.getElementById('mes-tickets-section').classList.remove('d-none');
  const res = await fetch(`${API_URL}/mes-tickets`, { headers: authHeaders() });
  const tickets = await res.json();
  document.getElementById('mes-tickets-list').innerHTML = tickets.length
    ? tickets.map(t => `
        <div class="col-md-4">
          <div class="p-3 project-card" style="cursor:default;">
            <div class="d-flex justify-content-between"><h6 class="fw-bold">${t.titre}</h6><span class="badge bg-info text-dark">${t.statut}</span></div>
            <p class="small text-secondary mb-2">${t.description || ''}</p>
            <small class="text-warning">📅 Échéance : ${new Date(t.dateEstimation).toLocaleDateString('fr-FR')}</small>
          </div>
        </div>`).join('')
    : '<p class="text-secondary">Aucun ticket en cours assigné.</p>';
}

// --- RECHERCHE PLEIN TEXTE ($text) ---
async function openRecherche() {
  hideAllSections();
  document.getElementById('recherche-section').classList.remove('d-none');
}

async function handleSearch(e) {
  e.preventDefault();
  const q = document.getElementById('search-query').value;
  const res = await fetch(`${API_URL}/tickets/recherche?q=${encodeURIComponent(q)}`, { headers: authHeaders() });
  const tickets = await res.json();
  document.getElementById('search-results').innerHTML = tickets.length
    ? tickets.map(t => `
        <div class="col-md-6">
          <div class="p-3 project-card" style="cursor:default;">
            <div class="d-flex justify-content-between"><h6 class="fw-bold">${t.titre}</h6><span class="badge bg-primary">${t.statut}</span></div>
            <p class="small text-secondary mb-0">${t.description || ''}</p>
          </div>
        </div>`).join('')
    : '<p class="text-secondary">Aucun ticket trouvé pour ce mot-clé.</p>';
}

// --- TABLEAU DE BORD (D1 à D5) ---
async function openStatsDashboard() {
  hideAllSections();
  document.getElementById('stats-section').classList.remove('d-none');
  const res = await fetch(`${API_URL}/dashboard`, { headers: authHeaders() });
  const d = await res.json();

  document.getElementById('stat-d5').innerHTML = d.d5AvancementProjets.map(p =>
    `<div class="mb-2 small"><strong>${p.nom}</strong> (${p.statut}) : ${p.termines}/${p.totalTickets} — <span class="text-success fw-bold">${p.pourcentage} %</span></div>`
  ).join('');

  document.getElementById('stat-d3').innerHTML = d.d3ChargeTravail.map(m =>
    `<div class="mb-1 small">👤 ${m.nomComplet} : <strong class="text-info">${m.ticketsEnCours} tickets</strong></div>`
  ).join('') || '<p class="small text-secondary">Aucune charge.</p>';

  document.getElementById('stat-d1').innerHTML = d.d1ParProjetEtStatut.map(r =>
    `<span class="badge bg-secondary me-2 mb-1">${r.projetNom} • ${r.statut} : ${r.total}</span>`
  ).join('');

  document.getElementById('stat-d2').innerHTML = d.d2TicketsEnRetard.map(t =>
    `<div class="mb-1 small text-danger">⚠️ <strong>${t.titre}</strong> (${t.projetNom}) — +${t.joursRetard} jours</div>`
  ).join('') || '<p class="small text-secondary">Aucun ticket en retard.</p>';

  document.getElementById('stat-d4').innerHTML = d.d4Top3Commentes.map(t =>
    `<div class="mb-1 small">💬 <strong>${t.titre}</strong> (${t.projetNom}) — ${t.nbCommentaires} comm.</div>`
  ).join('') || '<p class="small text-secondary">Aucun commentaire.</p>';
}