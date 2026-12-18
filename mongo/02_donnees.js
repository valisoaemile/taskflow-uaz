use("uaz_tickets");

// Fafana aloha izay angona teo mba tsy hisy doublon rehefa averina
db.users.deleteMany({});
db.projects.deleteMany({});
db.tickets.deleteMany({});
db.comments.deleteMany({});

// Hash bcrypt tena izy ho an'ny tenimiafina "Password123!" (mba hahafahana miditra amin'ny App)
const hashMotDePasse = "$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW";

// 1. Famoronana 6 Mpampiasa (Users)
const u1 = new ObjectId(); // Propriétaire
const u2 = new ObjectId(); // Administrateur
const u3 = new ObjectId(); // Membre 1
const u4 = new ObjectId(); // Membre 2
const u5 = new ObjectId(); // Membre 3
const u6 = new ObjectId(); // Hors projet (tsy ao anaty tetikasa mihitsy)

db.users.insertMany([
  { _id: u1, nom: "Rakoto", prenom: "Rova", telephone: "034 11 222 33", email: "rova@uaz.mg", motDePasse: hashMotDePasse },
  { _id: u2, nom: "Rabe", prenom: "Emile", telephone: "034 22 333 44", email: "emile@uaz.mg", motDePasse: hashMotDePasse },
  { _id: u3, nom: "Rasoa", prenom: "Nazrah", telephone: "032 33 444 55", email: "nazrah@uaz.mg", motDePasse: hashMotDePasse },
  { _id: u4, nom: "Randria", prenom: "Elinah", telephone: "033 44 555 66", email: "elinah@uaz.mg", motDePasse: hashMotDePasse },
  { _id: u5, nom: "Andria", prenom: "Tiana", telephone: "038 55 666 77", email: "tiana@uaz.mg", motDePasse: hashMotDePasse },
  { _id: u6, nom: "Hors", prenom: "Projet", telephone: "034 99 888 77", email: "externe@uaz.mg", motDePasse: hashMotDePasse }
]);

// 2. Famoronana 3 Tetikasa (Actif, Inactif, Archivé)
const p1 = new ObjectId(); // Actif
const p2 = new ObjectId(); // Inactif
const p3 = new ObjectId(); // Archivé

const maintenant = new Date();
const jourMs = 24 * 3600 * 1000;

db.projects.insertMany([
  {
    _id: p1,
    nom: "Portail Étudiant UAZ",
    description: "Refonte complète de l'espace numérique des étudiants",
    statut: "Actif",
    proprietaireId: u1,
    creeLe: new Date(maintenant.getTime() - 30 * jourMs),
    membres: [
      { userId: u1, role: "Propriétaire" },
      { userId: u2, role: "Administrateur" },
      { userId: u3, role: "Membre" },
      { userId: u4, role: "Membre" }
    ]
  },
  {
    _id: p2,
    nom: "Infrastructure Wi-Fi Campus",
    description: "Maintenance des bornes d'accès réseau",
    statut: "Inactif",
    proprietaireId: u2,
    creeLe: new Date(maintenant.getTime() - 45 * jourMs),
    membres: [
      { userId: u2, role: "Propriétaire" },
      { userId: u5, role: "Membre" }
    ]
  },
  {
    _id: p3,
    nom: "Ancien Système Scolarité",
    description: "Projet clôturé et archivé",
    statut: "Archivé",
    proprietaireId: u1,
    creeLe: new Date(maintenant.getTime() - 90 * jourMs),
    membres: [
      { userId: u1, role: "Propriétaire" },
      { userId: u2, role: "Administrateur" },
      { userId: u3, role: "Membre" }
    ]
  }
]);

// 3. Famoronana 20 Tickets (misy 4 en retard, 1 sans assigné, ary ny statuts rehetra)
const ticketsData = [];
const statuts = ["À faire", "En cours", "En validation", "Terminé"];

for (let i = 1; i <= 20; i++) {
  const estEnRetard = i <= 4; // Tickets 1 à 4 : efa tara (non Terminé + dateEstimation lasa)
  const sansAssigne = i === 5; // Ticket 5 : tsy misy olona voatendry (assignes: [])
  const projetCible = i <= 14 ? p1 : (i <= 17 ? p2 : p3);
  const statutTicket = estEnRetard ? (i % 2 === 0 ? "En cours" : "À faire") : statuts[i % 4];
  const dateCreation = new Date(maintenant.getTime() - (20 - i) * jourMs);
  const dateEst = estEnRetard
    ? new Date(maintenant.getTime() - i * jourMs) // Daty efa lasa (tara)
    : new Date(maintenant.getTime() + (i + 3) * jourMs); // Daty mbola ho avy

  let listeAssignes = [];
  if (!sansAssigne) {
    if (projetCible.equals(p1)) listeAssignes = i % 2 === 0 ? [u2, u3] : [u4];
    else if (projetCible.equals(p2)) listeAssignes = [u5];
    else listeAssignes = [u2];
  }

  ticketsData.push({
    _id: new ObjectId(),
    projetId: projetCible,
    titre: `Ticket #${i} - ${estEnRetard ? "[URGENT] " : ""}Tâche technique UAZ`,
    description: `Description détaillée du ticket numéro ${i} pour le suivi du service informatique.`,
    statut: statutTicket,
    creeLe: dateCreation,
    dateEstimation: dateEst,
    creePar: projetCible.equals(p2) ? u2 : u1,
    assignes: listeAssignes
  });
}
db.tickets.insertMany(ticketsData);

// 4. Famoronana 30 Commentaires
const commentsData = [];
const auteurs = [u1, u2, u3, u4];
for (let j = 1; j <= 30; j++) {
  const ticketCible = ticketsData[j % 10]; // Miparitaka amin'ireo tickets 10 voalohany
  commentsData.push({
    ticketId: ticketCible._id,
    auteurId: auteurs[j % auteurs.length],
    contenu: `Commentaire #${j} : Avancement vérifié, en attente de validation finale.`,
    creeLe: new Date(ticketCible.creeLe.getTime() + j * 3600 * 1000) // +1 ora isaky ny commentaire
  });
}
db.comments.insertMany(commentsData);

print("=== RÉSUMÉ DES DONNÉES INSÉRÉES ===");
print("Users    : " + db.users.countDocuments());
print("Projects : " + db.projects.countDocuments());
print("Tickets  : " + db.tickets.countDocuments());
print("Comments : " + db.comments.countDocuments());