const express = require("express");
const router = express.Router();
const {
  inscription,
  connexion,
  getProfil,
  modifierProfil,
  motDePasseOublie,
  reinitialiserMotDePasse
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

router.post("/inscription", inscription);
router.post("/connexion", connexion);
router.post("/mot-de-passe-oublie", motDePasseOublie);
router.post("/reinitialiser-mot-de-passe", reinitialiserMotDePasse);

// Routes protégées
router.get("/profil", protect, getProfil);
router.patch("/profil", protect, modifierProfil);

module.exports = router;