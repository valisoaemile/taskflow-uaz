const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "UAZ_Secret_Key_2026";

function genererToken(user) {
  return jwt.sign(
    { userId: user._id.toString(), email: user.email },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
}

// Traduction claire des erreurs MongoDB (Code 121 $jsonSchema, Code 11000 doublon)
function gererErreur(res, err) {
  if (err.code === 121) {
    return res.status(400).json({ erreur: "Données invalides (validation $jsonSchema refusée - code 121)." });
  }
  if (err.code === 11000) {
    return res.status(409).json({ erreur: "Cette adresse e-mail est déjà utilisée (code 11000)." });
  }
  return res.status(err.status || 500).json({ erreur: err.message || "Erreur serveur." });
}

// POST /api/auth/inscription
exports.inscription = async (req, res) => {
  try {
    const { nom, prenom, telephone, email, motDePasse } = req.body;
    if (typeof email !== "string" || typeof motDePasse !== "string" || motDePasse.length < 6) {
      return res.status(400).json({ erreur: "Champs invalides (mot de passe >= 6 caractères)." });
    }

    const hash = await bcrypt.hash(motDePasse, 10);
    const nouveauUser = {
      nom: String(nom || "").trim(),
      prenom: String(prenom || "").trim(),
      telephone: String(telephone || "").trim(),
      email: email.toLowerCase().trim(),
      motDePasse: hash
    };

    const r = await req.db.collection("users").insertOne(nouveauUser);
    res.status(201).json({
      _id: r.insertedId,
      nom: nouveauUser.nom,
      prenom: nouveauUser.prenom,
      telephone: nouveauUser.telephone,
      email: nouveauUser.email
    });
  } catch (err) {
    gererErreur(res, err);
  }
};

// POST /api/auth/connexion (Protégé contre l'injection NoSQL E6 : { "$ne": "" })
exports.connexion = async (req, res) => {
  try {
    const { email, motDePasse } = req.body;
    if (typeof email !== "string" || typeof motDePasse !== "string") {
      return res.status(400).json({
        erreur: "Requête rejetée (Injection NoSQL bloquée) : email et mot de passe doivent être des chaînes."
      });
    }

    const user = await req.db.collection("users").findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ erreur: "Identifiants incorrects." });
    }

    const valide = await bcrypt.compare(motDePasse, user.motDePasse);
    if (!valide) {
      return res.status(401).json({ erreur: "Identifiants incorrects." });
    }

    const { motDePasse: _, ...profilPublic } = user;
    res.json({
      token: genererToken(user),
      utilisateur: profilPublic
    });
  } catch (err) {
    gererErreur(res, err);
  }
};

// GET /api/profil
exports.getProfil = async (req, res) => {
  try {
    const user = await req.db.collection("users").findOne(
      { _id: new ObjectId(req.user.userId) },
      { projection: { motDePasse: 0 } }
    );
    if (!user) return res.status(404).json({ erreur: "Utilisateur introuvable." });
    res.json(user);
  } catch (err) {
    gererErreur(res, err);
  }
};

// PATCH /api/profil
exports.modifierProfil = async (req, res) => {
  try {
    const uId = new ObjectId(req.user.userId);
    const { nom, prenom, telephone, email } = req.body;

    const maj = {
      nom: String(nom || "").trim(),
      prenom: String(prenom || "").trim(),
      telephone: String(telephone || "").trim(),
      email: String(email || "").toLowerCase().trim()
    };

    await req.db.collection("users").updateOne({ _id: uId }, { $set: maj });
    const profil = await req.db.collection("users").findOne({ _id: uId }, { projection: { motDePasse: 0 } });
    res.json(profil);
  } catch (err) {
    gererErreur(res, err);
  }
};

// POST /api/auth/mot-de-passe-oublie (Collection TTL 1h - Partie E3)
exports.motDePasseOublie = async (req, res) => {
  try {
    const { email } = req.body;
    if (typeof email !== "string") return res.status(400).json({ erreur: "Email invalide." });

    const user = await req.db.collection("users").findOne({ email: email.toLowerCase().trim() });
    if (!user) return res.status(404).json({ erreur: "Aucun compte associé à cet e-mail." });

    const jeton = crypto.randomBytes(8).toString("hex").toUpperCase();
    await req.db.collection("password_resets").insertOne({
      userId: user._id,
      jeton,
      creeLe: new Date() // Index TTL expireAfterSeconds: 3600 sur creeLe
    });

    res.json({
      message: "Jeton généré (expire automatiquement dans 1 heure via index TTL MongoDB).",
      jeton,
      lienReinitialisation: `http://localhost:${process.env.PORT || 3000}/?resetToken=${jeton}`
    });
  } catch (err) {
    gererErreur(res, err);
  }
};

// POST /api/auth/reinitialiser-mot-de-passe
exports.reinitialiserMotDePasse = async (req, res) => {
  try {
    const { jeton, nouveauMotDePasse } = req.body;
    if (typeof jeton !== "string" || typeof nouveauMotDePasse !== "string" || nouveauMotDePasse.length < 6) {
      return res.status(400).json({ erreur: "Jeton ou nouveau mot de passe invalide." });
    }

    const resetDoc = await req.db.collection("password_resets").findOne({ jeton: jeton.trim() });
    if (!resetDoc) {
      return res.status(400).json({ erreur: "Jeton invalide ou expiré (> 1 heure)." });
    }

    const hash = await bcrypt.hash(nouveauMotDePasse, 10);
    await req.db.collection("users").updateOne({ _id: resetDoc.userId }, { $set: { motDePasse: hash } });
    await req.db.collection("password_resets").deleteOne({ _id: resetDoc._id });

    res.json({ message: "Mot de passe réinitialisé avec succès !" });
  } catch (err) {
    gererErreur(res, err);
  }
};