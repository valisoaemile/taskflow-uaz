const { ObjectId } = require("mongodb");

async function getTableauDeBord(db) {
  const maintenant = new Date();

  // D1. Nombre de tickets par statut, pour chaque projet (avec le nom du projet)
  const d1ParProjetEtStatut = await db.collection("tickets").aggregate([
    {
      $group: {
        _id: { projetId: "$projetId", statut: "$statut" },
        total: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: "projects",
        localField: "_id.projetId",
        foreignField: "_id",
        as: "projet"
      }
    },
    { $unwind: "$projet" },
    {
      $project: {
        _id: 0,
        projetNom: "$projet.nom",
        statut: "$_id.statut",
        total: 1
      }
    },
    { $sort: { projetNom: 1, statut: 1 } }
  ]).toArray();

  // D2. Tickets en retard (non terminés, date d'estimation dépassée)
  const d2TicketsEnRetard = await db.collection("tickets").aggregate([
    {
      $match: {
        statut: { $ne: "Terminé" },
        dateEstimation: { $lt: maintenant }
      }
    },
    {
      $lookup: {
        from: "projects",
        localField: "projetId",
        foreignField: "_id",
        as: "projet"
      }
    },
    { $unwind: "$projet" },
    {
      $project: {
        _id: 1,
        titre: 1,
        projetNom: "$projet.nom",
        statut: 1,
        joursRetard: {
          $round: [
            { $divide: [{ $subtract: [maintenant, "$dateEstimation"] }, 24 * 3600 * 1000] },
            1
          ]
        }
      }
    },
    { $sort: { joursRetard: -1 } }
  ]).toArray();

  // D3. Charge de travail : nombre de tickets non terminés assignés à chaque personne
  const d3ChargeTravail = await db.collection("tickets").aggregate([
    { $match: { statut: { $ne: "Terminé" } } },
    { $unwind: "$assignes" },
    { $group: { _id: "$assignes", ticketsEnCours: { $sum: 1 } } },
    { $sort: { ticketsEnCours: -1 } },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "user"
      }
    },
    { $unwind: "$user" },
    {
      $project: {
        _id: 0,
        nomComplet: { $concat: ["$user.prenom", " ", "$user.nom"] },
        email: "$user.email",
        ticketsEnCours: 1
      }
    }
  ]).toArray();

  // D4. Les 3 tickets les plus commentés, avec le nom de leur projet
  const d4Top3Commentes = await db.collection("comments").aggregate([
    { $group: { _id: "$ticketId", nbCommentaires: { $sum: 1 } } },
    { $sort: { nbCommentaires: -1 } },
    { $limit: 3 },
    {
      $lookup: {
        from: "tickets",
        localField: "_id",
        foreignField: "_id",
        as: "ticket"
      }
    },
    { $unwind: "$ticket" },
    {
      $lookup: {
        from: "projects",
        localField: "ticket.projetId",
        foreignField: "_id",
        as: "projet"
      }
    },
    { $unwind: "$projet" },
    {
      $project: {
        _id: 0,
        titre: "$ticket.titre",
        projetNom: "$projet.nom",
        nbCommentaires: 1
      }
    }
  ]).toArray();

  // D5. Avancement de chaque projet : pourcentage de tickets terminés, arrondi à 1 décimale
  const d5AvancementProjets = await db.collection("projects").aggregate([
    {
      $lookup: {
        from: "tickets",
        localField: "_id",
        foreignField: "projetId",
        as: "tickets"
      }
    },
    {
      $project: {
        _id: 1,
        nom: 1,
        statut: 1,
        totalTickets: { $size: "$tickets" },
        termines: {
          $size: {
            $filter: {
              input: "$tickets",
              as: "t",
              cond: { $eq: ["$$t.statut", "Terminé"] }
            }
          }
        }
      }
    },
    {
      $addFields: {
        pourcentage: {
          $cond: [
            { $eq: ["$totalTickets", 0] },
            0,
            { $round: [{ $multiply: [{ $divide: ["$termines", "$totalTickets"] }, 100] }, 1] }
          ]
        }
      }
    },
    { $sort: { pourcentage: -1 } }
  ]).toArray();

  return {
    d1ParProjetEtStatut,
    d2TicketsEnRetard,
    d3ChargeTravail,
    d4Top3Commentes,
    d5AvancementProjets
  };
}

// D6. Tableau de bord d'un projet en une seule requête $facet (en haut du Kanban)
async function getFacetProjet(db, projetId) {
  const pId = new ObjectId(String(projetId));
  const maintenant = new Date();

  const res = await db.collection("tickets").aggregate([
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

  const facet = res[0] || { repartitionParStatut: [], ticketsEnRetard: [], ticketsSansAssigne: [] };
  return {
    repartitionParStatut: facet.repartitionParStatut,
    nbTicketsEnRetard: facet.ticketsEnRetard[0] ? facet.ticketsEnRetard[0].total : 0,
    nbTicketsSansAssigne: facet.ticketsSansAssigne[0] ? facet.ticketsSansAssigne[0].total : 0
  };
}

module.exports = { getTableauDeBord, getFacetProjet };