const express = require("express");
const router = express.Router();
const {
  modifierCommentaire,
  supprimerCommentaire
} = require("../controllers/commentController");
const { protect } = require("../middleware/authMiddleware");

router.route("/:id")
  .patch(protect, modifierCommentaire)
  .delete(protect, supprimerCommentaire);

module.exports = router;