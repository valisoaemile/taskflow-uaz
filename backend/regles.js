const { ObjectId } = require("mongodb");

function toObjectId(id) {
  if (!id || !ObjectId.isValid(String(id))) {
    const err = new Error("Identifiant invalide.");
    err.status = 400;
    throw err;
  }
  return new ObjectId(String(id));
}

// Vérifie l'accès au projet dans le filtre MongoDB lui-même
async function verifierAccesProjet(db, projetId, userId) {
  const pId = toObjectId(projetId);
  const uId = toObjectId(userId);

  const projet = await db.collection("projects").findOne({
    _id: pId,
    "membres.userId": uId
  });

  if (!projet) {
    const err = new Error("Accès refusé : projet introuvable ou vous êtes hors projet.");
    err.status = 403;
    throw err;
  }

  const membre = projet.membres.find((m) => m.userId.equals(uId));
  return { projet, role: membre.role };
}

function verifierProjetActif(projet) {
  if (projet.statut !== "Actif") {
    const err = new Error(`Action refusée : le projet est '${projet.statut}' (seuls les projets Actifs sont modifiables).`);
    err.status = 403;
    throw err;
  }
}

// Modifier un projet (Propriétaire ou Administrateur uniquement dans le filtre)
async function modifierProjet(db, projetId, userId, { nom, description, statut }) {
  const pId = toObjectId(projetId);
  const uId = toObjectId(userId);

  const updateFields = {};
  if (nom !== undefined) updateFields.nom = String(nom).trim();
  if (description !== undefined) updateFields.description = String(description).trim();
  if (statut !== undefined) updateFields.statut = String(statut);

  const res = await db.collection("projects").updateOne(
    {
      _id: pId,
      membres: { $elemMatch: { userId: uId, role: { $in: ["Propriétaire", "Administrateur"] } } }
    },
    { $set: updateFields }
  );

  if (res.matchedCount === 0) {
    const err = new Error("Action refusée : réservé au Propriétaire ou à un Administrateur du projet.");
    err.status = 403;
    throw err;
  }
  return db.collection("projects").findOne({ _id: pId });
}

// Supprimer un projet en cascade (Propriétaire uniquement dans le filtre)
async function supprimerProjet(db, projetId, userId) {
  const pId = toObjectId(projetId);
  const uId = toObjectId(userId);

  const delProj = await db.collection("projects").deleteOne({
    _id: pId,
    proprietaireId: uId
  });

  if (delProj.deletedCount === 0) {
    const err = new Error("Action refusée : seul le Propriétaire peut supprimer ce projet.");
    err.status = 403;
    throw err;
  }

  const ticketsDuProjet = await db.collection("tickets")
    .find({ projetId: pId }, { projection: { _id: 1 } })
    .toArray();
  const ticketIds = ticketsDuProjet.map((t) => t._id);

  if (ticketIds.length > 0) {
    await db.collection("comments").deleteMany({ ticketId: { $in: ticketIds } });
    await db.collection("tickets").deleteMany({ projetId: pId });
  }

  return { message: "Projet, tickets et commentaires associés supprimés en cascade." };
}

// Ajouter un membre ou un administrateur selon la matrice des droits
async function ajouterMembreProjet(db, projetId, userId, emailCible, roleSouhaite) {
  const pId = toObjectId(projetId);
  const uId = toObjectId(userId);
  const roleAttr = roleSouhaite === "Administrateur" ? "Administrateur" : "Membre";

  // Si on ajoute un Administrateur, seul le Propriétaire est autorisé ; sinon Propriétaire ou Admin
  const rolesAutorises = roleAttr === "Administrateur" ? ["Propriétaire"] : ["Propriétaire", "Administrateur"];

  const cible = await db.collection("users").findOne({ email: String(emailCible || "").toLowerCase().trim() });
  if (!cible) {
    const err = new Error("Utilisateur introuvable avec cet e-mail.");
    err.status = 404;
    throw err;
  }

  const res = await db.collection("projects").updateOne(
    {
      _id: pId,
      membres: { $elemMatch: { userId: uId, role: { $in: rolesAutorises } } },
      "membres.userId": { $ne: cible._id }
    },
    { $push: { membres: { userId: cible._id, role: roleAttr } } }
  );

  if (res.matchedCount === 0) {
    const err = new Error("Action refusée : droits insuffisants ou utilisateur déjà membre.");
    err.status = 403;
    throw err;
  }
  return { message: `${cible.prenom} ${cible.nom} ajouté en tant que ${roleAttr}.` };
}

