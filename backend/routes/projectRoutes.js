const express = require("express");
const router = express.Router();
const {
  creerProjet,
  mesProjets,
  modifierProjet,
  supprimerProjet,
  listerMembres,
  ajouterMembre,
  retirerMembre
} = require("../controllers/projectController");
const { listerTicketsProjet } = require("../controllers/ticketController");
const { protect } = require("../middleware/authMiddleware");

router.route("/")
  .get(protect, mesProjets)
  .post(protect, creerProjet);

router.route("/:id")
  .patch(protect, modifierProjet)
  .delete(protect, supprimerProjet);

// Gestion des membres et rôles
router.route("/:id/membres")
  .get(protect, listerMembres)
  .post(protect, ajouterMembre);

router.delete("/:id/membres/:membreId", protect, retirerMembre);

// Tickets d'un projet + indicateur D6 ($facet)
router.get("/:id/tickets", protect, listerTicketsProjet);

module.exports = router;