#!/bin/bash
# Script de sauvegarde et vérification d'intégrité MongoDB (Partie E5)

DOSSIER_BACKUP="./sauvegarde"
mkdir -p "$DOSSIER_BACKUP"

echo "1. Sauvegarde de la base uaz_tickets avec mongodump..."
mongodump --db=uaz_tickets --out="$DOSSIER_BACKUP"

echo "2. Restauration dans une base de vérification uaz_tickets_verif..."
mongorestore --drop --nsFrom="uaz_tickets.*" --nsTo="uaz_tickets_verif.*" "$DOSSIER_BACKUP/uaz_tickets"

echo "3. Comparaison du nombre de documents par collection :"
mongosh --quiet --eval '
  const cols = ["users", "projects", "tickets", "comments", "taches_archive"];
  cols.forEach(c => {
    const orig = db.getSiblingDB("uaz_tickets")[c].countDocuments();
    const verif = db.getSiblingDB("uaz_tickets_verif")[c].countDocuments();
    print(c.padEnd(16) + " -> Original : " + orig + " | Vérification : " + verif + (orig === verif ? " [OK]" : " [ERREUR]"));
  });
'