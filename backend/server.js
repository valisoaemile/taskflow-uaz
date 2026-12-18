require("dotenv").config();
const express = require("express");
const path = require("path");
const connectDB = require("./config/db");
const { protect } = require("./middleware/authMiddleware");
const { getProfil, modifierProfil } = require("./controllers/authController");
const { mesTickets } = require("./controllers/ticketController");
const { getTableauDeBord } = require("./dashboard");

const authRoutes = require("./routes/authRoutes");
const projectRoutes = require("./routes/projectRoutes");
const ticketRoutes = require("./routes/ticketRoutes");
const commentRoutes = require("./routes/commentRoutes");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "../frontend")));

const PORT = process.env.PORT || 3000;
let db;

// Injecte l'instance MongoDB dans chaque requête
app.use((req, res, next) => {
  req.db = db;
  next();
});

// Montage des routes MVC
app.use("/api/auth", authRoutes);
app.use("/api/projets", projectRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/commentaires", commentRoutes);

// Raccourcis directs utilisés par frontend/app.js
app.get("/api/profil", protect, getProfil);
app.patch("/api/profil", protect, modifierProfil);
app.get("/api/mes-tickets", protect, mesTickets);

// Tableau de bord analytique (D1 à D5)
app.get("/api/dashboard", protect, async (req, res) => {
  try {
    const stats = await getTableauDeBord(req.db);
    res.json(stats);
  } catch (err) {
    res.status(500).json({ erreur: err.message });
  }
});

connectDB()
  .then((database) => {
    db = database;
    app.listen(PORT, () => {
      console.log(`Serveur UAZ Tickets (MVC) démarré sur http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Erreur de démarrage :", err.message);
    process.exit(1);
  });