use("uaz_tickets");

// 1. Maka ny propriétaire (Rova - u1) avy ao amin'ny users
const proprietaire = db.users.findOne({ email: "rova@uaz.mg" });
if (!proprietaire) {
  throw new Error("Propriétaire introuvable. Exécutez d'abord 02_donnees.js !");
}

// 2. Hamarino raha mbola misy ny collection taches alohan'ny hamindrana azy
const nbTachesInitial = db.taches.countDocuments();
if (nbTachesInitial === 0) {
  print("Attention : La collection 'taches' est vide ou déjà migrée. Exécutez 'mongosh examen_taches.js' si nécessaire.");
} else {
  // 3. Famoronana ilay tetikasa vaovao actif « Reprise de l'ancienne application »
  const projetRepriseId = new ObjectId();
  db.projects.insertOne({
    _id: projetRepriseId,
    nom: "Reprise de l'ancienne application",
    description: "Migration automatique des tâches historiques du service informatique de l'UAZ",
    statut: "Actif",
    proprietaireId: proprietaire._id,
    creeLe: new Date(),
    membres: [
      { userId: proprietaire._id, role: "Propriétaire" }
    ]
  });

  // 4. Fampiasana Aggregation Pipeline + $merge hamindrana ny 16 tâches ho tickets
  const quatorzeJoursMs = 14 * 24 * 3600 * 1000;

  db.taches.aggregate([
    {
      $project: {
        _id: 0, // Avela ny MongoDB hamorona ObjectId vaovao
        projetId: projetRepriseId,
        titre: "$titre",
        description: "Reprise de l'ancienne application",
        statut: {
          $cond: {
            if: { $eq: ["$fait", true] },
            then: "Terminé",
            else: "À faire"
          }
        },
        creeLe: "$creeLe",
        dateEstimation: { $add: ["$creeLe", quatorzeJoursMs] },
        creePar: proprietaire._id,
        assignes: []
      }
    },
    {
      $merge: {
        into: "tickets",
        whenMatched: "fail",
        whenNotMatched: "insert"
      }
    }
  ]);

  // 5. Fanamarinana alohan'ny hanovana anarana (countDocuments)
  const nbTicketsMigres = db.tickets.countDocuments({ projetId: projetRepriseId });
  print("Nombre de tickets migrés vérifiés : " + nbTicketsMigres + " / " + nbTachesInitial);

  if (nbTicketsMigres === 16) {
    db.taches.renameCollection("taches_archive");
    print("Succès : Les 16 tâches sont conformes et 'taches' a été renommée en 'taches_archive'.");
  } else {
    throw new Error("Erreur de migration : le nombre de tickets migrés (" + nbTicketsMigres + ") est différent de 16 !");
  }
}

print("Total tickets après migration : " + db.tickets.countDocuments());