// Retirer un membre ou administrateur selon la matrice des droits
async function retirerMembreProjet(db, projetId, userId, membreCibleId) {
  const pId = toObjectId(projetId);
  const uId = toObjectId(userId);
  const mId = toObjectId(membreCibleId);

  const projet = await db.collection("projects").findOne({ _id: pId });
  if (!projet) {
    const err = new Error("Projet introuvable.");
    err.status = 404;
    throw err;
  }
  if (projet.proprietaireId.equals(mId)) {
    const err = new Error("Impossible de retirer le Propriétaire du projet.");
    err.status = 403;
    throw err;
  }

  const cibleObj = projet.membres.find((m) => m.userId.equals(mId));
  if (!cibleObj) {
    const err = new Error("Ce membre ne fait pas partie du projet.");
    err.status = 404;
    throw err;
  }

  // Retirer un Admin -> Propriétaire uniquement ; retirer un Membre -> Propriétaire ou Admin
  const rolesAutorises = cibleObj.role === "Administrateur" ? ["Propriétaire"] : ["Propriétaire", "Administrateur"];

  const res = await db.collection("projects").updateOne(
    {
      _id: pId,
      membres: { $elemMatch: { userId: uId, role: { $in: rolesAutorises } } }
    },
    { $pull: { membres: { userId: mId } } }
  );

  if (res.matchedCount === 0) {
    const err = new Error("Action refusée : droits insuffisants pour retirer ce membre.");
    err.status = 403;
    throw err;
  }
  return { message: "Membre retiré du projet." };
}

// Créer un ticket (Projet Actif + membre du projet + dateEstimation >= creeLe + assignés membres)
async function creerTicket(db, userId, payload) {
  const { projet } = await verifierAccesProjet(db, payload.projetId, userId);
  verifierProjetActif(projet);

  const uId = toObjectId(userId);
  const creeLe = new Date();
  const dateEstimation = new Date(payload.dateEstimation);

  if (isNaN(dateEstimation.getTime()) || dateEstimation < creeLe) {
    const err = new Error("La date d'estimation ne peut pas être antérieure à la date de création.");
    err.status = 400;
    throw err;
  }

  const membresIds = projet.membres.map((m) => m.userId.toString());
  const assignesIds = (payload.assignes || []).map((id) => {
    const oid = toObjectId(id);
    if (!membresIds.includes(oid.toString())) {
      const err = new Error("Action refusée : une personne assignée doit être membre du projet.");
      err.status = 403;
      throw err;
    }
    return oid;
  });

  const ticket = {
    projetId: projet._id,
    titre: String(payload.titre || "").trim(),
    description: String(payload.description || "").trim(),
    statut: payload.statut || "À faire",
    creeLe,
    dateEstimation,
    creePar: uId,
    assignes: assignesIds
  };

  const res = await db.collection("tickets").insertOne(ticket);
  return { _id: res.insertedId, ...ticket };
}

// Modifier un ticket (membre d'un projet Actif + vérification assignés et dateEstimation)
async function modifierTicket(db, ticketId, userId, modifications) {
  const tId = toObjectId(ticketId);
  const ticket = await db.collection("tickets").findOne({ _id: tId });
  if (!ticket) {
    const err = new Error("Ticket introuvable.");
    err.status = 404;
    throw err;
  }

  const { projet } = await verifierAccesProjet(db, ticket.projetId, userId);
  verifierProjetActif(projet);

  const updateFields = {};
  if (modifications.titre !== undefined) updateFields.titre = String(modifications.titre).trim();
  if (modifications.description !== undefined) updateFields.description = String(modifications.description).trim();
  if (modifications.statut !== undefined) updateFields.statut = String(modifications.statut);

  if (modifications.dateEstimation !== undefined) {
    const dEst = new Date(modifications.dateEstimation);
    if (isNaN(dEst.getTime()) || dEst < ticket.creeLe) {
      const err = new Error("La date d'estimation ne peut pas être antérieure à la date de création.");
      err.status = 400;
      throw err;
    }
    updateFields.dateEstimation = dEst;
  }

  if (modifications.assignes !== undefined) {
    const membresIds = projet.membres.map((m) => m.userId.toString());
    updateFields.assignes = modifications.assignes.map((id) => {
      const oid = toObjectId(id);
      if (!membresIds.includes(oid.toString())) {
        const err = new Error("Action refusée : une personne assignée doit être membre du projet.");
        err.status = 403;
        throw err;
      }
      return oid;
    });
  }

  await db.collection("tickets").updateOne({ _id: tId }, { $set: updateFields });
  return db.collection("tickets").findOne({ _id: tId });
}

