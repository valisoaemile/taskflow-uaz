const { ObjectId } = require("mongodb");

// POST /api/projets
exports.creerProjet = async (req, res) => {
  try {
    const uId = new ObjectId(req.user.userId);
    const { nom, description } = req.body;
    if (!nom) return res.status(400).json({ erreur: "Le nom du projet est obligatoire." });

    const projet = {
      nom: String(nom).trim(),
      description: String(description || "").trim(),
      statut: "Actif",
      proprietaireId: uId,
      creeLe: new Date(),
      membres: [{ userId: uId, role: "Propriétaire" }]
    };

    const r = await req.db.collection("projects").insertOne(projet);
    res.status(201).json({ _id: r.insertedId, ...projet });
  } catch (err) {
    res.status(err.code === 121 ? 400 : 500).json({ erreur: err.message });
  }
};

// GET /api/projets (Projets dont l'utilisateur est membre)
exports.mesProjets = async (req, res) => {
  try {
    const uId = new ObjectId(req.user.userId);
    const projets = await req.db.collection("projects")
      .find({ "membres.userId": uId })
      .sort({ creeLe: -1 })
      .toArray();
    res.json(projets);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// PATCH /api/projets/:id (Propriétaire ou Administrateur dans le filtre)
exports.modifierProjet = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);
    const { nom, description, statut } = req.body;

    const maj = {};
    if (nom !== undefined) maj.nom = String(nom).trim();
    if (description !== undefined) maj.description = String(description).trim();
    if (statut !== undefined) maj.statut = String(statut);

    const r = await req.db.collection("projects").updateOne(
      {
        _id: pId,
        membres: { $elemMatch: { userId: uId, role: { $in: ["Propriétaire", "Administrateur"] } } }
      },
      { $set: maj }
    );

    if (r.matchedCount === 0) {
      return res.status(403).json({ erreur: "Action refusée : réservé au Propriétaire ou à un Administrateur." });
    }

    const projet = await req.db.collection("projects").findOne({ _id: pId });
    res.json(projet);
  } catch (err) {
    res.status(err.code === 121 ? 400 : 500).json({ erreur: err.message });
  }
};

// DELETE /api/projets/:id (Propriétaire uniquement + suppression en cascade)
exports.supprimerProjet = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const delProj = await req.db.collection("projects").deleteOne({
      _id: pId,
      proprietaireId: uId
    });

    if (delProj.deletedCount === 0) {
      return res.status(403).json({ erreur: "Action refusée : seul le Propriétaire peut supprimer ce projet." });
    }

    // Suppression en cascade : tickets et commentaires associés
    const tickets = await req.db.collection("tickets").find({ projetId: pId }, { projection: { _id: 1 } }).toArray();
    const ticketIds = tickets.map((t) => t._id);

    if (ticketIds.length > 0) {
      await req.db.collection("comments").deleteMany({ ticketId: { $in: ticketIds } });
      await req.db.collection("tickets").deleteMany({ projetId: pId });
    }

    res.json({ message: "Projet, tickets et commentaires associés supprimés en cascade." });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// GET /api/projets/:id/membres
exports.listerMembres = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const projet = await req.db.collection("projects").findOne({ _id: pId, "membres.userId": uId });
    if (!projet) return res.status(403).json({ erreur: "Accès refusé à ce projet." });

    const ids = projet.membres.map((m) => m.userId);
    const users = await req.db.collection("users").find({ _id: { $in: ids } }, { projection: { motDePasse: 0 } }).toArray();

    const liste = projet.membres.map((m) => {
      const u = users.find((x) => x._id.equals(m.userId));
      return { userId: m.userId, role: m.role, nom: u?.nom, prenom: u?.prenom, email: u?.email };
    });
    res.json(liste);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// POST /api/projets/:id/membres (Ajouter Admin ou Membre selon matrice des droits)
exports.ajouterMembre = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);
    const roleAttr = req.body.role === "Administrateur" ? "Administrateur" : "Membre";
    const rolesAutorises = roleAttr === "Administrateur" ? ["Propriétaire"] : ["Propriétaire", "Administrateur"];

    const cible = await req.db.collection("users").findOne({ email: String(req.body.email || "").toLowerCase().trim() });
    if (!cible) return res.status(404).json({ erreur: "Utilisateur introuvable avec cet e-mail." });

    const r = await req.db.collection("projects").updateOne(
      {
        _id: pId,
        membres: { $elemMatch: { userId: uId, role: { $in: rolesAutorises } } },
        "membres.userId": { $ne: cible._id }
      },
      { $push: { membres: { userId: cible._id, role: roleAttr } } }
    );

    if (r.matchedCount === 0) {
      return res.status(403).json({ erreur: "Action refusée : droits insuffisants ou utilisateur déjà membre." });
    }
    res.json({ message: `${cible.prenom} ${cible.nom} ajouté en tant que ${roleAttr}.` });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// DELETE /api/projets/:id/membres/:membreId
exports.retirerMembre = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);
    const mId = new ObjectId(req.params.membreId);

    const projet = await req.db.collection("projects").findOne({ _id: pId });
    if (!projet) return res.status(404).json({ erreur: "Projet introuvable." });
    if (projet.proprietaireId.equals(mId)) {
      return res.status(403).json({ erreur: "Impossible de retirer le Propriétaire." });
    }

    const cible = projet.membres.find((m) => m.userId.equals(mId));
    if (!cible) return res.status(404).json({ erreur: "Membre introuvable dans ce projet." });

    const rolesAutorises = cible.role === "Administrateur" ? ["Propriétaire"] : ["Propriétaire", "Administrateur"];
    const r = await req.db.collection("projects").updateOne(
      {
        _id: pId,
        membres: { $elemMatch: { userId: uId, role: { $in: rolesAutorises } } }
      },
      { $pull: { membres: { userId: mId } } }
    );

    if (r.matchedCount === 0) {
      return res.status(403).json({ erreur: "Action refusée : droits insuffisants." });
    }
    res.json({ message: "Membre retiré du projet." });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};