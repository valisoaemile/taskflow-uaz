const { ObjectId } = require("mongodb");

// GET /api/tickets/:id/commentaires (du plus ancien au plus récent avec nom de l'auteur)
exports.listerCommentaires = async (req, res) => {
  try {
    const tId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const ticket = await req.db.collection("tickets").findOne({ _id: tId });
    if (!ticket) return res.status(404).json({ erreur: "Ticket introuvable." });

    const projet = await req.db.collection("projects").findOne({ _id: ticket.projetId, "membres.userId": uId });
    if (!projet) return res.status(403).json({ erreur: "Accès refusé à ce projet." });

    const comments = await req.db.collection("comments").aggregate([
      { $match: { ticketId: tId } },
      { $sort: { creeLe: 1 } },
      { $lookup: { from: "users", localField: "auteurId", foreignField: "_id", as: "auteur" } },
      { $unwind: "$auteur" },
      {
        $project: {
          contenu: 1,
          creeLe: 1,
          auteurId: 1,
          auteurNom: { $concat: ["$auteur.prenom", " ", "$auteur.nom"] }
        }
      }
    ]).toArray();

    res.json(comments);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// POST /api/tickets/:id/commentaires
exports.ajouterCommentaire = async (req, res) => {
  try {
    const tId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);
    const contenu = String(req.body.contenu || "").trim();
    if (!contenu) return res.status(400).json({ erreur: "Le contenu du commentaire est obligatoire." });

    const ticket = await req.db.collection("tickets").findOne({ _id: tId });
    if (!ticket) return res.status(404).json({ erreur: "Ticket introuvable." });

    const projet = await req.db.collection("projects").findOne({
      _id: ticket.projetId,
      "membres.userId": uId,
      statut: "Actif"
    });
    if (!projet) return res.status(403).json({ erreur: "Commentaire refusé : projet non Actif ou accès interdit." });

    const comment = {
      ticketId: tId,
      auteurId: uId,
      contenu,
      creeLe: new Date()
    };

    const r = await req.db.collection("comments").insertOne(comment);
    res.status(201).json({ _id: r.insertedId, ...comment });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// PATCH /api/commentaires/:id (SEUL L'AUTEUR peut modifier - filtre dans la requête)
exports.modifierCommentaire = async (req, res) => {
  try {
    const cId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);
    const contenu = String(req.body.contenu || "").trim();

    const r = await req.db.collection("comments").updateOne(
      { _id: cId, auteurId: uId },
      { $set: { contenu } }
    );

    if (r.matchedCount === 0) {
      return res.status(403).json({ erreur: "Modification refusée : vous n'êtes pas l'auteur de ce commentaire." });
    }
    res.json({ message: "Commentaire modifié avec succès." });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// DELETE /api/commentaires/:id (SEUL L'AUTEUR peut supprimer - filtre dans la requête)
exports.supprimerCommentaire = async (req, res) => {
  try {
    const cId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const r = await req.db.collection("comments").deleteOne({ _id: cId, auteurId: uId });
    if (r.deletedCount === 0) {
      return res.status(403).json({ erreur: "Suppression refusée : vous n'êtes pas l'auteur de ce commentaire." });
    }
    res.json({ message: "Commentaire supprimé avec succès." });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};