// Supprimer un ticket : SEUL LE CRÉATEUR (creePar) peut le supprimer (filtre dans la requête)
async function supprimerTicket(db, ticketId, userId) {
  const tId = toObjectId(ticketId);
  const uId = toObjectId(userId);

  const ticket = await db.collection("tickets").findOne({ _id: tId });
  if (!ticket) {
    const err = new Error("Ticket introuvable.");
    err.status = 404;
    throw err;
  }

  const { projet } = await verifierAccesProjet(db, ticket.projetId, userId);
  verifierProjetActif(projet);

  const r = await db.collection("tickets").deleteOne({
    _id: tId,
    creePar: uId
  });

  if (r.deletedCount === 0) {
    const err = new Error("Suppression refusée : seul le créateur du ticket peut le supprimer.");
    err.status = 403;
    throw err;
  }

  await db.collection("comments").deleteMany({ ticketId: tId });
  return { message: "Ticket et commentaires associés supprimés." };
}

// Modifier un commentaire : SEUL L'AUTEUR (auteurId) peut le modifier (filtre dans la requête)
async function modifierCommentaire(db, commentId, userId, contenu) {
  const cId = toObjectId(commentId);
  const uId = toObjectId(userId);

  const r = await db.collection("comments").updateOne(
    { _id: cId, auteurId: uId },
    { $set: { contenu: String(contenu || "").trim() } }
  );

  if (r.matchedCount === 0) {
    const err = new Error("Modification refusée : vous ne pouvez modifier que vos propres commentaires.");
    err.status = 403;
    throw err;
  }
  return { message: "Commentaire modifié." };
}

// Supprimer un commentaire : SEUL L'AUTEUR (auteurId) peut le supprimer (filtre dans la requête)
async function supprimerCommentaire(db, commentId, userId) {
  const cId = toObjectId(commentId);
  const uId = toObjectId(userId);

  const r = await db.collection("comments").deleteOne({
    _id: cId,
    auteurId: uId
  });

  if (r.deletedCount === 0) {
    const err = new Error("Suppression refusée : vous ne pouvez supprimer que vos propres commentaires.");
    err.status = 403;
    throw err;
  }
  return { message: "Commentaire supprimé." };
}

// Mes tickets (Index ESR : assignes + statut + dateEstimation)
async function getMesTickets(db, userId) {
  const uId = toObjectId(userId);
  return db.collection("tickets")
    .find({ assignes: uId, statut: { $ne: "Terminé" } })
    .sort({ dateEstimation: 1 })
    .toArray();
}

// Recherche plein texte sécurisée ($text)
async function rechercherTickets(db, userId, motCle) {
  const uId = toObjectId(userId);
  const terme = String(motCle || "").trim();
  if (!terme) return [];

  const projetsAutorises = await db.collection("projects")
    .find({ "membres.userId": uId }, { projection: { _id: 1 } })
    .toArray();
  const projetIds = projetsAutorises.map((p) => p._id);

  return db.collection("tickets")
    .find(
      { projetId: { $in: projetIds }, $text: { $search: terme } },
      { projection: { score: { $meta: "textScore" } } }
    )
    .sort({ score: { $meta: "textScore" } })
    .toArray();
}

module.exports = {
  toObjectId,
  verifierAccesProjet,
  verifierProjetActif,
  modifierProjet,
  supprimerProjet,
  ajouterMembreProjet,
  retirerMembreProjet,
  creerTicket,
  modifierTicket,
  supprimerTicket,
  modifierCommentaire,
  supprimerCommentaire,
  getMesTickets,
  rechercherTickets
};