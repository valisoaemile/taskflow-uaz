const { MongoClient } = require("mongodb");

let dbInstance = null;

async function connectDB() {
  if (dbInstance) return dbInstance;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("La variable MONGODB_URI est manquante dans le fichier .env");
  }

  const client = new MongoClient(uri);
  await client.connect();
  dbInstance = client.db(); 
  console.log(`MongoDB connecté avec succès (${dbInstance.databaseName}) !`);
  return dbInstance;
}

module.exports = connectDB;