const { ObjectId } = require("mongodb");

// GET /api/projets/:id/tickets (Tickets du projet + Indicateur D6 $facet)
exports.listerTicketsProjet = async (req, res) => {
  try {
    const pId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const projet = await req.db.collection("projects").findOne({ _id: pId, "membres.userId": uId });
    if (!projet) return res.status(403).json({ erreur: "Accès refusé : vous êtes hors projet." });

    const tickets = await req.db.collection("tickets").find({ projetId: pId }).sort({ dateEstimation: 1 }).toArray();

    // Indicateur D6 : $facet en une seule requête
    const maintenant = new Date();
    const facetRes = await req.db.collection("tickets").aggregate([
      { $match: { projetId: pId } },
      {
        $facet: {
          repartitionParStatut: [
            { $group: { _id: "$statut", count: { $sum: 1 } } },
            { $project: { _id: 0, statut: "$_id", count: 1 } }
          ],
          ticketsEnRetard: [
            { $match: { statut: { $ne: "Terminé" }, dateEstimation: { $lt: maintenant } } },
            { $count: "total" }
          ],
          ticketsSansAssigne: [
            { $match: { assignes: { $size: 0 } } },
            { $count: "total" }
          ]
        }
      }
    ]).toArray();

    const f = facetRes[0] || { repartitionParStatut: [], ticketsEnRetard: [], ticketsSansAssigne: [] };
    res.json({
      tickets,
      facet: {
        repartitionParStatut: f.repartitionParStatut,
        nbTicketsEnRetard: f.ticketsEnRetard[0] ? f.ticketsEnRetard[0].total : 0,
        nbTicketsSansAssigne: f.ticketsSansAssigne[0] ? f.ticketsSansAssigne[0].total : 0
      }
    });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// POST /api/tickets (Projet Actif + dateEstimation >= creeLe + assignés membres du projet)
exports.creerTicket = async (req, res) => {
  try {
    const pId = new ObjectId(req.body.projetId);
    const uId = new ObjectId(req.user.userId);

    const projet = await req.db.collection("projects").findOne({
      _id: pId,
      "membres.userId": uId,
      statut: "Actif"
    });
    if (!projet) {
      return res.status(403).json({ erreur: "Action refusée : projet inexistant, inactif/archivé ou vous êtes hors projet." });
    }

    const creeLe = new Date();
    const dateEstimation = new Date(req.body.dateEstimation);
    if (isNaN(dateEstimation.getTime()) || dateEstimation < creeLe) {
      return res.status(400).json({ erreur: "La date d'estimation ne peut pas être antérieure à la date de création." });
    }

    const membresIds = projet.membres.map((m) => m.userId.toString());
    const assignes = (req.body.assignes || []).map((id) => new ObjectId(id));
    if (assignes.some((oid) => !membresIds.includes(oid.toString()))) {
      return res.status(403).json({ erreur: "Action refusée : toute personne assignée doit être membre du projet." });
    }

    const ticket = {
      projetId: pId,
      titre: String(req.body.titre || "").trim(),
      description: String(req.body.description || "").trim(),
      statut: req.body.statut || "À faire",
      creeLe,
      dateEstimation,
      creePar: uId,
      assignes
    };

    const r = await req.db.collection("tickets").insertOne(ticket);
    res.status(201).json({ _id: r.insertedId, ...ticket });
  } catch (err) {
    res.status(err.code === 121 ? 400 : 500).json({ erreur: err.message });
  }
};

// PATCH /api/tickets/:id
exports.modifierTicket = async (req, res) => {
  try {
    const tId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const ticket = await req.db.collection("tickets").findOne({ _id: tId });
    if (!ticket) return res.status(404).json({ erreur: "Ticket introuvable." });

    const projet = await req.db.collection("projects").findOne({
      _id: ticket.projetId,
      "membres.userId": uId,
      statut: "Actif"
    });
    if (!projet) {
      return res.status(403).json({ erreur: "Modification refusée : projet non Actif ou accès interdit." });
    }

    const maj = {};
    if (req.body.titre !== undefined) maj.titre = String(req.body.titre).trim();
    if (req.body.description !== undefined) maj.description = String(req.body.description).trim();
    if (req.body.statut !== undefined) maj.statut = String(req.body.statut);

    if (req.body.dateEstimation !== undefined) {
      const dEst = new Date(req.body.dateEstimation);
      if (isNaN(dEst.getTime()) || dEst < ticket.creeLe) {
        return res.status(400).json({ erreur: "Date d'estimation antérieure à la date de création." });
      }
      maj.dateEstimation = dEst;
    }

    if (req.body.assignes !== undefined) {
      const membresIds = projet.membres.map((m) => m.userId.toString());
      const assignes = req.body.assignes.map((id) => new ObjectId(id));
      if (assignes.some((oid) => !membresIds.includes(oid.toString()))) {
        return res.status(403).json({ erreur: "Une personne assignée doit être membre du projet." });
      }
      maj.assignes = assignes;
    }

    await req.db.collection("tickets").updateOne({ _id: tId }, { $set: maj });
    const updated = await req.db.collection("tickets").findOne({ _id: tId });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// DELETE /api/tickets/:id (SEUL LE CRÉATEUR creePar peut supprimer)
exports.supprimerTicket = async (req, res) => {
  try {
    const tId = new ObjectId(req.params.id);
    const uId = new ObjectId(req.user.userId);

    const ticket = await req.db.collection("tickets").findOne({ _id: tId });
    if (!ticket) return res.status(404).json({ erreur: "Ticket introuvable." });

    const projet = await req.db.collection("projects").findOne({
      _id: ticket.projetId,
      "membres.userId": uId,
      statut: "Actif"
    });
    if (!projet) return res.status(403).json({ erreur: "Suppression refusée : projet non Actif." });

    // La règle est DANS le filtre MongoDB
    const r = await req.db.collection("tickets").deleteOne({ _id: tId, creePar: uId });
    if (r.deletedCount === 0) {
      return res.status(403).json({ erreur: "Suppression refusée : seul le créateur du ticket peut le supprimer." });
    }

    await req.db.collection("comments").deleteMany({ ticketId: tId });
    res.json({ message: "Ticket et commentaires associés supprimés." });
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// GET /api/mes-tickets (Index ESR : assignes + statut + dateEstimation)
exports.mesTickets = async (req, res) => {
  try {
    const uId = new ObjectId(req.user.userId);
    const tickets = await req.db.collection("tickets")
      .find({ assignes: uId, statut: { $ne: "Terminé" } })
      .sort({ dateEstimation: 1 })
      .toArray();
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};

// GET /api/tickets/recherche?q=... (Index Texte $text)
exports.rechercherTickets = async (req, res) => {
  try {
    const uId = new ObjectId(req.user.userId);
    const terme = String(req.query.q || "").trim();
    if (!terme) return res.json([]);

    const projets = await req.db.collection("projects").find({ "membres.userId": uId }, { projection: { _id: 1 } }).toArray();
    const projetIds = projets.map((p) => p._id);

    const tickets = await req.db.collection("tickets")
      .find({ projetId: { $in: projetIds }, $text: { $search: terme } }, { projection: { score: { $meta: "textScore" } } })
      .sort({ score: { $meta: "textScore" } })
      .toArray();

    res.json(tickets);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
};