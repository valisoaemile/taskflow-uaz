// Fampiasana ny base de données uaz_tickets
use("uaz_tickets");

// Fafana raha efa misy mba hadio tsara rehefa averina alefa ny script
db.users.drop();
db.projects.drop();
db.tickets.drop();
db.comments.drop();
db.password_resets.drop();

// 1. Collection USERS (Mpampiasa)
db.createCollection("users", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["nom", "prenom", "telephone", "email", "motDePasse"],
      properties: {
        nom: { bsonType: "string", minLength: 2 },
        prenom: { bsonType: "string", minLength: 2 },
        telephone: {
          bsonType: "string",
          pattern: "^03[2348] [0-9]{2} [0-9]{3} [0-9]{2}$",
          description: "Format obligatoire : 034 12 345 67"
        },
        email: {
          bsonType: "string",
          pattern: "^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$"
        },
        motDePasse: { bsonType: "string", minLength: 10 } // Hash bcrypt foana
      }
    }
  }
});
// Index unique mba tsy hisy email mitovy mihitsy
db.users.createIndex({ email: 1 }, { unique: true });

// 2. Collection PROJECTS (Tetikasa & Mpikambana)
db.createCollection("projects", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["nom", "description", "statut", "proprietaireId", "membres", "creeLe"],
      properties: {
        nom: { bsonType: "string", minLength: 2 },
        description: { bsonType: "string" },
        statut: { enum: ["Actif", "Inactif", "Archivé"] },
        proprietaireId: { bsonType: "objectId" },
        creeLe: { bsonType: "date" },
        membres: {
          bsonType: "array",
          items: {
            bsonType: "object",
            required: ["userId", "role"],
            properties: {
              userId: { bsonType: "objectId" },
              role: { enum: ["Propriétaire", "Administrateur", "Membre"] }
            }
          }
        }
      }
    }
  }
});

// 3. Collection TICKETS (Asa)
db.createCollection("tickets", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["projetId", "titre", "description", "statut", "creeLe", "dateEstimation", "creePar", "assignes"],
      properties: {
        projetId: { bsonType: "objectId" },
        titre: { bsonType: "string", minLength: 2 },
        description: { bsonType: "string" },
        statut: { enum: ["À faire", "En cours", "En validation", "Terminé"] },
        creeLe: { bsonType: "date" },
        dateEstimation: { bsonType: "date" },
        creePar: { bsonType: "objectId" },
        assignes: {
          bsonType: "array",
          items: { bsonType: "objectId" }
        }
      }
    }
  }
});

// 4. Collection COMMENTS (Hevitra / Fanamarihana)
db.createCollection("comments", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["ticketId", "auteurId", "contenu", "creeLe"],
      properties: {
        ticketId: { bsonType: "objectId" },
        auteurId: { bsonType: "objectId" },
        contenu: { bsonType: "string", minLength: 1 },
        creeLe: { bsonType: "date" }
      }
    }
  }
});

// 5. Collection PASSWORD_RESETS (Fanovana tenimiafina)
db.createCollection("password_resets", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["userId", "jeton", "creeLe"],
      properties: {
        userId: { bsonType: "objectId" },
        jeton: { bsonType: "string" },
        creeLe: { bsonType: "date" }
      }
    }
  }
});

print("=== TEST DE VALIDATION ($jsonSchema) ===");

// Fitsapana 1 : Telefaonina diso endrika (Code 121)
try {
  db.users.insertOne({ nom: "Test", prenom: "User", telephone: "0341234567", email: "test@uaz.mg", motDePasse: "hash_long_12345" });
} catch (e) {
  print("Refus 1 (Users - Téléphone invalide) : Code " + e.code + " - " + e.message);
}

// Fitsapana 2 : Statut projet tsy ao anaty enum (Code 121)
try {
  db.projects.insertOne({ nom: "Proj", description: "Desc", statut: "Supprimé", proprietaireId: new ObjectId(), membres: [], creeLe: new Date() });
} catch (e) {
  print("Refus 2 (Projects - Statut invalide) : Code " + e.code + " - " + e.message);
}

// Fitsapana 3 : Date d'estimation tsy tena type Date fa String (Code 121)
try {
  db.tickets.insertOne({ projetId: new ObjectId(), titre: "Bug", description: "Desc", statut: "À faire", creeLe: new Date(), dateEstimation: "2026-12-31", creePar: new ObjectId(), assignes: [] });
} catch (e) {
  print("Refus 3 (Tickets - Date invalide) : Code " + e.code + " - " + e.message);
}

// Fitsapana 4 : Commentaire tsy misy contenu (Code 121)
try {
  db.comments.insertOne({ ticketId: new ObjectId(), auteurId: new ObjectId(), creeLe: new Date() });
} catch (e) {
  print("Refus 4 (Comments - Champ manquant) : Code " + e.code + " - " + e.message);
}