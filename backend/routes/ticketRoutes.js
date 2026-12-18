const express = require("express");
const router = express.Router();
const {
  creerTicket,
  modifierTicket,
  supprimerTicket,
  mesTickets,
  rechercherTickets
} = require("../controllers/ticketController");
const {
  listerCommentaires,
  ajouterCommentaire
} = require("../controllers/commentController");
const { protect } = require("../middleware/authMiddleware");

// Recherche plein texte ($text) et Mes tickets (ESR) placés avant /:id
router.get("/recherche", protect, rechercherTickets);
router.get("/mes-tickets", protect, mesTickets);

router.post("/", protect, creerTicket);

router.route("/:id")
  .patch(protect, modifierTicket)
  .delete(protect, supprimerTicket);

// Commentaires liés à un ticket
router.route("/:id/commentaires")
  .get(protect, listerCommentaires)
  .post(protect, ajouterCommentaire);

module.exports = router;