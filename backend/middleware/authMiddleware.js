const jwt = require("jsonwebtoken");
const { ObjectId } = require("mongodb");

const JWT_SECRET = process.env.JWT_SECRET || "UAZ_Secret_Key_2026";

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ erreur: "Non autorisé, aucun token fourni." });
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);

   
    const idStr = decoded.userId || decoded.id;
    if (!idStr || !ObjectId.isValid(idStr)) {
      return res.status(401).json({ erreur: "Token invalide (ID utilisateur incorrect)." });
    }

   
    const user = await req.db.collection("users").findOne(
      { _id: new ObjectId(idStr) },
      { projection: { motDePasse: 0 } }
    );

    if (!user) {
      return res.status(401).json({ erreur: "Utilisateur non trouvé." });
    }

    
    req.user = {
      ...user,
      userId: user._id.toString()
    };

    next();
  } catch (error) {
    return res.status(401).json({ erreur: "Non autorisé, session expirée ou token invalide." });
  }
};

module.exports = { protect };