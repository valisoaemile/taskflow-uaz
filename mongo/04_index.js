use("uaz_tickets");

// Suppression des index existants (hormis _id) afin de garantir un test explain() propre
db.tickets.dropIndexes();
db.comments.dropIndexes();
db.projects.dropIndexes();
db.password_resets.dropIndexes();

const utilisateurTest = db.users.findOne({ email: "emile@uaz.mg" });

print("=======================================================");
print("1. EXPLAIN() AVANT L'INDEX (COLLSCAN - Lecture complète)");
print("=======================================================");
const avantIndex = db.tickets.find({
  assignes: utilisateurTest._id,
  statut: { $ne: "Terminé" }
}).sort({ dateEstimation: 1 }).explain("executionStats");

print("Étape gagnante (Stage)              : " + avantIndex.queryPlanner.winningPlan.stage);
print("Documents lus (totalDocsExamined)   : " + avantIndex.executionStats.totalDocsExamined);
print("Documents renvoyés (nReturned)      : " + avantIndex.executionStats.nReturned);

print("\n=======================================================");
print("2. CRÉATION DES INDEX (Règle ESR, Texte, TTL)");
print("=======================================================");

// E1. Index composé suivant la règle ESR (Equality, Sort, Range) pour l'écran "Mes tickets"
// Equality : assignes (1) -> Sort : dateEstimation (1) -> Range : statut (1)
db.tickets.createIndex(
  { assignes: 1, dateEstimation: 1, statut: 1 },
  { name: "idx_mes_tickets_esr" }
);

// Index pour le Tableau Kanban (filtrage par projet et par statut)
db.tickets.createIndex(
  { projetId: 1, statut: 1 },
  { name: "idx_kanban_projet_statut" }
);

// Index pour la liste des projets d'un utilisateur ("Mes projets")
db.projects.createIndex(
  { "membres.userId": 1 },
  { name: "idx_projets_membre" }
);

// Index pour les commentaires d'un ticket (tri chronologique du plus ancien au plus récent)
db.comments.createIndex(
  { ticketId: 1, creeLe: 1 },
  { name: "idx_comments_ticket_date" }
);

// E2. Index Texte pour la barre de recherche sur le titre et la description
db.tickets.createIndex(
  { titre: "text", description: "text" },
  { name: "idx_tickets_recherche_texte", default_language: "french" }
);

// E3. Index TTL (Time-To-Live) : expiration automatique après 3600 secondes (1 heure)
db.password_resets.createIndex(
  { creeLe: 1 },
  { expireAfterSeconds: 3600, name: "idx_ttl_jeton_1h" }
);

print("Index créés avec succès !");

print("\n=======================================================");
print("3. EXPLAIN() APRÈS L'INDEX (IXSCAN - Lecture ciblée)");
print("=======================================================");
const apresIndex = db.tickets.find({
  assignes: utilisateurTest._id,
  statut: { $ne: "Terminé" }
}).sort({ dateEstimation: 1 }).explain("executionStats");

print("Étape gagnante (Stage)              : " + apresIndex.queryPlanner.winningPlan.inputStage.stage);
print("Index utilisé                       : " + apresIndex.queryPlanner.winningPlan.inputStage.indexName);
print("Documents lus (totalDocsExamined)   : " + apresIndex.executionStats.totalDocsExamined);
print("Documents renvoyés (nReturned)      : " + apresIndex.executionStats.nReturned);